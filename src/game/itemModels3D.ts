import * as THREE from 'three';
import { BIOME_DEFS } from './biomes';
import { BLOCK_DEFS, getItemDef } from './blocks';
import { getTileUVs } from './textures';
import { BlockType, ItemId } from './types';

export type ItemModelContext = 'first' | 'third' | 'drop';

export interface ItemGripPreset {
  pos: [number, number, number];
  rot: [number, number, number];
  scale: number;
}

export interface HeldItemModelOptions {
  crossbowLoaded?: boolean;
}

export type ItemModelArchetype =
  | 'sword'
  | 'pickaxe'
  | 'axe'
  | 'shovel'
  | 'hoe'
  | 'bow'
  | 'crossbow'
  | 'trident'
  | 'mace'
  | 'spear'
  | 'shield'
  | 'shears'
  | 'torch'
  | 'lantern'
  | 'bucket'
  | 'flint_steel'
  | 'compass'
  | 'clock'
  | 'totem'
  | 'rocket'
  | 'orb'
  | 'bomb'
  | 'wings'
  | 'boat'
  | 'bottle'
  | 'food_apple'
  | 'food_loaf'
  | 'food_meat'
  | 'food_slice'
  | 'food_bowl'
  | 'ingot'
  | 'gem'
  | 'rod'
  | 'bone'
  | 'egg'
  | 'book'
  | 'map'
  | 'banner'
  | 'armor_piece'
  | 'dust'
  | 'block'
  | 'generic';

// ---------- Shared Geometry & Material Caches (never disposed on drop/swap) ----------

const geoCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.MeshStandardMaterial>();
const blockGeoCache = new Map<string, THREE.BufferGeometry>();
const blockMatCache = new Map<string, THREE.MeshStandardMaterial>();
let activeBlockAtlasTexture: THREE.CanvasTexture | null = null;

/**
 * Registers the live padded block texture atlas so held and dropped 3D blocks
 * display their exact original top/bottom/side textures, tints, transparency,
 * and glow — and automatically update when texture packs are applied.
 */
export function setItemModelAtlasTexture(texture: THREE.CanvasTexture | null): void {
  if (activeBlockAtlasTexture === texture) return;
  activeBlockAtlasTexture = texture;
  for (const mat of blockMatCache.values()) {
    mat.dispose();
  }
  blockMatCache.clear();
}

const CROSSED_FLORA_BLOCKS = new Set<BlockType>([
  BlockType.TALL_GRASS,
  BlockType.FERN,
  BlockType.WILDFLOWER,
  BlockType.DEAD_BUSH,
  BlockType.REEDS,
  BlockType.KELP,
  BlockType.GLOW_FLORA,
  BlockType.GLOW_CAP,
  BlockType.ASH_SHRUB,
  BlockType.INFERNAL_FLOWER,
  BlockType.SULFUR_REED,
  BlockType.FROST_FERN,
]);

const LEAF_BLOCKS = new Set<BlockType>([
  BlockType.LEAVES,
  BlockType.JUNGLE_LEAVES,
  BlockType.ACACIA_LEAVES,
  BlockType.SPRUCE_LEAVES,
  BlockType.PALM_LEAVES,
  BlockType.SWAMP_LEAVES,
]);

const HELD_BLOCK_FACES: Array<{
  dir: [number, number, number];
  corners: Array<[number, number, number]>;
  uvs: Array<[number, number]>;
  slot: 'top' | 'bottom' | 'side';
  shade: number;
}> = [
  // +Y Top
  {
    dir: [0, 1, 0],
    corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
    slot: 'top',
    shade: 1.0,
  },
  // -Y Bottom
  {
    dir: [0, -1, 0],
    corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
    slot: 'bottom',
    shade: 0.62,
  },
  // +X East
  {
    dir: [1, 0, 0],
    corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
    slot: 'side',
    shade: 0.86,
  },
  // -X West
  {
    dir: [-1, 0, 0],
    corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
    slot: 'side',
    shade: 0.78,
  },
  // +Z South
  {
    dir: [0, 0, 1],
    corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
    slot: 'side',
    shade: 0.92,
  },
  // -Z North
  {
    dir: [0, 0, -1],
    corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
    slot: 'side',
    shade: 0.74,
  },
];

function getBlockFaceTint(blockType: BlockType, slot: 'top' | 'bottom' | 'side', shade: number): [number, number, number] {
  if ((blockType === BlockType.GRASS && slot === 'top') || LEAF_BLOCKS.has(blockType)) {
    const plains = BIOME_DEFS.Plains;
    const t = blockType === BlockType.GRASS ? plains.grassTint : plains.foliageTint;
    return [shade * t[0], shade * t[1], shade * t[2]];
  }
  if (blockType === BlockType.ACACIA_PLANKS) return [shade * 1.06, shade * 0.64, shade * 0.44];
  if (blockType === BlockType.SWAMP_PLANKS) return [shade * 0.62, shade * 0.56, shade * 0.46];
  if (blockType === BlockType.PALM_PLANKS) return [shade * 1.08, shade * 0.96, shade * 0.72];
  if (
    blockType === BlockType.MAGMA ||
    blockType === BlockType.VOLCANIC_ORE ||
    blockType === BlockType.IGNITE_ORE
  ) {
    return [Math.min(1.32, shade * 1.24), shade * 0.94, shade * 0.82];
  }
  if (
    blockType === BlockType.GLOWING_OBSIDIAN ||
    blockType === BlockType.EMBER_LAMP ||
    blockType === BlockType.EMBER_LEAVES
  ) {
    return [Math.min(1.35, shade * 1.28), Math.min(1.2, shade * 1.05), shade * 0.88];
  }
  if (blockType === BlockType.CRIMSON_CRYSTAL) {
    return [Math.min(1.35, shade * 1.3), shade * 0.88, Math.min(1.2, shade * 1.02)];
  }
  if (blockType === BlockType.RIME_ICE || blockType === BlockType.FROST_OBSIDIAN) {
    return [shade * 0.92, Math.min(1.28, shade * 1.16), Math.min(1.35, shade * 1.32)];
  }
  return [shade, shade, shade];
}

function getCachedBlockMaterial(blockType: BlockType): THREE.MeshStandardMaterial {
  const bDef = BLOCK_DEFS[blockType];
  const isGlass = blockType === BlockType.GLASS;
  const isIce = blockType === BlockType.ICE || blockType === BlockType.RIME_ICE;
  const isCutout =
    LEAF_BLOCKS.has(blockType) ||
    blockType === BlockType.EMBER_LEAVES ||
    blockType === BlockType.LADDER ||
    blockType === BlockType.LILY_PAD ||
    CROSSED_FLORA_BLOCKS.has(blockType);
  const isDouble = isCutout || isGlass || isIce;
  const isGlowing = (bDef?.lightEmit ?? 0) > 0;
  const isGlossy =
    isGlass ||
    isIce ||
    blockType === BlockType.OBSIDIAN ||
    blockType === BlockType.GLOWING_OBSIDIAN ||
    blockType === BlockType.FROST_OBSIDIAN ||
    blockType === BlockType.RIFT_OBSIDIAN ||
    blockType === BlockType.CRYSTAL_ORE ||
    blockType === BlockType.CRIMSON_CRYSTAL ||
    blockType === BlockType.VOID_CRYSTAL;
  const rough = isGlass ? 0.1 : isIce ? 0.18 : isGlossy ? 0.34 : 0.84;
  const metal =
    blockType === BlockType.IRON_ORE ||
    blockType === BlockType.GOLD_ORE ||
    blockType === BlockType.COPPER_ORE
      ? 0.24
      : isGlossy
        ? 0.16
        : 0.04;
  const emInt = isGlowing
    ? Math.min(0.65, Math.max(0.24, (bDef?.lightEmit ?? 0.4) * 0.65))
    : 0;
  const transparent = isGlass || isIce;
  const opacity = isGlass ? 0.68 : isIce ? 0.82 : 1.0;

  const key = [
    rough.toFixed(2),
    metal.toFixed(2),
    emInt.toFixed(2),
    transparent ? 1 : 0,
    opacity.toFixed(2),
    isCutout ? 1 : 0,
    isDouble ? 1 : 0,
  ].join('|');

  let mat = blockMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      map: activeBlockAtlasTexture,
      vertexColors: true,
      roughness: rough,
      metalness: metal,
      transparent,
      opacity,
      alphaTest: isGlass || isIce ? 0.02 : 0.12,
      depthWrite: !transparent,
      side: isDouble ? THREE.DoubleSide : THREE.FrontSide,
      emissive: isGlowing ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
      emissiveMap: isGlowing ? activeBlockAtlasTexture : null,
      emissiveIntensity: emInt,
    });
    blockMatCache.set(key, mat);
  }
  return mat;
}

