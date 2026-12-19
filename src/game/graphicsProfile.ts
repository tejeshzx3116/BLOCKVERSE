import { GraphicsMode, GraphicsQuality } from './types';

export interface GraphicsPreset {
  id: GraphicsQuality;
  label: string;
  shortDesc: string;
  maxDpr: number;
  renderDistance: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  shadowRange: number;
  fogFar: number;
  aoStrength: number;
  waterReflection: boolean;
  waterAnimation: boolean;
  waterOpacity: number;
  cloudLayers: 1 | 2;
  cloudCount: number;
  skyGlow: boolean;
  rainCount: number;
  ambientParticles: boolean;
  envMapIntensity: number;
  mobCap: { total: number; passive: number; hostile: number };
}

export const GRAPHICS_ORDER: GraphicsQuality[] = ['low', 'medium', 'high', 'ultra'];

export const GRAPHICS_PRESETS: Record<GraphicsQuality, GraphicsPreset> = {
  low: {
    id: 'low',
    label: 'Low',
    shortDesc: 'Battery saver for older Android phones',
    maxDpr: 0.9,
    renderDistance: 2,
    shadowsEnabled: false,
    shadowMapSize: 512,
    shadowRange: 22,
    fogFar: 46,
    aoStrength: 0.16,
    waterReflection: false,
    waterAnimation: false,
    waterOpacity: 0.8,
    cloudLayers: 1,
    cloudCount: 18,
    skyGlow: false,
    rainCount: 180,
    ambientParticles: false,
    envMapIntensity: 0.25,
    mobCap: { total: 16, passive: 9, hostile: 7 },
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    shortDesc: 'Balanced clarity and smooth framerate',
    maxDpr: 1.25,
    renderDistance: 3,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    shadowRange: 30,
    fogFar: 64,
    aoStrength: 0.2,
    waterReflection: true,
    waterAnimation: true,
    waterOpacity: 0.76,
    cloudLayers: 2,
    cloudCount: 28,
    skyGlow: true,
    rainCount: 300,
    ambientParticles: false,
    envMapIntensity: 0.55,
    mobCap: { total: 24, passive: 14, hostile: 10 },
  },
  high: {
    id: 'high',
    label: 'High',
    shortDesc: 'Crisp shadows, reflections & horizon fog',
    maxDpr: 1.65,
    renderDistance: 4,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    shadowRange: 42,
    fogFar: 88,
    aoStrength: 0.22,
    waterReflection: true,
    waterAnimation: true,
    waterOpacity: 0.72,
    cloudLayers: 2,
    cloudCount: 36,
    skyGlow: true,
    rainCount: 420,
    ambientParticles: true,
    envMapIntensity: 0.85,
    mobCap: { total: 32, passive: 18, hostile: 14 },
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    shortDesc: 'Deep view distance, maximum AO & glow',
    maxDpr: 2.0,
    renderDistance: 5,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    shadowRange: 52,
    fogFar: 112,
    aoStrength: 0.25,
    waterReflection: true,
    waterAnimation: true,
    waterOpacity: 0.69,
    cloudLayers: 2,
    cloudCount: 44,
    skyGlow: true,
    rainCount: 420,
    ambientParticles: true,
    envMapIntensity: 1.05,
    mobCap: { total: 38, passive: 22, hostile: 16 },
  },
};

export interface DeviceCapabilityInfo {
  tier: GraphicsQuality;
  summary: string;
}

