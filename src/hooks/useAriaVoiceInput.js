import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const STT_LANG_KEY = 'aria_stt_lang_v1';
const STT_AUTOSEND_KEY = 'aria_stt_autosend_v1';
const STT_DUCK_LISTEN_KEY = 'aria_stt_duck_v1';
const STT_PTT_KEY = 'aria_stt_ptt_v1';
const STT_COMMAND_GUARD_KEY = 'aria_stt_command_guard_v1';
const STT_WAKE_WORD_KEY = 'aria_stt_wake_word_v1';

const WAKE_BOUNDARY_PAUSE_MS = 420; // 350-700ms silence confirmation after "Aria"
const ACTIVE_END_PAUSE_MS = 1200; // 1.0-1.4s end-of-speech capture pause
const ACTIVE_MAX_WINDOW_MS = 10000; // ~10s max active command window
const ECHO_COOLDOWN_MS = 400; // 400ms post-TTS echo guard

export const STT_LANGUAGES = [
  { id: 'auto', label: 'Auto / Mixed (en-LK)' },
  { id: 'en-US', label: 'English (en-US)' },
  { id: 'si-LK', label: 'Sinhala / Singlish (si-LK)' },
];

/**
 * Normalize a spoken transcript for instant zero-latency command matching.
 * @param {string} raw
 */
