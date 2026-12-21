import {
  deleteStoredAddon,
  listStoredAddons,
  saveStoredAddon,
} from './customStore';
import { ALL_BIOMES, normalizeLegacyBiome } from './biomes';
import { BiomeType, BlockType, ItemId } from './types';

export type AddonCategory = 'mobs' | 'blocks' | 'audio' | 'structures';

export interface AddonMobDef {
  id: string;
  displayName: string;
  baseSpecies: 'cow' | 'sheep' | 'fox' | 'wolf' | 'slime' | 'zombie' | 'skeleton' | 'spider';
  tintColor: string;
  scale: number; // 0.6..1.8
  maxHp: number;
  walkSpeed: number;
  attackDamage: number;
  hostile: boolean;
  biomes: BiomeType[];
  dropItem: ItemId;
}

export interface AddonBlockDef {
  key: string;
  displayName: string;
  color: string;
  hardness: number;
  lightEmit?: boolean;
  description?: string;
}

export interface AddonAudioProfile {
  pitchMultiplier: number; // 0.75..1.3
  reverbBoost: number; // 0..0.35
}

export interface AddonAnimMultipliers {
  walkSpeedMult: number; // 0.7..1.6
  swayMult: number; // 0.5..2.0
  breakPulseMult: number; // 0.7..1.6
}

export interface AddonStructureDef {
  id: string;
  displayName: string;
  biomes: BiomeType[];
  rarity: number; // 0.01..0.15
  blocks: Array<{ dx: number; dy: number; dz: number; block: BlockType }>;
}

export interface AddonRuleFlags {
  fireflyGlow?: boolean;
  bonusOreDropChance?: number; // 0..0.35
}

export interface AddonRecord {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  categories: AddonCategory[];
  enabled: boolean;
  builtIn: boolean;
  createdAt: number;
  mobs?: AddonMobDef[];
  blocks?: AddonBlockDef[];
  audio?: AddonAudioProfile;
  animations?: AddonAnimMultipliers;
  structures?: AddonStructureDef[];
  rules?: AddonRuleFlags;
}

const VALID_BIOMES: BiomeType[] = ALL_BIOMES;
const VALID_BASE_SPECIES: AddonMobDef['baseSpecies'][] = [
  'cow',
  'sheep',
  'fox',
  'wolf',
  'slime',
  'zombie',
  'skeleton',
  'spider',
];

function isHex(val: unknown): val is string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export const STARTER_ADDONS: AddonRecord[] = [
  {
    id: 'starter_wilderness_critters',
    name: 'Wilderness Critters',
    version: '1.0.0',
    author: 'BLOCKVERSE',
    description: 'Adds custom biome-tinted creatures (Mossy Ram, Frost Fox, Ember Slime) with tuned stats and loot drops.',
    categories: ['mobs'],
    enabled: true,
    builtIn: true,
    createdAt: 1,
    mobs: [
      {
        id: 'addon_mossy_ram',
        displayName: 'Mossy Ram',
        baseSpecies: 'sheep',
        tintColor: '#6ee7b7',
        scale: 1.15,
        maxHp: 14,
        walkSpeed: 1.65,
        attackDamage: 0,
        hostile: false,
        biomes: ['Forest', 'Plains'],
        dropItem: BlockType.MOSSY_STONE,
      },
      {
        id: 'addon_frost_fox',
        displayName: 'Frost Fox',
        baseSpecies: 'fox',
        tintColor: '#bae6fd',
        scale: 1.05,
        maxHp: 12,
        walkSpeed: 2.3,
        attackDamage: 0,
        hostile: false,
        biomes: ['Snowy Mountains', 'Mountains'],
        dropItem: BlockType.ICE,
      },
      {
        id: 'addon_ember_slime',
        displayName: 'Ember Slime',
        baseSpecies: 'slime',
        tintColor: '#fb923c',
        scale: 1.2,
        maxHp: 16,
        walkSpeed: 1.5,
        attackDamage: 3,
        hostile: true,
        biomes: ['Desert'],
        dropItem: 'blaze_catalyst',
      },
    ],
  },
  {
    id: 'starter_lantern_ruins',
    name: 'Lantern & Ruin Structures',
    version: '1.0.0',
    author: 'BLOCKVERSE',
    description: 'Generates small atmospheric Stone Wayshrines and Mossy Lantern Arches inside newly explored chunks.',
    categories: ['structures', 'blocks'],
    enabled: true,
    builtIn: true,
    createdAt: 2,
    blocks: [
      {
        key: 'waystone_beacon',
        displayName: 'Waystone Beacon',
        color: '#f59e0b',
        hardness: 2.2,
        lightEmit: true,
        description: 'Decorative glowing shrine block found inside Lantern & Ruin structures.',
      },
    ],
    structures: [
      {
        id: 'struct_stone_wayshrine',
        displayName: 'Stone Wayshrine',
        biomes: ['Plains', 'Forest', 'Mountains'],
        rarity: 0.06,
        blocks: [
          { dx: 0, dy: 1, dz: 0, block: BlockType.MOSSY_STONE },
          { dx: 0, dy: 2, dz: 0, block: BlockType.CHISELED_STONE },
          { dx: 0, dy: 3, dz: 0, block: BlockType.LANTERN },
          { dx: -1, dy: 1, dz: 0, block: BlockType.STONE_BRICKS },
          { dx: 1, dy: 1, dz: 0, block: BlockType.STONE_BRICKS },
        ],
      },
      {
        id: 'struct_desert_obelisk',
        displayName: 'Sandstone Beacon',
        biomes: ['Desert'],
        rarity: 0.055,
        blocks: [
          { dx: 0, dy: 1, dz: 0, block: BlockType.CUT_SANDSTONE },
          { dx: 0, dy: 2, dz: 0, block: BlockType.CUT_SANDSTONE },
          { dx: 0, dy: 3, dz: 0, block: BlockType.SANDSTONE },
          { dx: 0, dy: 4, dz: 0, block: BlockType.TORCH },
        ],
      },
    ],
  },
  {
    id: 'starter_foley_atmosphere',
    name: 'Living Foley & Fireflies',
    version: '1.0.0',
    author: 'BLOCKVERSE',
    description: 'Enables warm acoustic pitch presence, livelier creature motion, floating dusk fireflies, and a gentle bonus ore drop chance.',
    categories: ['audio'],
    enabled: true,
    builtIn: true,
    createdAt: 3,
    audio: {
      pitchMultiplier: 1.04,
      reverbBoost: 0.08,
    },
    animations: {
      walkSpeedMult: 1.12,
      swayMult: 1.25,
      breakPulseMult: 1.1,
    },
    rules: {
      fireflyGlow: true,
      bonusOreDropChance: 0.1,
    },
  },
];

