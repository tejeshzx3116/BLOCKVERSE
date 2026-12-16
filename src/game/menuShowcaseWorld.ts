import * as THREE from 'three';
import { BLOCK_DEFS, isBlockTransparent } from './blocks';
import { MobSpeciesId } from './mobs/mobRegistry';
import { getTileUVs } from './textures';
import { BlockType } from './types';

export const SHOWCASE_SIZE_X = 72;
export const SHOWCASE_SIZE_Y = 44;
export const SHOWCASE_SIZE_Z = 72;
export const SHOWCASE_HALF_X = SHOWCASE_SIZE_X / 2;
export const SHOWCASE_HALF_Z = SHOWCASE_SIZE_Z / 2;

export type ShowcaseQuadrant = 'jungle' | 'mesa' | 'ice' | 'volcano';

export interface ShowcasePerchPoint {
  x: number;
  y: number;
  z: number;
  biome: ShowcaseQuadrant;
}

export interface ShowcaseMobSpawn {
  species: MobSpeciesId;
  variant: string;
  markVariant?: string;
  x: number;
  y: number;
  z: number;
  homeRadius: number;
  quadrant: ShowcaseQuadrant;
  isHostile: boolean;
}

export interface ShowcasePoint {
  x: number;
  y: number;
  z: number;
}

export interface FoliagePlacement {
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  colorHex: number;
  phase: number;
  swayAmp: number;
  kind: 'canopy' | 'palm_frond' | 'grass';
  rotY: number;
  tiltX: number;
}

export interface CrystalSpireSpec {
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  tiltX: number;
  tiltZ: number;
  rotY: number;
  colorHex: number;
}

export interface WaterfallColumnSpec {
  x: number;
  topY: number;
  bottomY: number;
  z: number;
  width: number;
  facingX: number;
  facingZ: number;
  icy: boolean;
}

// Special internal voxel codes above standard BlockType values for custom visual meshes
const SPECIAL_LAVA = 200;
const SPECIAL_WATER = 201;