function getCachedBlockGeometry(blockType: BlockType): THREE.BufferGeometry {
  const bDef = BLOCK_DEFS[blockType];
  const isCrossFlora = CROSSED_FLORA_BLOCKS.has(blockType);
  const isLilyPad = blockType === BlockType.LILY_PAD;
  const isLadder = blockType === BlockType.LADDER;
  const isEndFrame = blockType === BlockType.END_PORTAL_FRAME;
  const shape = isCrossFlora
    ? 'flora'
    : isLilyPad
      ? 'lily'
      : isLadder
        ? 'ladder'
        : isEndFrame
          ? 'pedestal'
          : 'cube';
  const key = `${blockType}|${shape}|${bDef.tiles.top}:${bDef.tiles.bottom}:${bDef.tiles.side}`;
  const cached = blockGeoCache.get(key);
  if (cached) return cached;

  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  let vCount = 0;

  if (isCrossFlora) {
    const [u0, v0, u1, v1] = getTileUVs(bDef.tiles.side);
    const s = 0.14;
    const boost =
      blockType === BlockType.GLOW_FLORA ||
      blockType === BlockType.GLOW_CAP ||
      blockType === BlockType.INFERNAL_FLOWER ||
      blockType === BlockType.FROST_FERN
        ? 1.25
        : 0.98;
    const addQuad = (a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number]) => {
      pos.push(...a, ...b, ...c, ...d);
      norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
      for (let i = 0; i < 4; i++) col.push(boost, boost, boost);
      idx.push(vCount, vCount + 1, vCount + 2, vCount, vCount + 2, vCount + 3);
      vCount += 4;
    };
    addQuad([-s, -s, -s], [s, -s, s], [s, s, s], [-s, s, -s]);
    addQuad([s, -s, -s], [-s, -s, s], [-s, s, s], [s, s, -s]);
  } else if (isLilyPad) {
    const [u0, v0, u1, v1] = getTileUVs(bDef.tiles.top);
    const s = 0.13;
    pos.push(-s, 0, s, s, 0, s, s, 0, -s, -s, 0, -s);
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    for (let i = 0; i < 4; i++) col.push(0.95, 1.0, 0.92);
    idx.push(0, 1, 2, 0, 2, 3);
  } else if (isLadder) {
    const [u0, v0, u1, v1] = getTileUVs(bDef.tiles.side);
    const s = 0.13;
    pos.push(-s, -s, 0, s, -s, 0, s, s, 0, -s, s, 0);
    norm.push(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1);
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    for (let i = 0; i < 4; i++) col.push(1, 1, 1);
    idx.push(0, 1, 2, 0, 2, 3);
  } else {
    const size = 0.24;
    const height = isEndFrame ? size * 0.8125 : size;
    for (const face of HELD_BLOCK_FACES) {
      const [u0, v0, u1, v1] = getTileUVs(bDef.tiles[face.slot]);
      const [cr, cg, cb] = getBlockFaceTint(blockType, face.slot, face.shade);
      for (let c = 0; c < 4; c++) {
        const corner = face.corners[c];
        pos.push(
          (corner[0] - 0.5) * size,
          (corner[1] - 0.5) * height,
          (corner[2] - 0.5) * size
        );
        norm.push(face.dir[0], face.dir[1], face.dir[2]);
        uv.push(face.uvs[c][0] === 0 ? u0 : u1, face.uvs[c][1] === 0 ? v0 : v1);
        col.push(cr, cg, cb);
      }
      idx.push(vCount, vCount + 1, vCount + 2, vCount, vCount + 2, vCount + 3);
      vCount += 4;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  blockGeoCache.set(key, geo);
  return geo;
}

function buildTexturedBlockModel(
  inner: THREE.Group,
  blockType: BlockType,
  fallbackPrimary: string,
  fallbackAccent: string
): void {
  const bDef = BLOCK_DEFS[blockType];
  if (!bDef || !activeBlockAtlasTexture) {
    // Headless / pre-atlas fallback only
    inner.add(
      part(boxGeo(0.24, 0.24, 0.24), pbrMat(fallbackPrimary, 0.82, 0.04), 0, 0, 0),
      part(boxGeo(0.244, 0.05, 0.244), pbrMat(fallbackAccent, 0.86, 0.04), 0, -0.095, 0)
    );
    return;
  }
  const mesh = new THREE.Mesh(
    getCachedBlockGeometry(blockType),
    getCachedBlockMaterial(blockType)
  );
  mesh.name = `block_${blockType}`;
  inner.add(mesh);
}

function boxGeo(w: number, h: number, d: number): THREE.BoxGeometry {
  const key = `b:${w.toFixed(4)}:${h.toFixed(4)}:${d.toFixed(4)}`;
  let g = geoCache.get(key) as THREE.BoxGeometry | undefined;
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    geoCache.set(key, g);
  }
  return g;
}

function cylGeo(rt: number, rb: number, h: number, seg = 8): THREE.CylinderGeometry {
  const key = `c:${rt.toFixed(4)}:${rb.toFixed(4)}:${h.toFixed(4)}:${seg}`;
  let g = geoCache.get(key) as THREE.CylinderGeometry | undefined;
  if (!g) {
    g = new THREE.CylinderGeometry(rt, rb, h, seg);
    geoCache.set(key, g);
  }
  return g;
}

function coneGeo(r: number, h: number, seg = 6): THREE.ConeGeometry {
  const key = `n:${r.toFixed(4)}:${h.toFixed(4)}:${seg}`;
  let g = geoCache.get(key) as THREE.ConeGeometry | undefined;
  if (!g) {
    g = new THREE.ConeGeometry(r, h, seg);
    geoCache.set(key, g);
  }
  return g;
}

function sphereGeo(r: number, wSeg = 10, hSeg = 8): THREE.SphereGeometry {
  const key = `s:${r.toFixed(4)}:${wSeg}:${hSeg}`;
  let g = geoCache.get(key) as THREE.SphereGeometry | undefined;
  if (!g) {
    g = new THREE.SphereGeometry(r, wSeg, hSeg);
    geoCache.set(key, g);
  }
  return g;
}

function octGeo(r: number, detail = 0): THREE.OctahedronGeometry {
  const key = `o:${r.toFixed(4)}:${detail}`;
  let g = geoCache.get(key) as THREE.OctahedronGeometry | undefined;
  if (!g) {
    g = new THREE.OctahedronGeometry(r, detail);
    geoCache.set(key, g);
  }
  return g;
}

function torusGeo(r: number, tube: number, rs = 6, ts = 14, arc = Math.PI * 2): THREE.TorusGeometry {
  const key = `t:${r.toFixed(4)}:${tube.toFixed(4)}:${rs}:${ts}:${arc.toFixed(3)}`;
  let g = geoCache.get(key) as THREE.TorusGeometry | undefined;
  if (!g) {
    g = new THREE.TorusGeometry(r, tube, rs, ts, arc);
    geoCache.set(key, g);
  }
  return g;
}

