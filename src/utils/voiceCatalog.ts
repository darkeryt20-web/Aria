export type VoiceSourceTag = 'os' | 'chrome' | 'edge' | 'google' | 'ai';

export type VoiceCategoryId =
  | 'all'
  | 'powered_ai'
  | 'anime'
  | 'sinhala'
  | 'en_si_best';

export type VoiceModeId =
  | 'single'
  | 'anime'
  | 'sinhala'
  | 'en_si_best'
  | 'powered_ai';

export interface OsVoicePayload {
  name: string;
  lang: string;
  gender?: string;
  age?: string;
  description?: string;
  source?: 'os';
}

export interface AiVoicePayload {
  id: string;
  name: string;
  lang: string;
  source: 'ai';
  provider: string;
  voiceId: string;
  anime?: boolean;
}

export interface UnifiedVoiceEntry {
  id: string;
  name: string;
  description?: string;
  lang: string;
  source: VoiceSourceTag;
  sources: VoiceSourceTag[];
  categories: VoiceCategoryId[];
  mode: VoiceModeId;
  isPreset?: boolean;
  presetKind?: 'en_si_best' | 'sinhala_best' | 'anime_sweet' | 'anime_genki' | 'anime_calm' | 'ai_neural';
  voiceURI?: string;
  osVoiceName?: string;
  aiProvider?: string;
  aiVoiceId?: string;
  defaultRate?: number;
  defaultPitch?: number;
  englishVoiceId?: string;
  sinhalaVoiceId?: string;
  englishVoiceLabel?: string;
  sinhalaVoiceLabel?: string;
  score: number;
}

export interface VoiceCategoryMeta {
  id: VoiceCategoryId;
  label: string;
  shortLabel: string;
}

export const VOICE_CATEGORIES: VoiceCategoryMeta[] = [
  { id: 'all', label: 'All Voices', shortLabel: 'All' },
  { id: 'powered_ai', label: 'Powered AI', shortLabel: 'Powered AI' },
  { id: 'anime', label: 'Anime Voice', shortLabel: 'Anime Voice' },
  { id: 'sinhala', label: 'Sinhala Speak', shortLabel: 'Sinhala Speak' },
  { id: 'en_si_best', label: 'English + Sinhala Best Speak', shortLabel: 'EN + SI Best' },
];

export const SINHALA_SCRIPT_RE = /[\u0D80-\u0DFF]/;

export function isSinhalaLangOrName(lang = '', name = ''): boolean {
  const l = String(lang || '').toLowerCase();
  const n = String(name || '').toLowerCase();
  return /^si(?:$|[-_])/.test(l) || /\bsinhala\b|\bsinhalese\b|si[-_]?lk/.test(n);
}

export function isEnglishLang(lang = ''): boolean {
  return /^en(?:$|[-_])/i.test(String(lang || ''));
}

export function detectBrowserVoiceSource(voice: { name?: string; voiceURI?: string; localService?: boolean }): VoiceSourceTag {
  const name = String(voice?.name || '').toLowerCase();
  const uri = String(voice?.voiceURI || '').toLowerCase();
  const combined = `${name} ${uri}`;

  if (
    /edge|online\s*\(natural\)/.test(combined) ||
    (/microsoft/.test(combined) && /aria|jenny|sonia|ava|emma|libby|guy|ryan|natasha|thilini|sameera/.test(combined))
  ) {
    return 'edge';
  }
  if (/google/.test(combined)) {
    return 'google';
  }
  if (/chrome/.test(combined)) {
    return 'chrome';
  }
  if (voice?.localService === false && !/microsoft/.test(combined)) {
    return 'chrome';
  }
  return 'os';
}

export function getSourceBadgeLabel(source: VoiceSourceTag): string {
  switch (source) {
    case 'edge':
      return 'Edge';
    case 'chrome':
      return 'Chrome';
    case 'google':
      return 'Google';
    case 'ai':
      return 'AI';
    default:
      return 'OS';
  }
}

