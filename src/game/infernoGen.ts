import * as THREE from 'three';
import { SeededNoise } from './noise';
import { BiomeType, BlockType, InfernoBiomeType } from './types';

export interface InfernoClimate {
  cont: number;
  temp: number;
  moist: number;
  ridge: number;
  riverRaw: number;
  frostRaw: number;
  crimsonRaw: number;
}

export interface InfernoNoises {
  base: SeededNoise;
  continent: SeededNoise;
  island: SeededNoise;
  temp: SeededNoise;
  moist: SeededNoise;
  warp: SeededNoise;
  anomaly: SeededNoise;
  cave: SeededNoise;
}

export function createInfernoNoises(seed: number): InfernoNoises {
  const s = seed ^ 0x51a9d3f;
  return {
    base: new SeededNoise(s + 101),
    continent: new SeededNoise(s + 104729),
    island: new SeededNoise(s + 55773),
    temp: new SeededNoise(s + 224737),
    moist: new SeededNoise(s + 350377),
    warp: new SeededNoise(s + 479909),
    anomaly: new SeededNoise(s + 771233),
    cave: new SeededNoise(s + 31337),
  };
}

export function sampleInfernoClimate(
  wx: number,
  wz: number,
  n: InfernoNoises
): InfernoClimate {
  const warpX = n.warp.fbm2D(wx * 0.001, wz * 0.001, 2) * 130;
  const warpZ = n.warp.fbm2D((wx - 277) * 0.001, (wz + 389) * 0.001, 2) * 130;
  const sx = wx + warpX;
  const sz = wz + warpZ;

  // Bounded Infernal Ocean with volcanic island chains (no endless empty water)
  let cont = n.continent.fbm2D(sx * 0.00165, sz * 0.00165, 3);
  if (cont < 0.06) {
    const isl = n.island.fbm2D(sx * 0.0054, sz * 0.0054, 3);
    const seaStack = n.island.fbm2D((sx + 713) * 0.0086, (sz - 499) * 0.0086, 2);
    cont += Math.max(0, isl + 0.02) * 1.68 + Math.max(0, seaStack - 0.12) * 1.25;
  }
  if (cont < -0.22) {
    cont = -0.22 + (cont + 0.22) * 0.4;
  }

  const temp = n.temp.fbm2D((sx + 910) * 0.00068, (sz - 740) * 0.00068, 3);
  const moist = n.moist.fbm2D((sx - 1420) * 0.00072, (sz + 1180) * 0.00072, 3);
  const ridge = n.base.fbm2D((sx - 500) * 0.00125, (sz + 430) * 0.00125, 3);
  const riverRaw = Math.abs(n.base.fbm2D((sx + 210) * 0.00105, (sz - 190) * 0.00105, 2));
  const frostRaw = n.anomaly.fbm2D((sx + 3200) * 0.0012, (sz - 2800) * 0.0012, 2);
  const crimsonRaw = n.anomaly.fbm2D((sx - 2100) * 0.0011, (sz + 2500) * 0.0011, 2);

  return { cont, temp, moist, ridge, riverRaw, frostRaw, crimsonRaw };
}

export function getInfernoBiomeFromClimate(c: InfernoClimate): InfernoBiomeType {
  // 1. Infernal Ocean (bounded dark mineral sea with volcanic islands)
  if (c.cont < -0.07) return 'Infernal Ocean';

  // 2. Supernatural rare Frozen Inferno (~2-4% of landmass)
  if (c.cont > 0.02 && c.frostRaw > 0.435) return 'Frozen Inferno';

  // 3. Dramatic Obsidian Highlands mountain ranges
  if (c.ridge > 0.175) return 'Obsidian Highlands';

  // 4. Crimson Caverns (exposed sunken caldera ecosystems & deep fungal valleys)
  if (c.cont > 0.02 && c.crimsonRaw > 0.21) return 'Crimson Caverns';

  // 5. Sulfur Marshes (low moist ochre wetlands)
  if (c.moist > 0.12 && c.temp > -0.06) return 'Sulfur Marshes';

  // 6. Ember Forest (warm glowing canopy groves)
  if (c.moist > 0.03 && c.temp <= 0.08) return 'Ember Forest';

  // 7. Ashen Wastes (arid dark ash dunes)
  if (c.temp < -0.03 && c.moist <= 0.03) return 'Ashen Wastes';

  // 8. Lava Fields (volcanic basalt flats with lava rivers & lakes)
  return 'Lava Fields';
}