export function validateAndNormalizeAddonJson(
  rawText: string,
  fileName = 'custom_addon.json'
): { ok: true; addon: AddonRecord } | { ok: false; error: string } {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    return { ok: false, error: 'Malformed JSON file. Check syntax and try again.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Add-on JSON must be a single object.' };
  }

  const rawName = typeof parsed.name === 'string' && parsed.name.trim()
    ? parsed.name.trim().slice(0, 48)
    : fileName.replace(/\.json$/i, '').replace(/[_-]+/g, ' ').trim();
  if (!rawName) return { ok: false, error: 'Add-on manifest requires a valid "name".' };

  const slug = rawName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24);
  const id = `addon_${slug || 'custom'}_${Date.now().toString(36)}`;
  const categories = new Set<AddonCategory>();

  // Validate mobs
  const mobs: AddonMobDef[] = [];
  if (Array.isArray(parsed.mobs)) {
    for (const entry of parsed.mobs.slice(0, 12)) {
      if (!entry || typeof entry !== 'object') continue;
      const m = entry as Record<string, unknown>;
      const baseSpecies = VALID_BASE_SPECIES.includes(m.baseSpecies as AddonMobDef['baseSpecies'])
        ? (m.baseSpecies as AddonMobDef['baseSpecies'])
        : 'sheep';
      const biomes: BiomeType[] = Array.isArray(m.biomes)
        ? m.biomes
            .filter((b): b is string => typeof b === 'string')
            .map((b) => normalizeLegacyBiome(b))
            .filter((b, idx, arr) => VALID_BIOMES.includes(b) && arr.indexOf(b) === idx)
        : ['Plains'];
      mobs.push({
        id: typeof m.id === 'string' && m.id.trim() ? m.id.trim().slice(0, 32) : `${id}_mob_${mobs.length}`,
        displayName:
          typeof m.displayName === 'string' && m.displayName.trim()
            ? m.displayName.trim().slice(0, 32)
            : `Custom ${baseSpecies}`,
        baseSpecies,
        tintColor: isHex(m.tintColor) ? m.tintColor : '#a7f3d0',
        scale: clamp(Number(m.scale) || 1.0, 0.6, 1.8),
        maxHp: Math.round(clamp(Number(m.maxHp) || 12, 4, 80)),
        walkSpeed: clamp(Number(m.walkSpeed) || 1.6, 0.6, 4.0),
        attackDamage: Math.round(clamp(Number(m.attackDamage) || 0, 0, 12)),
        hostile: Boolean(m.hostile),
        biomes: biomes.length > 0 ? biomes : ['Plains'],
        dropItem: typeof m.dropItem === 'number' || typeof m.dropItem === 'string' ? (m.dropItem as ItemId) : 'raw_meat',
      });
    }
    if (mobs.length > 0) categories.add('mobs');
  }

  // Validate custom block descriptors
  const blocks: AddonBlockDef[] = [];
  if (Array.isArray(parsed.blocks)) {
    for (const entry of parsed.blocks.slice(0, 16)) {
      if (!entry || typeof entry !== 'object') continue;
      const b = entry as Record<string, unknown>;
      if (typeof b.displayName !== 'string' || !b.displayName.trim()) continue;
      blocks.push({
        key: typeof b.key === 'string' && b.key.trim() ? b.key.trim().slice(0, 32) : `blk_${blocks.length}`,
        displayName: b.displayName.trim().slice(0, 32),
        color: isHex(b.color) ? b.color : '#64748b',
        hardness: clamp(Number(b.hardness) || 1.5, 0.2, 20),
        lightEmit: Boolean(b.lightEmit),
        description: typeof b.description === 'string' ? b.description.slice(0, 120) : undefined,
      });
    }
    if (blocks.length > 0) categories.add('blocks');
  }

  // Validate audio & animations
  let audio: AddonAudioProfile | undefined;
  if (parsed.audio && typeof parsed.audio === 'object') {
    const a = parsed.audio as Record<string, unknown>;
    audio = {
      pitchMultiplier: clamp(Number(a.pitchMultiplier) || 1.0, 0.75, 1.3),
      reverbBoost: clamp(Number(a.reverbBoost) || 0, 0, 0.35),
    };
    categories.add('audio');
  }

  let animations: AddonAnimMultipliers | undefined;
  if (parsed.animations && typeof parsed.animations === 'object') {
    const an = parsed.animations as Record<string, unknown>;
    animations = {
      walkSpeedMult: clamp(Number(an.walkSpeedMult) || 1.0, 0.7, 1.6),
      swayMult: clamp(Number(an.swayMult) || 1.0, 0.5, 2.0),
      breakPulseMult: clamp(Number(an.breakPulseMult) || 1.0, 0.7, 1.6),
    };
    categories.add('audio');
  }

  // Validate compact surface structures
  const structures: AddonStructureDef[] = [];
  if (Array.isArray(parsed.structures)) {
    for (const entry of parsed.structures.slice(0, 8)) {
      if (!entry || typeof entry !== 'object') continue;
      const st = entry as Record<string, unknown>;
      if (!Array.isArray(st.blocks)) continue;
      const safeBlocks: Array<{ dx: number; dy: number; dz: number; block: BlockType }> = [];
      for (const part of st.blocks.slice(0, 40)) {
        if (!part || typeof part !== 'object') continue;
        const p = part as Record<string, unknown>;
        const bt = Number(p.block);
        if (!Number.isInteger(bt) || bt < 1 || bt > 110) continue;
        safeBlocks.push({
          dx: Math.round(clamp(Number(p.dx) || 0, -5, 5)),
          dy: Math.round(clamp(Number(p.dy) || 1, 0, 10)),
          dz: Math.round(clamp(Number(p.dz) || 0, -5, 5)),
          block: bt as BlockType,
        });
      }
      if (safeBlocks.length === 0) continue;
      const biomes: BiomeType[] = Array.isArray(st.biomes)
        ? st.biomes
            .filter((b): b is string => typeof b === 'string')
            .map((b) => normalizeLegacyBiome(b))
            .filter((b, idx, arr) => VALID_BIOMES.includes(b) && arr.indexOf(b) === idx)
        : ['Plains'];
      structures.push({
        id: typeof st.id === 'string' && st.id.trim() ? st.id.trim().slice(0, 32) : `${id}_st_${structures.length}`,
        displayName:
          typeof st.displayName === 'string' && st.displayName.trim()
            ? st.displayName.trim().slice(0, 36)
            : 'Custom Structure',
        biomes: biomes.length > 0 ? biomes : ['Plains'],
        rarity: clamp(Number(st.rarity) || 0.04, 0.01, 0.15),
        blocks: safeBlocks,
      });
    }
    if (structures.length > 0) categories.add('structures');
  }

  let rules: AddonRuleFlags | undefined;
  if (parsed.rules && typeof parsed.rules === 'object') {
    const r = parsed.rules as Record<string, unknown>;
    rules = {
      fireflyGlow: Boolean(r.fireflyGlow),
      bonusOreDropChance: clamp(Number(r.bonusOreDropChance) || 0, 0, 0.35),
    };
    if (categories.size === 0) categories.add('audio');
  }

  if (categories.size === 0) {
    return {
      ok: false,
      error: 'Add-on JSON must define at least one valid section: mobs, blocks, audio, animations, structures, or rules.',
    };
  }

  const addon: AddonRecord = {
    id,
    name: rawName,
    version: typeof parsed.version === 'string' ? parsed.version.slice(0, 16) : '1.0.0',
    author: typeof parsed.author === 'string' ? parsed.author.slice(0, 32) : 'Custom',
    description:
      typeof parsed.description === 'string'
        ? parsed.description.slice(0, 180)
        : 'Custom imported BLOCKVERSE add-on.',
    categories: Array.from(categories),
    enabled: true,
    builtIn: false,
    createdAt: Date.now(),
    mobs: mobs.length ? mobs : undefined,
    blocks: blocks.length ? blocks : undefined,
    audio,
    animations,
    structures: structures.length ? structures : undefined,
    rules,
  };

  return { ok: true, addon };
}

