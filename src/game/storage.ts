import { createItemSlot } from './blocks';
import { cloneSlotData } from './enchantments';
import { normalizeGameMode } from './gameModeRules';
import {
  BlockType,
  EquipmentState,
  FurnaceState,
  GameMode,
  GameSettings,
  InventorySlot,
  StationState,
  WorldSaveData,
} from './types';
import { DEPTH_SHIFT } from './world';

const WORLD_SAVE_KEY = 'blockverse_world_save_v1';
const SETTINGS_KEY = 'blockverse_settings_v1';

export const PLAYER_INVENTORY_SIZE = 36; // 9 hotbar + 27 backpack
export const CHEST_SLOTS_COUNT = 27;

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'medium',
  graphicsMode: 'auto',
  waterReflections: true,
  animatedWater: true,
  cloudDetail: true,
  foliageDetail: true,
  activeTexturePackId: 'default',
  sensitivity: 1.0,
  gyroscope: false,
  gyroSensitivity: 1.0,
  fov: 75,
  volume: 0.75,
  musicVolume: 0.45,
  sfxVolume: 0.8,
  muted: false,
  touchMode: 'auto',
  weatherMode: 'dynamic',
  showCoords: true,
};

export function emptySlot(): InventorySlot {
  return { item: null, count: 0 };
}

export function createEmptyEquipment(): EquipmentState {
  return {
    helmet: emptySlot(),
    chestplate: emptySlot(),
    leggings: emptySlot(),
    boots: emptySlot(),
    shield: emptySlot(),
  };
}

export function createEmptyChestSlots(): InventorySlot[] {
  return Array.from({ length: CHEST_SLOTS_COUNT }, () => emptySlot());
}

export function createEmptyFurnaceState(): FurnaceState {
  return {
    input: emptySlot(),
    fuel: emptySlot(),
    output: emptySlot(),
    burnRemaining: 0,
    burnMax: 1,
    smeltProgress: 0,
    smeltTime: 4,
  };
}

export function createStarterInventory(): InventorySlot[] {
  const slots: InventorySlot[] = Array.from({ length: PLAYER_INVENTORY_SIZE }, () => emptySlot());
  // Balanced survival starter kit in hotbar (slots 0..8)
  slots[0] = createItemSlot('wooden_pickaxe', 1);
  slots[1] = createItemSlot('wooden_sword', 1);
  slots[2] = createItemSlot('wooden_axe', 1);
  slots[3] = createItemSlot(BlockType.PLANKS, 16);
  slots[4] = createItemSlot(BlockType.COBBLESTONE, 12);
  slots[5] = createItemSlot(BlockType.TORCH, 8);
  slots[6] = createItemSlot('apple', 4);
  slots[7] = createItemSlot(BlockType.CRAFTING_TABLE, 1);
  slots[8] = createItemSlot(BlockType.CHEST, 1);
  return slots;
}

export function createCreativeStarterInventory(): InventorySlot[] {
  const slots: InventorySlot[] = Array.from({ length: PLAYER_INVENTORY_SIZE }, () => emptySlot());
  // Ready-to-build Creative Mode palette in hotbar (slots 0..8)
  slots[0] = createItemSlot(BlockType.GRASS, 64);
  slots[1] = createItemSlot(BlockType.STONE_BRICKS, 64);
  slots[2] = createItemSlot(BlockType.PLANKS, 64);
  slots[3] = createItemSlot(BlockType.WOOD, 64);
  slots[4] = createItemSlot(BlockType.BRICKS, 64);
  slots[5] = createItemSlot(BlockType.GLASS, 64);
  slots[6] = createItemSlot(BlockType.LANTERN, 64);
  slots[7] = createItemSlot(BlockType.WOOL_RED, 64);
  slots[8] = createItemSlot('spawn_egg_wolf', 16);
  return slots;
}

