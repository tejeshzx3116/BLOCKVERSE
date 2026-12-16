import { createItemSlot } from './blocks';
import { normalizeGameMode } from './gameModeRules';
import {
  BlockType,
  EquipmentState,
  FurnaceState,
  GameMode,
  GameSettings,
  InventorySlot,
  WorldSaveData,
} from './types';

const WORLD_SAVE_KEY = 'blockverse_world_save_v1';
const SETTINGS_KEY = 'blockverse_settings_v1';

export const PLAYER_INVENTORY_SIZE = 36; // 9 hotbar + 27 backpack
export const CHEST_SLOTS_COUNT = 27;

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'medium',
  sensitivity: 1.0,
  gyroscope: false,
  gyroSensitivity: 1.0,
  fov: 75,
  volume: 0.65,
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

export function normalizeInventory(raw: InventorySlot[] | undefined): InventorySlot[] {
  const out = Array.from({ length: PLAYER_INVENTORY_SIZE }, () => emptySlot());
  if (!Array.isArray(raw)) return createStarterInventory();
  const limit = Math.min(raw.length, PLAYER_INVENTORY_SIZE);
  for (let i = 0; i < limit; i++) {
    const s = raw[i];
    if (s && s.item !== null && s.item !== undefined && s.count > 0) {
      out[i] = {
        item: s.item,
        count: s.count,
        ...(s.durability !== undefined ? { durability: s.durability } : {}),
        ...(s.maxDurability !== undefined ? { maxDurability: s.maxDurability } : {}),
      };
    }
  }
  return out;
}

export function migrateWorldSaveData(parsed: WorldSaveData): WorldSaveData {
  const gameMode = normalizeGameMode(parsed.gameMode);
  const migrated: WorldSaveData = {
    ...parsed,
    gameMode,
    player: {
      ...parsed.player,
      isFlying: gameMode === 'creative' ? Boolean(parsed.player.isFlying) : false,
    },
    inventory: normalizeInventory(parsed.inventory),
    equipment: parsed.equipment
      ? { ...createEmptyEquipment(), ...parsed.equipment }
      : createEmptyEquipment(),
    chests: Array.isArray(parsed.chests) ? parsed.chests : [],
    furnaces: Array.isArray(parsed.furnaces) ? parsed.furnaces : [],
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
    // Seamless v1/v2 -> v3 migration preserving all world progress and defaulting legacy worlds to Survival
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