export function scoreEnglishVoice(entry: { name: string; lang: string; source: VoiceSourceTag }): number {
  const name = entry.name.toLowerCase();
  let score = 0;
  if (!isEnglishLang(entry.lang)) return -100;

  // Engine quality ranking: Edge Natural > AI > Google > Chrome > OS desktop
  if (entry.source === 'edge') score += 70;
  else if (entry.source === 'ai') score += 65;
  else if (entry.source === 'google') score += 56;
  else if (entry.source === 'chrome') score += 48;
  else score += 32;

  if (/natural|neural|online/.test(name)) score += 28;
  if (/\baria\b|\bjenny\b|\bava\b|\bemma\b|\bsonia\b|\bsamantha\b|\banna\b|\bbella\b|\brachel\b/.test(name)) score += 20;
  if (/female|zira|hazel|libby|susan|heera/.test(name)) score += 10;
  if (/^en[-_]us$/i.test(entry.lang)) score += 8;
  else if (/^en[-_]gb$/i.test(entry.lang)) score += 6;
  return score;
}

export function scoreSinhalaVoice(entry: { name: string; lang: string; source: VoiceSourceTag }): number {
  if (!isSinhalaLangOrName(entry.lang, entry.name)) return -100;
  const name = entry.name.toLowerCase();
  let score = 50;
  if (entry.source === 'edge') score += 38;
  else if (entry.source === 'google') score += 34;
  else if (entry.source === 'ai') score += 32;
  else if (entry.source === 'chrome') score += 26;
  else score += 18;
  if (/natural|neural|online|thilini/.test(name)) score += 20;
  if (/^si[-_]lk$/i.test(entry.lang)) score += 12;
  return score;
}

function normalizeDedupKey(name: string, lang: string, source: VoiceSourceTag): string {
  return `${source}::${name.toLowerCase().replace(/[^a-z0-9]+/g, '')}::${lang.toLowerCase().replace('_', '-')}`;
}

export function splitMixedLanguageSegments(text: string): Array<{ text: string; lang: 'si' | 'en' }> {
  const input = String(text || '').trim();
  if (!input) return [];
  if (!SINHALA_SCRIPT_RE.test(input)) {
    return [{ text: input, lang: 'en' }];
  }
  const tokens = input.split(/(\s+)/);
  const segments: Array<{ text: string; lang: 'si' | 'en' }> = [];
  let currentLang: 'si' | 'en' | null = null;
  let buffer = '';

  const flush = () => {
    const clean = buffer.trim();
    if (clean && currentLang) {
      segments.push({ text: clean, lang: currentLang });
    }
    buffer = '';
  };

  for (const tok of tokens) {
    if (!tok) continue;
    if (/^\s+$/.test(tok)) {
      buffer += tok;
      continue;
    }
    const isSi = SINHALA_SCRIPT_RE.test(tok);
    const hasAlpha = /[a-zA-Z]/.test(tok);
    const nextLang: 'si' | 'en' = isSi ? 'si' : hasAlpha ? 'en' : currentLang || 'en';
    if (currentLang === null) {
      currentLang = nextLang;
    } else if (nextLang !== currentLang) {
      flush();
      currentLang = nextLang;
    }
    buffer += tok;
  }
  flush();
  return segments.length > 0 ? segments : [{ text: input, lang: 'en' }];
}

