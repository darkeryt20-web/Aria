import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildUnifiedVoiceCatalog,
  getSampleTextForVoice,
  isSinhalaLangOrName,
  splitMixedLanguageSegments,
} from '../utils/voiceCatalog';

const TTS_MUTED_KEY = 'aria_tts_muted_v1';
const TTS_VOICE_KEY = 'aria_tts_voice_v1';
const TTS_UNIFIED_VOICE_ID_KEY = 'aria_tts_unified_voice_id_v1';
const TTS_VOICE_MODE_KEY = 'aria_tts_voice_mode_v1';
const TTS_RATE_KEY = 'aria_tts_rate_v1';
const TTS_PITCH_KEY = 'aria_tts_pitch_v1';
const TTS_DUCKING_KEY = 'aria_tts_ducking_v1';

const SINHALA_SCRIPT_RE = /[\u0D80-\u0DFF]/;

function buildWordVisemes(word) {
  const cleaned = String(word || '')
    .toLowerCase()
    .replace(/[^a-z\u0d80-\u0dff]/g, '');
  if (!cleaned) return ['rest'];
  const seq = [];
  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (/[a\u0d85\u0d86\u0dcf\u0dd0\u0dd1]/.test(ch)) {
      seq.push('aa');
    } else if (/[ei\u0d89\u0d8a\u0d91\u0d92\u0dd2\u0dd3\u0dd9\u0dda]/.test(ch)) {
      seq.push('ee');
    } else if (/[o\u0d94\u0d95\u0ddc\u0ddd]/.test(ch)) {
      seq.push('oh');
    } else if (/[uw\u0d8b\u0d8c\u0dd4\u0dd6]/.test(ch)) {
      seq.push('uw');
    } else if (/[mbpfv\u0db8\u0db6\u0db4\u0dc0]/.test(ch)) {
      seq.push('mbp');
    } else if (seq.length === 0 || seq[seq.length - 1] === 'mbp') {
      seq.push('aa');
    }
  }
  return seq.length > 0 ? seq.slice(0, 6) : ['aa'];
}

function getVisemeShape(viseme, openness) {
  const open = Math.max(0, Math.min(1, openness));
  switch (viseme) {
    case 'aa':
      return {
        mouthOpen: 0.36 + open * 0.64,
        mouthWidth: 0.64,
        jawDrop: 0.32 + open * 0.68,
        lipCurve: 0.12,
      };
    case 'ee':
      return {
        mouthOpen: 0.22 + open * 0.4,
        mouthWidth: 0.92,
        jawDrop: 0.14 + open * 0.32,
        lipCurve: 0.62,
      };
    case 'oh':
      return {
        mouthOpen: 0.34 + open * 0.56,
        mouthWidth: 0.38,
        jawDrop: 0.28 + open * 0.55,
        lipCurve: -0.25,
      };
    case 'uw':
      return {
        mouthOpen: 0.18 + open * 0.34,
        mouthWidth: 0.26,
        jawDrop: 0.14 + open * 0.28,
        lipCurve: -0.35,
      };
    case 'mbp':
      return {
        mouthOpen: 0.03 + open * 0.08,
        mouthWidth: 0.7,
        jawDrop: 0.04,
        lipCurve: 0.04,
      };
    default:
      return {
        mouthOpen: 0,
        mouthWidth: 0.58,
        jawDrop: 0,
        lipCurve: 0.16,
      };
  }
}

function readBoolStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return raw === 'true';
  } catch {
    return fallback;
  }
}

function readNumStorage(key, fallback, min, max) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const n = Number(raw);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  } catch {
    return fallback;
  }
}

function readStringStorage(key, fallback) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

export function sanitizeSpeechText(raw) {
  if (!raw || typeof raw !== 'string') return '';

  let cleaned = raw
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\[[A-Z0-9_:-]{3,}\]/g, ' ')
    .replace(/^[#>*-]+\s*/gm, '')
    .replace(/[*_~]+/g, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}]/gu, '')
    .replace(/\r?\n+/g, '. ')
    .replace(/\s+\./g, '.')
    .replace(/\.\s*\./g, '.')
    .replace(/\s+/g, ' ')
    .replace(/\s*\.$/, '')
    .trim();

  if (cleaned.length > 650) {
    cleaned = `${cleaned.slice(0, 645).replace(/\s+\S*$/, '')}.`;
  }

  return cleaned;
}

