import * as THREE from 'three';
import { SeededNoise } from './noise';
import { BlockType } from './types';

export interface VoidNoises {
  base: SeededNoise;
  detail: SeededNoise;
  island: SeededNoise;
  cave: SeededNoise;
  vein: SeededNoise;
  warp: SeededNoise;
}

export const VOID_MAIN_CENTER_X = 0;
export const VOID_MAIN_CENTER_Z = 0;
export const VOID_MAIN_RADIUS = 56;

// Wide open abyss (~120 blocks edge-to-edge) with ZERO stepping stones or auto pathways
export const VOID_GUARDIAN_CENTER_X = 0;
export const VOID_GUARDIAN_CENTER_Z = -236;
export const VOID_GUARDIAN_RADIUS = 60;

// Outer mega-world starts well beyond the Guardian Island rim (unlocked after boss defeat)
export const VOID_OUTER_START_RADIUS = 360;
export const VOID_OUTER_LOCK_RADIUS = 352;
export const VOID_BASE_ELEVATION = 60;
export const VOID_FALL_HAZARD_Y = 4;

export const VOID_MAIN_SPAWN = new THREE.Vector3(0.5, 62, 16.5);

export function createVoidNoises(seed: number): VoidNoises {
  const s = (seed ^ 0x7b3d9f1) >>> 0;
  return {
    base: new SeededNoise(s + 131),
    detail: new SeededNoise(s + 9973),
    island: new SeededNoise(s + 49157),
    cave: new SeededNoise(s + 98317),
    vein: new SeededNoise(s + 196613),
    warp: new SeededNoise(s + 393241),
  };
}

export interface VoidColumnSample {
  hasTerrain: boolean;
  region: 'main' | 'guardian' | 'outer' | 'abyss';
  topY: number;
  bottomY: number;
  isCraterRim: boolean;
  isGuardianBasin: boolean;
  isSpawnPad: boolean;
}

/**
 * Evaluates whether (wx, wz) belongs to the Main Starting Island, the separate
 * Guardian Island, the Outer Cosmic Mega-World, or the strictly empty open Abyss.
 */