export function buildUnifiedVoiceCatalog(params: {
  browserVoices?: SpeechSynthesisVoice[];
  osVoices?: OsVoicePayload[];
  aiVoices?: AiVoicePayload[];
}): {
  entries: UnifiedVoiceEntry[];
  bestEnglish: UnifiedVoiceEntry | null;
  bestSinhala: UnifiedVoiceEntry | null;
  counts: Record<VoiceCategoryId, number>;
} {
  const browserVoices = Array.isArray(params.browserVoices) ? params.browserVoices : [];
  const osVoices = Array.isArray(params.osVoices) ? params.osVoices : [];
  const aiVoices = Array.isArray(params.aiVoices) ? params.aiVoices : [];

  const dedupMap = new Map<string, UnifiedVoiceEntry>();

  const upsert = (entry: UnifiedVoiceEntry) => {
    const key = normalizeDedupKey(entry.name, entry.lang, entry.source);
    const existing = dedupMap.get(key);
    if (!existing) {
      dedupMap.set(key, entry);
      return;
    }
    // Prefer richer entry with browser voiceURI if available
    if (!existing.voiceURI && entry.voiceURI) {
      dedupMap.set(key, {
        ...entry,
        sources: Array.from(new Set([...existing.sources, ...entry.sources])),
        categories: Array.from(new Set([...existing.categories, ...entry.categories])),
      });
    }
  };

  // 1. Real browser / Edge / Chrome / Google voices
  for (const v of browserVoices) {
    if (!v || !v.name) continue;
    const source = detectBrowserVoiceSource(v);
    const lang = String(v.lang || 'en-US');
    const isSi = isSinhalaLangOrName(lang, v.name);
    const isEn = isEnglishLang(lang);
    const isAnimeCandidate =
      isEn && /aria|jenny|ava|emma|sonia|bella|libby|samantha|google uk english female|zira/i.test(v.name);
    const isNatural = /natural|neural|online/i.test(v.name) || source === 'edge';
    const categories: VoiceCategoryId[] = ['all'];
    if (isNatural || source === 'google') categories.push('powered_ai');
    if (isAnimeCandidate) categories.push('anime');
    if (isSi) categories.push('sinhala');
    if (isSi || isEn) categories.push('en_si_best');

    const baseScore = isSi
      ? scoreSinhalaVoice({ name: v.name, lang, source })
      : isEn
        ? scoreEnglishVoice({ name: v.name, lang, source })
        : 10;

    upsert({
      id: `browser:${v.voiceURI}`,
      name: v.name,
      lang,
      source,
      sources: [source],
      categories,
      mode: isSi ? 'sinhala' : 'single',
      voiceURI: v.voiceURI,
      score: baseScore,
    });
  }

  // 2. Real OS / Windows SAPI voices from pc-agent
  for (const ov of osVoices) {
    if (!ov || !ov.name) continue;
    const lang = String(ov.lang || 'en-US');
    const isSi = isSinhalaLangOrName(lang, ov.name);
    const isEn = isEnglishLang(lang);
    const categories: VoiceCategoryId[] = ['all'];
    if (isSi) categories.push('sinhala');
    if (isSi || isEn) categories.push('en_si_best');
    if (isEn && /female/i.test(String(ov.gender || ''))) categories.push('anime');

    upsert({
      id: `os:${ov.name}`,
      name: ov.name,
      description: ov.description || (ov.gender ? `${ov.gender} system voice` : 'Local OS speech voice'),
      lang,
      source: 'os',
      sources: ['os'],
      categories,
      mode: isSi ? 'sinhala' : 'single',
      osVoiceName: ov.name,
      score: isSi
        ? scoreSinhalaVoice({ name: ov.name, lang, source: 'os' })
        : isEn
          ? scoreEnglishVoice({ name: ov.name, lang, source: 'os' })
          : 8,
    });
  }

  // 3. Configured external AI / Neural provider voices (e.g. ElevenLabs)
  for (const av of aiVoices) {
    if (!av || !av.id) continue;
    const categories: VoiceCategoryId[] = ['all', 'powered_ai', 'en_si_best'];
    if (av.anime) categories.push('anime');
    if (isSinhalaLangOrName(av.lang, av.name)) categories.push('sinhala');
    upsert({
      id: av.id,
      name: av.name,
      description: `Neural AI (${av.provider})`,
      lang: av.lang || 'en-US',
      source: 'ai',
      sources: ['ai'],
      categories,
      mode: av.anime ? 'anime' : 'powered_ai',
      aiProvider: av.provider,
      aiVoiceId: av.voiceId,
      score: 120,
    });
  }

  const rawEntries = Array.from(dedupMap.values());

  // Rank best English & best Sinhala voices across ALL sources
  const englishCandidates = rawEntries
    .filter((e) => isEnglishLang(e.lang))
    .sort((a, b) => scoreEnglishVoice(b) - scoreEnglishVoice(a));
  const sinhalaCandidates = rawEntries
    .filter((e) => isSinhalaLangOrName(e.lang, e.name))
    .sort((a, b) => scoreSinhalaVoice(b) - scoreSinhalaVoice(a));

  const bestEnglish = englishCandidates[0] || rawEntries[0] || null;
  const bestSinhala = sinhalaCandidates[0] || null;

  // Smart presets so every category tab is rich, functional & one-click activatable
  const presets: UnifiedVoiceEntry[] = [
    {
      id: 'preset:en_si_best',
      name: 'English + Sinhala Best Speak',
      description: bestSinhala
        ? `Auto-pairs ${bestEnglish?.name || 'best English'} + ${bestSinhala.name}`
        : `Auto-pairs ${bestEnglish?.name || 'best English'} with Sinhala fallback routing`,
      lang: 'en-US + si-LK',
      source: 'ai',
      sources: Array.from(
        new Set([
          bestEnglish?.source || 'ai',
          ...(bestSinhala ? [bestSinhala.source] : []),
        ]),
      ),
      categories: ['all', 'powered_ai', 'sinhala', 'en_si_best'],
      mode: 'en_si_best',
      isPreset: true,
      presetKind: 'en_si_best',
      englishVoiceId: bestEnglish?.id,
      sinhalaVoiceId: bestSinhala?.id,
      englishVoiceLabel: bestEnglish?.name,
      sinhalaVoiceLabel: bestSinhala?.name || undefined,
      defaultRate: 1.02,
      defaultPitch: 1.0,
      score: 1000,
    },
    {
      id: 'preset:ai_neural',
      name: 'Aria Powered AI Voice',
      description: bestEnglish
        ? `Best natural voice: ${bestEnglish.name}`
        : 'Uses the clearest available neural voice automatically',
      lang: bestEnglish?.lang || 'en-US',
      source: bestEnglish?.source === 'ai' ? 'ai' : bestEnglish?.source || 'ai',
      sources: ['ai', ...(bestEnglish ? [bestEnglish.source] : [])],
      categories: ['all', 'powered_ai'],
      mode: 'powered_ai',
      isPreset: true,
      presetKind: 'ai_neural',
      voiceURI: bestEnglish?.voiceURI,
      osVoiceName: bestEnglish?.osVoiceName,
      aiProvider: bestEnglish?.aiProvider,
      aiVoiceId: bestEnglish?.aiVoiceId,
      defaultRate: 1.02,
      defaultPitch: 1.03,
      score: 960,
    },
    {
      id: 'preset:anime_sweet',
      name: 'Anime Sweet (Aria)',
      description: 'Bright, expressive anime tone tuned on your clearest female voice',
      lang: bestEnglish?.lang || 'en-US',
      source: 'ai',
      sources: ['ai', ...(bestEnglish ? [bestEnglish.source] : [])],
      categories: ['all', 'anime', 'powered_ai'],
      mode: 'anime',
      isPreset: true,
      presetKind: 'anime_sweet',
      voiceURI: bestEnglish?.voiceURI,
      osVoiceName: bestEnglish?.osVoiceName,
      defaultRate: 1.08,
      defaultPitch: 1.28,
      score: 940,
    },
    {
      id: 'preset:anime_genki',
      name: 'Anime Energetic (Genki)',
      description: 'Upbeat, lively anime cadence with slightly faster pacing',
      lang: bestEnglish?.lang || 'en-US',
      source: 'ai',
      sources: ['ai', ...(bestEnglish ? [bestEnglish.source] : [])],
      categories: ['all', 'anime'],
      mode: 'anime',
      isPreset: true,
      presetKind: 'anime_genki',
      voiceURI: bestEnglish?.voiceURI,
      osVoiceName: bestEnglish?.osVoiceName,
      defaultRate: 1.15,
      defaultPitch: 1.35,
      score: 930,
    },
    {
      id: 'preset:anime_calm',
      name: 'Anime Soft & Calm',
      description: 'Gentle, relaxed companion voice ideal for late-night listening',
      lang: bestEnglish?.lang || 'en-US',
      source: 'ai',
      sources: ['ai', ...(bestEnglish ? [bestEnglish.source] : [])],
      categories: ['all', 'anime'],
      mode: 'anime',
      isPreset: true,
      presetKind: 'anime_calm',
      voiceURI: bestEnglish?.voiceURI,
      osVoiceName: bestEnglish?.osVoiceName,
      defaultRate: 0.96,
      defaultPitch: 1.18,
      score: 920,
    },
    {
      id: 'preset:sinhala_best',
      name: 'Sinhala Best Speak',
      description: bestSinhala
        ? `Auto-selected Sinhala voice: ${bestSinhala.name}`
        : 'Uses si-LK system/browser routing (install a Sinhala pack for native accent)',
      lang: bestSinhala?.lang || 'si-LK',
      source: bestSinhala?.source || 'os',
      sources: [bestSinhala?.source || 'os'],
      categories: ['all', 'sinhala'],
      mode: 'sinhala',
      isPreset: true,
      presetKind: 'sinhala_best',
      voiceURI: bestSinhala?.voiceURI,
      osVoiceName: bestSinhala?.osVoiceName,
      defaultRate: 0.98,
      defaultPitch: 1.0,
      score: 910,
    },
  ];

  const sortedRaw = [...rawEntries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.name.localeCompare(b.name);
  });

  const entries = [...presets, ...sortedRaw];
  const counts: Record<VoiceCategoryId, number> = {
    all: entries.length,
    powered_ai: entries.filter((e) => e.categories.includes('powered_ai')).length,
    anime: entries.filter((e) => e.categories.includes('anime')).length,
    sinhala: entries.filter((e) => e.categories.includes('sinhala')).length,
    en_si_best: entries.filter((e) => e.categories.includes('en_si_best')).length,
  };

  return { entries, bestEnglish, bestSinhala, counts };
}

