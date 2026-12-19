type AudioMood = 'day' | 'night' | 'cave';

export interface AmbientContext {
  isRaining: boolean;
  isUnderwater: boolean;
  isPlaying: boolean;
  isNight?: boolean;
  timeOfDay?: number;
  isUnderground?: boolean;
  nearWater?: boolean;
}

const NOTE = {
  D2: 73.42,
  E2: 82.41,
  F2: 87.31,
  G2: 98.0,
  A2: 110.0,
  Bb2: 116.54,
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  Bb3: 233.08,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  Bb4: 466.16,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
};

// Original peaceful morning/daytime chord voicings (F Lydian / warm pastoral)
const DAY_CHORDS: number[][] = [
  [NOTE.F3, NOTE.A3, NOTE.C4, NOTE.E4, NOTE.G4],
  [NOTE.C3, NOTE.G3, NOTE.B3, NOTE.D4, NOTE.E4],
  [NOTE.D3, NOTE.A3, NOTE.C4, NOTE.E4, NOTE.F4],
  [NOTE.G2, NOTE.D3, NOTE.F3, NOTE.A3, NOTE.C4],
  [NOTE.F3, NOTE.C4, NOTE.E4, NOTE.G4, NOTE.A4],
  [NOTE.E3, NOTE.B3, NOTE.D4, NOTE.G4],
  [NOTE.D3, NOTE.F3, NOTE.A3, NOTE.C4, NOTE.E4],
  [NOTE.C3, NOTE.E3, NOTE.G3, NOTE.A3, NOTE.D4],
];

// Gentle wooden flute motifs (0 = rest) aligned loosely to day chords
const DAY_FLUTE_MELODIES: Array<Array<number>> = [
  [NOTE.A4, 0, NOTE.C5, NOTE.B4, 0, NOTE.G4, NOTE.A4, 0],
  [NOTE.E5, 0, NOTE.D5, 0, NOTE.C5, NOTE.A4, NOTE.G4, 0],
  [NOTE.F4, NOTE.G4, NOTE.A4, 0, NOTE.C5, 0, NOTE.D5, 0],
  [NOTE.G4, 0, 0, NOTE.A4, NOTE.G4, NOTE.E4, 0, 0],
];

// Original atmospheric nighttime chord voicings (D minor / Aeolian)
const NIGHT_CHORDS: number[][] = [
  [NOTE.D2, NOTE.A2, NOTE.F3, NOTE.E4],
  [NOTE.Bb2, NOTE.F3, NOTE.A3, NOTE.D4],
  [NOTE.G2, NOTE.D3, NOTE.Bb3, NOTE.A3],
  [NOTE.A2, NOTE.E3, NOTE.G3, NOTE.C4],
];

