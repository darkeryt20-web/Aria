import type { AiSpeechFrame, AudioBandFrame } from './audioAnalyzer';
import type { AudioEngineMode } from '../types/chat';
import cyberGirlPortraitUrl from '../assets/images/cyber_girl_ringless_1798451600149.jpg';

export interface RenderPalette {
  primaryRgb: string;
  secondaryRgb: string;
  accentHex: string;
  secondaryHex: string;
  isError: boolean;
  isOffline: boolean;
}

export interface SphereParticle {
  theta: number;
  phi: number;
  size: number;
  layer: number;
  speedOffset: number;
}

export function createSphereParticles(count = 220): SphereParticle[] {
  const list: SphereParticle[] = [];
  for (let i = 0; i < count; i += 1) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    list.push({
      theta,
      phi,
      size: i % 5 === 0 ? 1.9 : i % 2 === 0 ? 1.3 : 0.9,
      layer: i % 3,
      speedOffset: ((i * 37) % 100) / 100,
    });
  }
  return list;
}

export const SPHERE_PARTICLES = createSphereParticles(220);

export class PeakHoldTracker {
  private peaks: Float32Array;

  constructor(count = 48) {
    this.peaks = new Float32Array(count);
  }

  public update(values: Float32Array, dtSec: number): Float32Array {
    if (this.peaks.length !== values.length) {
      this.peaks = new Float32Array(values.length);
    }
    const drop = Math.max(0.002, dtSec * 0.58);
    for (let i = 0; i < values.length; i += 1) {
      const v = values[i];
      if (v >= this.peaks[i]) {
        this.peaks[i] = v;
      } else {
        this.peaks[i] = Math.max(0, this.peaks[i] - drop);
      }
    }
    return this.peaks;
  }

  public reset(): void {
    this.peaks.fill(0);
  }
}

export function buildDisplaySpectrum(
  musicFrame: AudioBandFrame,
  mode: AudioEngineMode,
  aiSpeech: AiSpeechFrame,
  separateAudioReactivity: boolean,
  out: Float32Array,
): Float32Array {
  const len = out.length;
  const hasMusicSignal =
    (mode === 'music_playing' || mode === 'ai_and_music') &&
    musicFrame.energy > 0.008;
  const allowVoiceInSpectrum =
    !separateAudioReactivity && aiSpeech.isSpeaking && aiSpeech.level > 0.015;

  for (let i = 0; i < len; i += 1) {
    let val = 0;
    if (hasMusicSignal) {
      const srcIdx = Math.min(
        musicFrame.bands.length - 1,
        Math.floor((i / len) * musicFrame.bands.length),
      );
      val = musicFrame.bands[srcIdx];
    }
    if (allowVoiceInSpectrum) {
      const vIdx = Math.min(
        aiSpeech.vocalBands.length - 1,
        Math.floor((i / len) * aiSpeech.vocalBands.length),
      );
      val = Math.min(1, Math.max(val, aiSpeech.vocalBands[vIdx] * 0.9));
    }
    out[i] = val;
  }
  return out;
}

/**
 * 1. Spectrum EQ Bars with falling Peak Caps
 */