export function getSampleTextForVoice(entry: UnifiedVoiceEntry | null, userName = 'there'): string {
  const safeName = String(userName || 'there').trim() || 'there';
  if (!entry) {
    return `Hello ${safeName}, Aria voice output is active and ready.`;
  }
  if (entry.mode === 'en_si_best' || entry.presetKind === 'en_si_best') {
    return `Hi ${safeName}! ආයුබෝවන්! English and Sinhala best speak mode is active now.`;
  }
  if (entry.mode === 'sinhala' || entry.presetKind === 'sinhala_best' || isSinhalaLangOrName(entry.lang, entry.name)) {
    return `ආයුබෝවන් ${safeName}, ආරියා සිංහල හඬ දැන් සක්‍රීයයි.`;
  }
  if (entry.presetKind === 'anime_genki') {
    return `Hey hey ${safeName}! Aria's energetic anime voice is ready — let's play something awesome!`;
  }
  if (entry.presetKind === 'anime_calm') {
    return `Hello ${safeName}. Aria's soft anime voice is active whenever you need me.`;
  }
  if (entry.mode === 'anime' || entry.presetKind === 'anime_sweet') {
    return `Yay! Hello ${safeName}! Aria's anime voice mode is active and ready to help you!`;
  }
  return `Hello ${safeName}, ${entry.name} is now active and ready.`;
}