export function normalizeCommandText(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[.,!?;:"()[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const WAKE_ONLY_RE = /^(?:(?:hey|ok|okay|hi)\s+)?(?:aria|arya)$/i;
const WAKE_PREFIX_RE = /^(?:(?:hey|ok|okay|hi)\s+)?(?:aria|arya)(?:[\s,.:;!?-]+(.*))?$/i;

/**
 * Analyze whether a transcript is a standalone wake-word trigger ("Aria...") vs
 * continuous mid-sentence speech that must NOT hijack the chat.
 *
 * @param {string} raw
 * @returns {{ isWakeOnly: boolean; startsWithWake: boolean; remainder: string }}
 */
export function analyzeWakeUtterance(raw) {
  const cleaned = normalizeCommandText(raw);
  if (!cleaned) {
    return { isWakeOnly: false, startsWithWake: false, remainder: '' };
  }
  if (WAKE_ONLY_RE.test(cleaned)) {
    return { isWakeOnly: true, startsWithWake: true, remainder: '' };
  }
  const match = cleaned.match(WAKE_PREFIX_RE);
  if (match) {
    const remainder = (match[1] || '').trim();
    return {
      isWakeOnly: remainder.length === 0,
      startsWithWake: true,
      remainder,
    };
  }
  return { isWakeOnly: false, startsWithWake: false, remainder: cleaned };
}

/**
 * Strip an attached leading wake phrase ("Aria ...") when extracting the command
 * inside an already-activated wake window.
 *
 * @param {string} raw
 */
export function stripLeadingWakeWord(raw) {
  return String(raw || '')
    .trim()
    .replace(/^(?:(?:hey|ok|okay|hi)\s+)?(?:aria|arya)[,\s.:;!?-]*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const EXACT_COMMANDS = new Map([
  ['stop', { action: 'stop', label: 'Stop' }],
  ['stop music', { action: 'stop', label: 'Stop' }],
  ['stop playing', { action: 'stop', label: 'Stop' }],
  ['stop song', { action: 'stop', label: 'Stop' }],
  ['stop it', { action: 'stop', label: 'Stop' }],
  ['stop aria', { action: 'stop', label: 'Stop' }],
  ['pause', { action: 'pause', label: 'Pause' }],
  ['pause music', { action: 'pause', label: 'Pause' }],
  ['pause playing', { action: 'pause', label: 'Pause' }],
  ['pause song', { action: 'pause', label: 'Pause' }],
  ['pause it', { action: 'pause', label: 'Pause' }],
  ['resume', { action: 'resume', label: 'Resume' }],
  ['unpause', { action: 'resume', label: 'Resume' }],
  ['continue', { action: 'resume', label: 'Resume' }],
  ['play again', { action: 'resume', label: 'Resume' }],
  ['resume music', { action: 'resume', label: 'Resume' }],
  ['resume playing', { action: 'resume', label: 'Resume' }],
  ['skip', { action: 'skip', label: 'Skip' }],
  ['next', { action: 'skip', label: 'Skip' }],
  ['skip track', { action: 'skip', label: 'Skip' }],
  ['next song', { action: 'skip', label: 'Skip' }],
  ['skip song', { action: 'skip', label: 'Skip' }],
  ['next track', { action: 'skip', label: 'Skip' }],
  ['skip it', { action: 'skip', label: 'Skip' }],
  ['volume up', { action: 'volume_up', label: 'Volume Up' }],
  ['vol up', { action: 'volume_up', label: 'Volume Up' }],
  ['louder', { action: 'volume_up', label: 'Volume Up' }],
  ['turn it up', { action: 'volume_up', label: 'Volume Up' }],
  ['increase volume', { action: 'volume_up', label: 'Volume Up' }],
  ['volume down', { action: 'volume_down', label: 'Volume Down' }],
  ['vol down', { action: 'volume_down', label: 'Volume Down' }],
  ['quieter', { action: 'volume_down', label: 'Volume Down' }],
  ['softer', { action: 'volume_down', label: 'Volume Down' }],
  ['turn it down', { action: 'volume_down', label: 'Volume Down' }],
  ['decrease volume', { action: 'volume_down', label: 'Volume Down' }],
  ['mute', { action: 'mute_ai', label: 'Mute Voice' }],
  ['mute voice', { action: 'mute_ai', label: 'Mute Voice' }],
  ['mute ai', { action: 'mute_ai', label: 'Mute Voice' }],
  ['mute aria', { action: 'mute_ai', label: 'Mute Voice' }],
  ['unmute', { action: 'unmute_ai', label: 'Unmute Voice' }],
  ['unmute voice', { action: 'unmute_ai', label: 'Unmute Voice' }],
  ['unmute ai', { action: 'unmute_ai', label: 'Unmute Voice' }],
  ['unmute aria', { action: 'unmute_ai', label: 'Unmute Voice' }],
  ['mute music', { action: 'mute_music', label: 'Mute Music' }],
  ['silence music', { action: 'mute_music', label: 'Mute Music' }],
]);

const NEAR_COMMANDS = new Map([
  ['stp', { action: 'stop', label: 'Stop' }],
  ['sto', { action: 'stop', label: 'Stop' }],
  ['top', { action: 'stop', label: 'Stop' }],
  ['stap', { action: 'stop', label: 'Stop' }],
  ['pos', { action: 'pause', label: 'Pause' }],
  ['paws', { action: 'pause', label: 'Pause' }],
  ['pose', { action: 'pause', label: 'Pause' }],
  ['nekt', { action: 'skip', label: 'Skip' }],
  ['skp', { action: 'skip', label: 'Skip' }],
]);

const GUARDED_STOP_PHRASES = new Set([
  "let's",
  'lets',
  'let',
  'let us',
  'less',
]);

/**
 * Zero-latency voice command fast-path (runs strictly BEFORE any AI transcript corrector).
 * Checks Mini DB custom aliases first, then exact/near commands, and guarded short utterances.
 *
 * @param {string} rawText
 * @param {{ commandGuard?: boolean; aliases?: Array<{ spokenPhrase?: string; targetQuery?: string }> }} [options]
 * @returns {{ action: 'stop' | 'pause' | 'resume' | 'skip' | 'volume_up' | 'volume_down' | 'mute_ai' | 'unmute_ai' | 'mute_music'; label: string; rawText: string; normalized: string; isFuzzy: boolean; guarded: boolean; source: 'exact' | 'near' | 'command_guard' | 'alias'; canUndo: boolean } | null}
 */
export function matchFastVoiceCommand(
  rawText,
  { commandGuard = true, aliases = [] } = {},
) {
  const normalized = normalizeCommandText(rawText);
  if (!normalized) return null;
  const noApos = normalized.replace(/'/g, '');

  const buildResult = (spec, isFuzzy, guarded, source) => ({
    action: spec.action,
    label: spec.label,
    rawText: String(rawText || '').trim(),
    normalized,
    isFuzzy,
    guarded,
    source,
    canUndo: spec.action !== 'skip',
  });

  // 1. Check Mini DB custom aliases mapped to built-in commands
  if (Array.isArray(aliases) && aliases.length > 0) {
    for (const entry of aliases) {
      const spoken = normalizeCommandText(entry?.spokenPhrase || '');
      if (!spoken) continue;
      const spokenNoApos = spoken.replace(/'/g, '');
      if (spoken === normalized || spokenNoApos === noApos) {
        const targetNorm = normalizeCommandText(entry?.targetQuery || '');
        const mapped = EXACT_COMMANDS.get(targetNorm) || NEAR_COMMANDS.get(targetNorm);
        if (mapped) {
          return buildResult(mapped, targetNorm !== normalized, false, 'alias');
        }
      }
    }
  }

  // 2. Exact built-in commands
  const exact = EXACT_COMMANDS.get(normalized) || EXACT_COMMANDS.get(noApos);
  if (exact) {
    return buildResult(exact, false, false, 'exact');
  }

  // 3. Near phonetic command typos (e.g., stp, sto, paws)
  const near = NEAR_COMMANDS.get(normalized) || NEAR_COMMANDS.get(noApos);
  if (near) {
    return buildResult(near, true, false, 'near');
  }

  // 4. Command Guard: exact short mishearing of "stop" -> "let's" (never triggers when followed by more words)
  if (
    commandGuard &&
    (GUARDED_STOP_PHRASES.has(normalized) || GUARDED_STOP_PHRASES.has(noApos))
  ) {
    return buildResult({ action: 'stop', label: 'Stop' }, true, true, 'command_guard');
  }

  return null;
}

function readBool(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return raw === 'true';
  } catch {
    return fallback;
  }
}

/**
 * @returns {'auto' | 'en-US' | 'si-LK'}
 */
function readLang() {
  try {
    const raw = localStorage.getItem(STT_LANG_KEY);
    if (raw === 'en-US' || raw === 'si-LK' || raw === 'auto') return raw;
    return 'auto';
  } catch {
    return 'auto';
  }
}

/**
 * @param {object} [options]
 * @param {boolean} [options.isPcConnected]
 * @param {boolean} [options.isMusicPlaying]
 * @param {number} [options.musicVolume]
 * @param {boolean} [options.isAiSpeaking]
 * @param {boolean} [options.isMuted]
 * @param {boolean} [options.wakeChimeEnabled]
 * @param {string} [options.initialSelectedMicId]
 * @param {boolean} [options.initialMicPermissionGranted]
 * @param {((patch: { selectedMicId?: string; micPermissionGranted?: boolean }) => void) | null} [options.onMicSettingsChange]
 * @param {((level: number) => void) | null} [options.onDuckVolume]
 * @param {((transcript: string, meta: { autoSend: boolean; fromWakeWord?: boolean }) => void) | null} [options.onTranscriptComplete]
 */
export function useAriaVoiceInput({
  isPcConnected = false,
  isMusicPlaying = false,
  musicVolume = 80,
  isAiSpeaking = false,
  isMuted = false,
  wakeChimeEnabled = true,
  initialSelectedMicId = '',
  initialMicPermissionGranted = false,
  onMicSettingsChange = null,
  onDuckVolume = null,
  onTranscriptComplete = null,
} = {}) {
  const getRecognitionCtor = () => {
    if (typeof window === 'undefined') return null;
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  };

  const isSupported = Boolean(getRecognitionCtor());

  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [lang, setLangState] = useState(readLang);
  const [autoSendOnSilence, setAutoSendState] = useState(() =>
    readBool(STT_AUTOSEND_KEY, true),
  );
  const [duckOnListen, setDuckOnListenState] = useState(() =>
    readBool(STT_DUCK_LISTEN_KEY, true),
  );
  const [pushToTalk, setPushToTalkState] = useState(() =>
    readBool(STT_PTT_KEY, false),
  );
  const [commandGuard, setCommandGuardState] = useState(() =>
    readBool(STT_COMMAND_GUARD_KEY, true),
  );
  const [wakeWordEnabled, setWakeWordEnabledState] = useState(() =>
    readBool(STT_WAKE_WORD_KEY, true),
  );
  /** @type {['off' | 'standby' | 'active' | 'cooldown', Function]} */
  const [wakeState, setWakeState] = useState(
    /** @type {'off' | 'standby' | 'active' | 'cooldown'} */ ('off'),
  );
  /** @type {['granted' | 'prompt' | 'denied' | 'unsupported', Function]} */
  const [micPermission, setMicPermission] = useState(() => {
    if (!isSupported && typeof MediaRecorder === 'undefined') return 'unsupported';
    if (initialMicPermissionGranted) return 'granted';
    try {
      if (localStorage.getItem('aria_mic_permission_v1') === 'granted') return 'granted';
    } catch {
      // Ignore storage error
    }
    return isSupported ? 'prompt' : 'unsupported';
  });
  const [selectedMicId, setSelectedMicIdState] = useState(() => {
    if (initialSelectedMicId) return initialSelectedMicId;
    try {
      return localStorage.getItem('aria_selected_mic_id_v1') || '';
    } catch {
      return '';
    }
  });
  const [micDevices, setMicDevices] = useState(
    /** @type {Array<{ deviceId: string; label: string; groupId: string }>} */ ([]),
  );
  const [micFallbackNotice, setMicFallbackNotice] = useState(/** @type {string | null} */ (null));
  const [wakeDebugLine, setWakeDebugLine] = useState(
    /** @type {string | null} */ (null),
  );
  const selectedMicIdRef = useRef(selectedMicId);
  selectedMicIdRef.current = selectedMicId;
  const onMicSettingsChangeRef = useRef(onMicSettingsChange);
  onMicSettingsChangeRef.current = onMicSettingsChange;

  useEffect(() => {
    if (initialSelectedMicId && initialSelectedMicId !== selectedMicIdRef.current) {
      selectedMicIdRef.current = initialSelectedMicId;
      setSelectedMicIdState(initialSelectedMicId);
      try {
        localStorage.setItem('aria_selected_mic_id_v1', initialSelectedMicId);
      } catch {
        // Ignore storage error
      }
    }
  }, [initialSelectedMicId]);

  useEffect(() => {
    if (initialMicPermissionGranted) {
      setMicPermission('granted');
      try {
        localStorage.setItem('aria_mic_permission_v1', 'granted');
      } catch {
        // Ignore storage error
      }
    }
  }, [initialMicPermissionGranted]);

  const refreshMicDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      setMicDevices([]);
      return [];
    }
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const inputs = all
        .filter((d) => d && d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: String(d.deviceId || ''),
          groupId: String(d.groupId || ''),
          label:
            d.label && d.label.trim()
              ? d.label.trim()
              : d.deviceId === 'default'
                ? 'System Default Microphone'
                : d.deviceId === 'communications'
                  ? 'Communications Microphone'
                  : `Microphone ${idx + 1}`,
        }));
      setMicDevices(inputs);
      return inputs;
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    void refreshMicDevices();
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.addEventListener) {
      return undefined;
    }
    const handleDeviceChange = () => {
      void refreshMicDevices();
    };
    navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
    return () => {
      navigator.mediaDevices.removeEventListener?.('devicechange', handleDeviceChange);
    };
  }, [refreshMicDevices]);

  const setSelectedMicId = useCallback((deviceId) => {
    const nextId = typeof deviceId === 'string' ? deviceId.trim() : '';
    selectedMicIdRef.current = nextId;
    setSelectedMicIdState(nextId);
    setMicFallbackNotice(null);
    try {
      localStorage.setItem('aria_selected_mic_id_v1', nextId);
    } catch {
      // Ignore storage error
    }
    onMicSettingsChangeRef.current?.({ selectedMicId: nextId });
  }, []);

  const acquireMicStream = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('media_unavailable');
    }
    const preferred = selectedMicIdRef.current;
    let stream;
    if (preferred) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { deviceId: { exact: preferred } },
        });
        setMicFallbackNotice(null);
      } catch (err) {
        if (err && (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')) {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          setMicFallbackNotice('Saved microphone is unavailable — using system default mic.');
        } else {
          throw err;
        }
      }
    } else {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMicFallbackNotice(null);
    }
    setMicPermission('granted');
    try {
      localStorage.setItem('aria_mic_permission_v1', 'granted');
    } catch {
      // Ignore storage error
    }
    onMicSettingsChangeRef.current?.({ micPermissionGranted: true });
    void refreshMicDevices();
    return stream;
  }, [refreshMicDevices]);

  const recognitionRef = useRef(null);
  const audioCtxRef = useRef(/** @type {AudioContext | null} */ (null));
  const silenceTimerRef = useRef(/** @type {number | null} */ (null));
  const wakeBoundaryTimerRef = useRef(/** @type {number | null} */ (null));
  const activeMaxTimerRef = useRef(/** @type {number | null} */ (null));
  const wakeRestartTimerRef = useRef(/** @type {number | null} */ (null));
  const echoCooldownTimerRef = useRef(/** @type {number | null} */ (null));
  const lastWakeDebugRef = useRef('');

  const finalBufferRef = useRef('');
  const interimBufferRef = useRef('');
  const manualStopRef = useRef(false);
  const emittedRef = useRef(false);

  // Wake word state refs for synchronous access inside SpeechRecognition callbacks
  const wakeModeRef = useRef(/** @type {'off' | 'standby' | 'active' | 'cooldown'} */ ('off'));
  const wakeWordEnabledRef = useRef(wakeWordEnabled);
  wakeWordEnabledRef.current = wakeWordEnabled;
  const wakeBoundaryPhraseRef = useRef('');
  const wakeActiveStartIdxRef = useRef(0);
  const wakeLastResultCountRef = useRef(0);
  const wakeRestartOnEndRef = useRef(false);
  const echoCooldownUntilRef = useRef(0);
  const prevAiSpeakingRef = useRef(isAiSpeaking);

  const isPcConnectedRef = useRef(isPcConnected);
  isPcConnectedRef.current = isPcConnected;
  const isMusicPlayingRef = useRef(isMusicPlaying);
  isMusicPlayingRef.current = isMusicPlaying;
  const musicVolumeRef = useRef(musicVolume);
  musicVolumeRef.current = musicVolume;
  const isAiSpeakingRef = useRef(isAiSpeaking);
  isAiSpeakingRef.current = isAiSpeaking;
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const wakeChimeEnabledRef = useRef(wakeChimeEnabled);
  wakeChimeEnabledRef.current = wakeChimeEnabled;
  const onDuckVolumeRef = useRef(onDuckVolume);
  onDuckVolumeRef.current = onDuckVolume;
  const onTranscriptCompleteRef = useRef(onTranscriptComplete);
  onTranscriptCompleteRef.current = onTranscriptComplete;
  const autoSendRef = useRef(autoSendOnSilence);
  autoSendRef.current = autoSendOnSilence;
  const duckOnListenRef = useRef(duckOnListen);
  duckOnListenRef.current = duckOnListen;
  const pushToTalkRef = useRef(pushToTalk);
  pushToTalkRef.current = pushToTalk;
  const commandGuardRef = useRef(commandGuard);
  commandGuardRef.current = commandGuard;

  const duckStateRef = useRef({
    active: false,
    originalVolume: 80,
    manualOverride: false,
  });

  const setWakeModeSynced = useCallback(
    (/** @type {'off' | 'standby' | 'active' | 'cooldown'} */ nextMode) => {
      wakeModeRef.current = nextMode;
      setWakeState(nextMode);
    },
    [],
  );

  const logWakeDebug = useCallback((/** @type {string} */ msg) => {
    if (!msg || lastWakeDebugRef.current === msg) return;
    lastWakeDebugRef.current = msg;
    setWakeDebugLine(msg);
    if (typeof console !== 'undefined' && typeof console.debug === 'function') {
      console.debug('[Aria Wake]', msg);
    }
  }, []);

  // Track microphone permission status cleanly when navigator.permissions is supported
  useEffect(() => {
    if (!isSupported || typeof navigator === 'undefined' || !navigator.permissions?.query) {
      return undefined;
    }
    let cancelled = false;
    let statusObj = /** @type {PermissionStatus | null} */ (null);
    const syncState = () => {
      if (cancelled || !statusObj) return;
      if (statusObj.state === 'granted' || statusObj.state === 'denied' || statusObj.state === 'prompt') {
        setMicPermission(statusObj.state);
      }
    };
    void navigator.permissions
      .query({ name: /** @type {PermissionName} */ ('microphone') })
      .then((perm) => {
        if (cancelled) return;
        statusObj = perm;
        syncState();
        perm.onchange = syncState;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (statusObj) statusObj.onchange = null;
    };
  }, [isSupported]);

  const playActivationChime = useCallback(() => {
    if (!wakeChimeEnabledRef.current || isMutedRef.current || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      let ctx = audioCtxRef.current;
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioCtx();
        audioCtxRef.current = ctx;
      }
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const now = ctx.currentTime;

      // Soft two-note rising activation chime (~155ms total)
      const notes = [
        { freq: 523.25, start: 0, dur: 0.08, type: /** @type {OscillatorType} */ ('sine'), peak: 0.085 },
        { freq: 783.99, start: 0.065, dur: 0.095, type: /** @type {OscillatorType} */ ('triangle'), peak: 0.09 },
      ];
      for (const n of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = n.type;
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        gain.gain.setValueAtTime(0.0001, now + n.start);
        gain.gain.exponentialRampToValueAtTime(n.peak, now + n.start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.01);
      }
    } catch {
      // Ignore Web Audio autoplay/restriction errors
    }
  }, []);

  const maybeDuckForMic = useCallback(() => {
    if (
      duckStateRef.current.active ||
      !duckOnListenRef.current ||
      !isPcConnectedRef.current ||
      !isMusicPlayingRef.current ||
      !onDuckVolumeRef.current
    ) {
      return;
    }
    const vol = Number(musicVolumeRef.current) || 0;
    if (vol <= 18) return;
    const ducked = Math.max(10, Math.round(vol * 0.3));
    duckStateRef.current = {
      active: true,
      originalVolume: vol,
      manualOverride: false,
    };
    onDuckVolumeRef.current(ducked);
  }, []);

  const restoreMicDuck = useCallback(() => {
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

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const clearWakeTimers = useCallback(() => {
    if (wakeBoundaryTimerRef.current !== null) {
      window.clearTimeout(wakeBoundaryTimerRef.current);
      wakeBoundaryTimerRef.current = null;
    }
    if (activeMaxTimerRef.current !== null) {
      window.clearTimeout(activeMaxTimerRef.current);
      activeMaxTimerRef.current = null;
    }
    if (wakeRestartTimerRef.current !== null) {
      window.clearTimeout(wakeRestartTimerRef.current);
      wakeRestartTimerRef.current = null;
    }
  }, []);

  const flushTranscript = useCallback((allowAutoSend, { fromWakeWord = false } = {}) => {
    if (emittedRef.current) return;
    let combined = `${finalBufferRef.current} ${interimBufferRef.current}`
      .replace(/\s+/g, ' ')
      .trim();
    if (fromWakeWord) {
      combined = stripLeadingWakeWord(combined);
    }
    if (!combined) return;
    emittedRef.current = true;
    finalBufferRef.current = '';
    interimBufferRef.current = '';
    setInterimTranscript('');
    onTranscriptCompleteRef.current?.(combined, {
      autoSend: Boolean(allowAutoSend),
      fromWakeWord,
    });
  }, []);

  const cancelActiveToStandby = useCallback(() => {
    clearSilenceTimer();
    if (wakeBoundaryTimerRef.current !== null) {
      window.clearTimeout(wakeBoundaryTimerRef.current);
      wakeBoundaryTimerRef.current = null;
    }
    if (activeMaxTimerRef.current !== null) {
      window.clearTimeout(activeMaxTimerRef.current);
      activeMaxTimerRef.current = null;
    }
    wakeBoundaryPhraseRef.current = '';
    finalBufferRef.current = '';
    interimBufferRef.current = '';
    setInterimTranscript('');
    restoreMicDuck();

    if (wakeWordEnabledRef.current) {
      emittedRef.current = false;
      const inCooldown =
        isAiSpeakingRef.current || Date.now() < echoCooldownUntilRef.current;
      setWakeModeSynced(inCooldown ? 'cooldown' : 'standby');
      // Restart continuous recognizer cleanly so buffered audio doesn't linger
      wakeRestartOnEndRef.current = true;
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop error
      }
    } else {
      manualStopRef.current = true;
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop error
      }
      setIsListening(false);
    }
  }, [clearSilenceTimer, restoreMicDuck, setWakeModeSynced]);

  const stopListening = useCallback(
    ({ submitIfBuffered = true } = {}) => {
      clearSilenceTimer();
      clearWakeTimers();
      manualStopRef.current = true;
      wakeRestartOnEndRef.current = false;
      const wasWakeActive = wakeModeRef.current === 'active';
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      setIsListening(false);
      restoreMicDuck();
      if (submitIfBuffered) {
        flushTranscript(pushToTalkRef.current || autoSendRef.current || wasWakeActive, {
          fromWakeWord: wasWakeActive,
        });
      } else {
        finalBufferRef.current = '';
        interimBufferRef.current = '';
        setInterimTranscript('');
      }
      if (!wakeWordEnabledRef.current) {
        setWakeModeSynced('off');
      } else {
        const inCooldown =
          isAiSpeakingRef.current || Date.now() < echoCooldownUntilRef.current;
        setWakeModeSynced(inCooldown ? 'cooldown' : 'standby');
      }
    },
    [clearSilenceTimer, clearWakeTimers, flushTranscript, restoreMicDuck, setWakeModeSynced],
  );

  const recorderRef = useRef(null);
  const recorderChunksRef = useRef([]);
  const recorderStopTimerRef = useRef(null);
  const recorderStreamRef = useRef(null);
  const useRecorderFallbackRef = useRef(false);

  const stopRecorderFallback = useCallback(() => {
    if (recorderStopTimerRef.current !== null) {
      window.clearTimeout(recorderStopTimerRef.current);
      recorderStopTimerRef.current = null;
    }
    const mr = recorderRef.current;
    if (mr && mr.state !== 'inactive') {
      try {
        mr.stop();
      } catch {
        // Ignore stop error
      }
    }
  }, []);

  const startRecorderFallback = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone is not available right now — you can type your message anytime.');
      setIsListening(false);
      return false;
    }
    try {
      const stream = await acquireMicStream();
      recorderStreamRef.current = stream;
      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
      const mr = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = mr;
      recorderChunksRef.current = [];
      setIsListening(true);
      setError(null);
      setInterimTranscript('Listening... click mic to finish');
      maybeDuckForMic();

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recorderChunksRef.current.push(ev.data);
        }
      };

      mr.onstop = async () => {
        if (recorderStopTimerRef.current !== null) {
          window.clearTimeout(recorderStopTimerRef.current);
          recorderStopTimerRef.current = null;
        }
        const activeStream = recorderStreamRef.current;
        if (activeStream) {
          for (const t of activeStream.getTracks()) t.stop();
          recorderStreamRef.current = null;
        }
        restoreMicDuck();
        setIsListening(false);
        const chunks = recorderChunksRef.current;
        recorderChunksRef.current = [];
        recorderRef.current = null;
        if (chunks.length === 0) {
          setInterimTranscript('');
          return;
        }
        setInterimTranscript('Transcribing...');
        try {
          const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
          const base64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const resStr = String(reader.result || '');
              const idx = resStr.indexOf(',');
              resolve(idx >= 0 ? resStr.slice(idx + 1) : resStr);
            };
            reader.onerror = () => reject(new Error('read_failed'));
            reader.readAsDataURL(blob);
          });
          const resp = await fetch('http://127.0.0.1:3001/api/voice/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: mr.mimeType || 'audio/webm',
              lang,
            }),
          });
          const data = await resp.json().catch(() => null);
          setInterimTranscript('');
          if (data?.ok && data.text) {
            onTranscriptCompleteRef.current?.(String(data.text), {
              autoSend: autoSendRef.current,
              fromWakeWord: false,
            });
          } else {
            setError(
              data?.message ||
                'Voice transcription is offline right now — feel free to type your message.',
            );
          }
        } catch {
          setInterimTranscript('');
          setError('Voice transcription is offline right now — feel free to type your message.');
        }
      };

      mr.start();
      // Auto-stop after 10 seconds so clips stay fast and compact
      recorderStopTimerRef.current = window.setTimeout(() => {
        stopRecorderFallback();
      }, 10000);
      return true;
    } catch (err) {
      const denied = err instanceof Error && err.name === 'NotAllowedError';
      setMicPermission(denied ? 'denied' : 'prompt');
      setError(
        denied
          ? 'Allow microphone access once in your browser/app settings to use voice.'
          : 'Could not access the microphone right now.',
      );
      setIsListening(false);
      restoreMicDuck();
      return false;
    }
  }, [lang, maybeDuckForMic, restoreMicDuck, stopRecorderFallback]);

  const startRecognitionSession = useCallback(
    ({ mode = /** @type {'manual' | 'wake_standby'} */ ('manual') } = {}) => {
      const Ctor = getRecognitionCtor();
      if (!Ctor || useRecorderFallbackRef.current) {
        if (mode === 'manual') {
          void startRecorderFallback();
          return true;
        }
        setError('Wake word requires browser speech recognition; click the mic button to speak.');
        return false;
      }

      clearSilenceTimer();
      clearWakeTimers();
      setError(null);
      finalBufferRef.current = '';
      interimBufferRef.current = '';
      wakeBoundaryPhraseRef.current = '';
      wakeActiveStartIdxRef.current = 0;
      wakeLastResultCountRef.current = 0;
      manualStopRef.current = false;
      emittedRef.current = false;
      wakeRestartOnEndRef.current = mode === 'wake_standby';
      setInterimTranscript('');

      if (mode === 'wake_standby') {
        const inCooldown =
          isAiSpeakingRef.current || Date.now() < echoCooldownUntilRef.current;
        setWakeModeSynced(inCooldown ? 'cooldown' : 'standby');
      } else {
        setWakeModeSynced('off');
      }

      const activateWakeCommandWindow = (anchorIdx) => {
        if (!wakeWordEnabledRef.current) return;
        if (isAiSpeakingRef.current || Date.now() < echoCooldownUntilRef.current) {
          return;
        }
        if (wakeModeRef.current === 'active') return;

        clearSilenceTimer();
        if (wakeBoundaryTimerRef.current !== null) {
          window.clearTimeout(wakeBoundaryTimerRef.current);
          wakeBoundaryTimerRef.current = null;
        }

        wakeBoundaryPhraseRef.current = '';
        wakeActiveStartIdxRef.current = Math.max(0, anchorIdx);
        finalBufferRef.current = '';
        interimBufferRef.current = '';
        emittedRef.current = false;
        setInterimTranscript('');
        setWakeModeSynced('active');
        maybeDuckForMic();
        playActivationChime();

        // Cap Active Command Window to ~10s max
        activeMaxTimerRef.current = window.setTimeout(() => {
          if (wakeModeRef.current !== 'active') return;
          const hasText = Boolean(
            `${finalBufferRef.current} ${interimBufferRef.current}`.trim(),
          );
          if (hasText) {
            flushTranscript(true, { fromWakeWord: true });
          }
          cancelActiveToStandby();
        }, ACTIVE_MAX_WINDOW_MS);
      };

      const finishWakeCommandWindow = () => {
        if (wakeModeRef.current !== 'active') return;
        if (activeMaxTimerRef.current !== null) {
          window.clearTimeout(activeMaxTimerRef.current);
          activeMaxTimerRef.current = null;
        }
        clearSilenceTimer();
        flushTranscript(true, { fromWakeWord: true });
        restoreMicDuck();
        wakeBoundaryPhraseRef.current = '';
        finalBufferRef.current = '';
        interimBufferRef.current = '';
        setInterimTranscript('');
        const inCooldown =
          isAiSpeakingRef.current || Date.now() < echoCooldownUntilRef.current;
        setWakeModeSynced(inCooldown ? 'cooldown' : 'standby');

        // Restart continuous recognizer cleanly so old results never leak into standby
        wakeRestartOnEndRef.current = wakeWordEnabledRef.current;
        try {
          recognitionRef.current?.stop();
        } catch {
          // Ignore stop error
        }
      };

      try {
        const rec = new Ctor();
        rec.lang = lang === 'auto' ? 'en-LK' : lang;
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 1;

        rec.onstart = () => {
          setIsListening(true);
          setMicPermission('granted');
          if (mode === 'wake_standby') {
            logWakeDebug('Standby active — listening for "Aria..."');
          }
          if (mode === 'manual') {
            maybeDuckForMic();
          }
        };

        rec.onresult = (event) => {
          const resultsLen = event.results.length;
          wakeLastResultCountRef.current = resultsLen;

          // Self-speech / Echo Guard: ignore audio captured during TTS playback + 400ms cooldown
          if (
            wakeWordEnabledRef.current &&
            wakeModeRef.current !== 'active' &&
            (isAiSpeakingRef.current || Date.now() < echoCooldownUntilRef.current)
          ) {
            if (wakeBoundaryTimerRef.current !== null) {
              window.clearTimeout(wakeBoundaryTimerRef.current);
              wakeBoundaryTimerRef.current = null;
            }
            wakeBoundaryPhraseRef.current = '';
            setWakeModeSynced('cooldown');
            logWakeDebug('Echo guard active — ignoring speech while Aria speaks');
            return;
          }

          // ACTIVE WAKE COMMAND CAPTURE WINDOW
          if (wakeWordEnabledRef.current && wakeModeRef.current === 'active') {
            let finalText = '';
            let interimText = '';
            const startIdx = Math.min(wakeActiveStartIdxRef.current, resultsLen);
            for (let i = startIdx; i < resultsLen; i += 1) {
              const res = event.results[i];
              let text = res?.[0]?.transcript || '';
              if (i === startIdx) {
                text = stripLeadingWakeWord(text);
              }
              if (!text) continue;
              if (res.isFinal) {
                finalText += `${text} `;
              } else {
                interimText += `${text} `;
              }
            }

            finalBufferRef.current = finalText.trim();
            interimBufferRef.current = interimText.trim();
            const combined = `${finalBufferRef.current} ${interimBufferRef.current}`
              .replace(/\s+/g, ' ')
              .trim();
            setInterimTranscript(combined);

            clearSilenceTimer();
            if (combined) {
              // Capture command until ~1.2s end-of-speech pause
              silenceTimerRef.current = window.setTimeout(() => {
                finishWakeCommandWindow();
              }, ACTIVE_END_PAUSE_MS);
            }
            return;
          }

          // STANDBY WAKE-WORD DETECTION MODE
          if (wakeWordEnabledRef.current && mode === 'wake_standby') {
            // Inspect only the latest utterance result(s) since last final
            let latestIdx = resultsLen - 1;
            if (latestIdx < 0) return;

            // Find the start of the active unfinalized tail (or single latest finalized result)
            let tailStart = latestIdx;
            while (tailStart > 0 && !event.results[tailStart - 1].isFinal) {
              tailStart -= 1;
            }
            let tailText = '';
            let tailIsFinal = true;
            for (let i = tailStart; i < resultsLen; i += 1) {
              const res = event.results[i];
              tailText += `${res?.[0]?.transcript || ''} `;
              if (!res.isFinal) tailIsFinal = false;
            }
            tailText = tailText.trim();
            if (!tailText) return;

            const analysis = analyzeWakeUtterance(tailText);

            if (analysis.isWakeOnly) {
              if (tailIsFinal) {
                // SpeechRecognition itself detected a boundary pause right after "Aria"
                logWakeDebug('Heard "Aria" (final boundary) — activating command window');
                activateWakeCommandWindow(resultsLen);
                return;
              }
              // Interim standalone "Aria": start ~420ms pause check to confirm no continuation words follow
              const normTail = normalizeCommandText(tailText);
              if (
                wakeBoundaryPhraseRef.current !== normTail ||
                wakeBoundaryTimerRef.current === null
              ) {
                wakeBoundaryPhraseRef.current = normTail;
                logWakeDebug('Heard "Aria" — checking 420ms pause...');
                if (wakeBoundaryTimerRef.current !== null) {
                  window.clearTimeout(wakeBoundaryTimerRef.current);
                }
                const anchorAt = tailStart;
                wakeBoundaryTimerRef.current = window.setTimeout(() => {
                  wakeBoundaryTimerRef.current = null;
                  if (
                    wakeModeRef.current === 'standby' &&
                    wakeBoundaryPhraseRef.current === normTail
                  ) {
                    logWakeDebug('Pause confirmed — listening for command');
                    activateWakeCommandWindow(anchorAt);
                  }
                }, WAKE_BOUNDARY_PAUSE_MS);
              }
              return;
            }

            // User kept speaking straight through "Aria..." (or mentioned it mid-sentence):
            // cancel any pending boundary timer and ignore so we never hijack normal speech!
            const hadBoundaryPending = wakeBoundaryTimerRef.current !== null;
            if (wakeBoundaryTimerRef.current !== null) {
              window.clearTimeout(wakeBoundaryTimerRef.current);
              wakeBoundaryTimerRef.current = null;
            }
            wakeBoundaryPhraseRef.current = '';
            if (hadBoundaryPending || /\b(?:aria|arya)\b/i.test(tailText)) {
              logWakeDebug(`Ignored "${tailText.slice(0, 44)}" — no pause after "Aria"`);
            }
            return;
          }

          // STANDARD MANUAL / PUSH-TO-TALK MODE
          let finalText = '';
          let interimText = '';
          for (let i = 0; i < resultsLen; i += 1) {
            const result = event.results[i];
            const text = result?.[0]?.transcript || '';
            if (result.isFinal) {
              finalText += `${text} `;
            } else {
              interimText += `${text} `;
            }
          }
          finalBufferRef.current = finalText.trim();
          interimBufferRef.current = interimText.trim();
          const combined = `${finalBufferRef.current} ${interimBufferRef.current}`
            .replace(/\s+/g, ' ')
            .trim();
          setInterimTranscript(combined);

          clearSilenceTimer();
          if (combined && !pushToTalkRef.current) {
            silenceTimerRef.current = window.setTimeout(() => {
              if (!manualStopRef.current) {
                try {
                  rec.stop();
                } catch {
                  // Ignore stop error
                }
              }
            }, autoSendRef.current ? 1450 : 2400);
          }
        };

        rec.onerror = (ev) => {
          clearSilenceTimer();
          if (wakeBoundaryTimerRef.current !== null) {
            window.clearTimeout(wakeBoundaryTimerRef.current);
            wakeBoundaryTimerRef.current = null;
          }
          const errCode = ev?.error || 'unknown';
          if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
            wakeRestartOnEndRef.current = false;
            setIsListening(false);
            setMicPermission((prev) => (prev === 'unsupported' ? prev : 'denied'));
            setError('Allow microphone access once in your app settings to use voice.');
            logWakeDebug('Mic permission blocked — allow once to remember');
          } else if (errCode === 'network') {
            // Electron Chromium lacks Google's cloud speech key — switch seamlessly to MediaRecorder + local STT
            useRecorderFallbackRef.current = true;
            wakeRestartOnEndRef.current = false;
            if (mode === 'manual') {
              void startRecorderFallback();
              return;
            }
            setIsListening(false);
            setError('Click the mic button to use Aria local voice recorder.');
            logWakeDebug('Switched to local MediaRecorder STT fallback');
          } else if (errCode === 'no-speech') {
            if (!wakeWordEnabledRef.current) {
              setError('No speech detected — try speaking a little closer.');
            }
          } else if (errCode !== 'aborted') {
            if (!wakeWordEnabledRef.current) {
              setError('Voice input paused — click the mic button to try again.');
            }
          }
          if (!wakeWordEnabledRef.current) {
            setIsListening(false);
          }
          restoreMicDuck();
        };

        rec.onend = () => {
          clearSilenceTimer();
          if (wakeBoundaryTimerRef.current !== null) {
            window.clearTimeout(wakeBoundaryTimerRef.current);
            wakeBoundaryTimerRef.current = null;
          }
          if (activeMaxTimerRef.current !== null) {
            window.clearTimeout(activeMaxTimerRef.current);
            activeMaxTimerRef.current = null;
          }
          restoreMicDuck();

          if (wakeWordEnabledRef.current && !manualStopRef.current && wakeRestartOnEndRef.current) {
            if (wakeModeRef.current === 'active') {
              flushTranscript(true, { fromWakeWord: true });
              const inCooldown =
                isAiSpeakingRef.current || Date.now() < echoCooldownUntilRef.current;
              setWakeModeSynced(inCooldown ? 'cooldown' : 'standby');
            }
            // Gently keep continuous wake listener alive
            wakeRestartTimerRef.current = window.setTimeout(() => {
              wakeRestartTimerRef.current = null;
              if (wakeWordEnabledRef.current && !manualStopRef.current) {
                startRecognitionSession({ mode: 'wake_standby' });
              }
            }, 140);
            return;
          }

          setIsListening(false);
          if (!emittedRef.current && mode === 'manual') {
            flushTranscript(pushToTalkRef.current || autoSendRef.current, {
              fromWakeWord: false,
            });
          }
        };

        recognitionRef.current = rec;
        rec.start();
        return true;
      } catch {
        setIsListening(false);
        restoreMicDuck();
        setError('Could not start microphone listening.');
        return false;
      }
    },
    [
      cancelActiveToStandby,
      clearSilenceTimer,
      clearWakeTimers,
      flushTranscript,
      lang,
      logWakeDebug,
      maybeDuckForMic,
      playActivationChime,
      restoreMicDuck,
      setWakeModeSynced,
    ],
  );

  const startListening = useCallback(() => {
    if (wakeWordEnabledRef.current) {
      // If already in standby, manual mic click jumps straight into Active Command Window
      if (isListening && wakeModeRef.current === 'standby') {
        clearWakeTimers();
        finalBufferRef.current = '';
        interimBufferRef.current = '';
        emittedRef.current = false;
        wakeActiveStartIdxRef.current = wakeLastResultCountRef.current;
        setInterimTranscript('');
        setWakeModeSynced('active');
        maybeDuckForMic();
        playActivationChime();
        activeMaxTimerRef.current = window.setTimeout(() => {
          if (wakeModeRef.current === 'active') {
            flushTranscript(true, { fromWakeWord: true });
            cancelActiveToStandby();
          }
        }, ACTIVE_MAX_WINDOW_MS);
        return true;
      }
      return startRecognitionSession({ mode: 'wake_standby' });
    }
    return startRecognitionSession({ mode: 'manual' });
  }, [
    cancelActiveToStandby,
    clearWakeTimers,
    flushTranscript,
    isListening,
    maybeDuckForMic,
    playActivationChime,
    setWakeModeSynced,
    startRecognitionSession,
  ]);

  const toggleListening = useCallback(() => {
    if (wakeWordEnabledRef.current) {
      if (wakeModeRef.current === 'active') {
        // Submit active command and return to standby
        stopListening({ submitIfBuffered: true });
        wakeRestartTimerRef.current = window.setTimeout(() => {
          wakeRestartTimerRef.current = null;
          if (wakeWordEnabledRef.current) {
            startRecognitionSession({ mode: 'wake_standby' });
          }
        }, 160);
      } else {
        startListening();
      }
      return;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      stopRecorderFallback();
      return;
    }
    if (isListening) {
      stopListening({ submitIfBuffered: true });
    } else {
      startListening();
    }
  }, [isListening, startListening, startRecognitionSession, stopListening, stopRecorderFallback]);

  // Self-speech / Echo Guard: sync wakeState with AI speaking + 400ms cooldown
  useEffect(() => {
    if (!wakeWordEnabled) {
      prevAiSpeakingRef.current = isAiSpeaking;
      return;
    }

    if (isAiSpeaking) {
      prevAiSpeakingRef.current = true;
      if (echoCooldownTimerRef.current !== null) {
        window.clearTimeout(echoCooldownTimerRef.current);
        echoCooldownTimerRef.current = null;
      }
      if (wakeBoundaryTimerRef.current !== null) {
        window.clearTimeout(wakeBoundaryTimerRef.current);
        wakeBoundaryTimerRef.current = null;
      }
      wakeBoundaryPhraseRef.current = '';
      if (wakeModeRef.current !== 'active') {
        setWakeModeSynced('cooldown');
      }
      return;
    }

    if (prevAiSpeakingRef.current && !isAiSpeaking) {
      prevAiSpeakingRef.current = false;
      echoCooldownUntilRef.current = Date.now() + ECHO_COOLDOWN_MS;
      if (wakeModeRef.current !== 'active') {
        setWakeModeSynced('cooldown');
      }
      if (echoCooldownTimerRef.current !== null) {
        window.clearTimeout(echoCooldownTimerRef.current);
      }
      echoCooldownTimerRef.current = window.setTimeout(() => {
        echoCooldownTimerRef.current = null;
        if (
          wakeWordEnabledRef.current &&
          !isAiSpeakingRef.current &&
          wakeModeRef.current === 'cooldown'
        ) {
          setWakeModeSynced('standby');
        }
      }, ECHO_COOLDOWN_MS);
    }
  }, [isAiSpeaking, setWakeModeSynced, wakeWordEnabled]);

  // Auto-start/stop continuous Wake Word listener when toggled (and on lang change while enabled)
  useEffect(() => {
    if (!isSupported) return undefined;
    if (wakeWordEnabled) {
      startRecognitionSession({ mode: 'wake_standby' });
      return () => {
        clearSilenceTimer();
        clearWakeTimers();
        manualStopRef.current = true;
        wakeRestartOnEndRef.current = false;
        try {
          recognitionRef.current?.stop();
        } catch {
          // Ignore stop error
        }
        restoreMicDuck();
      };
    }

    // Turned off
    if (wakeModeRef.current !== 'off') {
      stopListening({ submitIfBuffered: false });
      setWakeModeSynced('off');
    }
    return undefined;
  }, [
    wakeWordEnabled,
    lang,
    isSupported,
    startRecognitionSession,
    stopListening,
    clearSilenceTimer,
    clearWakeTimers,
    restoreMicDuck,
    setWakeModeSynced,
  ]);

  // Quick Esc hotkey: cancel Active Command Window -> Standby (or stop manual mic listening)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onKeyDown = (ev) => {
      if (ev.key !== 'Escape') return;
      if (wakeModeRef.current === 'active') {
        ev.preventDefault();
        cancelActiveToStandby();
      } else if (!wakeWordEnabledRef.current && isListening) {
        ev.preventDefault();
        stopListening({ submitIfBuffered: false });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cancelActiveToStandby, isListening, stopListening]);

  const setLang = useCallback((nextLang) => {
    const valid = nextLang === 'en-US' || nextLang === 'si-LK' ? nextLang : 'auto';
    setLangState(valid);
    try {
      localStorage.setItem(STT_LANG_KEY, valid);
    } catch {
      // Ignore storage error
    }
  }, []);

  const setAutoSendOnSilence = useCallback((enabled) => {
    const next = Boolean(enabled);
    autoSendRef.current = next;
    setAutoSendState(next);
    try {
      localStorage.setItem(STT_AUTOSEND_KEY, String(next));
    } catch {
      // Ignore storage error
    }
  }, []);

  const setDuckOnListen = useCallback((enabled) => {
    const next = Boolean(enabled);
    duckOnListenRef.current = next;
    setDuckOnListenState(next);
    try {
      localStorage.setItem(STT_DUCK_LISTEN_KEY, String(next));
    } catch {
      // Ignore storage error
    }
  }, []);

  const setPushToTalk = useCallback((enabled) => {
    const next = Boolean(enabled);
    pushToTalkRef.current = next;
    setPushToTalkState(next);
    try {
      localStorage.setItem(STT_PTT_KEY, String(next));
    } catch {
      // Ignore storage error
    }
    if (next && wakeWordEnabledRef.current) {
      wakeWordEnabledRef.current = false;
      setWakeWordEnabledState(false);
      try {
        localStorage.setItem(STT_WAKE_WORD_KEY, 'false');
      } catch {
        // Ignore storage error
      }
    }
  }, []);

  const setWakeWordEnabled = useCallback((enabled) => {
    const next = Boolean(enabled);
    wakeWordEnabledRef.current = next;
    setWakeWordEnabledState(next);
    try {
      localStorage.setItem(STT_WAKE_WORD_KEY, String(next));
    } catch {
      // Ignore storage error
    }
    if (!next) {
      logWakeDebug('Wake Word turned Off');
    } else {
      logWakeDebug('Wake Word turned On — listening for "Aria..."');
    }
    if (next && pushToTalkRef.current) {
      pushToTalkRef.current = false;
      setPushToTalkState(false);
      try {
        localStorage.setItem(STT_PTT_KEY, 'false');
      } catch {
        // Ignore storage error
      }
    }
  }, [logWakeDebug]);

  const enableMicAndWakeWord = useCallback(async () => {
    setError(null);
    if (!isSupported) {
      setMicPermission('unsupported');
      setError('Voice input (SpeechRecognition) is not supported in this browser.');
      return false;
    }
    setWakeWordEnabled(true);
    try {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        const stream = await acquireMicStream();
        for (const track of stream.getTracks()) {
          track.stop();
        }
      }
      logWakeDebug('Mic granted — listening for "Aria..."');
      startRecognitionSession({ mode: 'wake_standby' });
      return true;
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Microphone permission blocked. Allow mic access in browser settings and retry.'
          : 'Could not access microphone. Check input device permissions.';
      setMicPermission('denied');
      setError(msg);
      logWakeDebug('Mic blocked — permission required');
      return false;
    }
  }, [isSupported, acquireMicStream, logWakeDebug, setWakeWordEnabled, startRecognitionSession]);

  const setCommandGuard = useCallback((enabled) => {
    const next = Boolean(enabled);
    commandGuardRef.current = next;
    setCommandGuardState(next);
    try {
      localStorage.setItem(STT_COMMAND_GUARD_KEY, String(next));
    } catch {
      // Ignore storage error
    }
  }, []);

  useEffect(() => {
    return () => {
      clearSilenceTimer();
      clearWakeTimers();
      if (echoCooldownTimerRef.current !== null) {
        window.clearTimeout(echoCooldownTimerRef.current);
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup error
      }
      try {
        if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
          void audioCtxRef.current.close();
        }
      } catch {
        // Ignore AudioContext cleanup error
      }
      restoreMicDuck();
    };
  }, [clearSilenceTimer, clearWakeTimers, restoreMicDuck]);

  return useMemo(
    () => ({
      isSupported,
      isListening,
      interimTranscript,
      error,
      lang,
      autoSendOnSilence,
      duckOnListen,
      pushToTalk,
      commandGuard,
      wakeWordEnabled,
      wakeState,
      micPermission,
      selectedMicId,
      micDevices,
      micFallbackNotice,
      refreshMicDevices,
      setSelectedMicId,
      wakeDebugLine,
      startListening,
      stopListening,
      cancelActiveToStandby,
      toggleListening,
      setLang,
      setAutoSendOnSilence,
      setDuckOnListen,
      setPushToTalk,
      setCommandGuard,
      setWakeWordEnabled,
      enableMicAndWakeWord,
      clearError: () => setError(null),
      notifyManualVolumeChange,
    }),
    [
      isSupported,
      isListening,
      interimTranscript,
      error,
      lang,
      autoSendOnSilence,
      duckOnListen,
      pushToTalk,
      commandGuard,
      wakeWordEnabled,
      wakeState,
      micPermission,
      selectedMicId,
      micDevices,
      micFallbackNotice,
      refreshMicDevices,
      setSelectedMicId,
      wakeDebugLine,
      startListening,
      stopListening,
      cancelActiveToStandby,
      toggleListening,
      setLang,
      setAutoSendOnSilence,
      setDuckOnListen,
      setPushToTalk,
      setCommandGuard,
      setWakeWordEnabled,
      enableMicAndWakeWord,
      notifyManualVolumeChange,
    ],
  );
}