export function detectDeviceGraphicsTier(isSoftwareGl = false): DeviceCapabilityInfo {
  if (isSoftwareGl) {
    return { tier: 'low', summary: 'Software renderer' };
  }
  if (typeof navigator === 'undefined') {
    return { tier: 'medium', summary: 'Standard display' };
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 4;
  const memGb = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 4;
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const isTouch =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0);
  const ua = (navigator.userAgent || '').toLowerCase();
  const isAndroid = ua.includes('android');

  let score = 0;
  if (cores >= 8) score += 2;
  else if (cores >= 6) score += 1;
  else if (cores <= 2) score -= 2;

  if (memGb >= 8) score += 2;
  else if (memGb >= 4) score += 1;
  else if (memGb <= 2) score -= 2;

  if (dpr >= 2) score += 1;
  if (isAndroid) score -= 1; // Conservative thermal headroom on mobile WebViews
  if (isTouch && memGb <= 4) score -= 1;

  if (score <= -1) {
    return {
      tier: 'low',
      summary: `${cores} cores · ${memGb}GB RAM`,
    };
  }
  if (score <= 1) {
    return {
      tier: 'medium',
      summary: `${cores} cores · ${memGb}GB RAM`,
    };
  }
  if (score <= 3 || isAndroid) {
    return {
      tier: 'high',
      summary: `${cores} cores · ${memGb}GB RAM`,
    };
  }
  return {
    tier: 'ultra',
    summary: `${cores} cores · ${memGb}GB RAM`,
  };
}

export function resolveInitialQuality(
  mode: GraphicsMode | undefined,
  manualQuality: GraphicsQuality,
  isSoftwareGl: boolean
): { quality: GraphicsQuality; summary: string } {
  if (mode === 'manual') {
    return { quality: manualQuality, summary: 'Manual selection' };
  }
  const detected = detectDeviceGraphicsTier(isSoftwareGl);
  return { quality: detected.tier, summary: detected.summary };
}

/**
 * Live FPS hysteresis governor for Automatic graphics mode.
 * Steps quality down if framerate stays poor and steps up only with sustained headroom.
 */
export class AutoGraphicsGovernor {
  private current: GraphicsQuality;
  private ceiling: GraphicsQuality;
  private warmupTimer = 3.0;
  private cooldownTimer = 0;
  private lowTimer = 0;
  private highTimer = 0;
  private emaFps = 60;

  constructor(initial: GraphicsQuality, ceiling: GraphicsQuality = 'ultra') {
    this.current = initial;
    this.ceiling = ceiling;
  }

  public setTier(tier: GraphicsQuality, ceiling?: GraphicsQuality) {
    this.current = tier;
    if (ceiling) this.ceiling = ceiling;
    this.lowTimer = 0;
    this.highTimer = 0;
    this.cooldownTimer = 4.0;
  }

  public getCurrent(): GraphicsQuality {
    return this.current;
  }

  public getEmaFps(): number {
    return Math.round(this.emaFps);
  }

  /**
   * Returns a new GraphicsQuality if a step transition should occur, else null.
   */
  public tick(dt: number, measuredFps: number, enabled: boolean): GraphicsQuality | null {
    if (!enabled || dt <= 0 || measuredFps <= 0) return null;

    const clampedFps = Math.max(5, Math.min(120, measuredFps));
    this.emaFps = this.emaFps * 0.88 + clampedFps * 0.12;

    if (this.warmupTimer > 0) {
      this.warmupTimer -= dt;
      return null;
    }
    if (this.cooldownTimer > 0) {
      this.cooldownTimer -= dt;
      return null;
    }

    const idx = GRAPHICS_ORDER.indexOf(this.current);
    const maxIdx = GRAPHICS_ORDER.indexOf(this.ceiling);

    if (this.emaFps < 28 && idx > 0) {
      this.lowTimer += dt;
      this.highTimer = 0;
      if (this.lowTimer >= 2.8) {
        this.lowTimer = 0;
        this.cooldownTimer = 7.0;
        this.current = GRAPHICS_ORDER[idx - 1];
        return this.current;
      }
    } else if (this.emaFps > 54 && idx < maxIdx) {
      this.highTimer += dt;
      this.lowTimer = 0;
      if (this.highTimer >= 8.0) {
        this.highTimer = 0;
        this.cooldownTimer = 10.0;
        this.current = GRAPHICS_ORDER[idx + 1];
        return this.current;
      }
    } else {
      this.lowTimer = Math.max(0, this.lowTimer - dt * 0.5);
      this.highTimer = Math.max(0, this.highTimer - dt * 0.5);
    }

    return null;
  }
}
