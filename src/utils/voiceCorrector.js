import {
  applyCorrectionFeedback,
  extractCorePhraseFromCommand,
  normalizePhrase,
} from './miniDb';

/**
 * Build a compact Mini DB + queue context packet for the fast transcript corrector.
 * @param {import('../types/chat').MiniDbData} miniDb
 * @param {import('../types/chat').PcPlaybackState | null | undefined} pcState
 */
export function buildVoiceCorrectorContext(miniDb, pcState) {
  const history = Array.isArray(miniDb?.history) ? miniDb.history : [];
  const aliases = Array.isArray(miniDb?.aliases) ? miniDb.aliases : [];
  const lists = Array.isArray(miniDb?.lists) ? miniDb.lists : [];
  const queue = Array.isArray(pcState?.queue) ? pcState.queue : [];

  return {
    recentHistory: history.slice(0, 15).map((h) => ({
      title: h.resolvedTitle,
      query: h.query,
      videoId: h.videoId || null,
    })),
    topAliases: aliases
      .filter((a) => a.weight >= 0.8)
      .slice(0, 15)
      .map((a) => ({
        phrase: a.phrase,
        targetTitle: a.targetTitle,
        targetQuery: a.targetQuery,
      })),
    currentQueue: queue.slice(0, 10).map((q) => ({
      title: q.title || q.query,
      query: q.query,
    })),
    savedLists: lists.slice(0, 10).map((l) => l.name),
  };
}

/**
 * Fast local + Gemini Flash-Lite phonetic/Singlish transcript corrector.
 * @param {string} rawText
 * @param {import('../types/chat').MiniDbData} miniDb
 * @param {import('../types/chat').PcPlaybackState | null | undefined} pcState
 * @param {{ apiUrl?: string; apiUrls?: string[]; webBridgeUrl?: string }} [options]
 */
export async function correctVoiceTranscript(
  rawText,
  miniDb,
  pcState,
  options = {},
) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return {
      rawText: trimmed,
      correctedText: trimmed,
      confidence: 1,
      changed: false,
      reason: 'Empty transcript',
      source: 'local',
    };
  }

  // Skip URLs
  if (/^https?:\/\//i.test(trimmed)) {
    return {
      rawText: trimmed,
      correctedText: trimmed,
      confidence: 1,
      changed: false,
      reason: 'URL passed directly',
      source: 'local',
    };
  }

  // 1. Instant local Mini DB learned alias fast-path (zero API latency)
  const normRaw = normalizePhrase(trimmed);
  const coreRaw = normalizePhrase(extractCorePhraseFromCommand(trimmed));
  const aliases = Array.isArray(miniDb?.aliases) ? miniDb.aliases : [];

  const exactFullAlias = aliases.find(
    (a) => a.weight >= 1.5 && a.normalizedPhrase === normRaw,
  );
  if (exactFullAlias && exactFullAlias.targetQuery) {
    const changed =
      normalizePhrase(exactFullAlias.targetQuery) !== normRaw;
    return {
      rawText: trimmed,
      correctedText: exactFullAlias.targetQuery,
      confidence: 0.96,
      changed,
      reason: 'Instant Mini DB alias match',
      source: 'mini_db',
    };
  }

  // Check if a leading command ("play ..." / "queue ...") wraps a learned alias
  const cmdPrefixMatch = trimmed.match(
    /^(play|queue|add|next play)\s+(.+)$/i,
  );
  if (cmdPrefixMatch && coreRaw) {
    const matchedCore = aliases.find(
      (a) => a.weight >= 1.5 && a.normalizedPhrase === coreRaw,
    );
    if (matchedCore && matchedCore.targetQuery) {
      const rebuilt = `${cmdPrefixMatch[1]} ${matchedCore.targetQuery}`;
      const changed = normalizePhrase(rebuilt) !== normRaw;
      return {
        rawText: trimmed,
        correctedText: rebuilt,
        confidence: 0.95,
        changed,
        reason: 'Instant Mini DB track alias match',
        source: 'mini_db',
      };
    }
  }

  // 2. Fast Gemini Flash-Lite phonetic + Mini DB context cleaner
  const candidateUrls = [];
  if (Array.isArray(options?.apiUrls)) {
    for (const u of options.apiUrls) {
      if (typeof u === 'string' && u.trim() && !candidateUrls.includes(u.trim())) {
        candidateUrls.push(u.trim());
      }
    }
  }
  if (typeof options?.apiUrl === 'string' && options.apiUrl.trim()) {
    const u = options.apiUrl.trim();
    if (!candidateUrls.includes(u)) candidateUrls.push(u);
  }
  if (candidateUrls.length === 0) {
    candidateUrls.push('/api/ai/correct-transcript');
  }

  const headers = { 'Content-Type': 'application/json' };
  if (typeof options?.webBridgeUrl === 'string' && options.webBridgeUrl.trim()) {
    headers['X-Aria-Web-Bridge'] = options.webBridgeUrl.trim();
  }

  for (const endpoint of candidateUrls) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          rawText: trimmed,
          miniDbContext: buildVoiceCorrectorContext(miniDb, pcState),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        continue;
      }

      const correctedText =
        typeof data.correctedText === 'string' && data.correctedText.trim()
          ? data.correctedText.trim()
          : trimmed;
      const confidence =
        typeof data.confidence === 'number' && Number.isFinite(data.confidence)
          ? Math.max(0, Math.min(1, data.confidence))
          : 0.9;
      const changed =
        typeof data.changed === 'boolean'
          ? data.changed
          : normalizePhrase(correctedText) !== normRaw;

      return {
        rawText: trimmed,
        correctedText,
        confidence,
        changed,
        reason: typeof data.reason === 'string' ? data.reason : '',
        source: 'gemini',
      };
    } catch {
      // Try next candidate URL
    }
  }

  return {
    rawText: trimmed,
    correctedText: trimmed,
    confidence: 0.9,
    changed: false,
    reason: 'Offline; kept raw transcript',
    source: 'fallback',
  };
}

/**
 * Auto-train Mini DB alias whenever a voice correction succeeds or user edits a transcript before sending.
 * @param {import('../types/chat').MiniDbData} miniDb
 * @param {string} rawPhrase
 * @param {string} correctedPhrase
 */
export function trainVoiceAlias(miniDb, rawPhrase, correctedPhrase) {
  const rawClean = String(rawPhrase || '').trim();
  const fixedClean = String(correctedPhrase || '').trim();
  if (!rawClean || !fixedClean) return miniDb;
  if (normalizePhrase(rawClean) === normalizePhrase(fixedClean)) return miniDb;

  // If both start with "play " or "queue ", train the core track phrase too so it generalizes across play/queue
  const rawCmd = rawClean.match(/^(play|queue|add)\s+(.+)$/i);
  const fixedCmd = fixedClean.match(/^(play|queue|add)\s+(.+)$/i);

  if (
    rawCmd &&
    fixedCmd &&
    rawCmd[1].toLowerCase() === fixedCmd[1].toLowerCase() &&
    rawCmd[2].trim().length >= 2 &&
    fixedCmd[2].trim().length >= 2
  ) {
    return applyCorrectionFeedback(miniDb, {
      wrongPhrase: rawCmd[2].trim(),
      chosenQuery: fixedCmd[2].trim(),
      chosenTitle: fixedCmd[2].trim(),
    });
  }

  return applyCorrectionFeedback(miniDb, {
    wrongPhrase: rawClean,
    chosenQuery: fixedClean,
    chosenTitle: fixedClean,
  });
}
