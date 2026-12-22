import * as THREE from 'three';
import { SeededNoise } from './noise';
import { BlockType } from './types';

export interface EndNoises {
  base: SeededNoise;
  detail: SeededNoise;
  island: SeededNoise;
  warp: SeededNoise;
}

export const END_BASE_Y = 62;
export const END_MAIN_RADIUS = 52;
export const END_OUTER_START_RADIUS = 132;
export const END_FALL_HAZARD_Y = 4;

/** Arrival obsidian platform (classic Minecraft entry facing the central boss island) */
export const END_ARRIVAL_SPAWN = new THREE.Vector3(38.5, END_BASE_Y + 2.5, 0.5);

export interface EndPillarSpec {
  index: number;
  x: number;
  z: number;
  topY: number;
  radius: number;
  hasCage: boolean;
}

export const END_PILLAR_COUNT = 8;

/**
 * Deterministic ring of 8 towering Obsidian Pillars surrounding the central Exit Portal Fountain.
 */
export function getEndPillars(): EndPillarSpec[] {
  const pillars: EndPillarSpec[] = [];
  const heights = [76, 82, 79, 86, 77, 84, 80, 88];
  const ringRadius = 26;
  for (let i = 0; i < END_PILLAR_COUNT; i++) {
    const ang = (i / END_PILLAR_COUNT) * Math.PI * 2 + Math.PI / 8;
    pillars.push({
      index: i,
      x: Math.round(Math.cos(ang) * ringRadius),
      z: Math.round(Math.sin(ang) * ringRadius),
      topY: heights[i % heights.length],
      radius: i % 2 === 0 ? 2 : 1,
      hasCage: i === 2 || i === 6,
    });
  }
  return pillars;
}

export function createEndNoises(seed: number): EndNoises {
  const s = (seed ^ 0x5d19e7c3) >>> 0;
  return {
    base: new SeededNoise(s + 211),
    detail: new SeededNoise(s + 4001),
    island: new SeededNoise(s + 17389),
    warp: new SeededNoise(s + 65537),
  };
}

export interface EndColumnSample {
  hasTerrain: boolean;
  region: 'main' | 'outer' | 'abyss';
  topY: number;
  bottomY: number;
}

export function sampleEndColumn(wx: number, wz: number, n: EndNoises): EndColumnSample {
  const dist = Math.hypot(wx, wz);
  const edgeWarp = n.warp.fbm2D(wx * 0.036, wz * 0.036, 2) * 5.5;

  // 1. Main Boss Arena Island
  const mainEdge = END_MAIN_RADIUS + edgeWarp;
  if (dist <= mainEdge) {
    const t = THREE.MathUtils.clamp(1 - dist / mainEdge, 0, 1);
    const dome = Math.pow(t, 0.55);
    const flatArena = THREE.MathUtils.clamp((36 - dist) / 14, 0, 1);
    const hills = n.base.fbm2D(wx * 0.03, wz * 0.03, 2) * 4.0 * (1 - flatArena * 0.92);
    const topY = Math.round(END_BASE_Y + hills - (1 - dome) * 1.5);
    const keel = n.detail.fbm2D((wx + 77) * 0.048, (wz - 45) * 0.048, 2) * 4.5;
    const thickness = Math.max(4, 6 + dome * 24 + keel * dome);
    const bottomY = Math.max(20, Math.round(topY - thickness));
    return { hasTerrain: true, region: 'main', topY, bottomY };
  }

  // 2. Dramatic open abyss ring around the boss arena
  if (dist < END_OUTER_START_RADIUS) {
    return { hasTerrain: false, region: 'abyss', topY: 0, bottomY: 0 };
  }

  // 3. Outer floating End islands with Chorus growths & ancient Purpur ruins
  const macro = n.island.fbm2D(wx * 0.011, wz * 0.011, 3);
  const sub = n.island.fbm2D((wx + 413) * 0.025, (wz - 317) * 0.025, 2);
  const density = macro + sub * 0.35;
  if (density < 0.22) {
    return { hasTerrain: false, region: 'abyss', topY: 0, bottomY: 0 };
  }
  const islT = THREE.MathUtils.clamp((density - 0.22) / 0.45, 0, 1);
  const elev = n.base.fbm2D((wx - 210) * 0.006, (wz + 180) * 0.006, 2) * 14;
  const topY = Math.max(42, Math.min(86, Math.round(END_BASE_Y + elev + islT * 6)));
  const thickness = Math.max(4, 5 + Math.pow(islT, 0.7) * 18);
  const bottomY = Math.max(22, Math.round(topY - thickness));
  return { hasTerrain: true, region: 'outer', topY, bottomY };
}

