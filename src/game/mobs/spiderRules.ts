import { BLOCK_DEFS, isBlockLiquid, isBlockSolid, isBlockTransparent } from '../blocks';
import { shouldMobTargetPlayer } from '../gameModeRules';
import { BlockType, GameMode } from '../types';
import { MobSpeciesId } from './mobRegistry';

export const SPIDER_RETALIATION_SECONDS = 22;
export const DARK_CAVE_TORCH_LIGHT_RADIUS = 8.5;
export const MIN_SPIDER_SPAWN_SPACING = 6.0;
export const DEFAULT_WORLD_HEIGHT = 64;

export interface BlockLightWorldView {
  getBlock(x: number, y: number, z: number): BlockType;
  getSurfaceY(x: number, z: number): number;
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/**
 * Returns true for spider species governed by the day/night neutrality and spawning rules.
 */
export function isSpiderSpecies(kind: MobSpeciesId): boolean {
  return kind === 'spider' || kind === 'cave_spider' || kind === 'crawler';
}

/**
 * Surface spiders may only spawn naturally during nighttime on the world day/night cycle.
 */
export function canSpiderSpawnOnSurface(isNight: boolean): boolean {
  return isNight;
}

/**
 * Checks whether column (bx, bz) has an opaque solid ceiling above startY (excluding glass & leaves)
 * so open sky and thin tree canopies do not count as caves or enclosed dark rooms.
 */
export function hasOpaqueRoofAbove(
  world: BlockLightWorldView,
  bx: number,
  bz: number,
  startY: number,
  maxY = DEFAULT_WORLD_HEIGHT
): boolean {
  const ceilingLimit = Math.min(maxY, Math.max(startY + 1, world.getSurfaceY(bx, bz) + 1));
  for (let y = startY; y < ceilingLimit; y++) {
    const b = world.getBlock(bx, y, bz);
    if (isBlockSolid(b) && !isBlockTransparent(b)) {
      return true;
    }
  }
  return false;
}

/**
 * Evaluates whether (bx, by, bz) is a valid underground cave or sufficiently dark enclosed space
 * for spider spawning at any time of day:
 * - Solid non-liquid, non-emissive floor directly underneath (by - 1)
 * - Clear 2-block vertical air cavity at (by, by + 1)
 * - Opaque solid ceiling blocking direct skylight above (by + 2 .. surface)
 * - Either genuinely underground (at least 4 blocks beneath surface) OR roofed on >= 3 cardinal neighbors
 * - Not illuminated by any nearby light-emitting block (torches, lanterns, lava, glowstone)
 */
export function isDarkEnclosedSpiderSpawnSpot(
  world: BlockLightWorldView,
  bx: number,
  by: number,
  bz: number,
  lightSources: readonly Vec3Like[],
  maxY = DEFAULT_WORLD_HEIGHT
): boolean {
  if (by < 3 || by >= maxY - 3) return false;

  const floorBlock = world.getBlock(bx, by - 1, bz);
  if (!isBlockSolid(floorBlock) || isBlockLiquid(floorBlock) || BLOCK_DEFS[floorBlock]?.lightEmit) {
    return false;
  }

  const feetBlock = world.getBlock(bx, by, bz);
  const headBlock = world.getBlock(bx, by + 1, bz);
  if (
    isBlockSolid(feetBlock) ||
    isBlockLiquid(feetBlock) ||
    BLOCK_DEFS[feetBlock]?.lightEmit ||
    isBlockSolid(headBlock) ||
    isBlockLiquid(headBlock) ||
    BLOCK_DEFS[headBlock]?.lightEmit
  ) {
    return false;
  }

  // Must have an opaque roof overhead blocking direct sky access
  if (!hasOpaqueRoofAbove(world, bx, bz, by + 2, maxY)) {
    return false;
  }

  // Require either genuine underground depth OR enclosed roofed surrounding (prevents 1-block outdoor ledges)
  const surfaceY = world.getSurfaceY(bx, bz);
  const isUnderground = by <= surfaceY - 4;
  if (!isUnderground) {
    let roofedNeighbors = 0;
    if (hasOpaqueRoofAbove(world, bx + 1, bz, by + 2, maxY)) roofedNeighbors++;
    if (hasOpaqueRoofAbove(world, bx - 1, bz, by + 2, maxY)) roofedNeighbors++;
    if (hasOpaqueRoofAbove(world, bx, bz + 1, by + 2, maxY)) roofedNeighbors++;
    if (hasOpaqueRoofAbove(world, bx, bz - 1, by + 2, maxY)) roofedNeighbors++;
    if (roofedNeighbors < 3) return false;
  }

  // Reject pockets illuminated by placed torches, lanterns, glowstone, or nearby lava
  const sx = bx + 0.5;
  const sy = by + 0.5;
  const sz = bz + 0.5;
  const lightRadSq = DARK_CAVE_TORCH_LIGHT_RADIUS * DARK_CAVE_TORCH_LIGHT_RADIUS;
  for (let i = 0; i < lightSources.length; i++) {
    const ls = lightSources[i];
    const dx = ls.x - sx;
    const dy = ls.y - sy;
    const dz = ls.z - sz;
    if (dx * dx + dy * dy + dz * dz <= lightRadSq) {
      return false;
    }
  }

  // Quick immediate check for natural light-emitting blocks (magma, glowstone, torches, lanterns) adjacent to the pocket
  for (let ox = -2; ox <= 2; ox += 2) {
    for (let oz = -2; oz <= 2; oz += 2) {
      if (BLOCK_DEFS[world.getBlock(bx + ox, by - 1, bz + oz)]?.lightEmit) {
        return false;
      }
      if (BLOCK_DEFS[world.getBlock(bx + ox, by, bz + oz)]?.lightEmit) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Probes underground caves and enclosed dark interiors near the player for a valid spider spawn spot.
 * Works identically during daytime and nighttime.
 */
export function findDarkCaveSpiderSpawnPos(
  world: BlockLightWorldView,
  playerPos: Vec3Like,
  lightSources: readonly Vec3Like[],
  options?: {
    attempts?: number;
    minDist?: number;
    maxDist?: number;
    maxY?: number;
    rng?: () => number;
  }
): Vec3Like | null {
  const attempts = options?.attempts ?? 14;
  const minDist = options?.minDist ?? 12;
  const maxDist = options?.maxDist ?? 30;
  const maxY = options?.maxY ?? DEFAULT_WORLD_HEIGHT;
  const rng = options?.rng ?? Math.random;

  const playerY = Math.floor(playerPos.y);

  for (let attempt = 0; attempt < attempts; attempt++) {
    const angle = rng() * Math.PI * 2;
    const dist = minDist + rng() * (maxDist - minDist);
    const bx = Math.floor(playerPos.x + Math.cos(angle) * dist);
    const bz = Math.floor(playerPos.z + Math.sin(angle) * dist);
    const surfaceY = world.getSurfaceY(bx, bz);
    if (surfaceY <= 5) continue;

    // Scan underground / enclosed elevations, starting near player's elevation first
    const lowY = Math.max(4, Math.min(playerY - 16, surfaceY - 20));
    const highY = Math.min(maxY - 4, surfaceY - 1);
    if (highY < lowY) continue;

    const startY = Math.max(lowY, Math.min(highY, playerY));
    for (let offset = 0; offset <= highY - lowY; offset++) {
      const yDown = startY - offset;
      if (yDown >= lowY && isDarkEnclosedSpiderSpawnSpot(world, bx, yDown, bz, lightSources, maxY)) {
        return { x: bx + 0.5, y: yDown + 0.05, z: bz + 0.5 };
      }
      if (offset > 0) {
        const yUp = startY + offset;
        if (yUp <= highY && isDarkEnclosedSpiderSpawnSpot(world, bx, yUp, bz, lightSources, maxY)) {
          return { x: bx + 0.5, y: yUp + 0.05, z: bz + 0.5 };
        }
      }
    }
  }

  return null;
}

/**
 * Pure spider aggression rule driven strictly by the world day/night cycle:
 * - Creative Mode: always passive.
 * - Nighttime: hostile within detection range.
 * - Daytime: neutral everywhere unless provoked (angryTimer > 0) while player stays in range.
 */
export function isSpiderHostileToPlayer(params: {
  isNight: boolean;
  angryTimer: number;
  dist: number;
  detectRange: number;
  gameMode: GameMode;
}): boolean {
  if (!shouldMobTargetPlayer(params.gameMode)) return false;
  if (params.dist > params.detectRange) return false;
  if (params.isNight) return true;
  return params.angryTimer > 0;
}

/**
 * During daytime, a provoked spider calms back down to neutral once the player escapes beyond
 * its detection/aggro range (or when angryTimer naturally counts down to 0).
 */
export function shouldClearSpiderDaytimeAggro(params: {
  isNight: boolean;
  angryTimer: number;
  dist: number;
  detectRange: number;
}): boolean {
  if (params.isNight) return false;
  return params.angryTimer > 0 && params.dist > params.detectRange;
}

/**
 * Determines whether a creature should be considered actively hostile by tamed Wolves.
 * Neutral daytime spiders are left alone unless provoked or nighttime arrives.
 */
export function isCreatureHostileForCompanion(
  kind: MobSpeciesId,
  hostile: boolean,
  angryTimer: number,
  isNight: boolean
): boolean {
  if (isSpiderSpecies(kind)) {
    return isNight || angryTimer > 0;
  }
  return hostile;
}
