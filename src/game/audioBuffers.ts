/**
 * Pure PCM DSP audio buffer synthesis for BLOCKVERSE.
 * Generates click-free, DC-removed, equal-power-looped stereo ambient beds,
 * warm damped stereo hall impulse response, and natural foley SFX buffers.
 * Zero external assets, zero metallic FM ringing, safe for Android WebView.
 */

// Deterministic PRNG so audio sounds cohesive & repeatable across sessions
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One-pole lowpass filter in-place */
function applyLowpass(data: Float32Array, cutoffHz: number, sampleRate: number) {
  const rc = 1 / (2 * Math.PI * Math.max(20, cutoffHz));
  const dt = 1 / sampleRate;
  const alpha = dt / (rc + dt);
  let y = data[0] || 0;
  for (let i = 0; i < data.length; i++) {
    y += alpha * (data[i] - y);
    data[i] = y;
  }
}

/** One-pole highpass DC blocker in-place */
function applyHighpass(data: Float32Array, cutoffHz: number, sampleRate: number) {
  const rc = 1 / (2 * Math.PI * Math.max(10, cutoffHz));
  const dt = 1 / sampleRate;
  const alpha = rc / (rc + dt);
  let prevX = data[0] || 0;
  let prevY = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    const y = alpha * (prevY + x - prevX);
    prevX = x;
    prevY = y;
    data[i] = y;
  }
}

/** Remove residual DC offset and normalize peak safely below 0 dBFS */
export function normalizeClean(data: Float32Array, targetPeak = 0.68): Float32Array {
  let mean = 0;
  for (let i = 0; i < data.length; i++) mean += data[i];
  mean /= Math.max(1, data.length);

  let peak = 0;
  for (let i = 0; i < data.length; i++) {
    const v = data[i] - mean;
    data[i] = v;
    const av = Math.abs(v);
    if (av > peak) peak = av;
  }
  if (peak > 1e-5) {
    const scale = targetPeak / peak;
    for (let i = 0; i < data.length; i++) {
      data[i] *= scale;
    }
  }
  return data;
}

/** Smooth micro fade-in / fade-out on one-shots to eliminate edge clicks */
function applyEdgeFades(data: Float32Array, fadeInSamples: number, fadeOutSamples: number) {
  const fi = Math.min(fadeInSamples, Math.floor(data.length / 4));
  const fo = Math.min(fadeOutSamples, Math.floor(data.length / 4));
  for (let i = 0; i < fi; i++) {
    data[i] *= i / fi;
  }
  for (let i = 0; i < fo; i++) {
    data[data.length - 1 - i] *= i / fo;
  }
}

/** Equal-power circular crossfade so looping beds have zero seam click */
export function makeSeamlessLoop(raw: Float32Array, loopLen: number, xfadeLen: number): Float32Array {
  const out = new Float32Array(loopLen);
  const xf = Math.min(xfadeLen, Math.floor(loopLen / 4), raw.length - loopLen);
  for (let i = 0; i < loopLen; i++) {
    out[i] = raw[i];
  }
  if (xf > 0) {
    for (let i = 0; i < xf; i++) {
      const t = i / xf;
      const gHead = Math.sin(t * Math.PI * 0.5);
      const gTail = Math.cos(t * Math.PI * 0.5);
      out[i] = raw[i] * gHead + raw[loopLen + i] * gTail;
    }
  }
  return out;
}

/** Generate velvet-smooth pink noise (zero DC runaway) */
function generatePinkRaw(len: number, rng: () => number): Float32Array {
  const out = new Float32Array(len);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const w = rng() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return out;
}

/** Generate warm brownian air noise for wind/ocean/thunder */
function generateBrownRaw(len: number, rng: () => number): Float32Array {
  const out = new Float32Array(len);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = rng() * 2 - 1;
    last = (last + 0.028 * w) / 1.028;
    out[i] = last * 3.2;
  }
  return out;
}

export interface StereoPcm {
  left: Float32Array;
  right: Float32Array;
}

function buildStereoLoop(
  sampleRate: number,
  loopSec: number,
  xfadeSec: number,
  seed: number,
  makeChannel: (rawLen: number, rng: () => number, chIdx: number) => Float32Array,
  targetPeak: number
): StereoPcm {
  const loopLen = Math.floor(sampleRate * loopSec);
  const xfLen = Math.floor(sampleRate * xfadeSec);
  const rawLen = loopLen + xfLen;

  const rawL = makeChannel(rawLen, createRng(seed), 0);
  const rawR = makeChannel(rawLen, createRng(seed + 7919), 1);

  const left = normalizeClean(makeSeamlessLoop(rawL, loopLen, xfLen), targetPeak);
  const right = normalizeClean(makeSeamlessLoop(rawR, loopLen, xfLen), targetPeak);
  return { left, right };
}

/** Natural gentle outdoor wind ambience (warm airy gusts, zero hiss) */
export function buildWindLoopPcm(sampleRate: number): StereoPcm {
  return buildStereoLoop(
    sampleRate,
    5.0,
    0.85,
    1001,
    (len, rng, ch) => {
      const pink = generatePinkRaw(len, rng);
      const brown = generateBrownRaw(len, rng);
      applyLowpass(pink, 620, sampleRate);
      applyHighpass(pink, 95, sampleRate);
      applyLowpass(brown, 240, sampleRate);
      const out = new Float32Array(len);
      const phase = ch * 1.4;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const swell = 0.62 + 0.38 * Math.sin((t / 5.0) * Math.PI * 2 + phase);
        const gust = 0.78 + 0.22 * Math.sin((t / 5.0) * Math.PI * 4 + phase * 0.7);
        out[i] = (pink[i] * 0.55 + brown[i] * 0.45) * swell * gust;
      }
      return out;
    },
    0.48
  );
}

