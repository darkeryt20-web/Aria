import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import {
  Activity,
  Disc3,
  Layers,
  Mic,
  Radio,
  Smile,
  Sparkles,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import {
  AiSpeechAudioEngine,
  MusicAudioEngine,
  type AudioBandFrame,
} from '../utils/audioAnalyzer';
import {
  PeakHoldTracker,
  buildDisplaySpectrum,
  drawAiFacePresence,
  drawBallVisualizer,
  drawBarsVisualizer,
  drawCircleVisualizer,
  drawCyberGirlAvatar,
  drawMinimalVisualizer,
  drawVoiceSpectrumRing,
  drawWaveformVisualizer,
  type RenderPalette,
} from '../utils/visualizerRenderer';
import type {
  AudioEngineState,
  AvatarScale,
  ConnectionStatus,
  PcPlaybackState,
  PresenceMode,
  SpeechTelemetry,
  VisualizerMode,
} from '../types/chat';

interface AriaVisualizerProps {
  userName: string;
  pcState: PcPlaybackState;
  connectionStatus: ConnectionStatus;
  isThinking: boolean;
  latencyMs: number | null;
  repeatEnabled: boolean;
  audioEngineState: AudioEngineState;
  musicAudioEngine?: MusicAudioEngine | null;
  aiSpeechEngine?: AiSpeechAudioEngine | null;
  pcAudioRef?: RefObject<HTMLAudioElement | null> | null;
  speechTelemetryRef?: RefObject<SpeechTelemetry> | null;
  visualizerMode: VisualizerMode;
  presenceMode: PresenceMode;
  separateAudioReactivity?: boolean;
  reactivitySensitivity?: number;
  voiceSyncSensitivity?: number;
  avatarScale?: AvatarScale;
  reducedMotion?: boolean;
  onChangeVisualizerMode?: (mode: VisualizerMode) => void;
  onChangePresenceMode?: (mode: PresenceMode) => void;
  isDuckingMusic?: boolean;
  hasSpeakableReply?: boolean;
  onOrbClick: () => void;
  onOpenSetup: () => void;
  onOpenMiniDb: () => void;
  onToggleRepeat: () => void;
  onToggleAiMute: () => void;
  onSpeakLatest: () => void;
}

const PRESENCE_OPTIONS: Array<{ id: PresenceMode; label: string }> = [
  { id: 'cyber_girl', label: 'Cyber Girl' },
  { id: 'face', label: 'Simple Face' },
  { id: 'ball', label: 'Core Ball' },
  { id: 'circle', label: 'Minimal Ring' },
  { id: 'none', label: 'None' },
];

const VISUALIZER_OPTIONS: Array<{ id: VisualizerMode; label: string }> = [
  { id: 'bars', label: 'Bars' },
  { id: 'circle', label: 'Circle' },
  { id: 'ball', label: 'Ball' },
  { id: 'waveform', label: 'Wave' },
  { id: 'off', label: 'Minimal' },
];

const EMPTY_SPEECH: SpeechTelemetry = {
  isSpeaking: false,
  level: 0,
  viseme: 'rest',
  mouthOpen: 0,
  mouthWidth: 0.58,
  jawDrop: 0,
  lipCurve: 0.16,
  emphasis: 0,
};

const IDLE_MUSIC_FRAME: AudioBandFrame = {
  bass: 0,
  lowMid: 0,
  highMid: 0,
  treble: 0,
  energy: 0,
  bands: new Float32Array(48),
  waveform: new Float32Array(64),
  isActive: false,
  source: 'idle',
};

export function AriaVisualizer({
  userName,
  pcState,
  connectionStatus,
  isThinking,
  latencyMs,
  repeatEnabled,
  audioEngineState,
  musicAudioEngine = null,
  aiSpeechEngine = null,
  pcAudioRef = null,
  speechTelemetryRef = null,
  visualizerMode,
  presenceMode,
  separateAudioReactivity = true,
  reactivitySensitivity = 1.0,
  voiceSyncSensitivity = 1.0,
  avatarScale = 'standard',
  reducedMotion = false,
  onChangeVisualizerMode,
  onChangePresenceMode,
  isDuckingMusic = false,
  hasSpeakableReply = false,
  onOrbClick,
  onOpenSetup,
  onOpenMiniDb,
  onToggleRepeat,
  onToggleAiMute,
  onSpeakLatest,
}: AriaVisualizerProps) {
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fallbackMusicEngineRef = useRef<MusicAudioEngine | null>(null);
  const fallbackSpeechEngineRef = useRef<AiSpeechAudioEngine | null>(null);

  if (!musicAudioEngine && !fallbackMusicEngineRef.current) {
    fallbackMusicEngineRef.current = new MusicAudioEngine();
  }
  if (!aiSpeechEngine && !fallbackSpeechEngineRef.current) {
    fallbackSpeechEngineRef.current = new AiSpeechAudioEngine();
  }

  const liveRef = useRef({
    pcState,
    isThinking,
    audioEngineState,
    musicEngine: musicAudioEngine ?? fallbackMusicEngineRef.current!,
    speechEngine: aiSpeechEngine ?? fallbackSpeechEngineRef.current!,
    pcAudioRef,
    speechTelemetryRef,
    visualizerMode,
    presenceMode,
    separateAudioReactivity,
    reactivitySensitivity,
    voiceSyncSensitivity,
    avatarScale,
    reducedMotion,
  });

  liveRef.current = {
    pcState,
    isThinking,
    audioEngineState,
    musicEngine: musicAudioEngine ?? fallbackMusicEngineRef.current!,
    speechEngine: aiSpeechEngine ?? fallbackSpeechEngineRef.current!,
    pcAudioRef,
    speechTelemetryRef,
    visualizerMode,
    presenceMode,
    separateAudioReactivity,
    reactivitySensitivity,
    voiceSyncSensitivity,
    avatarScale,
    reducedMotion,
  };

  useEffect(() => {
    const canvas = stageCanvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const systemReducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const peakTracker = new PeakHoldTracker(48);
    const displaySpectrum = new Float32Array(48);

    let rafId = 0;
    let lastAnimTime = performance.now();
    let lastDrawnAt = 0;
    let idlePhase = 0;
    let voicePhase = 0;
    let musicPhase = 0;
    let blinkAmount = 0;
    let blinkState: 'open' | 'closing' | 'closed_hold' | 'opening' = 'open';
    let blinkTimer = 0;
    let nextBlinkAt = performance.now() + 2600;
    let isPageHidden =
      typeof document !== 'undefined' && document.visibilityState === 'hidden';

    const renderFrame = (now: number) => {
      rafId = 0;
      if (isPageHidden) return;

      const {
        pcState: st,
        isThinking: thinking,
        audioEngineState: engine,
        musicEngine,
        speechEngine,
        pcAudioRef: audioRef,
        speechTelemetryRef: speechRef,
        visualizerMode: visMode,
        presenceMode: presMode,
        separateAudioReactivity: separateReactivity,
        reactivitySensitivity: sensitivity,
        voiceSyncSensitivity: voiceSens,
        avatarScale: scalePref,
        reducedMotion: prefReducedMotion,
      } = liveRef.current;

      const isReduced = Boolean(prefReducedMotion || systemReducedMotion);
      const mode = engine?.mode || 'idle';
      const isMusicPlaying =
        st.state === 'Playing' &&
        st.volume > 0 &&
        (mode === 'music_playing' || mode === 'ai_and_music');
      const isDownloading =
        st.state === 'Downloading' ||
        st.state === 'Searching' ||
        st.stage === 'retrying';
      const isOffline = Boolean(st.offlineMode || st.isOnline === false);
      const isError = st.state === 'Error';

      const speechRaw = speechRef?.current;
      const speechTel =
        engine?.isMuted || !speechRaw?.isSpeaking ? EMPTY_SPEECH : speechRaw;

      const isSpeakingHint =
        !engine?.isMuted &&
        Boolean(speechTel.isSpeaking && (speechTel.level > 0.01 || speechTel.mouthOpen > 0.01));
      const isStageActive =
        isMusicPlaying || isSpeakingHint || isDownloading || thinking;

      // Adaptive FPS throttle (~50 FPS when active, ~24 FPS when purely idle)
      const targetIntervalMs = isStageActive ? 19 : 42;
      if (!isReduced && lastDrawnAt > 0 && now - lastDrawnAt < targetIntervalMs) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      const dtMs = Math.max(4, Math.min(64, now - lastAnimTime));
      const dtSec = dtMs / 1000;
      lastAnimTime = now;
      lastDrawnAt = now;

      // Engine 1: Music-only Audio Analyzer (HTMLAudioElement AnalyserNode / pc-agent tap)
      const musicFrame = musicEngine.sampleFrame({
        audioEl: audioRef?.current ?? null,
        isMusicPlaying,
        isMuted: st.volume === 0,
        sensitivity: sensitivity || 1.0,
        dtMs,
      });

      // Engine 2: AI Speech-only Audio & Viseme Analyzer (TTS AudioContext / SpeechSynthesis cadence)
      const prelimVoicePhase = voicePhase + dtSec * 1.1;
      const aiSpeech = speechEngine.sampleFrame({
        speech: speechTel,
        isAiMuted: Boolean(engine?.isMuted),
        voiceSensitivity: voiceSens || 1.0,
        phase: prelimVoicePhase,
        dtMs,
      });

      const aiActive = aiSpeech.isSpeaking && aiSpeech.level > 0.015;
      const palette: RenderPalette = {
        primaryRgb: isError
          ? '248, 113, 113'
          : isOffline
            ? '245, 158, 11'
            : aiActive
              ? '56, 189, 248'
              : thinking
                ? '167, 139, 250'
                : '96, 165, 250',
        secondaryRgb: isError
          ? '239, 68, 68'
          : isOffline
            ? '251, 191, 36'
            : aiActive
              ? '167, 139, 250'
              : '99, 102, 241',
        accentHex: isError ? '#F87171' : isOffline ? '#FBBF24' : '#38BDF8',
        secondaryHex: isError ? '#DC2626' : isOffline ? '#D97706' : '#818CF8',
        isError,
        isOffline,
      };

      if (!isReduced) {
        idlePhase += dtSec * 0.85;
        voicePhase +=
          dtSec * (0.65 + aiSpeech.level * 1.55 + (thinking ? 0.5 : 0));
        musicPhase +=
          dtSec *
          (0.65 +
            musicFrame.energy * 1.45 +
            (separateReactivity ? 0 : aiSpeech.level * 1.25));
      }

      // Priority-locked full blink state machine: close (75ms) -> hold (60ms) -> open (110ms)
      if (!isReduced && (presMode === 'cyber_girl' || presMode === 'face')) {
        if (blinkState === 'open') {
          blinkAmount = 0;
          const wantsEmphasisBlink =
            aiActive &&
            aiSpeech.emphasis > 0.76 &&
            nextBlinkAt - now < 1600 &&
            Math.random() < 0.035;
          if (now >= nextBlinkAt || wantsEmphasisBlink) {
            blinkState = 'closing';
            blinkTimer = 0;
          }
        } else if (blinkState === 'closing') {
          blinkTimer += dtSec;
          const t = Math.min(1, blinkTimer / 0.075);
          blinkAmount = 1 - Math.pow(1 - t, 2); // fast ease-out close
          if (t >= 1) {
            blinkState = 'closed_hold';
            blinkTimer = 0;
            blinkAmount = 1;
          }
        } else if (blinkState === 'closed_hold') {
          blinkTimer += dtSec;
          blinkAmount = 1; // strictly locked closed — zero glow bleed
          if (blinkTimer >= 0.06) {
            blinkState = 'opening';
            blinkTimer = 0;
          }
        } else {
          blinkTimer += dtSec;
          const t = Math.min(1, blinkTimer / 0.11);
          blinkAmount = Math.pow(1 - t, 1.8); // smooth natural open
          if (t >= 1) {
            blinkState = 'open';
            blinkTimer = 0;
            blinkAmount = 0;
            nextBlinkAt = now + 2600 + Math.random() * 2800;
          }
        }
      } else {
        blinkState = 'open';
        blinkTimer = 0;
        blinkAmount = 0;
      }

      // Build display spectrum strictly obeying separateAudioReactivity
      buildDisplaySpectrum(
        musicFrame,
        mode,
        aiSpeech,
        separateReactivity,
        displaySpectrum,
      );
      const peaks = peakTracker.update(displaySpectrum, dtSec);
      const isVisIdle =
        musicFrame.energy < 0.008 && (separateReactivity || !aiActive);

      // Single unified canvas with sharp DPR scaling
      const logicalW = 380;
      const logicalH = 456;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (
        canvas.width !== Math.round(logicalW * dpr) ||
        canvas.height !== Math.round(logicalH * dpr)
      ) {
        canvas.width = Math.round(logicalW * dpr);
        canvas.height = Math.round(logicalH * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, logicalW, logicalH);

      const cx = logicalW / 2;
      const hasPresence = presMode !== 'none';
      const hasVisualizer = visMode !== 'off';
      const scaleMul =
        scalePref === 'compact' ? 0.88 : scalePref === 'prominent' ? 1.16 : 1.04;

      if (hasPresence) {
        const presCy = hasVisualizer ? 176 : 224;
        const basePresR = hasVisualizer ? 104 : 126;
        const presR = Math.min(hasVisualizer ? 116 : 140, basePresR * scaleMul);

        // Decoupled frames for AI Presence when separation is active
        const presenceMusicFrame = separateReactivity ? IDLE_MUSIC_FRAME : musicFrame;
        const presencePhase = separateReactivity ? voicePhase : musicPhase;

        if (presMode === 'cyber_girl') {
          drawCyberGirlAvatar(
            ctx,
            cx,
            presCy,
            presR,
            aiSpeech,
            musicFrame,
            separateReactivity,
            thinking,
            blinkAmount,
            presencePhase,
            idlePhase,
            palette,
            isReduced,
          );
        } else if (presMode === 'face') {
          drawAiFacePresence(
            ctx,
            cx,
            presCy,
            presR,
            aiSpeech,
            musicFrame,
            separateReactivity,
            thinking,
            blinkAmount,
            presencePhase,
            idlePhase,
            palette,
            isReduced,
          );
        } else if (presMode === 'ball') {
          drawVoiceSpectrumRing(
            ctx,
            cx,
            presCy,
            presR * 1.05,
            aiSpeech,
            voicePhase,
            palette,
            isReduced,
          );
          drawBallVisualizer(
            ctx,
            cx,
            presCy,
            presR * 0.86,
            presenceMusicFrame,
            aiSpeech.level,
            thinking,
            presencePhase,
            palette,
            isReduced,
          );
        } else if (presMode === 'circle') {
          drawVoiceSpectrumRing(
            ctx,
            cx,
            presCy,
            presR * 1.02,
            aiSpeech,
            voicePhase,
            palette,
            isReduced,
          );
          drawCircleVisualizer(
            ctx,
            cx,
            presCy,
            presR * 0.78,
            separateReactivity ? aiSpeech.vocalBands : displaySpectrum,
            presenceMusicFrame,
            aiSpeech.level,
            presencePhase,
            palette,
          );
        } else if (presMode === 'bars') {
          drawBarsVisualizer(
            ctx,
            24,
            presCy - 72,
            logicalW - 48,
            144,
            displaySpectrum,
            peaks,
            palette,
            isVisIdle,
          );
        }

        // Download progress ring around centerpiece
        if (isDownloading) {
          const pct =
            st.state === 'Searching'
              ? 0.28
              : Math.max(0.08, Math.min(1, (st.downloadProgress || 0) / 100));
          const ringR = presR + 18;
          ctx.beginPath();
          ctx.arc(cx, presCy, ringR, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
          ctx.lineWidth = 2.5;
          ctx.stroke();

          ctx.beginPath();
          const startA =
            -Math.PI / 2 + (st.state === 'Searching' ? idlePhase * 1.8 : 0);
          ctx.arc(cx, presCy, ringR, startA, startA + Math.PI * 2 * pct);
          ctx.strokeStyle = palette.accentHex;
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
      }

      // Music Visualizer Zone (strictly music-reactive when separateReactivity is ON)
      const visSpeechLevel = separateReactivity ? 0 : aiSpeech.level;

      if (!hasPresence) {
        const fullCy = 200;
        if (aiActive && separateReactivity) {
          drawVoiceSpectrumRing(
            ctx,
            cx,
            fullCy,
            92 * scaleMul,
            aiSpeech,
            voicePhase,
            palette,
            isReduced,
          );
        }
        if (visMode === 'bars') {
          drawBarsVisualizer(
            ctx,
            18,
            106,
            logicalW - 36,
            190,
            displaySpectrum,
            peaks,
            palette,
            isVisIdle,
          );
        } else if (visMode === 'circle') {
          drawCircleVisualizer(
            ctx,
            cx,
            fullCy,
            92,
            displaySpectrum,
            musicFrame,
            visSpeechLevel,
            musicPhase,
            palette,
          );
        } else if (visMode === 'ball') {
          drawBallVisualizer(
            ctx,
            cx,
            fullCy,
            102,
            musicFrame,
            visSpeechLevel,
            thinking,
            musicPhase,
            palette,
            isReduced,
          );
        } else if (visMode === 'waveform') {
          drawWaveformVisualizer(
            ctx,
            16,
            116,
            logicalW - 32,
            168,
            musicFrame,
            visSpeechLevel,
            musicPhase,
            palette,
          );
        } else {
          drawMinimalVisualizer(
            ctx,
            24,
            fullCy - 20,
            logicalW - 48,
            40,
            Math.max(musicFrame.energy, visSpeechLevel),
            palette,
          );
        }
      } else {
        const dockY = 348;
        const dockH = 98;
        if (visMode === 'bars') {
          drawBarsVisualizer(
            ctx,
            20,
            dockY + 10,
            logicalW - 40,
            dockH - 16,
            displaySpectrum,
            peaks,
            palette,
            isVisIdle,
          );
        } else if (visMode === 'circle') {
          drawCircleVisualizer(
            ctx,
            cx,
            dockY + dockH / 2,
            32,
            displaySpectrum,
            musicFrame,
            visSpeechLevel,
            musicPhase,
            palette,
          );
        } else if (visMode === 'ball') {
          drawBallVisualizer(
            ctx,
            cx,
            dockY + dockH / 2,
            32,
            musicFrame,
            visSpeechLevel,
            thinking,
            musicPhase,
            palette,
            isReduced,
          );
        } else if (visMode === 'waveform') {
          drawWaveformVisualizer(
            ctx,
            18,
            dockY + 10,
            logicalW - 36,
            dockH - 18,
            musicFrame,
            visSpeechLevel,
            musicPhase,
            palette,
          );
        } else {
          drawMinimalVisualizer(
            ctx,
            32,
            dockY + dockH / 2 - 12,
            logicalW - 64,
            24,
            Math.max(musicFrame.energy, visSpeechLevel),
            palette,
          );
        }
      }

      if (!isReduced) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const handleVisibilityChange = () => {
      isPageHidden =
        typeof document !== 'undefined' && document.visibilityState === 'hidden';
      if (isPageHidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        lastAnimTime = performance.now();
        lastDrawnAt = 0;
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion, visualizerMode, presenceMode, separateAudioReactivity, avatarScale]);

  const mode = audioEngineState?.mode || 'idle';
  const isAiMuted = Boolean(audioEngineState?.isMuted);
  const isOffline = Boolean(pcState.offlineMode || pcState.isOnline === false);
  const isPlaying = pcState.state === 'Playing';
  const isPaused = pcState.state === 'Paused';
  const isMusicMuted = isPlaying && pcState.volume === 0;
  const cacheHits =
    pcState.health?.cacheHitCount ?? pcState.cacheStats?.cacheHitCount ?? 0;
  const cacheMb = pcState.health?.cacheMbUsed ?? pcState.cacheStats?.totalMb ?? 0;

  const presenceLabel =
    PRESENCE_OPTIONS.find((p) => p.id === presenceMode)?.label ||
    (presenceMode === 'bars' ? 'Full EQ' : 'Cyber Girl');
  const visualizerLabel =
    VISUALIZER_OPTIONS.find((v) => v.id === visualizerMode)?.label || 'Bars';

  const modeLabel =
    mode === 'ai_and_music'
      ? isDuckingMusic
        ? 'Aria Speaking · Ducked'
        : 'Speaking · Music Active'
      : mode === 'ai_speaking'
        ? 'Aria Speaking'
        : mode === 'music_playing'
          ? isMusicMuted
            ? 'Music Muted'
            : `${visualizerLabel} Active`
          : isPaused
            ? 'Music Paused'
            : 'Idle';

  const statusText =
    connectionStatus !== 'connected'
      ? connectionStatus === 'connecting'
        ? 'Connecting...'
        : 'Aria Offline'
      : isOffline
        ? 'Cached Only'
        : latencyMs !== null
          ? `Aria Synced: ${latencyMs}ms`
          : 'Aria Synced';

  return (
    <section
      id="sound-visualizer"
      aria-label="Aria Interactive Sound Visualizer"
      className="flex h-full flex-col items-center justify-between px-2 py-2 sm:py-3"
    >
      {/* Greeting Header */}
      <div className="text-center max-w-lg mx-auto">
        <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-50 text-balance leading-tight drop-shadow-[0_4px_20px_rgba(0,0,0,0.45)]">
          Hello,{' '}
          <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-violet-300 bg-clip-text text-transparent">
            {userName || 'there'}
          </span>
          !
          <span className="block mt-0.5 text-slate-50/95">How can I help you today?</span>
        </h1>
        <p className="mt-1.5 text-[11.5px] text-slate-300/75 truncate max-w-md mx-auto">
          {mode === 'ai_speaking' || mode === 'ai_and_music'
            ? isDuckingMusic
              ? 'Aria is speaking (PC music lowered temporarily)...'
              : 'Aria voice output active...'
            : isPlaying && pcState.title
              ? `Playing on PC: ${pcState.title}`
              : pcState.stage === 'retrying'
                ? `Retrying download (${pcState.retryCount ?? 1}/${pcState.maxRetries ?? 3})...`
                : pcState.state === 'Downloading'
                  ? `Downloading (${pcState.downloadProgress ?? 0}%): ${pcState.title || pcState.query || ''}`
                  : isThinking
                    ? 'Aria is processing your request...'
                    : 'Ask Aria to play songs, import Apple Music links, or manage queues.'}
        </p>
      </div>

      {/* Unified High-DPI Stage Canvas with Flanking Dual-Status Liquid Glass Pills */}
      <div className="relative my-1 flex w-full flex-col items-center justify-center">
        <div className="relative flex w-full items-center justify-center">
          {/* Left Flanking Status Pills (Desktop) */}
          <div className="hidden xl:flex flex-col gap-2.5 items-end absolute left-0 top-10 z-10">
            <button
              type="button"
              onClick={onToggleAiMute}
              aria-pressed={isAiMuted}
              className={`aria-glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                isAiMuted
                  ? 'border-amber-400/40 text-amber-200'
                  : mode === 'ai_speaking' || mode === 'ai_and_music'
                    ? 'border-cyan-300/50 text-cyan-100 shadow-[0_0_18px_-4px_rgba(34,211,238,0.5)]'
                    : 'text-slate-100'
              }`}
            >
              {isAiMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
              )}
              <span>{isAiMuted ? 'AI Voice: Muted' : 'AI Voice: On'}</span>
            </button>

            <div className="aria-glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium text-slate-200 whitespace-nowrap">
              <Activity
                className={`h-3.5 w-3.5 ${
                  isMusicMuted
                    ? 'text-amber-300'
                    : isPlaying
                      ? 'text-violet-300'
                      : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
              <span className="tabular-nums">
                {isMusicMuted
                  ? 'PC Music: Muted'
                  : isPaused
                    ? 'PC Music: Paused'
                    : isPlaying
                      ? `PC Music: ${pcState.volume}%`
                      : 'PC Music: Idle'}
              </span>
            </div>
          </div>

          {/* Center Canvas Stage */}
          <button
            type="button"
            onClick={onOrbClick}
            aria-label={
              pcState.audioUrl
                ? isPlaying
                  ? 'Pause current track'
                  : 'Resume current track'
                : 'Focus Aria prompt input'
            }
            className="group relative flex items-center justify-center rounded-full p-1 transition-transform duration-300 hover:scale-[1.018] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 cursor-pointer"
          >
            <canvas
              ref={stageCanvasRef}
              className="h-[340px] w-[284px] sm:h-[396px] sm:w-[330px] xl:h-[436px] xl:w-[364px]"
            />
            {pcState.state === 'Downloading' && (
              <span className="aria-glass-pill pointer-events-none absolute top-4 right-4 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold text-cyan-200 tabular-nums">
                {pcState.downloadProgress ?? 0}%
              </span>
            )}
          </button>

          {/* Right Flanking Status Pills (Desktop) */}
          <div className="hidden xl:flex flex-col gap-2.5 items-start absolute right-0 top-10 z-10">
            <button
              type="button"
              onClick={onOpenSetup}
              className={`aria-glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                isOffline
                  ? 'border-amber-400/40 text-amber-200'
                  : connectionStatus === 'connected'
                    ? 'border-emerald-400/35 text-emerald-200'
                    : 'text-slate-300'
              }`}
            >
              {isOffline ? (
                <WifiOff className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              ) : (
                <Radio
                  className={`h-3.5 w-3.5 ${
                    connectionStatus === 'connected' ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
              )}
              <span className="tabular-nums">{statusText}</span>
            </button>

            <button
              type="button"
              onClick={onOpenMiniDb}
              className="aria-glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium text-slate-200 whitespace-nowrap cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
              <span className="tabular-nums">
                {cacheHits > 0 || cacheMb > 0 ? `Cache: ${cacheMb} MB` : 'Cache Ready'}
              </span>
            </button>
          </div>
        </div>

        {/* Compact Status Pills on smaller viewports (< xl) */}
        <div className="mt-1 flex xl:hidden flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={onToggleAiMute}
            className="aria-glass-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold text-slate-100 cursor-pointer"
          >
            {isAiMuted ? (
              <VolumeX className="h-3 w-3 text-amber-300" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3 w-3 text-cyan-300" aria-hidden="true" />
            )}
            <span>{isAiMuted ? 'AI Muted' : 'AI Voice: On'}</span>
          </button>
          <span className="aria-glass-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] text-slate-200 tabular-nums">
            <Radio
              className={`h-3 w-3 ${connectionStatus === 'connected' ? 'text-emerald-400' : 'text-slate-400'}`}
              aria-hidden="true"
            />
            {statusText}
          </span>
          <button
            type="button"
            onClick={onOpenMiniDb}
            className="aria-glass-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] text-slate-200 tabular-nums cursor-pointer"
          >
            <Layers className="h-3 w-3 text-sky-300" aria-hidden="true" />
            {cacheMb > 0 ? `${cacheMb} MB` : 'Cache'}
          </button>
        </div>
      </div>

      {/* Subtle Voice Caption */}
      <div className="flex flex-col items-center gap-2 pb-1">
        <p className="text-[10.5px] text-slate-300/75 flex items-center gap-2">
          <span className={isAiMuted ? 'text-amber-300 font-medium' : ''}>
            {isAiMuted ? 'AI Voice: Muted' : 'AI Voice: Lip-Sync Ready'}
          </span>
          {reducedMotion && (
            <>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="inline-flex items-center gap-1 text-slate-400">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Reduced Motion
              </span>
            </>
          )}
        </p>
      </div>
    </section>
  );
}

