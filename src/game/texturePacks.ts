import JSZip from 'jszip';
import {
  deleteStoredTexturePack,
  listStoredTexturePacks,
  saveStoredTexturePack,
} from './customStore';
import {
  ATLAS_COLS,
  ATLAS_ROWS,
  getBaseAtlasCanvas,
  paintAnimatedWaterCanvas,
  RENDER_TILE_SIZE,
} from './textures';

export type TexturePackFormat = 'default' | 'json' | 'png-tile' | 'png-atlas' | 'zip';

export interface TexturePackSwatch {
  key: string;
  label: string;
  dataUrl: string;
}

export interface TexturePackRecord {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  format: TexturePackFormat;
  builtIn?: boolean;
  createdAt: number;
  /** Map of logical tile key (e.g. "grass_top", "stone", "water") -> data URL or "#rrggbb" hex color */
  tileOverrides: Record<string, string>;
  /** Optional full atlas data URL (1:2 aspect ratio, 8 cols x 16 rows) */
  fullAtlasDataUrl?: string;
  waterTint?: string;
  skyTint?: string;
  foliageTint?: string;
  previewSwatches: TexturePackSwatch[];
  warnings: string[];
}

export const DEFAULT_PACK_ID = 'default';

/** Logical tile name -> atlas tile index (0..95) */
export const TILE_KEY_MAP: Record<string, number> = {
  grass_top: 0,
  grass: 0,
  grass_side: 1,
  dirt: 2,
  stone: 3,
  sand: 4,
  water: 5,
  wood: 6,
  oak_log: 6,
  oak_wood: 6,
  wood_side: 6,
  wood_top: 7,
  oak_top: 7,
  leaves: 8,
  oak_leaves: 8,
  coal_ore: 9,
  iron_ore: 10,
  gold_ore: 11,
  planks: 12,
  oak_planks: 12,
  cobblestone: 13,
  cobble: 13,
  crafting_table_top: 14,
  crafting_table_side: 15,
  torch: 16,
  glass: 17,
  snow: 18,
  snow_top: 18,
  snow_side: 19,
  bedrock: 20,
  birch_wood: 21,
  birch_log: 21,
  cactus_side: 22,
  cactus: 22,
  cactus_top: 23,
  furnace_front: 24,
  furnace_side: 24,
  furnace_top: 25,
  chest_side: 26,
  chest_top: 27,
  lantern: 28,
  campfire: 29,
  bed_top: 30,
  bed_side: 31,
  bookshelf: 32,
  stone_bricks: 33,
  mossy_stone: 34,
  bricks: 35,
  sandstone: 36,
  red_sand: 37,
  obsidian: 38,
  ice: 39,
  clay: 40,
  gravel: 41,
  granite: 42,
  diorite: 43,
  andesite: 44,
  wool_white: 45,
  wool_red: 46,
  wool_blue: 47,
  wool_green: 48,
  concrete_slate: 49,
  concrete_amber: 50,
  copper_ore: 51,
  redstone_ore: 52,
  lapis_ore: 53,
  diamond_ore: 54,
  emerald_ore: 55,
  crystal_ore: 56,
  spruce_wood: 57,
  cherry_wood: 58,
  bamboo: 59,
  pumpkin: 60,
  melon: 61,
  redstone_lamp: 62,
  respawn_anchor: 63,
  blast_furnace_top: 64,
  blast_furnace_side: 65,
  smoker_top: 66,
  smoker_side: 67,
  stonecutter_top: 68,
  stonecutter_side: 69,
  smithing_table_top: 70,
  smithing_table_side: 71,
  crafter_top: 72,
  crafter_side: 73,
  anvil_top: 74,
  anvil_side: 75,
  grindstone_top: 76,
  grindstone_side: 77,
  enchanting_table_top: 78,
  enchanting_table_side: 79,
  loom_top: 80,
  loom_side: 81,
  brewing_stand_top: 82,
  brewing_stand_side: 83,
  cartography_table_top: 84,
  cartography_table_side: 85,
  composter_top: 86,
  composter_side: 87,
  cauldron_top: 88,
  cauldron_side: 89,
  polished_granite: 90,
  polished_diorite: 91,
  polished_andesite: 92,
  chiseled_stone: 93,
  cut_sandstone: 94,
  smooth_stone: 95,
};

