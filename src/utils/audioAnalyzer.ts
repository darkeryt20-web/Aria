import type { SpeechTelemetry } from '../types/chat';

export type AudioAnalyzerSource = 'analyser' | 'remote_tap' | 'idle';

export interface AudioBandFrame {
  bass: number;
  lowMid: number;
  highMid: number;
  treble: number;
  energy: number;
  bands: Float32Array;
  waveform: Float32Array;
  isActive: boolean;
  source: AudioAnalyzerSource;
}

export interface AiSpeechFrame {
  isSpeaking: boolean;
  level: number;
  viseme: string;
  mouthOpen: number;
  mouthWidth: number;
  jawDrop: number;
  lipCurve: number;
  emphasis: number;
  vocalBands: Float32Array;
  source: 'tts_analyser' | 'speech_synthesis' | 'idle';
}

export interface RemoteAudioTelemetryPayload {
  bass: number;
  lowMid: number;
  highMid: number;
  treble: number;
  energy: number;
  bands?: number[];
  waveform?: number[];
  ts?: number;
}

const BAND_COUNT = 48;
const WAVE_COUNT = 64;
const VOCAL_BAND_COUNT = 32;

interface MediaNodeBundle {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode;
  analyser: AnalyserNode;
}

const mediaElementRegistry = new WeakMap<HTMLMediaElement, MediaNodeBundle>();

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function clampNeg1Pos1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < -1 ? -1 : value > 1 ? 1 : value;
}

/**
 * Engine 1: MusicAudioEngine
 * Connected strictly to the music playback stream (local HTMLAudioElement Web Audio AnalyserNode
 * or pc-agent remote PCM tap). Completely decoupled from Aria's TTS voice.
 */
export class MusicAudioEngine {
  private freqBins: Uint8Array<ArrayBuffer> | null = null;
  private timeBins: Uint8Array<ArrayBuffer> | null = null;
  private attachedEl: HTMLAudioElement | null = null;
  private bundle: MediaNodeBundle | null = null;

  private smoothBass = 0;
  private smoothLowMid = 0;
  private smoothHighMid = 0;
  private smoothTreble = 0;
  private smoothEnergy = 0;
  private smoothBands = new Float32Array(BAND_COUNT);
  private smoothWaveform = new Float32Array(WAVE_COUNT);

  private remoteTarget: {
    bass: number;
    lowMid: number;
    highMid: number;
    treble: number;
    energy: number;
    bands: Float32Array;
    waveform: Float32Array;
    receivedAt: number;
  } | null = null;

  private logBinMap: Array<{ start: number; end: number }> | null = null;
  private cachedBinCount = 0;
  private cachedSampleRate = 48000;

  public attachElement(audioEl: HTMLAudioElement | null): boolean {
    if (!audioEl || typeof window === 'undefined') return false;
    if (this.attachedEl === audioEl && this.bundle) {
      if (this.bundle.ctx.state === 'suspended') {
        void this.bundle.ctx.resume().catch(() => {});
      }
      return true;
    }

    const existing = mediaElementRegistry.get(audioEl);
    if (existing) {
      this.attachedEl = audioEl;
      this.bundle = existing;
      this.ensureBuffers(existing.analyser);
      if (existing.ctx.state === 'suspended') {
        void existing.ctx.resume().catch(() => {});
      }
      return true;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      if (!audioEl.crossOrigin) {
        audioEl.crossOrigin = 'anonymous';
      }
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(audioEl);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.48;
      analyser.minDecibels = -88;
      analyser.maxDecibels = -18;

      source.connect(analyser);
      analyser.connect(ctx.destination);

      const bundle: MediaNodeBundle = { ctx, source, analyser };
      mediaElementRegistry.set(audioEl, bundle);
      this.attachedEl = audioEl;
      this.bundle = bundle;
      this.ensureBuffers(analyser);
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      return true;
    } catch {
      return false;
    }
  }

  private ensureBuffers(analyser: AnalyserNode): void {
    const binCount = analyser.frequencyBinCount;
    if (!this.freqBins || this.freqBins.length !== binCount) {
      this.freqBins = new Uint8Array(new ArrayBuffer(binCount));
    }
    const fftLen = analyser.fftSize;
    if (!this.timeBins || this.timeBins.length !== fftLen) {
      this.timeBins = new Uint8Array(new ArrayBuffer(fftLen));
    }
    const sr = this.bundle?.ctx.sampleRate || 48000;
    if (
      !this.logBinMap ||
      this.cachedBinCount !== binCount ||
      this.cachedSampleRate !== sr
    ) {
      this.cachedBinCount = binCount;
      this.cachedSampleRate = sr;
      this.logBinMap = this.buildLogBinMap(binCount, sr);
    }
  }