export function createStarterInventoryForMode(mode: GameMode): InventorySlot[] {
  return mode === 'creative' ? createCreativeStarterInventory() : createStarterInventory();
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function hasSavedWorld(): boolean {
  try {
    return Boolean(localStorage.getItem(WORLD_SAVE_KEY));
  } catch {
    return false;
  }
}

export function normalizeSlot(s: InventorySlot | undefined | null): InventorySlot {
  if (!s || s.item === null || s.item === undefined || s.count <= 0) {
    return emptySlot();
  }
  return cloneSlotData(s);
}

export function normalizeInventory(raw: InventorySlot[] | undefined): InventorySlot[] {
  const out = Array.from({ length: PLAYER_INVENTORY_SIZE }, () => emptySlot());
  if (!Array.isArray(raw)) return createStarterInventory();
  const limit = Math.min(raw.length, PLAYER_INVENTORY_SIZE);
  for (let i = 0; i < limit; i++) {
    out[i] = normalizeSlot(raw[i]);
  }
  return out;
}

function normalizeEquipment(raw: EquipmentState | undefined): EquipmentState {
  const empty = createEmptyEquipment();
  if (!raw) return empty;
  return {
    helmet: normalizeSlot(raw.helmet),
    chestplate: normalizeSlot(raw.chestplate),
    leggings: normalizeSlot(raw.leggings),
    boots: normalizeSlot(raw.boots),
    shield: normalizeSlot(raw.shield),
  };
}

function shiftPosKeyY(key: string, dy: number): string {
  const parts = key.split(',');
  if (parts.length !== 3) return key;
  const x = Number(parts[0]);
  const y = Number(parts[1]);
  const z = Number(parts[2]);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return key;
  return `${x},${y + dy},${z}`;
}

export function migrateWorldSaveData(parsed: WorldSaveData): WorldSaveData {
  const gameMode = normalizeGameMode(parsed.gameMode);
  const needsDepthShift = (parsed.version ?? 1) < 4;
  const dy = needsDepthShift ? DEPTH_SHIFT : 0;

  const migratedModified: Array<[string, number]> =
    needsDepthShift && Array.isArray(parsed.modifiedBlocks)
      ? parsed.modifiedBlocks.map(([k, v]) => [shiftPosKeyY(k, dy), v])
      : Array.isArray(parsed.modifiedBlocks)
        ? parsed.modifiedBlocks
        : [];

  const migratedChests = Array.isArray(parsed.chests)
    ? parsed.chests.map(([k, slots]): [string, InventorySlot[]] => [
        needsDepthShift ? shiftPosKeyY(k, dy) : k,
        Array.isArray(slots) ? slots.map((s) => normalizeSlot(s)) : createEmptyChestSlots(),
      ])
    : [];

  const migratedFurnaces = Array.isArray(parsed.furnaces)
    ? parsed.furnaces.map(([k, f]): [string, FurnaceState] => [
        needsDepthShift ? shiftPosKeyY(k, dy) : k,
        {
          ...createEmptyFurnaceState(),
          ...f,
          input: normalizeSlot(f?.input),
          fuel: normalizeSlot(f?.fuel),
          output: normalizeSlot(f?.output),
        },
      ])
    : [];

  const stationsMap = new Map<string, StationState>();
  if (Array.isArray(parsed.stations)) {
    for (const [k, st] of parsed.stations) {
      if (!st || !st.type) continue;
      const key = needsDepthShift ? shiftPosKeyY(k, dy) : k;
      stationsMap.set(key, st);
    }
  }
  // Seamless v4 -> v5 migration: bring any legacy furnaces into the unified stations map
  for (const [k, f] of migratedFurnaces) {
    if (!stationsMap.has(k)) {
      stationsMap.set(k, { type: 'furnace', furnace: f });
    }
  }

  const migratedSpawnOverride = parsed.spawnOverride
    ? {
        x: parsed.spawnOverride.x,
        y: parsed.spawnOverride.y + dy,
        z: parsed.spawnOverride.z,
      }
    : null;

  const migrated: WorldSaveData = {
    ...parsed,
    version: 5,
    gameMode,
    spawnOverride: migratedSpawnOverride,
    player: {
      ...parsed.player,
      y: parsed.player.y + dy,
      isFlying: gameMode === 'creative' ? Boolean(parsed.player.isFlying) : false,
    },
    inventory: normalizeInventory(parsed.inventory),
    equipment: normalizeEquipment(parsed.equipment),
    modifiedBlocks: migratedModified,
    chests: migratedChests,
    furnaces: migratedFurnaces,
    stations: Array.from(stationsMap.entries()),
  };
  return migrated;
}

export function loadSavedWorld(): WorldSaveData | null {
  try {
    const raw = localStorage.getItem(WORLD_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorldSaveData;
    if (!parsed || typeof parsed.seed !== 'number' || !parsed.player) {
      return null;
    }
    // Seamless v1/v2/v3/v4 -> v5 migration preserving all world progress and defaulting legacy worlds to Survival
    return migrateWorldSaveData(parsed);
  } catch {
    return null;
  }
}

export function saveWorld(data: WorldSaveData): boolean {
  try {
    localStorage.setItem(WORLD_SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearSavedWorld(): void {
  try {
    localStorage.removeItem(WORLD_SAVE_KEY);
  } catch {
    // Ignore
  }
}