const PREVIEW_TILE_SPECS: Array<{ key: string; label: string; index: number }> = [
  { key: 'grass_side', label: 'Grass', index: 1 },
  { key: 'stone', label: 'Stone', index: 3 },
  { key: 'wood', label: 'Wood', index: 6 },
  { key: 'iron_ore', label: 'Iron Ore', index: 10 },
  { key: 'diamond_ore', label: 'Diamond', index: 54 },
  { key: 'water', label: 'Water', index: 5 },
];

const MAX_IMPORT_BYTES = 12 * 1024 * 1024; // 12 MB safety guard for Android WebView

export function resolveTileIndex(rawKey: string): number | null {
  const clean = rawKey
    .toLowerCase()
    .replace(/\.(png|jpg|jpeg|webp)$/i, '')
    .split('/')
    .pop()!
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');

  if (clean in TILE_KEY_MAP) return TILE_KEY_MAP[clean];
  // Numeric tile index support ("0".."95")
  if (/^\d+$/.test(clean)) {
    const n = Number(clean);
    if (n >= 0 && n <= 95) return n;
  }
  return null;
}

export function isValidHexColor(val: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

export function extractSwatchesFromCanvas(canvas: HTMLCanvasElement): TexturePackSwatch[] {
  if (typeof document === 'undefined') return [];
  const swatches: TexturePackSwatch[] = [];
  for (const spec of PREVIEW_TILE_SPECS) {
    const tmp = document.createElement('canvas');
    tmp.width = 32;
    tmp.height = 32;
    const ctx = tmp.getContext('2d');
    if (!ctx) continue;
    ctx.imageSmoothingEnabled = false;
    const sx = (spec.index % ATLAS_COLS) * RENDER_TILE_SIZE;
    const sy = Math.floor(spec.index / ATLAS_COLS) * RENDER_TILE_SIZE;
    ctx.drawImage(canvas, sx, sy, RENDER_TILE_SIZE, RENDER_TILE_SIZE, 0, 0, 32, 32);
    swatches.push({ key: spec.key, label: spec.label, dataUrl: tmp.toDataURL() });
  }
  return swatches;
}

export function getDefaultTexturePack(): TexturePackRecord {
  let previewSwatches: TexturePackSwatch[] = [];
  try {
    previewSwatches = extractSwatchesFromCanvas(getBaseAtlasCanvas());
  } catch {
    previewSwatches = [];
  }
  return {
    id: DEFAULT_PACK_ID,
    name: 'BLOCKVERSE Default',
    version: '2.0.0',
    author: 'BLOCKVERSE',
    description: 'Enhanced 32×32 procedural voxel atlas with crisp bevel detail, bright ores, and animated turquoise water.',
    format: 'default',
    builtIn: true,
    createdAt: 0,
    tileOverrides: {},
    previewSwatches,
    warnings: [],
  };
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image blob.'));
    reader.readAsDataURL(blob);
  });
}

function makePackId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 24);
  return `pack_${slug || 'custom'}_${Date.now().toString(36)}`;
}

/**
 * Safely composites a Texture Pack on top of the built-in 32x32 BLOCKVERSE atlas.
 * Broken or unreadable tiles fall back individually to the default tile — never crashes.
 */