export function drawBarsVisualizer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  values: Float32Array,
  peaks: Float32Array,
  palette: RenderPalette,
  isIdle: boolean,
): void {
  const count = Math.min(values.length, 44);
  const gap = 3;
  const barW = Math.max(2, (width - (count - 1) * gap) / count);
  const baseline = y + height - 6;
  const maxBarH = Math.max(16, height - 12);

  ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.fillRect(x, baseline + 2, width, 1);

  for (let i = 0; i < count; i += 1) {
    const srcIdx = Math.floor((i / count) * values.length);
    const v = Math.max(0, Math.min(1, values[srcIdx] || 0));
    const peak = Math.max(0, Math.min(1, peaks[srcIdx] || 0));

    const barH = isIdle || v < 0.015 ? 3 : Math.max(4, v * maxBarH);
    const bx = x + i * (barW + gap);
    const by = baseline - barH;

    const grad = ctx.createLinearGradient(bx, baseline - maxBarH, bx, baseline);
    if (isIdle || v < 0.015) {
      grad.addColorStop(0, 'rgba(148, 163, 184, 0.25)');
      grad.addColorStop(1, 'rgba(100, 116, 139, 0.18)');
    } else if (palette.isOffline) {
      grad.addColorStop(0, '#FBBF24');
      grad.addColorStop(1, '#D97706');
    } else if (palette.isError) {
      grad.addColorStop(0, '#FCA5A5');
      grad.addColorStop(1, '#EF4444');
    } else {
      grad.addColorStop(0, '#38BDF8');
      grad.addColorStop(0.55, '#818CF8');
      grad.addColorStop(1, '#6366F1');
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(bx, by, barW, barH, Math.min(2.5, barW / 2));
    ctx.fill();

    if (peak > 0.03) {
      const capY = baseline - Math.max(4, peak * maxBarH) - 3;
      ctx.fillStyle = `rgba(${palette.primaryRgb}, ${Math.min(0.95, 0.45 + peak * 0.5)})`;
      ctx.fillRect(bx, capY, barW, 2);
    }
  }
}

/**
 * 2. Circle / Radial Ring Visualizer
 */
export function drawCircleVisualizer(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  values: Float32Array,
  frame: AudioBandFrame,
  speechLevel: number,
  phase: number,
  palette: RenderPalette,
): void {
  const pulse = frame.bass * 12 + speechLevel * 8;
  const ringR = radius + pulse * 0.55;

  const halo = ctx.createRadialGradient(cx, cy, ringR * 0.35, cx, cy, ringR * 1.65);
  halo.addColorStop(
    0,
    `rgba(${palette.primaryRgb}, ${0.14 + frame.energy * 0.22 + speechLevel * 0.16})`,
  );
  halo.addColorStop(0.65, `rgba(${palette.secondaryRgb}, 0.07)`);
  halo.addColorStop(1, 'rgba(7, 10, 23, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, ringR * 1.65, 0, Math.PI * 2);
  ctx.fill();

  const spikeCount = 64;
  ctx.lineCap = 'round';
  for (let i = 0; i < spikeCount; i += 1) {
    const angle = (i / spikeCount) * Math.PI * 2 - Math.PI / 2 + phase * 0.14;
    const halfIdx = i < spikeCount / 2 ? i : spikeCount - 1 - i;
    const bandIdx = Math.min(
      values.length - 1,
      Math.floor((halfIdx / (spikeCount / 2)) * values.length),
    );
    const amp = values[bandIdx] || 0;
    const spikeLen = 3 + amp * (radius * 0.52);

    const x0 = cx + Math.cos(angle) * (ringR + 3);
    const y0 = cy + Math.sin(angle) * (ringR + 3);
    const x1 = cx + Math.cos(angle) * (ringR + 3 + spikeLen);
    const y1 = cy + Math.sin(angle) * (ringR + 3 + spikeLen);

    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.strokeStyle =
      i % 2 === 0
        ? `rgba(${palette.primaryRgb}, ${0.32 + amp * 0.65})`
        : `rgba(${palette.secondaryRgb}, ${0.28 + amp * 0.6})`;
    ctx.lineWidth = Math.max(1.5, radius * 0.028);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(${palette.primaryRgb}, ${0.42 + frame.bass * 0.5 + speechLevel * 0.35})`;
  ctx.lineWidth = 2.2 + frame.bass * 1.6;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(
    cx,
    cy,
    Math.max(8, ringR * 0.72 - frame.highMid * 4),
    0,
    Math.PI * 2,
  );
  ctx.strokeStyle = `rgba(${palette.secondaryRgb}, ${0.25 + frame.treble * 0.55})`;
  ctx.lineWidth = 1.25;
  ctx.stroke();
}

/**
 * 3. Ball / 3D-Shaded Morphing Orb
 */
export function drawBallVisualizer(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  baseRadius: number,
  frame: AudioBandFrame,
  speechLevel: number,
  isThinking: boolean,
  phase: number,
  palette: RenderPalette,
  reducedMotion: boolean,
): void {
  const activeEnergy = Math.max(frame.energy, speechLevel);
  const subBassBreath = reducedMotion
    ? frame.bass * 6
    : frame.bass * 12 +
      speechLevel * 8 +
      Math.sin(phase * 1.6) * (1.4 + activeEnergy * 3.2);

  const haloAlpha = 0.14 + frame.bass * 0.22 + speechLevel * 0.18;
  const haloGrad = ctx.createRadialGradient(
    cx,
    cy,
    baseRadius * 0.25,
    cx,
    cy,
    baseRadius * 1.72,
  );
  haloGrad.addColorStop(0, `rgba(${palette.primaryRgb}, ${Math.min(0.6, haloAlpha)})`);
  haloGrad.addColorStop(0.55, `rgba(${palette.secondaryRgb}, ${0.08 + frame.highMid * 0.14})`);
  haloGrad.addColorStop(1, 'rgba(7, 10, 23, 0)');
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, baseRadius * 1.72, 0, Math.PI * 2);
  ctx.fill();

  const steps = 64;
  ctx.beginPath();
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    const harmonic =
      Math.sin(a * 3 + phase * 2.4) * (frame.lowMid * 5.5 + speechLevel * 3.5) +
      Math.cos(a * 5 - phase * 3.8) * (frame.treble * 4.5);
    const r = baseRadius + subBassBreath * 0.55 + (reducedMotion ? 0 : harmonic);
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  const sphereGrad = ctx.createRadialGradient(
    cx - baseRadius * 0.3,
    cy - baseRadius * 0.32,
    baseRadius * 0.12,
    cx,
    cy,
    baseRadius * 1.2,
  );
  sphereGrad.addColorStop(0, `rgba(224, 242, 254, ${0.32 + frame.treble * 0.35 + speechLevel * 0.2})`);
  sphereGrad.addColorStop(0.35, `rgba(${palette.primaryRgb}, ${0.26 + frame.lowMid * 0.25})`);
  sphereGrad.addColorStop(0.75, 'rgba(13, 20, 44, 0.72)');
  sphereGrad.addColorStop(1, `rgba(${palette.secondaryRgb}, ${0.25 + frame.bass * 0.3})`);
  ctx.fillStyle = sphereGrad;
  ctx.fill();
  ctx.strokeStyle = `rgba(${palette.primaryRgb}, ${0.3 + activeEnergy * 0.45})`;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  for (let w = 0; w < 4; w += 1) {
    ctx.beginPath();
    const waveOffset = (w - 1.5) * 0.44;
    for (let step = 0; step <= 48; step += 1) {
      const t = (step / 48) * Math.PI * 2;
      const harmonicAmp =
        0.05 + frame.highMid * 0.18 + speechLevel * 0.16 + (isThinking ? 0.08 : 0);
      const lat = waveOffset + Math.sin(t * 2 + phase * 1.9 + w) * harmonicAmp;
      const lon = t + phase * 0.75;
      const r3d = baseRadius - 3 + subBassBreath * 0.4;
      const x3d = r3d * Math.cos(lat) * Math.sin(lon);
      const y3d = r3d * Math.sin(lat);
      const z3d = r3d * Math.cos(lat) * Math.cos(lon);
      const alpha = z3d > 0 ? 0.22 + activeEnergy * 0.35 : 0.06;
      if (step === 0) ctx.moveTo(cx + x3d, cy + y3d);
      else ctx.lineTo(cx + x3d, cy + y3d);
      ctx.strokeStyle =
        w % 2 === 0
          ? `rgba(${palette.primaryRgb}, ${alpha})`
          : `rgba(${palette.secondaryRgb}, ${alpha})`;
    }
    ctx.lineWidth = 0.95;
    ctx.stroke();
  }

  const rotY = phase * 0.78;
  const rotX = Math.sin(phase * 0.4) * 0.2;
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);
  const cosX = Math.cos(rotX);
  const sinX = Math.sin(rotX);

  for (const p of SPHERE_PARTICLES) {
    const trebleRipple = reducedMotion
      ? 0
      : Math.sin(p.phi * 6 + phase * 5.2 + p.speedOffset * 5) *
        (1.0 + frame.treble * 8.5 + speechLevel * 6.5);
    const radius = baseRadius + subBassBreath * 0.35 + trebleRipple;

    const px = radius * Math.sin(p.phi) * Math.cos(p.theta);
    const py = radius * Math.cos(p.phi);
    const pz = radius * Math.sin(p.phi) * Math.sin(p.theta);

    const x1 = px * cosY - pz * sinY;
    const z1 = px * sinY + pz * cosY;
    const y2 = py * cosX - z1 * sinX;
    const z2 = py * sinX + z1 * cosX;

    const depth = (z2 + baseRadius * 1.4) / (baseRadius * 2.8);
    const clampedDepth = Math.max(0.15, Math.min(1, depth));
    const projScale = 280 / (280 - z2 * 0.45);
    const sx = cx + x1 * projScale;
    const sy = cy + y2 * projScale;

    const opacityBoost = 0.16 + activeEnergy * 0.42;
    ctx.beginPath();
    ctx.arc(
      sx,
      sy,
      ((p.size * baseRadius) / 92) * (0.72 + clampedDepth * 0.52),
      0,
      Math.PI * 2,
    );
    ctx.fillStyle =
      p.layer === 0
        ? `rgba(${palette.primaryRgb}, ${Math.min(0.95, opacityBoost + clampedDepth * 0.55)})`
        : p.layer === 1
          ? `rgba(${palette.secondaryRgb}, ${Math.min(0.9, opacityBoost * 0.85 + clampedDepth * 0.5)})`
          : `rgba(226, 232, 240, ${0.15 + clampedDepth * (0.3 + activeEnergy * 0.35)})`;
    ctx.fill();
  }
}

/**
 * 4. Waveform / Oscilloscope Ribbon
 */
export function drawWaveformVisualizer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  frame: AudioBandFrame,
  speechLevel: number,
  phase: number,
  palette: RenderPalette,
): void {
  const midY = y + height / 2;
  const ampScale = height * 0.42;
  const wave = frame.waveform;
  const len = wave.length;
  const hasAudioWave = frame.energy > 0.008;
  const hasSpeech = speechLevel > 0.02;

  ctx.beginPath();
  ctx.moveTo(x, midY);
  ctx.lineTo(x + width, midY);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const drawRibbon = (offsetMul: number, lineWidth: number, alpha: number) => {
    ctx.beginPath();
    for (let i = 0; i < len; i += 1) {
      const normX = i / (len - 1);
      const env = Math.sin(normX * Math.PI);
      let sample = hasAudioWave ? wave[i] : 0;
      if (hasSpeech) {
        const speechSig =
          Math.sin(normX * 16 + phase * 5.2) *
          Math.cos(normX * 7 - phase * 2.9) *
          speechLevel *
          0.65;
        sample = Math.max(-1, Math.min(1, sample + speechSig));
      }
      const px = x + normX * width;
      const py = midY + sample * env * ampScale * offsetMul;
      if (i === 0) {
        ctx.moveTo(px, py);
      } else {
        const prevNormX = (i - 1) / (len - 1);
        const prevEnv = Math.sin(prevNormX * Math.PI);
        let prevSample = hasAudioWave ? wave[i - 1] : 0;
        if (hasSpeech) {
          prevSample = Math.max(
            -1,
            Math.min(
              1,
              prevSample +
                Math.sin(prevNormX * 16 + phase * 5.2) *
                  Math.cos(prevNormX * 7 - phase * 2.9) *
                  speechLevel *
                  0.65,
            ),
          );
        }
        const prevX = x + prevNormX * width;
        const prevY = midY + prevSample * prevEnv * ampScale * offsetMul;
        const mx = (prevX + px) / 2;
        const my = (prevY + py) / 2;
        ctx.quadraticCurveTo(prevX, prevY, mx, my);
      }
    }
    const grad = ctx.createLinearGradient(x, y, x + width, y);
    grad.addColorStop(0, `rgba(${palette.secondaryRgb}, ${alpha * 0.7})`);
    grad.addColorStop(0.5, `rgba(${palette.primaryRgb}, ${alpha})`);
    grad.addColorStop(1, `rgba(${palette.secondaryRgb}, ${alpha * 0.7})`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.stroke();
  };

  if (!hasAudioWave && !hasSpeech) {
    ctx.beginPath();
    ctx.moveTo(x + 8, midY);
    ctx.lineTo(x + width - 8, midY);
    ctx.strokeStyle = `rgba(${palette.primaryRgb}, 0.28)`;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    return;
  }

  drawRibbon(-0.52, 1.3, 0.3);
  drawRibbon(1.0, 2.3, 0.94);
}

/**
 * 5. Minimal / Off Subtle Glow Fallback
 */
export function drawMinimalVisualizer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  energy: number,
  palette: RenderPalette,
): void {
  const cy = y + height / 2;
  const cx = x + width / 2;
  const alpha = 0.14 + Math.min(0.45, energy * 0.55);
  const grad = ctx.createLinearGradient(x + 16, cy, x + width - 16, cy);
  grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
  grad.addColorStop(0.5, `rgba(${palette.primaryRgb}, ${alpha})`);
  grad.addColorStop(1, 'rgba(99, 102, 241, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(cx - width * 0.42, cy - 1.5, width * 0.84, 3, 2);
  ctx.fill();
}

/**
 * Voice-Only Background Halo Ring & Radial Voice Spectrum
 * Pulses strictly in harmony with Aria's voice when she speaks; calm faint idle ring when silent.
 */
export function drawVoiceSpectrumRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  ringR: number,
  aiSpeech: AiSpeechFrame,
  phase: number,
  palette: RenderPalette,
  reducedMotion: boolean,
): void {
  const speaking = aiSpeech.isSpeaking && aiSpeech.level > 0.015;
  const level = speaking ? aiSpeech.level : 0;

  // Ambient holographic voice aura
  const auraR = ringR * (1.42 + level * 0.24);
  const aura = ctx.createRadialGradient(cx, cy, ringR * 0.2, cx, cy, auraR);
  aura.addColorStop(0, `rgba(34, 211, 238, ${speaking ? 0.24 + level * 0.2 : 0.09})`);
  aura.addColorStop(0.55, `rgba(${palette.secondaryRgb}, ${speaking ? 0.12 + level * 0.1 : 0.04})`);
  aura.addColorStop(1, 'rgba(7, 10, 23, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
  ctx.fill();

  // Outer radial voice spectrum bars (strictly vocalBands, zero music leakage)
  const bands = aiSpeech.vocalBands;
  const spikeCount = 56;
  ctx.lineCap = 'round';
  for (let i = 0; i < spikeCount; i += 1) {
    const angle = (i / spikeCount) * Math.PI * 2 - Math.PI / 2 + (reducedMotion ? 0 : phase * 0.08);
    const halfIdx = i < spikeCount / 2 ? i : spikeCount - 1 - i;
    const bIdx = Math.min(bands.length - 1, Math.floor((halfIdx / (spikeCount / 2)) * bands.length));
    const amp = speaking ? bands[bIdx] || 0 : 0;
    const spikeLen = speaking ? 3 + amp * (ringR * 0.19) : 2.2;

    const r0 = ringR + 4 + level * 4;
    const x0 = cx + Math.cos(angle) * r0;
    const y0 = cy + Math.sin(angle) * r0;
    const x1 = cx + Math.cos(angle) * (r0 + spikeLen);
    const y1 = cy + Math.sin(angle) * (r0 + spikeLen);

    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = speaking
      ? i % 2 === 0
        ? `rgba(56, 189, 248, ${0.28 + amp * 0.65})`
        : `rgba(167, 139, 250, ${0.24 + amp * 0.58})`
      : 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = speaking ? 1.8 : 1.1;
    ctx.stroke();
  }

  // Segmented holographic telemetry arc frames
  const pulseR = ringR + level * 5;
  ctx.beginPath();
  ctx.arc(cx, cy, pulseR, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(56, 189, 248, ${speaking ? 0.45 + level * 0.4 : 0.18})`;
  ctx.lineWidth = speaking ? 1.8 : 1.1;
  ctx.stroke();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(reducedMotion ? 0 : phase * 0.15);
  ctx.strokeStyle = `rgba(34, 211, 238, ${speaking ? 0.5 + level * 0.35 : 0.18})`;
  ctx.lineWidth = 1.25;
  for (let seg = 0; seg < 4; seg += 1) {
    const startA = seg * (Math.PI / 2) + 0.18;
    ctx.beginPath();
    ctx.arc(0, 0, pulseR - 7, startA, startA + 0.72);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Helper: Sculpted Multi-Layer Lip-Sync Mouth (Shared by Cyber Girl & Vector Face)
 */
function drawSculptedLipSyncMouth(
  ctx: CanvasRenderingContext2D,
  mx: number,
  my: number,
  scale: number,
  aiSpeech: AiSpeechFrame,
  isSpeaking: boolean,
  isCyberStyle: boolean,
): void {
  const mouthOpen = isSpeaking ? Math.max(0.02, Math.min(1, aiSpeech.mouthOpen)) : 0;
  const mouthWidth = isSpeaking ? Math.max(0.24, Math.min(1, aiSpeech.mouthWidth)) : 0.58;
  const jawDrop = isSpeaking ? Math.max(0, Math.min(1, aiSpeech.jawDrop)) : 0;
  const lipCurve = isSpeaking ? aiSpeech.lipCurve : 0.16;

  if (!isSpeaking || mouthOpen < 0.025) {
    // Calm, poised, completely still closed resting lips
    const restW = scale * (isCyberStyle ? 0.135 : 0.16);
    const smileDrop = scale * (isCyberStyle ? 0.022 : 0.036);

    // Subtle upper lip cupid's bow silhouette
    if (isCyberStyle) {
      ctx.beginPath();
      ctx.moveTo(mx - restW, my);
      ctx.quadraticCurveTo(mx - restW * 0.42, my - scale * 0.022, mx, my - scale * 0.012);
      ctx.quadraticCurveTo(mx + restW * 0.42, my - scale * 0.022, mx + restW, my);
      ctx.quadraticCurveTo(mx, my + smileDrop * 0.85, mx - restW, my);
      ctx.closePath();
      ctx.fillStyle = 'rgba(125, 211, 252, 0.22)';
      ctx.fill();

      // Subtle lower lip pillow highlight
      ctx.beginPath();
      ctx.moveTo(mx - restW * 0.82, my + scale * 0.008);
      ctx.quadraticCurveTo(mx, my + smileDrop * 1.45, mx + restW * 0.82, my + scale * 0.008);
      ctx.quadraticCurveTo(mx, my + smileDrop * 0.72, mx - restW * 0.82, my + scale * 0.008);
      ctx.closePath();
      ctx.fillStyle = 'rgba(186, 230, 253, 0.24)';
      ctx.fill();
    }

    // Crisp mouth parting line
    ctx.beginPath();
    ctx.moveTo(mx - restW, my);
    ctx.quadraticCurveTo(mx, my + smileDrop, mx + restW, my);
    ctx.strokeStyle = isCyberStyle ? 'rgba(224, 242, 254, 0.88)' : 'rgba(226, 232, 240, 0.86)';
    ctx.lineWidth = isCyberStyle ? 1.7 : 2.1;
    ctx.lineCap = 'round';
    ctx.stroke();
    return;
  }

  // Dynamic Viseme Mouth Aperture + Multi-Layer Lip Contours
  const wHalf = scale * (isCyberStyle ? 0.072 + mouthWidth * 0.105 : 0.09 + mouthWidth * 0.13);
  const hUpper = scale * (0.016 + mouthOpen * 0.048);
  const hLower = scale * (0.024 + mouthOpen * 0.092 + jawDrop * 0.032);
  const cornerY = my - lipCurve * scale * 0.018;

  ctx.beginPath();
  // Upper inner lip line (cupid's bow)
  ctx.moveTo(mx - wHalf, cornerY);
  ctx.quadraticCurveTo(mx - wHalf * 0.45, my - hUpper * 1.05, mx, my - hUpper * 0.65);
  ctx.quadraticCurveTo(mx + wHalf * 0.45, my - hUpper * 1.05, mx + wHalf, cornerY);
  // Lower inner lip line
  ctx.quadraticCurveTo(mx, my + hLower, mx - wHalf, cornerY);
  ctx.closePath();

  const cavityGrad = ctx.createLinearGradient(0, my - hUpper, 0, my + hLower);
  cavityGrad.addColorStop(0, '#040712');
  cavityGrad.addColorStop(1, '#1A1744');
  ctx.fillStyle = cavityGrad;
  ctx.fill();

  // Interior teeth edge + cyan vocal tongue resonance when open
  ctx.save();
  ctx.clip();
  if (hUpper + hLower > scale * 0.052) {
    // Upper teeth hint
    ctx.beginPath();
    ctx.roundRect(mx - wHalf * 0.62, my - hUpper * 0.92, wHalf * 1.24, hUpper * 0.68, 2);
    ctx.fillStyle = 'rgba(226, 240, 255, 0.72)';
    ctx.fill();
  }
  if (hLower > scale * 0.042) {
    // Glowing holographic tongue / vocal core
    ctx.beginPath();
    ctx.ellipse(mx, my + hLower * 0.68, wHalf * 0.66, hLower * 0.48, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(56, 189, 248, ${0.32 + aiSpeech.level * 0.25})`;
    ctx.fill();
  }
  ctx.restore();

  // Upper & lower outer cyber lip sheen
  if (isCyberStyle) {
    ctx.beginPath();
    ctx.moveTo(mx - wHalf * 1.05, cornerY);
    ctx.quadraticCurveTo(mx - wHalf * 0.46, my - hUpper * 1.48, mx, my - hUpper * 1.02);
    ctx.quadraticCurveTo(mx + wHalf * 0.46, my - hUpper * 1.48, mx + wHalf * 1.05, cornerY);
    ctx.strokeStyle = `rgba(186, 230, 253, ${0.55 + aiSpeech.level * 0.25})`;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(mx - wHalf * 0.85, cornerY + scale * 0.012);
    ctx.quadraticCurveTo(mx, my + hLower * 1.24, mx + wHalf * 0.85, cornerY + scale * 0.012);
    ctx.strokeStyle = `rgba(125, 211, 252, ${0.42 + aiSpeech.level * 0.28})`;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  // Luminous crisp lip aperture stroke
  ctx.beginPath();
  ctx.moveTo(mx - wHalf, cornerY);
  ctx.quadraticCurveTo(mx - wHalf * 0.45, my - hUpper * 1.05, mx, my - hUpper * 0.65);
  ctx.quadraticCurveTo(mx + wHalf * 0.45, my - hUpper * 1.05, mx + wHalf, cornerY);
  ctx.quadraticCurveTo(mx, my + hLower, mx - wHalf, cornerY);
  ctx.closePath();
  ctx.strokeStyle = `rgba(224, 242, 254, ${0.78 + aiSpeech.level * 0.2})`;
  ctx.lineWidth = isCyberStyle ? 1.5 : 1.9;
  ctx.stroke();
}

// Crop square tightly around clean ringless Cyber Girl bust inside 1024x1024 source
const PORTRAIT_CROP_X = 96;
const PORTRAIT_CROP_Y = 20;
const PORTRAIT_CROP_SIZE = 832;
// Sub-pixel landmarks measured directly from cyber_girl_ringless_1798451600149.jpg
const PORTRAIT_LEFT_EYE = {
  u: (399 - PORTRAIT_CROP_X) / PORTRAIT_CROP_SIZE,
  v: (464 - PORTRAIT_CROP_Y) / PORTRAIT_CROP_SIZE,
};
const PORTRAIT_RIGHT_EYE = {
  u: (623 - PORTRAIT_CROP_X) / PORTRAIT_CROP_SIZE,
  v: (464 - PORTRAIT_CROP_Y) / PORTRAIT_CROP_SIZE,
};
const PORTRAIT_EYE_HALF_W = 64 / PORTRAIT_CROP_SIZE;
const PORTRAIT_EYE_HALF_H = 30 / PORTRAIT_CROP_SIZE;
const PORTRAIT_MOUTH = {
  u: (512 - PORTRAIT_CROP_X) / PORTRAIT_CROP_SIZE,
  v: (695 - PORTRAIT_CROP_Y) / PORTRAIT_CROP_SIZE,
  halfW: 85.5 / PORTRAIT_CROP_SIZE,
};

let cyberPortraitImg: HTMLImageElement | null = null;
let cyberPortraitReady = false;
let cyberPortraitFailed = false;

function getCyberGirlPortrait(): HTMLImageElement | null {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  if (cyberPortraitFailed) return null;
  if (!cyberPortraitImg) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      cyberPortraitReady = img.naturalWidth > 0;
    };
    img.onerror = () => {
      cyberPortraitFailed = true;
      cyberPortraitReady = false;
    };
    img.src = cyberGirlPortraitUrl;
    cyberPortraitImg = img;
  }
  return cyberPortraitReady && cyberPortraitImg.complete && cyberPortraitImg.naturalWidth > 0
    ? cyberPortraitImg
    : null;
}

/**
 * Derive distinct mouth geometry across 4 natural speech viseme classes:
 * closed ('rest' | 'mbp'), wide ('aa' | 'ee'), round ('oh' | 'uw'), narrow ('narrow' / high sibilant).
 */
function resolveVisemeGeometry(
  aiSpeech: AiSpeechFrame,
  baseHalfW: number,
  drawSize: number,
): { wHalf: number; hUpper: number; hLower: number; cornerLift: number; jawShift: number; teethAlpha: number; roundness: number } {
  const open = Math.max(0, Math.min(1, aiSpeech.mouthOpen));
  const widthBias = Math.max(0.24, Math.min(1, aiSpeech.mouthWidth));
  const jaw = Math.max(0, Math.min(1, aiSpeech.jawDrop));
  const vis = String(aiSpeech.viseme || 'aa').toLowerCase();

  if (vis === 'oh' || vis === 'uw') {
    // Round / O-U: tighter horizontal pucker, deeper oval opening
    const narrow = vis === 'uw' ? 0.44 : 0.56;
    return {
      wHalf: baseHalfW * (narrow + widthBias * 0.14),
      hUpper: drawSize * (0.009 + open * 0.015),
      hLower: drawSize * (0.014 + open * 0.028 + jaw * 0.012),
      cornerLift: -drawSize * 0.002,
      jawShift: drawSize * (0.008 + jaw * 0.02),
      teethAlpha: vis === 'oh' ? 0.25 : 0.0,
      roundness: 1.0,
    };
  }
  if (vis === 'ee') {
    // Wide / A-E or narrow I-S smile spread depending on openness
    const isNarrow = open < 0.36;
    return {
      wHalf: baseHalfW * (isNarrow ? 0.94 : 0.88 + widthBias * 0.14),
      hUpper: drawSize * (isNarrow ? 0.004 : 0.006 + open * 0.01),
      hLower: drawSize * (isNarrow ? 0.008 + open * 0.011 : 0.011 + open * 0.02 + jaw * 0.007),
      cornerLift: drawSize * (0.003 + aiSpeech.lipCurve * 0.003),
      jawShift: drawSize * (0.004 + jaw * 0.012),
      teethAlpha: 0.72,
      roundness: 0.25,
    };
  }
  if (vis === 'mbp') {
    // Brief bilabial closure during speaking cadence
    return {
      wHalf: baseHalfW * 0.92,
      hUpper: drawSize * 0.002,
      hLower: drawSize * 0.003,
      cornerLift: 0,
      jawShift: 0,
      teethAlpha: 0,
      roundness: 0.1,
    };
  }
  // Wide / A-E ('aa' default)
  return {
    wHalf: baseHalfW * (0.72 + widthBias * 0.3),
    hUpper: drawSize * (0.006 + open * 0.013),
    hLower: drawSize * (0.012 + open * 0.029 + jaw * 0.013),
    cornerLift: aiSpeech.lipCurve * drawSize * 0.004,
    jawShift: drawSize * (0.007 + jaw * 0.022),
    teethAlpha: open > 0.24 ? 0.65 : 0.22,
    roundness: 0.52,
  };
}

/**
 * Draw clean ringless Cyber Girl portrait with layered real-time rigging:
 * priority-locked full eye blinking (zero glow bleed), subtle iris reticles,
 * neural circuit pulses, and 4-class viseme-blended lip-sync.
 */
function drawHolographicPortraitCyberGirl(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  scale: number,
  aiSpeech: AiSpeechFrame,
  musicFrame: AudioBandFrame,
  separateAudioReactivity: boolean,
  isThinking: boolean,
  blinkAmount: number,
  phase: number,
  idlePhase: number,
  palette: RenderPalette,
  reducedMotion: boolean,
): void {
  const isSpeaking = aiSpeech.isSpeaking && aiSpeech.level > 0.015;
  const mouthOpen = isSpeaking ? Math.max(0.02, Math.min(1, aiSpeech.mouthOpen)) : 0;
  const emphasis = isSpeaking ? aiSpeech.emphasis : 0;

  const allowMusicMotion = !separateAudioReactivity;
  const musicBassMove = allowMusicMotion ? musicFrame.bass : 0;

  // 1. Voice-only outer radial spectrum ring (remains serene/faint when music plays and AI is silent)
  drawVoiceSpectrumRing(
    ctx,
    cx,
    cy,
    scale * 1.12,
    aiSpeech,
    phase,
    palette,
    reducedMotion,
  );

  // Calm breathing posture & subtle expressive head tilt when speaking
  const headTilt = reducedMotion
    ? 0
    : isSpeaking
      ? Math.sin(phase * 1.35) * 0.016 + emphasis * 0.014
      : Math.sin(idlePhase * 0.5) * 0.005 + musicBassMove * 0.014 * Math.sin(phase * 2.0);
  const bobY = reducedMotion
    ? 0
    : isSpeaking
      ? Math.sin(phase * 1.1) * 1.3 - aiSpeech.level * 1.5
      : Math.sin(idlePhase * 0.7) * 1.25 - musicBassMove * 1.8;
  const breathScale = reducedMotion
    ? 1
    : 1 + (isSpeaking ? aiSpeech.level * 0.015 : Math.sin(idlePhase * 0.7) * 0.006);

  ctx.save();
  ctx.translate(cx, cy + bobY);
  ctx.rotate(headTilt);
  ctx.scale(breathScale, breathScale);

  const drawSize = scale * 2.1;
  const half = drawSize / 2;
  const maskR = scale * 1.03;

  // Circular soft viewport clip (portrait itself has zero baked-in rings)
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, maskR, 0, Math.PI * 2);
  ctx.clip();

  ctx.drawImage(
    img,
    PORTRAIT_CROP_X,
    PORTRAIT_CROP_Y,
    PORTRAIT_CROP_SIZE,
    PORTRAIT_CROP_SIZE,
    -half,
    -half,
    drawSize,
    drawSize,
  );

  const px = (u: number) => -half + u * drawSize;
  const py = (v: number) => -half + v * drawSize;

  // 2. Reactive forehead/cheek/neck neural circuit pulse nodes (strictly voice-boosted)
  const tracePulse = isSpeaking
    ? 0.48 + aiSpeech.level * 0.52
    : 0.08 + 0.06 * Math.sin(idlePhase * 1.3);
  const neuralNodes: Array<[number, number, number]> = [
    [0.42, 0.345, 0.0],
    [0.58, 0.345, 0.55],
    [0.37, 0.39, 1.1],
    [0.63, 0.39, 1.65],
    [0.31, 0.59, 2.2],
    [0.69, 0.59, 2.75],
    [0.355, 0.675, 3.3],
    [0.645, 0.675, 3.85],
    [0.435, 0.96, 4.4],
    [0.565, 0.96, 4.95],
  ];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [nu, nv, offset] of neuralNodes) {
    const wave = 0.55 + 0.45 * Math.sin(idlePhase * 2.1 + phase * 1.5 + offset);
    const alpha = Math.min(0.92, tracePulse * wave * (isSpeaking ? 0.92 : 0.4));
    const nx = px(nu);
    const ny = py(nv);
    const nr = scale * (isSpeaking ? 0.03 + aiSpeech.level * 0.02 : 0.02);
    const ng = ctx.createRadialGradient(nx, ny, 0.5, nx, ny, nr);
    ng.addColorStop(0, `rgba(186, 230, 253, ${alpha})`);
    ng.addColorStop(0.5, `rgba(56, 189, 248, ${alpha * 0.42})`);
    ng.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.arc(nx, ny, nr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Subtle eyebrow lift illumination on speech emphasis / thinking
  if (emphasis > 0.06 || isThinking) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const browAlpha = Math.min(0.4, emphasis * 0.32 + (isThinking ? 0.14 : 0));
    for (const eye of [PORTRAIT_LEFT_EYE, PORTRAIT_RIGHT_EYE]) {
      const bx = px(eye.u);
      const by = py(eye.v - 0.068);
      const bg = ctx.createRadialGradient(bx, by, 1, bx, by, scale * 0.13);
      bg.addColorStop(0, `rgba(125, 211, 252, ${browAlpha})`);
      bg.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, scale * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. Priority-Locked Full Eye Blinking (zero glow bleed through closed eyelids)
  const blink = Math.max(0, Math.min(1, blinkAmount));
  const eyeHalfW = PORTRAIT_EYE_HALF_W * drawSize;
  const eyeHalfH = PORTRAIT_EYE_HALF_H * drawSize;
  const irisR = drawSize * 0.024;

  for (const [idx, eye] of [PORTRAIT_LEFT_EYE, PORTRAIT_RIGHT_EYE].entries()) {
    const ex = px(eye.u);
    const ey = py(eye.v);
    const side = idx === 0 ? -1 : 1;

    // Only draw iris reticle glow when eye is clearly open (strictly zero glow bleed during close/hold!)
    if (blink < 0.25) {
      const vis = 1 - blink / 0.25;
      const microX = reducedMotion
        ? 0
        : isThinking
          ? Math.sin(phase * 1.4) * scale * 0.008
          : Math.sin(idlePhase * 0.45) * scale * 0.003;
      const ix = ex + microX;
      const iy = ey;
      const eyeGlowAlpha =
        vis * (isSpeaking ? 0.46 + aiSpeech.level * 0.36 : isThinking ? 0.42 : 0.2);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const irisGlow = ctx.createRadialGradient(ix, iy, irisR * 0.1, ix, iy, irisR * 1.25);
      irisGlow.addColorStop(0, `rgba(224, 242, 254, ${eyeGlowAlpha * 0.48})`);
      irisGlow.addColorStop(0.55, `rgba(56, 189, 248, ${eyeGlowAlpha * 0.36})`);
      irisGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = irisGlow;
      ctx.beginPath();
      ctx.arc(ix, iy, irisR * 1.25, 0, Math.PI * 2);
      ctx.fill();

      const tickRot = reducedMotion
        ? 0
        : idlePhase * (side * 0.38) + (isSpeaking ? phase * 0.6 * side : 0);
      ctx.strokeStyle = `rgba(186, 230, 253, ${eyeGlowAlpha * 0.8})`;
      ctx.lineWidth = 0.8;
      for (let t = 0; t < 4; t += 1) {
        const ang = tickRot + (t * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(ix + Math.cos(ang) * irisR * 0.78, iy + Math.sin(ang) * irisR * 0.78);
        ctx.lineTo(ix + Math.cos(ang) * irisR * 1.06, iy + Math.sin(ang) * irisR * 1.06);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Opaque clipped eyelid sweep covering 100% of iris + sclera when closing/held/opening
    if (blink > 0.015) {
      ctx.save();
      // Strict outer almond mask clip so eyelids follow natural eye anatomy cleanly
      ctx.beginPath();
      ctx.moveTo(ex - eyeHalfW * 1.06, ey + eyeHalfH * 0.06);
      ctx.quadraticCurveTo(ex, ey - eyeHalfH * 1.18, ex + eyeHalfW * 1.06, ey + eyeHalfH * 0.04);
      ctx.quadraticCurveTo(ex, ey + eyeHalfH * 1.18, ex - eyeHalfW * 1.06, ey + eyeHalfH * 0.06);
      ctx.closePath();
      ctx.clip();

      const topEdge = ey - eyeHalfH * 1.18;
      const botEdge = ey + eyeHalfH * 1.18;
      // Full opaque sweep closes completely to meet lower lash margin at blink = 1
      const lidBottomY = topEdge + (botEdge - topEdge) * Math.min(1, blink * 1.02);

      const lidGrad = ctx.createLinearGradient(0, topEdge, 0, Math.max(topEdge + 2, lidBottomY));
      lidGrad.addColorStop(0, '#6B7EA4');
      lidGrad.addColorStop(0.5, '#7F96BC');
      lidGrad.addColorStop(0.88, '#6A83AB');
      lidGrad.addColorStop(1, '#3C5176');
      ctx.fillStyle = lidGrad;
      ctx.fillRect(ex - eyeHalfW * 1.12, topEdge - 2, eyeHalfW * 2.24, lidBottomY - topEdge + 3);

      // Dark contoured lash line sweeping downward with lid edge
      ctx.beginPath();
      ctx.moveTo(ex - eyeHalfW * 1.05, ey + eyeHalfH * 0.04);
      ctx.quadraticCurveTo(
        ex,
        lidBottomY + eyeHalfH * (blink > 0.9 ? 0.08 : 0.14),
        ex + eyeHalfW * 1.05,
        ey + eyeHalfH * 0.02,
      );
      ctx.strokeStyle = '#142038';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Subtle soft lavender-cyan eyelid sheen when fully closed
      if (blink >= 0.85) {
        ctx.beginPath();
        ctx.moveTo(ex - eyeHalfW * 0.65, lidBottomY - eyeHalfH * 0.25);
        ctx.quadraticCurveTo(ex, lidBottomY - eyeHalfH * 0.42, ex + eyeHalfW * 0.65, lidBottomY - eyeHalfH * 0.25);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 4. Multi-Band Viseme-Blended Lip-Sync Mouth (closed, wide/A-E, round/O-U, narrow/I-S)
  // Leaves portrait's sculpted resting lips 100% untouched whenever silent or at closed rest!
  if (isSpeaking && mouthOpen > 0.022) {
    const mx = px(PORTRAIT_MOUTH.u);
    const my = py(PORTRAIT_MOUTH.v);
    const baseHalfW = PORTRAIT_MOUTH.halfW * drawSize;
    const vg = resolveVisemeGeometry(aiSpeech, baseHalfW, drawSize);

    // Shift the painted lower lip + upper chin strip downward proportionally to jaw drop
    if (vg.jawShift > 0.5) {
      ctx.save();
      const stripSrcW = PORTRAIT_MOUTH.halfW * 2.35 * PORTRAIT_CROP_SIZE;
      const stripSrcH = 54;
      const stripSrcX = 512 - stripSrcW / 2;
      const stripSrcY = 695;
      const stripDestW = (stripSrcW / PORTRAIT_CROP_SIZE) * drawSize;
      const stripDestH = (stripSrcH / PORTRAIT_CROP_SIZE) * drawSize;

      ctx.beginPath();
      ctx.ellipse(
        mx,
        my + vg.jawShift + stripDestH * 0.44,
        stripDestW * 0.45,
        stripDestH * 0.54,
        0,
        0,
        Math.PI * 2,
      );
      ctx.clip();
      ctx.drawImage(
        img,
        stripSrcX,
        stripSrcY,
        stripSrcW,
        stripSrcH,
        mx - stripDestW / 2,
        my + vg.jawShift * 0.9,
        stripDestW,
        stripDestH,
      );
      ctx.restore();
    }

    // Sculpted oral aperture matching exact viseme shape
    ctx.save();
    ctx.beginPath();
    if (vg.roundness > 0.85) {
      // Smooth rounded O/U contour
      ctx.ellipse(
        mx,
        my + (vg.hLower - vg.hUpper) * 0.45,
        vg.wHalf,
        (vg.hUpper + vg.hLower) * 0.54,
        0,
        0,
        Math.PI * 2,
      );
    } else {
      ctx.moveTo(mx - vg.wHalf, my - vg.cornerLift);
      ctx.quadraticCurveTo(mx - vg.wHalf * 0.45, my - vg.hUpper * 1.12, mx, my - vg.hUpper * 0.72);
      ctx.quadraticCurveTo(mx + vg.wHalf * 0.45, my - vg.hUpper * 1.12, mx + vg.wHalf, my - vg.cornerLift);
      ctx.quadraticCurveTo(mx, my + vg.hLower, mx - vg.wHalf, my - vg.cornerLift);
    }
    ctx.closePath();

    const cavGrad = ctx.createLinearGradient(0, my - vg.hUpper, 0, my + vg.hLower);
    cavGrad.addColorStop(0, 'rgba(6, 10, 26, 0.98)');
    cavGrad.addColorStop(0.58, 'rgba(20, 24, 58, 0.96)');
    cavGrad.addColorStop(1, 'rgba(34, 28, 72, 0.95)');
    ctx.fillStyle = cavGrad;
    ctx.fill();

    ctx.clip();
    if (vg.teethAlpha > 0.05 && vg.hUpper + vg.hLower > drawSize * 0.012) {
      ctx.beginPath();
      ctx.roundRect(mx - vg.wHalf * 0.58, my - vg.hUpper * 0.92, vg.wHalf * 1.16, vg.hUpper * 0.76, 2);
      ctx.fillStyle = `rgba(220, 236, 255, ${vg.teethAlpha})`;
      ctx.fill();
    }
    if (vg.hLower > drawSize * 0.013) {
      ctx.beginPath();
      ctx.ellipse(mx, my + vg.hLower * 0.72, vg.wHalf * 0.62, vg.hLower * 0.46, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(96, 180, 255, ${0.26 + aiSpeech.level * 0.28})`;
      ctx.fill();
    }
    ctx.restore();

    // Subtle lavender-cyan lip edge sheen
    ctx.beginPath();
    if (vg.roundness > 0.85) {
      ctx.ellipse(
        mx,
        my + (vg.hLower - vg.hUpper) * 0.45,
        vg.wHalf,
        (vg.hUpper + vg.hLower) * 0.54,
        0,
        0,
        Math.PI * 2,
      );
    } else {
      ctx.moveTo(mx - vg.wHalf, my - vg.cornerLift);
      ctx.quadraticCurveTo(mx - vg.wHalf * 0.45, my - vg.hUpper * 1.12, mx, my - vg.hUpper * 0.72);
      ctx.quadraticCurveTo(mx + vg.wHalf * 0.45, my - vg.hUpper * 1.12, mx + vg.wHalf, my - vg.cornerLift);
      ctx.quadraticCurveTo(mx, my + vg.hLower, mx - vg.wHalf, my - vg.cornerLift);
    }
    ctx.closePath();
    ctx.strokeStyle = `rgba(182, 200, 248, ${0.44 + aiSpeech.level * 0.24})`;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Lower lip specular gloss
    ctx.beginPath();
    ctx.moveTo(mx - vg.wHalf * 0.46, my + vg.hLower + drawSize * 0.005);
    ctx.quadraticCurveTo(mx, my + vg.hLower + drawSize * 0.01, mx + vg.wHalf * 0.46, my + vg.hLower + drawSize * 0.005);
    ctx.strokeStyle = `rgba(216, 230, 255, ${0.3 + aiSpeech.level * 0.22})`;
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Seamless dark vignette dissolving portrait perimeter into #060914 stage
  const edgeMask = ctx.createRadialGradient(0, 0, maskR * 0.68, 0, 0, maskR);
  edgeMask.addColorStop(0, 'rgba(6, 9, 20, 0)');
  edgeMask.addColorStop(0.78, 'rgba(6, 9, 20, 0.22)');
  edgeMask.addColorStop(0.93, 'rgba(6, 9, 20, 0.74)');
  edgeMask.addColorStop(1, 'rgba(6, 9, 20, 1)');
  ctx.fillStyle = edgeMask;
  ctx.fillRect(-half, -half, drawSize, drawSize);

  ctx.restore();
  ctx.restore();
}

/**
 * 6A. High-Tech Artificial Cybernetic Girl Avatar (Hologram)
 * Uses the detailed holographic portrait (/assets/aistudio/image_867ea07b.png) with live facial rigging;
 * falls back seamlessly to the layered procedural hologram while loading.
 */
export function drawCyberGirlAvatar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  aiSpeech: AiSpeechFrame,
  musicFrame: AudioBandFrame,
  separateAudioReactivity: boolean,
  isThinking: boolean,
  blinkAmount: number,
  phase: number,
  idlePhase: number,
  palette: RenderPalette,
  reducedMotion: boolean,
): void {
  const portrait = getCyberGirlPortrait();
  if (portrait) {
    drawHolographicPortraitCyberGirl(
      ctx,
      portrait,
      cx,
      cy,
      scale,
      aiSpeech,
      musicFrame,
      separateAudioReactivity,
      isThinking,
      blinkAmount,
      phase,
      idlePhase,
      palette,
      reducedMotion,
    );
    return;
  }

  // Instant procedural hologram fallback while portrait image decodes
  const isSpeaking = aiSpeech.isSpeaking && aiSpeech.level > 0.015;
  const emphasis = isSpeaking ? aiSpeech.emphasis : 0;
  const jawDrop = isSpeaking ? aiSpeech.jawDrop : 0;

  // Strict audio reactivity isolation:
  // When separateAudioReactivity is ON, face uses ONLY voice (aiSpeech) + gentle calm idle breathing!
  const allowMusicMotion = !separateAudioReactivity;
  const musicBassMove = allowMusicMotion ? musicFrame.bass : 0;
  const musicEnergyMove = allowMusicMotion ? musicFrame.energy : 0;

  // 1. Background Audio Ring / Voice Spectrum (strictly voice-driven)
  drawVoiceSpectrumRing(
    ctx,
    cx,
    cy - scale * 0.04,
    scale * 1.08,
    aiSpeech,
    phase,
    palette,
    reducedMotion,
  );

  // Subtle head posture (calm slow breathing when idle; expressive tilt when speaking)
  const headTilt = reducedMotion
    ? 0
    : isSpeaking
      ? Math.sin(phase * 1.35) * 0.022 + emphasis * 0.024
      : Math.sin(idlePhase * 0.55) * 0.008 + musicBassMove * 0.018 * Math.sin(phase * 2.0);
  const bobY = reducedMotion
    ? 0
    : isSpeaking
      ? Math.sin(phase * 1.1) * 1.6 - aiSpeech.level * 1.8
      : Math.sin(idlePhase * 0.72) * 1.5 - musicBassMove * 2.2;

  ctx.save();
  ctx.translate(cx, cy + bobY);
  ctx.rotate(headTilt);

  const hairFloat = reducedMotion ? 0 : Math.sin(idlePhase * 0.85) * scale * 0.016;
  const traceGlow = isSpeaking
    ? 0.42 + aiSpeech.level * 0.5
    : 0.16 + musicEnergyMove * 0.15;

  // 2. Back Holographic Hair Silhouette & Flowing Neon-Blue Filaments
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, -scale * 0.88);
  ctx.bezierCurveTo(scale * 0.78, -scale * 0.86, scale * 0.96, -scale * 0.2, scale * 0.88 + hairFloat, scale * 0.58);
  ctx.bezierCurveTo(scale * 0.82, scale * 0.92, scale * 0.58, scale * 1.05, scale * 0.46, scale * 1.08);
  ctx.lineTo(-scale * 0.46, scale * 1.08);
  ctx.bezierCurveTo(-scale * 0.58, scale * 1.05, -scale * 0.82, scale * 0.92, -scale * 0.88 - hairFloat, scale * 0.58);
  ctx.bezierCurveTo(-scale * 0.96, -scale * 0.2, -scale * 0.78, -scale * 0.86, 0, -scale * 0.88);
  ctx.closePath();

  const backHairGrad = ctx.createLinearGradient(0, -scale * 0.9, 0, scale * 1.08);
  backHairGrad.addColorStop(0, 'rgba(14, 34, 72, 0.92)');
  backHairGrad.addColorStop(0.55, 'rgba(9, 20, 48, 0.88)');
  backHairGrad.addColorStop(1, 'rgba(6, 12, 30, 0)');
  ctx.fillStyle = backHairGrad;
  ctx.fill();

  // Flowing holographic hair filament ribbons around outer silhouette
  for (const side of [-1, 1]) {
    for (let strand = 0; strand < 3; strand += 1) {
      const offset = strand * 0.085;
      const sway = hairFloat * (0.7 + strand * 0.4) * side;
      ctx.beginPath();
      ctx.moveTo(side * scale * (0.28 + offset), -scale * (0.78 - strand * 0.04));
      ctx.bezierCurveTo(
        side * scale * (0.86 + offset * 0.6),
        -scale * 0.48,
        side * scale * (0.94 + offset * 0.4) + sway,
        scale * 0.16,
        side * scale * (0.76 - offset * 0.8) + sway * 1.2,
        scale * (0.92 - strand * 0.08),
      );
      ctx.strokeStyle =
        strand === 0
          ? `rgba(56, 189, 248, ${isSpeaking ? 0.55 + aiSpeech.level * 0.3 : 0.28})`
          : strand === 1
            ? `rgba(34, 211, 238, ${isSpeaking ? 0.42 + aiSpeech.level * 0.25 : 0.19})`
            : `rgba(129, 140, 248, ${isSpeaking ? 0.36 : 0.15})`;
      ctx.lineWidth = strand === 0 ? 1.8 : 1.15;
      ctx.stroke();
    }
  }
  ctx.restore();

  // 3. Holographic Cybernetic Neck & Collar Chassis (anchored silhouette)
  ctx.save();
  const neckTop = scale * 0.55;
  const collarY = scale * 1.06;
  ctx.beginPath();
  ctx.moveTo(-scale * 0.21, neckTop);
  ctx.quadraticCurveTo(-scale * 0.22, scale * 0.78, -scale * 0.52, collarY);
  ctx.lineTo(scale * 0.52, collarY);
  ctx.quadraticCurveTo(scale * 0.22, scale * 0.78, scale * 0.21, neckTop);
  ctx.closePath();

  const neckGrad = ctx.createLinearGradient(0, neckTop, 0, collarY);
  neckGrad.addColorStop(0, '#0E1938');
  neckGrad.addColorStop(0.55, '#13264F');
  neckGrad.addColorStop(1, 'rgba(10, 18, 40, 0)');
  ctx.fillStyle = neckGrad;
  ctx.fill();

  // Cybernetic neck circuit spine & collarbone glow lines
  ctx.strokeStyle = `rgba(56, 189, 248, ${traceGlow * 0.85})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, scale * 0.66);
  ctx.lineTo(0, scale * 0.96);
  ctx.stroke();

  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * scale * 0.08, scale * 0.84);
    ctx.quadraticCurveTo(side * scale * 0.24, scale * 0.88, side * scale * 0.44, scale * 0.98);
    ctx.strokeStyle = `rgba(34, 211, 238, ${traceGlow * 0.75})`;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
  ctx.restore();

  // 4. Sculpted Feminine Jawline & Cybernetic Head Contour (with subtle jawDrop!)
  const chinY = scale * 0.67 + jawDrop * scale * 0.075;
  const headTop = -scale * 0.72;
  const cheekW = scale * 0.56;
  const jawW = scale * 0.44;

  ctx.beginPath();
  ctx.moveTo(0, headTop);
  ctx.bezierCurveTo(scale * 0.52, headTop, scale * 0.6, -scale * 0.28, cheekW, scale * 0.06);
  ctx.bezierCurveTo(scale * 0.53, scale * 0.34, jawW * 0.68, chinY - scale * 0.08, 0, chinY);
  ctx.bezierCurveTo(-jawW * 0.68, chinY - scale * 0.08, -scale * 0.53, scale * 0.34, -cheekW, scale * 0.06);
  ctx.bezierCurveTo(-scale * 0.6, -scale * 0.28, -scale * 0.52, headTop, 0, headTop);
  ctx.closePath();

  const skinGrad = ctx.createRadialGradient(
    -scale * 0.1,
    -scale * 0.24,
    scale * 0.08,
    0,
    scale * 0.04,
    scale * 0.82,
  );
  skinGrad.addColorStop(0, '#273D6E');
  skinGrad.addColorStop(0.45, '#192952');
  skinGrad.addColorStop(0.82, '#101B3B');
  skinGrad.addColorStop(1, '#091128');
  ctx.fillStyle = skinGrad;
  ctx.fill();

  // Luminous holographic face outline
  ctx.strokeStyle = `rgba(56, 189, 248, ${isSpeaking ? 0.68 + aiSpeech.level * 0.24 : 0.38})`;
  ctx.lineWidth = 1.65;
  ctx.stroke();

  // Clip interior facial traces & shading cleanly inside face contour
  ctx.save();
  ctx.clip();

  // Subtle under-chin & cheekbone holographic shading
  for (const side of [-1, 1]) {
    const cheekLight = ctx.createRadialGradient(
      side * scale * 0.3,
      scale * 0.15,
      1,
      side * scale * 0.3,
      scale * 0.15,
      scale * 0.22,
    );
    const cheekBoost = isSpeaking ? 0.12 + aiSpeech.level * 0.16 : 0.06;
    cheekLight.addColorStop(0, `rgba(56, 189, 248, ${cheekBoost})`);
    cheekLight.addColorStop(0.55, `rgba(167, 139, 250, ${cheekBoost * 0.45})`);
    cheekLight.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = cheekLight;
    ctx.beginPath();
    ctx.arc(side * scale * 0.3, scale * 0.15, scale * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cybernetic facial panel traces & neural nodes (cheeks + temples)
  ctx.strokeStyle = `rgba(34, 211, 238, ${traceGlow * 0.65})`;
  ctx.lineWidth = 0.95;
  for (const side of [-1, 1]) {
    // Cheekbone cyber seam
    ctx.beginPath();
    ctx.moveTo(side * scale * 0.49, scale * 0.04);
    ctx.lineTo(side * scale * 0.36, scale * 0.17);
    ctx.lineTo(side * scale * 0.27, scale * 0.17);
    ctx.stroke();

    // Jaw panel trace
    ctx.beginPath();
    ctx.moveTo(side * scale * 0.42, scale * 0.32);
    ctx.lineTo(side * scale * 0.28, scale * 0.48);
    ctx.lineTo(side * scale * 0.12, scale * 0.56);
    ctx.stroke();

    // Temple neural constellation
    ctx.beginPath();
    ctx.moveTo(side * scale * 0.44, -scale * 0.36);
    ctx.lineTo(side * scale * 0.35, -scale * 0.27);
    ctx.lineTo(side * scale * 0.35, -scale * 0.18);
    ctx.stroke();

    // Glowing neural nodes
    const nodeAlpha = isSpeaking ? 0.55 + aiSpeech.level * 0.45 : 0.28;
    ctx.fillStyle = `rgba(125, 211, 252, ${nodeAlpha})`;
    for (const [nx, ny] of [
      [side * scale * 0.36, scale * 0.17],
      [side * scale * 0.27, scale * 0.17],
      [side * scale * 0.35, -scale * 0.27],
    ]) {
      ctx.beginPath();
      ctx.arc(nx, ny, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 5. Cybernetic Ear / Temple Visor Fin Nodes (acoustic holographic transceivers)
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * scale * 0.58, -scale * 0.04);
    ctx.beginPath();
    ctx.roundRect(-scale * 0.04, -scale * 0.18, scale * 0.08, scale * 0.36, scale * 0.035);
    ctx.fillStyle = 'rgba(13, 25, 56, 0.92)';
    ctx.fill();
    ctx.strokeStyle = `rgba(56, 189, 248, ${isSpeaking ? 0.8 : 0.42})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Small glowing transceiver light bar inside ear node
    ctx.beginPath();
    ctx.roundRect(
      -scale * 0.012,
      -scale * (0.06 + (isSpeaking ? aiSpeech.level * 0.06 : 0)),
      scale * 0.024,
      scale * (0.12 + (isSpeaking ? aiSpeech.level * 0.12 : 0)),
      2,
    );
    ctx.fillStyle = isSpeaking ? '#38BDF8' : 'rgba(56, 189, 248, 0.45)';
    ctx.fill();
    ctx.restore();
  }

  // 6. Eyebrows (expressive feminine arches; lift softly on speech emphasis)
  const browLift = -(emphasis * scale * 0.045 + (isThinking ? scale * 0.028 : 0));
  ctx.strokeStyle = 'rgba(207, 232, 255, 0.86)';
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const bx = side * scale * 0.23;
    const by = -scale * 0.21 + browLift + (isThinking && side === 1 ? -scale * 0.02 : 0);
    ctx.beginPath();
    ctx.moveTo(bx - side * scale * 0.11, by + scale * 0.024);
    ctx.quadraticCurveTo(bx + side * scale * 0.02, by - scale * 0.034, bx + side * scale * 0.12, by + scale * 0.014);
    ctx.stroke();
  }

  // 7. Expressive Cybernetic Eyes (almond anatomy + glowing HUD iris rings + blink + micro-gaze)
  const eyeOpenScale = Math.max(0.05, 1 - blinkAmount * 0.95);
  const gazeX = reducedMotion
    ? 0
    : isThinking
      ? Math.sin(phase * 1.4) * scale * 0.018
      : isSpeaking
        ? Math.sin(phase * 0.7) * scale * 0.006
        : Math.sin(idlePhase * 0.45) * scale * 0.011;
  const gazeY = isThinking ? -scale * 0.012 : 0;

  for (const side of [-1, 1]) {
    const ex = side * scale * 0.225;
    const ey = -scale * 0.065;
    const rx = scale * 0.105;
    const ry = scale * 0.072 * eyeOpenScale;

    // Subtle upper eyelid crease
    ctx.beginPath();
    ctx.moveTo(ex - side * rx * 0.95, ey - scale * 0.055 * (0.5 + 0.5 * eyeOpenScale));
    ctx.quadraticCurveTo(
      ex,
      ey - scale * 0.095 * (0.4 + 0.6 * eyeOpenScale),
      ex + side * rx * 0.95,
      ey - scale * 0.045,
    );
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.26)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    if (eyeOpenScale <= 0.16) {
      // Sleek curved closed eyelid + luminous cyan lash edge
      ctx.beginPath();
      ctx.moveTo(ex - side * rx * 1.04, ey + scale * 0.005);
      ctx.quadraticCurveTo(ex, ey + scale * 0.036, ex + side * rx * 1.08, ey - scale * 0.005);
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.9)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else {
      // Almond eye path
      const traceAlmondEye = () => {
        ctx.beginPath();
        ctx.moveTo(ex - side * rx, ey + scale * 0.01);
        ctx.quadraticCurveTo(ex, ey - ry * 1.45, ex + side * rx * 1.04, ey - scale * 0.01);
        ctx.quadraticCurveTo(ex, ey + ry * 1.25, ex - side * rx, ey + scale * 0.01);
        ctx.closePath();
      };

      ctx.save();
      traceAlmondEye();
      const scleraGrad = ctx.createRadialGradient(ex, ey, rx * 0.2, ex, ey, rx * 1.15);
      scleraGrad.addColorStop(0, '#DCEBFA');
      scleraGrad.addColorStop(0.72, '#B6CEE8');
      scleraGrad.addColorStop(1, '#7592B8');
      ctx.fillStyle = scleraGrad;
      ctx.fill();
      ctx.clip();

      // Upper lid ambient shadow over sclera
      ctx.fillStyle = 'rgba(9, 16, 38, 0.28)';
      ctx.fillRect(ex - rx * 1.2, ey - ry * 1.5, rx * 2.4, ry * 0.72);

      // Cybernetic Iris
      const irisR = scale * 0.068;
      const ix = ex + gazeX;
      const iy = ey + gazeY;
      const irisGrad = ctx.createRadialGradient(ix, iy, irisR * 0.14, ix, iy, irisR);
      irisGrad.addColorStop(0, '#E0F2FE');
      irisGrad.addColorStop(0.38, palette.accentHex);
      irisGrad.addColorStop(0.76, '#0284C7');
      irisGrad.addColorStop(1, '#0F2557');

      ctx.beginPath();
      ctx.arc(ix, iy, irisR, 0, Math.PI * 2);
      ctx.fillStyle = irisGrad;
      ctx.fill();

      // Glowing cybernetic iris HUD reticle ring
      ctx.beginPath();
      ctx.arc(ix, iy, irisR * 0.72, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(224, 242, 254, ${isSpeaking ? 0.75 : 0.48})`;
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // 6 micro radial ticks inside iris
      for (let t = 0; t < 6; t += 1) {
        const ang = (t / 6) * Math.PI * 2 + (reducedMotion ? 0 : idlePhase * 0.25);
        ctx.beginPath();
        ctx.moveTo(ix + Math.cos(ang) * irisR * 0.56, iy + Math.sin(ang) * irisR * 0.56);
        ctx.lineTo(ix + Math.cos(ang) * irisR * 0.88, iy + Math.sin(ang) * irisR * 0.88);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.lineWidth = 0.75;
        ctx.stroke();
      }

      // Pupil
      ctx.beginPath();
      ctx.arc(ix, iy, scale * 0.026, 0, Math.PI * 2);
      ctx.fillStyle = '#030712';
      ctx.fill();

      // Dual crisp specular catchlights
      ctx.beginPath();
      ctx.arc(ix - scale * 0.022, iy - scale * 0.022, scale * 0.015, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ix + scale * 0.02, iy + scale * 0.018, scale * 0.008, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
      ctx.fill();

      ctx.restore();

      // Sleek tapered upper lash wing + subtle lower rim
      ctx.beginPath();
      ctx.moveTo(ex - side * rx * 1.02, ey + scale * 0.01);
      ctx.quadraticCurveTo(ex, ey - ry * 1.48, ex + side * rx * 1.12, ey - scale * 0.025);
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 2.15;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(ex - side * rx * 0.8, ey + scale * 0.018);
      ctx.quadraticCurveTo(ex, ey + ry * 1.24, ex + side * rx * 0.88, ey + scale * 0.004);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 1.0;
      ctx.stroke();
    }
  }

  // 8. Delicate Nose Bridge & Tip Highlight
  ctx.beginPath();
  ctx.moveTo(-scale * 0.008, -scale * 0.04);
  ctx.quadraticCurveTo(-scale * 0.016, scale * 0.1, 0, scale * 0.15);
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.24)';
  ctx.lineWidth = 1.15;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-scale * 0.032, scale * 0.158);
  ctx.quadraticCurveTo(0, scale * 0.18, scale * 0.032, scale * 0.158);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // 9. Multi-Layer Lip-Synced Mouth
  drawSculptedLipSyncMouth(
    ctx,
    0,
    scale * 0.35 + jawDrop * scale * 0.015,
    scale,
    aiSpeech,
    isSpeaking,
    true,
  );

  // 10. Foreground Side-Swept Holographic Bangs & Glowing Crown Filaments
  ctx.save();
  // Left-to-right swept luminous fringe strand
  ctx.beginPath();
  ctx.moveTo(-scale * 0.46, -scale * 0.36);
  ctx.quadraticCurveTo(-scale * 0.14, -scale * 0.62, scale * 0.22, -scale * 0.56);
  ctx.quadraticCurveTo(scale * 0.46, -scale * 0.5, scale * 0.56, -scale * 0.24);
  ctx.quadraticCurveTo(scale * 0.26, -scale * 0.48, -scale * 0.08, -scale * 0.46);
  ctx.quadraticCurveTo(-scale * 0.34, -scale * 0.44, -scale * 0.46, -scale * 0.36);
  ctx.closePath();
  const bangsGrad = ctx.createLinearGradient(-scale * 0.45, -scale * 0.6, scale * 0.55, -scale * 0.25);
  bangsGrad.addColorStop(0, 'rgba(14, 34, 72, 0.86)');
  bangsGrad.addColorStop(0.55, 'rgba(30, 64, 128, 0.72)');
  bangsGrad.addColorStop(1, 'rgba(56, 189, 248, 0.28)');
  ctx.fillStyle = bangsGrad;
  ctx.fill();

  // Fine cyan optical hair filament highlights across crown & bangs
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.moveTo(-scale * (0.48 - i * 0.05), -scale * (0.28 + i * 0.06));
    ctx.quadraticCurveTo(
      scale * (0.04 + i * 0.03),
      -scale * (0.64 - i * 0.03),
      scale * (0.54 - i * 0.04),
      -scale * (0.22 + i * 0.05),
    );
    ctx.strokeStyle =
      i % 2 === 0
        ? `rgba(56, 189, 248, ${isSpeaking ? 0.68 : 0.38})`
        : `rgba(167, 139, 250, ${isSpeaking ? 0.48 : 0.24})`;
    ctx.lineWidth = i === 0 ? 1.5 : 1.0;
    ctx.stroke();
  }

  // Front framing hair locks draping past temples/cheeks
  for (const side of [-1, 1]) {
    const lockSway = hairFloat * side * 0.8;
    ctx.beginPath();
    ctx.moveTo(side * scale * 0.54, -scale * 0.24);
    ctx.bezierCurveTo(
      side * scale * 0.68,
      scale * 0.08,
      side * scale * 0.65 + lockSway,
      scale * 0.44,
      side * scale * 0.48 + lockSway,
      scale * 0.78,
    );
    ctx.strokeStyle = `rgba(34, 211, 238, ${isSpeaking ? 0.6 : 0.34})`;
    ctx.lineWidth = 2.0;
    ctx.stroke();
  }
  ctx.restore();

  ctx.restore();
}

/**
 * 6B. Simple Vector AI Face Presence (Clean geometric alternative)
 */
export function drawAiFacePresence(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  aiSpeech: AiSpeechFrame,
  musicFrame: AudioBandFrame,
  separateAudioReactivity: boolean,
  isThinking: boolean,
  blinkAmount: number,
  phase: number,
  idlePhase: number,
  palette: RenderPalette,
  reducedMotion: boolean,
): void {
  const isSpeaking = aiSpeech.isSpeaking && aiSpeech.level > 0.015;
  const emphasis = isSpeaking ? aiSpeech.emphasis : 0;
  const allowMusicMotion = !separateAudioReactivity;
  const musicBassMove = allowMusicMotion ? musicFrame.bass : 0;
  const musicEnergyMove = allowMusicMotion ? musicFrame.energy : 0;

  drawVoiceSpectrumRing(
    ctx,
    cx,
    cy,
    scale * 1.04,
    aiSpeech,
    phase,
    palette,
    reducedMotion,
  );

  const headTilt = reducedMotion
    ? 0
    : isSpeaking
      ? Math.sin(phase * 1.45) * 0.022 + emphasis * 0.022
      : Math.sin(idlePhase * 0.55) * 0.01 + musicBassMove * 0.02 * Math.sin(phase * 2.1);

  const bobY = reducedMotion
    ? 0
    : Math.sin(idlePhase * 0.9) * 1.6 - musicBassMove * 2.4;

  ctx.save();
  ctx.translate(cx, cy + bobY);
  ctx.rotate(headTilt);

  const headW = scale * 0.7;
  const headTop = -scale * 0.74;
  const headBot = scale * 0.78 + (isSpeaking ? aiSpeech.jawDrop * scale * 0.05 : 0);

  ctx.beginPath();
  ctx.moveTo(0, headTop);
  ctx.bezierCurveTo(headW * 0.92, headTop, headW, -scale * 0.15, headW * 0.82, scale * 0.28);
  ctx.bezierCurveTo(headW * 0.65, scale * 0.64, headW * 0.28, headBot, 0, headBot);
  ctx.bezierCurveTo(-headW * 0.28, headBot, -headW * 0.65, scale * 0.64, -headW * 0.82, scale * 0.28);
  ctx.bezierCurveTo(-headW, -scale * 0.15, -headW * 0.92, headTop, 0, headTop);
  ctx.closePath();

  const faceGrad = ctx.createRadialGradient(-scale * 0.16, -scale * 0.32, scale * 0.14, 0, 0, scale * 0.92);
  faceGrad.addColorStop(0, '#1D2B4F');
  faceGrad.addColorStop(0.55, '#111A38');
  faceGrad.addColorStop(1, '#090E22');
  ctx.fillStyle = faceGrad;
  ctx.fill();

  ctx.strokeStyle = `rgba(${palette.primaryRgb}, ${isSpeaking ? 0.68 : 0.32 + musicEnergyMove * 0.22})`;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  const browLift = -(emphasis * scale * 0.05 + (isThinking ? scale * 0.032 : 0));
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.8)';
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const bx = side * scale * 0.26;
    const by = -scale * 0.21 + browLift + (isThinking && side === 1 ? -scale * 0.02 : 0);
    ctx.beginPath();
    ctx.moveTo(bx - side * scale * 0.11, by + scale * 0.02);
    ctx.quadraticCurveTo(bx, by - scale * 0.032, bx + side * scale * 0.12, by + scale * 0.01);
    ctx.stroke();
  }

  const eyeOpenScale = Math.max(0.06, 1 - blinkAmount * 0.94);
  const gazeX = reducedMotion
    ? 0
    : isThinking
      ? Math.sin(phase * 1.4) * scale * 0.022
      : Math.sin(idlePhase * 0.5) * scale * 0.011;
  const gazeY = isThinking ? -scale * 0.014 : 0;

  for (const side of [-1, 1]) {
    const ex = side * scale * 0.26;
    const ey = -scale * 0.05;
    const rx = scale * 0.105;
    const ry = scale * 0.105 * eyeOpenScale;

    if (eyeOpenScale <= 0.16) {
      ctx.beginPath();
      ctx.moveTo(ex - rx, ey + 1);
      ctx.quadraticCurveTo(ex, ey + scale * 0.038, ex + rx, ey + 1);
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.86)';
      ctx.lineWidth = 2.1;
      ctx.stroke();
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#060A18';
      ctx.fill();
      ctx.clip();

      const irisR = scale * 0.078;
      const irisGrad = ctx.createRadialGradient(ex + gazeX, ey + gazeY, irisR * 0.15, ex + gazeX, ey + gazeY, irisR);
      irisGrad.addColorStop(0, '#E0F2FE');
      irisGrad.addColorStop(0.45, palette.accentHex);
      irisGrad.addColorStop(1, palette.secondaryHex);

      ctx.beginPath();
      ctx.arc(ex + gazeX, ey + gazeY, irisR, 0, Math.PI * 2);
      ctx.fillStyle = irisGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(ex + gazeX, ey + gazeY, scale * 0.032, 0, Math.PI * 2);
      ctx.fillStyle = '#030712';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(ex + gazeX - scale * 0.025, ey + gazeY - scale * 0.026, scale * 0.017, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.ellipse(ex, ey, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.88)';
      ctx.lineWidth = 1.9;
      ctx.stroke();
    }
  }

  ctx.beginPath();
  ctx.moveTo(0, -scale * 0.01);
  ctx.quadraticCurveTo(scale * 0.018, scale * 0.11, -scale * 0.008, scale * 0.15);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  drawSculptedLipSyncMouth(ctx, 0, scale * 0.36, scale, aiSpeech, isSpeaking, false);

  ctx.restore();
}