// Deterministic PRNG for repeatable, crisp island composition
function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(x: number, z: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise2D(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);

  const a = hash2D(xi, zi);
  const b = hash2D(xi + 1, zi);
  const c = hash2D(xi, zi + 1);
  const d = hash2D(xi + 1, zi + 1);

  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm2D(x: number, z: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += smoothNoise2D(x * freq, z * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

interface FaceDef {
  dir: [number, number, number];
  corners: Array<[number, number, number]>;
  uvs: Array<[number, number]>;
  slot: 'top' | 'bottom' | 'side';
  shade: number;
  aoAxisU: [number, number, number];
  aoAxisV: [number, number, number];
}

const FACES: FaceDef[] = [
  {
    dir: [0, 1, 0],
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    slot: 'top',
    shade: 1.0,
    aoAxisU: [1, 0, 0],
    aoAxisV: [0, 0, -1],
  },
  {
    dir: [0, -1, 0],
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    slot: 'bottom',
    shade: 0.54,
    aoAxisU: [1, 0, 0],
    aoAxisV: [0, 0, 1],
  },
  {
    dir: [1, 0, 0],
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    slot: 'side',
    shade: 0.86,
    aoAxisU: [0, 0, -1],
    aoAxisV: [0, 1, 0],
  },
  {
    dir: [-1, 0, 0],
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    slot: 'side',
    shade: 0.78,
    aoAxisU: [0, 0, 1],
    aoAxisV: [0, 1, 0],
  },
  {
    dir: [0, 0, 1],
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    slot: 'side',
    shade: 0.92,
    aoAxisU: [1, 0, 0],
    aoAxisV: [0, 1, 0],
  },
  {
    dir: [0, 0, -1],
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    slot: 'side',
    shade: 0.74,
    aoAxisU: [-1, 0, 0],
    aoAxisV: [0, 1, 0],
  },
];

export interface ShowcaseWorldData {
  voxels: Uint8Array;
  surfaceHeight: Int16Array;
  quadrantGrid: Uint8Array; // 0=jungle, 1=mesa, 2=ice, 3=volcano
  treePerches: ShowcasePerchPoint[];
  mobSpawns: ShowcaseMobSpawn[];
  foliage: FoliagePlacement[];
  crystalSpires: CrystalSpireSpec[];
  waterfalls: WaterfallColumnSpec[];
  waterfallSplashes: ShowcasePoint[];
  lanternPoints: ShowcasePoint[];
  lavaLightPoints: ShowcasePoint[];
  getVoxel: (wx: number, wy: number, wz: number) => number;
  getSurfaceY: (wx: number, wz: number) => number | null;
  getQuadrantAt: (wx: number, wz: number) => ShowcaseQuadrant;
  isWalkableSolid: (wx: number, wz: number) => boolean;
}

function quadrantFromWeights(wJungle: number, wMesa: number, wIce: number, wVolcano: number): ShowcaseQuadrant {
  if (wVolcano >= wJungle && wVolcano >= wMesa && wVolcano >= wIce) return 'volcano';
  if (wIce >= wJungle && wIce >= wMesa && wIce >= wVolcano) return 'ice';
  if (wMesa >= wJungle && wMesa >= wIce && wMesa >= wVolcano) return 'mesa';
  return 'jungle';
}

function quadrantToCode(q: ShowcaseQuadrant): number {
  if (q === 'mesa') return 1;
  if (q === 'ice') return 2;
  if (q === 'volcano') return 3;
  return 0;
}

function codeToQuadrant(c: number): ShowcaseQuadrant {
  if (c === 1) return 'mesa';
  if (c === 2) return 'ice';
  if (c === 3) return 'volcano';
  return 'jungle';
}

/**
 * Generates ONE continuous, seamless 4-biome floating voxel world directly matching
 * the BLOCKVERSE reference landscape:
 * - Center/Foreground (+Z): Lush emerald jungle valley, terraced green hills, winding turquoise river, waterfalls, blue-roofed huts
 * - Left (-X): Dark obsidian/basalt volcanic peak, molten orange-gold lava rivers, crimson trees, cave mouths
 * - Back (-Z): Towering warm golden sandstone mesa crowned with golden temple arches & lanterns
 * - Right (+X): Translucent electric-blue crystal ice spires, snow plateaus, frosted spruce pines, icy waterfalls
 */
export function buildShowcaseWorldData(): ShowcaseWorldData {
  const rng = createRng(20261209);
  const voxels = new Uint8Array(SHOWCASE_SIZE_X * SHOWCASE_SIZE_Y * SHOWCASE_SIZE_Z);
  const surfaceHeight = new Int16Array(SHOWCASE_SIZE_X * SHOWCASE_SIZE_Z).fill(-1);
  const quadrantGrid = new Uint8Array(SHOWCASE_SIZE_X * SHOWCASE_SIZE_Z);

  const treePerches: ShowcasePerchPoint[] = [];
  const foliage: FoliagePlacement[] = [];
  const crystalSpires: CrystalSpireSpec[] = [];
  const waterfalls: WaterfallColumnSpec[] = [];
  const waterfallSplashes: ShowcasePoint[] = [];
  const lanternPoints: ShowcasePoint[] = [];
  const lavaLightPoints: ShowcasePoint[] = [];

  const idx3 = (gx: number, gy: number, gz: number) =>
    (gy * SHOWCASE_SIZE_Z + gz) * SHOWCASE_SIZE_X + gx;
  const idx2 = (gx: number, gz: number) => gz * SHOWCASE_SIZE_X + gx;

  const setV = (wx: number, wy: number, wz: number, block: number) => {
    const gx = Math.floor(wx + SHOWCASE_HALF_X);
    const gy = Math.floor(wy);
    const gz = Math.floor(wz + SHOWCASE_HALF_Z);
    if (
      gx < 0 ||
      gx >= SHOWCASE_SIZE_X ||
      gy < 0 ||
      gy >= SHOWCASE_SIZE_Y ||
      gz < 0 ||
      gz >= SHOWCASE_SIZE_Z
    ) {
      return;
    }
    voxels[idx3(gx, gy, gz)] = block;
  };

  const getV = (wx: number, wy: number, wz: number): number => {
    const gx = Math.floor(wx + SHOWCASE_HALF_X);
    const gy = Math.floor(wy);
    const gz = Math.floor(wz + SHOWCASE_HALF_Z);
    if (
      gx < 0 ||
      gx >= SHOWCASE_SIZE_X ||
      gy < 0 ||
      gy >= SHOWCASE_SIZE_Y ||
      gz < 0 ||
      gz >= SHOWCASE_SIZE_Z
    ) {
      return BlockType.AIR;
    }
    return voxels[idx3(gx, gy, gz)];
  };

  // River centerline x(z) winding smoothly from sunlit upper terrace through central valley to front cliffs
  const riverCenterX = (z: number) =>
    Math.sin(z * 0.145 + 0.35) * 4.4 + Math.cos(z * 0.08) * 1.4 - 0.5;

  // River water surface elevation stepping down smoothly in terraced pools
  const riverWaterLevel = (z: number) => {
    if (z < -6) return 15;
    if (z < 3) return 14;
    if (z < 12) return 13;
    return 12;
  };

  // Lava stream centerline winding from volcano peak (-21, -5) down toward lower left shelf
  const lavaStreamZ = (x: number) =>
    -4.5 + Math.sin((x + 22) * 0.22) * 3.8 + (x + 22) * 0.36;

  // 1. Sculpt continuous floating island terrain across all four smoothly blended biomes
  for (let gz = 0; gz < SHOWCASE_SIZE_Z; gz++) {
    const wz = gz - SHOWCASE_HALF_Z;
    for (let gx = 0; gx < SHOWCASE_SIZE_X; gx++) {
      const wx = gx - SHOWCASE_HALF_X;

      // Organic floating island perimeter mask
      const angle = Math.atan2(wz, wx);
      const edgeNoise =
        (fbm2D(Math.cos(angle) * 2.1 + 4, Math.sin(angle) * 2.1 + 4, 3) - 0.5) * 5.2;
      const dist = Math.hypot(wx * 0.96, wz * 1.02);
      const maxRadius = 31.8 + edgeNoise;
      if (dist > maxRadius) continue;

      const edgeRatio = dist / maxRadius;
      const n1 = fbm2D(wx * 0.065 + 11.3, wz * 0.065 - 7.1, 3);
      const n2 = fbm2D(wx * 0.14 - 3.7, wz * 0.14 + 5.2, 2);

      // Continuous spatial biome influence weights (all connected into ONE island)
      // Volcano on Left (-X, slight -Z/+Z)
      const dVolcano = Math.hypot((wx + 20.5) * 0.95, (wz + 3.5) * 0.85);
      const wVolcano =
        smoothstep(22.5, 6.5, dVolcano) * smoothstep(-4, -14, wx + (n1 - 0.5) * 5);

      // Golden Sandstone Mesa on Back (-Z)
      const dMesa = Math.hypot(wx * 0.78, (wz + 21.5) * 0.95);
      const wMesa =
        smoothstep(24.0, 7.5, dMesa) * smoothstep(-4, -13, wz + (n2 - 0.5) * 4.5);

      // Crystal Ice & Snow Peaks on Right (+X)
      const dIce = Math.hypot((wx - 20.5) * 0.92, (wz + 1.5) * 0.85);
      const wIce =
        smoothstep(23.5, 7.0, dIce) * smoothstep(4, 13.5, wx + (n1 - 0.5) * 5);

      // Lush Jungle Valley in Center & Foreground (+Z)
      const wJungle = Math.max(0.18, 1.0 - Math.min(1, wVolcano * 0.95 + wMesa * 0.92 + wIce * 0.95));
      const quadrant = quadrantFromWeights(wJungle, wMesa, wIce, wVolcano);
      quadrantGrid[idx2(gx, gz)] = quadrantToCode(quadrant);

      // Base valley elevation with gentle terraced emerald hills
      let height = 14.2 + (n1 - 0.45) * 5.2 + (n2 - 0.5) * 2.1;
      // Foreground rugged terraced cliffs framing the river valley
      if (wz > 14 && Math.abs(wx) > 5) {
        height += smoothstep(14, 24, wz) * smoothstep(5, 16, Math.abs(wx)) * 3.4;
      }

      // Volcano dramatic jagged spire peak on left (-21, -5)
      const peakDist = Math.hypot((wx + 21.5) * 1.05, (wz + 5.0) * 1.0);
      const volcanoCone = Math.max(0, 1 - peakDist / 13.5);
      const volcanoPeak =
        Math.pow(volcanoCone, 1.55) * (17.5 + n2 * 4.2) +
        wVolcano * (2.6 + (n1 - 0.5) * 3.5);
      // Crater indentation at the very tip of the volcano
      const craterDip = peakDist < 2.6 ? (2.6 - peakDist) * 1.45 : 0;

      // Golden Sandstone stepped mountain citadel at back (0, -22)
      const mesaDist = Math.hypot(wx * 0.72, (wz + 22.0) * 0.96);
      const mesaSlope = Math.max(0, 1 - mesaDist / 18.0);
      const mesaStepped = Math.floor(Math.pow(mesaSlope, 1.25) * 7.5) * 2.15;
      const mesaRise = mesaStepped + wMesa * (2.5 + n2 * 1.6);

      // Snowy crystalline highland terraces on right (+20, -2)
      const iceDist = Math.hypot((wx - 21.0) * 0.92, (wz + 1.5) * 0.82);
      const iceTerrace = Math.floor(Math.max(0, 1 - iceDist / 18.0) * 5.2) * 2.0;
      const iceRise = iceTerrace + wIce * (2.6 + n1 * 2.2);

      height += volcanoPeak - craterDip + mesaRise + iceRise;

      // Gentle rounding down near outer island rim so cliffs feel natural
      if (edgeRatio > 0.82) {
        const drop = smoothstep(0.82, 1.0, edgeRatio);
        height -= drop * 4.2;
      }

      // Carve winding emerald river & terraced pools down the lush central valley
      const rx = riverCenterX(wz);
      const distToRiver = Math.abs(wx - rx);
      const inRiverSpan = wz >= -12 && wz <= 26;
      const poolCenter1 = Math.hypot(wx - 0.5, wz - 6.5);
      const poolCenter2 = Math.hypot(wx - 2.0, wz + 5.5);
      const riverHalfWidth =
        2.1 +
        (poolCenter1 < 4.5 ? 2.4 * (1 - poolCenter1 / 4.5) : 0) +
        (poolCenter2 < 4.2 ? 2.0 * (1 - poolCenter2 / 4.2) : 0);

      let isRiverBed = false;
      let localWaterY = 0;
      if (inRiverSpan && distToRiver < riverHalfWidth && wVolcano < 0.45 && wIce < 0.45) {
        const bankFactor = smoothstep(riverHalfWidth, riverHalfWidth * 0.42, distToRiver);
        localWaterY = riverWaterLevel(wz);
        const carved = localWaterY - 1.7;
        height = height * (1 - bankFactor) + carved * bankFactor;
        if (distToRiver < riverHalfWidth * 0.78) {
          isRiverBed = true;
        }
      }

      // Frozen pond in snowy crystal biome
      const icePondDist = Math.hypot(wx - 17.5, wz - 6.5);
      let isIcePond = false;
      if (icePondDist < 4.0 && wIce > 0.35) {
        const pf = smoothstep(4.0, 2.2, icePondDist);
        height = height * (1 - pf) + 16.5 * pf;
        if (icePondDist < 3.1) isIcePond = true;
      }

      // Lava river channel down the volcanic slopes
      const lz = lavaStreamZ(wx);
      const distToLava = Math.abs(wz - lz);
      const onVolcanoLava =
        (wx >= -27 && wx <= -10 && distToLava < 1.65 && wVolcano > 0.35) ||
        (peakDist < 2.35 && height > 22);
      if (onVolcanoLava) {
        height -= 0.7;
      }

      const topY = clamp(Math.round(height), 6, SHOWCASE_SIZE_Y - 6);

      // Tapered rocky floating-island underside (craggy cone beneath the rim)
      const undersideNoise = (n2 - 0.5) * 4.0;
      const bottomY = clamp(
        Math.round(4 + Math.pow(edgeRatio, 1.85) * 10.5 + undersideNoise),
        2,
        Math.max(2, topY - 2)
      );

      for (let y = bottomY; y <= topY; y++) {
        let block: number = BlockType.STONE;
        const depth = topY - y;

        if (quadrant === 'volcano') {
          if (depth === 0) {
            block = onVolcanoLava
              ? SPECIAL_LAVA
              : peakDist < 7.5 || n2 > 0.56
                ? BlockType.OBSIDIAN
                : BlockType.CONCRETE_SLATE;
          } else if (depth <= 2) {
            block = n1 > 0.5 ? BlockType.OBSIDIAN : BlockType.ANDESITE;
          } else {
            block = BlockType.STONE;
          }
        } else if (quadrant === 'mesa') {
          if (depth === 0) {
            block = n2 > 0.45 ? BlockType.SANDSTONE : BlockType.SAND;
          } else if (depth <= 2) {
            block = depth === 1 && n1 > 0.55 ? BlockType.RED_SAND : BlockType.SANDSTONE;
          } else {
            block = y % 4 === 0 ? BlockType.GRANITE : BlockType.STONE;
          }
        } else if (quadrant === 'ice') {
          if (depth === 0) {
            block = isIcePond ? BlockType.ICE : BlockType.SNOW;
          } else if (depth === 1) {
            block = n2 > 0.55 ? BlockType.ICE : BlockType.SNOW;
          } else if (depth <= 3) {
            block = BlockType.DIORITE;
          } else {
            block = BlockType.STONE;
          }
        } else {
          // Lush jungle & terraced emerald hills
          if (depth === 0) {
            if (isRiverBed) {
              block = BlockType.SAND;
            } else if (edgeRatio > 0.87 && n2 > 0.46) {
              block = BlockType.MOSSY_STONE;
            } else {
              block = BlockType.GRASS;
            }
          } else if (depth <= 2) {
            block = isRiverBed ? BlockType.CLAY : BlockType.DIRT;
          } else if (depth === 3 && n1 > 0.52) {
            block = BlockType.MOSSY_STONE;
          } else {
            block = BlockType.STONE;
          }
        }

        // Exposed rocky cliff walls look crisp with stratified stone/mossy stone
        if (depth === 0 && edgeRatio > 0.91 && quadrant === 'jungle') {
          block = n1 > 0.5 ? BlockType.STONE : BlockType.MOSSY_STONE;
        }

        setV(wx, y, wz, block);
      }

      // Fill river water up to localWaterY
      if (isRiverBed && localWaterY > topY) {
        for (let wy = topY + 1; wy <= localWaterY; wy++) {
          setV(wx, wy, wz, SPECIAL_WATER);
        }
        surfaceHeight[idx2(gx, gz)] = localWaterY;
      } else {
        surfaceHeight[idx2(gx, gz)] = topY;
      }

      // Add glowing lava pool patches near volcanic base
      if (quadrant === 'volcano' && !onVolcanoLava && topY <= 18 && n2 > 0.78 && distToLava < 5.5) {
        setV(wx, topY, wz, SPECIAL_LAVA);
      }
    }
  }

  const getSurfaceY = (wx: number, wz: number): number | null => {
    const gx = Math.floor(wx + SHOWCASE_HALF_X);
    const gz = Math.floor(wz + SHOWCASE_HALF_Z);
    if (gx < 0 || gx >= SHOWCASE_SIZE_X || gz < 0 || gz >= SHOWCASE_SIZE_Z) return null;
    const h = surfaceHeight[idx2(gx, gz)];
    return h >= 0 ? h : null;
  };

  const getQuadrantAt = (wx: number, wz: number): ShowcaseQuadrant => {
    const gx = clamp(Math.floor(wx + SHOWCASE_HALF_X), 0, SHOWCASE_SIZE_X - 1);
    const gz = clamp(Math.floor(wz + SHOWCASE_HALF_Z), 0, SHOWCASE_SIZE_Z - 1);
    return codeToQuadrant(quadrantGrid[idx2(gx, gz)]);
  };

  const isWalkableSolid = (wx: number, wz: number): boolean => {
    const sy = getSurfaceY(wx, wz);
    if (sy === null) return false;
    const topBlock = getV(wx, sy, wz);
    if (topBlock === BlockType.AIR || topBlock === SPECIAL_WATER || topBlock === SPECIAL_LAVA) {
      return false;
    }
    const above = getV(wx, sy + 1, wz);
    return above === BlockType.AIR;
  };

  // 2. Carve atmospheric cave entrances into cliff faces (jungle cliff & volcanic cliff)
  const carveCaveMouth = (cx: number, cy: number, cz: number, dirX: number, dirZ: number) => {
    for (let step = 0; step < 6; step++) {
      const px = Math.round(cx + dirX * step);
      const pz = Math.round(cz + dirZ * step);
      for (let dy = 0; dy <= 3; dy++) {
        for (let lat = -2; lat <= 2; lat++) {
          if (Math.abs(lat) === 2 && dy === 3) continue;
          const ox = px + (dirZ !== 0 ? lat : 0);
          const oz = pz + (dirX !== 0 ? lat : 0);
          setV(ox, cy + dy, oz, BlockType.AIR);
        }
      }
    }
    // Warm torch/lantern glow inside cave mouth
    setV(cx + Math.round(dirX * 2), cy, cz + Math.round(dirZ * 2), BlockType.LANTERN);
    lanternPoints.push({
      x: cx + dirX * 2 + 0.5,
      y: cy + 0.6,
      z: cz + dirZ * 2 + 0.5,
    });
  };

  carveCaveMouth(-12, 13, 12, -1, 0);
  carveCaveMouth(-16, 15, 2, -1, 0);
  carveCaveMouth(11, 13, 15, 0, -1);

  // 3. Build Golden Sandstone Citadel / Temple Arches atop the sunlit back mountain (0, -22)
  const buildGoldenCitadel = () => {
    const cx = 0;
    const cz = -21;
    const baseY = getSurfaceY(cx, cz) ?? 26;
    const platformY = clamp(baseY, 24, 30);

    // Stepped sandstone & amber citadel terrace
    for (let dx = -7; dx <= 7; dx++) {
      for (let dz = -5; dz <= 5; dz++) {
        const dist = Math.hypot(dx * 0.85, dz * 1.05);
        if (dist > 6.8) continue;
        for (let y = platformY - 4; y <= platformY; y++) {
          const isTrim = dist > 5.4 && y === platformY;
          setV(
            cx + dx,
            y,
            cz + dz,
            isTrim ? BlockType.CONCRETE_AMBER : BlockType.SANDSTONE
          );
        }
      }
    }

    // Grand central golden arch & twin flanking pavilions
    const pillarOffsets: Array<[number, number, number]> = [
      [-4, -2, 6],
      [4, -2, 6],
      [-4, 2, 6],
      [4, 2, 6],
      [-2, -3, 8],
      [2, -3, 8],
    ];
    for (const [px, pz, h] of pillarOffsets) {
      for (let dy = 1; dy <= h; dy++) {
        setV(
          cx + px,
          platformY + dy,
          cz + pz,
          dy === h || dy === 1 ? BlockType.CONCRETE_AMBER : BlockType.SANDSTONE
        );
      }
    }

    // Golden crown arch spanning the high pillars
    for (let dx = -4; dx <= 4; dx++) {
      const archLift = Math.round(Math.cos((dx / 4) * (Math.PI / 2)) * 2.4);
      setV(cx + dx, platformY + 6 + archLift, cz - 2, BlockType.CONCRETE_AMBER);
      setV(cx + dx, platformY + 7 + archLift, cz - 2, BlockType.GOLD_ORE);
      if (Math.abs(dx) <= 2) {
        setV(cx + dx, platformY + 8 + Math.round(archLift * 0.6), cz - 3, BlockType.CONCRETE_AMBER);
      }
    }
    // Crown spires
    for (let dy = 1; dy <= 3; dy++) {
      setV(cx, platformY + 8 + dy, cz - 2, BlockType.CONCRETE_AMBER);
    }

    // Glowing citadel lanterns
    const citadelLanterns: Array<[number, number, number]> = [
      [cx - 4, platformY + 7, cz + 2],
      [cx + 4, platformY + 7, cz + 2],
      [cx, platformY + 2, cz + 1],
      [cx - 6, platformY + 1, cz + 4],
      [cx + 6, platformY + 1, cz + 4],
    ];
    for (const [lx, ly, lz] of citadelLanterns) {
      setV(lx, ly, lz, BlockType.LANTERN);
      lanternPoints.push({ x: lx + 0.5, y: ly + 0.5, z: lz + 0.5 });
    }

    // Stepped sunlit terrace stairs descending toward the emerald valley
    for (let step = 0; step < 6; step++) {
      const sy = platformY - step;
      const sz = cz + 5 + step;
      for (let dx = -2; dx <= 2; dx++) {
        setV(cx + dx, sy, sz, Math.abs(dx) === 2 ? BlockType.CONCRETE_AMBER : BlockType.SANDSTONE);
      }
    }
  };
  buildGoldenCitadel();

  // 4. Build cozy jungle valley huts (blue wool roofs) & wooden footbridge over the river
  const buildValleyHut = (hx: number, hz: number) => {
    const sy = getSurfaceY(hx, hz);
    if (sy === null || sy < 12) return;
    // Level foundation
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let y = sy - 2; y <= sy; y++) {
          setV(hx + dx, y, hz + dz, BlockType.COBBLESTONE);
        }
        // Clear interior air
        for (let y = sy + 1; y <= sy + 4; y++) {
          setV(hx + dx, y, hz + dz, BlockType.AIR);
        }
      }
    }
    // Walls & corners
    for (let dy = 1; dy <= 3; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          const onEdge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
          const isCorner = Math.abs(dx) === 2 && Math.abs(dz) === 2;
          if (!onEdge) continue;
          if (dx === 0 && dz === 2 && dy <= 2) continue; // front doorway
          if (dy === 2 && (Math.abs(dx) === 0 || Math.abs(dz) === 0) && !isCorner) {
            setV(hx + dx, sy + dy, hz + dz, BlockType.GLASS);
          } else {
            setV(hx + dx, sy + dy, hz + dz, isCorner ? BlockType.WOOD : BlockType.PLANKS);
          }
        }
      }
    }
    // Pitched blue wool roof matching reference huts
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const inset = Math.max(Math.abs(dx), Math.abs(dz));
        const roofY = sy + 4 + (2 - inset);
        setV(hx + dx, roofY, hz + dz, BlockType.WOOL_BLUE);
        if (inset === 1) {
          setV(hx + dx, sy + 4, hz + dz, BlockType.WOOL_BLUE);
        }
      }
    }
    setV(hx, sy + 6, hz, BlockType.WOOL_BLUE);
    // Warm porch lantern
    setV(hx + 1, sy + 2, hz + 3, BlockType.LANTERN);
    lanternPoints.push({ x: hx + 1.5, y: sy + 2.5, z: hz + 3.5 });
  };

  buildValleyHut(-7, 6);
  buildValleyHut(7, 4);

  // Wooden footbridge arching over the central emerald stream at z = 9
  {
    const bz = 9;
    const rc = Math.round(riverCenterX(bz));
    for (let dx = -3; dx <= 3; dx++) {
      const arch = Math.abs(dx) <= 1 ? 1 : 0;
      const by = 14 + arch;
      setV(rc + dx, by, bz, BlockType.PLANKS);
      setV(rc + dx, by, bz + 1, BlockType.PLANKS);
      if (Math.abs(dx) === 3 || Math.abs(dx) === 1) {
        setV(rc + dx, by + 1, bz - 1, BlockType.WOOD);
        setV(rc + dx, by + 1, bz + 2, BlockType.WOOD);
      }
    }
  }

  // 5. Place dramatic translucent blue crystal ice spires in the right quadrant (+X)
  const spireConfigs: Array<[number, number, number, number, number, number]> = [
    [22, -4, 3.0, 16.5, 0.08, -0.14],
    [25, 0, 2.5, 14.0, -0.1, -0.2],
    [19, -8, 2.3, 13.0, 0.14, -0.09],
    [24, -8, 2.1, 11.8, 0.18, -0.18],
    [26, 6, 2.4, 12.6, -0.15, -0.12],
    [21, 9, 2.0, 10.5, -0.18, -0.06],
    [17, -2, 1.7, 9.2, 0.06, -0.08],
    [27, -3, 1.9, 10.8, 0.04, -0.24],
    [23, 13, 1.8, 8.8, -0.22, -0.14],
    [15, -10, 1.6, 8.4, 0.12, -0.04],
    [20, 3, 1.5, 7.6, -0.05, -0.1],
    [28, 3, 1.5, 7.8, -0.1, -0.26],
  ];
  const crystalColors = [0x1d8cf8, 0x38bdf8, 0x2563eb, 0x0ea5e9, 0x60a5fa];
  for (let i = 0; i < spireConfigs.length; i++) {
    const [sx, sz, rad, h, tx, tz] = spireConfigs[i];
    const sy = getSurfaceY(sx, sz);
    if (sy === null) continue;
    crystalSpires.push({
      x: sx + 0.5,
      y: sy - 0.6,
      z: sz + 0.5,
      radius: rad,
      height: h,
      tiltX: tx,
      tiltZ: tz,
      rotY: rng() * Math.PI * 2,
      colorHex: crystalColors[i % crystalColors.length],
    });
  }

  // 6. Place cascading waterfalls (central emerald cliff waterfalls + icy right-side cascade)
  const frontRx = Math.round(riverCenterX(24));
  waterfalls.push(
    {
      x: frontRx + 0.5,
      topY: 12.6,
      bottomY: 4.0,
      z: 25.5,
      width: 2.8,
      facingX: 0,
      facingZ: 1,
      icy: false,
    },
    {
      x: riverCenterX(2) + 0.5,
      topY: 14.5,
      bottomY: 12.8,
      z: 3.1,
      width: 2.6,
      facingX: 0,
      facingZ: 1,
      icy: false,
    },
    {
      x: riverCenterX(-6) + 0.5,
      topY: 15.5,
      bottomY: 13.8,
      z: -5.8,
      width: 2.4,
      facingX: 0,
      facingZ: 1,
      icy: false,
    },
    {
      x: 16.5,
      topY: 17.5,
      bottomY: 11.2,
      z: 10.5,
      width: 1.9,
      facingX: -0.4,
      facingZ: 0.9,
      icy: true,
    }
  );
  for (const wf of waterfalls) {
    waterfallSplashes.push({
      x: wf.x + wf.facingX * 0.6,
      y: wf.bottomY + 0.25,
      z: wf.z + wf.facingZ * 0.6,
    });
  }

  // Volcanic lava glow lights for warm atmospheric illumination
  lavaLightPoints.push(
    { x: -21, y: 27, z: -5 },
    { x: -16, y: 17, z: -1 }
  );

  // 7. Grow trees & swaying vegetation matching each quadrant (recording exact canopy perches for birds!)
  const treePositions: Array<[number, number]> = [];
  const tooCloseToTree = (x: number, z: number, minDist: number) => {
    for (const [tx, tz] of treePositions) {
      if (Math.hypot(x - tx, z - tz) < minDist) return true;
    }
    return false;
  };

  const addTree = (
    tx: number,
    tz: number,
    kind: 'palm' | 'jungle' | 'crimson' | 'spruce'
  ) => {
    const sy = getSurfaceY(tx, tz);
    if (sy === null || sy < 11) return;
    const topBlock = getV(tx, sy, tz);
    if (
      topBlock === SPECIAL_WATER ||
      topBlock === SPECIAL_LAVA ||
      topBlock === BlockType.PLANKS ||
      topBlock === BlockType.COBBLESTONE ||
      topBlock === BlockType.WOOL_BLUE
    ) {
      return;
    }
    // Keep citadel core clear
    if (Math.hypot(tx, tz + 21) < 8.5) return;
    // Keep valley huts clear
    if (Math.hypot(tx + 7, tz - 6) < 4.5 || Math.hypot(tx - 7, tz - 4) < 4.5) return;
    // Keep crystal spires clear
    for (const sp of crystalSpires) {
      if (Math.hypot(tx - sp.x, tz - sp.z) < sp.radius + 1.8) return;
    }

    treePositions.push([tx, tz]);

    if (kind === 'palm') {
      const trunkH = 4 + Math.floor(rng() * 3);
      const leanX = (rng() - 0.5) * 0.55;
      const leanZ = (rng() - 0.5) * 0.55;
      let cx = tx;
      let cz = tz;
      for (let dy = 1; dy <= trunkH; dy++) {
        cx = Math.round(tx + leanX * dy * 0.55);
        cz = Math.round(tz + leanZ * dy * 0.55);
        setV(cx, sy + dy, cz, BlockType.WOOD);
      }
      const crownY = sy + trunkH + 1;
      const palmPalette = [0x4ea82a, 0x62be34, 0x3f9124, 0x76cc3f];
      // Central crown hub + 6 arching swaying palm fronds
      foliage.push({
        x: cx + 0.5,
        y: crownY + 0.2,
        z: cz + 0.5,
        scaleX: 1.5,
        scaleY: 0.85,
        scaleZ: 1.5,
        colorHex: 0x4ea82a,
        phase: rng() * Math.PI * 2,
        swayAmp: 0.055,
        kind: 'canopy',
        rotY: rng() * Math.PI,
        tiltX: 0,
      });
      for (let f = 0; f < 6; f++) {
        const fa = (f / 6) * Math.PI * 2 + rng() * 0.35;
        foliage.push({
          x: cx + 0.5 + Math.cos(fa) * 1.45,
          y: crownY + 0.05,
          z: cz + 0.5 + Math.sin(fa) * 1.45,
          scaleX: 2.1,
          scaleY: 0.42,
          scaleZ: 0.82,
          colorHex: palmPalette[f % palmPalette.length],
          phase: rng() * Math.PI * 2,
          swayAmp: 0.095,
          kind: 'palm_frond',
          rotY: -fa,
          tiltX: 0.24,
        });
      }
      treePerches.push({ x: cx + 0.5, y: crownY + 0.72, z: cz + 0.5, biome: 'jungle' });
    } else if (kind === 'jungle') {
      const trunkH = 3 + Math.floor(rng() * 3);
      for (let dy = 1; dy <= trunkH; dy++) {
        setV(tx, sy + dy, tz, BlockType.WOOD);
      }
      const topY = sy + trunkH + 1;
      const greenPalette = [0x3c9127, 0x4eab32, 0x2f7c1f, 0x64bd3d];
      // Layered lush leaf clusters
      foliage.push({
        x: tx + 0.5,
        y: topY,
        z: tz + 0.5,
        scaleX: 3.1,
        scaleY: 1.45,
        scaleZ: 3.1,
        colorHex: greenPalette[Math.floor(rng() * greenPalette.length)],
        phase: rng() * Math.PI * 2,
        swayAmp: 0.055,
        kind: 'canopy',
        rotY: 0,
        tiltX: 0,
      });
      foliage.push({
        x: tx + 0.5,
        y: topY + 1.15,
        z: tz + 0.5,
        scaleX: 2.0,
        scaleY: 1.1,
        scaleZ: 2.0,
        colorHex: greenPalette[(Math.floor(rng() * greenPalette.length) + 1) % greenPalette.length],
        phase: rng() * Math.PI * 2,
        swayAmp: 0.072,
        kind: 'canopy',
        rotY: 0,
        tiltX: 0,
      });
      treePerches.push({ x: tx + 0.5, y: topY + 1.78, z: tz + 0.5, biome: 'jungle' });
    } else if (kind === 'crimson') {
      const trunkH = 3 + Math.floor(rng() * 3);
      for (let dy = 1; dy <= trunkH; dy++) {
        setV(tx, sy + dy, tz, BlockType.CHERRY_WOOD);
      }
      const topY = sy + trunkH + 1;
      const redPalette = [0xb91c1c, 0xdc2626, 0xc2410c, 0x991b1b];
      foliage.push({
        x: tx + 0.5,
        y: topY,
        z: tz + 0.5,
        scaleX: 2.7,
        scaleY: 1.35,
        scaleZ: 2.7,
        colorHex: redPalette[Math.floor(rng() * redPalette.length)],
        phase: rng() * Math.PI * 2,
        swayAmp: 0.055,
        kind: 'canopy',
        rotY: 0,
        tiltX: 0,
      });
      foliage.push({
        x: tx + 0.5,
        y: topY + 1.05,
        z: tz + 0.5,
        scaleX: 1.75,
        scaleY: 1.0,
        scaleZ: 1.75,
        colorHex: 0xea580c,
        phase: rng() * Math.PI * 2,
        swayAmp: 0.07,
        kind: 'canopy',
        rotY: 0,
        tiltX: 0,
      });
      treePerches.push({ x: tx + 0.5, y: topY + 1.62, z: tz + 0.5, biome: 'volcano' });
    } else {
      // Frosted snowy spruce pine
      const trunkH = 4 + Math.floor(rng() * 3);
      for (let dy = 1; dy <= trunkH; dy++) {
        setV(tx, sy + dy, tz, BlockType.SPRUCE_WOOD);
      }
      const tiers = 3;
      for (let t = 0; t < tiers; t++) {
        const w = 2.7 - t * 0.65;
        const ty = sy + 2.4 + t * 1.45;
        foliage.push({
          x: tx + 0.5,
          y: ty,
          z: tz + 0.5,
          scaleX: w,
          scaleY: 1.15,
          scaleZ: w,
          colorHex: t === tiers - 1 ? 0xdbeafe : t === 1 ? 0x2b5e54 : 0x1f4b44,
          phase: rng() * Math.PI * 2,
          swayAmp: 0.04 + t * 0.015,
          kind: 'canopy',
          rotY: 0,
          tiltX: 0,
        });
      }
      treePerches.push({
        x: tx + 0.5,
        y: sy + 2.4 + (tiers - 1) * 1.45 + 0.68,
        z: tz + 0.5,
        biome: 'ice',
      });
    }
  };

  // Scatter trees organically across all biomes matching the reference density
  for (let attempt = 0; attempt < 420; attempt++) {
    const wx = Math.round((rng() - 0.5) * 58);
    const wz = Math.round((rng() - 0.5) * 58);
    if (Math.hypot(wx, wz) > 28) continue;
    const q = getQuadrantAt(wx, wz);

    if (q === 'jungle') {
      if (tooCloseToTree(wx, wz, 3.2)) continue;
      // More palms in the lush foreground & riverbanks, full leafy canopies on upper terraces
      const isPalm = wz > 6 || rng() < 0.55;
      addTree(wx, wz, isPalm ? 'palm' : 'jungle');
    } else if (q === 'volcano') {
      if (tooCloseToTree(wx, wz, 4.0)) continue;
      if (Math.hypot(wx + 21.5, wz + 5.0) < 7.0) continue; // keep volcanic crater jagged & bare
      if (rng() < 0.58) addTree(wx, wz, 'crimson');
    } else if (q === 'ice') {
      if (tooCloseToTree(wx, wz, 3.5)) continue;
      if (rng() < 0.72) addTree(wx, wz, 'spruce');
    } else if (q === 'mesa') {
      // Sparse oasis palms near the lush foothills of the sunlit sandstone mountain
      if (wz > -13 && !tooCloseToTree(wx, wz, 5.2) && rng() < 0.35) {
        addTree(wx, wz, 'palm');
      }
    }
  }

  // 8. Scatter swaying grass tufts & wild vegetation across lush terraces
  const grassColors = [0x4ea82a, 0x67c438, 0x3b8c23, 0x84cc16];
  for (let i = 0; i < 160; i++) {
    const wx = Math.round((rng() - 0.5) * 44);
    const wz = Math.round((rng() - 0.5) * 44);
    const q = getQuadrantAt(wx, wz);
    if (q !== 'jungle') continue;
    if (!isWalkableSolid(wx, wz)) continue;
    const sy = getSurfaceY(wx, wz);
    if (sy === null) continue;
    if (getV(wx, sy, wz) !== BlockType.GRASS) continue;
    foliage.push({
      x: wx + 0.25 + rng() * 0.5,
      y: sy + 1.0,
      z: wz + 0.25 + rng() * 0.5,
      scaleX: 0.58 + rng() * 0.28,
      scaleY: 0.45 + rng() * 0.3,
      scaleZ: 0.58 + rng() * 0.28,
      colorHex: grassColors[Math.floor(rng() * grassColors.length)],
      phase: rng() * Math.PI * 2,
      swayAmp: 0.14,
      kind: 'grass',
      rotY: rng() * Math.PI,
      tiltX: 0,
    });
  }

  // 9. Select verified, grounded spawn positions for existing BLOCKVERSE passive & distant hostile mobs
  const mobCandidates: Array<{
    species: MobSpeciesId;
    variant: string;
    markVariant?: string;
    tx: number;
    tz: number;
    homeRadius: number;
    quadrant: ShowcaseQuadrant;
    isHostile: boolean;
  }> = [
    // Passive wildlife in Lush Emerald Valley
    { species: 'sheep', variant: 'white', tx: -4, tz: 2, homeRadius: 4.5, quadrant: 'jungle', isHostile: false },
    { species: 'sheep', variant: 'brown', tx: -2, tz: 13, homeRadius: 4.0, quadrant: 'jungle', isHostile: false },
    { species: 'cow', variant: 'default', tx: 4, tz: -2, homeRadius: 4.5, quadrant: 'jungle', isHostile: false },
    { species: 'panda', variant: 'playful', tx: 6, tz: 11, homeRadius: 3.5, quadrant: 'jungle', isHostile: false },
    { species: 'fox', variant: 'red', tx: -9, tz: 11, homeRadius: 4.2, quadrant: 'jungle', isHostile: false },
    { species: 'chicken', variant: 'default', tx: -5, tz: 8, homeRadius: 3.5, quadrant: 'jungle', isHostile: false },
    { species: 'rabbit', variant: 'brown', tx: 3, tz: 15, homeRadius: 3.5, quadrant: 'jungle', isHostile: false },
    // Passive wildlife on Sunlit Mesa foothills
    { species: 'horse', variant: 'creamy', markVariant: 'white_socks', tx: -5, tz: -12, homeRadius: 4.5, quadrant: 'mesa', isHostile: false },
    { species: 'rabbit', variant: 'gold', tx: 6, tz: -12, homeRadius: 3.8, quadrant: 'mesa', isHostile: false },
    // Passive wildlife in Snowy Crystal Highland
    { species: 'polar_bear', variant: 'default', tx: 14, tz: 2, homeRadius: 4.0, quadrant: 'ice', isHostile: false },
    { species: 'goat', variant: 'normal', tx: 14, tz: -6, homeRadius: 4.0, quadrant: 'ice', isHostile: false },
    { species: 'fox', variant: 'snow', tx: 13, tz: 9, homeRadius: 3.8, quadrant: 'ice', isHostile: false },
    // Distant hostile mobs in suitable volcanic & cave-edge areas
    { species: 'magma_cube_medium', variant: 'default', tx: -16, tz: -9, homeRadius: 3.2, quadrant: 'volcano', isHostile: true },
    { species: 'spider', variant: 'default', tx: -14, tz: 6, homeRadius: 3.5, quadrant: 'volcano', isHostile: true },
    { species: 'wither_skeleton', variant: 'default', tx: -20, tz: 4, homeRadius: 3.0, quadrant: 'volcano', isHostile: true },
  ];

  const mobSpawns: ShowcaseMobSpawn[] = [];
  for (const cand of mobCandidates) {
    let foundX = cand.tx;
    let foundZ = cand.tz;
    let foundY: number | null = null;

    // Spiral search outward up to 5 blocks to guarantee a crisp walkable solid block
    outer: for (let r = 0; r <= 5; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const cx = cand.tx + dx;
          const cz = cand.tz + dz;
          if (isWalkableSolid(cx, cz)) {
            const sy = getSurfaceY(cx, cz);
            if (sy !== null) {
              foundX = cx;
              foundZ = cz;
              foundY = sy + 1;
              break outer;
            }
          }
        }
      }
    }

    if (foundY !== null) {
      mobSpawns.push({
        species: cand.species,
        variant: cand.variant,
        markVariant: cand.markVariant,
        x: foundX + 0.5,
        y: foundY,
        z: foundZ + 0.5,
        homeRadius: cand.homeRadius,
        quadrant: cand.quadrant,
        isHostile: cand.isHostile,
      });
    }
  }

  return {
    voxels,
    surfaceHeight,
    quadrantGrid,
    treePerches,
    mobSpawns,
    foliage,
    crystalSpires,
    waterfalls,
    waterfallSplashes,
    lanternPoints,
    lavaLightPoints,
    getVoxel: getV,
    getSurfaceY,
    getQuadrantAt,
    isWalkableSolid,
  };
}