export async function compositePackOntoAtlas(
  targetCanvas: HTMLCanvasElement,
  pack: TexturePackRecord | null,
  waterCanvas?: HTMLCanvasElement | null
): Promise<{ appliedTiles: number; failedTiles: number; waterTint: string | null; skyTint: string | null; foliageTint: string | null }> {
  const base = getBaseAtlasCanvas();
  targetCanvas.width = base.width;
  targetCanvas.height = base.height;
  const ctx = targetCanvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
  ctx.drawImage(base, 0, 0);

  let appliedTiles = 0;
  let failedTiles = 0;

  if (!pack || pack.id === DEFAULT_PACK_ID) {
    if (waterCanvas) paintAnimatedWaterCanvas(waterCanvas);
    return { appliedTiles: 0, failedTiles: 0, waterTint: null, skyTint: null, foliageTint: null };
  }

  // 1. Optional full atlas image overlay
  if (pack.fullAtlasDataUrl) {
    const atlasImg = await loadImageElement(pack.fullAtlasDataUrl);
    if (atlasImg && atlasImg.width >= ATLAS_COLS && atlasImg.height >= ATLAS_ROWS) {
      ctx.drawImage(atlasImg, 0, 0, targetCanvas.width, targetCanvas.height);
      appliedTiles += 96;
    } else {
      failedTiles += 1;
    }
  }

  // 2. Per-tile overrides (data URL images or flat hex color recolors)
  const entries = Object.entries(pack.tileOverrides || {});
  for (const [key, value] of entries) {
    const tileIdx = resolveTileIndex(key);
    if (tileIdx === null || typeof value !== 'string') {
      failedTiles += 1;
      continue;
    }
    const dx = (tileIdx % ATLAS_COLS) * RENDER_TILE_SIZE;
    const dy = Math.floor(tileIdx / ATLAS_COLS) * RENDER_TILE_SIZE;

    if (isValidHexColor(value)) {
      ctx.fillStyle = value;
      ctx.fillRect(dx, dy, RENDER_TILE_SIZE, RENDER_TILE_SIZE);
      // Add subtle crisp voxel shading over flat color overrides
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(dx, dy, RENDER_TILE_SIZE, 2);
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.fillRect(dx, dy + RENDER_TILE_SIZE - 2, RENDER_TILE_SIZE, 2);
      appliedTiles += 1;
    } else if (value.startsWith('data:image/')) {
      const img = await loadImageElement(value);
      if (img && img.width > 0 && img.height > 0) {
        ctx.clearRect(dx, dy, RENDER_TILE_SIZE, RENDER_TILE_SIZE);
        ctx.drawImage(img, dx, dy, RENDER_TILE_SIZE, RENDER_TILE_SIZE);
        appliedTiles += 1;
      } else {
        failedTiles += 1;
      }
    } else {
      failedTiles += 1;
    }
  }

  const waterTint = pack.waterTint && isValidHexColor(pack.waterTint) ? pack.waterTint : null;
  const skyTint = pack.skyTint && isValidHexColor(pack.skyTint) ? pack.skyTint : null;
  const foliageTint =
    pack.foliageTint && isValidHexColor(pack.foliageTint) ? pack.foliageTint : null;

  if (waterCanvas) {
    paintAnimatedWaterCanvas(waterCanvas, waterTint ?? undefined);
  }

  return { appliedTiles, failedTiles, waterTint, skyTint, foliageTint };
}

export interface ImportPackResult {
  ok: boolean;
  pack?: TexturePackRecord;
  error?: string;
}

/**
 * Validates and parses a JSON manifest, single PNG tile, full PNG atlas, or ZIP texture pack.
 */
export async function importTexturePackFile(file: File): Promise<ImportPackResult> {
  if (!file) return { ok: false, error: 'No file selected.' };
  if (file.size > MAX_IMPORT_BYTES) {
    return { ok: false, error: 'Pack file is larger than 12 MB. Use a smaller mobile-friendly pack.' };
  }

  const lowerName = file.name.toLowerCase();
  try {
    let pack: TexturePackRecord | null = null;

    if (lowerName.endsWith('.json')) {
      const text = await file.text();
      pack = parseJsonPack(text, file.name);
    } else if (lowerName.endsWith('.png') || lowerName.endsWith('.webp')) {
      const dataUrl = await readFileAsDataUrl(file);
      const img = await loadImageElement(dataUrl);
      if (!img || img.width <= 0 || img.height <= 0) {
        return { ok: false, error: 'Could not decode image file.' };
      }
      const ratio = img.height / img.width;
      const isFullAtlas = Math.abs(ratio - 2.0) < 0.08 && img.width >= 64;
      const displayName = file.name.replace(/\.(png|webp)$/i, '').replace(/[_-]+/g, ' ').trim();

      if (isFullAtlas) {
        pack = {
          id: makePackId(displayName),
          name: displayName || 'Custom Atlas Pack',
          version: '1.0.0',
          author: 'Imported',
          description: `Full ${img.width}×${img.height} custom block atlas override.`,
          format: 'png-atlas',
          createdAt: Date.now(),
          tileOverrides: {},
          fullAtlasDataUrl: dataUrl,
          previewSwatches: [],
          warnings: [],
        };
      } else {
        const matchedIdx = resolveTileIndex(file.name);
        if (matchedIdx === null) {
          return {
            ok: false,
            error:
              'Unrecognized PNG filename. Name it after a block (e.g. grass_top.png, stone.png, diamond_ore.png, water.png) or upload an 8×16 full atlas.',
          };
        }
        const key = file.name.replace(/\.(png|webp)$/i, '').toLowerCase();
        pack = {
          id: makePackId(displayName),
          name: `${displayName || key} Tile`,
          version: '1.0.0',
          author: 'Imported',
          description: `Single PNG tile override for "${key}".`,
          format: 'png-tile',
          createdAt: Date.now(),
          tileOverrides: { [key]: dataUrl },
          previewSwatches: [],
          warnings: [],
        };
      }
    } else if (lowerName.endsWith('.zip')) {
      pack = await parseZipPack(file);
    } else {
      return {
        ok: false,
        error: 'Unsupported format. Please import a .json pack, .png tile/atlas, or .zip archive.',
      };
    }

    if (!pack) {
      return { ok: false, error: 'Pack did not contain any valid textures.' };
    }

    // Generate live swatch preview safely via temporary canvas
    if (typeof document !== 'undefined') {
      const tmp = document.createElement('canvas');
      await compositePackOntoAtlas(tmp, pack);
      pack.previewSwatches = extractSwatchesFromCanvas(tmp);
    }

    await saveStoredTexturePack(pack);
    return { ok: true, pack };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid texture pack file.';
    return { ok: false, error: msg };
  }
}

