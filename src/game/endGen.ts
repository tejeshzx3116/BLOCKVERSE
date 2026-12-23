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
export const END_MAIN_RADIUS = 56;
export const END_OUTER_START_RADIUS = 122;
export const END_FALL_HAZARD_Y = 4;

/** Arrival sanctum monolith terrace facing directly across the Ender Guardian arena */
export const END_ARRIVAL_SPAWN = new THREE.Vector3(44.5, END_BASE_Y + 2.5, 0.5);

export interface EndPillarSpec {
  index: number;
  x: number;
  z: number;
  topY: number;
  radius: number;
  hasCage: boolean;
  ring: 'inner' | 'outer';
}

export const END_PILLAR_COUNT = 8;

/**
 * Original BLOCKVERSE End Sanctum pylon layout:
 * 4 inner elevated bastion pylons + 4 outer towering spire pylons in an
 * alternating dual-ring configuration built around the Ender Guardian's
 * Energy Spheres (replacing Minecraft's uniform obsidian pillar ring).
 */
export function getEndPillars(): EndPillarSpec[] {
  const pillars: EndPillarSpec[] = [];
  const innerHeights = [72, 74, 73, 75];
  const outerHeights = [81, 84, 82, 86];
  for (let i = 0; i < END_PILLAR_COUNT; i++) {
    const isInner = i % 2 === 0;
    const ringIndex = Math.floor(i / 2);
    const ringRadius = isInner ? 24 : 38;
    const ang = isInner
      ? (ringIndex * Math.PI) / 2 + Math.PI / 4
      : (ringIndex * Math.PI) / 2 + Math.PI / 8;
    pillars.push({
      index: i,
      x: Math.round(Math.cos(ang) * ringRadius),
      z: Math.round(Math.sin(ang) * ringRadius),
      topY: isInner ? innerHeights[ringIndex] : outerHeights[ringIndex],
      radius: isInner ? 2 : 2,
      hasCage: false,
      ring: isInner ? 'inner' : 'outer',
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
  isMoat: boolean;
  isCauseway: boolean;
  isCentralDais: boolean;
}

export function sampleEndColumn(wx: number, wz: number, n: EndNoises): EndColumnSample {
  const dist = Math.hypot(wx, wz);
  const edgeWarp = n.warp.fbm2D(wx * 0.032, wz * 0.032, 2) * 4.5;

  // 1. Original BLOCKVERSE End Sanctum Arena Island
  const mainEdge = END_MAIN_RADIUS + edgeWarp;
  if (dist <= mainEdge) {
    const t = THREE.MathUtils.clamp(1 - dist / mainEdge, 0, 1);
    const dome = Math.pow(t, 0.58);
    const isCentralDais = dist <= 13.5;
    const isCauseway = Math.abs(wx) <= 3.2 || Math.abs(wz) <= 3.2;
    const isMoat = dist > 13.5 && dist < 19.2 && !isCauseway;

    let topY = END_BASE_Y;
    if (isCentralDais) {
      topY = END_BASE_Y + (dist <= 7 ? 1 : 0);
    } else if (isCauseway) {
      topY = END_BASE_Y;
    } else if (isMoat) {
      topY = END_BASE_Y - 3;
    } else if (dist < 42) {
      // Wide terraced outer combat ring with clear sightlines
      topY = END_BASE_Y + (dist > 31 ? 1 : 0);
    } else {
      const ridge = n.base.fbm2D(wx * 0.038, wz * 0.038, 2) * 3.2;
      topY = Math.round(END_BASE_Y + ridge - (1 - dome) * 2.2);
    }

    const keel = n.detail.fbm2D((wx + 77) * 0.044, (wz - 45) * 0.044, 2) * 5.2;
    const thickness = Math.max(5, 7 + dome * 28 + keel * dome);
    const bottomY = Math.max(16, Math.round(topY - thickness));
    return {
      hasTerrain: true,
      region: 'main',
      topY,
      bottomY,
      isMoat,
      isCauseway,
      isCentralDais,
    };
  }

  // 2. Dramatic cosmic chasm surrounding the Sanctum Arena
  if (dist < END_OUTER_START_RADIUS) {
    return {
      hasTerrain: false,
      region: 'abyss',
      topY: 0,
      bottomY: 0,
      isMoat: false,
      isCauseway: false,
      isCentralDais: false,
    };
  }

  // 3. Outer dark floating sanctum bastions & obsidian monolith terraces
  const macro = n.island.fbm2D(wx * 0.012, wz * 0.012, 3);
  const sub = n.island.fbm2D((wx + 413) * 0.026, (wz - 317) * 0.026, 2);
  const density = macro + sub * 0.32;
  if (density < 0.25) {
    return {
      hasTerrain: false,
      region: 'abyss',
      topY: 0,
      bottomY: 0,
      isMoat: false,
      isCauseway: false,
      isCentralDais: false,
    };
  }
  const islT = THREE.MathUtils.clamp((density - 0.25) / 0.45, 0, 1);
  const elev = n.base.fbm2D((wx - 210) * 0.008, (wz + 180) * 0.008, 2) * 18;
  const topY = Math.max(44, Math.min(92, Math.round(END_BASE_Y + elev + islT * 8)));
  const thickness = Math.max(5, 7 + Math.pow(islT, 0.72) * 20);
  const bottomY = Math.max(18, Math.round(topY - thickness));
  return {
    hasTerrain: true,
    region: 'outer',
    topY,
    bottomY,
    isMoat: false,
    isCauseway: false,
    isCentralDais: false,
  };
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
  const radial = Math.hypot(wx, wz);

  for (let y = 0; y < chunkHeight; y++) {
    if (y >= bot && y <= top) {
      if (y === top && sample.region === 'main') {
        const ringBand = Math.abs((radial % 10) - 5) < 0.75;
        if (sample.isCentralDais) {
          blocks[indexFn(lx, y, lz)] =
            radial < 4.5 || ringBand ? BlockType.PURPUR_BLOCK : BlockType.POLISHED_BASALT;
        } else if (sample.isCauseway) {
          const isTrim = Math.abs(wx) >= 2.2 && Math.abs(wz) >= 2.2 ? false : Math.abs(Math.abs(wx) - 2.6) < 0.55 || Math.abs(Math.abs(wz) - 2.6) < 0.55;
          blocks[indexFn(lx, y, lz)] = isTrim ? BlockType.PURPUR_PILLAR : BlockType.POLISHED_BASALT;
        } else if (sample.isMoat) {
          blocks[indexFn(lx, y, lz)] = BlockType.OBSIDIAN;
        } else if (ringBand && radial < 43) {
          blocks[indexFn(lx, y, lz)] = BlockType.PURPUR_BLOCK;
        } else {
          const speck = n.detail.hash2D(wx * 5 + y, wz * 3 - y);
          blocks[indexFn(lx, y, lz)] =
            speck > 0.8 ? BlockType.OBSIDIAN : speck > 0.42 ? BlockType.SCORCHED_BASALT : BlockType.POLISHED_BASALT;
        }
      } else if (y === top && sample.region === 'outer') {
        const speck = n.detail.hash2D(wx * 3 + y, wz * 5 - y);
        blocks[indexFn(lx, y, lz)] =
          speck > 0.85 ? BlockType.PURPUR_BLOCK : speck > 0.5 ? BlockType.OBSIDIAN : BlockType.SCORCHED_BASALT;
      } else if (y <= bot + 1) {
        blocks[indexFn(lx, y, lz)] = BlockType.OBSIDIAN;
      } else {
        blocks[indexFn(lx, y, lz)] = BlockType.SCORCHED_BASALT;
      }
    } else {
      blocks[indexFn(lx, y, lz)] = BlockType.AIR;
    }
  }
}

/**
 * Stamps the original BLOCKVERSE End Sanctum:
 * - Central obsidian-purpur Guardian Seal & return gate altar
 * - Monolithic Arrival Gate terrace at (+44, 0)
 * - 8 sculpted tiered Energy Sphere pylons with obsidian buttresses & crown rings
 * - Outer shattered cosmic arches & monolithic shrines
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

  // 1. Central Guardian Sanctum Seal & Return Portal Dais at (0, END_BASE_Y + 1, 0)
  if (baseX <= 5 && baseX + chunkSize > -5 && baseZ <= 5 && baseZ + chunkSize > -5) {
    for (let dz = -4; dz <= 4; dz++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.hypot(dx, dz);
        if (d > 4.2) continue;
        const isRim = d > 2.5 && d <= 3.6;
        const isCornerBeacon = Math.abs(dx) === 3 && Math.abs(dz) === 3;
        if (dx === 0 && dz === 0) {
          for (let y = END_BASE_Y; y <= END_BASE_Y + 4; y++) {
            setLocal(0, y, 0, BlockType.OBSIDIAN);
          }
          setLocal(0, END_BASE_Y + 4, 0, BlockType.PURPUR_PILLAR);
          continue;
        }
        if (isCornerBeacon) {
          for (let y = END_BASE_Y + 1; y <= END_BASE_Y + 4; y++) {
            setLocal(dx, y, dz, BlockType.PURPUR_PILLAR);
          }
          setLocal(dx, END_BASE_Y + 5, dz, BlockType.LANTERN);
          continue;
        }
        if (isRim) {
          setLocal(dx, END_BASE_Y + 1, dz, BlockType.OBSIDIAN);
          setLocal(dx, END_BASE_Y + 2, dz, BlockType.POLISHED_BASALT);
        } else if (d <= 2.5) {
          setLocal(dx, END_BASE_Y + 1, dz, BlockType.BEDROCK);
          setLocal(
            dx,
            END_BASE_Y + 2,
            dz,
            exitPortalOpen ? BlockType.END_PORTAL : BlockType.AIR
          );
          for (let y = END_BASE_Y + 3; y <= END_BASE_Y + 8; y++) {
            setLocal(dx, y, dz, BlockType.AIR);
          }
        }
      }
    }
  }

  // 2. Arrival Sanctum Terrace & Twin Monoliths framing the boss arena (x = 41..47, z = -3..3)
  if (baseX <= 48 && baseX + chunkSize > 40 && baseZ <= 5 && baseZ + chunkSize > -5) {
    for (let wz = -3; wz <= 3; wz++) {
      for (let wx = 41; wx <= 47; wx++) {
        const isEdge = Math.abs(wz) === 3 || wx === 41 || wx === 47;
        setLocal(wx, END_BASE_Y, wz, isEdge ? BlockType.PURPUR_BLOCK : BlockType.OBSIDIAN);
        for (let dy = 1; dy <= 5; dy++) {
          setLocal(wx, END_BASE_Y + dy, wz, BlockType.AIR);
        }
      }
    }
    // Twin monolithic gateway pillars overlooking the central dais
    for (const sz of [-3, 3]) {
      for (let dy = 1; dy <= 7; dy++) {
        setLocal(42, END_BASE_Y + dy, sz, dy === 7 ? BlockType.LANTERN : BlockType.OBSIDIAN);
      }
      setLocal(42, END_BASE_Y + 6, sz === -3 ? -2 : 2, BlockType.PURPUR_BLOCK);
    }
    for (let wz = -1; wz <= 1; wz++) {
      setLocal(42, END_BASE_Y + 6, wz, BlockType.PURPUR_PILLAR);
    }
  }

  // 3. Causeway guidance lanterns leading players smoothly around the combat arena
  for (const offset of [16, 28, 36]) {
    const spots: Array<[number, number]> = [
      [offset, 3],
      [offset, -3],
      [-offset, 3],
      [-offset, -3],
      [3, offset],
      [-3, offset],
      [3, -offset],
      [-3, -offset],
    ];
    for (const [lx, lz] of spots) {
      setLocal(lx, END_BASE_Y + 1, lz, BlockType.POLISHED_BASALT);
      setLocal(lx, END_BASE_Y + 2, lz, BlockType.LANTERN);
    }
  }

  // 4. 8 Sculpted Tiered Energy Sphere Pylons (stepped bases, buttresses, crown altar)
  for (const pillar of getEndPillars()) {
    const r = pillar.radius;
    if (
      pillar.x + r + 2 < baseX ||
      pillar.x - r - 2 >= baseX + chunkSize ||
      pillar.z + r + 2 < baseZ ||
      pillar.z - r - 2 >= baseZ + chunkSize
    ) {
      continue;
    }
    // Broad stepped obsidian pedestal
    for (let dz = -r - 1; dz <= r + 1; dz++) {
      for (let dx = -r - 1; dx <= r + 1; dx++) {
        if (Math.abs(dx) === r + 1 && Math.abs(dz) === r + 1) continue;
        setLocal(pillar.x + dx, END_BASE_Y, pillar.z + dz, BlockType.OBSIDIAN);
        setLocal(pillar.x + dx, END_BASE_Y + 1, pillar.z + dz, BlockType.POLISHED_BASALT);
      }
    }
    // Tapered faceted spire shaft with purpur accent bands
    for (let y = END_BASE_Y + 2; y <= pillar.topY; y++) {
      const band = (y - END_BASE_Y) % 5 === 0;
      const shaftR = y > pillar.topY - 5 ? 1 : r;
      for (let dz = -shaftR; dz <= shaftR; dz++) {
        for (let dx = -shaftR; dx <= shaftR; dx++) {
          if (shaftR >= 2 && Math.abs(dx) === shaftR && Math.abs(dz) === shaftR) continue;
          const isEdge = Math.abs(dx) === shaftR || Math.abs(dz) === shaftR;
          setLocal(
            pillar.x + dx,
            y,
            pillar.z + dz,
            band && isEdge ? BlockType.PURPUR_PILLAR : BlockType.OBSIDIAN
          );
        }
      }
    }
    // Sculpted floating crown ring framing the Energy Sphere
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
        const isRing = Math.abs(dx) === 2 || Math.abs(dz) === 2;
        if (isRing) {
          setLocal(pillar.x + dx, pillar.topY, pillar.z + dz, BlockType.PURPUR_BLOCK);
        }
      }
    }
    setLocal(pillar.x, pillar.topY + 1, pillar.z, BlockType.POLISHED_BASALT);
  }

  // 5. Outer dark sanctum ruins: monolithic broken arches & obsidian obelisks
  for (let lz = 2; lz < chunkSize - 2; lz++) {
    for (let lx = 2; lx < chunkSize - 2; lx++) {
      const sample = samples[lz * chunkSize + lx];
      if (!sample.hasTerrain || sample.region !== 'outer') continue;
      const wx = baseX + lx;
      const wz = baseZ + lz;
      const r = n.base.hash2D(wx + 53, wz - 41);
      const top = sample.topY;
      if (top >= chunkHeight - 16) continue;
      if (r > 0.994) {
        // Tall dark obelisk crowned with violet lantern glow
        const h = 6 + Math.floor(n.base.hash2D(wx, wz) * 6);
        for (let dy = 1; dy <= h; dy++) {
          setLocal(
            wx,
            top + dy,
            wz,
            dy === h ? BlockType.LANTERN : dy % 3 === 0 ? BlockType.PURPUR_PILLAR : BlockType.OBSIDIAN
          );
        }
      } else if (r < 0.0022) {
        // Shattered Sanctum Archway
        for (let dy = 1; dy <= 8; dy++) {
          setLocal(wx - 2, top + dy, wz, BlockType.OBSIDIAN);
          setLocal(wx + 2, top + dy, wz, BlockType.OBSIDIAN);
        }
        for (let dx = -2; dx <= 2; dx++) {
          setLocal(wx + dx, top + 8, wz, dx === 0 ? BlockType.LANTERN : BlockType.PURPUR_BLOCK);
        }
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
      if (d <= 2.5) {
        out.push({ x: dx, y: END_BASE_Y + 2, z: dz });
      }
    }
  }
  return out;
}