export async function loadAllAddons(): Promise<AddonRecord[]> {
  const stored = await listStoredAddons<AddonRecord>();
  const byId = new Map<string, AddonRecord>();
  for (const item of stored) {
    if (item && item.id) byId.set(item.id, item);
  }

  // Ensure curated starter add-ons exist (preserving user's enabled toggle if already saved)
  const merged: AddonRecord[] = [];
  for (const starter of STARTER_ADDONS) {
    const existing = byId.get(starter.id);
    if (existing) {
      merged.push({ ...starter, enabled: Boolean(existing.enabled) });
      byId.delete(starter.id);
    } else {
      merged.push({ ...starter });
      void saveStoredAddon(starter);
    }
  }

  // Append user-imported add-ons newest first
  const customs = Array.from(byId.values())
    .filter((a) => !a.builtIn)
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));

  return [...merged, ...customs];
}

export async function setAddonEnabled(addon: AddonRecord, enabled: boolean): Promise<AddonRecord> {
  const next = { ...addon, enabled };
  await saveStoredAddon(next);
  return next;
}

export async function saveImportedAddon(addon: AddonRecord): Promise<boolean> {
  return saveStoredAddon(addon);
}

export async function removeAddon(id: string): Promise<boolean> {
  if (STARTER_ADDONS.some((s) => s.id === id)) return false;
  return deleteStoredAddon(id);
}

