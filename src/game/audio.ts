import {
  buildCaveBedLoopPcm,
  buildDesertLoopPcm,
  buildFoleyBankPcm,
  buildForestLoopPcm,
  buildHallImpulsePcm,
  buildOceanLoopPcm,
  buildRainLoopPcm,
  buildRiverLoopPcm,
  buildSnowLoopPcm,
  buildThunderPcm,
  buildThunderStrikePcm,
  buildUnderwaterLoopPcm,
  buildWaterfallLoopPcm,
  buildWindLoopPcm,
  FoleyBankPcm,
  StereoPcm,
  ThunderStrikeVariant,
} from './audioBuffers';
import { planSynchronizedThunder } from './thunderRules';
import { BIOME_DEFS } from './biomes';
import { BiomeType } from './types';

type AudioMood = 'day' | 'night' | 'cave';
export type WaterKind = 'none' | 'river' | 'ocean' | 'waterfall';

export interface AmbientContext {
  isRaining: boolean;
  isUnderwater: boolean;
  isPlaying: boolean;
  isNight?: boolean;
  timeOfDay?: number;
  isUnderground?: boolean;
  nearWater?: boolean;
  waterKind?: WaterKind;
  biome?: BiomeType;
  skyExposure?: number;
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
};

// Warm peaceful acoustic felt-piano chord voicings (F Lydian / pastoral)
const DAY_CHORDS: number[][] = [
  [NOTE.F3, NOTE.A3, NOTE.C4, NOTE.E4],
  [NOTE.C3, NOTE.G3, NOTE.B3, NOTE.D4],
  [NOTE.D3, NOTE.A3, NOTE.C4, NOTE.E4],
  [NOTE.G2, NOTE.D3, NOTE.F3, NOTE.A3],
  [NOTE.F3, NOTE.C4, NOTE.E4, NOTE.G4],
  [NOTE.E3, NOTE.B3, NOTE.D4, NOTE.G4],
  [NOTE.D3, NOTE.F3, NOTE.A3, NOTE.C4],
  [NOTE.C3, NOTE.E3, NOTE.G3, NOTE.B3],
];

// Gentle acoustic harp motifs (0 = rest)
const DAY_HARP_MOTIFS: number[][] = [
  [NOTE.A4, 0, NOTE.C5, NOTE.B4, 0, NOTE.G4, NOTE.A4, 0],
  [NOTE.E5, 0, NOTE.D5, 0, NOTE.C5, NOTE.A4, NOTE.G4, 0],
  [NOTE.F4, NOTE.G4, NOTE.A4, 0, NOTE.C5, 0, NOTE.D5, 0],
  [NOTE.G4, 0, 0, NOTE.A4, NOTE.G4, NOTE.E4, 0, 0],
];

// Calm atmospheric nighttime piano voicings (D minor / Aeolian)
const NIGHT_CHORDS: number[][] = [
  [NOTE.D3, NOTE.A3, NOTE.F4],
  [NOTE.Bb2, NOTE.F3, NOTE.A3, NOTE.D4],
  [NOTE.G2, NOTE.D3, NOTE.Bb3],
  [NOTE.A2, NOTE.E3, NOTE.G3, NOTE.C4],
];

// Sparse deep underground tones
const CAVE_TONES: number[] = [NOTE.D2, NOTE.A2, NOTE.C3, NOTE.D3, NOTE.E3, NOTE.G3];