export function getInfernoTerrainHeightFromClimate(
  wx: number,
  wz: number,
  c: InfernoClimate,
  biome: BiomeType,
  n: InfernoNoises,
  waterLevel: number,
  chunkHeight: number
): number {
  const base = n.base.fbm2D(wx * 0.0095, wz * 0.0095, 4, 0.5, 2.04);
  const detail = n.base.fbm2D(wx * 0.032, wz * 0.032, 2) * 3.2;

  const seamH = waterLevel + 0.6 + base * 2.8 + detail * 0.3;

  // Infernal Ocean floor -> smooth shoreline ramp
  if (c.cont < -0.055) {
    const oceanT = THREE.MathUtils.clamp((c.cont + 0.055) / -0.22, 0, 1);
    const floorH = waterLevel - 1.2 - oceanT * 18 + base * 3.5 + detail * 0.4;
    return Math.max(26, Math.min(chunkHeight - 16, Math.floor(floorH)));
  }

  const landRamp = THREE.MathUtils.clamp((c.cont + 0.055) / 0.18, 0, 1);
  const ridgeBoost = Math.max(0, (c.ridge - 0.12) * 2.8);
  const peakH = ridgeBoost * ridgeBoost * 26;

  let h = waterLevel + 1.8 + landRamp * 8.4 + base * 8.8 + detail + peakH;

  if (biome === 'Sulfur Marshes') {
    h = THREE.MathUtils.lerp(h, waterLevel + 0.4 + detail * 0.45, 0.72);
  } else if (biome === 'Ashen Wastes') {
    const dune = Math.sin(wx * 0.068 + detail * 0.6) * 2.4;
    h = THREE.MathUtils.lerp(h, waterLevel + 5.8 + base * 6.0 + dune, 0.5);
  } else if (biome === 'Lava Fields') {
    h = THREE.MathUtils.lerp(h, waterLevel + 4.4 + base * 5.2 + detail * 0.5, 0.55);
  } else if (biome === 'Crimson Caverns') {
    // Dramatic sunken fungal basin flanked by steep crimson ledges
    h = THREE.MathUtils.lerp(h, waterLevel + 3.2 + base * 4.8 + detail * 0.6, 0.6);
  } else if (biome === 'Frozen Inferno') {
    // Elevated supernatural crystalline plateau
    h = THREE.MathUtils.lerp(h, waterLevel + 10.2 + base * 6.5 + detail * 0.7, 0.5);
  } else if (biome === 'Obsidian Highlands') {
    h += Math.max(0, ridgeBoost) * 9.5;
  }

  // Winding molten lava rivers carved through Lava Fields & Ashen Wastes
  if (
    (biome === 'Lava Fields' || biome === 'Ashen Wastes' || biome === 'Ember Forest') &&
    c.riverRaw < 0.044 &&
    c.ridge < 0.2
  ) {
    const t = 1 - c.riverRaw / 0.044;
    const carve = t * t * (h - (waterLevel - 3.5));
    h -= Math.max(0, carve);
  }

  // Smooth coastline seam ramp into Infernal Ocean
  if (c.cont < 0.015) {
    const ct = THREE.MathUtils.clamp((c.cont + 0.055) / 0.07, 0, 1);
    const smooth = ct * ct * (3 - 2 * ct);
    h = THREE.MathUtils.lerp(seamH, h, smooth);
  }

  return Math.max(26, Math.min(chunkHeight - 10, Math.floor(h)));
}

