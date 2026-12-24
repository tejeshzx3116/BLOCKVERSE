import { ThunderStrikeVariant } from './audioBuffers';

export interface ThunderSchedulePlan {
  shouldPlay: boolean;
  variant: ThunderStrikeVariant;
  delaySeconds: number;
  gain: number;
  playbackRate: number;
  lowpassHz: number;
}

export const MAX_CONCURRENT_THUNDER_VOICES = 2;

/**
 * Computes synchronized thunder strike playback parameters from a visual lightning flash.
 * Guarantees overlap limiting, distance-proportional speed-of-sound delay, and indoor muffling.
 */
export function planSynchronizedThunder(input: {
  distance: number; // 0 = close, 1 = distant
  intensity: number; // 0.3..1.0
  skyExposure: number; // 0..1
  activeThunderVoices: number;
  rateJitter: number; // 0..1
}): ThunderSchedulePlan {
  const dist = Math.max(0, Math.min(1, Number.isFinite(input.distance) ? input.distance : 0.5));
  const intensity = Math.max(0.25, Math.min(1, Number.isFinite(input.intensity) ? input.intensity : 0.7));
  const sky = Math.max(0, Math.min(1, Number.isFinite(input.skyExposure) ? input.skyExposure : 1));

  if (input.activeThunderVoices >= MAX_CONCURRENT_THUNDER_VOICES) {
    return {
      shouldPlay: false,
      variant: 'distant',
      delaySeconds: 0,
      gain: 0,
      playbackRate: 1,
      lowpassHz: 400,
    };
  }

  const variant: ThunderStrikeVariant = dist < 0.32 ? 'close' : dist < 0.7 ? 'mid' : 'distant';
  // Close strikes crack almost immediately; distant strikes roll in after speed-of-sound delay
  const delaySeconds = variant === 'close' ? 0.03 + dist * 0.14 : 0.12 + dist * 0.92;
  // Soft overlap ducking if a previous tail is still decaying
  const overlapDuck = input.activeThunderVoices > 0 ? 0.68 : 1.0;
  const baseGain = (variant === 'close' ? 0.76 : variant === 'mid' ? 0.66 : 0.54) * (0.65 + intensity * 0.35);
  const indoorScale = 0.28 + sky * 0.72;
  const gain = Math.min(0.85, baseGain * overlapDuck * indoorScale);
  const jitter = Math.max(0, Math.min(1, input.rateJitter));
  const playbackRate = variant === 'close' ? 0.94 + jitter * 0.14 : variant === 'mid' ? 0.88 + jitter * 0.16 : 0.82 + jitter * 0.14;
  const lowpassHz = Math.round(320 + sky * 3200 * (1 - dist * 0.48));

  return {
    shouldPlay: true,
    variant,
    delaySeconds,
    gain,
    playbackRate,
    lowpassHz,
  };
}