const MAX_SFX_VOICES = 14;

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private warmthShelf: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;

  // Mood music sub-buses
  private dayMusicBus: GainNode | null = null;
  private nightMusicBus: GainNode | null = null;
  private caveMusicBus: GainNode | null = null;

  // Pre-baked seamless stereo ambient loops & gain controls
  private windBus: GainNode | null = null;
  private forestBus: GainNode | null = null;
  private desertBus: GainNode | null = null;
  private snowBus: GainNode | null = null;
  private rainBus: GainNode | null = null;
  private riverBus: GainNode | null = null;
  private oceanBus: GainNode | null = null;
  private waterfallBus: GainNode | null = null;
  private caveBus: GainNode | null = null;
  private underwaterBus: GainNode | null = null;
  private ambientSources: AudioBufferSourceNode[] = [];
  private ambienceRunning = false;

  // Pre-baked foley AudioBuffers + synchronized thunder strike variants
  private foley = new Map<keyof FoleyBankPcm, AudioBuffer>();
  private thunderBuffer: AudioBuffer | null = null;
  private thunderVariants = new Map<ThunderStrikeVariant, AudioBuffer>();
  private activeThunderVoices = 0;
  private lastThunderStrikeMs = 0;
  private thunderTimers: number[] = [];

  // Settings (independent real-time buses)
  private masterVolume = 0.75;
  private musicVolume = 0.45;
  private sfxVolume = 0.8;
  private ambientVolume = 0.72;
  private muted = false;
  private addonPitchMult = 1.0;
  private addonReverbBoost = 0;

  // Runtime state & throttling
  private mood: AudioMood = 'day';
  private biome: BiomeType = 'Plains';
  private isPlaying = false;
  private isRaining = false;
  private isUnderwater = false;
  private isUnderground = false;
  private nearWater = false;
  private waterKind: WaterKind = 'none';
  private skyExposure = 1;
  private lastAmbientKey = '';
  private lastAmbientUpdateMs = 0;

  private activeVoices = 0;
  private schedulerTimer: number | null = null;
  private stepCount = 0;
  private nextBirdMs = 0;
  private nextCricketMs = 0;
  private nextThunderMs = 0;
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

        // 'playback' latencyHint gives Android WebView stable audio buffering with zero crackling
        try {
          this.ctx = new AudioCtx({ latencyHint: 'playback' });
        } catch {
          this.ctx = new AudioCtx();
        }

        // Clean mastering chain:
        // buses -> masterGain -> warmthShelf -> glue compressor -> safety peak limiter -> destination
        this.limiter = this.ctx.createDynamicsCompressor();
        this.limiter.threshold.value = -1.5;
        this.limiter.knee.value = 3;
        this.limiter.ratio.value = 12;
        this.limiter.attack.value = 0.002;
        this.limiter.release.value = 0.09;
        this.limiter.connect(this.ctx.destination);

        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -12;
        this.compressor.knee.value = 14;
        this.compressor.ratio.value = 2.4;
        this.compressor.attack.value = 0.01;
        this.compressor.release.value = 0.18;
        this.compressor.connect(this.limiter);

        this.warmthShelf = this.ctx.createBiquadFilter();
        this.warmthShelf.type = 'highshelf';
        this.warmthShelf.frequency.value = 8200;
        this.warmthShelf.gain.value = -1.8; // Gentle analog air roll-off prevents harshness on phone speakers
        this.warmthShelf.connect(this.compressor);

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
        this.masterGain.connect(this.warmthShelf);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.musicVolume;
        this.musicGain.connect(this.masterGain);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxVolume;
        this.sfxGain.connect(this.masterGain);

        this.ambientGain = this.ctx.createGain();
        this.ambientGain.gain.value = this.ambientVolume;
        this.ambientGain.connect(this.masterGain);

        // Warm decorrelated stereo hall reverb (zero metallic ringing, zero muddy bass)
        const sr = this.ctx.sampleRate;
        this.reverbNode = this.ctx.createConvolver();
        this.reverbNode.buffer = this.toStereoAudioBuffer(buildHallImpulsePcm(sr, 2.0));
        this.reverbGain = this.ctx.createGain();
        this.reverbGain.gain.value = 0.24 + this.addonReverbBoost;
        this.reverbNode.connect(this.reverbGain);
        this.reverbGain.connect(this.masterGain);

        // Mood music sub-buses for smooth crossfading
        this.dayMusicBus = this.ctx.createGain();
        this.dayMusicBus.gain.value = 1;
        this.dayMusicBus.connect(this.musicGain);

        this.nightMusicBus = this.ctx.createGain();
        this.nightMusicBus.gain.value = 0;
        this.nightMusicBus.connect(this.musicGain);

        this.caveMusicBus = this.ctx.createGain();
        this.caveMusicBus.gain.value = 0;
        this.caveMusicBus.connect(this.musicGain);

        // Bake foley bank & thunder once
        this.bakeBuffers();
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

  private toStereoAudioBuffer(pcm: StereoPcm): AudioBuffer {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(2, pcm.left.length, ctx.sampleRate);
    buf.getChannelData(0).set(pcm.left);
    buf.getChannelData(1).set(pcm.right);
    return buf;
  }

  private toMonoAudioBuffer(data: Float32Array): AudioBuffer {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buf.getChannelData(0).set(data);
    return buf;
  }

  private bakeBuffers() {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;
    const bank = buildFoleyBankPcm(sr);
    (Object.keys(bank) as Array<keyof FoleyBankPcm>).forEach((key) => {
      this.foley.set(key, this.toMonoAudioBuffer(bank[key]));
    });
    this.thunderBuffer = this.toStereoAudioBuffer(buildThunderPcm(sr));
    this.thunderVariants.set('close', this.toStereoAudioBuffer(buildThunderStrikePcm(sr, 'close')));
    this.thunderVariants.set('mid', this.toStereoAudioBuffer(buildThunderStrikePcm(sr, 'mid')));
    this.thunderVariants.set('distant', this.toStereoAudioBuffer(buildThunderStrikePcm(sr, 'distant')));
  }

  public setSettings(
    masterVolume: number,
    muted: boolean,
    musicVolume?: number,
    sfxVolume?: number,
    ambientVolume?: number
  ) {
    this.masterVolume = Math.max(0, Math.min(1, masterVolume));
    this.muted = muted;
    if (typeof musicVolume === 'number' && Number.isFinite(musicVolume)) {
      this.musicVolume = Math.max(0, Math.min(1, musicVolume));
    }
    if (typeof sfxVolume === 'number' && Number.isFinite(sfxVolume)) {
      this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    }
    if (typeof ambientVolume === 'number' && Number.isFinite(ambientVolume)) {
      this.ambientVolume = Math.max(0, Math.min(1, ambientVolume));
    }

    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain?.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, now, 0.04);
    this.musicGain?.gain.setTargetAtTime(this.musicVolume, now, 0.06);
    this.sfxGain?.gain.setTargetAtTime(this.sfxVolume, now, 0.04);
    this.ambientGain?.gain.setTargetAtTime(this.ambientVolume, now, 0.06);
  }

  public setAddonAudioProfile(pitchMultiplier: number, reverbBoost: number) {
    this.addonPitchMult = Math.max(0.82, Math.min(1.22, pitchMultiplier || 1));
    this.addonReverbBoost = Math.max(0, Math.min(0.24, reverbBoost || 0));
    if (this.ctx && this.reverbGain) {
      this.reverbGain.gain.setTargetAtTime(0.24 + this.addonReverbBoost, this.ctx.currentTime, 0.18);
    }
  }

  private canPlay(key: string, minGapMs: number): boolean {
    const now = performance.now();
    const last = this.lastPlayed.get(key) ?? 0;
    if (now - last < minGapMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private startLoopBed(pcm: StereoPcm, initialGain: number): GainNode {
    const ctx = this.ctx!;
    const bus = ctx.createGain();
    bus.gain.value = initialGain;
    bus.connect(this.ambientGain!);

    const src = ctx.createBufferSource();
    src.buffer = this.toStereoAudioBuffer(pcm);
    src.loop = true;
    src.connect(bus);
    src.start(ctx.currentTime + Math.random() * 0.08);
    this.ambientSources.push(src);
    return bus;
  }

  private startAmbientBeds() {
    if (!this.ctx || !this.ambientGain || this.ambienceRunning) return;
    this.ambienceRunning = true;
    const sr = this.ctx.sampleRate;

    this.windBus = this.startLoopBed(buildWindLoopPcm(sr), 0.1);
    this.forestBus = this.startLoopBed(buildForestLoopPcm(sr), 0);
    this.desertBus = this.startLoopBed(buildDesertLoopPcm(sr), 0);
    this.snowBus = this.startLoopBed(buildSnowLoopPcm(sr), 0);
    this.rainBus = this.startLoopBed(buildRainLoopPcm(sr), 0);
    this.riverBus = this.startLoopBed(buildRiverLoopPcm(sr), 0);
    this.oceanBus = this.startLoopBed(buildOceanLoopPcm(sr), 0);
    this.waterfallBus = this.startLoopBed(buildWaterfallLoopPcm(sr), 0);
    this.caveBus = this.startLoopBed(buildCaveBedLoopPcm(sr), 0);
    this.underwaterBus = this.startLoopBed(buildUnderwaterLoopPcm(sr), 0);

    const nowMs = performance.now();
    this.nextBirdMs = nowMs + 2200 + Math.random() * 3500;
    this.nextCricketMs = nowMs + 3500 + Math.random() * 4500;
    this.nextThunderMs = nowMs + 6000 + Math.random() * 8000;
    this.nextCaveDripMs = nowMs + 1800 + Math.random() * 3200;
    this.nextCaveToneMs = nowMs + 8000 + Math.random() * 8000;
    this.lastAmbientKey = '';
  }

  private startMusicScheduler() {
    if (this.schedulerTimer !== null) return;
    this.stepCount = 0;
    this.schedulerTimer = window.setInterval(() => {
      this.tickSoundscape();
    }, 1100);
  }

  private tickSoundscape() {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || this.masterVolume <= 0.001) {
      return;
    }

    const nowMs = performance.now();
    const step = this.stepCount++;

    // Gentle acoustic soundtrack (warm felt piano & soft harp, zero FM vibrato buzz)
    if (this.musicVolume > 0.01) {
      if (this.mood === 'day') {
        if (step % 6 === 0 && this.dayMusicBus) {
          const chordIdx = Math.floor(step / 6) % DAY_CHORDS.length;
          const chord = DAY_CHORDS[chordIdx];
          chord.forEach((freq, idx) => {
            const delay = idx * (0.08 + Math.random() * 0.045);
            const pan = (idx - 1.5) * 0.22;
            this.playFeltPianoNote(
              freq,
              3.8 + Math.random() * 0.7,
              idx === 0 ? 0.09 : 0.058,
              this.dayMusicBus!,
              delay,
              pan
            );
          });
        }
        if (this.dayMusicBus && this.isPlaying && step % 2 === 1) {
          const phraseIdx = Math.floor(step / 16) % DAY_HARP_MOTIFS.length;
          const noteIdx = Math.floor(step / 2) % 8;
          const freq = DAY_HARP_MOTIFS[phraseIdx][noteIdx];
          if (freq > 0 && Math.random() > 0.2) {
            this.playSoftHarpNote(freq, 2.3 + Math.random() * 0.4, 0.052, this.dayMusicBus);
          }
        }
      } else if (this.mood === 'night' && this.nightMusicBus) {
        if (step % 8 === 0) {
          const chordIdx = Math.floor(step / 8) % NIGHT_CHORDS.length;
          const chord = NIGHT_CHORDS[chordIdx];
          chord.forEach((freq, idx) => {
            this.playFeltPianoNote(
              freq,
              4.6,
              idx === 0 ? 0.075 : 0.044,
              this.nightMusicBus!,
              idx * 0.22,
              (idx - 1) * 0.25
            );
          });
        }
      } else if (this.mood === 'cave' && this.caveMusicBus) {
        if (nowMs >= this.nextCaveToneMs) {
          this.nextCaveToneMs = nowMs + 12000 + Math.random() * 14000;
          const freq = CAVE_TONES[Math.floor(Math.random() * CAVE_TONES.length)];
          this.playFeltPianoNote(freq, 5.2, 0.055, this.caveMusicBus, 0, (Math.random() - 0.5) * 0.5);
        }
      }
    }

    // Independent Ambient / Environment cues (driven strictly by ambientVolume!)
    // Note: Thunder is now triggered strictly in sync with sky lightning flashes.
    if (this.isPlaying && !this.isUnderwater && this.ambientVolume > 0.01) {

      if (this.mood === 'day' && !this.isRaining && nowMs >= this.nextBirdMs) {
        const amb = BIOME_DEFS[this.biome]?.ambience ?? 'plains';
        const isWooded =
          amb === 'forest' ||
          amb === 'dense_forest' ||
          amb === 'jungle' ||
          amb === 'plains' ||
          amb === 'river' ||
          amb === 'swamp' ||
          amb === 'savanna';
        const gap =
          amb === 'jungle' || amb === 'dense_forest'
            ? 3200
            : amb === 'forest'
              ? 4200
              : isWooded
                ? 6200
                : 12000;
        this.nextBirdMs = nowMs + gap + Math.random() * 6800;
        if (amb !== 'desert' && amb !== 'snow' && amb !== 'volcano' && amb !== 'ocean') {
          this.playSongbird();
        }
      } else if (this.mood === 'night' && !this.isRaining && nowMs >= this.nextCricketMs) {
        const amb = BIOME_DEFS[this.biome]?.ambience ?? 'plains';
        this.nextCricketMs = nowMs + 5200 + Math.random() * 6500;
        if (amb === 'snow' || amb === 'taiga' || amb === 'alpine') {
          this.playDistantOwl();
        } else if (amb !== 'volcano' && amb !== 'ocean') {
          this.playNightCrickets();
        }
      } else if (this.mood === 'cave' && nowMs >= this.nextCaveDripMs) {
        this.nextCaveDripMs = nowMs + 2800 + Math.random() * 4800;
        this.playCaveWaterDrip();
      }
    }
  }

  /**
   * Throttled ambient mixer: schedules smooth Web Audio ramps ONLY on state change
   * or every >= 250ms — completely eliminates the 60 Hz automation flood that
   * caused metallic ringing and crackling on Android WebView.
   */
  public updateAmbient(
    isRaining: boolean,
    isUnderwater: boolean,
    isPlaying: boolean,
    extra?: {
      isNight?: boolean;
      timeOfDay?: number;
      isUnderground?: boolean;
      nearWater?: boolean;
      waterKind?: WaterKind;
      biome?: BiomeType;
      skyExposure?: number;
    }
  ) {
    this.isRaining = isRaining;
    this.isUnderwater = isUnderwater;
    this.isPlaying = isPlaying;
    this.isUnderground = Boolean(extra?.isUnderground);
    this.nearWater = Boolean(extra?.nearWater);
    this.waterKind = extra?.waterKind ?? (this.nearWater ? 'river' : 'none');
    this.biome = extra?.biome ?? 'Plains';
    this.skyExposure =
      typeof extra?.skyExposure === 'number'
        ? Math.max(0, Math.min(1, extra.skyExposure))
        : this.isUnderground
          ? 0.05
          : 1;

    const nextMood: AudioMood = this.isUnderground
      ? 'cave'
      : extra?.isNight
        ? 'night'
        : 'day';
    this.mood = nextMood;

    if (!this.ctx || !this.windBus) return;

    const key = `${isPlaying ? 1 : 0}|${isRaining ? 1 : 0}|${isUnderwater ? 1 : 0}|${nextMood}|${this.biome}|${this.waterKind}|${Math.round(this.skyExposure * 4)}`;
    const nowMs = performance.now();
    if (key === this.lastAmbientKey && nowMs - this.lastAmbientUpdateMs < 400) {
      return;
    }
    this.lastAmbientKey = key;
    this.lastAmbientUpdateMs = nowMs;

    const now = this.ctx.currentTime;
    const xfade = 0.85;

    // Crossfade mood music buses smoothly
    this.dayMusicBus?.gain.setTargetAtTime(nextMood === 'day' ? (isPlaying ? 1 : 0.72) : 0, now, 1.1);
    this.nightMusicBus?.gain.setTargetAtTime(nextMood === 'night' ? (isPlaying ? 1 : 0.55) : 0, now, 1.1);
    this.caveMusicBus?.gain.setTargetAtTime(nextMood === 'cave' ? (isPlaying ? 0.85 : 0.3) : 0, now, 1.1);

    if (!isPlaying) {
      this.windBus.gain.setTargetAtTime(0.08, now, 0.5);
      this.forestBus?.gain.setTargetAtTime(0, now, 0.5);
      this.desertBus?.gain.setTargetAtTime(0, now, 0.5);
      this.snowBus?.gain.setTargetAtTime(0, now, 0.5);
      this.rainBus?.gain.setTargetAtTime(0, now, 0.5);
      this.riverBus?.gain.setTargetAtTime(0, now, 0.5);
      this.oceanBus?.gain.setTargetAtTime(0, now, 0.5);
      this.waterfallBus?.gain.setTargetAtTime(0, now, 0.5);
      this.caveBus?.gain.setTargetAtTime(0, now, 0.5);
      this.underwaterBus?.gain.setTargetAtTime(0, now, 0.5);
      return;
    }

    if (isUnderwater) {
      this.windBus.gain.setTargetAtTime(0, now, 0.25);
      this.forestBus?.gain.setTargetAtTime(0, now, 0.25);
      this.desertBus?.gain.setTargetAtTime(0, now, 0.25);
      this.snowBus?.gain.setTargetAtTime(0, now, 0.25);
      this.rainBus?.gain.setTargetAtTime(0, now, 0.25);
      this.riverBus?.gain.setTargetAtTime(0, now, 0.25);
      this.oceanBus?.gain.setTargetAtTime(0, now, 0.25);
      this.waterfallBus?.gain.setTargetAtTime(0, now, 0.25);
      this.caveBus?.gain.setTargetAtTime(0, now, 0.25);
      this.underwaterBus?.gain.setTargetAtTime(0.42, now, 0.22);
      return;
    }

    const exp = this.skyExposure;
    const isCave = nextMood === 'cave';
    const b = this.biome;

    const amb = BIOME_DEFS[b]?.ambience ?? 'plains';

    // Gentle outdoor wind + biome-specific ambient layers
    const windLevel = isCave
      ? 0.04
      : amb === 'alpine'
        ? 0.34
        : amb === 'volcano'
          ? 0.3
          : amb === 'ocean' || amb === 'beach'
            ? 0.24
            : amb === 'desert' || amb === 'savanna'
              ? 0.16
              : amb === 'snow' || amb === 'taiga'
                ? 0.2
                : amb === 'forest' || amb === 'dense_forest' || amb === 'jungle'
                  ? 0.14
                  : 0.2;
    this.windBus.gain.setTargetAtTime(
      windLevel * (isRaining ? 1.35 : 1.0) * (0.2 + 0.8 * exp),
      now,
      xfade
    );
    const forestTarget =
      !isCave && (amb === 'forest' || amb === 'dense_forest' || amb === 'jungle')
        ? 0.26 * exp
        : !isCave && (amb === 'plains' || amb === 'swamp' || amb === 'taiga')
          ? 0.09 * exp
          : 0;
    this.forestBus?.gain.setTargetAtTime(forestTarget, now, xfade);
    this.desertBus?.gain.setTargetAtTime(
      !isCave && (amb === 'desert' || amb === 'savanna' || amb === 'volcano') ? 0.26 * exp : 0,
      now,
      xfade
    );
    this.snowBus?.gain.setTargetAtTime(
      !isCave && amb === 'snow'
        ? 0.28 * exp
        : !isCave && (amb === 'alpine' || amb === 'taiga')
          ? 0.12 * exp
          : 0,
      now,
      xfade
    );

    // Rain dampens smoothly when walking under solid roofs or deep inside caves (desert/volcano suppress rain roar)
    const isDryBiome = amb === 'desert' || amb === 'volcano';
    this.rainBus?.gain.setTargetAtTime(
      isRaining && !isDryBiome ? (isCave ? 0.06 : 0.44 * (0.28 + 0.72 * exp)) : 0,
      now,
      0.55
    );

    // Natural water ambience: river / ocean / waterfall
    this.riverBus?.gain.setTargetAtTime(
      this.waterKind === 'river'
        ? 0.3
        : !isCave && (amb === 'river' || amb === 'swamp')
          ? 0.18 * exp
          : 0,
      now,
      0.65
    );
    this.oceanBus?.gain.setTargetAtTime(
      this.waterKind === 'ocean' || (!isCave && (amb === 'ocean' || amb === 'beach')) ? 0.34 : 0,
      now,
      0.75
    );
    this.waterfallBus?.gain.setTargetAtTime(this.waterKind === 'waterfall' ? 0.34 : 0, now, 0.55);

    // Deep cavernous stillness underground
    this.caveBus?.gain.setTargetAtTime(
      isCave ? 0.34 : amb === 'volcano' ? 0.2 : (1 - exp) * 0.16,
      now,
      0.85
    );
    this.underwaterBus?.gain.setTargetAtTime(0, now, 0.25);
  }

  // ---------- Clean Sample Playback Engine (Voice-Capped + Auto-Cleanup) ----------

  private playBuffer(
    buffer: AudioBuffer | undefined | null,
    opts?: {
      gain?: number;
      rate?: number;
      detuneCents?: number;
      bus?: 'sfx' | 'ambient';
      reverbSend?: number;
      pan?: number;
    }
  ) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || this.masterVolume <= 0.001) {
      return;
    }
    if (!buffer) return;
    const isAmb = opts?.bus === 'ambient';
    const targetBus = isAmb ? this.ambientGain : this.sfxGain;
    if (!targetBus) return;
    if (!isAmb && this.sfxVolume <= 0.001) return;
    if (isAmb && this.ambientVolume <= 0.001) return;
    if (this.activeVoices >= MAX_SFX_VOICES) return;

    this.activeVoices++;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const baseRate = opts?.rate ?? 1;
    src.playbackRate.value = Math.max(0.5, Math.min(1.85, baseRate * (isAmb ? 1 : this.addonPitchMult)));
    if (opts?.detuneCents) {
      src.detune.value = opts.detuneCents;
    }

    const g = this.ctx.createGain();
    g.gain.value = Math.max(0, Math.min(1.0, opts?.gain ?? 0.65));

    src.connect(g);

    if (opts?.pan && typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-0.85, Math.min(0.85, opts.pan));
      g.connect(p);
      p.connect(targetBus);
      if (opts.reverbSend && this.reverbNode) {
        const send = this.ctx.createGain();
        send.gain.value = opts.reverbSend;
        p.connect(send);
        send.connect(this.reverbNode);
      }
    } else {
      g.connect(targetBus);
      if (opts?.reverbSend && this.reverbNode) {
        const send = this.ctx.createGain();
        send.gain.value = opts.reverbSend;
        g.connect(send);
        send.connect(this.reverbNode);
      }
    }

    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try {
        src.disconnect();
        g.disconnect();
      } catch {
        // Already disposed
      }
    };

    src.start(now);
  }

  private randRate(spread = 0.08): number {
    return 1 + (Math.random() * 2 - 1) * spread;
  }

  // ---------- Clean Acoustic Musical Voices ----------

  private playFeltPianoNote(
    freq: number,
    duration: number,
    peakGain: number,
    target: AudioNode,
    delay = 0,
    pan = 0
  ) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;

    // Fundamental + soft warm 2nd harmonic (no metallic saw/triangle buzz)
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t0);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.001, t0);

    const g1 = this.ctx.createGain();
    g1.gain.value = 0.85;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.12;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(1650, freq * 3.2), t0);
    lp.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.3), t0 + duration);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peakGain, t0 + 0.035);
    env.gain.exponentialRampToValueAtTime(peakGain * 0.4, t0 + 0.45);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(lp);
    g2.connect(lp);
    lp.connect(env);

    const outNode: AudioNode =
      typeof this.ctx.createStereoPanner === 'function' ? this.ctx.createStereoPanner() : env;
    if (outNode !== env) {
      (outNode as StereoPannerNode).pan.value = Math.max(-0.75, Math.min(0.75, pan));
      env.connect(outNode);
    }
    outNode.connect(target);
    if (this.reverbNode) outNode.connect(this.reverbNode);

    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(t0 + duration + 0.06);
    osc2.stop(t0 + duration + 0.06);
    osc1.onended = () => {
      try {
        osc1.disconnect();
        osc2.disconnect();
        env.disconnect();
      } catch {}
    };
  }

  private playSoftHarpNote(freq: number, duration: number, peakGain: number, target: AudioNode) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t0);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peakGain, t0 + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(env);
    env.connect(target);
    if (this.reverbNode) env.connect(this.reverbNode);

    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
    osc.onended = () => {
      try {
        osc.disconnect();
        env.disconnect();
      } catch {}
    };
  }

  // ---------- Natural Environmental One-Shots ----------

  /**
   * Plays an original thunder strike synchronized to a visual sky lightning flash,
   * with distance-based delay, indoor muffling, and strict overlap limiting.
   */
  public playSynchronizedThunder(options?: {
    intensity?: number;
    distance?: number;
    skyExposure?: number;
  }) {
    if (this.muted || this.ambientVolume <= 0.01) return;
    this.unlock();
    if (!this.ctx || !this.ambientGain || this.isUnderwater) return;
    const nowMs = performance.now();
    if (nowMs - this.lastThunderStrikeMs < 450) return;

    const plan = planSynchronizedThunder({
      distance: options?.distance ?? Math.random(),
      intensity: options?.intensity ?? 0.8,
      skyExposure: options?.skyExposure ?? this.skyExposure,
      activeThunderVoices: this.activeThunderVoices,
      rateJitter: Math.random(),
    });
    if (!plan.shouldPlay) return;

    const buf = this.thunderVariants.get(plan.variant) ?? this.thunderBuffer;
    if (!buf) return;
    this.lastThunderStrikeMs = nowMs;

    const fire = () => {
      if (!this.ctx || !this.ambientGain || this.muted || this.isUnderwater) return;
      const ctx = this.ctx;
      const t0 = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = plan.playbackRate;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(plan.lowpassHz, t0);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(plan.gain, t0 + 0.025);
      gain.gain.setValueAtTime(plan.gain, t0 + Math.max(0.2, buf.duration / plan.playbackRate - 0.5));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + buf.duration / plan.playbackRate);

      const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
      src.connect(filter);
      if (panner) {
        panner.pan.value = (Math.random() - 0.5) * 0.75;
        filter.connect(panner);
        panner.connect(gain);
      } else {
        filter.connect(gain);
      }
      gain.connect(this.ambientGain);
      if (this.reverbNode) {
        const send = ctx.createGain();
        send.gain.value = plan.variant === 'distant' ? 0.42 : 0.24;
        gain.connect(send);
        send.connect(this.reverbNode);
      }

      this.activeThunderVoices++;
      src.onended = () => {
        this.activeThunderVoices = Math.max(0, this.activeThunderVoices - 1);
        try {
          src.disconnect();
          filter.disconnect();
          gain.disconnect();
          panner?.disconnect();
        } catch {}
      };
      src.start(t0);
    };

    const delayMs = Math.max(0, Math.round(plan.delaySeconds * 1000));
    if (delayMs <= 20) {
      fire();
    } else {
      const tid = window.setTimeout(() => {
        this.thunderTimers = this.thunderTimers.filter((id) => id !== tid);
        fire();
      }, delayMs);
      this.thunderTimers.push(tid);
    }
  }

  // ---------- V2 Weapon Combat Audio ----------

  public playBowDraw() {
    if (!this.ctx || !this.sfxGain || this.muted || this.sfxVolume <= 0.01) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, t0);
    osc.frequency.exponentialRampToValueAtTime(195, t0 + 0.16);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.045, t0 + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + 0.2);
  }

  public playCrossbowLoad() {
    if (!this.ctx || !this.sfxGain || this.muted || this.sfxVolume <= 0.01) return;
    this.playBuffer(this.foley.get('uiClick'), { gain: 0.45, rate: 0.72 });
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, t0);
    osc.frequency.exponentialRampToValueAtTime(420, t0 + 0.11);
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 950;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.06, t0 + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + 0.15);
  }

  public playCrossbowShoot() {
    this.playBuffer(this.foley.get('bowShoot'), { gain: 0.85, rate: 1.32 });
    this.playBuffer(this.foley.get('uiClick'), { gain: 0.38, rate: 1.45 });
  }

  public playTridentThrow() {
    if (!this.ctx || !this.sfxGain || this.muted || this.sfxVolume <= 0.01) return;
    this.playBuffer(this.foley.get('attackSwing'), { gain: 0.85, rate: 1.18, reverbSend: 0.22 });
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t0);
    osc.frequency.exponentialRampToValueAtTime(180, t0 + 0.22);
    g.gain.setValueAtTime(0.08, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + 0.26);
  }

  public playTridentHit() {
    this.playBuffer(this.foley.get('swordHit'), { gain: 0.9, rate: 1.18 });
    this.playBuffer(this.foley.get('anvil'), { gain: 0.28, rate: 1.55, reverbSend: 0.28 });
  }

  public playMaceSwing() {
    this.playBuffer(this.foley.get('attackSwing'), { gain: 0.92, rate: 0.62 });
  }

  public playMaceSmash(fallBonus = 1) {
    const scale = Math.min(1.4, 0.85 + fallBonus * 0.04);
    this.playBuffer(this.foley.get('anvil'), { gain: 0.72 * scale, rate: 0.56, reverbSend: 0.45 });
    this.playBuffer(this.foley.get('land'), { gain: 0.95 * scale, rate: 0.65, reverbSend: 0.3 });
    if (!this.ctx || !this.sfxGain || this.muted || this.sfxVolume <= 0.01) return;
    const t0 = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, t0);
    sub.frequency.exponentialRampToValueAtTime(34, t0 + 0.32);
    g.gain.setValueAtTime(0.26 * scale, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.36);
    sub.connect(g);
    g.connect(this.sfxGain);
    sub.start(t0);
    sub.stop(t0 + 0.38);
  }

  private playSongbird() {
    if (!this.ctx || !this.ambientGain || this.ambientVolume <= 0.01) return;
    const t0 = this.ctx.currentTime;
    const panVal = (Math.random() - 0.5) * 1.1;
    const panner =
      typeof this.ctx.createStereoPanner === 'function' ? this.ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = panVal;
      panner.connect(this.ambientGain);
      if (this.reverbNode) {
        const s = this.ctx.createGain();
        s.gain.value = 0.28;
        panner.connect(s);
        s.connect(this.reverbNode);
      }
    }
    const dest = panner ?? this.ambientGain;

    const notes = 2 + (Math.random() < 0.45 ? 1 : 0);
    const base = 1850 + Math.random() * 1150;
    for (let i = 0; i < notes; i++) {
      const st = t0 + i * (0.14 + Math.random() * 0.08);
      const dur = 0.085 + Math.random() * 0.045;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      const f1 = base * (0.94 + Math.random() * 0.12);
      const f2 = f1 * (Math.random() < 0.5 ? 1.24 : 0.82);
      osc.frequency.setValueAtTime(f1, st);
      osc.frequency.exponentialRampToValueAtTime(f2, st + dur);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.04, st + 0.016);
      g.gain.exponentialRampToValueAtTime(0.0001, st + dur);

      osc.connect(g);
      g.connect(dest);
      osc.start(st);
      osc.stop(st + dur + 0.02);
    }
  }

  private playNightCrickets() {
    if (!this.ctx || !this.ambientGain || this.ambientVolume <= 0.01) return;
    const t0 = this.ctx.currentTime;
    const f = 3350 + Math.random() * 480;
    const chirps = 3;
    for (let i = 0; i < chirps; i++) {
      const st = t0 + i * 0.14;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, st);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.012, st + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.075);
      osc.connect(g);
      g.connect(this.ambientGain);
      osc.start(st);
      osc.stop(st + 0.09);
    }
  }

  private playDistantOwl() {
    if (!this.ctx || !this.ambientGain || this.ambientVolume <= 0.01) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, t0);
    osc.frequency.exponentialRampToValueAtTime(288, t0 + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.032, t0 + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.58);
    osc.connect(g);
    g.connect(this.ambientGain);
    if (this.reverbNode) g.connect(this.reverbNode);
    osc.start(t0);
    osc.stop(t0 + 0.62);
  }

  private playCaveWaterDrip() {
    if (!this.ctx || !this.ambientGain || this.ambientVolume <= 0.01) return;
    const t0 = this.ctx.currentTime;
    const f = 860 + Math.random() * 480;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, t0);
    osc.frequency.exponentialRampToValueAtTime(f * 1.55, t0 + 0.055);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.048, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.095);
    osc.connect(g);
    g.connect(this.ambientGain);
    if (this.reverbNode) {
      const s = this.ctx.createGain();
      s.gain.value = 0.45;
      g.connect(s);
      s.connect(this.reverbNode);
    }
    osc.start(t0);
    osc.stop(t0 + 0.12);
  }

  // ---------- Clean Natural Gameplay SFX ----------

  public playHit(soundGroup: string) {
    if (!this.canPlay(`hit_${soundGroup}`, 110)) return;
    const rev = this.isUnderground ? 0.24 : 0;
    const key: keyof FoleyBankPcm =
      soundGroup === 'stone'
        ? 'hitStone'
        : soundGroup === 'wood'
          ? 'hitWood'
          : soundGroup === 'glass'
            ? 'hitGlass'
            : 'hitDirt';
    this.playBuffer(this.foley.get(key), { gain: 0.5, rate: this.randRate(0.09), reverbSend: rev });
  }

  public playBreak(soundGroup: string) {
    if (!this.canPlay(`break_${soundGroup}`, 75)) return;
    const rev = this.isUnderground ? 0.28 : 0.06;
    const key: keyof FoleyBankPcm =
      soundGroup === 'stone'
        ? 'breakStone'
        : soundGroup === 'wood'
          ? 'breakWood'
          : soundGroup === 'glass'
            ? 'breakGlass'
            : soundGroup === 'leaves'
              ? 'breakLeaves'
              : soundGroup === 'sand'
                ? 'breakSand'
                : 'breakDirt';
    this.playBuffer(this.foley.get(key), { gain: 0.66, rate: this.randRate(0.08), reverbSend: rev });
  }

  public playPlace(soundGroup: string) {
    if (!this.canPlay('place', 65)) return;
    const rev = this.isUnderground ? 0.2 : 0.04;
    const key: keyof FoleyBankPcm =
      soundGroup === 'stone'
        ? 'placeStone'
        : soundGroup === 'wood'
          ? 'placeWood'
          : soundGroup === 'glass'
            ? 'placeGlass'
            : 'placeDirt';
    this.playBuffer(this.foley.get(key), { gain: 0.62, rate: this.randRate(0.09), reverbSend: rev });
  }

  public playFootstep(soundGroup: string) {
    if (!this.canPlay('step', 195)) return;
    const rev = this.isUnderground && soundGroup === 'stone' ? 0.2 : 0;
    const key: keyof FoleyBankPcm =
      soundGroup === 'water'
        ? 'stepWater'
        : soundGroup === 'stone'
          ? 'stepStone'
          : soundGroup === 'wood'
            ? 'stepWood'
            : soundGroup === 'sand'
              ? 'stepSand'
              : soundGroup === 'snow'
                ? 'stepSnow'
                : soundGroup === 'leaves'
                  ? 'stepLeaves'
                  : 'stepGrass';
    this.playBuffer(this.foley.get(key), {
      gain: soundGroup === 'water' ? 0.5 : 0.36,
      rate: this.randRate(0.1),
      reverbSend: rev,
      pan: (Math.random() - 0.5) * 0.22,
    });
  }

  public playJump() {
    if (!this.canPlay('jump', 160)) return;
    this.playBuffer(this.foley.get('jump'), { gain: 0.34, rate: this.randRate(0.08) });
  }

  public playLand(intensity = 0.6) {
    if (!this.canPlay('land', 180)) return;
    this.playBuffer(this.foley.get('land'), {
      gain: Math.max(0.28, Math.min(0.75, intensity)),
      rate: this.randRate(0.08),
      reverbSend: this.isUnderground ? 0.18 : 0,
    });
  }

  public playHurt() {
    if (!this.canPlay('hurt', 220)) return;
    this.playBuffer(this.foley.get('hurt'), { gain: 0.72, rate: this.randRate(0.07) });
  }

  public playAttack() {
    if (!this.canPlay('attack', 140)) return;
    this.playBuffer(this.foley.get('attackSwing'), { gain: 0.52, rate: this.randRate(0.1) });
  }

  public playSwordHit() {
    if (!this.canPlay('sword_hit', 120)) return;
    this.playBuffer(this.foley.get('swordHit'), { gain: 0.68, rate: this.randRate(0.09) });
  }

  public playShieldBlock() {
    if (!this.canPlay('shield_block', 160)) return;
    this.playBuffer(this.foley.get('shieldBlock'), { gain: 0.7, rate: this.randRate(0.06) });
  }

  public playBowShoot() {
    if (!this.canPlay('bow_shoot', 160)) return;
    this.playBuffer(this.foley.get('bowShoot'), { gain: 0.62, rate: this.randRate(0.07) });
  }

  public playEquipArmor() {
    if (!this.canPlay('equip', 130)) return;
    this.playBuffer(this.foley.get('equipArmor'), { gain: 0.52, rate: this.randRate(0.08) });
  }

  public playEat() {
    if (!this.canPlay('eat', 300)) return;
    this.playBuffer(this.foley.get('eat'), { gain: 0.54, rate: this.randRate(0.07) });
  }

  public playWaterSplash() {
    if (!this.canPlay('splash', 220)) return;
    this.playBuffer(this.foley.get('waterSplash'), { gain: 0.62, rate: this.randRate(0.09) });
  }

  public playWaterPour() {
    if (!this.canPlay('pour', 180)) return;
    this.playBuffer(this.foley.get('waterPour'), { gain: 0.56, rate: this.randRate(0.08) });
  }

  public playFireSizzle() {
    if (!this.canPlay('sizzle', 260)) return;
    this.playBuffer(this.foley.get('fireSizzle'), { gain: 0.45, rate: this.randRate(0.1) });
  }

  public playDrownBubble() {
    if (!this.canPlay('bubble', 260)) return;
    this.playBuffer(this.foley.get('bubble'), { gain: 0.42, rate: this.randRate(0.14) });
  }

  public playClick() {
    if (!this.canPlay('ui_click', 55)) return;
    this.playBuffer(this.foley.get('uiClick'), { gain: 0.36, rate: this.randRate(0.04) });
  }

  public playCraft() {
    if (!this.canPlay('craft', 140)) return;
    this.playBuffer(this.foley.get('craft'), { gain: 0.5, reverbSend: 0.14 });
  }

  public playChestOpen() {
    if (!this.canPlay('chest_open', 160)) return;
    this.playBuffer(this.foley.get('chestOpen'), { gain: 0.58, rate: this.randRate(0.05), reverbSend: 0.1 });
  }

  public playChestClose() {
    if (!this.canPlay('chest_close', 160)) return;
    this.playBuffer(this.foley.get('chestClose'), { gain: 0.56, rate: this.randRate(0.05), reverbSend: 0.08 });
  }

  public playDoorOpen() {
    if (!this.canPlay('door_open', 160)) return;
    this.playBuffer(this.foley.get('doorOpen'), { gain: 0.56, rate: this.randRate(0.06), reverbSend: 0.1 });
  }

  public playDoorClose() {
    if (!this.canPlay('door_close', 160)) return;
    this.playBuffer(this.foley.get('doorClose'), { gain: 0.58, rate: this.randRate(0.06), reverbSend: 0.1 });
  }

  public playAnvil() {
    if (!this.canPlay('anvil', 160)) return;
    this.playBuffer(this.foley.get('anvil'), { gain: 0.62, rate: this.randRate(0.04), reverbSend: 0.24 });
  }

  public playGrindstone() {
    if (!this.canPlay('grindstone', 180)) return;
    this.playBuffer(this.foley.get('grindstone'), { gain: 0.54, rate: this.randRate(0.07) });
  }

  public playEnchant() {
    if (!this.canPlay('enchant', 200)) return;
    this.playBuffer(this.foley.get('enchant'), { gain: 0.56, reverbSend: 0.34 });
  }

  public playBrew() {
    if (!this.canPlay('brew', 180)) return;
    this.playBuffer(this.foley.get('brew'), { gain: 0.52, rate: this.randRate(0.08) });
  }

  public playStonecutter() {
    if (!this.canPlay('stonecutter', 140)) return;
    this.playBuffer(this.foley.get('stonecutter'), { gain: 0.52, rate: this.randRate(0.07) });
  }

  public playSmithing() {
    if (!this.canPlay('smithing', 160)) return;
    this.playBuffer(this.foley.get('smithing'), { gain: 0.6, rate: this.randRate(0.05), reverbSend: 0.18 });
  }

  public playLevelUp() {
    if (!this.canPlay('level_up', 250)) return;
    this.playBuffer(this.foley.get('levelUp'), { gain: 0.54, reverbSend: 0.28 });
  }

  public playPortalIgnite() {
    if (!this.canPlay('portal_ignite', 300)) return;
    this.playBuffer(this.foley.get('fireSizzle'), { gain: 0.58, rate: 0.78, reverbSend: 0.34 });
    this.playFormantVoice(110, 340, 0.58, 920, 0.16, 2.2);
    window.setTimeout(() => {
      this.playBuffer(this.foley.get('enchant'), { gain: 0.48, rate: 0.82, reverbSend: 0.42 });
    }, 90);
  }

  public playPortalWarp() {
    if (!this.canPlay('portal_warp', 600)) return;
    this.playFormantVoice(92, 420, 0.95, 1100, 0.18, 2.6);
    this.playBuffer(this.foley.get('enchant'), { gain: 0.52, rate: 0.68, reverbSend: 0.45 });
  }

  public playPortalHum() {
    if (!this.canPlay('portal_hum', 1400)) return;
    this.playFormantVoice(76, 98, 0.75, 290, 0.055, 2.4);
  }

  public playVoidPortalIgnite() {
    if (!this.canPlay('void_portal_ignite', 350)) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t0 = this.ctx.currentTime;
    // Deep abyssal tear + detuned cold spatial chord
    const freqs = [46, 69.2, 92.5];
    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freqs[i] * 1.35, t0);
      osc.frequency.exponentialRampToValueAtTime(freqs[i], t0 + 0.55);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.72, t0 + 1.15);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, t0);
      lp.frequency.exponentialRampToValueAtTime(180, t0 + 1.15);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.24 : 0.1, t0 + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.2);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain);
      osc.start(t0);
      osc.stop(t0 + 1.25);
    }
    this.playFormantVoice(165, 58, 0.92, 340, 0.13, 3.0);
  }

  public playVoidPortalHum() {
    if (!this.canPlay('void_portal_hum', 1450)) return;
    this.playFormantVoice(52, 44, 0.95, 195, 0.06, 3.1);
  }

  public playVoidPortalBreak() {
    if (!this.canPlay('void_portal_break', 240)) return;
    this.playFormantVoice(180, 40, 0.55, 240, 0.16, 2.5);
  }

  public playEyeThrow() {
    if (!this.canPlay('eye_throw', 120)) return;
    this.playFormantVoice(340, 760, 0.34, 1500, 0.11, 2.6);
    this.playBuffer(this.foley.get('enchant'), { gain: 0.32, rate: 1.35, reverbSend: 0.35 });
  }

  public playEyeShatter() {
    if (!this.canPlay('eye_shatter', 120)) return;
    this.playBuffer(this.foley.get('enchant'), { gain: 0.45, rate: 0.58, reverbSend: 0.38 });
    this.playFormantVoice(540, 140, 0.32, 960, 0.14, 1.8);
  }

  public playEndFrameFill(filledCount: number) {
    if (!this.canPlay('end_frame_fill', 90)) return;
    const step = Math.max(0, Math.min(12, filledCount));
    const hz = 280 + step * 34;
    this.playFormantVoice(hz, hz * 1.25, 0.28, hz * 2.5, 0.14, 3.0);
    this.playBuffer(this.foley.get('enchant'), {
      gain: 0.42,
      rate: 0.85 + step * 0.04,
      reverbSend: 0.4,
    });
  }

  public playEndPortalActivate() {
    if (!this.canPlay('end_portal_open', 600)) return;
    this.playFormantVoice(64, 196, 1.5, 620, 0.26, 2.8);
    this.playBuffer(this.foley.get('enchant'), { gain: 0.65, rate: 0.55, reverbSend: 0.65 });
    window.setTimeout(() => {
      this.playBuffer(this.foley.get('levelUp'), { gain: 0.52, rate: 0.72, reverbSend: 0.55 });
    }, 180);
  }

  public playGuardianSound(
    kind:
      | 'awaken'
      | 'roar'
      | 'step'
      | 'wingbeat'
      | 'charge'
      | 'sphere_hit'
      | 'sphere_shutdown'
      | 'attack'
      | 'hit'
      | 'stagger'
      | 'enrage'
      | 'death_start'
      | 'death_boom'
  ) {
    switch (kind) {
      case 'awaken':
        if (!this.canPlay('guardian_awaken', 1400)) return;
        this.playFormantVoice(58, 34, 1.35, 260, 0.28, 2.2);
        this.playCosmicThunderStrike(0.62);
        break;
      case 'roar':
        if (!this.canPlay('guardian_roar', 900)) return;
        this.playFormantVoice(92, 42, 0.95, 320, 0.26, 2.0);
        this.playBuffer(this.foley.get('fireSizzle'), { gain: 0.18, rate: 0.38, reverbSend: 0.55 });
        break;
      case 'step':
        if (!this.canPlay('guardian_step', 420)) return;
        this.playFormantVoice(68, 32, 0.22, 180, 0.19, 1.4);
        break;
      case 'wingbeat':
        if (!this.canPlay('guardian_wing', 520)) return;
        this.playFormantVoice(84, 48, 0.28, 280, 0.11, 1.8);
        break;
      case 'charge':
        if (!this.canPlay('guardian_charge', 600)) return;
        this.playFormantVoice(140, 420, 0.55, 860, 0.16, 2.4);
        this.playBuffer(this.foley.get('enchant'), { gain: 0.28, rate: 0.62, reverbSend: 0.5 });
        break;
      case 'sphere_hit':
        if (!this.canPlay('sphere_hit', 140)) return;
        this.playFormantVoice(720, 420, 0.2, 1650, 0.16, 2.5);
        this.playBuffer(this.foley.get('enchant'), { gain: 0.22, rate: 1.45, reverbSend: 0.45 });
        break;
      case 'sphere_shutdown':
        if (!this.canPlay('sphere_shutdown', 160)) return;
        // Cosmic eye-energy implosion: rising harmonic crystal lock -> deep abyssal collapse -> glass shimmer
        this.playFormantVoice(240, 1280, 0.22, 1950, 0.2, 3.0);
        this.playFormantVoice(880, 62, 0.85, 1480, 0.28, 2.2);
        this.playBuffer(this.foley.get('enchant'), { gain: 0.36, rate: 0.72, reverbSend: 0.65 });
        this.playBuffer(this.foley.get('explode'), { gain: 0.34, rate: 1.18, reverbSend: 0.55 });
        break;
      case 'attack':
        if (!this.canPlay('guardian_attack', 380)) return;
        this.playFormantVoice(165, 58, 0.38, 490, 0.22, 1.9);
        this.playBuffer(this.foley.get('explode'), { gain: 0.26, rate: 0.72, reverbSend: 0.4 });
        break;
      case 'hit':
        if (!this.canPlay('guardian_hit', 130)) return;
        this.playFormantVoice(215, 92, 0.24, 490, 0.17, 2.0);
        break;
      case 'stagger':
        if (!this.canPlay('guardian_stagger', 700)) return;
        this.playFormantVoice(190, 62, 0.72, 420, 0.22, 2.2);
        break;
      case 'enrage':
        if (!this.canPlay('guardian_enrage', 1100)) return;
        this.playFormantVoice(82, 240, 0.85, 680, 0.25, 2.5);
        this.playCosmicThunderStrike(0.7);
        break;
      case 'death_start':
        this.playFormantVoice(110, 360, 2.1, 780, 0.26, 2.6);
        this.playBuffer(this.foley.get('enchant'), { gain: 0.62, rate: 0.46, reverbSend: 0.7 });
        this.playCosmicThunderStrike(0.75);
        break;
      case 'death_boom':
        if (!this.canPlay('guardian_boom', 120)) return;
        this.playFormantVoice(160, 44, 0.42, 440, 0.22, 1.7);
        break;
    }
  }

  public playDragonSound(kind: 'roar' | 'hit' | 'crystal_break' | 'death_start' | 'death_boom') {
    if (kind === 'crystal_break') {
      this.playGuardianSound('sphere_shutdown');
    } else {
      this.playGuardianSound(kind);
    }
  }

  public playCosmicThunderStrike(intensity = 1.0) {
    const gScale = this.getCinematicGainScale();
    if (!this.ctx || !this.sfxGain || gScale <= 0.01) return;
    const amp = Math.max(0.15, Math.min(1.25, intensity)) * gScale;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;

    // 1. Sharp electrical crack transient (high-passed short noise burst)
    const crackLen = Math.floor(ctx.sampleRate * 0.26);
    const crackBuf = ctx.createBuffer(1, crackLen, ctx.sampleRate);
    const crackData = crackBuf.getChannelData(0);
    for (let i = 0; i < crackLen; i++) {
      const env = Math.pow(1 - i / crackLen, 2.1);
      crackData[i] = (Math.random() * 2 - 1) * env;
    }
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = crackBuf;
    const crackBp = ctx.createBiquadFilter();
    crackBp.type = 'bandpass';
    crackBp.frequency.setValueAtTime(1950, t0);
    crackBp.frequency.exponentialRampToValueAtTime(420, t0 + 0.24);
    crackBp.Q.value = 1.1;
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.38 * amp, t0);
    crackGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
    crackSrc.connect(crackBp);
    crackBp.connect(crackGain);
    crackGain.connect(this.sfxGain);
    crackSrc.start(t0);

    // 2. Deep cosmic thunder rumble (low-passed rolling noise + sub drop)
    const rumbleLen = Math.floor(ctx.sampleRate * 1.45);
    const rumbleBuf = ctx.createBuffer(1, rumbleLen, ctx.sampleRate);
    const rumbleData = rumbleBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < rumbleLen; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.045 * white) / 1.045;
      const env = i < 900 ? i / 900 : Math.pow(1 - (i - 900) / (rumbleLen - 900), 1.45);
      rumbleData[i] = last * 3.6 * env;
    }
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = rumbleBuf;
    const rumbleLp = ctx.createBiquadFilter();
    rumbleLp.type = 'lowpass';
    rumbleLp.frequency.setValueAtTime(240, t0);
    rumbleLp.frequency.exponentialRampToValueAtTime(72, t0 + 1.35);
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.45 * amp, t0);
    rumbleGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.42);
    rumbleSrc.connect(rumbleLp);
    rumbleLp.connect(rumbleGain);
    rumbleGain.connect(this.sfxGain);
    if (this.reverbNode) {
      const send = ctx.createGain();
      send.gain.value = 0.42;
      rumbleGain.connect(send);
      send.connect(this.reverbNode);
    }
    rumbleSrc.start(t0);

    // 3. Resonant violet sub-harmonic drop
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(92, t0);
    sub.frequency.exponentialRampToValueAtTime(32, t0 + 0.65);
    subGain.gain.setValueAtTime(0.24 * amp, t0);
    subGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.72);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(t0);
    sub.stop(t0 + 0.75);
  }

  private cinematicVolume = 0.85;

  public setCinematicVolume(vol: number) {
    this.cinematicVolume = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.85));
  }

  private getCinematicGainScale(): number {
    if (!this.ctx || !this.sfxGain || this.muted) return 0;
    return this.cinematicVolume * 0.9;
  }

  public playCinematicBuildup(toDim: 'overworld' | 'inferno' | 'void' | 'end') {
    const gScale = this.getCinematicGainScale();
    if (!this.ctx || !this.sfxGain || gScale <= 0.01) return;
    if (toDim === 'end') {
      // Cosmic Thunderfall entry shockwave & initial lightning burst (End only)
      this.playCosmicThunderStrike(0.95);
    }
    if (toDim === 'void') {
      // ABYSSAL DESCENT: Deep darkening sub-bass breath only — zero thunder, zero fire!
      const t0 = this.ctx.currentTime;
      const sub = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(72, t0);
      sub.frequency.exponentialRampToValueAtTime(34, t0 + 1.45);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.18 * gScale, t0 + 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.55);
      sub.connect(g);
      g.connect(this.sfxGain);
      sub.start(t0);
      sub.stop(t0 + 1.6);
      return;
    }
    if (toDim === 'inferno') {
      // Inferno Passage: Warm volcanic pressure surge + ember crackle
      this.playBuffer(this.foley.get('fireSizzle'), { gain: 0.52 * gScale, rate: 0.72, reverbSend: 0.35 });
      const t0 = this.ctx.currentTime;
      const roar = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      roar.type = 'sawtooth';
      roar.frequency.setValueAtTime(55, t0);
      roar.frequency.exponentialRampToValueAtTime(118, t0 + 1.1);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(190, t0);
      filt.frequency.exponentialRampToValueAtTime(640, t0 + 1.1);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.15 * gScale, t0 + 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.25);
      roar.connect(filt);
      filt.connect(g);
      g.connect(this.sfxGain);
      roar.start(t0);
      roar.stop(t0 + 1.3);
      return;
    }
    const t0 = this.ctx.currentTime;
    const base = toDim === 'end' ? 50 : 78;
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    oscA.type = 'sawtooth';
    oscB.type = 'triangle';
    oscA.frequency.setValueAtTime(base, t0);
    oscA.frequency.exponentialRampToValueAtTime(base * 2.8, t0 + 1.05);
    oscB.frequency.setValueAtTime(base * 1.5, t0);
    oscB.frequency.exponentialRampToValueAtTime(base * 4.2, t0 + 1.05);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(180, t0);
    filt.frequency.exponentialRampToValueAtTime(2200, t0 + 1.05);
    filt.Q.value = 3.0;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(0.16 * gScale, t0 + 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.18);
    oscA.connect(filt);
    oscB.connect(filt);
    filt.connect(gain);
    gain.connect(this.sfxGain);
    oscA.start(t0);
    oscB.start(t0);
    oscA.stop(t0 + 1.22);
    oscB.stop(t0 + 1.22);
    this.playBuffer(this.foley.get('enchant'), { gain: 0.44 * gScale, rate: 0.65, reverbSend: 0.55 });
  }

  public startCinematicFlightLoop(toDim: 'overworld' | 'inferno' | 'void' | 'end'): {
    update: (speed01: number, progress: number) => void;
    stop: () => void;
  } {
    if (toDim === 'void') {
      return this.startAbyssalDescentAudio();
    }
    if (toDim === 'inferno') {
      return this.startInfernoPassageAudio();
    }
    const gScale = this.getCinematicGainScale();
    if (!this.ctx || !this.sfxGain || gScale <= 0.01) {
      return { update: () => {}, stop: () => {} };
    }
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    // Procedural filtered noise slipstream for high-speed flight
    const bufSize = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(260, t0);
    band.Q.value = 1.4;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, t0);

    // Evolving harmonic cosmic drone
    const padA = ctx.createOscillator();
    const padB = ctx.createOscillator();
    const padFilt = ctx.createBiquadFilter();
    const padGain = ctx.createGain();
    padA.type = 'triangle';
    padB.type = 'sine';
    const rootHz = toDim === 'end' ? 55.0 : 82.41; // A1 / E2
    padA.frequency.setValueAtTime(rootHz, t0);
    padB.frequency.setValueAtTime(rootHz * 1.498, t0);
    padFilt.type = 'lowpass';
    padFilt.frequency.setValueAtTime(360, t0);
    padGain.gain.setValueAtTime(0.0001, t0);

    noise.connect(band);
    band.connect(noiseGain);
    noiseGain.connect(this.sfxGain);

    padA.connect(padFilt);
    padB.connect(padFilt);
    padFilt.connect(padGain);
    padGain.connect(this.sfxGain);

    noise.start(t0);
    padA.start(t0);
    padB.start(t0);

    let stopped = false;
    return {
      update: (speed01: number, progress: number) => {
        if (stopped || !this.ctx) return;
        const now = this.ctx.currentTime;
        const s = Math.max(0, Math.min(1, speed01));
        const p = Math.max(0, Math.min(1, progress));
        const fade = p < 0.08 ? p / 0.08 : p > 0.9 ? Math.max(0, (1 - p) / 0.1) : 1;
        band.frequency.setTargetAtTime(220 + s * 1450, now, 0.08);
        noiseGain.gain.setTargetAtTime((0.025 + s * 0.115) * gScale * fade, now, 0.08);
        padFilt.frequency.setTargetAtTime(280 + s * 980, now, 0.12);
        padA.frequency.setTargetAtTime(rootHz * (1 + s * 0.25), now, 0.15);
        padB.frequency.setTargetAtTime(rootHz * 1.498 * (1 + s * 0.34), now, 0.15);
        padGain.gain.setTargetAtTime((0.04 + s * 0.095) * gScale * fade, now, 0.12);
      },
      stop: () => {
        if (stopped) return;
        stopped = true;
        try {
          const now = ctx.currentTime;
          noiseGain.gain.setTargetAtTime(0.0001, now, 0.08);
          padGain.gain.setTargetAtTime(0.0001, now, 0.08);
          window.setTimeout(() => {
            try {
              noise.stop();
              padA.stop();
              padB.stop();
              noise.disconnect();
              padA.disconnect();
              padB.disconnect();
            } catch {
              // Ignore already stopped
            }
          }, 340);
        } catch {
          // Ignore
        }
      },
    };
  }

  /**
   * Independent Inferno Passage audio bed:
   * Deep volcanic roar, hot air draft, and subtle rising thermal pulse.
   */
  public startInfernoPassageAudio(): {
    update: (speed01: number, progress: number) => void;
    stop: () => void;
  } {
    const gScale = this.getCinematicGainScale();
    if (!this.ctx || !this.sfxGain || gScale <= 0.01) {
      return { update: () => {}, stop: () => {} };
    }
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const bufSize = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufSize; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.04 * w) / 1.04;
      data[i] = last * 3.0;
    }
    const roarSrc = ctx.createBufferSource();
    roarSrc.buffer = noiseBuf;
    roarSrc.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220, t0);
    lp.Q.value = 1.8;

    const roarGain = ctx.createGain();
    roarGain.gain.setValueAtTime(0.0001, t0);

    const drone = ctx.createOscillator();
    drone.type = 'sawtooth';
    drone.frequency.setValueAtTime(49.0, t0);
    const droneFilt = ctx.createBiquadFilter();
    droneFilt.type = 'lowpass';
    droneFilt.frequency.setValueAtTime(160, t0);
    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.0001, t0);

    roarSrc.connect(lp);
    lp.connect(roarGain);
    roarGain.connect(this.sfxGain);

    drone.connect(droneFilt);
    droneFilt.connect(droneGain);
    droneGain.connect(this.sfxGain);

    roarSrc.start(t0);
    drone.start(t0);

    let stopped = false;
    let lastCrackle = 0;
    return {
      update: (speed01: number, progress: number) => {
        if (stopped || !this.ctx) return;
        const now = this.ctx.currentTime;
        const fade = progress < 0.08 ? progress / 0.08 : progress > 0.9 ? Math.max(0, (1 - progress) / 0.1) : 1;
        lp.frequency.setTargetAtTime(180 + speed01 * 560, now, 0.12);
        roarGain.gain.setTargetAtTime((0.12 + speed01 * 0.24) * gScale * fade, now, 0.12);
        drone.frequency.setTargetAtTime(49 + speed01 * 18, now, 0.18);
        droneFilt.frequency.setTargetAtTime(140 + speed01 * 240, now, 0.15);
        droneGain.gain.setTargetAtTime((0.03 + speed01 * 0.055) * gScale * fade, now, 0.15);
        if (progress - lastCrackle > 0.14 && progress < 0.85 && Math.random() < 0.22) {
          lastCrackle = progress;
          this.playBuffer(this.foley.get('fireSizzle'), {
            gain: (0.14 + Math.random() * 0.12) * gScale,
            rate: 0.9 + Math.random() * 0.55,
          });
        }
      },
      stop: () => {
        if (stopped) return;
        stopped = true;
        try {
          const now = ctx.currentTime;
          roarGain.gain.setTargetAtTime(0.0001, now, 0.09);
          droneGain.gain.setTargetAtTime(0.0001, now, 0.09);
          window.setTimeout(() => {
            try {
              roarSrc.stop();
              drone.stop();
              roarSrc.disconnect();
              drone.disconnect();
            } catch {}
          }, 360);
        } catch {}
      },
    };
  }

  /**
   * BLOCKVERSE V2 — VOID DOMAIN TRANSFORMATION Audio Engine.
   * Layered sub-bass gravitational rumble, stereo accelerating ring resonance,
   * relativistic cosmic tunnel whoosh, horizon warp boom, and reveal bloom.
   * Respects cinematicVolume and muted; leaves Inferno & End audio untouched.
   */
  public playVoidDomainBuildup(direction: 'enter' | 'exit' = 'enter') {
    const gScale = this.getCinematicGainScale();
    if (!this.ctx || !this.sfxGain || gScale <= 0.01) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;

    // 1. Sub-bass gravitational pull drop
    const sub = ctx.createOscillator();
    const subG = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(direction === 'enter' ? 92 : 68, t0);
    sub.frequency.exponentialRampToValueAtTime(direction === 'enter' ? 32 : 42, t0 + 1.75);
    subG.gain.setValueAtTime(0.0001, t0);
    subG.gain.linearRampToValueAtTime(0.22 * gScale, t0 + 0.42);
    subG.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.85);
    sub.connect(subG);
    subG.connect(this.sfxGain);
    sub.start(t0);
    sub.stop(t0 + 1.9);

    // 2. Crystalline Domain gather chord
    const notes = direction === 'enter' ? [146.83, 220.0, 293.66, 440.0] : [220.0, 293.66, 392.0];
    notes.forEach((hz, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      const st = t0 + i * 0.11;
      osc.frequency.setValueAtTime(hz * 0.88, st);
      osc.frequency.exponentialRampToValueAtTime(hz, st + 1.25);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.042 * gScale, st + 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 1.65);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(st);
      osc.stop(st + 1.7);
    });
  }

  public playVoidHorizonBoom(direction: 'enter' | 'exit' = 'enter') {
    const gScale = this.getCinematicGainScale();
    if (!this.ctx || !this.sfxGain || gScale <= 0.01) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;

    // Punchy relativistic event-horizon crossing bass implosion
    const boom = ctx.createOscillator();
    const boomG = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(direction === 'enter' ? 140 : 120, t0);
    boom.frequency.exponentialRampToValueAtTime(28, t0 + 1.05);
    boomG.gain.setValueAtTime(0.0001, t0);
    boomG.gain.linearRampToValueAtTime(0.32 * gScale, t0 + 0.045);
    boomG.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.2);
    boom.connect(boomG);
    boomG.connect(this.sfxGain);
    boom.start(t0);
    boom.stop(t0 + 1.25);

    // Brief filtered electric distortion snap
    const bufLen = Math.floor(ctx.sampleRate * 0.48);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, t0);
    bp.frequency.exponentialRampToValueAtTime(280, t0 + 0.45);
    bp.Q.value = 2.2;
    const nG = ctx.createGain();
    nG.gain.setValueAtTime(0.14 * gScale, t0);
    nG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.48);
    src.connect(bp);
    bp.connect(nG);
    nG.connect(this.sfxGain);
    src.start(t0);
    src.stop(t0 + 0.5);

    // Glassy harmonic ring ripple
    const chime = ctx.createOscillator();
    const chG = ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(direction === 'enter' ? 587.33 : 523.25, t0);
    chime.frequency.exponentialRampToValueAtTime(direction === 'enter' ? 293.66 : 392.0, t0 + 1.15);
    chG.gain.setValueAtTime(0.0001, t0);
    chG.gain.linearRampToValueAtTime(0.065 * gScale, t0 + 0.03);
    chG.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.25);
    chime.connect(chG);
    chG.connect(this.sfxGain);
    chime.start(t0);
    chime.stop(t0 + 1.3);
  }

  public playVoidDomainReveal(direction: 'enter' | 'exit' = 'enter') {
    const gScale = this.getCinematicGainScale();
    if (!this.ctx || !this.sfxGain || gScale <= 0.01) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const notes =
      direction === 'enter'
        ? [73.42, 110.0, 220.0, 329.63, 440.0] // Deep celestial Void bloom
        : [130.81, 196.0, 261.63, 392.0]; // Open returning Overworld bloom
    notes.forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      const st = t0 + idx * 0.06;
      osc.frequency.setValueAtTime(hz, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime((idx === 0 ? 0.14 : 0.052) * gScale, st + 0.28);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 1.9);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(st);
      osc.stop(st + 1.95);
    });
  }

  public startVoidDomainAudio(direction: 'enter' | 'exit' = 'enter'): {
    update: (speed01: number, progress: number) => void;
    stop: () => void;
  } {
    const gScale = this.getCinematicGainScale();
    if (!this.ctx || !this.sfxGain || gScale <= 0.01) {
      return { update: () => {}, stop: () => {} };
    }
    const ctx = this.ctx;
    const t0 = ctx.currentTime;

    // 1. Sub-bass gravitational engine
    const subA = ctx.createOscillator();
    const subB = ctx.createOscillator();
    subA.type = 'sine';
    subB.type = 'triangle';
    subA.frequency.setValueAtTime(56, t0);
    subB.frequency.setValueAtTime(57.2, t0);

    const subFilt = ctx.createBiquadFilter();
    subFilt.type = 'lowpass';
    subFilt.frequency.setValueAtTime(140, t0);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.0001, t0);

    // 2. Stereo swirling ring resonance
    const sweepL = ctx.createOscillator();
    const sweepR = ctx.createOscillator();
    sweepL.type = 'sine';
    sweepR.type = 'sine';
    sweepL.frequency.setValueAtTime(direction === 'enter' ? 196 : 262, t0);
    sweepR.frequency.setValueAtTime(direction === 'enter' ? 201 : 266, t0);

    const sweepGain = ctx.createGain();
    sweepGain.gain.setValueAtTime(0.0001, t0);

    const panL = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    const panR = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;

    // 3. Relativistic cosmic tunnel slipstream noise
    const nBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nData = nBuf.getChannelData(0);
    for (let i = 0; i < nData.length; i++) nData[i] = Math.random() * 2 - 1;
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = nBuf;
    nSrc.loop = true;

    const nFilt = ctx.createBiquadFilter();
    nFilt.type = 'bandpass';
    nFilt.frequency.setValueAtTime(280, t0);
    nFilt.Q.value = 1.6;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, t0);

    subA.connect(subFilt);
    subB.connect(subFilt);
    subFilt.connect(subGain);
    subGain.connect(this.sfxGain);

    if (panL && panR) {
      panL.pan.value = -0.72;
      panR.pan.value = 0.72;
      sweepL.connect(panL);
      sweepR.connect(panR);
      panL.connect(sweepGain);
      panR.connect(sweepGain);
    } else {
      sweepL.connect(sweepGain);
      sweepR.connect(sweepGain);
    }
    sweepGain.connect(this.sfxGain);

    nSrc.connect(nFilt);
    nFilt.connect(nGain);
    nGain.connect(this.sfxGain);

    subA.start(t0);
    subB.start(t0);
    sweepL.start(t0);
    sweepR.start(t0);
    nSrc.start(t0);

    let stopped = false;
    return {
      update: (speed01: number, progress: number) => {
        if (stopped || !this.ctx) return;
        const now = this.ctx.currentTime;
        const p = Math.max(0, Math.min(1, progress));
        const fade = p < 0.08 ? p / 0.08 : p > 0.92 ? Math.max(0, (1 - p) / 0.08) : 1;
        const surge = Math.max(0, Math.min(1, speed01));

        const subHz = direction === 'enter' ? 62 - surge * 24 : 44 + surge * 18;
        subA.frequency.setTargetAtTime(subHz, now, 0.14);
        subB.frequency.setTargetAtTime(subHz + 1.1 + Math.sin(p * 18) * 0.7, now, 0.14);
        subFilt.frequency.setTargetAtTime(120 + surge * 220, now, 0.14);
        subGain.gain.setTargetAtTime((0.08 + surge * 0.15) * gScale * fade, now, 0.14);

        const sweepHz =
          direction === 'enter'
            ? 185 + surge * 260 * (p < 0.65 ? 1 : 0.72)
            : 280 - (1 - surge) * 90 + Math.sin(p * Math.PI) * 140;
        sweepL.frequency.setTargetAtTime(sweepHz, now, 0.14);
        sweepR.frequency.setTargetAtTime(sweepHz * (1.022 + surge * 0.014), now, 0.14);
        sweepGain.gain.setTargetAtTime((0.018 + surge * 0.044) * gScale * fade, now, 0.14);

        nFilt.frequency.setTargetAtTime(220 + surge * 1450, now, 0.12);
        nGain.gain.setTargetAtTime((0.015 + surge * 0.095) * gScale * fade, now, 0.14);
      },
      stop: () => {
        if (stopped) return;
        stopped = true;
        try {
          const now = ctx.currentTime;
          subGain.gain.setTargetAtTime(0.0001, now, 0.1);
          sweepGain.gain.setTargetAtTime(0.0001, now, 0.1);
          nGain.gain.setTargetAtTime(0.0001, now, 0.1);
          window.setTimeout(() => {
            try {
              subA.stop();
              subB.stop();
              sweepL.stop();
              sweepR.stop();
              nSrc.stop();
              subA.disconnect();
              subB.disconnect();
              sweepL.disconnect();
              sweepR.disconnect();
              nSrc.disconnect();
            } catch {}
          }, 420);
        } catch {}
      },
    };
  }

  public startAbyssalDescentAudio(): {
    update: (speed01: number, progress: number) => void;
    stop: () => void;
  } {
    return this.startVoidDomainAudio('enter');
  }

  public playCinematicSymbolChime(toDim: 'overworld' | 'inferno' | 'void' | 'end') {
    const gScale = this.getCinematicGainScale();
    if (!this.ctx || !this.sfxGain || gScale <= 0.01) return;
    if (toDim === 'void') {
      // Crystalline harmonic surge pulse synced with Void ring acceleration
      const t0 = this.ctx.currentTime;
      [146.83, 293.66].forEach((hz, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        const st = t0 + idx * 0.05;
        osc.frequency.setValueAtTime(hz, st);
        osc.frequency.exponentialRampToValueAtTime(hz * 1.18, st + 0.72);
        gain.gain.setValueAtTime(0.0001, st);
        gain.gain.linearRampToValueAtTime(0.052 * gScale, st + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.0001, st + 0.8);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(st);
        osc.stop(st + 0.84);
      });
      return;
    }
    const t0 = this.ctx.currentTime;
    const notes =
      toDim === 'inferno'
        ? [196.0, 246.94, 293.66]
        : toDim === 'end'
          ? [220.0, 329.63, 440.0]
          : [392.0, 523.25, 659.25];
    notes.forEach((hz, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const st = t0 + i * 0.06;
      osc.frequency.setValueAtTime(hz, st);
      gain.gain.setValueAtTime(0.0001, st);
      gain.gain.linearRampToValueAtTime(0.045 * gScale, st + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, st + 0.65);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(st);
      osc.stop(st + 0.68);
    });
  }

  public playCinematicMaterialise(toDim: 'overworld' | 'inferno' | 'void' | 'end') {
    const gScale = this.getCinematicGainScale();
    if (!this.ctx || !this.sfxGain || gScale <= 0.01) return;
    const t0 = this.ctx.currentTime;
    if (toDim === 'void') {
      this.playVoidDomainReveal('enter');
      return;
    }
    // Tectonic swell as destination terrain assembles ahead
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const f0 = toDim === 'inferno' ? 48 : toDim === 'end' ? 42 : 64;
    osc.frequency.setValueAtTime(f0, t0);
    osc.frequency.exponentialRampToValueAtTime(f0 * 2.1, t0 + 1.35);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(420, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(0.18 * gScale, t0 + 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.55);
    osc.connect(filt);
    filt.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + 1.6);
    if (toDim === 'inferno') {
      this.playBuffer(this.foley.get('fireSizzle'), { gain: 0.45 * gScale, rate: 0.65, reverbSend: 0.4 });
    } else {
      this.playBuffer(this.foley.get('enchant'), { gain: 0.48 * gScale, rate: 0.78, reverbSend: 0.6 });
    }
  }

  public playCinematicArrival(toDim: 'overworld' | 'inferno' | 'void' | 'end') {
    const gScale = this.getCinematicGainScale();
    if (!this.ctx || !this.sfxGain || gScale <= 0.01) return;
    if (toDim === 'end') {
      this.playCosmicThunderStrike(1.15);
    }
    if (toDim === 'void') {
      // Expansive cosmic Void landing chord
      const t0 = this.ctx.currentTime;
      [65.41, 98.0, 146.83, 220.0].forEach((hz, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        const st = t0 + idx * 0.045;
        osc.frequency.setValueAtTime(hz, st);
        osc.frequency.exponentialRampToValueAtTime(hz * 0.92, st + 1.65);
        gain.gain.setValueAtTime(0.0001, st);
        gain.gain.linearRampToValueAtTime(0.058 * gScale, st + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0001, st + 1.7);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(st);
        osc.stop(st + 1.75);
      });
      return;
    }
    const chord =
      toDim === 'inferno'
        ? [110.0, 164.81, 220.0, 293.66] // Warm volcanic brassy resonance
        : toDim === 'end'
          ? [110.0, 164.81, 220.0, 329.63] // Deep mysterious A minor
          : [196.0, 246.94, 293.66, 392.0]; // Open serene G major
    const t0 = this.ctx.currentTime;
    chord.forEach((hz, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      const st = t0 + idx * 0.04;
      osc.frequency.setValueAtTime(hz, st);
      gain.gain.setValueAtTime(0.0001, st);
      gain.gain.linearRampToValueAtTime(0.055 * gScale, st + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, st + 1.3);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(st);
      osc.stop(st + 1.35);
    });
  }

  // ---------- Natural Formant-Smoothed Animal & Creature Voices ----------

  private playFormantVoice(
    fStart: number,
    fEnd: number,
    dur: number,
    formantHz: number,
    peakGain: number,
    softness = 2.0
  ) {
    if (!this.ctx || !this.sfxGain || this.muted || this.sfxVolume <= 0.001) return;
    if (this.activeVoices >= MAX_SFX_VOICES) return;
    this.activeVoices++;

    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle'; // Smooth warm waveform, zero harsh sawtooth buzz
    osc.frequency.setValueAtTime(fStart * this.addonPitchMult, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd * this.addonPitchMult), t0 + dur);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'lowpass';
    bp.frequency.setValueAtTime(Math.max(180, formantHz), t0);
    bp.Q.value = softness;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.045, dur * 0.24));
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(bp);
    bp.connect(env);
    env.connect(this.sfxGain);
    if (this.isUnderground && this.reverbNode) {
      const s = this.ctx.createGain();
      s.gain.value = 0.22;
      env.connect(s);
      s.connect(this.reverbNode);
    }

    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try {
        osc.disconnect();
        bp.disconnect();
        env.disconnect();
      } catch {}
    };
    osc.start(t0);
    osc.stop(t0 + dur + 0.04);
  }

  public playCreatureSound(kind: string) {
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
        ? 260
        : hostile
          ? 2400
          : 3400;
    if (!this.canPlay(`mob_${kind}`, minGap)) return;

    const j = 0.93 + Math.random() * 0.14;
    switch (kind) {
      case 'zombie':
      case 'hostile':
        this.playFormantVoice(92 * j, 64 * j, 0.56, 360, 0.16, 1.8);
        break;
      case 'husk':
        this.playFormantVoice(84 * j, 58 * j, 0.62, 320, 0.15, 1.6);
        break;
      case 'drowned':
        this.playFormantVoice(108 * j, 74 * j, 0.54, 420, 0.14, 1.8);
        this.playBuffer(this.foley.get('bubble'), { gain: 0.22, rate: 0.85 * j });
        break;
      case 'skeleton':
        this.playBuffer(this.foley.get('hitStone'), { gain: 0.34, rate: 1.45 * j });
        window.setTimeout(() => {
          this.playBuffer(this.foley.get('hitStone'), { gain: 0.26, rate: 1.72 * j });
        }, 70);
        break;
      case 'spider':
        this.playBuffer(this.foley.get('stepLeaves'), { gain: 0.32, rate: 1.55 * j });
        break;
      case 'creeper_hiss':
        this.playBuffer(this.foley.get('creeperHiss'), { gain: 0.62, rate: this.randRate(0.05) });
        break;
      case 'creeper_explode':
        this.playBuffer(this.foley.get('explode'), { gain: 0.78, reverbSend: 0.26 });
        break;
      case 'slime':
        this.playBuffer(this.foley.get('bubble'), { gain: 0.44, rate: 0.72 * j });
        break;
      case 'magma_cube':
        this.playBuffer(this.foley.get('fireSizzle'), { gain: 0.34, rate: 0.72 * j });
        break;
      case 'cow':
        this.playFormantVoice(128 * j, 96 * j, 0.52, 420, 0.13, 1.4);
        break;
      case 'sheep':
      case 'peaceful':
        this.playFormantVoice(285 * j, 240 * j, 0.28, 720, 0.085, 1.6);
        break;
      case 'pig':
        this.playFormantVoice(190 * j, 145 * j, 0.16, 480, 0.095, 1.4);
        break;
      case 'chicken':
        this.playFormantVoice(610 * j, 495 * j, 0.09, 1300, 0.065, 1.2);
        break;
      case 'horse':
        this.playFormantVoice(420 * j, 315 * j, 0.28, 920, 0.09, 1.4);
        break;
      case 'wolf':
        this.playFormantVoice(240 * j, 310 * j, 0.11, 680, 0.11, 1.4);
        break;
      case 'cat':
        this.playFormantVoice(520 * j, 445 * j, 0.2, 1180, 0.075, 1.2);
        break;
      case 'fox':
        this.playFormantVoice(720 * j, 890 * j, 0.09, 1500, 0.065, 1.2);
        break;
      case 'rabbit':
        this.playBuffer(this.foley.get('stepLeaves'), { gain: 0.22, rate: 1.4 * j });
        break;
      case 'polar_bear':
        this.playFormantVoice(88 * j, 62 * j, 0.42, 260, 0.16, 1.5);
        break;
      case 'panda':
        this.playFormantVoice(175 * j, 142 * j, 0.16, 520, 0.08, 1.3);
        break;
      case 'goat':
      case 'screaming_goat':
        this.playFormantVoice(345 * j, 295 * j, 0.26, 820, 0.095, 1.5);
        break;
      case 'tame':
        this.playBuffer(this.foley.get('enchant'), { gain: 0.36, rate: 1.12, reverbSend: 0.22 });
        break;
      case 'shear':
        this.playBuffer(this.foley.get('stepLeaves'), { gain: 0.42, rate: 1.65 });
        break;
      case 'egg':
        this.playFormantVoice(380, 510, 0.08, 1100, 0.07, 1.1);
        break;
      case 'cinder_strider':
        this.playFormantVoice(118 * j, 82 * j, 0.36, 460, 0.12, 1.7);
        break;
      case 'ash_wraith':
        this.playFormantVoice(260 * j, 155 * j, 0.62, 680, 0.13, 2.5);
        break;
      case 'ember_stalker':
        this.playFormantVoice(195 * j, 112 * j, 0.24, 620, 0.14, 1.9);
        break;
      case 'sulfur_hopper':
        this.playBuffer(this.foley.get('bubble'), { gain: 0.36, rate: 0.85 * j });
        break;
      case 'crimson_crawler':
        this.playBuffer(this.foley.get('hitStone'), { gain: 0.32, rate: 1.2 * j });
        break;
      case 'abyssal_ray':
        this.playFormantVoice(168 * j, 224 * j, 0.44, 540, 0.08, 2.0);
        break;
      case 'frostbound_warden':
        this.playFormantVoice(78 * j, 52 * j, 0.68, 340, 0.18, 2.2);
        this.playBuffer(this.foley.get('hitGlass' as keyof FoleyBankPcm) ?? this.foley.get('enchant'), {
          gain: 0.24,
          rate: 0.72 * j,
        });
        break;
      case 'flarex':
        this.playBuffer(this.foley.get('fireSizzle'), { gain: 0.42, rate: 1.15 * j });
        this.playFormantVoice(240 * j, 360 * j, 0.22, 920, 0.08, 1.8);
        break;
      case 'varkun':
        this.playFormantVoice(165 * j, 132 * j, 0.18, 540, 0.11, 1.5);
        break;
      case 'kumbaron':
        this.playFormantVoice(105 * j, 76 * j, 0.34, 410, 0.15, 1.8);
        break;
      case 'kratos':
        this.playBuffer(this.foley.get('hitStone'), { gain: 0.38, rate: 0.85 * j });
        this.playFormantVoice(92 * j, 68 * j, 0.36, 360, 0.12, 2.0);
        break;
      case 'ghast':
        this.playFormantVoice(520 * j, 290 * j, 0.72, 1180, 0.12, 2.6);
        break;
      case 'boarox':
        this.playFormantVoice(112 * j, 74 * j, 0.28, 380, 0.14, 1.6);
        break;
      case 'ashwalker':
        this.playFormantVoice(210 * j, 265 * j, 0.22, 560, 0.09, 1.4);
        break;
      case 'gravemaw':
        this.playFormantVoice(142 * j, 96 * j, 0.32, 460, 0.12, 1.7);
        break;
      case 'endermen':
        this.playFormantVoice(460 * j, 185 * j, 0.36, 1350, 0.1, 2.8);
        break;
      case 'meglarox':
        this.playBuffer(this.foley.get('bubble'), { gain: 0.42, rate: 0.65 * j });
        this.playFormantVoice(152 * j, 108 * j, 0.24, 520, 0.11, 1.6);
        break;
      case 'dracula':
        this.playFormantVoice(72 * j, 44 * j, 0.88, 320, 0.22, 2.4);
        this.playBuffer(this.foley.get('fireSizzle'), { gain: 0.36, rate: 0.68 * j });
        break;
      case 'blaze':
        this.playFormantVoice(520 * j, 290 * j, 0.24, 1850, 0.11, 2.6);
        this.playBuffer(this.foley.get('fireSizzle'), { gain: 0.28, rate: 1.25 * j });
        break;
      default:
        break;
    }
  }

  public dispose() {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    for (const s of this.ambientSources) {
      try {
        s.stop();
        s.disconnect();
      } catch {}
    }
    this.ambientSources = [];
    this.ambienceRunning = false;
    for (const tid of this.thunderTimers) {
      window.clearTimeout(tid);
    }
    this.thunderTimers = [];
    this.foley.clear();
    this.thunderBuffer = null;
    this.thunderVariants.clear();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
