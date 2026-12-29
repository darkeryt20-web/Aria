import type {
  AliasEntry,
  HistoryEntry,
  MemoryContextPacket,
  MiniDbData,
  MusicList,
  MusicListSource,
  PcPlaybackState,
} from '../types/chat';

export const MINI_DB_STORAGE_KEY = 'tunnelbridge_mini_db_v1';
const IDB_NAME = 'tunnelbridge_mini_db';
const IDB_STORE = 'kv';
const IDB_KEY = 'mini_db_v1';
const MAX_HISTORY_ENTRIES = 200;
const MAX_ALIAS_ENTRIES = 300;
const MAX_LIST_ENTRIES = 60;

export function normalizePhrase(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/['"`]/g, '')
    .replace(/[^a-z0-9\u0D80-\u0DFF\s&-]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractCorePhraseFromCommand(raw: string): string {
  const cleaned = normalizePhrase(raw)
    .replace(
      /^(please\s+|pls\s+|can you\s+|could you\s+)?(play|queue|add|put|next play|next to play|mata)\s+/i,
      '',
    )
    .replace(/\s+(song eka ahanna oni|eka ahanna oni|ahanna oni|song|music|eka|please|pls|to queue|in queue|next)$/i, '')
    .trim();
  return cleaned || normalizePhrase(raw);
}

export function createEmptyMiniDb(): MiniDbData {
  return {
    version: 1,
    updatedAt: new Date(0).toISOString(),
    lastPlayedTrack: null,
    history: [],
    aliases: [],
    lists: [],
    latestListId: null,
  };
}

function coerceMiniDb(raw: unknown): MiniDbData {
  const base = createEmptyMiniDb();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<MiniDbData>;
  return {
    version: 1,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    lastPlayedTrack:
      obj.lastPlayedTrack && typeof obj.lastPlayedTrack === 'object'
        ? obj.lastPlayedTrack
        : null,
    history: Array.isArray(obj.history) ? obj.history.slice(0, MAX_HISTORY_ENTRIES) : [],
    aliases: Array.isArray(obj.aliases) ? obj.aliases.slice(0, MAX_ALIAS_ENTRIES) : [],
    lists: Array.isArray(obj.lists) ? obj.lists.slice(0, MAX_LIST_ENTRIES) : [],
    latestListId: typeof obj.latestListId === 'string' ? obj.latestListId : null,
  };
}

export function loadMiniDbSync(): MiniDbData {
  try {
    const raw = localStorage.getItem(MINI_DB_STORAGE_KEY);
    if (!raw) return createEmptyMiniDb();
    return coerceMiniDb(JSON.parse(raw));
  } catch {
    return createEmptyMiniDb();
  }
}

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadMiniDbAsync(): Promise<MiniDbData> {
  const localSnap = loadMiniDbSync();
  const idb = await openIdb();
  if (!idb) return localSnap;

  try {
    const idbData = await new Promise<MiniDbData | null>((resolve) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => resolve(req.result ? coerceMiniDb(req.result) : null);
      req.onerror = () => resolve(null);
    });
    idb.close();

    if (!idbData) {
      if (localSnap.history.length || localSnap.aliases.length || localSnap.lists.length) {
        await saveMiniDb(localSnap);
      }
      return localSnap;
    }

    const merged = mergeMiniDb(localSnap, idbData);
    return merged;
  } catch {
    try {
      idb.close();
    } catch {
      // Ignore close error
    }
    return localSnap;
  }
}

export async function saveMiniDb(db: MiniDbData): Promise<void> {
  const next: MiniDbData = {
    ...db,
    version: 1,
    updatedAt: db.updatedAt || new Date().toISOString(),
  };

  try {
    localStorage.setItem(MINI_DB_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }

  const idb = await openIdb();
  if (!idb) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(next, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } finally {
    idb.close();
  }
}

export function mergeMiniDb(a: MiniDbData, b: MiniDbData): MiniDbData {
  // Merge history by videoId or normalized title
  const histMap = new Map<string, HistoryEntry>();
  for (const item of [...a.history, ...b.history]) {
    if (!item || !item.resolvedTitle) continue;
    const key = item.videoId || normalizePhrase(item.resolvedTitle);
    const existing = histMap.get(key);
    if (!existing) {
      histMap.set(key, { ...item });
    } else {
      const aNewer =
        new Date(item.playedAt || 0).getTime() >=
        new Date(existing.playedAt || 0).getTime();
      histMap.set(key, {
        ...(aNewer ? item : existing),
        playCount: Math.max(item.playCount || 1, existing.playCount || 1),
      });
    }
  }
  const history = Array.from(histMap.values())
    .sort((x, y) => new Date(y.playedAt).getTime() - new Date(x.playedAt).getTime())
    .slice(0, MAX_HISTORY_ENTRIES);

  // Merge aliases by normalizedPhrase + targetTitle
  const aliasMap = new Map<string, AliasEntry>();
  for (const al of [...a.aliases, ...b.aliases]) {
    if (!al || !al.normalizedPhrase) continue;
    const key = `${al.normalizedPhrase}::${normalizePhrase(al.targetTitle || al.targetQuery)}`;
    const existing = aliasMap.get(key);
    if (!existing) {
      aliasMap.set(key, { ...al });
    } else {
      const alNewer =
        new Date(al.lastUsedAt || 0).getTime() >=
        new Date(existing.lastUsedAt || 0).getTime();
      aliasMap.set(key, {
        ...(alNewer ? al : existing),
        hits: Math.max(al.hits || 1, existing.hits || 1),
        weight: alNewer ? al.weight : existing.weight,
      });
    }
  }
  const aliases = Array.from(aliasMap.values())
    .sort((x, y) => y.weight - x.weight || new Date(y.lastUsedAt).getTime() - new Date(x.lastUsedAt).getTime())
    .slice(0, MAX_ALIAS_ENTRIES);

  // Merge lists by id
  const listMap = new Map<string, MusicList>();
  for (const list of [...a.lists, ...b.lists]) {
    if (!list || !list.id) continue;
    const existing = listMap.get(list.id);
    if (
      !existing ||
      new Date(list.updatedAt || list.createdAt).getTime() >=
        new Date(existing.updatedAt || existing.createdAt).getTime()
    ) {
      listMap.set(list.id, { ...list, tracks: [...(list.tracks || [])] });
    }
  }
  const lists = Array.from(listMap.values())
    .sort(
      (x, y) =>
        Number(Boolean(y.pinned)) - Number(Boolean(x.pinned)) ||
        new Date(y.updatedAt || y.createdAt).getTime() -
          new Date(x.updatedAt || x.createdAt).getTime(),
    )
    .slice(0, MAX_LIST_ENTRIES);

  const aTime = new Date(a.updatedAt || 0).getTime();
  const bTime = new Date(b.updatedAt || 0).getTime();
  const newer = bTime > aTime ? b : a;
  const lastPlayedTrack =
    history[0] ?? newer.lastPlayedTrack ?? a.lastPlayedTrack ?? b.lastPlayedTrack ?? null;
  const latestListId =
    (newer.latestListId && listMap.has(newer.latestListId) ? newer.latestListId : null) ??
    (a.latestListId && listMap.has(a.latestListId) ? a.latestListId : null) ??
    (b.latestListId && listMap.has(b.latestListId) ? b.latestListId : null) ??
    lists[0]?.id ??
    null;

  return {
    version: 1,
    updatedAt: new Date(Math.max(aTime, bTime, Date.now())).toISOString(),
    lastPlayedTrack,
    history,
    aliases,
    lists,
    latestListId,
  };
}

export function recordPlayedTrack(
  db: MiniDbData,
  input: {
    query: string;
    resolvedTitle: string;
    videoId?: string | null;
    thumbnail?: string | null;
    duration?: number;
  },
): MiniDbData {
  const nowIso = new Date().toISOString();
  const query = String(input.query || '').trim();
  const resolvedTitle = String(input.resolvedTitle || query).trim();
  if (!resolvedTitle) return db;

  const videoId =
    input.videoId && input.videoId !== 'NA' ? String(input.videoId).trim() : null;
  const matchKey = videoId || normalizePhrase(resolvedTitle);

  const existingIdx = db.history.findIndex(
    (h) => (h.videoId || normalizePhrase(h.resolvedTitle)) === matchKey,
  );

  let nextEntry: HistoryEntry;
  const nextHistory = [...db.history];
  if (existingIdx >= 0) {
    const prev = nextHistory[existingIdx];
    nextEntry = {
      ...prev,
      query: query || prev.query,
      resolvedTitle,
      videoId: videoId || prev.videoId,
      thumbnail: input.thumbnail ?? prev.thumbnail,
      duration: input.duration || prev.duration,
      playedAt: nowIso,
      playCount: (prev.playCount || 1) + 1,
    };
    nextHistory.splice(existingIdx, 1);
    nextHistory.unshift(nextEntry);
  } else {
    nextEntry = {
      id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      query: query || resolvedTitle,
      resolvedTitle,
      videoId,
      thumbnail: input.thumbnail ?? null,
      duration: input.duration || 0,
      playedAt: nowIso,
      playCount: 1,
    };
    nextHistory.unshift(nextEntry);
  }

  // Auto-train alias when user query is meaningful & non-meta
  const nextAliases = [...db.aliases];
  const corePhrase = extractCorePhraseFromCommand(query);
  const normCore = normalizePhrase(corePhrase);
  const isGenericCommand =
    !normCore ||
    normCore === 'last play music' ||
    normCore === 'last played' ||
    normCore === 'last song' ||
    normCore === 'that list' ||
    /^https?:\/\//i.test(query);

  if (!isGenericCommand) {
    const existingAliasIdx = nextAliases.findIndex(
      (a) =>
        a.normalizedPhrase === normCore &&
        (videoId ? a.videoId === videoId : normalizePhrase(a.targetTitle) === normalizePhrase(resolvedTitle)),
    );
    if (existingAliasIdx >= 0) {
      const prev = nextAliases[existingAliasIdx];
      nextAliases[existingAliasIdx] = {
        ...prev,
        targetTitle: resolvedTitle,
        targetQuery: resolvedTitle,
        videoId: videoId || prev.videoId,
        weight: Math.min(10, Number((prev.weight + 0.5).toFixed(2))),
        hits: prev.hits + 1,
        lastUsedAt: nowIso,
      };
    } else {
      nextAliases.unshift({
        id: `al_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        phrase: corePhrase,
        normalizedPhrase: normCore,
        targetTitle: resolvedTitle,
        targetQuery: resolvedTitle,
        videoId,
        weight: 1.0,
        hits: 1,
        lastUsedAt: nowIso,
        source: 'auto',
      });
    }
  }

  return {
    ...db,
    updatedAt: nowIso,
    lastPlayedTrack: nextEntry,
    history: nextHistory.slice(0, MAX_HISTORY_ENTRIES),
    aliases: nextAliases
      .sort((a, b) => b.weight - a.weight || new Date(b.lastUsedAt).getTime() - new Date(a.lastUsedAt).getTime())
      .slice(0, MAX_ALIAS_ENTRIES),
  };
}

export function applyCorrectionFeedback(
  db: MiniDbData,
  opts: {
    wrongPhrase: string;
    wrongTitle?: string | null;
    chosenQuery?: string;
    chosenTitle?: string;
    chosenVideoId?: string | null;
  },
): MiniDbData {
  const nowIso = new Date().toISOString();
  const normWrongPhrase = normalizePhrase(extractCorePhraseFromCommand(opts.wrongPhrase));
  const normWrongTitle = normalizePhrase(opts.wrongTitle || '');

  const nextAliases: AliasEntry[] = [];
  for (const al of db.aliases) {
    const samePhrase = normWrongPhrase && al.normalizedPhrase === normWrongPhrase;
    const sameTarget = normWrongTitle && normalizePhrase(al.targetTitle) === normWrongTitle;
    if (samePhrase && (sameTarget || !normWrongTitle)) {
      const lowered = Number((al.weight - 1.5).toFixed(2));
      if (lowered > 0) {
        nextAliases.push({ ...al, weight: lowered, lastUsedAt: nowIso });
      }
      continue;
    }
    nextAliases.push(al);
  }

  if (opts.chosenQuery && normWrongPhrase) {
    const targetTitle = opts.chosenTitle || opts.chosenQuery;
    const idx = nextAliases.findIndex(
      (a) =>
        a.normalizedPhrase === normWrongPhrase &&
        normalizePhrase(a.targetTitle) === normalizePhrase(targetTitle),
    );
    if (idx >= 0) {
      nextAliases[idx] = {
        ...nextAliases[idx],
        targetTitle,
        targetQuery: opts.chosenQuery,
        videoId: opts.chosenVideoId ?? nextAliases[idx].videoId,
        weight: Math.min(10, Number((nextAliases[idx].weight + 2.0).toFixed(2))),
        hits: nextAliases[idx].hits + 1,
        lastUsedAt: nowIso,
        source: 'correction',
      };
    } else {
      nextAliases.unshift({
        id: `al_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        phrase: opts.wrongPhrase,
        normalizedPhrase: normWrongPhrase,
        targetTitle,
        targetQuery: opts.chosenQuery,
        videoId: opts.chosenVideoId ?? null,
        weight: 2.5,
        hits: 1,
        lastUsedAt: nowIso,
        source: 'correction',
      });
    }
  }

  return {
    ...db,
    updatedAt: nowIso,
    aliases: nextAliases.slice(0, MAX_ALIAS_ENTRIES),
  };
}

export function saveMusicList(
  db: MiniDbData,
  input: {
    id?: string;
    name?: string;
    tracks: string[];
    sourceChatId: string;
    pinned?: boolean;
    setAsLatest?: boolean;
    existingId?: string;
    source?: MusicListSource;
    sourceUrl?: string;
  },
): { db: MiniDbData; list: MusicList } {
  const nowIso = new Date().toISOString();
  const cleanTracks = input.tracks
    .map((t) => String(t || '').trim())
    .filter(Boolean);
  const cleanName =
    (input.name || '').trim() ||
    `Suggested List (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;

  const existingIdx = input.existingId
    ? db.lists.findIndex((l) => l.id === input.existingId)
    : input.sourceUrl
      ? db.lists.findIndex((l) => l.sourceUrl === input.sourceUrl)
      : db.lists.findIndex(
          (l) => normalizePhrase(l.name) === normalizePhrase(cleanName),
        );

  const nextLists = [...db.lists];
  let savedList: MusicList;

  if (existingIdx >= 0) {
    const prev = nextLists[existingIdx];
    savedList = {
      ...prev,
      name: cleanName,
      tracks: cleanTracks,
      updatedAt: nowIso,
      sourceChatId: input.sourceChatId || prev.sourceChatId,
      pinned: input.pinned ?? prev.pinned,
      source: input.source ?? prev.source,
      sourceUrl: input.sourceUrl ?? prev.sourceUrl,
    };
    nextLists[existingIdx] = savedList;
  } else {
    savedList = {
      id: input.id || `list_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      tracks: cleanTracks,
      createdAt: nowIso,
      updatedAt: nowIso,
      sourceChatId: input.sourceChatId,
      pinned: Boolean(input.pinned),
      source: input.source,
      sourceUrl: input.sourceUrl,
    };
    nextLists.unshift(savedList);
  }

  nextLists.sort(
    (x, y) =>
      Number(Boolean(y.pinned)) - Number(Boolean(x.pinned)) ||
      new Date(y.updatedAt || y.createdAt).getTime() -
        new Date(x.updatedAt || x.createdAt).getTime(),
  );

  return {
    list: savedList,
    db: {
      ...db,
      updatedAt: nowIso,
      lists: nextLists.slice(0, MAX_LIST_ENTRIES),
      latestListId: input.setAsLatest !== false ? savedList.id : db.latestListId ?? savedList.id,
    },
  };
}

export function deleteMusicList(db: MiniDbData, listId: string): MiniDbData {
  const nextLists = db.lists.filter((l) => l.id !== listId);
  return {
    ...db,
    updatedAt: new Date().toISOString(),
    lists: nextLists,
    latestListId: db.latestListId === listId ? nextLists[0]?.id ?? null : db.latestListId,
  };
}

export function renameMusicList(
  db: MiniDbData,
  listId: string,
  name: string,
): MiniDbData {
  const clean = name.trim();
  if (!clean) return db;
  const nowIso = new Date().toISOString();
  return {
    ...db,
    updatedAt: nowIso,
    lists: db.lists.map((l) =>
      l.id === listId ? { ...l, name: clean, updatedAt: nowIso } : l,
    ),
  };
}

export function togglePinMusicList(db: MiniDbData, listId: string): MiniDbData {
  const nowIso = new Date().toISOString();
  const nextLists = db.lists
    .map((l) =>
      l.id === listId ? { ...l, pinned: !l.pinned, updatedAt: nowIso } : l,
    )
    .sort(
      (x, y) =>
        Number(Boolean(y.pinned)) - Number(Boolean(x.pinned)) ||
        new Date(y.updatedAt || y.createdAt).getTime() -
          new Date(x.updatedAt || x.createdAt).getTime(),
    );
  return { ...db, updatedAt: nowIso, lists: nextLists };
}

export function updateMusicListTracks(
  db: MiniDbData,
  listId: string,
  tracks: string[],
): MiniDbData {
  const nowIso = new Date().toISOString();
  const cleanTracks = tracks.map((t) => t.trim()).filter(Boolean);
  return {
    ...db,
    updatedAt: nowIso,
    lists: db.lists.map((l) =>
      l.id === listId ? { ...l, tracks: cleanTracks, updatedAt: nowIso } : l,
    ),
  };
}

export function adjustAliasWeight(
  db: MiniDbData,
  aliasId: string,
  delta: number,
): MiniDbData {
  const nowIso = new Date().toISOString();
  const nextAliases = db.aliases
    .map((a) =>
      a.id === aliasId
        ? {
            ...a,
            weight: Math.max(0.1, Math.min(10, Number((a.weight + delta).toFixed(2)))),
            lastUsedAt: nowIso,
          }
        : a,
    )
    .sort((a, b) => b.weight - a.weight);
  return { ...db, updatedAt: nowIso, aliases: nextAliases };
}

export function deleteAlias(db: MiniDbData, aliasId: string): MiniDbData {
  return {
    ...db,
    updatedAt: new Date().toISOString(),
    aliases: db.aliases.filter((a) => a.id !== aliasId),
  };
}

export function upsertManualAlias(
  db: MiniDbData,
  phrase: string,
  targetQuery: string,
): MiniDbData {
  const norm = normalizePhrase(phrase);
  const cleanTarget = targetQuery.trim();
  if (!norm || !cleanTarget) return db;
  const nowIso = new Date().toISOString();
  const next = db.aliases.filter((a) => a.normalizedPhrase !== norm);
  next.unshift({
    id: `al_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    phrase: phrase.trim(),
    normalizedPhrase: norm,
    targetTitle: cleanTarget,
    targetQuery: cleanTarget,
    videoId: null,
    weight: 3.0,
    hits: 1,
    lastUsedAt: nowIso,
    source: 'manual',
  });
  return { ...db, updatedAt: nowIso, aliases: next.slice(0, MAX_ALIAS_ENTRIES) };
}

export function resolveListByNameOrLatest(
  db: MiniDbData,
  nameOrId?: string | null,
): MusicList | null {
  if (db.lists.length === 0) return null;
  if (nameOrId) {
    const byId = db.lists.find((l) => l.id === nameOrId);
    if (byId) return byId;
    const norm = normalizePhrase(nameOrId);

    if (norm.includes('apple')) {
      const appleMatch = db.lists.find((l) => l.source === 'apple_music');
      if (appleMatch) return appleMatch;
    }
    if (
      norm === 'imported' ||
      norm === 'my imported' ||
      norm === 'imported list' ||
      norm === 'imported playlist'
    ) {
      const importedMatch = db.lists.find((l) => l.source === 'apple_music');
      if (importedMatch) return importedMatch;
    }

    if (
      norm &&
      ![
        'that',
        'this',
        'that list',
        'the list',
        'this list',
        'that playlist',
        'the playlist',
        'this playlist',
        'list',
        'playlist',
        'latest',
        'latest list',
        'last list',
        'saved list',
      ].includes(norm)
    ) {
      const exact = db.lists.find((l) => normalizePhrase(l.name) === norm);
      if (exact) return exact;
      const partial = db.lists.find(
        (l) =>
          normalizePhrase(l.name).includes(norm) ||
          norm.includes(normalizePhrase(l.name)),
      );
      if (partial) return partial;
    }
  }
  if (db.latestListId) {
    const latest = db.lists.find((l) => l.id === db.latestListId);
    if (latest) return latest;
  }
  return db.lists[0] ?? null;
}

export function findMatchingAliases(
  db: MiniDbData,
  rawMessage: string,
  limit = 5,
): AliasEntry[] {
  const normMsg = normalizePhrase(extractCorePhraseFromCommand(rawMessage));
  const fullNorm = normalizePhrase(rawMessage);
  if (!normMsg && !fullNorm) return [];

  const msgTokens = new Set(normMsg.split(' ').filter((t) => t.length >= 2));

  const scored: Array<{ entry: AliasEntry; score: number }> = [];
  for (const al of db.aliases) {
    if (al.weight <= 0.4) continue;
    let matchScore = 0;
    if (al.normalizedPhrase === normMsg || al.normalizedPhrase === fullNorm) {
      matchScore = 10;
    } else if (
      normMsg.includes(al.normalizedPhrase) ||
      al.normalizedPhrase.includes(normMsg)
    ) {
      matchScore = 4;
    } else if (msgTokens.size > 0) {
      const alTokens = al.normalizedPhrase.split(' ').filter((t) => t.length >= 2);
      const overlap = alTokens.filter((t) => msgTokens.has(t)).length;
      if (overlap > 0) {
        matchScore = (overlap / Math.max(alTokens.length, msgTokens.size)) * 3;
      }
    }
    if (matchScore > 0) {
      scored.push({ entry: al, score: matchScore * al.weight });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.entry);
}

export function resolveBestAliasTarget(
  db: MiniDbData,
  rawPhrase: string,
): { targetQuery: string; targetTitle: string; videoId?: string | null; confidence: number } | null {
  const norm = normalizePhrase(extractCorePhraseFromCommand(rawPhrase));
  if (!norm) return null;

  const exactMatches = db.aliases
    .filter((a) => a.normalizedPhrase === norm && a.weight >= 1.0)
    .sort((a, b) => b.weight - a.weight || b.hits - a.hits);

  if (exactMatches.length === 0) return null;
  const top = exactMatches[0];
  return {
    targetQuery: top.targetQuery || top.targetTitle,
    targetTitle: top.targetTitle,
    videoId: top.videoId,
    confidence: Math.min(1, top.weight / 3),
  };
}

export function buildMemoryContextPacket(
  db: MiniDbData,
  userMessage: string,
  pcState: PcPlaybackState,
): MemoryContextPacket {
  const matched = findMatchingAliases(db, userMessage, 5);
  return {
    lastPlayedTrack: db.lastPlayedTrack
      ? {
          query: db.lastPlayedTrack.query,
          resolvedTitle: db.lastPlayedTrack.resolvedTitle,
          videoId: db.lastPlayedTrack.videoId,
          playedAt: db.lastPlayedTrack.playedAt,
        }
      : null,
    currentQueue: (pcState.queue || []).slice(0, 10).map((q) => ({
      title: q.title || q.query,
      query: q.query,
    })),
    playbackState: {
      state: pcState.state,
      title: pcState.title,
      query: pcState.query,
    },
    recentLists: db.lists.slice(0, 6).map((l) => ({
      id: l.id,
      name: l.name,
      tracks: l.tracks.slice(0, 10),
      trackCount: l.tracks.length,
      sourceChatId: l.sourceChatId,
      isLatest: l.id === db.latestListId,
      pinned: l.pinned,
      source: l.source,
      sourceUrl: l.sourceUrl,
    })),
    matchedAliases: matched.map((a) => ({
      phrase: a.phrase,
      targetTitle: a.targetTitle,
      targetQuery: a.targetQuery,
      videoId: a.videoId,
      weight: a.weight,
    })),
  };
}