function splitSpeechChunks(text, maxLen = 210) {
  if (!text) return [];
  if (text.length <= maxLen) return [text];

  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  const chunks = [];
  let current = '';

  for (const s of sentences) {
    if (!current) {
      current = s;
    } else if (current.length + 1 + s.length <= maxLen) {
      current = `${current} ${s}`;
    } else {
      chunks.push(current);
      current = s;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function findSinhalaVoice(voiceList) {
  if (!Array.isArray(voiceList) || voiceList.length === 0) return null;
  return (
    voiceList.find((v) => /^si[-_]?lk$/i.test(v.lang || '')) ||
    voiceList.find((v) => /^si(?:$|[-_])/i.test(v.lang || '')) ||
    voiceList.find((v) => /sinhala/i.test(v.name || '')) ||
    null
  );
}

export function sortBrowserVoices(voiceList) {
  if (!Array.isArray(voiceList)) return [];
  const scoreVoice = (v) => {
    const lang = String(v?.lang || '').toLowerCase();
    const name = String(v?.name || '').toLowerCase();
    if (/^si[-_]?lk$/.test(lang) || /^si(?:$|[-_])/.test(lang) || /sinhala/.test(name)) {
      return 1;
    }
    if (/^en/.test(lang) && /natural|aria|jenny|sonia|google|samantha|ava|emma|libby/.test(name)) {
      return 0;
    }
    if (/^en/.test(lang)) {
      return 2;
    }
    return 3;
  };
  return [...voiceList].sort((a, b) => {
    const diff = scoreVoice(a) - scoreVoice(b);
    if (diff !== 0) return diff;
    return String(a?.name || '').localeCompare(String(b?.name || ''));
  });
}

/**
 * Unified multi-source TTS engine (Browser/Chrome/Edge/Google + OS SAPI + AI provider)
 * wired directly into AI Girl Face lip-sync telemetry and zero-overlap switching.
 * @param {object} [options]
 * @param {boolean} [options.isPcConnected]
 * @param {boolean} [options.isMusicPlaying]
 * @param {number} [options.musicVolume]
 * @param {((level: number) => void) | null} [options.onDuckVolume]
 * @param {string} [options.agentBaseUrl]
 * @param {string} [options.initialVoiceId]
 * @param {string} [options.initialVoiceMode]
 * @param {number | null} [options.initialRate]
 * @param {number | null} [options.initialPitch]
 * @param {((patch: Record<string, unknown>) => void) | null} [options.onVoiceSettingsChange]
 */
export function useAriaSpeech({
  isPcConnected = false,
  isMusicPlaying = false,
  musicVolume = 80,
  onDuckVolume = null,
  agentBaseUrl = 'http://127.0.0.1:3001',
  initialVoiceId = '',
  initialVoiceMode = 'en_si_best',
  initialRate = null,
  initialPitch = null,
  onVoiceSettingsChange = null,
} = {}) {
  const isBrowserTtsSupported =
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance !== 'undefined';

  const [isMuted, setIsMuted] = useState(() => readBoolStorage(TTS_MUTED_KEY, false));
  const [selectedVoiceURI, setSelectedVoiceURI] = useState(() =>
    readStringStorage(TTS_VOICE_KEY, ''),
  );
  const [activeVoiceId, setActiveVoiceIdState] = useState(() =>
    initialVoiceId || readStringStorage(TTS_UNIFIED_VOICE_ID_KEY, 'preset:en_si_best'),
  );
  const [activeVoiceMode, setActiveVoiceModeState] = useState(() =>
    readStringStorage(TTS_VOICE_MODE_KEY, initialVoiceMode || 'en_si_best'),
  );
  const [rate, setRateState] = useState(() =>
    typeof initialRate === 'number' && Number.isFinite(initialRate)
      ? Math.min(1.5, Math.max(0.75, initialRate))
      : readNumStorage(TTS_RATE_KEY, 1.02, 0.75, 1.5),
  );
  const [pitch, setPitchState] = useState(() =>
    typeof initialPitch === 'number' && Number.isFinite(initialPitch)
      ? Math.min(1.4, Math.max(0.75, initialPitch))
      : readNumStorage(TTS_PITCH_KEY, 1.0, 0.75, 1.4),
  );
  const [duckingEnabled, setDuckingEnabledState] = useState(() =>
    readBoolStorage(TTS_DUCKING_KEY, true),
  );
  const [voices, setVoices] = useState(/** @type {SpeechSynthesisVoice[]} */ ([]));
  const [osVoices, setOsVoices] = useState(/** @type {any[]} */ ([]));
  const [aiVoices, setAiVoices] = useState(/** @type {any[]} */ ([]));
  const [aiProviders, setAiProviders] = useState(/** @type {any[]} */ ([]));
  const [isLoadingVoices, setIsLoadingVoices] = useState(false);
  const [voiceFallbackNotice, setVoiceFallbackNotice] = useState(/** @type {string | null} */ (null));
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [aiLevel, setAiLevel] = useState(0);

  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const isMusicPlayingRef = useRef(isMusicPlaying);
  isMusicPlayingRef.current = isMusicPlaying;
  const isPcConnectedRef = useRef(isPcConnected);
  isPcConnectedRef.current = isPcConnected;
  const musicVolumeRef = useRef(musicVolume);
  musicVolumeRef.current = musicVolume;
  const duckingEnabledRef = useRef(duckingEnabled);
  duckingEnabledRef.current = duckingEnabled;
  const onDuckVolumeRef = useRef(onDuckVolume);
  onDuckVolumeRef.current = onDuckVolume;
  const onVoiceSettingsChangeRef = useRef(onVoiceSettingsChange);
  onVoiceSettingsChangeRef.current = onVoiceSettingsChange;
  const agentBaseUrlRef = useRef(agentBaseUrl);
  agentBaseUrlRef.current = agentBaseUrl || 'http://127.0.0.1:3001';

  const activeVoiceIdRef = useRef(activeVoiceId);
  activeVoiceIdRef.current = activeVoiceId;
  const activeVoiceModeRef = useRef(activeVoiceMode);
  activeVoiceModeRef.current = activeVoiceMode;
  const rateRef = useRef(rate);
  rateRef.current = rate;
  const pitchRef = useRef(pitch);
  pitchRef.current = pitch;

  const queueRef = useRef(/** @type {Array<{ text: string; voiceURI?: string | null; osVoiceName?: string | null; aiProvider?: string | null; aiVoiceId?: string | null; langHint?: string | null; rate: number; pitch: number }>} */ ([]));
  const speakingSessionRef = useRef(0);
  const startTimerRef = useRef(/** @type {number | null} */ (null));
  const watchdogTimerRef = useRef(/** @type {number | null} */ (null));
  const cadenceTimerRef = useRef(/** @type {number | null} */ (null));
  const boundaryBoostRef = useRef(0);
  const cadencePhaseRef = useRef(0);
  const spokenKeysRef = useRef(new Set());
  const activeUtteranceRef = useRef(/** @type {SpeechSynthesisUtterance | null} */ (null));
  const activeAudioElRef = useRef(/** @type {HTMLAudioElement | null} */ (null));
  const activeAudioUrlRef = useRef(/** @type {string | null} */ (null));
  const osAbortCtrlRef = useRef(/** @type {AbortController | null} */ (null));
  const speechWarmedRef = useRef(false);

  const chunkMetaRef = useRef({
    text: '',
    startedAt: 0,
    rate: 1.02,
    lastBoundaryAt: 0,
    visemes: /** @type {string[]} */ (['rest']),
    wordStartAt: 0,
    wordDurationMs: 240,
    pausedAtPunctuation: false,
  });

  const speechTelemetryRef = useRef({
    isSpeaking: false,
    level: 0,
    viseme: 'rest',
    mouthOpen: 0,
    mouthWidth: 0.58,
    jawDrop: 0,
    lipCurve: 0.16,
    emphasis: 0,
  });

  const duckStateRef = useRef({
    active: false,
    originalVolume: 80,
    manualOverride: false,
  });

  // Sync persisted config from pc-agent when loaded
  useEffect(() => {
    if (initialVoiceId && initialVoiceId !== activeVoiceIdRef.current) {
      activeVoiceIdRef.current = initialVoiceId;
      setActiveVoiceIdState(initialVoiceId);
      try {
        localStorage.setItem(TTS_UNIFIED_VOICE_ID_KEY, initialVoiceId);
      } catch {
        // Ignore storage error
      }
    }
  }, [initialVoiceId]);

  useEffect(() => {
    if (initialVoiceMode && initialVoiceMode !== activeVoiceModeRef.current) {
      activeVoiceModeRef.current = initialVoiceMode;
      setActiveVoiceModeState(initialVoiceMode);
      try {
        localStorage.setItem(TTS_VOICE_MODE_KEY, initialVoiceMode);
      } catch {
        // Ignore storage error
      }
    }
  }, [initialVoiceMode]);

  const fetchAgentVoices = useCallback(async (forceRefresh = false) => {
    const base = String(agentBaseUrlRef.current || 'http://127.0.0.1:3001').replace(/\/+$/, '');
    if (!base) return;
    setIsLoadingVoices(true);
    try {
      const resp = await fetch(
        `${base}/api/voice/os-voices${forceRefresh ? '?refresh=1' : ''}`,
        { method: 'GET', signal: AbortSignal.timeout(5000) },
      );
      if (!resp.ok) return;
      const data = await resp.json();
      if (data && data.ok) {
        if (Array.isArray(data.voices)) setOsVoices(data.voices);
        if (Array.isArray(data.aiVoices)) setAiVoices(data.aiVoices);
        if (Array.isArray(data.aiProviders)) setAiProviders(data.aiProviders);
      }
    } catch {
      // Agent may not be reachable in pure web preview — keep browser voices working smoothly
    } finally {
      setIsLoadingVoices(false);
    }
  }, []);

  // Load & sort system/browser voices (handling async voiceschanged)
  useEffect(() => {
    if (!isBrowserTtsSupported) return undefined;
    const synth = window.speechSynthesis;

    const refreshBrowserVoices = () => {
      const rawList = synth.getVoices?.() || [];
      const sorted = sortBrowserVoices(rawList);
      setVoices(sorted);
      if (!selectedVoiceURI && sorted.length > 0) {
        const preferred =
          sorted.find((v) => /^en/i.test(v.lang) && /natural|aria|jenny|google|samantha/i.test(v.name)) ||
          sorted.find((v) => /^en/i.test(v.lang)) ||
          sorted[0];
        if (preferred?.voiceURI) {
          setSelectedVoiceURI(preferred.voiceURI);
        }
      }
    };

    refreshBrowserVoices();
    synth.addEventListener?.('voiceschanged', refreshBrowserVoices);
    // Secondary delayed poll for Chromium/Electron builds that populate voices lazily
    const retryTimer = window.setTimeout(refreshBrowserVoices, 650);
    return () => {
      window.clearTimeout(retryTimer);
      synth.removeEventListener?.('voiceschanged', refreshBrowserVoices);
    };
  }, [isBrowserTtsSupported, selectedVoiceURI]);

  // Fetch OS SAPI & configured AI voices from local pc-agent
  useEffect(() => {
    void fetchAgentVoices(false);
  }, [fetchAgentVoices, isPcConnected, agentBaseUrl]);

  const refreshVoiceCatalog = useCallback(async () => {
    if (isBrowserTtsSupported) {
      const rawList = window.speechSynthesis.getVoices?.() || [];
      setVoices(sortBrowserVoices(rawList));
    }
    await fetchAgentVoices(true);
  }, [isBrowserTtsSupported, fetchAgentVoices]);

  const catalog = useMemo(
    () =>
      buildUnifiedVoiceCatalog({
        browserVoices: voices,
        osVoices,
        aiVoices,
      }),
    [voices, osVoices, aiVoices],
  );

  const catalogRef = useRef(catalog);
  catalogRef.current = catalog;

  const activeVoiceEntry = useMemo(
    () =>
      catalog.entries.find((e) => e.id === activeVoiceId) ||
      catalog.entries.find((e) => e.id === 'preset:en_si_best') ||
      catalog.entries[0] ||
      null,
    [catalog.entries, activeVoiceId],
  );

  // Pre-warm speechSynthesis on first user gesture
  useEffect(() => {
    if (!isBrowserTtsSupported) return undefined;
    const warmUp = () => {
      if (speechWarmedRef.current) return;
      speechWarmedRef.current = true;
      try {
        window.speechSynthesis.getVoices?.();
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        const primer = new window.SpeechSynthesisUtterance('');
        primer.volume = 0;
        window.speechSynthesis.speak(primer);
      } catch {
        // Ignore primer error
      }
    };

    window.addEventListener('pointerdown', warmUp, { passive: true, once: true });
    window.addEventListener('keydown', warmUp, { passive: true, once: true });
    window.addEventListener('touchstart', warmUp, { passive: true, once: true });
    return () => {
      window.removeEventListener('pointerdown', warmUp);
      window.removeEventListener('keydown', warmUp);
      window.removeEventListener('touchstart', warmUp);
    };
  }, [isBrowserTtsSupported]);

  const clearTimers = useCallback(() => {
    if (startTimerRef.current !== null) {
      window.clearTimeout(startTimerRef.current);
      startTimerRef.current = null;
    }
    if (watchdogTimerRef.current !== null) {
      window.clearTimeout(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
  }, []);

  const stopCadenceMeter = useCallback(() => {
    if (cadenceTimerRef.current !== null) {
      window.clearInterval(cadenceTimerRef.current);
      cadenceTimerRef.current = null;
    }
    boundaryBoostRef.current = 0;
    speechTelemetryRef.current = {
      isSpeaking: false,
      level: 0,
      viseme: 'rest',
      mouthOpen: 0,
      mouthWidth: 0.58,
      jawDrop: 0,
      lipCurve: 0.16,
      emphasis: 0,
    };
    setAiLevel(0);
  }, []);

  const startCadenceMeter = useCallback(() => {
    if (cadenceTimerRef.current !== null) {
      window.clearInterval(cadenceTimerRef.current);
    }
    cadenceTimerRef.current = window.setInterval(() => {
      const now = performance.now();
      const meta = chunkMetaRef.current;
      cadencePhaseRef.current += 0.36;

      let activeViseme = 'rest';
      let isPausing = false;

      if (meta.lastBoundaryAt > 0 && now - meta.lastBoundaryAt < 650) {
        const wordElapsed = Math.max(0, now - meta.wordStartAt);
        const dur = Math.max(120, meta.wordDurationMs);
        const progress = Math.min(0.999, wordElapsed / dur);
        const idx = Math.floor(progress * meta.visemes.length);
        activeViseme = meta.visemes[idx] || 'aa';
        isPausing = meta.pausedAtPunctuation && wordElapsed > dur * 0.72;
      } else if (meta.text) {
        const charsPerSec = 14 * Math.max(0.75, meta.rate || 1);
        const cursor = Math.floor(((now - meta.startedAt) / 1000) * charsPerSec);
        const safeIdx = Math.min(Math.max(0, cursor), meta.text.length - 1);
        const ch = meta.text[safeIdx] || '';
        if (/[.,!?;:]/.test(ch)) {
          isPausing = true;
          activeViseme = 'rest';
        } else if (ch === ' ') {
          activeViseme = 'mbp';
        } else {
          const restSlice = meta.text.slice(safeIdx).match(/^[^\s.,!?;:]+/);
          const wordSeq = buildWordVisemes(restSlice ? restSlice[0] : ch);
          activeViseme = wordSeq[0] || 'aa';
        }
      }

      const baseWave = isPausing
        ? 0.08
        : 0.38 +
          0.26 * Math.abs(Math.sin(cadencePhaseRef.current)) +
          0.16 * Math.abs(Math.cos(cadencePhaseRef.current * 1.7));
      const boost = boundaryBoostRef.current;
      boundaryBoostRef.current = Math.max(0, boost * 0.68);
      const nextLevel = isPausing
        ? 0.08
        : Math.min(1, Math.max(0.2, baseWave + boost * 0.38));

      const shape = isPausing
        ? { mouthOpen: 0.02, mouthWidth: 0.58, jawDrop: 0.01, lipCurve: 0.14 }
        : getVisemeShape(activeViseme, nextLevel);

      const prevTel = speechTelemetryRef.current;
      speechTelemetryRef.current = {
        isSpeaking: true,
        level: nextLevel,
        viseme: activeViseme,
        mouthOpen: prevTel.mouthOpen + (shape.mouthOpen - prevTel.mouthOpen) * 0.6,
        mouthWidth: prevTel.mouthWidth + (shape.mouthWidth - prevTel.mouthWidth) * 0.48,
        jawDrop: prevTel.jawDrop + (shape.jawDrop - prevTel.jawDrop) * 0.55,
        lipCurve: prevTel.lipCurve + (shape.lipCurve - prevTel.lipCurve) * 0.45,
        emphasis: Math.max(boost * 0.85, prevTel.emphasis * 0.78),
      };

      setAiLevel(nextLevel);
    }, 45);
  }, []);

  const maybeDuckMusic = useCallback(() => {
    if (
      duckStateRef.current.active ||
      !duckingEnabledRef.current ||
      !isPcConnectedRef.current ||
      !isMusicPlayingRef.current ||
      !onDuckVolumeRef.current
    ) {
      return;
    }
    const currentVol = Number(musicVolumeRef.current) || 0;
    if (currentVol <= 18) return;
    const ducked = Math.max(12, Math.round(currentVol * 0.35));
    duckStateRef.current = {
      active: true,
      originalVolume: currentVol,
      manualOverride: false,
    };
    onDuckVolumeRef.current(ducked);
  }, []);

  const restoreMusicVolume = useCallback(() => {
    if (!duckStateRef.current.active) return;
    const { originalVolume, manualOverride } = duckStateRef.current;
    duckStateRef.current.active = false;
    duckStateRef.current.manualOverride = false;
    if (!manualOverride && isPcConnectedRef.current && onDuckVolumeRef.current) {
      onDuckVolumeRef.current(originalVolume);
    }
  }, []);

  const notifyManualVolumeChange = useCallback(() => {
    if (duckStateRef.current.active) {
      duckStateRef.current.manualOverride = true;
    }
  }, []);

  const stopAllExternalSpeech = useCallback(() => {
    if (osAbortCtrlRef.current) {
      try {
        osAbortCtrlRef.current.abort();
      } catch {
        // Ignore abort error
      }
      osAbortCtrlRef.current = null;
      const base = String(agentBaseUrlRef.current || 'http://127.0.0.1:3001').replace(/\/+$/, '');
      if (base) {
        void fetch(`${base}/api/voice/os-stop`, { method: 'POST' }).catch(() => {});
      }
    }
    if (activeAudioElRef.current) {
      try {
        activeAudioElRef.current.pause();
        activeAudioElRef.current.src = '';
      } catch {
        // Ignore pause error
      }
      activeAudioElRef.current = null;
    }
    if (activeAudioUrlRef.current) {
      try {
        URL.revokeObjectURL(activeAudioUrlRef.current);
      } catch {
        // Ignore revoke error
      }
      activeAudioUrlRef.current = null;
    }
  }, []);

  const cancelSpeech = useCallback(() => {
    speakingSessionRef.current += 1;
    queueRef.current = [];
    clearTimers();
    activeUtteranceRef.current = null;
    stopAllExternalSpeech();
    if (isBrowserTtsSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
    setIsSpeaking(false);
    stopCadenceMeter();
    restoreMusicVolume();
  }, [isBrowserTtsSupported, clearTimers, stopAllExternalSpeech, stopCadenceMeter, restoreMusicVolume]);

  const buildUtterancePlan = useCallback(
    (cleanedText, overrideEntry = null) => {
      const cat = catalogRef.current;
      const entry =
        overrideEntry ||
        cat.entries.find((e) => e.id === activeVoiceIdRef.current) ||
        cat.entries.find((e) => e.id === 'preset:en_si_best') ||
        null;

      const effectiveRate = rateRef.current;
      const effectivePitch = pitchRef.current;

      // Mixed English + Sinhala Best Speak: dynamically switch voices by script segment
      if (entry && (entry.mode === 'en_si_best' || entry.presetKind === 'en_si_best')) {
        const segments = splitMixedLanguageSegments(cleanedText);
        const plan = [];
        for (const seg of segments) {
          const chunks = splitSpeechChunks(seg.text);
          const target = seg.lang === 'si' ? cat.bestSinhala : cat.bestEnglish;
          for (const chunk of chunks) {
            plan.push({
              text: chunk,
              voiceURI: target?.voiceURI || null,
              osVoiceName: target?.osVoiceName || null,
              aiProvider: target?.aiProvider || null,
              aiVoiceId: target?.aiVoiceId || null,
              langHint: seg.lang === 'si' ? 'si-LK' : target?.lang || 'en-US',
              rate: effectiveRate,
              pitch: effectivePitch,
            });
          }
        }
        return plan;
      }

      const chunks = splitSpeechChunks(cleanedText);
      const isAnime = entry?.mode === 'anime' || Boolean(entry?.presetKind?.startsWith('anime_'));
      const useRate = isAnime && overrideEntry?.defaultRate ? overrideEntry.defaultRate : effectiveRate;
      const usePitch = isAnime && overrideEntry?.defaultPitch ? overrideEntry.defaultPitch : effectivePitch;

      return chunks.map((chunk) => {
        const isSiChunk = SINHALA_SCRIPT_RE.test(chunk);
        const siFallback = isSiChunk && !isSinhalaLangOrName(entry?.lang || '', entry?.name || '') ? cat.bestSinhala : null;
        const chosen = siFallback || entry;
        return {
          text: chunk,
          voiceURI: chosen?.voiceURI || selectedVoiceURI || null,
          osVoiceName: chosen?.osVoiceName || null,
          aiProvider: chosen?.aiProvider || null,
          aiVoiceId: chosen?.aiVoiceId || null,
          langHint: isSiChunk ? 'si-LK' : chosen?.lang || 'en-US',
          rate: useRate,
          pitch: usePitch,
        };
      });
    },
    [selectedVoiceURI],
  );

  const speakPlan = useCallback(
    (planItems, sessionId, meta = {}) => {
      if (isMutedRef.current || speakingSessionRef.current !== sessionId) {
        setIsSpeaking(false);
        stopCadenceMeter();
        restoreMusicVolume();
        return;
      }

      const maxAgeMs = typeof meta?.maxAgeMs === 'number' && meta.maxAgeMs > 0 ? meta.maxAgeMs : null;
      const createdAtMs = typeof meta?.createdAtMs === 'number' ? meta.createdAtMs : null;
      if (maxAgeMs !== null && createdAtMs !== null && Date.now() - createdAtMs > maxAgeMs) {
        setIsSpeaking(false);
        stopCadenceMeter();
        restoreMusicVolume();
        return;
      }

      let reportedStart = false;
      const liveBrowserVoices = isBrowserTtsSupported
        ? sortBrowserVoices(window.speechSynthesis.getVoices?.() || voices)
        : [];
      const siBrowserVoice = findSinhalaVoice(liveBrowserVoices);
      queueRef.current = [...planItems];

      const finishAll = () => {
        if (watchdogTimerRef.current !== null) {
          window.clearTimeout(watchdogTimerRef.current);
          watchdogTimerRef.current = null;
        }
        activeUtteranceRef.current = null;
        queueRef.current = [];
        setIsSpeaking(false);
        stopCadenceMeter();
        restoreMusicVolume();
      };

      const markStarted = (item, engineName, fallback = false, reason = undefined) => {
        chunkMetaRef.current = {
          text: item.text,
          startedAt: performance.now(),
          rate: item.rate,
          lastBoundaryAt: 0,
          visemes: buildWordVisemes(item.text.split(/\s+/)[0] || ''),
          wordStartAt: performance.now(),
          wordDurationMs: Math.max(140, Math.round(280 / Math.max(0.75, item.rate))),
          pausedAtPunctuation: false,
        };
        setIsSpeaking(true);
        maybeDuckMusic();
        startCadenceMeter();
        if (!reportedStart && typeof meta?.onSpeechStart === 'function') {
          reportedStart = true;
          meta.onSpeechStart({
            engine: engineName,
            fallback,
            reason,
            startedAtMs: performance.now(),
          });
        }
      };

      const speakBrowserItem = (item, isFallback = false) => {
        if (!isBrowserTtsSupported) {
          if (queueRef.current.length > 0) runNext();
          else finishAll();
          return;
        }
        const utterance = new window.SpeechSynthesisUtterance(item.text);
        activeUtteranceRef.current = utterance;

        const isSinhalaText = SINHALA_SCRIPT_RE.test(item.text) || /^si/i.test(item.langHint || '');
        const matchedVoice = item.voiceURI
          ? liveBrowserVoices.find((v) => v.voiceURI === item.voiceURI) || null
          : null;
        const chosenVoice =
          matchedVoice ||
          (isSinhalaText && siBrowserVoice ? siBrowserVoice : null) ||
          liveBrowserVoices.find((v) => v.voiceURI === selectedVoiceURI) ||
          liveBrowserVoices[0] ||
          null;

        if (chosenVoice) {
          utterance.voice = chosenVoice;
          if (chosenVoice.lang) utterance.lang = chosenVoice.lang;
        } else if (isSinhalaText) {
          utterance.lang = 'si-LK';
        }

        utterance.rate = item.rate;
        utterance.pitch = item.pitch;
        utterance.volume = 1;

        if (watchdogTimerRef.current !== null) {
          window.clearTimeout(watchdogTimerRef.current);
        }
        const maxChunkMs = Math.max(8000, Math.min(25000, item.text.length * 140));
        watchdogTimerRef.current = window.setTimeout(() => {
          if (speakingSessionRef.current !== sessionId) return;
          if (!window.speechSynthesis.speaking) {
            finishAll();
          }
        }, maxChunkMs);

        utterance.onstart = () => {
          if (speakingSessionRef.current !== sessionId) return;
          markStarted(item, 'browser', isFallback);
        };

        utterance.onboundary = (ev) => {
          if (speakingSessionRef.current !== sessionId) return;
          boundaryBoostRef.current = 1;
          const idx = typeof ev?.charIndex === 'number' ? Math.max(0, ev.charIndex) : 0;
          const slice = item.text.slice(idx);
          const match = slice.match(/^([^\s]+)/);
          const word = match ? match[1] : '';
          const cleanWord = word.replace(/[.,!?;:"'()]+$/g, '');
          const estMs = Math.max(
            130,
            Math.min(520, Math.round((Math.max(2, cleanWord.length) * 58) / Math.max(0.75, item.rate))),
          );
          chunkMetaRef.current = {
            text: item.text,
            startedAt: chunkMetaRef.current.startedAt || performance.now(),
            rate: item.rate,
            lastBoundaryAt: performance.now(),
            visemes: buildWordVisemes(cleanWord || word),
            wordStartAt: performance.now(),
            wordDurationMs: estMs,
            pausedAtPunctuation: /[.,!?;:]$/.test(word),
          };
        };

        utterance.onend = () => {
          if (activeUtteranceRef.current === utterance) {
            activeUtteranceRef.current = null;
          }
          if (speakingSessionRef.current !== sessionId) return;
          if (queueRef.current.length > 0) runNext();
          else finishAll();
        };

        utterance.onerror = () => {
          if (activeUtteranceRef.current === utterance) {
            activeUtteranceRef.current = null;
          }
          if (speakingSessionRef.current !== sessionId) return;
          if (queueRef.current.length > 0) runNext();
          else finishAll();
        };

        try {
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
          window.speechSynthesis.speak(utterance);
        } catch {
          if (queueRef.current.length > 0) runNext();
          else finishAll();
        }
      };

      const runNext = () => {
        if (isMutedRef.current || speakingSessionRef.current !== sessionId) {
          finishAll();
          return;
        }
        const item = queueRef.current.shift();
        if (!item) {
          finishAll();
          return;
        }

        // 1. Configured AI Provider TTS (e.g., ElevenLabs) wired through HTMLAudioElement
        if (item.aiProvider && item.aiVoiceId) {
          const base = String(agentBaseUrlRef.current || 'http://127.0.0.1:3001').replace(/\/+$/, '');
          void fetch(`${base}/api/voice/ai-speak`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: item.text,
              provider: item.aiProvider,
              voiceId: item.aiVoiceId,
            }),
          })
            .then(async (resp) => {
              if (speakingSessionRef.current !== sessionId) return;
              const ct = resp.headers.get('content-type') || '';
              if (!resp.ok || !ct.startsWith('audio/')) {
                setVoiceFallbackNotice('AI voice provider unavailable — using best local voice.');
                speakBrowserItem(item, true);
                return;
              }
              const blob = await resp.blob();
              if (speakingSessionRef.current !== sessionId) return;
              const url = URL.createObjectURL(blob);
              activeAudioUrlRef.current = url;
              const audio = new Audio(url);
              activeAudioElRef.current = audio;
              audio.onplay = () => {
                if (speakingSessionRef.current !== sessionId) return;
                markStarted(item, 'ai', false);
              };
              audio.onended = () => {
                stopAllExternalSpeech();
                if (speakingSessionRef.current !== sessionId) return;
                if (queueRef.current.length > 0) runNext();
                else finishAll();
              };
              audio.onerror = () => {
                stopAllExternalSpeech();
                if (speakingSessionRef.current !== sessionId) return;
                speakBrowserItem(item, true);
              };
              await audio.play().catch(() => {
                stopAllExternalSpeech();
                speakBrowserItem(item, true);
              });
            })
            .catch(() => {
              if (speakingSessionRef.current !== sessionId) return;
              setVoiceFallbackNotice('AI voice provider unreachable — using best local voice.');
              speakBrowserItem(item, true);
            });
          return;
        }

        // 2. Local OS SAPI Voice (Windows PowerShell System.Speech via pc-agent)
        if (item.osVoiceName && !item.voiceURI) {
          const base = String(agentBaseUrlRef.current || 'http://127.0.0.1:3001').replace(/\/+$/, '');
          const ctrl = new AbortController();
          osAbortCtrlRef.current = ctrl;
          markStarted(item, 'os', false);
          void fetch(`${base}/api/voice/os-speak`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: item.text,
              voiceName: item.osVoiceName,
              rate: item.rate,
            }),
            signal: ctrl.signal,
          })
            .then(async (resp) => {
              if (osAbortCtrlRef.current === ctrl) osAbortCtrlRef.current = null;
              if (speakingSessionRef.current !== sessionId) return;
              const data = await resp.json().catch(() => null);
              if (!data || !data.ok) {
                if (!data?.aborted) {
                  setVoiceFallbackNotice('OS voice unavailable here — switched cleanly to browser voice.');
                  speakBrowserItem(item, true);
                  return;
                }
                finishAll();
                return;
              }
              if (queueRef.current.length > 0) runNext();
              else finishAll();
            })
            .catch((err) => {
              if (osAbortCtrlRef.current === ctrl) osAbortCtrlRef.current = null;
              if (speakingSessionRef.current !== sessionId) return;
              if (err && err.name === 'AbortError') return;
              setVoiceFallbackNotice('OS voice unavailable — switched cleanly to browser voice.');
              speakBrowserItem(item, true);
            });
          return;
        }

        // 3. Browser / Edge / Chrome / Google SpeechSynthesis
        speakBrowserItem(item, false);
      };

      runNext();
    },
    [
      isBrowserTtsSupported,
      voices,
      selectedVoiceURI,
      maybeDuckMusic,
      startCadenceMeter,
      stopCadenceMeter,
      stopAllExternalSpeech,
      restoreMusicVolume,
    ],
  );

  const speak = useCallback(
    (
      /** @type {string} */ rawText,
      {
        interrupt = true,
        dedupeKey = /** @type {string | null} */ (null),
        maxAgeMs = /** @type {number | null} */ (null),
        createdAtMs = /** @type {number | null} */ (null),
        overrideEntry = /** @type {any} */ (null),
        onSpeechStart = /** @type {((meta: { engine: string; fallback: boolean; reason?: string; startedAtMs: number }) => void) | null} */ (null),
      } = {},
    ) => {
      if (isMutedRef.current) return false;
      if (dedupeKey && spokenKeysRef.current.has(dedupeKey)) {
        return false;
      }

      if (
        typeof maxAgeMs === 'number' &&
        maxAgeMs > 0 &&
        typeof createdAtMs === 'number' &&
        Date.now() - createdAtMs > maxAgeMs
      ) {
        return false;
      }

      const cleaned = sanitizeSpeechText(rawText);
      if (!cleaned) return false;

      if (dedupeKey) {
        spokenKeysRef.current.add(dedupeKey);
        if (spokenKeysRef.current.size > 120) {
          const oldest = spokenKeysRef.current.values().next().value;
          if (oldest) spokenKeysRef.current.delete(oldest);
        }
      }

      const wasSpeaking = Boolean(
        (isBrowserTtsSupported && window.speechSynthesis?.speaking) ||
          osAbortCtrlRef.current ||
          activeAudioElRef.current,
      );
      if (interrupt) {
        speakingSessionRef.current += 1;
      }
      const sessionId = speakingSessionRef.current;

      if (interrupt) {
        queueRef.current = [];
        clearTimers();
        activeUtteranceRef.current = null;
        stopAllExternalSpeech();
        if (isBrowserTtsSupported) {
          try {
            window.speechSynthesis.cancel();
          } catch {
            // Ignore cancel error
          }
        }
        setIsSpeaking(false);
        stopCadenceMeter();
      }

      const plan = buildUtterancePlan(cleaned, overrideEntry);
      const meta = { onSpeechStart, maxAgeMs, createdAtMs };

      if (!wasSpeaking) {
        speakPlan(plan, sessionId, meta);
      } else {
        startTimerRef.current = window.setTimeout(() => {
          startTimerRef.current = null;
          speakPlan(plan, sessionId, meta);
        }, 25);
      }
      return true;
    },
    [
      isBrowserTtsSupported,
      clearTimers,
      stopAllExternalSpeech,
      stopCadenceMeter,
      buildUtterancePlan,
      speakPlan,
    ],
  );

  const selectAndActivateVoice = useCallback((entry) => {
    if (!entry) return;
    setVoiceFallbackNotice(null);
    activeVoiceIdRef.current = entry.id;
    activeVoiceModeRef.current = entry.mode || 'single';
    setActiveVoiceIdState(entry.id);
    setActiveVoiceModeState(entry.mode || 'single');

    if (entry.voiceURI) {
      setSelectedVoiceURI(entry.voiceURI);
      try {
        localStorage.setItem(TTS_VOICE_KEY, entry.voiceURI);
      } catch {
        // Ignore storage error
      }
    }
    try {
      localStorage.setItem(TTS_UNIFIED_VOICE_ID_KEY, entry.id);
      localStorage.setItem(TTS_VOICE_MODE_KEY, entry.mode || 'single');
    } catch {
      // Ignore storage error
    }

    const patch = {
      selectedVoiceId: entry.id,
      selectedVoiceSource: entry.isPreset ? 'auto' : entry.source === 'os' ? 'os' : entry.source === 'ai' ? 'ai' : 'browser',
      selectedVoiceMode: entry.mode || 'single',
      ...(entry.englishVoiceId ? { englishVoiceId: entry.englishVoiceId } : {}),
      ...(entry.sinhalaVoiceId ? { sinhalaVoiceId: entry.sinhalaVoiceId } : {}),
    };

    if (entry.defaultRate && (entry.mode === 'anime' || entry.isPreset)) {
      const r = Math.min(1.5, Math.max(0.75, entry.defaultRate));
      rateRef.current = r;
      setRateState(r);
      patch.ttsRate = r;
      try {
        localStorage.setItem(TTS_RATE_KEY, String(r));
      } catch {
        // Ignore storage error
      }
    }
    if (entry.defaultPitch && (entry.mode === 'anime' || entry.isPreset)) {
      const p = Math.min(1.4, Math.max(0.75, entry.defaultPitch));
      pitchRef.current = p;
      setPitchState(p);
      patch.ttsPitch = p;
      try {
        localStorage.setItem(TTS_PITCH_KEY, String(p));
      } catch {
        // Ignore storage error
      }
    }

    onVoiceSettingsChangeRef.current?.(patch);
  }, []);

  const testVoiceEntry = useCallback(
    (entry, userName = 'there') => {
      const target = entry || activeVoiceEntry;
      if (!target) return;
      // Stop any active utterance before activating & testing to prevent overlap
      cancelSpeech();
      // Immediately activate and persist as the selected voice
      selectAndActivateVoice(target);
      // Ensure unmuted so user hears the test sample immediately
      if (isMutedRef.current) {
        isMutedRef.current = false;
        setIsMuted(false);
        try {
          localStorage.setItem(TTS_MUTED_KEY, 'false');
        } catch {
          // Ignore storage error
        }
      }
      const sample = getSampleTextForVoice(target, userName);
      window.setTimeout(() => {
        speak(sample, { interrupt: true, overrideEntry: target });
      }, 30);
    },
    [activeVoiceEntry, cancelSpeech, selectAndActivateVoice, speak],
  );

  const mute = useCallback(() => {
    isMutedRef.current = true;
    setIsMuted(true);
    try {
      localStorage.setItem(TTS_MUTED_KEY, 'true');
    } catch {
      // Ignore storage error
    }
    cancelSpeech();
  }, [cancelSpeech]);

  const unmute = useCallback(
    ({ replayText = null } = {}) => {
      isMutedRef.current = false;
      setIsMuted(false);
      try {
        localStorage.setItem(TTS_MUTED_KEY, 'false');
      } catch {
        // Ignore storage error
      }
      if (replayText) {
        speak(replayText, { interrupt: true });
      }
    },
    [speak],
  );

  const toggleMute = useCallback(
    ({ replayText = null } = {}) => {
      if (isMutedRef.current) {
        unmute({ replayText });
      } else {
        mute();
      }
    },
    [mute, unmute],
  );

  const setVoiceURI = useCallback((uri) => {
    setSelectedVoiceURI(uri);
    const id = uri ? `browser:${uri}` : 'preset:en_si_best';
    activeVoiceIdRef.current = id;
    setActiveVoiceIdState(id);
    try {
      localStorage.setItem(TTS_VOICE_KEY, uri);
      localStorage.setItem(TTS_UNIFIED_VOICE_ID_KEY, id);
    } catch {
      // Ignore storage error
    }
    onVoiceSettingsChangeRef.current?.({
      selectedVoiceId: id,
      selectedVoiceSource: uri ? 'browser' : 'auto',
    });
  }, []);

  const setRate = useCallback((nextRate) => {
    const clamped = Math.min(1.5, Math.max(0.75, Number(nextRate) || 1));
    rateRef.current = clamped;
    setRateState(clamped);
    try {
      localStorage.setItem(TTS_RATE_KEY, String(clamped));
    } catch {
      // Ignore storage error
    }
    onVoiceSettingsChangeRef.current?.({ ttsRate: clamped });
  }, []);

  const setPitch = useCallback((nextPitch) => {
    const clamped = Math.min(1.4, Math.max(0.75, Number(nextPitch) || 1));
    pitchRef.current = clamped;
    setPitchState(clamped);
    try {
      localStorage.setItem(TTS_PITCH_KEY, String(clamped));
    } catch {
      // Ignore storage error
    }
    onVoiceSettingsChangeRef.current?.({ ttsPitch: clamped });
  }, []);

  const setDuckingEnabled = useCallback(
    (enabled) => {
      const next = Boolean(enabled);
      duckingEnabledRef.current = next;
      setDuckingEnabledState(next);
      try {
        localStorage.setItem(TTS_DUCKING_KEY, String(next));
      } catch {
        // Ignore storage error
      }
      if (!next) {
        restoreMusicVolume();
      }
    },
    [restoreMusicVolume],
  );

  useEffect(() => {
    return () => {
      cancelSpeech();
    };
  }, [cancelSpeech]);

  const isDuckingMusic = duckStateRef.current.active && isSpeaking;
  const sinhalaVoice = useMemo(() => findSinhalaVoice(voices), [voices]);
  const isSupported = isBrowserTtsSupported || osVoices.length > 0 || aiVoices.length > 0;

  return useMemo(
    () => ({
      isSupported,
      isMuted,
      isSpeaking,
      aiLevel: isMuted || !isSpeaking ? 0 : aiLevel,
      speechTelemetryRef,
      voices,
      osVoices,
      aiVoices,
      aiProviders,
      voiceCatalog: catalog.entries,
      voiceCategoryCounts: catalog.counts,
      bestEnglishVoice: catalog.bestEnglish,
      bestSinhalaVoice: catalog.bestSinhala,
      activeVoiceId,
      activeVoiceMode,
      activeVoiceEntry,
      isLoadingVoices,
      voiceFallbackNotice,
      hasSinhalaVoice: Boolean(sinhalaVoice || catalog.bestSinhala),
      sinhalaVoiceName: catalog.bestSinhala
        ? `${catalog.bestSinhala.name} (${catalog.bestSinhala.lang})`
        : sinhalaVoice
          ? `${sinhalaVoice.name} (${sinhalaVoice.lang})`
          : null,
      selectedVoiceURI,
      rate,
      pitch,
      duckingEnabled,
      isDuckingMusic,
      speak,
      cancelSpeech,
      mute,
      unmute,
      toggleMute,
      setVoiceURI,
      selectAndActivateVoice,
      testVoiceEntry,
      refreshVoiceCatalog,
      setRate,
      setPitch,
      setDuckingEnabled,
      notifyManualVolumeChange,
    }),
    [
      isSupported,
      isMuted,
      isSpeaking,
      aiLevel,
      voices,
      osVoices,
      aiVoices,
      aiProviders,
      catalog,
      activeVoiceId,
      activeVoiceMode,
      activeVoiceEntry,
      isLoadingVoices,
      voiceFallbackNotice,
      sinhalaVoice,
      selectedVoiceURI,
      rate,
      pitch,
      duckingEnabled,
      isDuckingMusic,
      speak,
      cancelSpeech,
      mute,
      unmute,
      toggleMute,
      setVoiceURI,
      selectAndActivateVoice,
      testVoiceEntry,
      refreshVoiceCatalog,
      setRate,
      setPitch,
      setDuckingEnabled,
      notifyManualVolumeChange,
    ],
  );
}
