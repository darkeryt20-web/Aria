import type {
  MiniDbData,
  MusicList,
  QuickPickOption,
} from '../types/chat';
import {
  extractCorePhraseFromCommand,
  normalizePhrase,
  resolveBestAliasTarget,
  resolveListByNameOrLatest,
} from './miniDb';

export interface LastDispatchMeta {
  phrase: string;
  resolvedTitle: string | null;
  targetQuery: string;
  timestamp: number;
}

export type PreRoutedIntent =
  | {
      kind: 'replay_last';
      mode: 'replace' | 'queue_next';
      isGenericPlay?: boolean;
    }
  | {
      kind: 'play_tracks';
      queries: string[];
      mode: 'replace' | 'queue_next' | 'queue_end';
      sourceListId?: string;
      sourceListName?: string;
      resolvedFromAlias?: string;
      quickPicks?: QuickPickOption[];
    }
  | {
      kind: 'save_and_play_list';
      name?: string;
      tracks: string[];
      autoPlay: boolean;
    }
  | {
      kind: 'import_link';
      url: string;
      mode: 'replace' | 'queue_end' | 'save_only';
      listName?: string;
    }
  | {
      kind: 'control';
      action: 'stop' | 'pause' | 'resume' | 'skip' | 'clear_queue';
    }
  | {
      kind: 'negative_feedback';
      wrongPhrase: string;
      wrongTitle: string | null;
      replacementQuery?: string;
    };

const SINGLE_TITLE_AND_PATTERNS = [
  /\b(beauty|beast|romeo|juliet|bonnie|clyde|adam|eve|rock|roll|rhythm|blues|toast|jam|kisses|hugs|salt|pepper|peace|love|black|white|day|night|fire|ice|heaven|hell|blood|sweat|tears|flesh|bone|high|dry|hide|seek|bread|butter|milk|honey|coffee|tea|thunder|lightning|sun|moon|stars|rain|shine|up|down|left|right|in|out|back|forth|now|then|here|there|you|me|i|my)\s+(and|&)\s+(the|a|an|you|me|i|my|roll|blues|jam|hugs|pepper|white|night|ice|hell|tears|bone|dry|seek|butter|honey|tea|lightning|moon|shine|down|right|out|forth|then|there|his|her|their)\b/i,
  /\band\s+the\b/i,
  /\bme\s+and\s+(?:my|you|u|her|him)\b/i,
  /\byou\s+and\s+(?:i|me)\b/i,
];

function stripSurroundingQuotes(s: string): string {
  return s.trim().replace(/^["'`“”]+|["'`“”]+$/g, '').trim();
}

function cleanTrackCandidate(raw: string): string {
  return stripSurroundingQuotes(
    raw
      .replace(/^\s*(?:\d+[.)\]-]|[-*•])\s+/, '')
      .replace(/\s*\(\d{1,2}:\d{2}\)\s*$/, '')
      .trim(),
  );
}

export function extractNumberedOrBulletedTracks(text: string): string[] {
  const lines = String(text || '').split(/\r?\n/);
  const tracks: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^(?:\d+[.)\]-]|[-*•])\s+(.+)$/);
    if (!match) continue;
    let candidate = match[1].trim();
    // Strip markdown bold & trailing parenthetical vibe notes (keep artist - song)
    candidate = candidate
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/__(.*?)__/g, '$1')
      .replace(/^["'`“”]+|["'`“”]+$/g, '')
      .replace(/\s+[—–]\s+(?:chill|relaxing|upbeat|perfect|great|classic|vibe|mood|soft|acoustic|indie|lo-fi).*$/i, '')
      .trim();

    if (
      candidate.length >= 2 &&
      candidate.length <= 120 &&
      !/^(note|tip|here are|let me|say|click|you can)/i.test(candidate)
    ) {
      tracks.push(candidate);
    }
  }

  return Array.from(new Set(tracks)).slice(0, 25);
}