/** Forest canopy leaf-rustle ambience */
export function buildForestLoopPcm(sampleRate: number): StereoPcm {
  return buildStereoLoop(
    sampleRate,
    5.0,
    0.75,
    1103,
    (len, rng, ch) => {
      const rustle = generatePinkRaw(len, rng);
      applyHighpass(rustle, 480, sampleRate);
      applyLowpass(rustle, 2200, sampleRate);
      const out = new Float32Array(len);
      const phase = ch * 2.1;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const breeze =
          0.42 +
          0.34 * Math.sin((t / 5.0) * Math.PI * 2 + phase) +
          0.24 * Math.sin((t / 5.0) * Math.PI * 6 + phase * 1.3);
        out[i] = rustle[i] * Math.max(0.18, breeze);
      }
      return out;
    },
    0.42
  );
}

/** Desert warm dry air & soft drifting sand hiss */
export function buildDesertLoopPcm(sampleRate: number): StereoPcm {
  return buildStereoLoop(
    sampleRate,
    5.0,
    0.85,
    1207,
    (len, rng, ch) => {
      const air = generateBrownRaw(len, rng);
      const grain = generatePinkRaw(len, rng);
      applyLowpass(air, 340, sampleRate);
      applyHighpass(grain, 850, sampleRate);
      applyLowpass(grain, 2800, sampleRate);
      const out = new Float32Array(len);
      const phase = ch * 1.1;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const sweep = 0.52 + 0.48 * Math.sin((t / 5.0) * Math.PI * 2 + phase);
        out[i] = air[i] * 0.72 + grain[i] * 0.24 * sweep;
      }
      return out;
    },
    0.46
  );
}

/** Snow / alpine delicate chilly whistling breeze (soft, never shrill) */
export function buildSnowLoopPcm(sampleRate: number): StereoPcm {
  return buildStereoLoop(
    sampleRate,
    5.0,
    0.85,
    1309,
    (len, rng, ch) => {
      const base = generatePinkRaw(len, rng);
      applyHighpass(base, 260, sampleRate);
      applyLowpass(base, 980, sampleRate);
      const out = new Float32Array(len);
      const phase = ch * 1.8;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const lfo = 0.55 + 0.45 * Math.sin((t / 5.0) * Math.PI * 2 + phase);
        out[i] = base[i] * lfo;
      }
      return out;
    },
    0.44
  );
}

/** Natural multi-layered rain with subtle canopy droplet impulses (no FM static!) */
export function buildRainLoopPcm(sampleRate: number): StereoPcm {
  return buildStereoLoop(
    sampleRate,
    4.5,
    0.65,
    2003,
    (len, rng) => {
      const bed = generatePinkRaw(len, rng);
      applyHighpass(bed, 320, sampleRate);
      applyLowpass(bed, 3800, sampleRate);

      const lowBed = generateBrownRaw(len, rng);
      applyLowpass(lowBed, 520, sampleRate);

      const out = new Float32Array(len);
      for (let i = 0; i < len; i++) {
        out[i] = bed[i] * 0.62 + lowBed[i] * 0.34;
      }

      // Layer hundreds of delicate randomized water droplets on leaves/ground
      const dropCount = Math.floor((len / sampleRate) * 95);
      for (let d = 0; d < dropCount; d++) {
        const start = Math.floor(rng() * (len - 900));
        const dur = Math.floor((0.008 + rng() * 0.014) * sampleRate);
        const f0 = 900 + rng() * 1900;
        const amp = 0.03 + rng() * 0.06;
        for (let k = 0; k < dur && start + k < len; k++) {
          const p = k / dur;
          const env = Math.sin(p * Math.PI) * Math.exp(-p * 5.2);
          out[start + k] += Math.sin(2 * Math.PI * f0 * (k / sampleRate)) * env * amp;
        }
      }
      applyLowpass(out, 4200, sampleRate);
      return out;
    },
    0.58
  );
}

/** Gentle flowing river / stream bed with organic bubbling droplets */
export function buildRiverLoopPcm(sampleRate: number): StereoPcm {
  return buildStereoLoop(
    sampleRate,
    4.5,
    0.7,
    3001,
    (len, rng, ch) => {
      const stream = generatePinkRaw(len, rng);
      applyHighpass(stream, 240, sampleRate);
      applyLowpass(stream, 1850, sampleRate);

      const out = new Float32Array(len);
      const phase = ch * 1.9;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const flow =
          0.74 +
          0.16 * Math.sin((t / 4.5) * Math.PI * 4 + phase) +
          0.1 * Math.cos((t / 4.5) * Math.PI * 8 + phase);
        out[i] = stream[i] * flow;
      }

      // Soft resonant stream bubbles / lapping plinks
      const bubbles = Math.floor((len / sampleRate) * 28);
      for (let b = 0; b < bubbles; b++) {
        const start = Math.floor(rng() * (len - 2200));
        const dur = Math.floor((0.02 + rng() * 0.035) * sampleRate);
        const fStart = 320 + rng() * 440;
        const fEnd = fStart * (1.35 + rng() * 0.45);
        const amp = 0.04 + rng() * 0.07;
        let ph = 0;
        for (let k = 0; k < dur && start + k < len; k++) {
          const p = k / dur;
          const freq = fStart + (fEnd - fStart) * p;
          ph += (2 * Math.PI * freq) / sampleRate;
          const env = Math.sin(p * Math.PI) * Math.exp(-p * 3.5);
          out[start + k] += Math.sin(ph) * env * amp;
        }
      }
      applyLowpass(out, 2100, sampleRate);
      return out;
    },
    0.52
  );
}