  private buildLogBinMap(
    binCount: number,
    sampleRate: number,
  ): Array<{ start: number; end: number }> {
    const nyquist = sampleRate / 2;
    const minFreq = 32;
    const maxFreq = Math.min(15000, nyquist * 0.92);
    const ratio = maxFreq / minFreq;
    const map: Array<{ start: number; end: number }> = [];

    for (let i = 0; i < BAND_COUNT; i += 1) {
      const f0 = minFreq * Math.pow(ratio, i / BAND_COUNT);
      const f1 = minFreq * Math.pow(ratio, (i + 1) / BAND_COUNT);
      const start = Math.max(1, Math.min(binCount - 1, Math.floor((f0 / nyquist) * binCount)));
      const end = Math.max(start, Math.min(binCount - 1, Math.ceil((f1 / nyquist) * binCount)));
      map.push({ start, end });
    }
    return map;
  }

  public pushRemoteTelemetry(payload: RemoteAudioTelemetryPayload | null): void {
    if (!payload || typeof payload !== 'object') return;
    const bands = new Float32Array(BAND_COUNT);
    if (Array.isArray(payload.bands) && payload.bands.length > 0) {
      const srcLen = payload.bands.length;
      for (let i = 0; i < BAND_COUNT; i += 1) {
        const mapped = (i / (BAND_COUNT - 1)) * (srcLen - 1);
        const lo = Math.floor(mapped);
        const hi = Math.min(srcLen - 1, lo + 1);
        const frac = mapped - lo;
        const v0 = clamp01(Number(payload.bands[lo]) || 0);
        const v1 = clamp01(Number(payload.bands[hi]) || 0);
        bands[i] = v0 + (v1 - v0) * frac;
      }
    }

    const waveform = new Float32Array(WAVE_COUNT);
    if (Array.isArray(payload.waveform) && payload.waveform.length > 0) {
      const srcLen = payload.waveform.length;
      for (let i = 0; i < WAVE_COUNT; i += 1) {
        const idx = Math.min(
          srcLen - 1,
          Math.floor((i / WAVE_COUNT) * srcLen),
        );
        waveform[i] = clampNeg1Pos1(Number(payload.waveform[idx]) || 0);
      }
    }

    this.remoteTarget = {
      bass: clamp01(Number(payload.bass) || 0),
      lowMid: clamp01(Number(payload.lowMid) || 0),
      highMid: clamp01(Number(payload.highMid) || 0),
      treble: clamp01(Number(payload.treble) || 0),
      energy: clamp01(Number(payload.energy) || 0),
      bands,
      waveform,
      receivedAt: performance.now(),
    };
  }