export function splitMultiSongText(
  rawSegment: string,
  db: MiniDbData,
): { queries: string[]; splitOnBareAnd: boolean } {
  const trimmed = stripSurroundingQuotes(rawSegment);
  if (!trimmed) return { queries: [], splitOnBareAnd: false };

  // Check if entire phrase directly matches a known alias or played song title
  const exactFullAlias = resolveBestAliasTarget(db, trimmed);
  const normFull = normalizePhrase(trimmed);
  const exactHistory = db.history.some(
    (h) =>
      normalizePhrase(h.resolvedTitle) === normFull ||
      normalizePhrase(h.query) === normFull,
  );
  if (exactFullAlias || exactHistory) {
    return { queries: [trimmed], splitOnBareAnd: false };
  }

  // 1. Multi-line list
  if (trimmed.includes('\n')) {
    const lineTracks = trimmed
      .split(/\r?\n/)
      .map(cleanTrackCandidate)
      .filter((t) => t.length >= 2);
    if (lineTracks.length >= 2) {
      return { queries: lineTracks, splitOnBareAnd: false };
    }
  }

  // 2. Strong delimiters: commas, semicolons, "and then", "then", "also play"
  const strongParts = trimmed
    .split(/\s*(?:,|;|\band\s+then\b|\bthen\b|\balso\s+(?:play|queue)\b)\s*/i)
    .map(cleanTrackCandidate)
    .filter(Boolean);

  if (strongParts.length >= 2) {
    // Also split any sub-part that still has bare "and" (e.g. "A, B and C")
    const expanded: string[] = [];
    for (const part of strongParts) {
      const sub = splitOnBareAndIfSafe(part, db);
      expanded.push(...sub.parts);
    }
    return { queries: expanded, splitOnBareAnd: false };
  }

  // 3. Bare "and" / "&" / "+"
  const bare = splitOnBareAndIfSafe(trimmed, db);
  if (bare.parts.length >= 2) {
    return { queries: bare.parts, splitOnBareAnd: bare.usedBareAnd };
  }

  return { queries: [trimmed], splitOnBareAnd: false };
}

function splitOnBareAndIfSafe(
  text: string,
  db: MiniDbData,
): { parts: string[]; usedBareAnd: boolean } {
  const hasAnd = /\s+(?:and|&|\+)\s+/i.test(text);
  if (!hasAnd) return { parts: [text], usedBareAnd: false };

  // Guard against known single-song English phrases with "and"
  if (SINGLE_TITLE_AND_PATTERNS.some((re) => re.test(text))) {
    return { parts: [text], usedBareAnd: false };
  }

  // Guard if entire phrase matches a known history/alias
  const normFull = normalizePhrase(text);
  if (
    db.aliases.some((a) => a.normalizedPhrase === normFull) ||
    db.history.some((h) => normalizePhrase(h.resolvedTitle) === normFull)
  ) {
    return { parts: [text], usedBareAnd: false };
  }

  const candidateParts = text
    .split(/\s+(?:and|&|\+)\s+/i)
    .map((p) =>
      cleanTrackCandidate(
        p.replace(/^(?:play|queue|add)\s+/i, '').trim(),
      ),
    )
    .filter((p) => p.length >= 2);

  if (candidateParts.length >= 2) {
    return { parts: candidateParts, usedBareAnd: true };
  }
  return { parts: [text], usedBareAnd: false };
}

export function resolveTracksWithAliases(
  queries: string[],
  db: MiniDbData,
): { resolved: string[]; aliasNotes: string[] } {
  const resolved: string[] = [];
  const aliasNotes: string[] = [];

  for (const q of queries) {
    const match = resolveBestAliasTarget(db, q);
    if (match && match.confidence >= 0.65) {
      resolved.push(match.targetQuery);
      if (normalizePhrase(match.targetQuery) !== normalizePhrase(q)) {
        aliasNotes.push(`"${q}" → "${match.targetTitle}"`);
      }
    } else {
      resolved.push(q);
    }
  }

  return { resolved, aliasNotes };
}