export function sampleVoidColumn(wx: number, wz: number, n: VoidNoises): VoidColumnSample {
  const dxMain = wx - VOID_MAIN_CENTER_X;
  const dzMain = wz - VOID_MAIN_CENTER_Z;
  const distMain = Math.hypot(dxMain, dzMain);

  const dxGuard = wx - VOID_GUARDIAN_CENTER_X;
  const dzGuard = wz - VOID_GUARDIAN_CENTER_Z;
  const distGuard = Math.hypot(dxGuard, dzGuard);

  // Subtle organic coastline warp kept tightly bounded so the abyss chasm stays truly open
  const edgeWarp = n.warp.fbm2D(wx * 0.032, wz * 0.032, 2) * 6.5;

  // 1. Main Starting Island (large, normal-gravity survival island)
  const mainEdge = VOID_MAIN_RADIUS + edgeWarp;
  if (distMain <= mainEdge) {
    const t = THREE.MathUtils.clamp(1 - distMain / mainEdge, 0, 1);
    const dome = Math.pow(t, 0.55);
    const hills = n.base.fbm2D(wx * 0.025, wz * 0.025, 3) * 7.5;
    const micro = n.detail.fbm2D(wx * 0.075, wz * 0.075, 2) * 1.8;

    // Smooth flat plateau around spawn pad (0, 16)
    const dSpawn = Math.hypot(wx - 0, wz - 16);
    const spawnFlat = THREE.MathUtils.clamp((11 - dSpawn) / 6, 0, 1);
    const rawTop = VOID_BASE_ELEVATION + (hills + micro) * (1 - spawnFlat * 0.9) + (1 - dome) * -2.2;
    const topY = Math.round(THREE.MathUtils.lerp(rawTop, VOID_BASE_ELEVATION, spawnFlat));

    // Tapered rugged underside floating over the open cosmic abyss
    const keelNoise = n.detail.fbm2D((wx + 123) * 0.04, (wz - 89) * 0.04, 2) * 5.0;
    const thickness = Math.max(4, 6 + dome * 28 + keelNoise * dome);
    const bottomY = Math.max(18, Math.round(topY - thickness));

    return {
      hasTerrain: true,
      region: 'main',
      topY,
      bottomY,
      isCraterRim: false,
      isGuardianBasin: false,
      isSpawnPad: dSpawn < 7,
    };
  }

  // 2. Guardian Island (enormous separate dark volcanic/obsidian plateau across wide abyss)
  const guardEdge = VOID_GUARDIAN_RADIUS + edgeWarp * 0.8;
  if (distGuard <= guardEdge) {
    const t = THREE.MathUtils.clamp(1 - distGuard / guardEdge, 0, 1);
    const normR = distGuard / Math.max(1, guardEdge);
    const ridgeNoise = n.base.fbm2D((wx - 310) * 0.032, (wz + 190) * 0.032, 3) * 5.5;
    const keelNoise = n.detail.fbm2D((wx + 410) * 0.042, (wz + 220) * 0.042, 2) * 6.0;

    // Towering ominous rim crater framing an open flat circular basin (no boss/spheres yet!)
    let surfaceOffset = 0;
    let isCraterRim = false;
    let isGuardianBasin = false;
    if (normR > 0.68 && normR < 0.94) {
      const rimT = Math.sin(((normR - 0.68) / 0.26) * Math.PI);
      surfaceOffset = rimT * 14.5 + Math.abs(ridgeNoise) * 0.9;
      isCraterRim = rimT > 0.35;
    } else if (normR <= 0.68) {
      surfaceOffset = ridgeNoise * 0.18 - 1.5;
      isGuardianBasin = true;
    } else {
      surfaceOffset = ridgeNoise * 0.35 - (normR - 0.94) * 32;
    }

    const topY = Math.round(VOID_BASE_ELEVATION + 3 + surfaceOffset);
    const thickness = Math.max(5, 8 + Math.pow(t, 0.5) * 34 + keelNoise * t);
    const bottomY = Math.max(16, Math.round(topY - thickness));

    return {
      hasTerrain: true,
      region: 'guardian',
      topY,
      bottomY,
      isCraterRim,
      isGuardianBasin,
      isSpawnPad: false,
    };
  }

  // 3. Strictly Empty Open Abyss Exclusion Zone (zero stepping stones!)
  if (distMain < VOID_OUTER_START_RADIUS) {
    return {
      hasTerrain: false,
      region: 'abyss',
      topY: 0,
      bottomY: 0,
      isCraterRim: false,
      isGuardianBasin: false,
      isSpawnPad: false,
    };
  }

  // 4. Outer Cosmic Mega-World (massive floating islands, mountains, slabs at varied elevations)
  const wxW = wx + n.warp.fbm2D(wx * 0.0024, wz * 0.0024, 2) * 38;
  const wzW = wz + n.warp.fbm2D((wx - 509) * 0.0024, (wz + 317) * 0.0024, 2) * 38;
  const macro = n.island.fbm2D(wxW * 0.0072, wzW * 0.0072, 3);
  const sub = n.island.fbm2D((wxW + 911) * 0.016, (wzW - 643) * 0.016, 2);
  const density = macro + sub * 0.38;

  if (density < 0.24) {
    return {
      hasTerrain: false,
      region: 'abyss',
      topY: 0,
      bottomY: 0,
      isCraterRim: false,
      isGuardianBasin: false,
      isSpawnPad: false,
    };
  }

  const islT = THREE.MathUtils.clamp((density - 0.24) / 0.42, 0, 1);
  const elevShift = n.base.fbm2D((wx - 700) * 0.0042, (wz + 850) * 0.0042, 2) * 28;
  const ridge = Math.max(0, n.detail.fbm2D(wx * 0.019, wz * 0.019, 3)) * 18;
  const baseTop = VOID_BASE_ELEVATION + elevShift + Math.pow(islT, 0.8) * ridge;
  const topY = Math.max(28, Math.min(108, Math.round(baseTop)));
  const thickness = Math.max(4, 6 + Math.pow(islT, 0.6) * 30 + n.detail.fbm2D(wx * 0.04, wz * 0.04, 2) * 5);
  const bottomY = Math.max(14, Math.round(topY - thickness));

  return {
    hasTerrain: true,
    region: 'outer',
    topY,
    bottomY,
    isCraterRim: false,
    isGuardianBasin: false,
    isSpawnPad: false,
  };
}