function isOpaqueForCulling(code: number): boolean {
  if (code === BlockType.AIR || code === SPECIAL_WATER || code === SPECIAL_LAVA) return false;
  return !isBlockTransparent(code as BlockType);
}

/**
 * Builds face-culled, AO-shaded BufferGeometries for the static island terrain,
 * flowing river water surface, and glowing volcanic lava veins.
 */
export function buildShowcaseTerrainGeometries(data: ShowcaseWorldData): {
  opaqueGeo: THREE.BufferGeometry;
  waterGeo: THREE.BufferGeometry;
  lavaGeo: THREE.BufferGeometry;
} {
  const opPos: number[] = [];
  const opNorm: number[] = [];
  const opUv: number[] = [];
  const opCol: number[] = [];
  const opIdx: number[] = [];

  const waPos: number[] = [];
  const waNorm: number[] = [];
  const waUv: number[] = [];
  const waCol: number[] = [];
  const waIdx: number[] = [];

  const laPos: number[] = [];
  const laNorm: number[] = [];
  const laUv: number[] = [];
  const laCol: number[] = [];
  const laIdx: number[] = [];

  const getV = data.getVoxel;

  const isOccluder = (wx: number, wy: number, wz: number): boolean => {
    const b = getV(wx, wy, wz);
    return isOpaqueForCulling(b);
  };

  for (let y = 0; y < SHOWCASE_SIZE_Y; y++) {
    for (let gz = 0; gz < SHOWCASE_SIZE_Z; gz++) {
      const wz = gz - SHOWCASE_HALF_Z;
      for (let gx = 0; gx < SHOWCASE_SIZE_X; gx++) {
        const wx = gx - SHOWCASE_HALF_X;
        const code = getV(wx, y, wz);
        if (code === BlockType.AIR) continue;

        if (code === SPECIAL_WATER) {
          // Emit exposed faces of river water (recessed slightly on top for crisp banks)
          for (const face of FACES) {
            const nx = wx + face.dir[0];
            const ny = y + face.dir[1];
            const nz = wz + face.dir[2];
            const nb = getV(nx, ny, nz);
            if (nb === SPECIAL_WATER || isOpaqueForCulling(nb)) continue;
            const base = waPos.length / 3;
            for (let i = 0; i < 4; i++) {
              const c = face.corners[i];
              const yOff = c[1] === 1 && face.dir[1] >= 0 ? 0.86 : c[1];
              waPos.push(wx + c[0], y + yOff, wz + c[2]);
              waNorm.push(face.dir[0], face.dir[1], face.dir[2]);
              waUv.push((wx + c[0]) * 0.25, (wz + c[2]) * 0.25);
              const s = face.shade;
              waCol.push(0.18 * s, 0.78 * s, 0.88 * s);
            }
            waIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
          continue;
        }

        if (code === SPECIAL_LAVA) {
          for (const face of FACES) {
            const nx = wx + face.dir[0];
            const ny = y + face.dir[1];
            const nz = wz + face.dir[2];
            const nb = getV(nx, ny, nz);
            if (nb === SPECIAL_LAVA || isOpaqueForCulling(nb)) continue;
            const base = laPos.length / 3;
            for (let i = 0; i < 4; i++) {
              const c = face.corners[i];
              const yOff = c[1] === 1 && face.dir[1] >= 0 ? 0.92 : c[1];
              laPos.push(wx + c[0], y + yOff, wz + c[2]);
              laNorm.push(face.dir[0], face.dir[1], face.dir[2]);
              laUv.push((wx + c[0]) * 0.2, (wz + c[2]) * 0.2);
              laCol.push(1.0, 0.58, 0.12);
            }
            laIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
          continue;
        }

        const def = BLOCK_DEFS[code as BlockType];
        if (!def) continue;

        for (const face of FACES) {
          const nx = wx + face.dir[0];
          const ny = y + face.dir[1];
          const nz = wz + face.dir[2];
          const nb = getV(nx, ny, nz);
          if (isOpaqueForCulling(nb)) continue;
          if (code === nb && !isOpaqueForCulling(code)) continue;

          const tile = def.tiles[face.slot];
          const [u0, v0, u1, v1] = getTileUVs(tile);
          const base = opPos.length / 3;

          for (let i = 0; i < 4; i++) {
            const c = face.corners[i];
            const uv = face.uvs[i];
            opPos.push(wx + c[0], y + c[1], wz + c[2]);
            opNorm.push(face.dir[0], face.dir[1], face.dir[2]);
            opUv.push(uv[0] === 0 ? u0 : u1, uv[1] === 0 ? v0 : v1);

            // Soft voxel corner ambient occlusion
            const su = uv[0] === 0 ? -1 : 1;
            const sv = uv[1] === 0 ? -1 : 1;
            const ax = nx + face.aoAxisU[0] * su;
            const ay = ny + face.aoAxisU[1] * su;
            const az = nz + face.aoAxisU[2] * su;
            const bx = nx + face.aoAxisV[0] * sv;
            const by = ny + face.aoAxisV[1] * sv;
            const bz = nz + face.aoAxisV[2] * sv;
            const cx = nx + face.aoAxisU[0] * su + face.aoAxisV[0] * sv;
            const cy = ny + face.aoAxisU[1] * su + face.aoAxisV[1] * sv;
            const cz = nz + face.aoAxisU[2] * su + face.aoAxisV[2] * sv;

            const occ1 = isOccluder(ax, ay, az) ? 1 : 0;
            const occ2 = isOccluder(bx, by, bz) ? 1 : 0;
            const occC = occ1 && occ2 ? 1 : isOccluder(cx, cy, cz) ? 1 : 0;
            const ao = 1 - (occ1 + occ2 + occC) * 0.14;
            const shade = face.shade * ao;
            opCol.push(shade, shade, shade);
          }
          opIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
    }
  }

  const buildGeo = (
    pos: number[],
    norm: number[],
    uv: number[],
    col: number[],
    idx: number[]
  ) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  };

  return {
    opaqueGeo: buildGeo(opPos, opNorm, opUv, opCol, opIdx),
    waterGeo: buildGeo(waPos, waNorm, waUv, waCol, waIdx),
    lavaGeo: buildGeo(laPos, laNorm, laUv, laCol, laIdx),
  };
}