  public sampleFrame(opts: {
    audioEl: HTMLAudioElement | null;
    isMusicPlaying: boolean;
    isMuted: boolean;
    sensitivity: number;
    dtMs: number;
  }): AudioBandFrame {
    const dtSec = Math.max(0.004, Math.min(0.08, (opts.dtMs || 16.6) / 1000));
    const sens = Math.max(0.4, Math.min(2.0, opts.sensitivity || 1.0));
    const attackAlpha = 1 - Math.exp(-dtSec * 28);
    const decayAlpha = 1 - Math.exp(-dtSec * 8.5);
    const bandAttack = 1 - Math.exp(-dtSec * 32);
    const bandDecay = 1 - Math.exp(-dtSec * 10);

    let targetBass = 0;
    let targetLowMid = 0;
    let targetHighMid = 0;
    let targetTreble = 0;
    let targetEnergy = 0;
    let source: AudioAnalyzerSource = 'idle';

    const audioReady =
      opts.isMusicPlaying &&
      !opts.isMuted &&
      Boolean(opts.audioEl) &&
      Boolean(opts.audioEl && !opts.audioEl.paused && opts.audioEl.readyState >= 2);

    if (audioReady && opts.audioEl) {
      if (this.attachElement(opts.audioEl) && this.bundle && this.freqBins && this.timeBins && this.logBinMap) {
        const { analyser } = this.bundle;
        analyser.getByteFrequencyData(this.freqBins);
        analyser.getByteTimeDomainData(this.timeBins);

        const nyquist = (this.bundle.ctx.sampleRate || 48000) / 2;
        const binCount = this.freqBins.length;

        const bandAverage = (lowHz: number, highHz: number, gain: number): number => {
          const start = Math.max(1, Math.floor((lowHz / nyquist) * binCount));
          const end = Math.min(binCount - 1, Math.max(start, Math.ceil((highHz / nyquist) * binCount)));
          let sum = 0;
          let peak = 0;
          let count = 0;
          for (let i = start; i <= end; i += 1) {
            const v = this.freqBins![i] / 255;
            sum += v;
            if (v > peak) peak = v;
            count += 1;
          }
          if (count === 0) return 0;
          const avg = sum / count;
          return clamp01((avg * 0.65 + peak * 0.35) * gain * sens);
        };

        targetBass = bandAverage(24, 140, 1.08);
        targetLowMid = bandAverage(140, 500, 1.12);
        targetHighMid = bandAverage(500, 2500, 1.18);
        targetTreble = bandAverage(2500, 14000, 1.32);

        let sqSum = 0;
        const timeLen = this.timeBins.length;
        for (let i = 0; i < timeLen; i += 1) {
          const norm = (this.timeBins[i] - 128) / 128;
          sqSum += norm * norm;
        }
        const rms = Math.sqrt(sqSum / Math.max(1, timeLen));
        const weightedBands =
          targetBass * 0.34 +
          targetLowMid * 0.28 +
          targetHighMid * 0.22 +
          targetTreble * 0.16;
        targetEnergy = clamp01(Math.max(weightedBands, rms * 2.4 * sens));

        for (let b = 0; b < BAND_COUNT; b += 1) {
          const { start, end } = this.logBinMap[b];
          let sum = 0;
          let peak = 0;
          let count = 0;
          for (let idx = start; idx <= end; idx += 1) {
            const val = this.freqBins[idx] / 255;
            sum += val;
            if (val > peak) peak = val;
            count += 1;
          }
          const raw = count > 0 ? (sum / count) * 0.55 + peak * 0.45 : 0;
          const tilt = 0.92 + (b / (BAND_COUNT - 1)) * 0.35;
          const targetBar = clamp01(raw * tilt * sens);
          const alpha = targetBar > this.smoothBands[b] ? bandAttack : bandDecay;
          this.smoothBands[b] += (targetBar - this.smoothBands[b]) * alpha;
        }

        const stride = Math.max(1, Math.floor(timeLen / WAVE_COUNT));
        for (let w = 0; w < WAVE_COUNT; w += 1) {
          const rawWave = (this.timeBins[(w * stride) % timeLen] - 128) / 128;
          const scaledWave = clampNeg1Pos1(rawWave * (1.1 + (sens - 1) * 0.5));
          this.smoothWaveform[w] += (scaledWave - this.smoothWaveform[w]) * 0.65;
        }

        if (targetEnergy > 0.002 || targetBass > 0.002) {
          source = 'analyser';
        }
      }
    }

    if (
      source === 'idle' &&
      opts.isMusicPlaying &&
      !opts.isMuted &&
      this.remoteTarget &&
      performance.now() - this.remoteTarget.receivedAt < 600
    ) {
      source = 'remote_tap';
      targetBass = clamp01(this.remoteTarget.bass * sens);
      targetLowMid = clamp01(this.remoteTarget.lowMid * sens);
      targetHighMid = clamp01(this.remoteTarget.highMid * sens);
      targetTreble = clamp01(this.remoteTarget.treble * sens);
      targetEnergy = clamp01(this.remoteTarget.energy * sens);

      for (let b = 0; b < BAND_COUNT; b += 1) {
        const targetBar = clamp01(this.remoteTarget.bands[b] * sens);
        const alpha = targetBar > this.smoothBands[b] ? bandAttack : bandDecay;
        this.smoothBands[b] += (targetBar - this.smoothBands[b]) * alpha;
      }
      for (let w = 0; w < WAVE_COUNT; w += 1) {
        const targetW = clampNeg1Pos1(this.remoteTarget.waveform[w] * sens);
        this.smoothWaveform[w] += (targetW - this.smoothWaveform[w]) * 0.5;
      }
    } else if (source === 'idle') {
      for (let b = 0; b < BAND_COUNT; b += 1) {
        this.smoothBands[b] += (0 - this.smoothBands[b]) * bandDecay;
        if (this.smoothBands[b] < 0.002) this.smoothBands[b] = 0;
      }
      for (let w = 0; w < WAVE_COUNT; w += 1) {
        this.smoothWaveform[w] += (0 - this.smoothWaveform[w]) * bandDecay;
        if (Math.abs(this.smoothWaveform[w]) < 0.002) this.smoothWaveform[w] = 0;
      }
    }

    const stepBand = (cur: number, target: number): number => {
      const alpha = target > cur ? attackAlpha : decayAlpha;
      const next = cur + (target - cur) * alpha;
      return next < 0.002 && target === 0 ? 0 : next;
    };

    this.smoothBass = stepBand(this.smoothBass, targetBass);
    this.smoothLowMid = stepBand(this.smoothLowMid, targetLowMid);
    this.smoothHighMid = stepBand(this.smoothHighMid, targetHighMid);
    this.smoothTreble = stepBand(this.smoothTreble, targetTreble);
    this.smoothEnergy = stepBand(this.smoothEnergy, targetEnergy);

    return {
      bass: this.smoothBass,
      lowMid: this.smoothLowMid,
      highMid: this.smoothHighMid,
      treble: this.smoothTreble,
      energy: this.smoothEnergy,
      bands: this.smoothBands,
      waveform: this.smoothWaveform,
      isActive: source !== 'idle' || this.smoothEnergy > 0.015,
      source,
    };
  }
}