export function fillVoidColumn(
  blocks: Uint8Array,
  indexFn: (lx: number, y: number, lz: number) => number,
  lx: number,
  lz: number,
  wx: number,
  wz: number,
  sample: VoidColumnSample,
  n: VoidNoises,
  chunkHeight: number,
  onGlowBlock?: (wx: number, y: number, wz: number) => void
) {
  if (!sample.hasTerrain) {
    for (let y = 0; y < chunkHeight; y++) {
      blocks[indexFn(lx, y, lz)] = BlockType.AIR;
    }
    return;
  }

  const top = Math.min(chunkHeight - 6, sample.topY);
  const bot = Math.max(8, sample.bottomY);
  const surfHash = n.base.hash2D(wx, wz);

  for (let y = 0; y < chunkHeight; y++) {
    let block = BlockType.AIR;

    if (y >= bot && y <= top) {
      if (y === top) {
        if (sample.region === 'guardian') {
          block = sample.isCraterRim
            ? surfHash > 0.72
              ? BlockType.CRACKED_VOIDSTONE
              : BlockType.RIFT_OBSIDIAN
            : surfHash > 0.86
              ? BlockType.RIFT_OBSIDIAN
              : BlockType.VOIDSTONE;
        } else if (sample.isSpawnPad) {
          block = surfHash > 0.8 ? BlockType.CRACKED_VOIDSTONE : BlockType.VOIDSTONE;
        } else {
          block =
            surfHash > 0.96
              ? BlockType.VOID_MYCELIUM
              : surfHash > 0.84
                ? BlockType.CRACKED_VOIDSTONE
                : BlockType.VOIDSOIL;
        }
      } else if (y >= top - 3) {
        block =
          sample.region === 'guardian' && sample.isCraterRim
            ? BlockType.RIFT_OBSIDIAN
            : BlockType.VOIDSTONE;
      } else if (y <= bot + 4) {
        block = BlockType.ABYSSAL_SLATE;
      } else {
        block = BlockType.VOIDSTONE;
        const vein = n.vein.noise3D(wx * 0.14, y * 0.16, wz * 0.14);
        const crystal = n.vein.noise3D(wx * 0.21 + 57, y * 0.21, wz * 0.21 - 31);
        if (crystal > 0.62 && y < top - 5) {
          block = BlockType.VOID_CRYSTAL;
          if (onGlowBlock && (wx & 3) === 0 && (wz & 3) === 0) {
            onGlowBlock(wx, y, wz);
          }
        } else if (vein < -0.44) {
          block = BlockType.ABYSSAL_SLATE;
        } else if (vein > 0.56) {
          block = BlockType.CRACKED_VOIDSTONE;
        }
      }

      // Carve deep caves inside sufficiently thick floating landmasses
      if (y > bot + 4 && y < top - 4 && !sample.isSpawnPad) {
        const c1 = n.cave.noise3D(wx * 0.048, y * 0.068, wz * 0.048);
        const c2 = n.cave.noise3D((wx + 120) * 0.055, y * 0.072, (wz - 80) * 0.055);
        if (Math.abs(c1) < 0.088 && Math.abs(c2) < 0.105) {
          block = BlockType.AIR;
        }
      }
    }

    blocks[indexFn(lx, y, lz)] = block;
  }
}

/**
 * Stamps deterministic ancient Void ruins, crystal outcrops, inverted-gravity arches,
 * sideways monolith walls, and Guardian Island obsidian perimeter spires cleanly inside each chunk.
 */