/** Slow rolling ocean surf waves (gentle ebb and wash) */
export function buildOceanLoopPcm(sampleRate: number): StereoPcm {
  return buildStereoLoop(
    sampleRate,
    6.0,
    1.0,
    3109,
    (len, rng, ch) => {
      const rumble = generateBrownRaw(len, rng);
      const foam = generatePinkRaw(len, rng);
      applyLowpass(rumble, 280, sampleRate);
      applyHighpass(foam, 380, sampleRate);
      applyLowpass(foam, 2100, sampleRate);

      const out = new Float32Array(len);
      const phase = ch * 0.9;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const wave = Math.pow(0.5 + 0.5 * Math.sin((t / 6.0) * Math.PI * 2 + phase), 1.6);
        const wash = Math.pow(0.5 + 0.5 * Math.sin((t / 6.0) * Math.PI * 2 + phase - 0.55), 2.4);
        out[i] = rumble[i] * (0.45 + wave * 0.55) + foam[i] * wash * 0.65;
      }
      return out;
    },
    0.54
  );
}

/** Rich roaring waterfall cascade (softened for pleasant continuous listening) */
export function buildWaterfallLoopPcm(sampleRate: number): StereoPcm {
  return buildStereoLoop(
    sampleRate,
    4.0,
    0.7,
    3203,
    (len, rng) => {
      const body = generateBrownRaw(len, rng);
      const spray = generatePinkRaw(len, rng);
      applyLowpass(body, 420, sampleRate);
      applyHighpass(spray, 320, sampleRate);
      applyLowpass(spray, 2400, sampleRate);
      const out = new Float32Array(len);
      for (let i = 0; i < len; i++) {
        out[i] = body[i] * 0.65 + spray[i] * 0.45;
      }
      return out;
    },
    0.5
  );
}

/** Deep quiet cavern stillness (filtered warm air — no robotic sine humming!) */
export function buildCaveBedLoopPcm(sampleRate: number): StereoPcm {
  return buildStereoLoop(
    sampleRate,
    6.0,
    1.1,
    4001,
    (len, rng, ch) => {
      const deep = generateBrownRaw(len, rng);
      applyLowpass(deep, 135, sampleRate);
      applyHighpass(deep, 38, sampleRate);
      const out = new Float32Array(len);
      const phase = ch * 1.5;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const breathe = 0.72 + 0.28 * Math.sin((t / 6.0) * Math.PI * 2 + phase);
        out[i] = deep[i] * breathe;
      }
      return out;
    },
    0.45
  );
}

/** Warm muffled underwater ambience */
export function buildUnderwaterLoopPcm(sampleRate: number): StereoPcm {
  return buildStereoLoop(
    sampleRate,
    5.0,
    0.9,
    4111,
    (len, rng, ch) => {
      const low = generateBrownRaw(len, rng);
      applyLowpass(low, 165, sampleRate);
      applyHighpass(low, 42, sampleRate);
      const out = new Float32Array(len);
      const phase = ch * 1.2;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const swell = 0.72 + 0.28 * Math.sin((t / 5.0) * Math.PI * 2 + phase);
        out[i] = low[i] * swell;
      }
      return out;
    },
    0.48
  );
}

/** Smooth decorrelated stereo hall impulse response (zero metallic ringing, zero muddy bass) */
export function buildHallImpulsePcm(sampleRate: number, durationSec = 2.1): StereoPcm {
  const len = Math.floor(sampleRate * durationSec);
  const preDelay = Math.floor(sampleRate * 0.018);

  const buildCh = (seed: number): Float32Array => {
    const rng = createRng(seed);
    const data = new Float32Array(len);
    let lp = 0;
    for (let i = preDelay; i < len; i++) {
      const progress = (i - preDelay) / (len - preDelay);
      // Smooth exponential decay with gentle onset so no harsh clap transient
      const env = Math.pow(1 - progress, 2.75) * Math.min(1, (i - preDelay) / (sampleRate * 0.025));
      const white = rng() * 2 - 1;
      // Progressive low-pass damping as tail decays (darker tail = real warm wood/stone space)
      const damp = 0.35 + progress * 0.56;
      lp = lp * damp + white * (1 - damp);
      data[i] = lp * env;
    }
    applyHighpass(data, 220, sampleRate);
    return normalizeClean(data, 0.58);
  };

  return {
    left: buildCh(8101),
    right: buildCh(8191),
  };
}

/** Distant natural rolling thunderclap stereo PCM */
export function buildThunderPcm(sampleRate: number): StereoPcm {
  const dur = 3.8;
  const len = Math.floor(sampleRate * dur);

  const buildCh = (seed: number, delayMs: number): Float32Array => {
    const rng = createRng(seed);
    const brown = generateBrownRaw(len, rng);
    const crack = generatePinkRaw(len, rng);
    applyLowpass(brown, 185, sampleRate);
    applyHighpass(brown, 28, sampleRate);
    applyLowpass(crack, 920, sampleRate);
    applyHighpass(crack, 140, sampleRate);

    const out = new Float32Array(len);
    const off = Math.floor((delayMs / 1000) * sampleRate);
    for (let i = 0; i < len; i++) {
      const t = Math.max(0, (i - off) / sampleRate);
      if (i < off) continue;
      // Initial muffled crack + slow undulating rumble echoes
      const crackEnv = Math.exp(-t * 5.2) * 0.45;
      const rumbleEnv =
        Math.min(1, t / 0.14) *
        Math.exp(-t * 0.82) *
        (0.68 + 0.32 * Math.sin(t * 5.2) * Math.cos(t * 2.1));
      out[i] = brown[i] * rumbleEnv * 1.15 + crack[i] * crackEnv;
    }
    applyEdgeFades(out, Math.floor(sampleRate * 0.015), Math.floor(sampleRate * 0.25));
    return normalizeClean(out, 0.72);
  };

  return {
    left: buildCh(5003, 0),
    right: buildCh(5021, 18),
  };
}