// Original underground harmonic tones (sparse open fifths & eerie intervals)
const CAVE_TONES: number[] = [
  NOTE.D2, NOTE.E2, NOTE.A2, NOTE.C3, NOTE.D3, NOTE.E3, NOTE.G3, NOTE.A3,
];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;

  // Separate mood music buses for smooth crossfading
  private dayMusicBus: GainNode | null = null;
  private nightMusicBus: GainNode | null = null;
  private caveMusicBus: GainNode | null = null;

  // Continuous ambience layers
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private waterGain: GainNode | null = null;
  private waterFilter: BiquadFilterNode | null = null;
  private caveDroneGain: GainNode | null = null;
  private nightDroneGain: GainNode | null = null;
  private ambienceRunning = false;

  // Cached noise buffers
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;

  // Settings
  private masterVolume = 0.75;
  private musicVolume = 0.45;
  private sfxVolume = 0.8;
  private muted = false;
  private addonPitchMult = 1.0;
  private addonReverbBoost = 0;

  // Runtime state & anti-spam cooldowns
  private mood: AudioMood = 'day';
  private isPlaying = false;
  private isRaining = false;
  private isUnderwater = false;
  private isUnderground = false;
  private nearWater = false;
  private schedulerTimer: number | null = null;
  private stepCount = 0;
  private nextBirdMs = 0;
  private nextNightCueMs = 0;
  private nextCaveDripMs = 0;
  private nextCaveToneMs = 0;
  private lastPlayed = new Map<string, number>();

  public unlock() {
    if (!this.ctx) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();

        // Gentle mastering compressor prevents sudden overlapping spikes or distortion
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -16;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 4;
        this.compressor.attack.value = 0.015;
        this.compressor.release.value = 0.22;
        this.compressor.connect(this.ctx.destination);

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
        this.masterGain.connect(this.compressor);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.musicVolume;
        this.musicGain.connect(this.masterGain);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxVolume;
        this.sfxGain.connect(this.masterGain);

        this.ambienceGain = this.ctx.createGain();
        this.ambienceGain.gain.value = this.sfxVolume * 0.72;
        this.ambienceGain.connect(this.masterGain);

        // Shared soft acoustic reverb send
        this.reverbNode = this.ctx.createConvolver();
        this.reverbNode.buffer = this.buildImpulseResponse(2.5, 2.3);
        this.reverbGain = this.ctx.createGain();
        this.reverbGain.gain.value = 0.34;
        this.reverbNode.connect(this.reverbGain);
        this.reverbGain.connect(this.masterGain);

        // Mood sub-buses for smooth crossfade
        this.dayMusicBus = this.ctx.createGain();
        this.dayMusicBus.gain.value = 1;
        this.dayMusicBus.connect(this.musicGain);

        this.nightMusicBus = this.ctx.createGain();
        this.nightMusicBus.gain.value = 0;
        this.nightMusicBus.connect(this.musicGain);

        this.caveMusicBus = this.ctx.createGain();
        this.caveMusicBus.gain.value = 0;
        this.caveMusicBus.connect(this.musicGain);

        this.whiteNoiseBuffer = this.buildWhiteNoise(2.0);
        this.pinkNoiseBuffer = this.buildPinkNoise(3.0);

        this.startAmbientBeds();
        this.startMusicScheduler();
      } catch {
        // Ignore audio init errors on restricted environments
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setSettings(
    masterVolume: number,
    muted: boolean,
    musicVolume?: number,
    sfxVolume?: number
  ) {
    this.masterVolume = Math.max(0, Math.min(1, masterVolume));
    this.muted = muted;
    if (typeof musicVolume === 'number' && Number.isFinite(musicVolume)) {
      this.musicVolume = Math.max(0, Math.min(1, musicVolume));
    }
    if (typeof sfxVolume === 'number' && Number.isFinite(sfxVolume)) {
      this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    }

    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain?.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, now, 0.05);
    this.musicGain?.gain.setTargetAtTime(this.musicVolume, now, 0.08);
    this.sfxGain?.gain.setTargetAtTime(this.sfxVolume, now, 0.05);
    this.ambienceGain?.gain.setTargetAtTime(this.sfxVolume * 0.72, now, 0.08);
  }

  public setAddonAudioProfile(pitchMultiplier: number, reverbBoost: number) {
    this.addonPitchMult = Math.max(0.75, Math.min(1.3, pitchMultiplier || 1));
    this.addonReverbBoost = Math.max(0, Math.min(0.35, reverbBoost || 0));
    if (this.ctx && this.reverbGain) {
      this.reverbGain.gain.setTargetAtTime(0.34 + this.addonReverbBoost, this.ctx.currentTime, 0.15);
    }
  }

  private buildWhiteNoise(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private buildPinkNoise(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
      b6 = white * 0.115926;
    }
    return buf;
  }

  private buildImpulseResponse(duration: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        const white = (Math.random() * 2 - 1) * env;
        // Soft lowpass smoothing so reverb tail feels warm and natural
        prev = prev * 0.58 + white * 0.42;
        data[i] = prev * 0.9;
      }
    }
    return buf;
  }

  private canPlay(key: string, minGapMs: number): boolean {
    const now = performance.now();
    const last = this.lastPlayed.get(key) ?? 0;
    if (now - last < minGapMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private startAmbientBeds() {
    if (!this.ctx || !this.ambienceGain || !this.pinkNoiseBuffer || this.ambienceRunning) return;
    this.ambienceRunning = true;

    // 1. Gentle Wind / Rain Bed
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.pinkNoiseBuffer;
    windSrc.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 380;
    this.windFilter.Q.value = 0.6;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.06;

    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.ambienceGain);
    windSrc.start();

    // 2. Flowing Water / Stream Bed
    const waterSrc = this.ctx.createBufferSource();
    waterSrc.buffer = this.pinkNoiseBuffer;
    waterSrc.loop = true;

    this.waterFilter = this.ctx.createBiquadFilter();
    this.waterFilter.type = 'bandpass';
    this.waterFilter.frequency.value = 720;
    this.waterFilter.Q.value = 1.1;

    this.waterGain = this.ctx.createGain();
    this.waterGain.gain.value = 0.015;

    waterSrc.connect(this.waterFilter);
    this.waterFilter.connect(this.waterGain);
    this.waterGain.connect(this.ambienceGain);
    waterSrc.start();

    // 3. Subtle Underground Cave Resonance Drone
    if (this.caveMusicBus) {
      const caveOsc1 = this.ctx.createOscillator();
      caveOsc1.type = 'sine';
      caveOsc1.frequency.value = NOTE.D2;
      const caveOsc2 = this.ctx.createOscillator();
      caveOsc2.type = 'triangle';
      caveOsc2.frequency.value = NOTE.A2 * 0.5;
      const caveLP = this.ctx.createBiquadFilter();
      caveLP.type = 'lowpass';
      caveLP.frequency.value = 180;
      this.caveDroneGain = this.ctx.createGain();
      this.caveDroneGain.gain.value = 0;

      caveOsc1.connect(caveLP);
      caveOsc2.connect(caveLP);
      caveLP.connect(this.caveDroneGain);
      this.caveDroneGain.connect(this.caveMusicBus);
      caveOsc1.start();
      caveOsc2.start();
    }

    // 4. Soft Nighttime Low Atmospheric Bed
    if (this.nightMusicBus) {
      const nightOsc1 = this.ctx.createOscillator();
      nightOsc1.type = 'sine';
      nightOsc1.frequency.value = NOTE.D2;
      const nightOsc2 = this.ctx.createOscillator();
      nightOsc2.type = 'sine';
      nightOsc2.frequency.value = NOTE.A2;
      const nightLP = this.ctx.createBiquadFilter();
      nightLP.type = 'lowpass';
      nightLP.frequency.value = 260;
      this.nightDroneGain = this.ctx.createGain();
      this.nightDroneGain.gain.value = 0;

      nightOsc1.connect(nightLP);
      nightOsc2.connect(nightLP);
      nightLP.connect(this.nightDroneGain);
      this.nightDroneGain.connect(this.nightMusicBus);
      nightOsc1.start();
      nightOsc2.start();
    }

    const nowMs = performance.now();
    this.nextBirdMs = nowMs + 2500 + Math.random() * 4000;
    this.nextNightCueMs = nowMs + 8000 + Math.random() * 9000;
    this.nextCaveDripMs = nowMs + 2000 + Math.random() * 3500;
    this.nextCaveToneMs = nowMs + 6000 + Math.random() * 6000;
  }

  private startMusicScheduler() {
    if (this.schedulerTimer !== null) return;
    // Trigger one gentle opening chord shortly after unlock
    this.stepCount = 0;
    this.schedulerTimer = window.setInterval(() => {
      this.tickSoundscape();
    }, 1050);
  }

  private tickSoundscape() {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || this.masterVolume <= 0.001) {
      return;
    }

    const nowMs = performance.now();
    const step = this.stepCount++;

    // Gentle looping instrumental music per mood (quiet, warm, non-distracting)
    if (this.musicVolume > 0.01) {
      if (this.mood === 'day') {
        // Every 6 steps (~6.3s), play a serene felt-piano chord progression
        if (step % 6 === 0 && this.dayMusicBus) {
          const chordIdx = Math.floor(step / 6) % DAY_CHORDS.length;
          const chord = DAY_CHORDS[chordIdx];
          chord.forEach((freq, idx) => {
            // Soft staggered roll like a real gentle piano chord
            const delay = idx * (0.09 + Math.random() * 0.04);
            this.playFeltPianoNote(
              freq,
              3.9 + Math.random() * 0.8,
              idx === 0 ? 0.085 : 0.055,
              this.dayMusicBus!,
              delay
            );
          });
        }
        // Gentle wooden flute phrase floats above on alternating bars
        if (this.dayMusicBus && this.isPlaying && step % 2 === 1) {
          const phraseIdx = Math.floor(step / 16) % DAY_FLUTE_MELODIES.length;
          const noteIdx = Math.floor(step / 2) % 8;
          const fluteFreq = DAY_FLUTE_MELODIES[phraseIdx][noteIdx];
          if (fluteFreq > 0 && Math.random() > 0.18) {
            this.playWoodenFluteNote(fluteFreq, 1.85 + Math.random() * 0.55, 0.048, this.dayMusicBus);
          }
        }
      } else if (this.mood === 'night' && this.nightMusicBus) {
        // Sparse dark atmospheric night piano & muted low swells
        if (step % 8 === 0) {
          const chordIdx = Math.floor(step / 8) % NIGHT_CHORDS.length;
          const chord = NIGHT_CHORDS[chordIdx];
          chord.forEach((freq, idx) => {
            this.playFeltPianoNote(
              freq,
              4.6,
              idx === 0 ? 0.07 : 0.04,
              this.nightMusicBus!,
              idx * 0.24
            );
          });
        }
        if (step % 5 === 2 && Math.random() < 0.55) {
          const eerieNotes = [NOTE.D4, NOTE.E4, NOTE.F4, NOTE.A4, NOTE.Bb3];
          const n = eerieNotes[Math.floor(Math.random() * eerieNotes.length)];
          this.playFeltPianoNote(n, 3.8, 0.036, this.nightMusicBus, 0.1);
        }
      } else if (this.mood === 'cave' && this.caveMusicBus) {
        // Mysterious distant harmonic tones underground
        if (nowMs >= this.nextCaveToneMs) {
          this.nextCaveToneMs = nowMs + 11000 + Math.random() * 14000;
          const freq = CAVE_TONES[Math.floor(Math.random() * CAVE_TONES.length)];
          this.playCaveResonanceTone(freq, 5.5, 0.065, this.caveMusicBus);
        }
      }
    }

    // Natural ambience cues (only while actively playing, strictly randomized cooldowns)
    if (this.isPlaying && !this.isUnderwater && this.sfxVolume > 0.01) {
      if (this.mood === 'day' && !this.isRaining && nowMs >= this.nextBirdMs) {
        this.nextBirdMs = nowMs + 5500 + Math.random() * 7500;
        this.playBirdChirp();
      } else if (this.mood === 'night' && nowMs >= this.nextNightCueMs) {
        this.nextNightCueMs = nowMs + 14000 + Math.random() * 16000;
        this.playDistantNightAmbience();
      } else if (this.mood === 'cave' && nowMs >= this.nextCaveDripMs) {
        this.nextCaveDripMs = nowMs + 3200 + Math.random() * 5500;
        this.playCaveWaterDrip();
      }
    }
  }

  public updateAmbient(
    isRaining: boolean,
    isUnderwater: boolean,
    isPlaying: boolean,
    extra?: { isNight?: boolean; timeOfDay?: number; isUnderground?: boolean; nearWater?: boolean }
  ) {
    this.isRaining = isRaining;
    this.isUnderwater = isUnderwater;
    this.isPlaying = isPlaying;
    this.isUnderground = Boolean(extra?.isUnderground);
    this.nearWater = Boolean(extra?.nearWater);

    const nextMood: AudioMood = this.isUnderground
      ? 'cave'
      : extra?.isNight
        ? 'night'
        : 'day';
    this.mood = nextMood;

    if (!this.ctx || !this.windGain || !this.windFilter || !this.waterGain || !this.waterFilter) {
      return;
    }

    const now = this.ctx.currentTime;
    const xfade = 1.1; // Smooth ~2.5s musical crossfade feel

    // Smooth music bus crossfading
    this.dayMusicBus?.gain.setTargetAtTime(nextMood === 'day' ? (isPlaying ? 1 : 0.65) : 0, now, xfade);
    this.nightMusicBus?.gain.setTargetAtTime(nextMood === 'night' ? (isPlaying ? 1 : 0.5) : 0, now, xfade);
    this.caveMusicBus?.gain.setTargetAtTime(nextMood === 'cave' ? (isPlaying ? 1 : 0.3) : 0, now, xfade);

    // Subtle atmospheric drones
    this.caveDroneGain?.gain.setTargetAtTime(nextMood === 'cave' && isPlaying ? 0.08 : 0, now, 1.4);
    this.nightDroneGain?.gain.setTargetAtTime(nextMood === 'night' && isPlaying ? 0.055 : 0, now, 1.4);

    if (!isPlaying) {
      this.windGain.gain.setTargetAtTime(0.035, now, 0.4);
      this.windFilter.frequency.setTargetAtTime(340, now, 0.4);
      this.waterGain.gain.setTargetAtTime(0.01, now, 0.4);
      return;
    }

    if (isUnderwater) {
      this.windGain.gain.setTargetAtTime(0.11, now, 0.25);
      this.windFilter.frequency.setTargetAtTime(160, now, 0.25);
      this.waterGain.gain.setTargetAtTime(0.05, now, 0.25);
      this.waterFilter.frequency.setTargetAtTime(280, now, 0.25);
    } else if (isRaining && !this.isUnderground) {
      this.windGain.gain.setTargetAtTime(0.22, now, 0.45);
      this.windFilter.frequency.setTargetAtTime(1300, now, 0.45);
      this.waterGain.gain.setTargetAtTime(0.06, now, 0.45);
      this.waterFilter.frequency.setTargetAtTime(920, now, 0.45);
    } else if (this.isUnderground) {
      this.windGain.gain.setTargetAtTime(0.05, now, 0.6);
      this.windFilter.frequency.setTargetAtTime(210, now, 0.6);
      this.waterGain.gain.setTargetAtTime(0.008, now, 0.6);
    } else {
      // Natural outdoor gentle breeze + subtle flowing water shimmer
      const breezeMod = 360 + Math.sin(now * 0.18) * 75;
      this.windGain.gain.setTargetAtTime(nextMood === 'night' ? 0.075 : 0.06, now, 0.6);
      this.windFilter.frequency.setTargetAtTime(breezeMod, now, 0.6);
      this.waterGain.gain.setTargetAtTime(this.nearWater ? 0.12 : 0.022, now, 0.6);
      this.waterFilter.frequency.setTargetAtTime(this.nearWater ? 820 : 620, now, 0.6);
    }
  }

  // ---------- Original Instrumental Voice Generators ----------

  private playFeltPianoNote(
    freq: number,
    duration: number,
    peakGain: number,
    target: AudioNode,
    delay = 0
  ) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t0);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, t0);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(1800, freq * 3.8), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.4), t0 + duration);

    const g1 = this.ctx.createGain();
    g1.gain.value = 0.8;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.14;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peakGain, t0 + 0.045);
    env.gain.exponentialRampToValueAtTime(peakGain * 0.42, t0 + 0.45);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(filter);
    g2.connect(filter);
    filter.connect(env);
    env.connect(target);
    if (this.reverbNode) env.connect(this.reverbNode);

    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(t0 + duration + 0.05);
    osc2.stop(t0 + duration + 0.05);
  }

  private playWoodenFluteNote(
    freq: number,
    duration: number,
    peakGain: number,
    target: AudioNode
  ) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.992, t0);
    osc.frequency.linearRampToValueAtTime(freq, t0 + 0.12);

    // Subtle organic vibrato
    const vib = this.ctx.createOscillator();
    vib.type = 'sine';
    vib.frequency.value = 4.6;
    const vibGain = this.ctx.createGain();
    vibGain.gain.setValueAtTime(0, t0);
    vibGain.gain.linearRampToValueAtTime(freq * 0.006, t0 + 0.35);
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peakGain, t0 + 0.18);
    env.gain.setValueAtTime(peakGain * 0.85, t0 + duration * 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(env);

    // Tiny breathy air puff for authentic wooden flute character
    if (this.pinkNoiseBuffer) {
      const breath = this.ctx.createBufferSource();
      breath.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq * 2.1;
      bp.Q.value = 4.0;
      const bg = this.ctx.createGain();
      bg.gain.setValueAtTime(0.0001, t0);
      bg.gain.linearRampToValueAtTime(peakGain * 0.45, t0 + 0.12);
      bg.gain.exponentialRampToValueAtTime(0.0001, t0 + duration * 0.8);
      breath.connect(bp);
      bp.connect(bg);
      bg.connect(target);
      breath.start(t0);
      breath.stop(t0 + duration);
    }

    env.connect(target);
    if (this.reverbNode) env.connect(this.reverbNode);

    osc.start(t0);
    vib.start(t0);
    osc.stop(t0 + duration + 0.05);
    vib.stop(t0 + duration + 0.05);
  }

  private playCaveResonanceTone(
    freq: number,
    duration: number,
    peakGain: number,
    target: AudioNode
  ) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.96, t0 + duration);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peakGain, t0 + 1.2);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(env);
    env.connect(target);
    if (this.reverbNode) env.connect(this.reverbNode);

    osc.start(t0);
    osc.stop(t0 + duration + 0.08);
  }

  // ---------- Natural Environmental One-Shots ----------

  private playBirdChirp() {
    if (!this.ctx || !this.ambienceGain) return;
    const t0 = this.ctx.currentTime;
    const chirps = Math.random() < 0.45 ? 3 : 2;
    const baseFreq = 1950 + Math.random() * 1450;

    for (let i = 0; i < chirps; i++) {
      const start = t0 + i * (0.14 + Math.random() * 0.09);
      const dur = 0.085 + Math.random() * 0.05;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      const f1 = baseFreq * (0.94 + Math.random() * 0.14);
      const f2 = f1 * (Math.random() < 0.5 ? 1.28 : 0.82);
      osc.frequency.setValueAtTime(f1, start);
      osc.frequency.exponentialRampToValueAtTime(f2, start + dur);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.045, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(g);
      g.connect(this.ambienceGain);
      if (this.reverbNode) g.connect(this.reverbNode);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    }
  }

  private playCaveWaterDrip() {
    if (!this.ctx || !this.ambienceGain) return;
    const t0 = this.ctx.currentTime;
    const startFreq = 980 + Math.random() * 520;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, t0);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 1.65, t0 + 0.055);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.05, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);

    osc.connect(g);
    g.connect(this.ambienceGain);
    if (this.reverbNode) g.connect(this.reverbNode);
    osc.start(t0);
    osc.stop(t0 + 0.12);
  }

  private playDistantNightAmbience() {
    if (!this.ctx || !this.ambienceGain) return;
    const roll = Math.random();
    if (roll < 0.45) {
      // Soft hollow nocturnal wind-owl call
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, t0);
      osc.frequency.exponentialRampToValueAtTime(295, t0 + 0.52);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.03, t0 + 0.09);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
      osc.connect(g);
      g.connect(this.ambienceGain);
      if (this.reverbNode) g.connect(this.reverbNode);
      osc.start(t0);
      osc.stop(t0 + 0.6);
    } else if (roll < 0.78) {
      // Distant muted undead murmur
      this.playZombieGroan(0.32, true);
    } else {
      // Distant faint skeleton rattle
      this.playSkeletonRattle(0.28, true);
    }
  }

  // ---------- Low-level Filtered SFX Primitives ----------

  private playNoiseBurst(
    duration: number,
    freq: number,
    gainPeak: number,
    q = 1.2,
    delay = 0,
    sendReverb = false
  ) {
    if (!this.ctx || !this.sfxGain || this.muted || this.masterVolume <= 0 || this.sfxVolume <= 0) {
      return;
    }
    const buf = this.whiteNoiseBuffer ?? this.buildWhiteNoise(0.5);
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = Math.max(80, freq);
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.008, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    if (sendReverb && this.reverbNode) gain.connect(this.reverbNode);

    const maxStart = Math.max(0, buf.duration - duration - 0.05);
    src.start(now, Math.random() * maxStart, duration + 0.02);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    delay = 0,
    lowpassFreq?: number,
    sendReverb = false
  ) {
    if (!this.ctx || !this.sfxGain || this.muted || this.masterVolume <= 0 || this.sfxVolume <= 0) {
      return;
    }
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    const pMult = this.addonPitchMult;
    osc.frequency.setValueAtTime(Math.max(20, freqStart * pMult), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd * pMult), now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.014, duration * 0.22));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    if (lowpassFreq) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = lowpassFreq;
      osc.connect(lp);
      lp.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(this.sfxGain);
    if (sendReverb && this.reverbNode) gain.connect(this.reverbNode);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  // ---------- Original Horror/Hostile Foley ----------

  private playZombieGroan(scale = 1, distant = false) {
    if (!this.ctx || !this.sfxGain || this.muted || this.sfxVolume <= 0) return;
    const t0 = this.ctx.currentTime;
    const base = (82 + Math.random() * 20) * (distant ? 0.94 : 1);
    const dur = 0.65 + Math.random() * 0.35;

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(base, t0);
    osc1.frequency.linearRampToValueAtTime(base * 0.86, t0 + dur * 0.45);
    osc1.frequency.exponentialRampToValueAtTime(base * 0.68, t0 + dur);

    // Subtle vocal formant shaping removes harsh buzziness
    const f1 = this.ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(distant ? 240 : 320, t0);
    f1.frequency.linearRampToValueAtTime(210, t0 + dur);
    f1.Q.value = 3.2;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.11 * scale, t0 + 0.14);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc1.connect(f1);
    f1.connect(env);
    env.connect(this.sfxGain);
    if ((distant || this.isUnderground) && this.reverbNode) env.connect(this.reverbNode);

    osc1.start(t0);
    osc1.stop(t0 + dur + 0.05);

    // Raspy breath layer
    this.playNoiseBurst(dur * 0.85, distant ? 290 : 410, 0.045 * scale, 1.8, 0.05, distant || this.isUnderground);
  }

  private playSkeletonRattle(scale = 1, distant = false) {
    const jitter = 0.9 + Math.random() * 0.22;
    const echo = distant || this.isUnderground;
    const taps = 3 + (Math.random() < 0.4 ? 1 : 0);
    for (let i = 0; i < taps; i++) {
      const delay = i * (0.06 + Math.random() * 0.045);
      const freq = (1350 + i * 260) * jitter;
      this.playNoiseBurst(0.036, freq, 0.095 * scale, 3.8, delay, echo);
      this.playTone(freq * 0.42, freq * 0.24, 0.035, 'triangle', 0.045 * scale, delay, 1600, echo);
    }
  }

  // ---------- Refined Gameplay Feedback SFX ----------

  public playHit(soundGroup: string) {
    if (!this.canPlay(`hit_${soundGroup}`, 110)) return;
    const j = 0.9 + Math.random() * 0.2;
    const echo = this.isUnderground;
    switch (soundGroup) {
      case 'stone':
        this.playNoiseBurst(0.055, 760 * j, 0.12, 1.8, 0, echo);
        this.playTone(195 * j, 110 * j, 0.055, 'triangle', 0.08, 0, 620, echo);
        break;
      case 'wood':
        this.playTone(230 * j, 130 * j, 0.07, 'triangle', 0.12, 0, 560, echo);
        this.playNoiseBurst(0.05, 420 * j, 0.09, 1.4, 0, echo);
        break;
      case 'sand':
        this.playNoiseBurst(0.06, 1250 * j, 0.09, 1.3);
        break;
      case 'leaves':
        this.playNoiseBurst(0.07, 1600 * j, 0.08, 1.1);
        break;
      case 'glass':
        this.playNoiseBurst(0.05, 2100 * j, 0.09, 2.6, 0, echo);
        break;
      case 'water':
        this.playNoiseBurst(0.09, 520 * j, 0.09, 1.2);
        break;
      default:
        // Soft soil / grass thud
        this.playNoiseBurst(0.065, 360 * j, 0.1, 1.2, 0, echo);
        this.playTone(140 * j, 75 * j, 0.055, 'sine', 0.07);
        break;
    }
  }

  public playBreak(soundGroup: string) {
    if (!this.canPlay(`break_${soundGroup}`, 75)) return;
    const j = 0.92 + Math.random() * 0.16;
    const echo = this.isUnderground;
    switch (soundGroup) {
      case 'stone':
        this.playNoiseBurst(0.14, 640 * j, 0.22, 1.3, 0, echo);
        this.playNoiseBurst(0.09, 1180 * j, 0.11, 2.1, 0.03, echo);
        this.playTone(160 * j, 72 * j, 0.11, 'triangle', 0.14, 0, 500, echo);
        break;
      case 'wood':
        this.playTone(215 * j, 96 * j, 0.12, 'triangle', 0.18, 0, 480, echo);
        this.playNoiseBurst(0.12, 390 * j, 0.16, 1.2, 0.01, echo);
        break;
      case 'glass':
        this.playNoiseBurst(0.16, 2600 * j, 0.15, 2.2, 0, echo);
        this.playTone(1650 * j, 820 * j, 0.12, 'sine', 0.07, 0.01, undefined, true);
        break;
      case 'leaves':
        this.playNoiseBurst(0.14, 1500 * j, 0.13, 0.95);
        break;
      case 'sand':
        this.playNoiseBurst(0.13, 1150 * j, 0.15, 1.1);
        break;
      default:
        this.playNoiseBurst(0.13, 340 * j, 0.18, 1.0, 0, echo);
        this.playTone(130 * j, 68 * j, 0.1, 'sine', 0.11);
        break;
    }
    // Subtle soft wooden pickup tap instead of childish high chime
    this.playTone(440 * j, 520 * j, 0.055, 'sine', 0.032, 0.05);
  }

  public playPlace(soundGroup: string) {
    if (!this.canPlay('place', 65)) return;
    const j = 0.92 + Math.random() * 0.16;
    const echo = this.isUnderground;
    if (soundGroup === 'stone') {
      this.playTone(210 * j, 105 * j, 0.075, 'triangle', 0.16, 0, 560, echo);
      this.playNoiseBurst(0.06, 720 * j, 0.11, 1.6, 0, echo);
    } else if (soundGroup === 'wood') {
      this.playTone(185 * j, 98 * j, 0.085, 'triangle', 0.18, 0, 480, echo);
      this.playNoiseBurst(0.06, 440 * j, 0.1, 1.4, 0, echo);
    } else {
      this.playTone(150 * j, 82 * j, 0.075, 'sine', 0.14, 0, 420, echo);
      this.playNoiseBurst(0.07, 420 * j, 0.1, 1.2, 0, echo);
    }
  }

  public playFootstep(soundGroup: string) {
    if (!this.canPlay('step', 190)) return;
    const j = 0.9 + Math.random() * 0.2;
    const freq =
      soundGroup === 'water'
        ? 540
        : soundGroup === 'stone'
          ? 720
          : soundGroup === 'sand'
            ? 1100
            : soundGroup === 'wood'
              ? 360
              : 310;
    this.playNoiseBurst(0.055, freq * j, 0.065, 1.5, 0, this.isUnderground && soundGroup === 'stone');
  }

  public playJump() {
    if (!this.canPlay('jump', 160)) return;
    this.playNoiseBurst(0.06, 260, 0.06, 1.1);
  }

  public playHurt() {
    if (!this.canPlay('hurt', 220)) return;
    this.playNoiseBurst(0.11, 300, 0.18, 0.9);
    this.playTone(155, 68, 0.16, 'triangle', 0.16, 0, 420);
  }

  public playAttack() {
    if (!this.canPlay('attack', 140)) return;
    this.playNoiseBurst(0.085, 780, 0.14, 0.95);
    this.playTone(210, 95, 0.08, 'triangle', 0.1, 0, 520);
  }

  public playEat() {
    if (!this.canPlay('eat', 280)) return;
    this.playNoiseBurst(0.07, 680, 0.11, 1.5, 0);
    this.playNoiseBurst(0.07, 740, 0.1, 1.5, 0.12);
    this.playNoiseBurst(0.06, 620, 0.08, 1.4, 0.24);
  }

  public playCraft() {
    if (!this.canPlay('craft', 180)) return;
    this.playTone(392, 392, 0.12, 'triangle', 0.09, 0, 1100, true);
    this.playTone(493.88, 493.88, 0.18, 'triangle', 0.09, 0.07, 1100, true);
  }

  public playClick() {
    if (!this.canPlay('ui_click', 55)) return;
    this.playTone(540, 420, 0.04, 'triangle', 0.045, 0, 1400, false);
  }

  public playCreatureSound(kind: string) {
    // Strict cooldowns per species avoid repetitive overlapping noise
    const hostile =
      kind === 'zombie' ||
      kind === 'hostile' ||
      kind === 'husk' ||
      kind === 'drowned' ||
      kind === 'skeleton' ||
      kind === 'spider' ||
      kind === 'slime' ||
      kind === 'magma_cube';
    const minGap =
      kind === 'creeper_hiss' || kind === 'creeper_explode' || kind === 'tame' || kind === 'shear'
        ? 250
        : hostile
          ? 2400
          : 3400;
    if (!this.canPlay(`mob_${kind}`, minGap)) return;

    const j = 0.92 + Math.random() * 0.16;
    const echo = this.isUnderground;

    switch (kind) {
      case 'zombie':
      case 'hostile':
        this.playZombieGroan(1.0, false);
        break;
      case 'husk':
        this.playZombieGroan(0.95, false);
        this.playNoiseBurst(0.28, 480 * j, 0.07, 1.6, 0.04, echo);
        break;
      case 'drowned':
        this.playZombieGroan(0.85, false);
        this.playTone(230 * j, 360 * j, 0.11, 'sine', 0.05, 0.09, 700, echo);
        break;
      case 'skeleton':
        this.playSkeletonRattle(1.0, false);
        break;
      case 'spider':
        this.playNoiseBurst(0.055, 2200 * j, 0.07, 2.2, 0, echo);
        this.playNoiseBurst(0.05, 2600 * j, 0.06, 2.4, 0.065, echo);
        break;
      case 'creeper_hiss':
        this.playNoiseBurst(0.45, 3600, 0.18, 1.4, 0, echo);
        break;
      case 'creeper_explode':
        this.playNoiseBurst(0.55, 170, 0.34, 0.7, 0, true);
        this.playTone(98, 28, 0.45, 'triangle', 0.28, 0, 260, true);
        break;
      case 'slime':
        this.playNoiseBurst(0.11, 560 * j, 0.09, 1.5, 0, echo);
        this.playTone(180 * j, 290 * j, 0.09, 'sine', 0.06);
        break;
      case 'magma_cube':
        this.playTone(110 * j, 170 * j, 0.14, 'triangle', 0.09, 0, 420, echo);
        this.playNoiseBurst(0.12, 1300, 0.08, 1.2, 0, echo);
        break;
      // Subtle, soft natural animal voices (filtered warm tones, no harsh synth buzzes)
      case 'cow':
        this.playTone(132 * j, 96 * j, 0.48, 'triangle', 0.075, 0, 380);
        break;
      case 'sheep':
      case 'peaceful':
        this.playTone(290 * j, 250 * j, 0.24, 'sine', 0.055, 0, 680);
        break;
      case 'pig':
        this.playNoiseBurst(0.09, 320 * j, 0.065, 2.0);
        this.playTone(190 * j, 140 * j, 0.09, 'triangle', 0.05, 0, 440);
        break;
      case 'chicken':
        this.playTone(620 * j, 480 * j, 0.065, 'sine', 0.045, 0);
        break;
      case 'horse':
        this.playNoiseBurst(0.22, 650 * j, 0.06, 1.6);
        this.playTone(440 * j, 340 * j, 0.24, 'triangle', 0.055, 0.05, 920);
        break;
      case 'wolf':
        this.playTone(240 * j, 320 * j, 0.09, 'triangle', 0.075, 0, 680);
        this.playNoiseBurst(0.08, 520 * j, 0.06, 1.6, 0.03);
        break;
      case 'cat':
        this.playTone(540 * j, 460 * j, 0.19, 'sine', 0.045, 0, 1200);
        break;
      case 'fox':
        this.playTone(760 * j, 940 * j, 0.075, 'sine', 0.04);
        break;
      case 'rabbit':
        this.playNoiseBurst(0.04, 1400 * j, 0.04, 2.0);
        break;
      case 'polar_bear':
        this.playTone(86 * j, 62 * j, 0.36, 'triangle', 0.095, 0, 240);
        this.playNoiseBurst(0.22, 220, 0.08, 1.1);
        break;
      case 'panda':
        this.playNoiseBurst(0.08, 520 * j, 0.05, 1.5);
        break;
      case 'goat':
      case 'screaming_goat':
        this.playTone(360 * j, 310 * j, 0.22, 'triangle', 0.06, 0, 820);
        break;
      case 'tame':
        this.playTone(440, 554.37, 0.12, 'sine', 0.075, 0, undefined, true);
        this.playTone(554.37, 659.25, 0.16, 'sine', 0.075, 0.09, undefined, true);
        break;
      case 'shear':
        this.playNoiseBurst(0.06, 2800, 0.11, 2.4);
        break;
      case 'egg':
        this.playTone(360, 480, 0.07, 'sine', 0.055);
        break;
      default:
        break;
    }
  }

  public playFireSizzle() {
    if (!this.canPlay('sizzle', 260)) return;
    this.playNoiseBurst(0.16, 1900, 0.11, 1.2);
  }

  public playDrownBubble() {
    if (!this.canPlay('bubble', 260)) return;
    this.playTone(260, 480, 0.09, 'sine', 0.08);
  }

  public dispose() {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.ambienceRunning = false;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