export function computeActiveAddonHooks(addons: AddonRecord[]) {
  const active = addons.filter((a) => a.enabled);
  const mobs: AddonMobDef[] = [];
  const blocks: AddonBlockDef[] = [];
  const structures: AddonStructureDef[] = [];
  let pitchMultiplier = 1.0;
  let reverbBoost = 0;
  let walkSpeedMult = 1.0;
  let swayMult = 1.0;
  let breakPulseMult = 1.0;
  let fireflyGlow = false;
  let bonusOreDropChance = 0;

  for (const addon of active) {
    if (addon.mobs) mobs.push(...addon.mobs);
    if (addon.blocks) blocks.push(...addon.blocks);
    if (addon.structures) structures.push(...addon.structures);
    if (addon.audio) {
      pitchMultiplier *= addon.audio.pitchMultiplier;
      reverbBoost = Math.max(reverbBoost, addon.audio.reverbBoost);
    }
    if (addon.animations) {
      walkSpeedMult *= addon.animations.walkSpeedMult;
      swayMult *= addon.animations.swayMult;
      breakPulseMult *= addon.animations.breakPulseMult;
    }
    if (addon.rules) {
      if (addon.rules.fireflyGlow) fireflyGlow = true;
      if (addon.rules.bonusOreDropChance) {
        bonusOreDropChance = Math.min(0.35, bonusOreDropChance + addon.rules.bonusOreDropChance);
      }
    }
  }

  return {
    mobs,
    blocks,
    structures,
    audio: {
      pitchMultiplier: clamp(pitchMultiplier, 0.75, 1.3),
      reverbBoost: clamp(reverbBoost, 0, 0.35),
    },
    animations: {
      walkSpeedMult: clamp(walkSpeedMult, 0.7, 1.6),
      swayMult: clamp(swayMult, 0.5, 2.0),
      breakPulseMult: clamp(breakPulseMult, 0.7, 1.6),
    },
    rules: {
      fireflyGlow,
      bonusOreDropChance,
    },
  };
}