export type ThunderStrikeVariant = 'close' | 'mid' | 'distant';

/**
 * Original multi-layered procedural thunderstorm strikes.
 * - close: sharp atmospheric crack + tight sub-bass punch + multi-echo decay
 * - mid: crisp tearing snap + rolling mid-low boom
 * - distant: warm low-frequency canyon rumble with long smooth reflections
 */
export function buildThunderStrikePcm(
  sampleRate: number,
  variant: ThunderStrikeVariant
): StereoPcm {
  const dur = variant === 'close' ? 4.4 : variant === 'mid' ? 4.8 : 5.2;
  const len = Math.floor(sampleRate * dur);
  const seedBase = variant === 'close' ? 5407 : variant === 'mid' ? 5813 : 6199;

  const buildCh = (seed: number, delayMs: number, panBias: number): Float32Array => {
    const rng = createRng(seed);
    const subBed = generateBrownRaw(len, rng);
    const rollBed = generatePinkRaw(len, rng);
    const crackBed = generatePinkRaw(len, rng);

    if (variant === 'close') {
      applyLowpass(subBed, 195, sampleRate);
      applyHighpass(subBed, 26, sampleRate);
      applyLowpass(rollBed, 640, sampleRate);
      applyHighpass(rollBed, 70, sampleRate);
      applyLowpass(crackBed, 3400, sampleRate);
      applyHighpass(crackBed, 420, sampleRate);
    } else if (variant === 'mid') {
      applyLowpass(subBed, 165, sampleRate);
      applyHighpass(subBed, 26, sampleRate);
      applyLowpass(rollBed, 420, sampleRate);
      applyHighpass(rollBed, 60, sampleRate);
      applyLowpass(crackBed, 1850, sampleRate);
      applyHighpass(crackBed, 260, sampleRate);
    } else {
      applyLowpass(subBed, 130, sampleRate);
      applyHighpass(subBed, 24, sampleRate);
      applyLowpass(rollBed, 250, sampleRate);
      applyHighpass(rollBed, 45, sampleRate);
      applyLowpass(crackBed, 680, sampleRate);
      applyHighpass(crackBed, 130, sampleRate);
    }

    const out = new Float32Array(len);
    const off = Math.floor((delayMs / 1000) * sampleRate);

    for (let i = off; i < len; i++) {
      const t = (i - off) / sampleRate;
      const crackAmp =
        variant === 'close'
          ? Math.exp(-t * 9.5) * 1.15 + Math.exp(-Math.pow((t - 0.08) / 0.03, 2)) * 0.65
          : variant === 'mid'
            ? Math.exp(-t * 5.2) * 0.72 + Math.exp(-Math.pow((t - 0.14) / 0.055, 2)) * 0.35
            : Math.exp(-t * 2.8) * 0.25;

      const rollWave =
        0.58 +
        0.24 * Math.sin(t * (variant === 'close' ? 6.4 : 4.1) + panBias) +
        0.18 * Math.cos(t * (variant === 'distant' ? 2.1 : 3.3) - panBias * 0.7);

      const swell =
        variant === 'distant'
          ? Math.min(1, t / 0.38) * Math.exp(-t * 0.56)
          : variant === 'mid'
            ? Math.min(1, t / 0.18) * Math.exp(-t * 0.72)
            : Math.min(1, t / 0.04) * Math.exp(-t * 0.85);

      // Secondary canyon echo wave for natural long decay
      const echoStart = variant === 'close' ? 0.62 : variant === 'mid' ? 0.88 : 1.2;
      const echo =
        t > echoStart
          ? Math.min(1, (t - echoStart) / 0.25) *
            Math.exp(-(t - echoStart) * (variant === 'distant' ? 0.58 : 0.92)) *
            (variant === 'distant' ? 0.45 : 0.34)
          : 0;

      // Subtle low-end body punch on close & mid strikes
      const bodyPunch =
        variant === 'distant'
          ? 0
          : Math.sin(2 * Math.PI * (52 - Math.min(20, t * 24)) * t) *
            Math.exp(-t * 4.2) *
            (variant === 'close' ? 0.32 : 0.16);

      out[i] =
        subBed[i] * (swell * 1.12 + echo * 0.85) * rollWave +
        rollBed[i] * (swell * 0.62 + echo * 0.45) * rollWave +
        crackBed[i] * crackAmp +
        bodyPunch;
    }

    applyEdgeFades(out, Math.floor(sampleRate * 0.008), Math.floor(sampleRate * 0.35));
    return normalizeClean(out, variant === 'close' ? 0.78 : variant === 'mid' ? 0.72 : 0.64);
  };

  const rightDelayMs = variant === 'close' ? 14 : variant === 'mid' ? 28 : 42;
  return {
    left: buildCh(seedBase, 0, 0.3),
    right: buildCh(seedBase + 1091, rightDelayMs, 1.9),
  };
}

