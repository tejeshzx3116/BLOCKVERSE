import { isBlockLiquid, isBlockSolid } from './blocks';
import { BlockType } from './types';

export const WATER_PLAYER_HALF_WIDTH = 0.28;
export const WATER_GRAVITY = 24.5;
export const WATER_SWIM_SPEED = 3.15;
export const WATER_SURFACE_SWIM_SPEED = 3.45;
export const WATER_EXIT_AIR_SPEED = 3.9;
export const WATER_SWIM_UP_SPEED = 4.65;
export const WATER_SINK_SPEED = -1.45;
export const WATER_SURFACE_FLOAT_DEPTH = 0.5;
export const WATER_EXIT_MIN_VY = 6.8;
export const WATER_EXIT_MAX_VY = 9.5;
export const WATER_EXIT_CLEARANCE_MARGIN = 0.28;
export const WATER_EXIT_MAX_ABOVE_SURFACE = 1.05;
export const WATER_EXIT_MAX_RISE_FROM_FEET = 1.65;
export const WATER_EXIT_BOOST_DURATION = 0.38;

export interface WaterWorldView {
  getBlock(x: number, y: number, z: number): BlockType;
}

export interface PlayerWaterState {
  feetInWater: boolean;
  bodyInWater: boolean;
  headInWater: boolean;
  inWater: boolean;
  atWaterSurface: boolean;
  waterSurfaceY: number | null;
}

export interface WaterExitLedge {
  ledgeTopY: number;
  requiredVy: number;
}

/**
 * Samples the player's horizontal bounding-box footprint across feet, torso, and head
 * so water immersion and the exact water surface elevation never flicker prematurely.
 */
export function samplePlayerWaterState(
  world: WaterWorldView,
  x: number,
  y: number,
  z: number,
  halfWidth = WATER_PLAYER_HALF_WIDTH
): PlayerWaterState {
  const r = halfWidth * 0.85;
  const sampleXs = [x, x - r, x + r, x - r, x + r];
  const sampleZs = [z, z - r, z - r, z + r, z + r];

  const feetY = Math.floor(y + 0.08);
  const bodyY = Math.floor(y + 0.55);
  const headY = Math.floor(y + 1.45);

  let feetInWater = false;
  let bodyInWater = false;
  let headInWater = false;
  let waterSurfaceY: number | null = null;

  for (let i = 0; i < 5; i++) {
    const bx = Math.floor(sampleXs[i]);
    const bz = Math.floor(sampleZs[i]);

    const fWater = isBlockLiquid(world.getBlock(bx, feetY, bz));
    const bWater = isBlockLiquid(world.getBlock(bx, bodyY, bz));
    const hWater = isBlockLiquid(world.getBlock(bx, headY, bz));

    if (fWater) feetInWater = true;
    if (bWater) bodyInWater = true;
    if (hWater) headInWater = true;

    if (fWater || bWater || hWater) {
      let topWaterY = hWater ? headY : bWater ? bodyY : feetY;
      // Scan upward through contiguous water column to find true surface top (max 8 blocks)
      for (let step = 0; step < 8; step++) {
        if (isBlockLiquid(world.getBlock(bx, topWaterY + 1, bz))) {
          topWaterY += 1;
        } else {
          break;
        }
      }
      const surfaceTop = topWaterY + 1.0;
      if (waterSurfaceY === null || surfaceTop > waterSurfaceY) {
        waterSurfaceY = surfaceTop;
      }
    }
  }

  const inWater = feetInWater || bodyInWater;
  const atWaterSurface =
    inWater &&
    !headInWater &&
    waterSurfaceY !== null &&
    y >= waterSurfaceY - 1.15;

  return {
    feetInWater,
    bodyInWater,
    headInWater,
    inWater,
    atWaterSurface,
    waterSurfaceY,
  };
}

/**
 * Checks whether the player, while swimming toward land and pressing Jump, is next to an
 * accessible shoreline (shallow step, flush shore, or 1-block-above-water ledge) with
 * unobstructed player headroom on top.
 */