export function parseJsonPack(rawJson: string, fileName = 'custom_pack.json'): TexturePackRecord {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    throw new Error('Malformed JSON file. Check syntax and try again.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('JSON pack must be an object.');
  }

  const warnings: string[] = [];
  const rawTiles = (parsed.tiles ?? parsed.textures ?? {}) as Record<string, unknown>;
  const tileOverrides: Record<string, string> = {};

  if (rawTiles && typeof rawTiles === 'object') {
    for (const [k, v] of Object.entries(rawTiles)) {
      if (typeof v !== 'string') {
        warnings.push(`Skipped invalid entry "${k}"`);
        continue;
      }
      if (resolveTileIndex(k) === null) {
        warnings.push(`Unknown tile "${k}" ignored`);
        continue;
      }
      if (!isValidHexColor(v) && !v.startsWith('data:image/')) {
        warnings.push(`Skipped unsupported tile value for "${k}"`);
        continue;
      }
      tileOverrides[k] = v;
    }
  }

  const fullAtlas =
    typeof parsed.atlas === 'string' && parsed.atlas.startsWith('data:image/')
      ? parsed.atlas
      : undefined;
  const waterTint =
    typeof parsed.waterTint === 'string' && isValidHexColor(parsed.waterTint)
      ? parsed.waterTint
      : undefined;
  const skyTint =
    typeof parsed.skyTint === 'string' && isValidHexColor(parsed.skyTint)
      ? parsed.skyTint
      : undefined;
  const foliageTint =
    typeof parsed.foliageTint === 'string' && isValidHexColor(parsed.foliageTint)
      ? parsed.foliageTint
      : undefined;

  if (!fullAtlas && Object.keys(tileOverrides).length === 0 && !waterTint && !skyTint && !foliageTint) {
    throw new Error('No supported textures, atlas, or tint overrides found in JSON pack.');
  }

  const baseName = fileName.replace(/\.json$/i, '').replace(/[_-]+/g, ' ').trim();
  const name = typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 48) : baseName || 'JSON Texture Pack';

  return {
    id: makePackId(name),
    name,
    version: typeof parsed.version === 'string' ? parsed.version.slice(0, 16) : '1.0.0',
    author: typeof parsed.author === 'string' ? parsed.author.slice(0, 32) : 'Custom',
    description:
      typeof parsed.description === 'string'
        ? parsed.description.slice(0, 180)
        : `Custom JSON pack with ${Object.keys(tileOverrides).length} tile override(s).`,
    format: 'json',
    createdAt: Date.now(),
    tileOverrides,
    fullAtlasDataUrl: fullAtlas,
    waterTint,
    skyTint,
    foliageTint,
    previewSwatches: [],
    warnings: warnings.slice(0, 8),
  };
}