/**
 * Engine 2: AiSpeechAudioEngine
 * Independent AudioContext + syllable/viseme monitor connected strictly to Aria's voice / TTS output.
 * Never reads music playback streams and snaps cleanly to rest when Aria stops speaking.
 */
export class AiSpeechAudioEngine {
  private ttsAudioEl: HTMLAudioElement | null = null;
  private ttsBundle: MediaNodeBundle | null = null;
  private ttsFreqBins: Uint8Array<ArrayBuffer> | null = null;

  private smoothLevel = 0;
  private smoothMouthOpen = 0;
  private smoothMouthWidth = 0.58;
  private smoothJawDrop = 0;
  private smoothLipCurve = 0.16;
  private smoothEmphasis = 0;
  private smoothVocalBands = new Float32Array(VOCAL_BAND_COUNT);

  public attachTtsElement(audioEl: HTMLAudioElement | null): boolean {
    if (!audioEl || typeof window === 'undefined') return false;
    if (this.ttsAudioEl === audioEl && this.ttsBundle) {
      if (this.ttsBundle.ctx.state === 'suspended') {
        void this.ttsBundle.ctx.resume().catch(() => {});
      }
      return true;
    }

    const existing = mediaElementRegistry.get(audioEl);
    if (existing) {
      this.ttsAudioEl = audioEl;
      this.ttsBundle = existing;
      const binCount = existing.analyser.frequencyBinCount;
      this.ttsFreqBins = new Uint8Array(new ArrayBuffer(binCount));
      return true;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(audioEl);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.4;
      source.connect(analyser);
      analyser.connect(ctx.destination);

      const bundle: MediaNodeBundle = { ctx, source, analyser };
      mediaElementRegistry.set(audioEl, bundle);
      this.ttsAudioEl = audioEl;
      this.ttsBundle = bundle;
      this.ttsFreqBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      return true;
    } catch {
      return false;
    }
  }

