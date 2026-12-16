export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private ambientRunning = false;
  private volume = 0.6;
  private muted = false;

  public unlock() {
    if (!this.ctx) {
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.masterGain.connect(this.ctx.destination);
        this.startAmbientLoop();
      } catch {
        // Ignore audio errors on restricted devices
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setSettings(volume: number, muted: boolean) {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  private startAmbientLoop() {
    if (!this.ctx || !this.masterGain || this.ambientRunning) return;
    this.ambientRunning = true;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.2;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    this.ambientFilter = this.ctx.createBiquadFilter();
    this.ambientFilter.type = 'bandpass';
    this.ambientFilter.frequency.value = 380;
    this.ambientFilter.Q.value = 0.7;

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.035;

    noise.connect(this.ambientFilter);
    this.ambientFilter.connect(this.ambientGain);
    this.ambientGain.connect(this.masterGain);
    noise.start();
  }

  public updateAmbient(isRaining: boolean, isUnderwater: boolean, isPlaying: boolean) {
    if (!this.ctx || !this.ambientGain || !this.ambientFilter) return;
    const now = this.ctx.currentTime;
    if (!isPlaying) {
      this.ambientGain.gain.setTargetAtTime(0.015, now, 0.25);
      this.ambientFilter.frequency.setTargetAtTime(300, now, 0.25);
      return;
    }
    if (isUnderwater) {
      this.ambientGain.gain.setTargetAtTime(0.09, now, 0.15);
      this.ambientFilter.frequency.setTargetAtTime(160, now, 0.15);
    } else if (isRaining) {
      this.ambientGain.gain.setTargetAtTime(0.14, now, 0.3);
      this.ambientFilter.frequency.setTargetAtTime(1400, now, 0.3);
    } else {
      this.ambientGain.gain.setTargetAtTime(0.03, now, 0.4);
      this.ambientFilter.frequency.setTargetAtTime(360, now, 0.4);
    }
  }

  private playNoiseBurst(duration: number, freq: number, gainPeak: number, q = 1.2) {
    if (!this.ctx || !this.masterGain || this.muted || this.volume <= 0) return;
    const now = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number
  ) {
    if (!this.ctx || !this.masterGain || this.muted || this.volume <= 0) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration);
  }

  public playHit(soundGroup: string) {
    const pitchMap: Record<string, number> = {
      stone: 860,
      wood: 340,
      grass: 460,
      dirt: 310,
      sand: 1100,
      leaves: 1450,
      glass: 1900,
      water: 520,
    };
    const base = pitchMap[soundGroup] ?? 420;
    const jitter = 0.9 + Math.random() * 0.2;
    this.playNoiseBurst(0.06, base * jitter, 0.16, 1.5);
    if (soundGroup === 'stone' || soundGroup === 'wood') {
      this.playTone(base * 0.45 * jitter, base * 0.25, 0.055, 'triangle', 0.12);
    }
  }

  public playBreak(soundGroup: string) {
    const pitchMap: Record<string, number> = {
      stone: 620,
      wood: 280,
      grass: 420,
      dirt: 260,
      sand: 950,
      leaves: 1300,
      glass: 2200,
      water: 480,
    };
    const base = pitchMap[soundGroup] ?? 400;
    this.playNoiseBurst(0.14, base, 0.3, 1.0);
    this.playTone(base * 0.65, base * 0.22, 0.11, 'square', 0.1);
    // Subtle collect chime
    setTimeout(() => {
      this.playTone(680 + Math.random() * 120, 960, 0.07, 'sine', 0.06);
    }, 40);
  }

  public playPlace(soundGroup: string) {
    const base = soundGroup === 'stone' ? 320 : soundGroup === 'wood' ? 230 : 260;
    this.playTone(base, base * 0.55, 0.09, 'triangle', 0.22);
    this.playNoiseBurst(0.07, base * 2.1, 0.16, 1.4);
  }

  public playFootstep(soundGroup: string) {
    const freq =
      soundGroup === 'water'
        ? 620
        : soundGroup === 'stone'
          ? 740
          : soundGroup === 'sand'
            ? 1050
            : 360;
    this.playNoiseBurst(0.055, freq * (0.88 + Math.random() * 0.24), 0.1, 1.4);
  }

  public playJump() {
    this.playTone(170, 310, 0.11, 'sine', 0.1);
  }

  public playHurt() {
    this.playTone(210, 85, 0.2, 'sawtooth', 0.22);
    this.playNoiseBurst(0.14, 340, 0.22, 0.9);
  }

  public playAttack() {
    this.playNoiseBurst(0.09, 900, 0.22, 0.8);
    this.playTone(300, 120, 0.1, 'triangle', 0.18);
  }

  public playEat() {
    this.playNoiseBurst(0.08, 700, 0.2, 1.3);
    setTimeout(() => this.playNoiseBurst(0.08, 820, 0.18, 1.3), 100);
    setTimeout(() => this.playTone(440, 620, 0.1, 'sine', 0.12), 180);
  }

  public playCraft() {
    this.playTone(440, 554, 0.09, 'triangle', 0.16);
    setTimeout(() => this.playTone(554, 659, 0.12, 'triangle', 0.16), 75);
  }

  public playCreatureSound(kind: string) {
    const jitter = 0.92 + Math.random() * 0.16;
    switch (kind) {
      case 'cow':
        // Deep resonant moo
        this.playTone(145 * jitter, 108 * jitter, 0.42, 'sawtooth', 0.11);
        this.playTone(215 * jitter, 155 * jitter, 0.36, 'triangle', 0.07);
        break;
      case 'sheep':
      case 'peaceful':
        // Vibrato bleat
        this.playTone(340 * jitter, 285 * jitter, 0.24, 'triangle', 0.1);
        setTimeout(() => this.playTone(315 * jitter, 270 * jitter, 0.16, 'sawtooth', 0.05), 80);
        break;
      case 'pig':
        // Short nasal double oink
        this.playTone(240 * jitter, 165 * jitter, 0.11, 'sawtooth', 0.1);
        setTimeout(() => this.playTone(265 * jitter, 180 * jitter, 0.1, 'sawtooth', 0.09), 95);
        break;
      case 'chicken':
        // Bright double cluck
        this.playTone(760 * jitter, 520 * jitter, 0.07, 'triangle', 0.09);
        setTimeout(() => this.playTone(840 * jitter, 560 * jitter, 0.08, 'triangle', 0.08), 85);
        break;
      case 'horse':
        // Neigh whinny sweep
        this.playTone(620 * jitter, 980 * jitter, 0.14, 'sawtooth', 0.08);
        setTimeout(() => this.playTone(940 * jitter, 460 * jitter, 0.28, 'triangle', 0.1), 115);
        break;
      case 'wolf':
        // Crisp canine bark
        this.playTone(320 * jitter, 510 * jitter, 0.07, 'sawtooth', 0.11);
        setTimeout(() => this.playTone(480 * jitter, 220 * jitter, 0.12, 'triangle', 0.1), 55);
        break;
      case 'cat':
        // Soft rising-falling meow
        this.playTone(640 * jitter, 960 * jitter, 0.12, 'sine', 0.08);
        setTimeout(() => this.playTone(920 * jitter, 540 * jitter, 0.2, 'sine', 0.08), 110);
        break;
      case 'fox':
        // High yip/chirp
        this.playTone(980 * jitter, 1380 * jitter, 0.08, 'sine', 0.08);
        setTimeout(() => this.playTone(1240 * jitter, 760 * jitter, 0.09, 'triangle', 0.07), 70);
        break;
      case 'rabbit':
        // Quick tiny squeak
        this.playTone(1350 * jitter, 1650 * jitter, 0.06, 'sine', 0.06);
        break;
      case 'polar_bear':
        // Low heavy growl
        this.playTone(92 * jitter, 64 * jitter, 0.36, 'sawtooth', 0.13);
        this.playNoiseBurst(0.24, 240, 0.12, 1.0);
        break;
      case 'panda':
        // Gentle snuff/chirp
        this.playTone(410 * jitter, 310 * jitter, 0.18, 'sine', 0.08);
        this.playNoiseBurst(0.08, 620, 0.07, 1.4);
        break;
      case 'goat':
        // Crisp mountain goat bleat
        this.playTone(430 * jitter, 360 * jitter, 0.22, 'sawtooth', 0.09);
        break;
      case 'screaming_goat':
        // Iconic chaotic Screaming Goat yell!
        this.playTone(720 * jitter, 1180 * jitter, 0.22, 'sawtooth', 0.12);
        setTimeout(() => this.playTone(1120 * jitter, 820 * jitter, 0.28, 'sawtooth', 0.11), 160);
        break;
      case 'spider':
        // Rapid arachnid chitter + hiss
        this.playNoiseBurst(0.05, 2900 + Math.random() * 450, 0.12, 2.4);
        setTimeout(() => this.playNoiseBurst(0.045, 3400, 0.1, 2.6), 55);
        setTimeout(() => this.playTone(920, 480, 0.08, 'sawtooth', 0.06), 90);
        break;
      case 'husk':
        // Dry raspy desert groan
        this.playNoiseBurst(0.16, 520, 0.11, 1.4);
        this.playTone(95 * jitter, 68 * jitter, 0.34, 'sawtooth', 0.11);
        break;
      case 'drowned':
        // Bubbling aquatic groan
        this.playTone(135 * jitter, 98 * jitter, 0.3, 'triangle', 0.1);
        setTimeout(() => this.playTone(280 * jitter, 480 * jitter, 0.1, 'sine', 0.08), 80);
        break;
      case 'zombie':
      case 'hostile':
        // Low hollow undead groan
        this.playTone(108 * jitter, 74 * jitter, 0.36, 'sawtooth', 0.11);
        this.playTone(160 * jitter, 98 * jitter, 0.34, 'triangle', 0.07);
        break;
      case 'skeleton':
        // Dry clacking bone rattle + bow twang
        this.playNoiseBurst(0.04, 1950 * jitter, 0.14, 3.2);
        setTimeout(() => this.playNoiseBurst(0.04, 2400 * jitter, 0.12, 3.0), 60);
        setTimeout(() => this.playTone(540 * jitter, 320 * jitter, 0.08, 'triangle', 0.09), 110);
        break;
      case 'creeper_hiss':
        // Sharp unmistakable Creeper fuse hiss!
        this.playNoiseBurst(0.45, 4200, 0.24, 1.3);
        this.playTone(980, 1420, 0.38, 'sawtooth', 0.05);
        break;
      case 'creeper_explode':
        // Heavy booming blast!
        this.playNoiseBurst(0.55, 190, 0.42, 0.7);
        this.playTone(110, 32, 0.45, 'sawtooth', 0.32);
        break;
      case 'slime':
        // Wet gelatinous squish
        this.playTone(220 * jitter, 460 * jitter, 0.11, 'sine', 0.11);
        this.playNoiseBurst(0.08, 720, 0.12, 1.6);
        break;
      case 'magma_cube':
        // Heavy sizzling basalt bounce
        this.playTone(120 * jitter, 240 * jitter, 0.14, 'triangle', 0.12);
        this.playNoiseBurst(0.11, 1600, 0.14, 1.1);
        break;
      case 'tame':
        // Warm ascending chime
        this.playTone(523, 659, 0.1, 'sine', 0.12);
        setTimeout(() => this.playTone(659, 784, 0.14, 'sine', 0.12), 85);
        break;
      case 'shear':
        // Metallic snip
        this.playNoiseBurst(0.06, 3600, 0.18, 2.2);
        this.playTone(1200, 720, 0.06, 'triangle', 0.1);
        break;
      case 'egg':
        // Soft plop
        this.playTone(420, 680, 0.09, 'sine', 0.1);
        break;
      default: {
        const f = 145 + Math.random() * 35;
        this.playTone(f, f * 0.72, 0.25, 'triangle', 0.09);
        break;
      }
    }
  }

  public playFireSizzle() {
    this.playNoiseBurst(0.18, 2200, 0.18, 1.1);
    this.playTone(190, 95, 0.14, 'sawtooth', 0.12);
  }

  public playDrownBubble() {
    this.playTone(260, 520, 0.12, 'sine', 0.14);
    setTimeout(() => this.playTone(340, 660, 0.1, 'sine', 0.1), 70);
  }

  public dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