async function parseZipPack(file: File): Promise<TexturePackRecord> {
  const zip = await JSZip.loadAsync(file);
  const warnings: string[] = [];
  let manifest: Record<string, unknown> = {};

  const manifestEntry =
    zip.file('pack.json') ||
    zip.file('manifest.json') ||
    zip.file(/\/(pack|manifest)\.json$/i)[0];

  if (manifestEntry) {
    try {
      const txt = await manifestEntry.async('string');
      manifest = JSON.parse(txt) as Record<string, unknown>;
    } catch {
      warnings.push('pack.json could not be parsed; loaded PNG textures directly.');
    }
  }

  const tileOverrides: Record<string, string> = {};
  let fullAtlasDataUrl: string | undefined;

  const entries = Object.values(zip.files).filter(
    (entry) => !entry.dir && /\.(png|webp)$/i.test(entry.name) && !entry.name.startsWith('__MACOSX')
  );

  if (entries.length > 140) {
    throw new Error('ZIP archive contains too many image files (max 140).');
  }

  for (const entry of entries) {
    const baseName = entry.name.split('/').pop() || entry.name;
    const blob = await entry.async('blob');
    if (blob.size > 4 * 1024 * 1024) {
      warnings.push(`Skipped oversized image "${baseName}"`);
      continue;
    }
    const mime = baseName.toLowerCase().endsWith('.webp') ? 'image/webp' : 'image/png';
    const typedBlob = blob.type ? blob : new Blob([blob], { type: mime });
    const dataUrl = await blobToDataUrl(typedBlob);

    if (/^atlas\.(png|webp)$/i.test(baseName)) {
      fullAtlasDataUrl = dataUrl;
      continue;
    }

    const tileIdx = resolveTileIndex(baseName);
    if (tileIdx !== null) {
      const key = baseName.replace(/\.(png|webp)$/i, '').toLowerCase();
      tileOverrides[key] = dataUrl;
    } else {
      warnings.push(`Ignored unrecognized texture "${baseName}"`);
    }
  }

  const waterTint =
    typeof manifest.waterTint === 'string' && isValidHexColor(manifest.waterTint)
      ? manifest.waterTint
      : undefined;
  const skyTint =
    typeof manifest.skyTint === 'string' && isValidHexColor(manifest.skyTint)
      ? manifest.skyTint
      : undefined;
  const foliageTint =
    typeof manifest.foliageTint === 'string' && isValidHexColor(manifest.foliageTint)
      ? manifest.foliageTint
      : undefined;

  if (!fullAtlasDataUrl && Object.keys(tileOverrides).length === 0 && !waterTint && !skyTint && !foliageTint) {
    throw new Error('ZIP archive did not contain an atlas.png or recognized block PNG tiles.');
  }

  const fallbackName = file.name.replace(/\.zip$/i, '').replace(/[_-]+/g, ' ').trim();
  const name =
    typeof manifest.name === 'string' && manifest.name.trim()
      ? manifest.name.trim().slice(0, 48)
      : fallbackName || 'ZIP Texture Pack';

  return {
    id: makePackId(name),
    name,
    version: typeof manifest.version === 'string' ? manifest.version.slice(0, 16) : '1.0.0',
    author: typeof manifest.author === 'string' ? manifest.author.slice(0, 32) : 'Custom',
    description:
      typeof manifest.description === 'string'
        ? manifest.description.slice(0, 180)
        : `ZIP pack with ${Object.keys(tileOverrides).length} tile(s)${fullAtlasDataUrl ? ' + full atlas' : ''}.`,
    format: 'zip',
    createdAt: Date.now(),
    tileOverrides,
    fullAtlasDataUrl,
    waterTint,
    skyTint,
    foliageTint,
    previewSwatches: [],
    warnings: warnings.slice(0, 8),
  };
}

export async function getAllTexturePacks(): Promise<TexturePackRecord[]> {
  const stored = await listStoredTexturePacks<TexturePackRecord>();
  const custom = stored
    .filter((p) => p && p.id && p.id !== DEFAULT_PACK_ID)
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  return [getDefaultTexturePack(), ...custom];
}

export async function removeTexturePack(id: string): Promise<boolean> {
  if (id === DEFAULT_PACK_ID) return false;
  return deleteStoredTexturePack(id);
}