export function preRouteMusicIntent(
  rawMessage: string,
  db: MiniDbData,
  lastDispatchMeta: LastDispatchMeta | null,
): PreRoutedIntent | null {
  const trimmed = rawMessage.trim();
  const norm = normalizePhrase(trimmed);
  if (!trimmed || !norm) return null;

  // 1. Negative feedback / correction learning ("no, not that", "wrong song", "meeka newei")
  const negMatch = trimmed.match(
    /^(?:no[,!\s]+)?(?:not that|wrong song|wrong track|not this(?: one)?|that'?s wrong|meeka newei|eka newei)(?:\s*[,;:-]?\s*(?:actually\s+)?(?:play\s+)?(.+))?$/i,
  );
  if (negMatch && lastDispatchMeta) {
    return {
      kind: 'negative_feedback',
      wrongPhrase: lastDispatchMeta.phrase,
      wrongTitle: lastDispatchMeta.resolvedTitle,
      replacementQuery: negMatch[1]?.trim() || undefined,
    };
  }

  // 2. Exact low-latency playback controls
  if (/^(?:stop|stop music|stop playing|stop playback)$/i.test(norm)) {
    return { kind: 'control', action: 'stop' };
  }
  if (/^(?:pause|pause music|pause playback)$/i.test(norm)) {
    return { kind: 'control', action: 'pause' };
  }
  if (/^(?:resume|resume music|continue|unpause)$/i.test(norm)) {
    return { kind: 'control', action: 'resume' };
  }
  if (/^(?:skip|next|skip song|next song|skip track)$/i.test(norm)) {
    return { kind: 'control', action: 'skip' };
  }
  if (/^(?:clear queue|empty queue|clear the queue)$/i.test(norm)) {
    return { kind: 'control', action: 'clear_queue' };
  }
  // 2.5 Direct Apple Music playlist, album, or track URL detection
  const linkIntent = detectMusicLinkIntent(trimmed);
  if (linkIntent) {
    return linkIntent;
  }

  // 3. Replay last track ("play last play music", "replay last song", "play previous song")
  const isQueueLast =
    /^(?:queue|next(?:\s+to)?\s+play|add)\s+(?:the\s+)?(?:last\s+play(?:ed)?(?:\s+(?:music|song|track))?|previous\s+(?:song|track|music)|last\s+(?:song|track|music))(?:\s+to\s+queue)?$/i.test(
      norm,
    );
  const isReplayLast =
    /^(?:please\s+|pls\s+)?(?:re-?play|play(?:\s+back)?)\s+(?:the\s+)?(?:last\s+play(?:ed)?(?:\s+(?:music|song|track))?|previous\s+(?:song|track|music)|last\s+(?:song|track|music)|that\s+(?:song\s+)?again)$/i.test(
      norm,
    ) ||
    /^(?:last\s+play\s+music|replay\s+last(?:\s+song)?|play\s+again)$/i.test(norm);

  const isGenericPlay =
    /^(?:please\s+|pls\s+)?(?:(?:play|start|put\s+on)\s+(?:some\s+|a\s+)?(?:music|song|songs|tracks?|tune)|music)$/i.test(
      norm,
    );

  if (isQueueLast || isReplayLast || isGenericPlay) {
    return {
      kind: 'replay_last',
      mode: isQueueLast ? 'queue_next' : 'replace',
      ...(isGenericPlay ? { isGenericPlay: true } : {}),
    };
  }

  // 4. Multi-line pasted tracks with action ("play these", "queue these", etc.)
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length >= 2) {
    const firstLineLower = lines[0].toLowerCase();
    const lastLineLower = lines[lines.length - 1].toLowerCase();
    const wantsPlay =
      /(?:play these|play this list|play all|play them|queue these|queue this list)/i.test(
        `${firstLineLower} ${lastLineLower}`,
      );
    const saveAsMatch = `${firstLineLower} ${lastLineLower}`.match(
      /save\s+(?:this\s+)?(?:list\s+)?as\s+["']?([a-z0-9 _-]{2,40})["']?/i,
    );

    const parsedTracks = lines
      .filter(
        (l) =>
          !/^(?:please\s+)?(?:play these|play this list|play all|play them|queue these|queue this list|save\s+)/i.test(
            l,
          ),
      )
      .map(cleanTrackCandidate)
      .filter((t) => t.length >= 2);

    if (parsedTracks.length >= 2 && (wantsPlay || saveAsMatch)) {
      return {
        kind: 'save_and_play_list',
        name: saveAsMatch?.[1]?.trim() || 'Pasted Playlist',
        tracks: parsedTracks,
        autoPlay: wantsPlay || !saveAsMatch,
      };
    }
  }

  // 5. Cross-chat list references: "play that list", "play #2 from the list", "play morning_mix"
  const indexListMatch = trimmed.match(
    /^(?:please\s+)?(play|queue|add|next(?:\s+to)?\s+play)\s+(?:#|number\s+|track\s+)?(\d+(?:\s*(?:,|and|&)\s*#?\d+)*)\s+(?:from|in|of)\s+(?:the\s+|that\s+|this\s+|my\s+)?(.+?)(?:\s+list|\s+playlist)?$/i,
  );
  if (indexListMatch) {
    const isQueue = /^(?:queue|add|next)/i.test(indexListMatch[1]);
    const indices = indexListMatch[2]
      .split(/\s*(?:,|and|&)\s*/i)
      .map((n) => parseInt(n.replace('#', '').trim(), 10))
      .filter((n) => Number.isFinite(n) && n >= 1);
    const listRef = indexListMatch[3]?.trim();
    const list: MusicList | null = resolveListByNameOrLatest(db, listRef);
    if (list && indices.length > 0) {
      const picked = indices
        .map((idx) => list.tracks[idx - 1])
        .filter((t): t is string => Boolean(t));
      if (picked.length > 0) {
        return {
          kind: 'play_tracks',
          queries: picked,
          mode: isQueue ? 'queue_end' : 'replace',
          sourceListId: list.id,
          sourceListName: list.name,
        };
      }
    }
  }

  const playWholeListMatch = trimmed.match(
    /^(?:please\s+)?(play|queue|add)\s+(?:the\s+|that\s+|this\s+|my\s+)?(?:(.+?)\s+)?(?:list|playlist)(?:\s+again)?$/i,
  );
  if (playWholeListMatch) {
    const isQueue = /^(?:queue|add)/i.test(playWholeListMatch[1]);
    const listName = playWholeListMatch[2]?.trim();
    const list = resolveListByNameOrLatest(db, listName);
    if (list && list.tracks.length > 0) {
      return {
        kind: 'play_tracks',
        queries: [...list.tracks],
        mode: isQueue ? 'queue_end' : 'replace',
        sourceListId: list.id,
        sourceListName: list.name,
      };
    }
  }

  // 6. Multi-song explicit play / queue commands (e.g., "play dai dai and snowman", "queue a, b")
  const playOrQueueMatch = trimmed.match(
    /^(?:please\s+|pls\s+)?(next(?:\s+to)?\s+play|queue|add\s+to\s+queue|add|play)\s+(.+)$/i,
  );
  if (playOrQueueMatch) {
    const verb = playOrQueueMatch[1].toLowerCase();
    let payload = playOrQueueMatch[2].trim();

    let mode: 'replace' | 'queue_next' | 'queue_end' = 'replace';
    if (verb.startsWith('next')) {
      mode = 'queue_next';
    } else if (verb.startsWith('queue') || verb.startsWith('add')) {
      mode = 'queue_end';
      payload = payload.replace(/\s+to\s+(?:the\s+)?queue$/i, '').trim();
    }

    // Don't hijack "play something chill" / "play a random song" / "play songs like ..."
    if (
      /^(?:something|anything|some|a\s+(?:random|chill|sad|happy|good|new|lofi|sinhala|english)\s+(?:song|music|playlist)|songs?\s+(?:like|by|from))/i.test(
        payload,
      )
    ) {
      return null;
    }

    const { queries, splitOnBareAnd } = splitMultiSongText(payload, db);
    if (queries.length >= 2) {
      const { resolved } = resolveTracksWithAliases(queries, db);
      const quickPicks: QuickPickOption[] = splitOnBareAnd
        ? [
            {
              id: `qp_single_${Date.now()}`,
              label: `Search as 1 song: "${payload}"`,
              kind: 'play_single',
              queries: [payload],
              mode,
              correctionPhrase: payload,
            },
          ]
        : [];
      return {
        kind: 'play_tracks',
        queries: resolved,
        mode,
        quickPicks,
      };
    }

    // Single song: if high-confidence alias match exists in Mini DB, execute immediately!
    const singleRaw = extractCorePhraseFromCommand(payload);
    const aliasHit = resolveBestAliasTarget(db, singleRaw);
    if (aliasHit && aliasHit.confidence >= 0.8) {
      return {
        kind: 'play_tracks',
        queries: [aliasHit.targetQuery],
        mode,
        resolvedFromAlias: `"${singleRaw}" → "${aliasHit.targetTitle}"`,
      };
    }
  }

  return null;
}

const MUSIC_URL_RE =
  /https?:\/\/(?:open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(?:playlist|album|track)\/[A-Za-z0-9]+|spotify\.link\/[A-Za-z0-9]+|music\.apple\.com\/[^\s<>"']+\/(?:playlist|album|song)\/[^\s<>"']+)[^\s<>"']*/i;

export function detectMusicLinkIntent(rawMessage: string): {
  kind: 'import_link';
  url: string;
  mode: 'replace' | 'queue_end' | 'save_only';
  listName?: string;
} | null {
  const match = rawMessage.match(MUSIC_URL_RE);
  if (!match) return null;

  const url = match[0].replace(/[),.;!?]+$/, '');
  const withoutUrl = rawMessage.replace(match[0], ' ').trim();
  const lower = withoutUrl.toLowerCase();

  let listName: string | undefined;
  const nameMatch = withoutUrl.match(
    /\b(?:as|named|called)\s+["']?([^"'\n,.;!?]{2,50})["']?$/i,
  );
  if (nameMatch?.[1]) {
    listName = nameMatch[1].trim();
  }

  let mode: 'replace' | 'queue_end' | 'save_only' = 'save_only';
  if (/\b(?:queue|add to queue|append|add next)\b/i.test(lower)) {
    mode = 'queue_end';
  } else if (/\b(?:save only|just save|save|import only|preview)\b/i.test(lower) && !/\bplay\b/i.test(lower)) {
    mode = 'save_only';
  } else if (/\bplay\b/i.test(lower) || /\/track\/|\/song\/|[?&]i=\d+/i.test(url)) {
    mode = 'replace';
  } else {
    // Bare playlist/album link pasted in chat defaults to save_only with Import Preview card (Play All / Queue All / View in Mini DB)
    mode = 'save_only';
  }

  return {
    kind: 'import_link',
    url,
    mode,
    listName,
  };
}

export type PreRoutedPcIntent =
  | { kind: 'open_app'; app: string }
  | { kind: 'close_app'; app: string; force: boolean }
  | { kind: 'run_command'; command: string; shell: 'powershell' | 'cmd' }
  | {
      kind: 'power';
      action: 'lock' | 'sleep' | 'restart' | 'shutdown' | 'active';
      delaySeconds: number;
      remindBeforeSeconds?: number;
      isUpdate?: boolean;
    }
  | { kind: 'power_status' }
  | { kind: 'power_reminder'; remindBeforeSeconds: number }
  | { kind: 'cancel_power' };

const DURATION_TOKEN_RE =
  /(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/gi;

function durationTokenToSeconds(amountRaw: string, unitRaw: string): number {
  const val = Number(amountRaw);
  if (!Number.isFinite(val) || val <= 0) return 0;
  const unit = unitRaw.toLowerCase();
  if (unit.startsWith('h')) return Math.round(val * 3600);
  if (unit.startsWith('m')) return Math.round(val * 60);
  return Math.round(val);
}

function parseReminderBeforeSeconds(text: string): number | undefined {
  // e.g. "remind me 1min before restart", "1 min before", "alert 30s prior"
  const m = text.match(
    /(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\s*(?:before|prior|earlier)\b/i,
  );
  if (m) {
    const secs = durationTokenToSeconds(m[1], m[2]);
    return secs > 0 ? Math.min(86400, secs) : undefined;
  }
  if (/\b(?:half\s+an?\s+hour)\s*(?:before|prior)\b/i.test(text)) return 1800;
  if (/\b(?:a|one)\s+min(?:ute)?\s*(?:before|prior)\b/i.test(text)) return 60;
  if (/\b(?:an|one)\s+hour\s*(?:before|prior)\b/i.test(text)) return 3600;
  return undefined;
}

function parseDelaySeconds(text: string): number {
  if (!text) return 0;
  // Strip any "... before ..." reminder clause so it doesn't pollute the main delay
  const cleaned = text
    .replace(
      /\b(?:and\s+)?(?:remind|alert|notify|warn)(?:\s+me)?\s+(?:in\s+)?(?:\d+(?:\.\d+)?\s*(?:hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)|(?:half\s+an?\s+hour|(?:a|one)\s+min(?:ute)?|(?:an|one)\s+hour))\s*(?:before|prior|earlier)?[^,.;]*/gi,
      ' ',
    )
    .replace(
      /(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\s*(?:before|prior|earlier)\b/gi,
      ' ',
    );

  if (/\b(?:right\s+now|now|immediately|asap|instant(?:ly)?)\b/i.test(cleaned)) {
    const hasExplicitNum = new RegExp(DURATION_TOKEN_RE.source, 'i').test(cleaned);
    if (!hasExplicitNum) return 0;
  }

  let total = 0;
  let matched = false;
  const re = new RegExp(DURATION_TOKEN_RE.source, 'gi');
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned)) !== null) {
    const secs = durationTokenToSeconds(m[1], m[2]);
    if (secs > 0) {
      total += secs;
      matched = true;
    }
  }
  if (matched) return Math.min(86400, total);

  if (/\bhalf\s+an?\s+hour\b/i.test(cleaned)) return 1800;
  if (/\bquarter\s+(?:of\s+an?\s+)?hour\b/i.test(cleaned)) return 900;
  if (/\b(?:an|one)\s+hour\b/i.test(cleaned)) return 3600;
  if (/\b(?:a|one)\s+min(?:ute)?\b/i.test(cleaned)) return 60;
  return 0;
}

export function formatShortDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s <= 0) return 'now';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  if (rem > 0 && h === 0) parts.push(`${rem}s`);
  return parts.join(' ');
}