/** Helper to bake a mono foley buffer safely */
function bakeMono(
  sampleRate: number,
  durSec: number,
  seed: number,
  synth: (out: Float32Array, sr: number, rng: () => number) => void,
  peak = 0.68,
  fadeOutMs = 12
): Float32Array {
  const len = Math.max(64, Math.floor(sampleRate * durSec));
  const out = new Float32Array(len);
  synth(out, sampleRate, createRng(seed));
  applyEdgeFades(out, Math.floor(sampleRate * 0.002), Math.floor(sampleRate * (fadeOutMs / 1000)));
  return normalizeClean(out, peak);
}

/** Layered crisp transient + body thud for footsteps, hits, breaks & placements */
function addTransientThud(
  out: Float32Array,
  sr: number,
  startSec: number,
  fStart: number,
  fEnd: number,
  durSec: number,
  amp: number
) {
  const s0 = Math.floor(startSec * sr);
  const n = Math.floor(durSec * sr);
  let ph = 0;
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    const p = i / n;
    const freq = fStart + (fEnd - fStart) * Math.pow(p, 0.6);
    ph += (2 * Math.PI * freq) / sr;
    const env = Math.min(1, i / (sr * 0.003)) * Math.exp(-p * 5.0);
    out[s0 + i] += Math.sin(ph) * env * amp;
  }
}

/** Filtered noise burst layered cleanly into a mono PCM buffer */
function addFilteredNoise(
  out: Float32Array,
  sr: number,
  rng: () => number,
  startSec: number,
  durSec: number,
  hpHz: number,
  lpHz: number,
  amp: number,
  decay = 4.2,
  pink = true
) {
  const s0 = Math.floor(startSec * sr);
  const n = Math.min(out.length - s0, Math.floor(durSec * sr));
  if (n <= 8) return;
  const raw = pink ? generatePinkRaw(n, rng) : new Float32Array(n);
  if (!pink) {
    for (let i = 0; i < n; i++) raw[i] = rng() * 2 - 1;
  }
  applyHighpass(raw, hpHz, sr);
  applyLowpass(raw, lpHz, sr);
  for (let i = 0; i < n; i++) {
    const p = i / n;
    const env = Math.min(1, i / Math.max(1, sr * 0.003)) * Math.exp(-p * decay);
    out[s0 + i] += raw[i] * env * amp;
  }
}

export interface FoleyBankPcm {
  // Steps
  stepGrass: Float32Array;
  stepStone: Float32Array;
  stepWood: Float32Array;
  stepSand: Float32Array;
  stepSnow: Float32Array;
  stepLeaves: Float32Array;
  stepWater: Float32Array;
  // Breaks
  breakStone: Float32Array;
  breakWood: Float32Array;
  breakDirt: Float32Array;
  breakSand: Float32Array;
  breakLeaves: Float32Array;
  breakGlass: Float32Array;
  // Place
  placeStone: Float32Array;
  placeWood: Float32Array;
  placeDirt: Float32Array;
  placeGlass: Float32Array;
  // Hit
  hitStone: Float32Array;
  hitWood: Float32Array;
  hitDirt: Float32Array;
  hitGlass: Float32Array;
  // Player & combat
  jump: Float32Array;
  land: Float32Array;
  hurt: Float32Array;
  attackSwing: Float32Array;
  swordHit: Float32Array;
  shieldBlock: Float32Array;
  bowShoot: Float32Array;
  equipArmor: Float32Array;
  eat: Float32Array;
  waterSplash: Float32Array;
  waterPour: Float32Array;
  bubble: Float32Array;
  fireSizzle: Float32Array;
  // Stations & UI
  uiClick: Float32Array;
  craft: Float32Array;
  chestOpen: Float32Array;
  chestClose: Float32Array;
  doorOpen: Float32Array;
  doorClose: Float32Array;
  anvil: Float32Array;
  grindstone: Float32Array;
  enchant: Float32Array;
  brew: Float32Array;
  stonecutter: Float32Array;
  smithing: Float32Array;
  levelUp: Float32Array;
  explode: Float32Array;
  creeperHiss: Float32Array;
}