  public sampleFrame(opts: {
    speech: SpeechTelemetry | null;
    ttsAudioEl?: HTMLAudioElement | null;
    isAiMuted: boolean;
    voiceSensitivity: number;
    phase: number;
    dtMs: number;
  }): AiSpeechFrame {
    const dtSec = Math.max(0.004, Math.min(0.08, (opts.dtMs || 16.6) / 1000));
    const sens = Math.max(0.4, Math.min(2.0, opts.voiceSensitivity || 1.0));
    const speech = opts.speech;

    // Optional live HTMLAudioElement TTS AnalyserNode stream
    let analyserLevel = 0;
    let source: AiSpeechFrame['source'] = 'idle';
    const ttsReady =
      !opts.isAiMuted &&
      Boolean(opts.ttsAudioEl) &&
      Boolean(opts.ttsAudioEl && !opts.ttsAudioEl.paused && opts.ttsAudioEl.readyState >= 2);

    if (ttsReady && opts.ttsAudioEl && this.attachTtsElement(opts.ttsAudioEl) && this.ttsBundle && this.ttsFreqBins) {
      this.ttsBundle.analyser.getByteFrequencyData(this.ttsFreqBins);
      let sum = 0;
      const len = this.ttsFreqBins.length;
      const hiBin = Math.min(len - 1, Math.floor(len * 0.55));
      for (let i = 2; i <= hiBin; i += 1) {
        sum += this.ttsFreqBins[i] / 255;
      }
      analyserLevel = clamp01((sum / Math.max(1, hiBin - 1)) * 2.1 * sens);
      if (analyserLevel > 0.015) {
        source = 'tts_analyser';
      }
    }

    const speechActive =
      !opts.isAiMuted &&
      (source === 'tts_analyser' || Boolean(speech?.isSpeaking && (speech.level > 0.01 || speech.mouthOpen > 0.01)));

    if (!speechActive) {
      // Strictly snap mouth & jaw cleanly back to calm closed rest immediately on speech end (zero lingering motion)
      const bandDecay = 1 - Math.exp(-dtSec * 18);
      this.smoothLevel = 0;
      this.smoothMouthOpen = 0;
      this.smoothMouthWidth = 0.58;
      this.smoothJawDrop = 0;
      this.smoothLipCurve = 0.16;
      this.smoothEmphasis = 0;
      for (let i = 0; i < VOCAL_BAND_COUNT; i += 1) {
        this.smoothVocalBands[i] += (0 - this.smoothVocalBands[i]) * bandDecay;
        if (this.smoothVocalBands[i] < 0.002) this.smoothVocalBands[i] = 0;
      }
      return {
        isSpeaking: false,
        level: 0,
        viseme: 'rest',
        mouthOpen: 0,
        mouthWidth: 0.58,
        jawDrop: 0,
        lipCurve: 0.16,
        emphasis: 0,
        vocalBands: this.smoothVocalBands,
        source: 'idle',
      };
    }

    if (source === 'idle') {
      source = 'speech_synthesis';
    }

    const targetLevel = clamp01(Math.max(analyserLevel, (speech?.level || 0) * sens));
    const targetOpen = clamp01((speech?.mouthOpen || analyserLevel * 0.85) * (0.85 + (sens - 1) * 0.45));
    const targetWidth = Math.max(0.24, Math.min(1, speech?.mouthWidth ?? 0.58));
    const targetJaw = clamp01((speech?.jawDrop ?? targetOpen * 0.82) * (0.85 + (sens - 1) * 0.4));
    const targetCurve = Math.max(-0.6, Math.min(0.8, speech?.lipCurve ?? 0.15));
    const targetEmphasis = clamp01((speech?.emphasis || 0) * sens);

    const fastAlpha = 1 - Math.exp(-dtSec * 28);
    this.smoothLevel += (targetLevel - this.smoothLevel) * fastAlpha;
    this.smoothMouthOpen += (targetOpen - this.smoothMouthOpen) * fastAlpha;
    this.smoothMouthWidth += (targetWidth - this.smoothMouthWidth) * fastAlpha;
    this.smoothJawDrop += (targetJaw - this.smoothJawDrop) * fastAlpha;
    this.smoothLipCurve += (targetCurve - this.smoothLipCurve) * fastAlpha;
    this.smoothEmphasis += (targetEmphasis - this.smoothEmphasis) * fastAlpha;

    // Populate dedicated 32-band vocal formant spectrum strictly matching Aria's voice
    for (let i = 0; i < VOCAL_BAND_COUNT; i += 1) {
      let targetVal = 0;
      if (source === 'tts_analyser' && this.ttsFreqBins) {
        const binIdx = Math.min(
          this.ttsFreqBins.length - 1,
          2 + Math.floor((i / VOCAL_BAND_COUNT) * (this.ttsFreqBins.length * 0.5)),
        );
        targetVal = clamp01((this.ttsFreqBins[binIdx] / 255) * 1.35 * sens);
      } else {
        const norm = i / Math.max(1, VOCAL_BAND_COUNT - 1);
        const formant1 = Math.exp(-Math.pow((norm - 0.28) / 0.18, 2));
        const formant2 = Math.exp(-Math.pow((norm - 0.62) / 0.22, 2)) * 0.78;
        const ripple =
          0.55 +
          0.45 *
            Math.abs(
              Math.sin(i * 0.62 + opts.phase * 4.4) *
                Math.cos(i * 0.28 - opts.phase * 2.5),
            );
        targetVal = clamp01(this.smoothLevel * (formant1 + formant2) * ripple);
      }
      this.smoothVocalBands[i] += (targetVal - this.smoothVocalBands[i]) * fastAlpha;
    }

    return {
      isSpeaking: true,
      level: this.smoothLevel,
      viseme: speech?.viseme || 'aa',
      mouthOpen: this.smoothMouthOpen,
      mouthWidth: this.smoothMouthWidth,
      jawDrop: this.smoothJawDrop,
      lipCurve: this.smoothLipCurve,
      emphasis: this.smoothEmphasis,
      vocalBands: this.smoothVocalBands,
      source,
    };
  }
}

export { MusicAudioEngine as RealAudioSpectrumEngine };