export function populateVoidStructures(
  blocks: Uint8Array,
  indexFn: (lx: number, y: number, lz: number) => number,
  baseX: number,
  baseZ: number,
  samples: VoidColumnSample[],
  n: VoidNoises,
  chunkSize: number,
  chunkHeight: number,
  onGlowBlock?: (wx: number, y: number, wz: number) => void
) {
  const setLocal = (wx: number, y: number, wz: number, b: BlockType) => {
    const lx = wx - baseX;
    const lz = wz - baseZ;
    if (lx < 0 || lx >= chunkSize || lz < 0 || lz >= chunkSize || y < 1 || y >= chunkHeight - 1) return;
    blocks[indexFn(lx, y, lz)] = b;
    if (b === BlockType.VOID_CRYSTAL || b === BlockType.ANOMALY_LATTICE) {
      if (onGlowBlock && ((wx + wz) & 3) === 0) onGlowBlock(wx, y, wz);
    }
  };

  // A. Natural Void Crystal spires & organic Mycelium clusters on Main Island & Outer Islands
  for (let lz = 2; lz < chunkSize - 2; lz++) {
    for (let lx = 2; lx < chunkSize - 2; lx++) {
      const sample = samples[lz * chunkSize + lx];
      if (!sample.hasTerrain || sample.isSpawnPad || sample.region === 'guardian') continue;
      const wx = baseX + lx;
      const wz = baseZ + lz;
      const r = n.base.hash2D(wx + 17, wz - 29);
      const top = sample.topY;
      if (top >= chunkHeight - 12) continue;

      if (r > 0.991) {
        // Void Crystal outcrop
        const h = 2 + Math.floor(n.base.hash2D(wx - 7, wz + 13) * 3);
        for (let dy = 1; dy <= h; dy++) {
          setLocal(wx, top + dy, wz, dy === h ? BlockType.VOID_CRYSTAL : BlockType.CRACKED_VOIDSTONE);
        }
      } else if (r < 0.018 && sample.region === 'main') {
        // Sheltered organic Void Mycelium cluster
        setLocal(wx, top + 1, wz, BlockType.VOID_MYCELIUM);
        if (r < 0.008) setLocal(wx, top + 2, wz, BlockType.VOID_MYCELIUM);
      }
    }
  }

  // B. Main Island North Edge Sightline Archway (frames the distant Guardian Island across the abyss!)
  for (let wx = -5; wx <= 5; wx++) {
    for (let wz = -46; wz <= -42; wz++) {
      if (wx < baseX || wx >= baseX + chunkSize || wz < baseZ || wz >= baseZ + chunkSize) continue;
      const isPillar = Math.abs(wx) >= 4 && Math.abs(wz + 44) <= 1;
      if (isPillar) {
        for (let y = VOID_BASE_ELEVATION - 2; y <= VOID_BASE_ELEVATION + 12; y++) {
          setLocal(wx, y, wz, y % 4 === 0 ? BlockType.ANOMALY_LATTICE : BlockType.RIFT_OBSIDIAN);
        }
      }
      if (Math.abs(wz + 44) <= 1) {
        setLocal(wx, VOID_BASE_ELEVATION + 12, wz, Math.abs(wx) <= 1 ? BlockType.ANOMALY_LATTICE : BlockType.RIFT_OBSIDIAN);
      }
    }
  }

  // C. Main Island West Inverted-Gravity Vault (overhead Anomaly Lattice ceiling at x = -28..-18, z = -6..6)
  for (let wz = -6; wz <= 6; wz++) {
    for (let wx = -28; wx <= -18; wx++) {
      if (wx < baseX || wx >= baseX + chunkSize || wz < baseZ || wz >= baseZ + chunkSize) continue;
      const onRim = wx === -28 || wx === -18 || wz === -6 || wz === 6;
      // Overhead solid ceiling players walk upside-down on when entering the inverted zone
      setLocal(wx, VOID_BASE_ELEVATION + 12, wz, onRim ? BlockType.ANOMALY_LATTICE : BlockType.RIFT_OBSIDIAN);
      if (onRim && (wx === -28 || wx === -18) && (wz === -6 || wz === 6)) {
        for (let y = VOID_BASE_ELEVATION - 1; y <= VOID_BASE_ELEVATION + 12; y++) {
          setLocal(wx, y, wz, y % 3 === 0 ? BlockType.ANOMALY_LATTICE : BlockType.CRACKED_VOIDSTONE);
        }
      }
    }
  }

  // D. Main Island East Sideways-Gravity Monolith Wall (tall solid wall at x = 28, z = -8..8)
  for (let wz = -8; wz <= 8; wz++) {
    for (let wx = 28; wx <= 30; wx++) {
      if (wx < baseX || wx >= baseX + chunkSize || wz < baseZ || wz >= baseZ + chunkSize) continue;
      for (let y = VOID_BASE_ELEVATION - 1; y <= VOID_BASE_ELEVATION + 16; y++) {
        const trim = (y === VOID_BASE_ELEVATION + 16 || Math.abs(wz) === 8 || y % 5 === 0) && wx === 28;
        setLocal(wx, y, wz, trim ? BlockType.ANOMALY_LATTICE : BlockType.RIFT_OBSIDIAN);
      }
    }
  }

  // E. Guardian Island Ancient Perimeter Spires (empty towering obsidian architecture; NO placeholder spheres/boss!)
  const spireCount = 8;
  for (let i = 0; i < spireCount; i++) {
    const ang = (i / spireCount) * Math.PI * 2 + Math.PI / 8;
    const sx = Math.round(VOID_GUARDIAN_CENTER_X + Math.cos(ang) * 40);
    const sz = Math.round(VOID_GUARDIAN_CENTER_Z + Math.sin(ang) * 40);
    const spireH = 18 + (i % 3) * 6;
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const wx = sx + dx;
        const wz = sz + dz;
        if (wx < baseX || wx >= baseX + chunkSize || wz < baseZ || wz >= baseZ + chunkSize) continue;
        if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
        const isCore = Math.abs(dx) <= 1 && Math.abs(dz) <= 1;
        const topY = VOID_BASE_ELEVATION + (isCore ? spireH : Math.floor(spireH * 0.45));
        for (let y = VOID_BASE_ELEVATION - 2; y <= topY; y++) {
          const isCap = isCore && y === topY;
          setLocal(
            wx,
            y,
            wz,
            isCap
              ? BlockType.VOID_CRYSTAL
              : y % 6 === 0 && isCore
                ? BlockType.ANOMALY_LATTICE
                : BlockType.RIFT_OBSIDIAN
          );
        }
      }
    }
  }
}