export function fillInfernoColumn(
  blocks: Uint8Array,
  indexFn: (lx: number, y: number, lz: number) => number,
  lx: number,
  lz: number,
  wx: number,
  wz: number,
  h: number,
  biome: BiomeType,
  c: InfernoClimate,
  n: InfernoNoises,
  waterLevel: number,
  chunkHeight: number,
  onGlowBlock?: (wx: number, y: number, wz: number) => void
) {
  const isMoltenRiver =
    (biome === 'Lava Fields' || biome === 'Ashen Wastes' || biome === 'Ember Forest') &&
    c.riverRaw < 0.036 &&
    h <= waterLevel;
  const isSulfurPool = biome === 'Sulfur Marshes' && h < waterLevel;
  const isFrozenPool = biome === 'Frozen Inferno' && h <= waterLevel + 1;

  for (let y = 0; y < chunkHeight; y++) {
    let block = BlockType.AIR;

    if (y === 0) {
      block = BlockType.BEDROCK;
    } else if (y <= h) {
      if (y === h) {
        const roll = n.base.hash2D(wx, wz);
        if (h <= waterLevel - 1) {
          if (biome === 'Infernal Ocean') {
            block = roll > 0.72 ? BlockType.OBSIDIAN : BlockType.SCORCHED_BASALT;
          } else if (biome === 'Sulfur Marshes') {
            block = BlockType.SULFUR_ROCK;
          } else if (biome === 'Frozen Inferno') {
            block = BlockType.RIME_ICE;
          } else if (isMoltenRiver) {
            block = BlockType.MAGMA;
          } else {
            block = roll > 0.65 ? BlockType.MAGMA : BlockType.SCORCHED_BASALT;
          }
        } else {
          switch (biome) {
            case 'Lava Fields':
              block =
                roll > 0.94
                  ? BlockType.MAGMA
                  : roll > 0.84
                    ? BlockType.VOLCANIC_ROCK
                    : BlockType.SCORCHED_BASALT;
              break;
            case 'Ashen Wastes':
              block = roll > 0.62 ? BlockType.ASH_BLOCK : BlockType.ASH_SOIL;
              break;
            case 'Ember Forest':
              block = roll > 0.88 ? BlockType.ASH_SOIL : BlockType.INFERNAL_SOIL;
              break;
            case 'Obsidian Highlands':
              block =
                roll > 0.92
                  ? BlockType.GLOWING_OBSIDIAN
                  : roll > 0.45
                    ? BlockType.FRACTURED_OBSIDIAN
                    : BlockType.SCORCHED_BASALT;
              break;
            case 'Sulfur Marshes':
              block = roll > 0.74 ? BlockType.SULFUR_ROCK : BlockType.SULFUR_SOIL;
              break;
            case 'Crimson Caverns':
              block =
                roll > 0.92
                  ? BlockType.CRIMSON_CRYSTAL
                  : roll > 0.7
                    ? BlockType.INFERNAL_SOIL
                    : BlockType.INFERNAL_STONE;
              break;
            case 'Frozen Inferno':
              block =
                roll > 0.84
                  ? BlockType.RIME_ICE
                  : roll > 0.66
                    ? BlockType.FROST_OBSIDIAN
                    : BlockType.FROST_ASH;
              break;
            default:
              block = BlockType.SCORCHED_BASALT;
              break;
          }
        }
      } else if (y >= h - 3) {
        if (biome === 'Ashen Wastes') block = BlockType.ASH_BLOCK;
        else if (biome === 'Sulfur Marshes') block = BlockType.SULFUR_ROCK;
        else if (biome === 'Obsidian Highlands') block = BlockType.FRACTURED_OBSIDIAN;
        else if (biome === 'Frozen Inferno') block = BlockType.FROST_OBSIDIAN;
        else if (biome === 'Lava Fields') block = BlockType.SCORCHED_BASALT;
        else block = BlockType.INFERNAL_STONE;
      } else {
        block = BlockType.INFERNAL_STONE;
        const oreN = n.cave.noise3D(wx * 0.16, y * 0.16, wz * 0.16);
        const veinN = n.cave.noise3D(wx * 0.24 + 61, y * 0.24, wz * 0.24 - 43);
        if (y <= 26 && veinN > 0.56) {
          block = BlockType.CRIMSON_CRYSTAL;
        } else if (y <= 42 && oreN > 0.51) {
          block = BlockType.IGNITE_ORE;
        } else if (oreN < -0.49) {
          block = BlockType.INFERNO_QUARTZ_ORE;
        } else if (biome === 'Sulfur Marshes' && veinN < -0.46) {
          block = BlockType.SULFUR_ORE;
        } else if (biome === 'Frozen Inferno' && y > h - 14 && veinN < -0.42) {
          block = BlockType.RIME_ICE;
        } else if (biome === 'Obsidian Highlands' && y > h - 18 && oreN > 0.34) {
          block = BlockType.OBSIDIAN;
        } else if (veinN > 0.45 && y < 18) {
          block = BlockType.MAGMA;
        }
      }

      // Deep Inferno 3D cave network (with Crimson Cavern chambers & magma pools below y=14)
      if (y > 2 && y < h - 2 && y < waterLevel + 18) {
        const c1 = n.cave.noise3D(wx * 0.044, y * 0.062, wz * 0.044);
        const c2 = n.cave.noise3D((wx + 140) * 0.052, y * 0.068, (wz - 95) * 0.052);
        const cw = biome === 'Crimson Caverns' || y < 30 ? 0.08 : 0.06;
        const ch = biome === 'Crimson Caverns' || y < 30 ? 0.098 : 0.078;
        const protectSea = biome === 'Infernal Ocean' && y > h - 6;
        if (!protectSea && Math.abs(c1) < cw && Math.abs(c2) < ch) {
          block = y <= 14 ? BlockType.LAVA : BlockType.AIR;
        }
      }
    } else if (y <= waterLevel) {
      if (isMoltenRiver) {
        block = BlockType.LAVA;
        if (y === waterLevel && (wx & 3) === 0 && (wz & 3) === 0 && onGlowBlock) {
          onGlowBlock(wx, y, wz);
        }
      } else if (isFrozenPool) {
        block = y === waterLevel ? BlockType.RIME_ICE : BlockType.WATER;
      } else if (biome === 'Infernal Ocean' || isSulfurPool) {
        block = BlockType.WATER;
      } else if (biome === 'Lava Fields' && h <= waterLevel - 1) {
        block = BlockType.LAVA;
      }
    }

    blocks[indexFn(lx, y, lz)] = block;
  }
}