export function buildFoleyBankPcm(sr: number): FoleyBankPcm {
  return {
    // --- Footsteps (natural muffled contact + surface grit) ---
    stepGrass: bakeMono(sr, 0.14, 101, (o, s, r) => {
      addTransientThud(o, s, 0, 125, 58, 0.09, 0.45);
      addFilteredNoise(o, s, r, 0, 0.12, 260, 1450, 0.85, 5.2, true);
    }, 0.42),
    stepStone: bakeMono(sr, 0.11, 102, (o, s, r) => {
      addTransientThud(o, s, 0, 210, 95, 0.055, 0.55);
      addFilteredNoise(o, s, r, 0, 0.08, 420, 2200, 0.72, 7.5, true);
    }, 0.46),
    stepWood: bakeMono(sr, 0.13, 103, (o, s, r) => {
      addTransientThud(o, s, 0, 180, 82, 0.085, 0.72);
      addTransientThud(o, s, 0.008, 340, 180, 0.05, 0.25);
      addFilteredNoise(o, s, r, 0, 0.07, 280, 1200, 0.42, 6.2, true);
    }, 0.46),
    stepSand: bakeMono(sr, 0.16, 104, (o, s, r) => {
      addTransientThud(o, s, 0, 110, 52, 0.08, 0.28);
      addFilteredNoise(o, s, r, 0, 0.14, 650, 2900, 0.82, 4.8, true);
    }, 0.4),
    stepSnow: bakeMono(sr, 0.17, 105, (o, s, r) => {
      addFilteredNoise(o, s, r, 0, 0.15, 780, 3200, 0.88, 4.2, true);
      addTransientThud(o, s, 0.02, 130, 75, 0.07, 0.22);
    }, 0.4),
    stepLeaves: bakeMono(sr, 0.18, 106, (o, s, r) => {
      addFilteredNoise(o, s, r, 0, 0.16, 900, 3600, 0.85, 3.8, true);
      addFilteredNoise(o, s, r, 0.03, 0.11, 1200, 4000, 0.45, 5.2, true);
    }, 0.38),
    stepWater: bakeMono(sr, 0.26, 107, (o, s, r) => {
      addFilteredNoise(o, s, r, 0, 0.22, 320, 2600, 0.9, 3.4, true);
      addTransientThud(o, s, 0, 190, 320, 0.06, 0.26);
      addTransientThud(o, s, 0.04, 280, 520, 0.07, 0.18);
    }, 0.48),

    // --- Block Breaks (rich multi-part material breakup) ---
    breakStone: bakeMono(sr, 0.28, 201, (o, s, r) => {
      addTransientThud(o, s, 0, 165, 54, 0.14, 0.65);
      addFilteredNoise(o, s, r, 0, 0.18, 340, 2400, 1.0, 4.2, true);
      addFilteredNoise(o, s, r, 0.04, 0.16, 850, 3200, 0.62, 5.5, true);
      addTransientThud(o, s, 0.06, 290, 140, 0.06, 0.25);
    }, 0.64),
    breakWood: bakeMono(sr, 0.26, 202, (o, s, r) => {
      addTransientThud(o, s, 0, 230, 88, 0.13, 0.78);
      addTransientThud(o, s, 0.035, 310, 120, 0.09, 0.45);
      addFilteredNoise(o, s, r, 0, 0.18, 280, 1600, 0.75, 4.8, true);
    }, 0.62),
    breakDirt: bakeMono(sr, 0.24, 203, (o, s, r) => {
      addTransientThud(o, s, 0, 130, 48, 0.12, 0.62);
      addFilteredNoise(o, s, r, 0, 0.2, 220, 1450, 1.0, 4.0, true);
      addFilteredNoise(o, s, r, 0.05, 0.13, 450, 1900, 0.5, 5.0, true);
    }, 0.58),
    breakSand: bakeMono(sr, 0.25, 204, (o, s, r) => {
      addFilteredNoise(o, s, r, 0, 0.22, 620, 3100, 1.0, 3.6, true);
      addTransientThud(o, s, 0, 110, 56, 0.08, 0.22);
    }, 0.54),
    breakLeaves: bakeMono(sr, 0.26, 205, (o, s, r) => {
      addFilteredNoise(o, s, r, 0, 0.23, 850, 3800, 0.95, 3.2, true);
      addFilteredNoise(o, s, r, 0.04, 0.16, 1300, 4200, 0.52, 4.5, true);
    }, 0.52),
    breakGlass: bakeMono(sr, 0.34, 206, (o, s, r) => {
      addFilteredNoise(o, s, r, 0, 0.18, 1800, 6200, 0.85, 4.8, false);
      // Clean crystalline glass shard partials (pure sines, fast decay)
      const freqs = [2180, 2940, 3620, 4310, 1790];
      freqs.forEach((f, idx) => {
        const d = 0.008 * idx;
        addTransientThud(o, s, d, f, f * 0.96, 0.16 + idx * 0.025, 0.22);
      });
    }, 0.6),

    // --- Block Placements ---
    placeStone: bakeMono(sr, 0.14, 301, (o, s, r) => {
      addTransientThud(o, s, 0, 225, 92, 0.08, 0.72);
      addFilteredNoise(o, s, r, 0, 0.08, 420, 1800, 0.62, 6.2, true);
    }, 0.56),
    placeWood: bakeMono(sr, 0.15, 302, (o, s, r) => {
      addTransientThud(o, s, 0, 195, 86, 0.1, 0.82);
      addFilteredNoise(o, s, r, 0, 0.08, 280, 1250, 0.48, 5.8, true);
    }, 0.56),
    placeDirt: bakeMono(sr, 0.15, 303, (o, s, r) => {
      addTransientThud(o, s, 0, 145, 62, 0.09, 0.64);
      addFilteredNoise(o, s, r, 0, 0.11, 220, 1250, 0.72, 5.0, true);
    }, 0.52),
    placeGlass: bakeMono(sr, 0.14, 304, (o, s, r) => {
      addTransientThud(o, s, 0, 1480, 1380, 0.085, 0.34);
      addFilteredNoise(o, s, r, 0, 0.06, 1600, 4800, 0.35, 7.2, true);
    }, 0.48),

    // --- Mining Hits ---
    hitStone: bakeMono(sr, 0.12, 401, (o, s, r) => {
      addTransientThud(o, s, 0, 240, 110, 0.06, 0.62);
      addFilteredNoise(o, s, r, 0, 0.08, 520, 2300, 0.78, 6.5, true);
    }, 0.48),
    hitWood: bakeMono(sr, 0.13, 402, (o, s, r) => {
      addTransientThud(o, s, 0, 215, 110, 0.075, 0.76);
      addFilteredNoise(o, s, r, 0, 0.07, 300, 1300, 0.5, 6.0, true);
    }, 0.48),
    hitDirt: bakeMono(sr, 0.13, 403, (o, s, r) => {
      addTransientThud(o, s, 0, 130, 58, 0.07, 0.55);
      addFilteredNoise(o, s, r, 0, 0.1, 220, 1300, 0.85, 5.4, true);
    }, 0.45),
    hitGlass: bakeMono(sr, 0.1, 404, (o, s, r) => {
      addTransientThud(o, s, 0, 1960, 1820, 0.065, 0.38);
      addFilteredNoise(o, s, r, 0, 0.055, 1800, 5200, 0.4, 8.0, true);
    }, 0.44),

    // --- Player & Combat ---
    jump: bakeMono(sr, 0.13, 501, (o, s, r) => {
      addTransientThud(o, s, 0, 110, 165, 0.07, 0.34);
      addFilteredNoise(o, s, r, 0, 0.1, 240, 1100, 0.55, 5.5, true);
    }, 0.36),
    land: bakeMono(sr, 0.18, 502, (o, s, r) => {
      addTransientThud(o, s, 0, 135, 42, 0.14, 0.82);
      addFilteredNoise(o, s, r, 0, 0.12, 180, 1050, 0.72, 5.2, true);
    }, 0.56),
    hurt: bakeMono(sr, 0.24, 503, (o, s, r) => {
      addTransientThud(o, s, 0, 155, 52, 0.18, 0.82);
      addFilteredNoise(o, s, r, 0, 0.14, 240, 1200, 0.76, 4.4, true);
    }, 0.64),
    attackSwing: bakeMono(sr, 0.16, 504, (o, s, r) => {
      addFilteredNoise(o, s, r, 0, 0.14, 380, 2100, 0.9, 4.2, true);
      addTransientThud(o, s, 0.02, 185, 85, 0.08, 0.22);
    }, 0.48),
    swordHit: bakeMono(sr, 0.18, 505, (o, s, r) => {
      addTransientThud(o, s, 0, 195, 58, 0.12, 0.82);
      addFilteredNoise(o, s, r, 0, 0.11, 520, 2800, 0.82, 5.8, true);
    }, 0.62),
    shieldBlock: bakeMono(sr, 0.24, 506, (o, s, r) => {
      addTransientThud(o, s, 0, 190, 74, 0.15, 0.85);
      addTransientThud(o, s, 0.005, 540, 490, 0.12, 0.25);
      addFilteredNoise(o, s, r, 0, 0.1, 340, 1500, 0.65, 5.5, true);
    }, 0.62),
    bowShoot: bakeMono(sr, 0.24, 507, (o, s, r) => {
      // Clean bowstring twang + soft arrow whoosh
      addTransientThud(o, s, 0, 210, 142, 0.18, 0.65);
      addTransientThud(o, s, 0, 420, 285, 0.11, 0.2);
      addFilteredNoise(o, s, r, 0.01, 0.15, 650, 3100, 0.72, 4.6, true);
    }, 0.54),
    equipArmor: bakeMono(sr, 0.2, 508, (o, s, r) => {
      addFilteredNoise(o, s, r, 0, 0.11, 420, 1800, 0.65, 5.2, true);
      addTransientThud(o, s, 0.03, 980, 920, 0.08, 0.26);
      addTransientThud(o, s, 0.06, 1340, 1260, 0.08, 0.2);
    }, 0.46),
    eat: bakeMono(sr, 0.42, 509, (o, s, r) => {
      addFilteredNoise(o, s, r, 0.0, 0.085, 420, 1950, 0.9, 6.0, true);
      addFilteredNoise(o, s, r, 0.13, 0.085, 480, 2150, 0.85, 6.2, true);
      addFilteredNoise(o, s, r, 0.26, 0.095, 390, 1850, 0.78, 5.6, true);
    }, 0.5),
    waterSplash: bakeMono(sr, 0.36, 510, (o, s, r) => {
      addFilteredNoise(o, s, r, 0, 0.32, 260, 2800, 1.0, 3.0, true);
      addTransientThud(o, s, 0, 150, 360, 0.09, 0.32);
      addTransientThud(o, s, 0.06, 260, 560, 0.08, 0.22);
    }, 0.56),
    waterPour: bakeMono(sr, 0.38, 511, (o, s, r) => {
      addFilteredNoise(o, s, r, 0, 0.34, 420, 2400, 0.85, 2.8, true);
      addTransientThud(o, s, 0.04, 340, 620, 0.06, 0.25);
      addTransientThud(o, s, 0.14, 420, 740, 0.06, 0.22);
      addTransientThud(o, s, 0.24, 380, 680, 0.06, 0.18);
    }, 0.5),
    bubble: bakeMono(sr, 0.12, 512, (o, s) => {
      addTransientThud(o, s, 0, 290, 660, 0.09, 0.65);
    }, 0.38),
    fireSizzle: bakeMono(sr, 0.28, 513, (o, s, r) => {
      addFilteredNoise(o, s, r, 0, 0.25, 1100, 4800, 0.9, 3.4, true);
    }, 0.42),

    // --- Interactive Objects & Stations ---
    uiClick: bakeMono(sr, 0.06, 601, (o, s) => {
      addTransientThud(o, s, 0, 520, 360, 0.032, 0.55);
    }, 0.32, 8),
    craft: bakeMono(sr, 0.26, 602, (o, s) => {
      // Warm wooden marimba confirmation interval
      addTransientThud(o, s, 0, 392, 392, 0.15, 0.55);
      addTransientThud(o, s, 0.07, 523.25, 523.25, 0.18, 0.52);
    }, 0.46),
    chestOpen: bakeMono(sr, 0.3, 603, (o, s, r) => {
      addTransientThud(o, s, 0, 150, 95, 0.09, 0.55);
      addTransientThud(o, s, 0.05, 290, 360, 0.18, 0.32); // soft wooden creak
      addFilteredNoise(o, s, r, 0.04, 0.16, 260, 950, 0.45, 4.2, true);
    }, 0.5),
    chestClose: bakeMono(sr, 0.22, 604, (o, s, r) => {
      addTransientThud(o, s, 0, 185, 72, 0.11, 0.78);
      addFilteredNoise(o, s, r, 0.01, 0.09, 240, 1150, 0.52, 5.5, true);
    }, 0.52),
    doorOpen: bakeMono(sr, 0.28, 605, (o, s, r) => {
      addTransientThud(o, s, 0, 320, 210, 0.045, 0.42); // latch click
      addTransientThud(o, s, 0.04, 160, 245, 0.18, 0.3);
      addFilteredNoise(o, s, r, 0.03, 0.15, 240, 1000, 0.42, 4.5, true);
    }, 0.5),
    doorClose: bakeMono(sr, 0.2, 606, (o, s, r) => {
      addTransientThud(o, s, 0, 160, 66, 0.12, 0.85);
      addFilteredNoise(o, s, r, 0, 0.08, 220, 1100, 0.5, 5.5, true);
    }, 0.54),
    anvil: bakeMono(sr, 0.65, 607, (o, s, r) => {
      // Authentic clean forged-iron bell partials (zero ugly FM distortion)
      addTransientThud(o, s, 0, 180, 68, 0.08, 0.55);
      addFilteredNoise(o, s, r, 0, 0.05, 1100, 4200, 0.45, 8.0, true);
      const partials: Array<[number, number, number]> = [
        [660, 0.55, 0.42],
        [1318, 0.45, 0.32],
        [1975, 0.34, 0.18],
        [2793, 0.24, 0.1],
      ];
      partials.forEach(([f, dur, amp]) => {
        const n = Math.floor(dur * s);
        for (let i = 0; i < n && i < o.length; i++) {
          const p = i / n;
          o[i] += Math.sin(2 * Math.PI * f * (i / s)) * Math.exp(-p * 3.8) * amp;
        }
      });
    }, 0.62, 35),
    grindstone: bakeMono(sr, 0.38, 608, (o, s, r) => {
      addFilteredNoise(o, s, r, 0, 0.34, 680, 2600, 0.85, 2.2, true);
      addTransientThud(o, s, 0.03, 210, 190, 0.28, 0.16);
    }, 0.46, 28),
    enchant: bakeMono(sr, 0.72, 609, (o, s) => {
      // Warm crystalline ascending chime arpeggio
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        const st = idx * 0.065;
        const n = Math.floor(0.42 * s);
        const s0 = Math.floor(st * s);
        for (let i = 0; i < n && s0 + i < o.length; i++) {
          const p = i / n;
          const env = Math.min(1, i / (s * 0.015)) * Math.exp(-p * 3.2);
          o[s0 + i] += Math.sin(2 * Math.PI * f * (i / s)) * env * 0.38;
        }
      });
    }, 0.52, 40),
    brew: bakeMono(sr, 0.45, 610, (o, s, r) => {
      addFilteredNoise(o, s, r, 0, 0.4, 380, 2000, 0.48, 2.6, true);
      addTransientThud(o, s, 0.02, 320, 620, 0.09, 0.42);
      addTransientThud(o, s, 0.14, 420, 780, 0.09, 0.36);
      addTransientThud(o, s, 0.27, 360, 700, 0.09, 0.3);
    }, 0.46, 25),
    stonecutter: bakeMono(sr, 0.28, 611, (o, s, r) => {
      addFilteredNoise(o, s, r, 0, 0.24, 920, 3400, 0.9, 3.8, true);
      addTransientThud(o, s, 0.04, 340, 260, 0.12, 0.22);
    }, 0.48, 20),
    smithing: bakeMono(sr, 0.42, 612, (o, s, r) => {
      addTransientThud(o, s, 0, 170, 64, 0.1, 0.65);
      addTransientThud(o, s, 0.01, 523, 523, 0.28, 0.32);
      addTransientThud(o, s, 0.01, 1046, 1040, 0.22, 0.18);
      addFilteredNoise(o, s, r, 0, 0.12, 900, 3600, 0.55, 5.2, true);
    }, 0.56, 25),
    levelUp: bakeMono(sr, 0.68, 613, (o, s) => {
      const notes = [392.0, 493.88, 587.33, 783.99];
      notes.forEach((f, idx) => {
        const st = idx * 0.085;
        const n = Math.floor(0.4 * s);
        const s0 = Math.floor(st * s);
        for (let i = 0; i < n && s0 + i < o.length; i++) {
          const p = i / n;
          const env = Math.min(1, i / (s * 0.012)) * Math.exp(-p * 3.0);
          o[s0 + i] += Math.sin(2 * Math.PI * f * (i / s)) * env * 0.36;
          o[s0 + i] += Math.sin(2 * Math.PI * f * 2 * (i / s)) * env * 0.08;
        }
      });
    }, 0.52, 40),
    explode: bakeMono(sr, 0.85, 614, (o, s, r) => {
      addTransientThud(o, s, 0, 105, 28, 0.62, 0.92);
      addFilteredNoise(o, s, r, 0, 0.78, 45, 980, 1.1, 2.8, true);
      addFilteredNoise(o, s, r, 0.02, 0.35, 380, 2400, 0.55, 4.4, true);
    }, 0.72, 60),
    creeperHiss: bakeMono(sr, 0.55, 615, (o, s, r) => {
      addFilteredNoise(o, s, r, 0, 0.52, 1600, 5200, 0.92, 1.6, true);
    }, 0.5, 40),
  };
}