export function fillEndColumn(
  blocks: Uint8Array,
  indexFn: (lx: number, y: number, lz: number) => number,
  lx: number,
  lz: number,
  wx: number,
  wz: number,
  sample: EndColumnSample,
  n: EndNoises,
  chunkHeight: number
) {
  if (!sample.hasTerrain) {
    for (let y = 0; y < chunkHeight; y++) {
      blocks[indexFn(lx, y, lz)] = BlockType.AIR;
    }
    return;
  }
  const top = Math.min(chunkHeight - 6, sample.topY);
  const bot = Math.max(8, sample.bottomY);
  for (let y = 0; y < chunkHeight; y++) {
    if (y >= bot && y <= top) {
      const speck = n.detail.hash2D(wx * 3 + y, wz * 5 - y);
      blocks[indexFn(lx, y, lz)] =
        sample.region === 'outer' && y === top && speck > 0.94
          ? BlockType.END_STONE_BRICKS
          : BlockType.END_STONE;
    } else {
      blocks[indexFn(lx, y, lz)] = BlockType.AIR;
    }
  }
}

/**
 * Stamps the central Bedrock Exit Portal Fountain, Obsidian Arrival Platform,
 * 8 towering Obsidian Pillars, outer Purpur ruins, and Chorus blossoms cleanly per chunk.
 */