export function findAccessibleWaterExitLedge(
  world: WaterWorldView,
  collidesAt: (x: number, y: number, z: number, height: number) => boolean,
  x: number,
  y: number,
  z: number,
  moveDirX: number,
  moveDirZ: number,
  playerHeight: number,
  waterState: PlayerWaterState,
  halfWidth = WATER_PLAYER_HALF_WIDTH
): WaterExitLedge | null {
  if (!waterState.inWater || waterState.waterSurfaceY === null) return null;

  const moveMag = Math.hypot(moveDirX, moveDirZ);
  if (moveMag < 0.12) return null;

  const nx = moveDirX / moveMag;
  const nz = moveDirZ / moveMag;
  const maxLedgeTop = waterState.waterSurfaceY + WATER_EXIT_MAX_ABOVE_SURFACE;

  // Probe straight ahead along movement vector (near & slightly deeper) plus diagonal cardinal faces
  const probes: Array<[number, number]> = [
    [x + nx * (halfWidth + 0.14), z + nz * (halfWidth + 0.14)],
    [x + nx * (halfWidth + 0.42), z + nz * (halfWidth + 0.42)],
  ];
  if (Math.abs(nx) > 0.25 && Math.abs(nz) > 0.25) {
    probes.push([x + Math.sign(nx) * (halfWidth + 0.2), z]);
    probes.push([x, z + Math.sign(nz) * (halfWidth + 0.2)]);
  }

  let bestLedgeTop: number | null = null;

  for (let p = 0; p < probes.length; p++) {
    const px = probes[p][0];
    const pz = probes[p][1];
    const bx = Math.floor(px);
    const bz = Math.floor(pz);

    // Find the highest solid shoreline block in this column within reachable jump range
    const startBlockY = Math.floor(y);
    const maxBlockY = Math.floor(maxLedgeTop) - 1;
    let candidateTop: number | null = null;

    for (let by = startBlockY; by <= maxBlockY + 1; by++) {
      const b = world.getBlock(bx, by, bz);
      if (isBlockSolid(b)) {
        const topY = by + 1.0;
        if (topY > y + 0.02 && topY <= maxLedgeTop) {
          candidateTop = topY;
        }
      }
    }

    if (candidateTop === null) continue;

    // Must be near enough vertically to leap onto the shoreline (deep underwater swims up first)
    const riseNeeded = candidateTop - y;
    if (riseNeeded > WATER_EXIT_MAX_RISE_FROM_FEET) continue;

    // Confirm block directly above the shoreline block is open (not a 2-block-tall cliff wall)
    const aboveBlock = world.getBlock(bx, Math.floor(candidateTop), bz);
    if (isBlockSolid(aboveBlock)) continue;

    // Verify full player bounding-box headroom when stepping onto the shoreline top
    const landX = x + nx * (halfWidth + 0.34);
    const landZ = z + nz * (halfWidth + 0.34);
    const hasHeadroom =
      !collidesAt(landX, candidateTop + 0.02, landZ, playerHeight) ||
      !collidesAt(bx + 0.5, candidateTop + 0.02, bz + 0.5, playerHeight);
    if (!hasHeadroom) continue;

    // Also make sure there is no ceiling directly above the player blocking the upward arc
    if (collidesAt(x, candidateTop + 0.02, z, playerHeight)) continue;

    if (bestLedgeTop === null || candidateTop < bestLedgeTop) {
      bestLedgeTop = candidateTop;
    }
  }

  if (bestLedgeTop === null) return null;

  // Compute exact natural upward jump impulse to arc smoothly over the shoreline under normal gravity
  const deltaH = Math.max(0.25, bestLedgeTop - y + WATER_EXIT_CLEARANCE_MARGIN);
  const rawVy = Math.sqrt(2 * WATER_GRAVITY * deltaH);
  const requiredVy = Math.max(WATER_EXIT_MIN_VY, Math.min(WATER_EXIT_MAX_VY, rawVy));

  return {
    ledgeTopY: bestLedgeTop,
    requiredVy,
  };
}

/**
 * Computes responsive vertical swimming velocity inside water (when not mid-shoreline exit arc):
 * - Holding Jump underwater rises smoothly and responsively.
 * - Holding Jump at the open water surface treads stably without sinking or launching skyward.
 * - Releasing Jump sinks gently like Minecraft Bedrock Edition.
 */
export function computeWaterVerticalVelocity(
  currentVy: number,
  playerY: number,
  jumpPressed: boolean,
  waterState: PlayerWaterState,
  dt: number
): number {
  if (jumpPressed) {
    if (waterState.atWaterSurface && waterState.waterSurfaceY !== null) {
      const targetY = waterState.waterSurfaceY - WATER_SURFACE_FLOAT_DEPTH;
      const diff = targetY - playerY;
      // Gently hold player right at the surface (eyes above water, smooth bob-free treading)
      const targetVy = Math.max(-1.0, Math.min(3.4, diff * 7.5));
      const rate = Math.min(1, dt * 10);
      return currentVy + (targetVy - currentVy) * rate;
    }
    // Underwater: responsive upward swim
    const rate = Math.min(1, dt * 10);
    return currentVy + (WATER_SWIM_UP_SPEED - currentVy) * rate;
  }

  // Not holding Jump: gentle Bedrock slow sink
  const rate = Math.min(1, dt * 4.5);
  return currentVy + (WATER_SINK_SPEED - currentVy) * rate;
}
