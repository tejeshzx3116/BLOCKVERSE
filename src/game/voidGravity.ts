import * as THREE from 'three';
import { DimensionId, VoidGravityMode } from './types';
import { VOID_BASE_ELEVATION, VOID_OUTER_START_RADIUS } from './voidGen';

export interface GravitySample {
  mode: VoidGravityMode;
  label: string;
  /** Unit vector pointing in the local "down" direction where gravity pulls the player */
  dir: THREE.Vector3;
  /** Gravity acceleration multiplier relative to normal (24.5 m/s^2) */
  strength: number;
  /** Seconds until next shift when mode === 'unstable' */
  unstableCountdown?: number;
}

const _defaultDown = new THREE.Vector3(0, -1, 0);

const UNSTABLE_CYCLE_SEC = 10;
const UNSTABLE_DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [0, -1, 0],
  [1, 0, 0],
  [0, 1, 0],
  [-1, 0, 0],
];

/**
 * Deterministic 6-mode Void gravity-anomaly evaluator (zero heap allocations).
 * Regions are anchored cleanly around identifiable cosmic structures so players
 * never suffer random disorienting shifts on the Main Starting Island spawn pad.
 */
export function sampleGravityAt(
  dimension: DimensionId,
  x: number,
  y: number,
  z: number,
  elapsedSec: number,
  out: GravitySample
): GravitySample {
  out.unstableCountdown = undefined;

  if (dimension !== 'void') {
    out.mode = 'normal';
    out.label = 'Normal Gravity';
    out.dir.copy(_defaultDown);
    out.strength = 1.0;
    return out;
  }

  // 1. Main Starting Island West Inverted-Gravity Vault (ceiling at y = VOID_BASE_ELEVATION + 12)
  if (x >= -27.5 && x <= -18.5 && z >= -5.5 && z <= 5.5 && y >= VOID_BASE_ELEVATION - 1 && y <= VOID_BASE_ELEVATION + 14) {
    out.mode = 'inverted';
    out.label = 'Inverted Gravity';
    out.dir.set(0, 1, 0);
    out.strength = 0.85;
    return out;
  }

  // 2. Main Island East Sideways-Gravity Monolith Wall (pulls +X against solid obsidian wall at x = 28)
  if (x >= 20.5 && x <= 29.5 && z >= -7.5 && z <= 7.5 && y >= VOID_BASE_ELEVATION - 2 && y <= VOID_BASE_ELEVATION + 18) {
    out.mode = 'sideways';
    out.label = 'Sideways Gravity';
    out.dir.set(1, 0, 0);
    out.strength = 0.88;
    return out;
  }

  // 3. Main Island South Low-Gravity Rise (gentle safe low-gravity zone far from spawn)
  if (Math.hypot(x - 0, z - 36) <= 13 && y >= VOID_BASE_ELEVATION - 6 && y <= VOID_BASE_ELEVATION + 28) {
    out.mode = 'low';
    out.label = 'Low Gravity';
    out.dir.set(0, -1, 0);
    out.strength = 0.42;
    return out;
  }

  // 4. Outer Cosmic Mega-World structured anomaly regions (beyond VOID_OUTER_START_RADIUS)
  const distFromOrigin = Math.hypot(x, z);
  if (distFromOrigin >= VOID_OUTER_START_RADIUS) {
    const cellSize = 112;
    const cx = Math.floor(x / cellSize);
    const cz = Math.floor(z / cellSize);
    const centerX = cx * cellSize + cellSize * 0.5;
    const centerZ = cz * cellSize + cellSize * 0.5;
    const distCell = Math.hypot(x - centerX, z - centerZ);
    const h = Math.abs(Math.sin(cx * 12.9898 + cz * 78.233) * 43758.5453) % 1;

    if (distCell < 24) {
      if (h < 0.22) {
        out.mode = 'low';
        out.label = 'Low Gravity';
        out.dir.set(0, -1, 0);
        out.strength = 0.42;
        return out;
      }
      if (h < 0.38) {
        const phase = ((elapsedSec % (UNSTABLE_CYCLE_SEC * UNSTABLE_DIRS.length)) + UNSTABLE_CYCLE_SEC * UNSTABLE_DIRS.length);
        const idx = Math.floor(phase / UNSTABLE_CYCLE_SEC) % UNSTABLE_DIRS.length;
        const rem = UNSTABLE_CYCLE_SEC - (phase % UNSTABLE_CYCLE_SEC);
        const d = UNSTABLE_DIRS[idx];
        out.mode = 'unstable';
        out.label = 'Unstable Gravity';
        out.dir.set(d[0], d[1], d[2]);
        out.strength = 0.8;
        out.unstableCountdown = Math.ceil(rem);
        return out;
      }
      if (h < 0.54) {
        // Ancient Anomaly: gentle radial pull toward the cell's monolithic core above terrain
        out.mode = 'ancient';
        out.label = 'Ancient Anomaly';
        out.dir.set(centerX - x, VOID_BASE_ELEVATION + 12 - y, centerZ - z);
        if (out.dir.lengthSq() < 0.01) out.dir.set(0, -1, 0);
        else out.dir.normalize();
        out.strength = 0.62;
        return out;
      }
    }
  }

  // Default: Normal gravity across Main Island spawn pad, abyss bridge zone & Guardian Island
  out.mode = 'normal';
  out.label = 'Normal Gravity';
  out.dir.copy(_defaultDown);
  out.strength = 1.0;
  return out;
}