export function populateEndStructures(
  blocks: Uint8Array,
  indexFn: (lx: number, y: number, lz: number) => number,
  baseX: number,
  baseZ: number,
  samples: EndColumnSample[],
  n: EndNoises,
  chunkSize: number,
  chunkHeight: number,
  exitPortalOpen = false
) {
  const setLocal = (wx: number, wy: number, wz: number, b: BlockType) => {
    const lx = wx - baseX;
    const lz = wz - baseZ;
    if (lx < 0 || lx >= chunkSize || lz < 0 || lz >= chunkSize || wy < 1 || wy >= chunkHeight - 1) {
      return;
    }
    blocks[indexFn(lx, wy, lz)] = b;
  };

  // 1. Central Bedrock Exit Portal Fountain at (0, END_BASE_Y, 0)
  if (baseX <= 4 && baseX + chunkSize > -4 && baseZ <= 4 && baseZ + chunkSize > -4) {
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const d = Math.hypot(dx, dz);
        if (d > 3.35) continue;
        const isRim = d > 2.35;
        const isCenter = dx === 0 && dz === 0;
        if (isCenter) {
          // Central bedrock pillar holding Dragon Egg once boss is defeated
          for (let y = END_BASE_Y; y <= END_BASE_Y + 4; y++) {
            setLocal(0, y, 0, BlockType.BEDROCK);
          }
          continue;
        }
        if (isRim) {
          setLocal(dx, END_BASE_Y, dz, BlockType.BEDROCK);
          setLocal(dx, END_BASE_Y + 1, dz, BlockType.BEDROCK);
        } else {
          setLocal(dx, END_BASE_Y, dz, BlockType.BEDROCK);
          setLocal(
            dx,
            END_BASE_Y + 1,
            dz,
            exitPortalOpen ? BlockType.END_PORTAL : BlockType.AIR
          );
          for (let y = END_BASE_Y + 2; y <= END_BASE_Y + 6; y++) {
            setLocal(dx, y, dz, BlockType.AIR);
          }
        }
      }
    }
  }

  // 2. Obsidian Arrival Platform at x = 36..40, z = -2..2
  for (let wz = -2; wz <= 2; wz++) {
    for (let wx = 36; wx <= 40; wx++) {
      setLocal(wx, END_BASE_Y, wz, BlockType.OBSIDIAN);
      setLocal(wx, END_BASE_Y + 1, wz, BlockType.AIR);
      setLocal(wx, END_BASE_Y + 2, wz, BlockType.AIR);
      setLocal(wx, END_BASE_Y + 3, wz, BlockType.AIR);
    }
  }

  // 3. 8 Towering Obsidian Pillars ringing the arena
  for (const pillar of getEndPillars()) {
    const r = pillar.radius;
    if (
      pillar.x + r + 1 < baseX ||
      pillar.x - r - 1 >= baseX + chunkSize ||
      pillar.z + r + 1 < baseZ ||
      pillar.z - r - 1 >= baseZ + chunkSize
    ) {
      continue;
    }
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        // Round corners on wide pillars for crisp cylindrical silhouette
        if (r >= 2 && Math.abs(dx) === r && Math.abs(dz) === r) continue;
        for (let y = END_BASE_Y - 3; y <= pillar.topY; y++) {
          setLocal(pillar.x + dx, y, pillar.z + dz, BlockType.OBSIDIAN);
        }
      }
    }
    // Bedrock pedestal directly underneath each floating End Crystal
    setLocal(pillar.x, pillar.topY + 1, pillar.z, BlockType.BEDROCK);
  }

  // 4. Outer End islands: Chorus stalks & compact Purpur watchtower ruins
  for (let lz = 2; lz < chunkSize - 2; lz++) {
    for (let lx = 2; lx < chunkSize - 2; lx++) {
      const sample = samples[lz * chunkSize + lx];
      if (!sample.hasTerrain || sample.region !== 'outer') continue;
      const wx = baseX + lx;
      const wz = baseZ + lz;
      const r = n.base.hash2D(wx + 53, wz - 41);
      const top = sample.topY;
      if (top >= chunkHeight - 14) continue;
      if (r > 0.992) {
        // Glowing Chorus stalk cluster
        const h = 3 + Math.floor(n.base.hash2D(wx, wz) * 4);
        for (let dy = 1; dy <= h; dy++) {
          setLocal(wx, top + dy, wz, BlockType.CHORUS_BLOCK);
        }
        if (r > 0.995) {
          setLocal(wx + 1, top + h, wz, BlockType.CHORUS_BLOCK);
          setLocal(wx - 1, top + h - 1, wz, BlockType.CHORUS_BLOCK);
        }
      } else if (r < 0.0025) {
        // Small ancient Purpur shrine pillar
        for (let dy = 1; dy <= 7; dy++) {
          setLocal(wx, top + dy, wz, dy === 7 ? BlockType.END_STONE_BRICKS : BlockType.PURPUR_PILLAR);
        }
        setLocal(wx + 1, top + 1, wz, BlockType.PURPUR_BLOCK);
        setLocal(wx - 1, top + 1, wz, BlockType.PURPUR_BLOCK);
        setLocal(wx, top + 1, wz + 1, BlockType.PURPUR_BLOCK);
        setLocal(wx, top + 1, wz - 1, BlockType.PURPUR_BLOCK);
      }
    }
  }
}

export function getExitPortalBlocks(): Array<{ x: number; y: number; z: number }> {
  const out: Array<{ x: number; y: number; z: number }> = [];
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (dx === 0 && dz === 0) continue;
      const d = Math.hypot(dx, dz);
      if (d <= 2.35) {
        out.push({ x: dx, y: END_BASE_Y + 1, z: dz });
      }
    }
  }
  return out;
}