function pbrMat(
  color: string | number,
  roughness = 0.55,
  metalness = 0.15,
  emissive?: string | number,
  emissiveIntensity = 0,
  transparent = false,
  opacity = 1
): THREE.MeshStandardMaterial {
  const cHex = typeof color === 'number' ? color.toString(16).padStart(6, '0') : color.toLowerCase();
  const eHex =
    emissive === undefined
      ? 'none'
      : typeof emissive === 'number'
        ? emissive.toString(16).padStart(6, '0')
        : emissive.toLowerCase();
  const key = `${cHex}|${roughness.toFixed(2)}|${metalness.toFixed(2)}|${eHex}|${emissiveIntensity.toFixed(2)}|${transparent ? 1 : 0}|${opacity.toFixed(2)}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      emissive: emissive ?? 0x000000,
      emissiveIntensity,
      transparent,
      opacity,
    });
    matCache.set(key, m);
  }
  return m;
}

function part(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  name?: string
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  if (name) mesh.name = name;
  return mesh;
}

function resolveMaterialPbr(itemId: string, primary: string, accent: string) {
  if (itemId.startsWith('inferoid_')) {
    return { blade: '#261c22', trim: '#f97316', rough: 0.24, metal: 0.84, emissive: '#dc2626', emInt: 0.56 };
  }
  if (itemId.startsWith('crystal_')) {
    return { blade: primary, trim: accent, rough: 0.18, metal: 0.35, emissive: '#9333ea', emInt: 0.55 };
  }
  if (itemId.startsWith('diamond_')) {
    return { blade: primary, trim: accent, rough: 0.16, metal: 0.42, emissive: '#0284c7', emInt: 0.22 };
  }
  if (itemId.startsWith('gold_')) {
    return { blade: primary, trim: accent, rough: 0.22, metal: 0.88, emissive: '#ca8a04', emInt: 0.08 };
  }
  if (itemId.startsWith('copper_')) {
    return { blade: '#d47f45', trim: '#8a4522', rough: 0.34, metal: 0.78, emissive: undefined, emInt: 0 };
  }
  if (itemId.startsWith('iron_') || itemId.startsWith('chain_')) {
    return { blade: primary, trim: accent, rough: 0.32, metal: 0.8, emissive: undefined, emInt: 0 };
  }
  if (itemId.startsWith('stone_')) {
    return { blade: primary, trim: accent, rough: 0.86, metal: 0.06, emissive: undefined, emInt: 0 };
  }
  if (itemId.startsWith('wooden_') || itemId.startsWith('leather_')) {
    return { blade: primary, trim: accent, rough: 0.82, metal: 0.04, emissive: undefined, emInt: 0 };
  }
  return { blade: primary, trim: accent, rough: 0.42, metal: 0.45, emissive: undefined, emInt: 0 };
}

export function getItemModelArchetype(itemId: ItemId | null): ItemModelArchetype {
  if (itemId === null) return 'generic';
  const def = getItemDef(itemId);
  if (!def) return 'generic';
  if (def.isBlock) {
    if (itemId === BlockType.TORCH) return 'torch';
    if (itemId === BlockType.LANTERN || itemId === BlockType.EMBER_LAMP) return 'lantern';
    return 'block';
  }

  const id = String(itemId);
  if (id === 'hunter_bow') return 'bow';
  if (id === 'crossbow') return 'crossbow';
  if (id === 'trident') return 'trident';
  if (id === 'mace') return 'mace';
  if (id.endsWith('_spear')) return 'spear';
  if (id === 'battle_shield') return 'shield';
  if (id === 'shears') return 'shears';
  if (id === 'water_bucket') return 'bucket';
  if (id === 'flint_and_steel' || id === 'volcanic_igniter' || id === 'void_igniter') return 'flint_steel';
  if (id === 'compass') return 'compass';
  if (id === 'clock') return 'clock';
  if (id === 'totem_undying') return 'totem';
  if (id === 'firework_rocket') return 'rocket';
  if (id === 'ender_pearl' || id === 'eye_of_ender' || id === 'slime_ball' || id === 'magma_cream') {
    return 'orb';
  }
  if (id === 'blast_bomb') return 'bomb';
  if (id === 'glider_wings') return 'wings';
  if (id === 'swift_boat') return 'boat';
  if (id === 'banner') return 'banner';
  if (id === 'world_map') return 'map';
  if (id === 'enchanted_book') return 'book';
  if (id === 'stick' || id === 'arrow' || id === 'blaze_rod') return 'rod';
  if (id === 'bone' || id === 'goat_horn') return 'bone';
  if (id === 'egg' || id.startsWith('spawn_egg_')) return 'egg';
  if (id.includes('potion_') || id.includes('_bottle') || id === 'xp_bottle') return 'bottle';
  if (id.endsWith('_sword')) return 'sword';
  if (id.endsWith('_pickaxe')) return 'pickaxe';
  if (id.endsWith('_axe')) return 'axe';
  if (id.endsWith('_shovel')) return 'shovel';
  if (id.endsWith('_hoe')) return 'hoe';
  if (def.armorSlot && def.armorSlot !== 'shield') return 'armor_piece';
  if (id.includes('ingot')) return 'ingot';
  if (
    id === 'diamond' ||
    id === 'emerald' ||
    id === 'lapis_lazuli' ||
    id === 'rare_crystal' ||
    id === 'coal' ||
    id === 'raw_iron' ||
    id === 'raw_gold' ||
    id === 'smithing_template' ||
    id.endsWith('_shard') ||
    id === 'inferno_quartz'
  ) {
    return 'gem';
  }
  if (
    id === 'redstone' ||
    id === 'gunpowder' ||
    id === 'bone_meal' ||
    id === 'sulfur_dust' ||
    id === 'blaze_powder' ||
    id === 'blaze_catalyst'
  ) {
    return 'dust';
  }
  if (id === 'apple' || id === 'golden_apple') return 'food_apple';
  if (id === 'bread' || id === 'baked_potato') return 'food_loaf';
  if (id === 'raw_meat' || id === 'cooked_meat') return 'food_meat';
  if (id === 'melon_slice') return 'food_slice';
  if (id === 'mushroom_stew') return 'food_bowl';
  return 'generic';
}

export function isComposite3DItemSupported(itemId: ItemId | null): boolean {
  if (itemId === null) return false;
  return Boolean(getItemDef(itemId));
}

export function getItemGripPreset(itemId: ItemId | null, context: ItemModelContext = 'first'): ItemGripPreset {
  const arch = getItemModelArchetype(itemId);
  if (context === 'drop') {
    const isLarge = arch === 'sword' || arch === 'trident' || arch === 'spear' || arch === 'bow';
    return { pos: [0, 0, 0], rot: [0.15, 0.4, 0.25], scale: isLarge ? 0.56 : 0.72 };
  }
  if (context === 'third') {
    switch (arch) {
      case 'sword':
      case 'trident':
      case 'spear':
      case 'mace':
        return { pos: [0.0, -0.02, 0.14], rot: [1.15, 0, 0.1], scale: 0.92 };
      case 'bow':
      case 'crossbow':
        return { pos: [0.0, -0.04, 0.18], rot: [0.2, 0.05, 0], scale: 0.9 };
      case 'shield':
        return { pos: [0.04, -0.02, 0.14], rot: [0.1, 0.65, 0], scale: 0.95 };
      case 'block':
        return { pos: [0, -0.04, 0.12], rot: [0.2, 0.5, 0.1], scale: 0.78 };
      default:
        return { pos: [0, -0.04, 0.14], rot: [0.95, 0, 0.15], scale: 0.85 };
    }
  }
  // First-person viewmodel presets inside handPivot
  switch (arch) {
    case 'sword':
      return { pos: [0.02, 0.08, 0.04], rot: [-0.28, -0.45, 0.16], scale: 1.02 };
    case 'trident':
      return { pos: [0.04, 0.04, 0.02], rot: [-0.42, -0.22, 0.14], scale: 1.0 };
    case 'spear':
      return { pos: [0.05, 0.02, 0.02], rot: [-0.46, -0.2, 0.12], scale: 1.02 };
    case 'mace':
      return { pos: [0.02, 0.08, 0.02], rot: [-0.22, -0.38, 0.18], scale: 1.05 };
    case 'bow':
      return { pos: [-0.02, 0.06, -0.04], rot: [-0.08, 0.42, -0.08], scale: 1.02 };
    case 'crossbow':
      return { pos: [-0.04, 0.02, -0.06], rot: [0.04, 0.04, 0], scale: 1.05 };
    case 'pickaxe':
    case 'axe':
    case 'shovel':
    case 'hoe':
      return { pos: [0.03, 0.08, 0.02], rot: [-0.22, -0.42, 0.22], scale: 0.98 };
    case 'shield':
      return { pos: [-0.04, 0.04, -0.02], rot: [0.06, 0.45, -0.08], scale: 0.95 };
    case 'block':
      return { pos: [0, -0.02, 0], rot: [0.22, 0.58, 0.08], scale: 1.0 };
    case 'torch':
    case 'lantern':
      return { pos: [0.02, 0.06, 0.04], rot: [-0.14, 0.2, 0.12], scale: 0.95 };
    default:
      return { pos: [0.01, 0.04, 0.02], rot: [0.12, -0.25, 0.12], scale: 0.96 };
  }
}

// ---------- Individual Bespoke Composite PBR Builders ----------

function buildSword(g: THREE.Group, id: string, primary: string, accent: string) {
  const m = resolveMaterialPbr(id, primary, accent);
  const isInferoid = id.startsWith('inferoid_');
  const woodMat = pbrMat('#5c3d22', 0.84, 0.05);
  const gripMat = pbrMat(isInferoid ? '#1d141a' : '#4a311c', 0.86, isInferoid ? 0.25 : 0.08);
  const guardMat = pbrMat(m.trim, Math.max(0.22, m.rough * 0.9), Math.min(0.9, m.metal + 0.15), m.emissive, m.emInt * 0.7);
  const bladeMat = pbrMat(m.blade, m.rough, m.metal, m.emissive, m.emInt * 0.35);
  const edgeMat = pbrMat(isInferoid ? '#fb923c' : id.startsWith('copper_') ? '#f6b47a' : '#f1f5f9', Math.max(0.14, m.rough - 0.1), Math.min(0.95, m.metal + 0.15), isInferoid ? '#f97316' : undefined, isInferoid ? 0.52 : 0);

  g.add(
    part(octGeo(0.036, 0), guardMat, 0, -0.21, 0), // Pommel
    part(cylGeo(0.021, 0.024, 0.16, 6), gripMat, 0, -0.12, 0), // Wrapped grip
    part(boxGeo(0.19, 0.032, 0.048), isInferoid ? bladeMat : guardMat, 0, -0.02, 0), // Crossguard bar
    part(boxGeo(0.04, 0.045, 0.058), guardMat, -0.095, -0.008, 0, 0, 0, 0.3), // Quillon L
    part(boxGeo(0.04, 0.045, 0.058), guardMat, 0.095, -0.008, 0, 0, 0, -0.3), // Quillon R
    part(boxGeo(0.068, 0.38, 0.022), bladeMat, 0, 0.19, 0), // Main blade body
    part(boxGeo(0.024, 0.32, 0.028), isInferoid ? guardMat : woodMat, 0, 0.18, 0), // Fuller spine
    part(boxGeo(0.08, 0.36, 0.009), edgeMat, 0, 0.19, 0), // Gleaming bevel edge
    part(coneGeo(0.042, 0.13, 4), bladeMat, 0, 0.44, 0, 0, Math.PI * 0.25, 0) // Razor tip
  );
  if (isInferoid) {
    const veinMat = pbrMat('#fb923c', 0.16, 0.35, '#ea580c', 0.95);
    g.add(
      part(boxGeo(0.015, 0.30, 0.034), veinMat, 0, 0.2, 0),
      part(boxGeo(0.052, 0.014, 0.034), veinMat, 0, 0.11, 0, 0, 0, 0.45),
      part(boxGeo(0.052, 0.014, 0.034), veinMat, 0, 0.27, 0, 0, 0, -0.45)
    );
  } else if (id.startsWith('crystal_')) {
    g.add(part(boxGeo(0.016, 0.26, 0.032), pbrMat(m.trim, 0.2, 0.4, m.emissive, 0.7), 0, 0.2, 0));
  }
}

function buildPickaxe(g: THREE.Group, id: string, primary: string, accent: string) {
  const m = resolveMaterialPbr(id, primary, accent);
  const isInferoid = id.startsWith('inferoid_');
  const shaftMat = pbrMat(isInferoid ? '#2c1d22' : '#7c5328', isInferoid ? 0.62 : 0.86, isInferoid ? 0.35 : 0.04);
  const wrapMat = pbrMat(isInferoid ? '#dc2626' : '#4b3019', 0.82, 0.08, isInferoid ? '#f97316' : undefined, isInferoid ? 0.4 : 0);
  const headMat = pbrMat(m.blade, m.rough, m.metal, m.emissive, m.emInt * 0.4);
  const collarMat = pbrMat(m.trim, Math.max(0.22, m.rough), Math.min(0.92, m.metal + 0.1), isInferoid ? '#f97316' : undefined, isInferoid ? 0.65 : 0);

  g.add(
    part(cylGeo(0.02, 0.024, 0.48, 6), shaftMat, 0, 0.04, 0),
    part(cylGeo(0.026, 0.026, 0.09, 6), wrapMat, 0, -0.14, 0),
    part(boxGeo(0.072, 0.068, 0.062), collarMat, 0, 0.24, 0),
    part(boxGeo(0.14, 0.052, 0.046), headMat, -0.09, 0.23, 0, 0, 0, 0.28),
    part(boxGeo(0.14, 0.052, 0.046), headMat, 0.09, 0.23, 0, 0, 0, -0.28),
    part(coneGeo(0.028, 0.11, 4), isInferoid ? collarMat : headMat, -0.19, 0.18, 0, 0, 0, 1.98),
    part(coneGeo(0.028, 0.11, 4), isInferoid ? collarMat : headMat, 0.19, 0.18, 0, 0, 0, -1.98)
  );
  if (isInferoid) {
    const veinMat = pbrMat('#fb923c', 0.18, 0.35, '#ea580c', 0.9);
    g.add(
      part(boxGeo(0.22, 0.015, 0.052), veinMat, 0, 0.242, 0),
      part(boxGeo(0.018, 0.08, 0.066), veinMat, 0, 0.24, 0)
    );
  }
}

function buildAxe(g: THREE.Group, id: string, primary: string, accent: string) {
  const m = resolveMaterialPbr(id, primary, accent);
  const isInferoid = id.startsWith('inferoid_');
  const shaftMat = pbrMat(isInferoid ? '#2c1d22' : '#7c5328', isInferoid ? 0.62 : 0.86, isInferoid ? 0.35 : 0.04);
  const headMat = pbrMat(m.blade, m.rough, m.metal, m.emissive, m.emInt * 0.4);
  const trimMat = pbrMat(m.trim, Math.max(0.22, m.rough), Math.min(0.92, m.metal + 0.1), isInferoid ? '#f97316' : undefined, isInferoid ? 0.65 : 0);

  g.add(
    part(cylGeo(0.021, 0.025, 0.48, 6), shaftMat, 0, 0.04, 0),
    part(boxGeo(0.07, 0.095, 0.058), trimMat, 0, 0.22, 0),
    part(boxGeo(0.11, 0.15, 0.042), headMat, 0.075, 0.21, 0, 0, 0, -0.08),
    part(boxGeo(0.065, 0.19, 0.018), isInferoid ? trimMat : headMat, 0.135, 0.20, 0), // Broad cutting beard
    part(boxGeo(0.048, 0.072, 0.048), trimMat, -0.05, 0.23, 0) // Counter-poll
  );
  if (isInferoid) {
    g.add(part(boxGeo(0.11, 0.018, 0.05), pbrMat('#fb923c', 0.18, 0.3, '#ea580c', 0.9), 0.08, 0.21, 0));
  }
}

function buildShovel(g: THREE.Group, id: string, primary: string, accent: string) {
  const m = resolveMaterialPbr(id, primary, accent);
  const isInferoid = id.startsWith('inferoid_');
  const shaftMat = pbrMat(isInferoid ? '#2c1d22' : '#7c5328', isInferoid ? 0.62 : 0.86, isInferoid ? 0.35 : 0.04);
  const headMat = pbrMat(m.blade, m.rough, m.metal, m.emissive, m.emInt * 0.4);
  const collarMat = pbrMat(m.trim, Math.max(0.24, m.rough), Math.min(0.92, m.metal + 0.1), isInferoid ? '#f97316' : undefined, isInferoid ? 0.65 : 0);

  g.add(
    part(cylGeo(0.019, 0.022, 0.44, 6), shaftMat, 0, 0.02, 0),
    part(cylGeo(0.026, 0.024, 0.07, 6), collarMat, 0, 0.22, 0),
    part(boxGeo(0.125, 0.145, 0.024), headMat, 0, 0.30, 0.01, -0.1, 0, 0),
    part(coneGeo(0.064, 0.07, 4), isInferoid ? collarMat : headMat, 0, 0.39, 0.015, -0.1, Math.PI * 0.25, 0)
  );
  if (isInferoid) {
    g.add(part(boxGeo(0.022, 0.14, 0.032), pbrMat('#fb923c', 0.18, 0.3, '#ea580c', 0.9), 0, 0.30, 0.012, -0.1, 0, 0));
  }
}

function buildHoe(g: THREE.Group, id: string, primary: string, accent: string) {
  const m = resolveMaterialPbr(id, primary, accent);
  const isInferoid = id.startsWith('inferoid_');
  const shaftMat = pbrMat(isInferoid ? '#2c1d22' : '#7c5328', isInferoid ? 0.62 : 0.86, isInferoid ? 0.35 : 0.04);
  const headMat = pbrMat(m.blade, m.rough, m.metal, m.emissive, m.emInt * 0.4);
  const collarMat = pbrMat(m.trim, Math.max(0.24, m.rough), Math.min(0.92, m.metal + 0.1), isInferoid ? '#f97316' : undefined, isInferoid ? 0.65 : 0);

  g.add(
    part(cylGeo(0.019, 0.022, 0.48, 6), shaftMat, 0, 0.04, 0),
    part(boxGeo(0.065, 0.062, 0.056), collarMat, 0, 0.25, 0),
    part(boxGeo(0.16, 0.042, 0.036), headMat, 0.085, 0.25, 0, 0, 0, -0.18),
    part(boxGeo(0.042, 0.08, 0.034), isInferoid ? collarMat : headMat, 0.155, 0.205, 0)
  );
  if (isInferoid) {
    g.add(part(boxGeo(0.15, 0.014, 0.044), pbrMat('#fb923c', 0.18, 0.3, '#ea580c', 0.9), 0.085, 0.252, 0, 0, 0, -0.18));
  }
}

function buildBow(g: THREE.Group) {
  const woodMat = pbrMat('#8b5a2b', 0.78, 0.06);
  const limbMat = pbrMat('#a16207', 0.7, 0.1);
  const wrapMat = pbrMat('#475569', 0.8, 0.22);
  const tipMat = pbrMat('#cbd5e1', 0.38, 0.6);
  const strMat = pbrMat('#e2e8f0', 0.65, 0.05);

  // Curved composite stave
  g.add(
    part(cylGeo(0.024, 0.024, 0.12, 6), wrapMat, 0, 0, 0), // Grip
    part(boxGeo(0.036, 0.18, 0.032), woodMat, 0, 0.13, -0.025, 0.28, 0, 0),
    part(boxGeo(0.036, 0.18, 0.032), woodMat, 0, -0.13, -0.025, -0.28, 0, 0),
    part(boxGeo(0.028, 0.16, 0.026), limbMat, 0, 0.27, -0.095, 0.62, 0, 0),
    part(boxGeo(0.028, 0.16, 0.026), limbMat, 0, -0.27, -0.095, -0.62, 0, 0),
    part(octGeo(0.022, 0), tipMat, 0, 0.33, -0.145),
    part(octGeo(0.022, 0), tipMat, 0, -0.33, -0.145),
    // Elastic string split in two segments for live draw pull animation
    part(cylGeo(0.005, 0.005, 0.34, 4), strMat, 0, 0.165, -0.145, 0, 0, 0, 'bowStringUpper'),
    part(cylGeo(0.005, 0.005, 0.34, 4), strMat, 0, -0.165, -0.145, 0, 0, 0, 'bowStringLower')
  );

  // Nocked preview arrow (shown while drawing!)
  const arrowGroup = new THREE.Group();
  arrowGroup.name = 'bowArrow';
  arrowGroup.visible = false;
  arrowGroup.add(
    part(cylGeo(0.009, 0.009, 0.42, 5), pbrMat('#925a2b', 0.8, 0.05), 0, 0, 0.06, Math.PI * 0.5, 0, 0),
    part(coneGeo(0.022, 0.06, 4), tipMat, 0, 0, 0.28, Math.PI * 0.5, 0, 0),
    part(boxGeo(0.042, 0.004, 0.065), pbrMat('#f8fafc', 0.85, 0), 0, 0, -0.12)
  );
  g.add(arrowGroup);
}

function buildCrossbow(g: THREE.Group, crossbowLoaded: boolean) {
  const stockMat = pbrMat('#6e4624', 0.78, 0.06);
  const steelMat = pbrMat('#94a3b8', 0.32, 0.78);
  const darkMat = pbrMat('#334155', 0.45, 0.65);
  const strMat = pbrMat('#e2e8f0', 0.65, 0.08);
  const boltMat = pbrMat('#38bdf8', 0.22, 0.55, '#0284c7', 0.35);

  g.add(
    part(boxGeo(0.055, 0.058, 0.44), stockMat, 0, -0.02, -0.02), // Tiller stock
    part(boxGeo(0.042, 0.11, 0.062), darkMat, 0, -0.08, -0.15, 0.35, 0, 0), // Grip handle
    part(boxGeo(0.032, 0.025, 0.28), darkMat, 0, 0.015, 0.06), // Rail groove
    part(boxGeo(0.38, 0.034, 0.032), steelMat, 0, 0.01, 0.19), // Steel prod bow arms
    part(boxGeo(0.075, 0.03, 0.03), steelMat, -0.21, 0.01, 0.165, 0, 0.42, 0), // Tip L
    part(boxGeo(0.075, 0.03, 0.03), steelMat, 0.21, 0.01, 0.165, 0, -0.42, 0), // Tip R
    part(cylGeo(0.005, 0.005, 0.42, 4), strMat, 0, 0.015, crossbowLoaded ? -0.04 : 0.16, 0, 0, Math.PI * 0.5),
    part(boxGeo(0.06, 0.038, 0.045), steelMat, 0, 0.005, -0.08) // Latch trigger block
  );

  // Loaded iron/crystal bolt sitting in rail when ready to fire
  const bolt = new THREE.Group();
  bolt.name = 'loadedBolt';
  bolt.visible = crossbowLoaded;
  bolt.add(
    part(cylGeo(0.01, 0.01, 0.32, 5), pbrMat('#94a3b8', 0.35, 0.72), 0, 0.032, 0.12, Math.PI * 0.5, 0, 0),
    part(coneGeo(0.024, 0.07, 4), boltMat, 0, 0.032, 0.3, Math.PI * 0.5, 0, 0)
  );
  g.add(bolt);
}

function buildTrident(g: THREE.Group) {
  const shaftMat = pbrMat('#0f766e', 0.34, 0.58);
  const collarMat = pbrMat('#14b8a6', 0.25, 0.65, '#0d9488', 0.2);
  const prongMat = pbrMat('#5eead4', 0.18, 0.72, '#14b8a6', 0.25);

  g.add(
    part(cylGeo(0.02, 0.022, 0.66, 6), shaftMat, 0, -0.04, 0), // Long oceanic shaft
    part(cylGeo(0.034, 0.026, 0.07, 6), collarMat, 0, 0.27, 0), // Crown socket
    part(boxGeo(0.22, 0.032, 0.036), collarMat, 0, 0.31, 0), // Trident crossbar
    part(cylGeo(0.015, 0.018, 0.18, 5), prongMat, 0, 0.40, 0), // Center prong stem
    part(coneGeo(0.024, 0.095, 4), prongMat, 0, 0.52, 0), // Center spear tip
    part(cylGeo(0.013, 0.016, 0.14, 5), prongMat, -0.095, 0.38, 0, 0, 0, 0.08), // Left prong
    part(coneGeo(0.02, 0.08, 4), prongMat, -0.105, 0.48, 0, 0, 0, 0.08),
    part(cylGeo(0.013, 0.016, 0.14, 5), prongMat, 0.095, 0.38, 0, 0, 0, -0.08), // Right prong
    part(coneGeo(0.02, 0.08, 4), prongMat, 0.105, 0.48, 0, 0, 0, -0.08)
  );
}

function buildMace(g: THREE.Group) {
  const shaftMat = pbrMat('#475569', 0.44, 0.68);
  const gripMat = pbrMat('#3b2818', 0.85, 0.08);
  const headMat = pbrMat('#334155', 0.32, 0.84);
  const trimMat = pbrMat('#94a3b8', 0.24, 0.88);
  const coreGlowMat = pbrMat('#38bdf8', 0.2, 0.3, '#0ea5e9', 0.85);

  g.add(
    part(cylGeo(0.022, 0.024, 0.44, 6), shaftMat, 0, 0.0, 0), // Forged alloy shaft
    part(cylGeo(0.028, 0.028, 0.12, 6), gripMat, 0, -0.14, 0), // Leather grip wrap
    part(octGeo(0.036, 0), trimMat, 0, -0.23, 0), // Counterweight pommel
    part(boxGeo(0.165, 0.165, 0.165), headMat, 0, 0.27, 0), // Heavy cube core
    part(boxGeo(0.185, 0.032, 0.185), trimMat, 0, 0.33, 0), // Upper iron band
    part(boxGeo(0.185, 0.032, 0.185), trimMat, 0, 0.21, 0), // Lower iron band
    part(boxGeo(0.19, 0.045, 0.052), coreGlowMat, 0, 0.27, 0), // Energy core vent X
    part(boxGeo(0.052, 0.045, 0.19), coreGlowMat, 0, 0.27, 0), // Energy core vent Z
    part(coneGeo(0.03, 0.06, 4), trimMat, 0, 0.385, 0) // Top spike boss
  );
}

function buildSpear(g: THREE.Group, id: string, primary: string, accent: string) {
  const m = resolveMaterialPbr(id, primary, accent);
  const isInferoid = id.startsWith('inferoid_');
  const shaftMat = pbrMat(isInferoid ? '#261c22' : '#734b27', isInferoid ? 0.56 : 0.84, isInferoid ? 0.42 : 0.05);
  const wrapMat = pbrMat(isInferoid ? '#991b1b' : '#4a3019', 0.86, 0.08, isInferoid ? '#ea580c' : undefined, isInferoid ? 0.35 : 0);
  const collarMat = pbrMat(m.trim, Math.max(0.24, m.rough), Math.min(0.92, m.metal + 0.12), isInferoid ? '#f97316' : undefined, isInferoid ? 0.65 : 0);
  const tipMat = pbrMat(m.blade, m.rough, m.metal, m.emissive, m.emInt * 0.45);
  g.add(
    part(octGeo(0.024, 0), collarMat, 0, -0.36, 0), // Butt ferrule
    part(cylGeo(0.017, 0.02, 0.68, 6), shaftMat, 0, -0.02, 0), // Long shaft
    part(cylGeo(0.023, 0.023, 0.14, 6), wrapMat, 0, -0.08, 0), // Leather hand wrap
    part(cylGeo(0.03, 0.023, 0.08, 6), collarMat, 0, 0.30, 0), // Socket collar
    part(boxGeo(0.095, 0.022, 0.032), collarMat, 0, 0.33, 0), // Crossed boar lugs
    part(boxGeo(0.058, 0.125, 0.022), tipMat, 0, 0.39, 0), // Leaf blade shoulder
    part(coneGeo(0.038, 0.16, 4), tipMat, 0, 0.52, 0, 0, Math.PI * 0.25, 0) // Tapered thrust point
  );
  if (isInferoid) {
    g.add(part(boxGeo(0.016, 0.20, 0.03), pbrMat('#fb923c', 0.16, 0.35, '#ea580c', 0.95), 0, 0.42, 0));
  }
}

function buildShield(g: THREE.Group, primary: string, accent: string) {
  const woodMat = pbrMat(primary, 0.72, 0.12);
  const rimMat = pbrMat(accent, 0.32, 0.76);
  g.add(
    part(boxGeo(0.24, 0.36, 0.036), woodMat, 0, 0, 0),
    part(boxGeo(0.27, 0.042, 0.048), rimMat, 0, 0.17, 0),
    part(boxGeo(0.27, 0.042, 0.048), rimMat, 0, -0.17, 0),
    part(boxGeo(0.038, 0.36, 0.046), rimMat, -0.125, 0, 0),
    part(boxGeo(0.038, 0.36, 0.046), rimMat, 0.125, 0, 0),
    part(cylGeo(0.046, 0.054, 0.035, 8), rimMat, 0, 0.02, 0.026, Math.PI * 0.5, 0, 0) // Center boss
  );
}

function buildShears(g: THREE.Group) {
  const bladeMat = pbrMat('#e2e8f0', 0.26, 0.82);
  const gripMat = pbrMat('#475569', 0.65, 0.3);
  g.add(
    part(torusGeo(0.036, 0.012, 6, 12), gripMat, -0.04, -0.08, 0),
    part(torusGeo(0.036, 0.012, 6, 12), gripMat, 0.04, -0.08, 0),
    part(boxGeo(0.035, 0.16, 0.012), bladeMat, -0.02, 0.04, 0.006, 0, 0, -0.25),
    part(boxGeo(0.035, 0.16, 0.012), bladeMat, 0.02, 0.04, -0.006, 0, 0, 0.25),
    part(cylGeo(0.012, 0.012, 0.026, 6), gripMat, 0, 0.01, 0, Math.PI * 0.5, 0, 0)
  );
}

function buildTorch(g: THREE.Group) {
  g.add(
    part(boxGeo(0.055, 0.36, 0.055), pbrMat('#6e4722', 0.88, 0.04), 0, 0.02, 0),
    part(boxGeo(0.072, 0.068, 0.072), pbrMat('#f97316', 0.35, 0.0, '#ea580c', 1.25), 0, 0.22, 0),
    part(octGeo(0.038, 0), pbrMat('#fde047', 0.2, 0, '#facc15', 1.6), 0, 0.27, 0)
  );
}

function buildLantern(g: THREE.Group, isEmber: boolean) {
  const frame = pbrMat('#1e293b', 0.48, 0.72);
  const glow = pbrMat(
    isEmber ? '#fb923c' : '#fde68a',
    0.2,
    0,
    isEmber ? '#ea580c' : '#f59e0b',
    1.35
  );
  g.add(
    part(boxGeo(0.16, 0.036, 0.16), frame, 0, -0.08, 0),
    part(boxGeo(0.125, 0.165, 0.125), glow, 0, 0.015, 0),
    part(boxGeo(0.165, 0.036, 0.165), frame, 0, 0.11, 0),
    part(coneGeo(0.09, 0.055, 4), frame, 0, 0.15, 0, 0, Math.PI * 0.25, 0),
    part(torusGeo(0.038, 0.009, 5, 10), frame, 0, 0.20, 0)
  );
}

function buildBucket(g: THREE.Group) {
  const metal = pbrMat('#94a3b8', 0.32, 0.8);
  const water = pbrMat('#38bdf8', 0.14, 0.1, '#0284c7', 0.35, true, 0.88);
  g.add(
    part(cylGeo(0.115, 0.088, 0.19, 10), metal, 0, 0, 0),
    part(cylGeo(0.098, 0.098, 0.025, 10), water, 0, 0.088, 0),
    part(torusGeo(0.112, 0.012, 5, 12, Math.PI), metal, 0, 0.095, 0, 0.35, 0, 0)
  );
}

function buildFlintSteel(g: THREE.Group, primary: string, accent: string) {
  const metal = pbrMat(primary, 0.3, 0.82);
  const flint = pbrMat('#1e293b', 0.78, 0.12);
  const spark = pbrMat(accent, 0.25, 0.1, accent, 0.85);
  g.add(
    part(torusGeo(0.068, 0.016, 6, 12, Math.PI * 1.4), metal, -0.02, 0.01, 0, 0, 0, 0.5),
    part(octGeo(0.052, 0), flint, 0.055, -0.02, 0),
    part(octGeo(0.024, 0), spark, 0.04, 0.06, 0.02)
  );
}

function buildDialTool(g: THREE.Group, primary: string, accent: string, isClock: boolean) {
  const ring = pbrMat(primary, 0.28, 0.85);
  const face = pbrMat(isClock ? '#1e3a8a' : '#f1f5f9', 0.45, 0.1);
  const hand = pbrMat(accent, 0.3, 0.5, isClock ? accent : undefined, isClock ? 0.35 : 0);
  g.add(
    part(cylGeo(0.105, 0.105, 0.036, 12), ring, 0, 0, 0, Math.PI * 0.5, 0, 0),
    part(cylGeo(0.082, 0.082, 0.042, 12), face, 0, 0, 0, Math.PI * 0.5, 0, 0),
    part(boxGeo(0.016, 0.068, 0.05), hand, 0, 0.022, 0.008, 0, 0, isClock ? 0.5 : -0.35),
    part(octGeo(0.024, 0), ring, 0, 0.115, 0)
  );
}

function buildTotem(g: THREE.Group) {
  const gold = pbrMat('#facc15', 0.26, 0.84, '#ca8a04', 0.18);
  const gem = pbrMat('#4ade80', 0.18, 0.2, '#22c55e', 0.85);
  g.add(
    part(boxGeo(0.11, 0.15, 0.055), gold, 0, -0.04, 0),
    part(boxGeo(0.13, 0.11, 0.065), gold, 0, 0.08, 0),
    part(boxGeo(0.24, 0.055, 0.038), gold, 0, 0.015, 0), // Outstretched wings
    part(octGeo(0.022, 0), gem, -0.032, 0.09, 0.034),
    part(octGeo(0.022, 0), gem, 0.032, 0.09, 0.034)
  );
}

function buildRocket(g: THREE.Group) {
  g.add(
    part(cylGeo(0.048, 0.048, 0.24, 8), pbrMat('#ef4444', 0.58, 0.08), 0, 0, 0),
    part(cylGeo(0.052, 0.052, 0.04, 8), pbrMat('#fde047', 0.45, 0.1), 0, -0.05, 0),
    part(cylGeo(0.052, 0.052, 0.04, 8), pbrMat('#f8fafc', 0.55, 0.05), 0, 0.04, 0),
    part(coneGeo(0.062, 0.12, 8), pbrMat('#dc2626', 0.5, 0.12), 0, 0.18, 0)
  );
}

function buildOrb(g: THREE.Group, id: string, primary: string, accent: string) {
  const outer = pbrMat(primary, 0.22, 0.18, primary, id === 'eye_of_ender' ? 0.55 : 0.22);
  const core = pbrMat(accent, 0.15, 0.2, accent, 0.65);
  g.add(
    part(sphereGeo(0.095, 10, 8), outer, 0, 0.02, 0),
    part(octGeo(0.055, 0), core, 0, 0.02, 0.045),
    part(torusGeo(0.115, 0.01, 5, 12), core, 0, 0.02, 0, 0.85, 0.4, 0)
  );
}

function buildBomb(g: THREE.Group) {
  g.add(
    part(sphereGeo(0.105, 10, 8), pbrMat('#1e293b', 0.42, 0.65), 0, 0, 0),
    part(cylGeo(0.028, 0.036, 0.05, 6), pbrMat('#64748b', 0.38, 0.72), 0, 0.105, 0),
    part(cylGeo(0.008, 0.008, 0.08, 4), pbrMat('#d6d3d1', 0.9, 0), 0.015, 0.155, 0, 0, 0, -0.35),
    part(octGeo(0.026, 0), pbrMat('#f97316', 0.2, 0, '#fb923c', 1.4), 0.035, 0.19, 0)
  );
}

function buildWings(g: THREE.Group, primary: string, accent: string) {
  const membrane = pbrMat(primary, 0.55, 0.2);
  const rib = pbrMat(accent, 0.28, 0.45, accent, 0.25);
  g.add(
    part(boxGeo(0.045, 0.18, 0.036), rib, 0, 0.02, 0),
    part(boxGeo(0.22, 0.24, 0.018), membrane, -0.11, 0.01, -0.02, 0, 0.24, 0.32),
    part(boxGeo(0.22, 0.24, 0.018), membrane, 0.11, 0.01, -0.02, 0, -0.24, -0.32)
  );
}

function buildBoat(g: THREE.Group, primary: string, accent: string) {
  const hull = pbrMat(primary, 0.78, 0.04);
  const rim = pbrMat(accent, 0.84, 0.04);
  g.add(
    part(boxGeo(0.22, 0.06, 0.3), hull, 0, -0.03, 0),
    part(boxGeo(0.032, 0.085, 0.3), rim, -0.1, 0.02, 0),
    part(boxGeo(0.032, 0.085, 0.3), rim, 0.1, 0.02, 0),
    part(boxGeo(0.22, 0.085, 0.032), rim, 0, 0.02, 0.14),
    part(boxGeo(0.22, 0.085, 0.032), rim, 0, 0.02, -0.14)
  );
}

function buildBottle(g: THREE.Group, primary: string, accent: string) {
  const glass = pbrMat('#e2e8f0', 0.12, 0.1, undefined, 0, true, 0.55);
  const liquid = pbrMat(primary, 0.18, 0.1, primary, 0.32);
  const cork = pbrMat('#92400e', 0.88, 0);
  g.add(
    part(sphereGeo(0.082, 8, 7), glass, 0, -0.02, 0),
    part(sphereGeo(0.066, 8, 7), liquid, 0, -0.03, 0),
    part(cylGeo(0.032, 0.038, 0.085, 7), glass, 0, 0.075, 0),
    part(cylGeo(0.036, 0.028, 0.036, 7), cork, 0, 0.125, 0),
    part(boxGeo(0.024, 0.04, 0.024), pbrMat(accent, 0.25, 0.1, accent, 0.3), 0.02, 0.01, 0.06)
  );
}

function buildIngot(g: THREE.Group, primary: string, accent: string) {
  const metal = pbrMat(primary, 0.28, 0.86);
  const bevel = pbrMat(accent, 0.36, 0.78);
  g.add(
    part(boxGeo(0.22, 0.062, 0.11), metal, 0, 0, 0),
    part(boxGeo(0.18, 0.034, 0.082), bevel, 0, 0.042, 0),
    part(boxGeo(0.23, 0.02, 0.12), bevel, 0, -0.026, 0)
  );
}

function buildGem(g: THREE.Group, primary: string, accent: string) {
  const gemMat = pbrMat(primary, 0.16, 0.35, accent, 0.28);
  const facet = pbrMat(accent, 0.22, 0.42);
  g.add(
    part(octGeo(0.095, 0), gemMat, 0, 0.02, 0),
    part(octGeo(0.056, 0), facet, 0.05, 0.04, 0.03, 0.5, 0.2, 0.4),
    part(octGeo(0.042, 0), facet, -0.05, -0.01, -0.02, -0.3, 0.6, 0.2)
  );
}

function buildRod(g: THREE.Group, id: string, primary: string, accent: string) {
  const shaft = pbrMat(primary, id === 'blaze_rod' ? 0.25 : 0.78, id === 'blaze_rod' ? 0.3 : 0.1, id === 'blaze_rod' ? accent : undefined, id === 'blaze_rod' ? 0.65 : 0);
  g.add(
    part(cylGeo(0.016, 0.019, 0.42, 6), shaft, 0, 0.02, 0)
  );
  if (id === 'arrow') {
    g.add(
      part(coneGeo(0.03, 0.08, 4), pbrMat('#cbd5e1', 0.3, 0.75), 0, 0.25, 0),
      part(boxGeo(0.065, 0.09, 0.008), pbrMat('#f8fafc', 0.85, 0), 0, -0.15, 0),
      part(boxGeo(0.008, 0.09, 0.065), pbrMat('#f8fafc', 0.85, 0), 0, -0.15, 0)
    );
  } else {
    g.add(part(cylGeo(0.022, 0.022, 0.06, 6), pbrMat(accent, 0.6, 0.15), 0, 0.19, 0));
  }
}

function buildFood(g: THREE.Group, arch: ItemModelArchetype, primary: string, accent: string) {
  const p = pbrMat(primary, 0.62, 0.04);
  const a = pbrMat(accent, 0.58, 0.04);
  switch (arch) {
    case 'food_apple':
      g.add(
        part(sphereGeo(0.09, 9, 7), p, 0, 0.01, 0),
        part(cylGeo(0.01, 0.01, 0.06, 4), pbrMat('#6e4722', 0.85, 0), 0, 0.11, 0, 0, 0, -0.2),
        part(boxGeo(0.06, 0.012, 0.032), a, 0.03, 0.11, 0, 0, 0, 0.45)
      );
      break;
    case 'food_loaf':
      g.add(
        part(boxGeo(0.22, 0.088, 0.115), p, 0, 0, 0),
        part(boxGeo(0.18, 0.032, 0.085), a, 0, 0.045, 0),
        part(boxGeo(0.035, 0.015, 0.095), a, -0.05, 0.06, 0, 0, 0.35, 0)
      );
      break;
    case 'food_meat':
      g.add(
        part(boxGeo(0.18, 0.055, 0.125), p, 0, 0, 0),
        part(boxGeo(0.07, 0.062, 0.05), a, -0.04, 0, 0),
        part(cylGeo(0.022, 0.022, 0.065, 6), pbrMat('#f1f5f9', 0.72, 0), -0.05, 0, 0)
      );
      break;
    case 'food_slice':
      g.add(
        part(boxGeo(0.19, 0.095, 0.048), p, 0, 0.02, 0),
        part(boxGeo(0.205, 0.036, 0.055), a, 0, -0.04, 0),
        part(octGeo(0.016, 0), pbrMat('#1e293b', 0.7, 0), -0.04, 0.025, 0.025)
      );
      break;
    case 'food_bowl':
    default:
      g.add(
        part(cylGeo(0.11, 0.065, 0.085, 9), pbrMat('#92400e', 0.8, 0), 0, -0.02, 0),
        part(cylGeo(0.095, 0.095, 0.02, 9), p, 0, 0.025, 0),
        part(octGeo(0.022, 0), a, 0.02, 0.04, 0.01)
      );
      break;
  }
}

function buildPaperItem(g: THREE.Group, arch: ItemModelArchetype, primary: string, accent: string) {
  const cover = pbrMat(primary, 0.58, 0.15, arch === 'book' ? primary : undefined, arch === 'book' ? 0.25 : 0);
  const trim = pbrMat(accent, 0.42, 0.25);
  if (arch === 'banner') {
    g.add(
      part(cylGeo(0.016, 0.016, 0.46, 6), pbrMat('#7c5328', 0.85, 0), 0, 0, 0),
      part(boxGeo(0.19, 0.28, 0.022), cover, 0, 0.07, 0.02),
      part(boxGeo(0.21, 0.028, 0.032), trim, 0, 0.21, 0.02)
    );
    return;
  }
  g.add(
    part(boxGeo(0.19, 0.23, 0.038), cover, 0, 0, 0),
    part(boxGeo(0.15, 0.19, 0.044), pbrMat('#fef3c7', 0.82, 0), 0.01, 0, 0),
    part(boxGeo(0.045, 0.235, 0.046), trim, -0.08, 0, 0)
  );
}

function buildArmorIcon(g: THREE.Group, id: string, primary: string, accent: string) {
  const m = resolveMaterialPbr(id, primary, accent);
  const main = pbrMat(m.blade, m.rough, m.metal, m.emissive, m.emInt);
  const trim = pbrMat(m.trim, Math.max(0.24, m.rough), Math.min(0.9, m.metal + 0.12));
  if (id.includes('helmet')) {
    g.add(
      part(boxGeo(0.2, 0.16, 0.2), main, 0, 0.02, 0),
      part(boxGeo(0.15, 0.06, 0.04), pbrMat('#0f172a', 0.5, 0.2), 0, 0.0, 0.095),
      part(boxGeo(0.215, 0.036, 0.215), trim, 0, 0.09, 0)
    );
  } else if (id.includes('chestplate')) {
    g.add(
      part(boxGeo(0.21, 0.24, 0.12), main, 0, 0, 0),
      part(boxGeo(0.09, 0.08, 0.13), trim, -0.11, 0.09, 0),
      part(boxGeo(0.09, 0.08, 0.13), trim, 0.11, 0.09, 0)
    );
  } else if (id.includes('leggings')) {
    g.add(
      part(boxGeo(0.2, 0.08, 0.11), trim, 0, 0.09, 0),
      part(boxGeo(0.085, 0.2, 0.105), main, -0.055, -0.03, 0),
      part(boxGeo(0.085, 0.2, 0.105), main, 0.055, -0.03, 0)
    );
  } else {
    g.add(
      part(boxGeo(0.095, 0.12, 0.145), main, -0.06, -0.02, 0),
      part(boxGeo(0.095, 0.12, 0.145), main, 0.06, -0.02, 0),
      part(boxGeo(0.102, 0.032, 0.152), trim, -0.06, 0.03, 0),
      part(boxGeo(0.102, 0.032, 0.152), trim, 0.06, 0.03, 0)
    );
  }
}

export function createHeldItemModel(
  itemId: ItemId | null,
  context: ItemModelContext = 'first',
  opts?: HeldItemModelOptions
): THREE.Group {
  const root = new THREE.Group();
  root.userData.isSharedItemModel = true;
  root.userData.itemId = itemId;

  const def = getItemDef(itemId);
  if (!def || itemId === null) return root;

  const primary = def.iconPrimary ?? '#94a3b8';
  const accent = def.iconAccent ?? '#475569';
  const id = String(itemId);
  const arch = getItemModelArchetype(itemId);
  const inner = new THREE.Group();

  switch (arch) {
    case 'sword':
      buildSword(inner, id, primary, accent);
      break;
    case 'pickaxe':
      buildPickaxe(inner, id, primary, accent);
      break;
    case 'axe':
      buildAxe(inner, id, primary, accent);
      break;
    case 'shovel':
      buildShovel(inner, id, primary, accent);
      break;
    case 'hoe':
      buildHoe(inner, id, primary, accent);
      break;
    case 'bow':
      buildBow(inner);
      break;
    case 'crossbow':
      buildCrossbow(inner, Boolean(opts?.crossbowLoaded));
      break;
    case 'trident':
      buildTrident(inner);
      break;
    case 'mace':
      buildMace(inner);
      break;
    case 'spear':
      buildSpear(inner, id, primary, accent);
      break;
    case 'shield':
      buildShield(inner, primary, accent);
      break;
    case 'shears':
      buildShears(inner);
      break;
    case 'torch':
      buildTorch(inner);
      break;
    case 'lantern':
      buildLantern(inner, itemId === BlockType.EMBER_LAMP);
      break;
    case 'bucket':
      buildBucket(inner);
      break;
    case 'flint_steel':
      buildFlintSteel(inner, primary, accent);
      break;
    case 'compass':
      buildDialTool(inner, primary, accent, false);
      break;
    case 'clock':
      buildDialTool(inner, primary, accent, true);
      break;
    case 'totem':
      buildTotem(inner);
      break;
    case 'rocket':
      buildRocket(inner);
      break;
    case 'orb':
      buildOrb(inner, id, primary, accent);
      break;
    case 'bomb':
      buildBomb(inner);
      break;
    case 'wings':
      buildWings(inner, primary, accent);
      break;
    case 'boat':
      buildBoat(inner, primary, accent);
      break;
    case 'bottle':
      buildBottle(inner, primary, accent);
      break;
    case 'ingot':
      buildIngot(inner, primary, accent);
      break;
    case 'gem':
      buildGem(inner, primary, accent);
      break;
    case 'rod':
      buildRod(inner, id, primary, accent);
      break;
    case 'bone':
      inner.add(
        part(cylGeo(0.018, 0.018, 0.24, 6), pbrMat(primary, 0.78, 0.02), 0, 0, 0, 0, 0, 0.3),
        part(sphereGeo(0.032, 6, 5), pbrMat(accent, 0.82, 0.02), -0.05, 0.11, 0),
        part(sphereGeo(0.032, 6, 5), pbrMat(accent, 0.82, 0.02), 0.05, -0.11, 0)
      );
      break;
    case 'egg':
      inner.add(
        part(sphereGeo(0.095, 9, 8), pbrMat(primary, 0.42, 0.08), 0, 0, 0),
        part(octGeo(0.042, 0), pbrMat(accent, 0.36, 0.15), 0.045, 0.035, 0.055),
        part(octGeo(0.032, 0), pbrMat(accent, 0.36, 0.15), -0.045, -0.03, 0.055)
      );
      inner.children[0].scale.set(0.88, 1.18, 0.88);
      break;
    case 'dust':
      inner.add(
        part(cylGeo(0.09, 0.11, 0.045, 8), pbrMat(primary, 0.9, 0.02), 0, -0.02, 0),
        part(octGeo(0.052, 0), pbrMat(accent, 0.82, 0.05), 0.02, 0.02, 0.01),
        part(octGeo(0.036, 0), pbrMat(primary, 0.85, 0.05), -0.03, 0.015, -0.01)
      );
      break;
    case 'food_apple':
    case 'food_loaf':
    case 'food_meat':
    case 'food_slice':
    case 'food_bowl':
      buildFood(inner, arch, primary, accent);
      break;
    case 'book':
    case 'map':
    case 'banner':
      buildPaperItem(inner, arch, primary, accent);
      break;
    case 'armor_piece':
      buildArmorIcon(inner, id, primary, accent);
      break;
    case 'block':
      buildTexturedBlockModel(inner, itemId as BlockType, primary, accent);
      break;
    case 'generic':
    default:
      inner.add(
        part(boxGeo(0.14, 0.14, 0.14), pbrMat(primary, 0.6, 0.2), 0, 0, 0),
        part(octGeo(0.06, 0), pbrMat(accent, 0.45, 0.3), 0, 0.07, 0)
      );
      break;
  }

  const grip = getItemGripPreset(itemId, context);
  inner.position.set(grip.pos[0], grip.pos[1], grip.pos[2]);
  inner.rotation.set(grip.rot[0], grip.rot[1], grip.rot[2]);
  inner.scale.setScalar(grip.scale);
  root.add(inner);
  return root;
}