export function populateInfernoFlora(
  blocks: Uint8Array,
  indexFn: (lx: number, y: number, lz: number) => number,
  heights: Int16Array,
  biomes: BiomeType[],
  baseX: number,
  baseZ: number,
  n: InfernoNoises,
  waterLevel: number,
  chunkSize: number,
  chunkHeight: number
) {
  for (let lz = 2; lz < chunkSize - 2; lz++) {
    for (let lx = 2; lx < chunkSize - 2; lx++) {
      const wx = baseX + lx;
      const wz = baseZ + lz;
      const h = heights[lz * chunkSize + lx];
      const biome = biomes[lz * chunkSize + lx];
      if (h <= waterLevel || h >= chunkHeight - 12) continue;

      const surf = blocks[indexFn(lx, h, lz)];
      if (surf === BlockType.LAVA || surf === BlockType.MAGMA || surf === BlockType.WATER) continue;
      const r = n.base.hash2D(wx, wz);

      if (biome === 'Ember Forest') {
        if (r > 0.945 && surf === BlockType.INFERNAL_SOIL) {
          const trunkH = 5 + Math.floor(n.base.hash2D(wx + 11, wz - 7) * 4);
          for (let dy = 1; dy <= trunkH; dy++) {
            if (h + dy < chunkHeight - 1) blocks[indexFn(lx, h + dy, lz)] = BlockType.EMBER_LOG;
          }
          const topY = h + trunkH;
          for (let dy = -1; dy <= 2; dy++) {
            const rad = dy === 2 ? 1 : 2;
            for (let dz = -rad; dz <= rad; dz++) {
              for (let dx = -rad; dx <= rad; dx++) {
                if (dx === 0 && dz === 0 && dy <= 0) continue;
                if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && dy !== 0) continue;
                const tx = lx + dx;
                const ty = topY + dy;
                const tz = lz + dz;
                if (tx >= 0 && tx < chunkSize && tz >= 0 && tz < chunkSize && ty < chunkHeight - 1) {
                  const idx = indexFn(tx, ty, tz);
                  if (blocks[idx] === BlockType.AIR) blocks[idx] = BlockType.EMBER_LEAVES;
                }
              }
            }
          }
        } else if (r < 0.035) {
          blocks[indexFn(lx, h + 1, lz)] = BlockType.GLOW_CAP;
        } else if (r > 0.035 && r < 0.06) {
          blocks[indexFn(lx, h + 1, lz)] = BlockType.INFERNAL_FLOWER;
        }
      } else if (biome === 'Crimson Caverns') {
        if (r > 0.962) {
          const stemH = 4 + Math.floor(n.base.hash2D(wx - 17, wz + 29) * 3);
          for (let dy = 1; dy <= stemH; dy++) {
            if (h + dy < chunkHeight - 1) blocks[indexFn(lx, h + dy, lz)] = BlockType.CRIMSON_STEM;
          }
          const topY = h + stemH;
          for (let dz = -2; dz <= 2; dz++) {
            for (let dx = -2; dx <= 2; dx++) {
              if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
              const tx = lx + dx;
              const tz = lz + dz;
              if (tx >= 0 && tx < chunkSize && tz >= 0 && tz < chunkSize && topY < chunkHeight - 1) {
                blocks[indexFn(tx, topY, tz)] = BlockType.CRIMSON_FUNGI_BLOCK;
                if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1 && topY + 1 < chunkHeight - 1) {
                  blocks[indexFn(tx, topY + 1, tz)] = BlockType.CRIMSON_FUNGI_BLOCK;
                }
              }
            }
          }
        } else if (r < 0.055) {
          blocks[indexFn(lx, h + 1, lz)] = BlockType.GLOW_CAP;
        } else if (r > 0.055 && r < 0.072) {
          blocks[indexFn(lx, h + 1, lz)] = BlockType.CRIMSON_CRYSTAL;
        }
      } else if (biome === 'Ashen Wastes') {
        if (r < 0.03) {
          blocks[indexFn(lx, h + 1, lz)] = BlockType.ASH_SHRUB;
        } else if (r > 0.985) {
          // Basalt ash cairn pillar
          const ph = 2 + Math.floor(n.base.hash2D(wx + 3, wz - 5) * 3);
          for (let dy = 1; dy <= ph; dy++) {
            if (h + dy < chunkHeight - 1) blocks[indexFn(lx, h + dy, lz)] = BlockType.SCORCHED_BASALT;
          }
        }
      } else if (biome === 'Lava Fields') {
        if (r > 0.986) {
          const ph = 2 + Math.floor(n.base.hash2D(wx + 19, wz + 23) * 4);
          for (let dy = 1; dy <= ph; dy++) {
            if (h + dy < chunkHeight - 1) {
              blocks[indexFn(lx, h + dy, lz)] = dy === ph ? BlockType.GLOWING_OBSIDIAN : BlockType.SCORCHED_BASALT;
            }
          }
        } else if (r < 0.015) {
          blocks[indexFn(lx, h + 1, lz)] = BlockType.INFERNAL_FLOWER;
        }
      } else if (biome === 'Sulfur Marshes') {
        if (r < 0.055) {
          blocks[indexFn(lx, h + 1, lz)] = BlockType.SULFUR_REED;
        }
      } else if (biome === 'Frozen Inferno') {
        if (r > 0.982) {
          const spireH = 3 + Math.floor(n.base.hash2D(wx + 41, wz - 37) * 5);
          for (let dy = 1; dy <= spireH; dy++) {
            if (h + dy < chunkHeight - 1) blocks[indexFn(lx, h + dy, lz)] = BlockType.RIME_ICE;
          }
        } else if (r < 0.045) {
          blocks[indexFn(lx, h + 1, lz)] = BlockType.FROST_FERN;
        }
      } else if (biome === 'Obsidian Highlands') {
        if (r > 0.988) {
          const spireH = 3 + Math.floor(n.base.hash2D(wx - 23, wz + 47) * 5);
          for (let dy = 1; dy <= spireH; dy++) {
            if (h + dy < chunkHeight - 1) {
              blocks[indexFn(lx, h + dy, lz)] =
                dy === spireH ? BlockType.GLOWING_OBSIDIAN : BlockType.FRACTURED_OBSIDIAN;
            }
          }
        }
      }
    }
  }
}