export function preRoutePcIntent(rawMessage: string): PreRoutedPcIntent | null {
  const trimmed = String(rawMessage || '').trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const strippedLead = trimmed
    .replace(/^(?:please\s+|can you\s+|could you\s+|hey\s+|aria[, ]+)+/i, '')
    .trim();

  const mentionsExplicitPc = /\b(?:pc|computer|windows|laptop|machine|desktop|system)\b/i.test(lower);
  const mentionsNonPcTarget =
    /\b(?:aria|agent|music|song|track|playlist|queue|discord|mic|voice|wake|repeat|tunnel|server|spotify|youtube|apple\s+music|download|cache|app|chrome|browser|code|vscode)\b/i.test(
      lower,
    );
  const mentionsPowerWord =
    /\b(?:restart|reboot|shutdown|shut\s+down|power\s+off|turn\s+off\s+(?:the\s+|my\s+)?(?:pc|computer|windows|laptop)|sleep|suspend|lock(?:\s+(?:the\s+|my\s+)?(?:pc|computer|windows|laptop|screen))?)\b/i.test(
      lower,
    );
  const isEducationalQuestion =
    /^(?:how\s+(?:do|can|to)|why\s+(?:did|does|is|was)|what\s+happens\s+if|should\s+i|is\s+it\s+safe\s+to)\b/i.test(
      strippedLead,
    );

  // 1. Cancel scheduled power actions (unanchored, natural phrasing)
  if (
    !mentionsNonPcTarget &&
    /\b(?:cancel|abort|stop|clear|remove|undo|disable|turn\s+off|never\s*mind|don'?t)\b/i.test(lower) &&
    /\b(?:shutdown|shut\s+down|restart|reboot|sleep|lock|power\s+timer|pc\s+timer|timer|countdown)\b/i.test(
      lower,
    )
  ) {
    return { kind: 'cancel_power' };
  }

  // 2. Power timer status queries ("remember restart pc time", "how long left", "when will pc restart")
  if (
    !mentionsNonPcTarget &&
    (
      /\b(?:how\s+(?:long|much\s+time)\s+(?:is\s+)?(?:left|remaining|until)|time\s+left|remaining\s+time)\b/i.test(
        lower,
      ) ||
      /\b(?:when\s+(?:will|is|does)\s+(?:my\s+|the\s+)?(?:pc|computer|laptop|windows|it)?\s*(?:restart|reboot|shut\s*down|sleep|lock)|what\s+time\s+(?:is|will|does)\s+(?:my\s+|the\s+)?(?:pc|computer|laptop|it)?\s*(?:restart|reboot|shut\s*down|sleep|lock))\b/i.test(
        lower,
      ) ||
      /\b(?:remember|check|show|what(?:'s|s|\s+is)|tell\s+me)\b.*\b(?:restart|reboot|shutdown|shut\s+down|sleep|lock|power)\b.*\b(?:time|timer|schedule|countdown|left)\b/i.test(
        lower,
      ) ||
      /\b(?:is\s+(?:a|the|my)?\s*(?:pc\s+)?(?:restart|reboot|shutdown|shut\s+down|sleep|lock|power)\s+(?:timer\s+)?(?:set|scheduled|active|running))\b/i.test(
        lower,
      )
    )
  ) {
    return { kind: 'power_status' };
  }

  // 3. Standalone reminder request for an active power timer ("remind me 1min before restart")
  const hasReminderVerb = /\b(?:remind|alert|notify|warn)\b/i.test(lower);
  const remindBeforeSeconds = parseReminderBeforeSeconds(strippedLead);
  const mainDelaySeconds = parseDelaySeconds(strippedLead);
  if (
    hasReminderVerb &&
    remindBeforeSeconds &&
    !mentionsNonPcTarget &&
    (mentionsPowerWord || /\b(?:before|timer|countdown|it)\b/i.test(lower)) &&
    mainDelaySeconds === 0
  ) {
    return { kind: 'power_reminder', remindBeforeSeconds };
  }

  // 4. Power & timed actions (unanchored: "5min after restart my pc", "no no 10s restart", "restart Pc")
  if (!isEducationalQuestion && (!mentionsNonPcTarget || mentionsExplicitPc)) {
    let detectedAction: 'lock' | 'sleep' | 'restart' | 'shutdown' | null = null;

    if (/\b(?:restart|reboot)\b/i.test(strippedLead)) {
      detectedAction = 'restart';
    } else if (
      /\b(?:shutdown|shut\s+down|power\s+off)\b/i.test(strippedLead) ||
      /\bturn\s+off\s+(?:the\s+|my\s+)?(?:pc|computer|windows|laptop|machine|desktop)\b/i.test(
        strippedLead,
      )
    ) {
      detectedAction = 'shutdown';
    } else if (
      /\b(?:put\s+(?:the\s+|my\s+)?(?:pc|computer|windows|laptop)\s+to\s+sleep|go\s+to\s+sleep|suspend\s+(?:the\s+|my\s+)?(?:pc|computer|windows|laptop))\b/i.test(
        strippedLead,
      ) ||
      (/\bsleep\b/i.test(strippedLead) &&
        (mentionsExplicitPc ||
          /^(?:sleep|no\s+no\s+.*sleep|\d+\s*[smh].*sleep|sleep\s+(?:in|after|now))/i.test(
            strippedLead,
          )))
    ) {
      detectedAction = 'sleep';
    } else if (
      /\block\s+(?:the\s+|my\s+)?(?:pc|computer|windows|laptop|screen|desktop|workstation)\b/i.test(
        strippedLead,
      ) ||
      /^lock$/i.test(strippedLead)
    ) {
      detectedAction = 'lock';
    }

    if (detectedAction) {
      const delaySeconds = parseDelaySeconds(strippedLead);
      const isCorrection = /^(?:no+\b|nope\b|wait\b|change\b|update\b|make\s+it\b|actually\b)/i.test(
        strippedLead,
      );
      return {
        kind: 'power',
        action: detectedAction,
        delaySeconds,
        ...(remindBeforeSeconds ? { remindBeforeSeconds } : {}),
        ...(isCorrection ? { isUpdate: true } : {}),
      };
    }

    // 4b. Update active timer duration without repeating the power word ("change timer to 10s", "no no 10s", "make it 2 min")
    const looksLikeTimerUpdate =
      /^(?:(?:no+|nope|wait|actually)[, ]+)?(?:change|update|set|make|switch|move|extend|shorten)\s+(?:the\s+)?(?:timer|it|that|countdown)?\s*(?:to|for|in)?\s*\d+/i.test(
        strippedLead,
      ) ||
      /^(?:change|update)\s+(?:the\s+)?timer\b/i.test(strippedLead);
    if (looksLikeTimerUpdate) {
      const delaySeconds = parseDelaySeconds(strippedLead);
      if (delaySeconds > 0) {
        return {
          kind: 'power',
          action: 'active',
          delaySeconds,
          ...(remindBeforeSeconds ? { remindBeforeSeconds } : {}),
          isUpdate: true,
        };
      }
    }
  }

  // 5. Explicit command runner
  const cmdMatch = strippedLead.match(
    /^(?:run|execute)\s+(?:(powershell|ps|cmd|command|shell)\s+)?(?:command\s+)?[:\-]?\s*(.+)$/i,
  );
  if (cmdMatch && cmdMatch[1] && cmdMatch[2]) {
    const shellToken = cmdMatch[1].toLowerCase();
    return {
      kind: 'run_command',
      shell: shellToken === 'cmd' ? 'cmd' : 'powershell',
      command: cmdMatch[2].trim().replace(/^["'`]|["'`]$/g, ''),
    };
  }

  // 6. Close / force close apps
  const closeMatch = strippedLead.match(
    /^(?:(force(?:\s+close|\s+quit|\s+kill)?|kill)\s+|(?:close|quit|exit)\s+)(?:the\s+|app\s+)?([a-zA-Z0-9 ._\-]{2,42}?)(?:\s+app)?$/i,
  );
  if (closeMatch) {
    const isForce = Boolean(closeMatch[1]);
    const appName = closeMatch[2].trim();
    if (
      appName &&
      !/^(?:this|it|that|chat|settings|panel|menu|music|song|track|queue|aria|discord\s+dm)$/i.test(
        appName,
      )
    ) {
      return { kind: 'close_app', app: appName, force: isForce };
    }
  }

  // 7. Open / launch apps (avoid hijacking URLs, settings, or music play requests)
  const openMatch = strippedLead.match(
    /^(?:open|launch|start)\s+(?:the\s+|app\s+)?([a-zA-Z0-9 ._\-]{2,42}?)(?:\s+app)?$/i,
  );
  if (openMatch) {
    const appName = openMatch[1].trim();
    if (
      appName &&
      !/^(?:settings|memory|lists?|mini\s*db|controls?|queue|music|song|track|chat|new\s+chat|tunnel|logs?|web\s*ui|dashboard)$/i.test(
        appName,
      )
    ) {
      return { kind: 'open_app', app: appName };
    }
  }

  return null;
}


