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
  SaveWorldResult,
  StationState,
  WorldSaveData,
  WorldSummary,
} from './types';
import { DEPTH_SHIFT } from './world';
import {
  deleteWorldFromIdb,
  getAllWorldsFromIdb,
  getWorldBackupFromIdb,
  getWorldFromIdb,
  putWorldInIdb,
} from './worldBackupDb';

const WORLD_SAVE_KEY = 'blockverse_world_save_v1'; // Preserved legacy key (never auto-deleted)
const WORLD_INDEX_KEY = 'blockverse_world_index_v1';
const WORLD_DATA_PREFIX = 'blockverse_world_data_v1_';
const WORLD_BACKUP_PREFIX = 'blockverse_world_backup_v1_';
const ACTIVE_WORLD_ID_KEY = 'blockverse_active_world_id_v1';
const DELETED_LEGACY_TOMBSTONE_KEY = 'blockverse_deleted_legacy_ids_v1';
const SETTINGS_KEY = 'blockverse_settings_v1';

export const LEGACY_WORLD_ID = 'legacy_world_v1';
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
  ambientVolume: 0.72,
  muted: false,
  touchMode: 'auto',
  weatherMode: 'dynamic',
  showCoords: true,
  cinematicEffects: 'full',
  cinematicVolume: 0.85,
};

const DIM_TRAVEL_COMPLETED_KEY = 'blockverse_dim_travel_done_v1';

export function hasCompletedDimensionalTravel(): boolean {
  try {
    return localStorage.getItem(DIM_TRAVEL_COMPLETED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markDimensionalTravelCompleted(): void {
  try {
    localStorage.setItem(DIM_TRAVEL_COMPLETED_KEY, '1');
  } catch {
    // Ignore storage quota / privacy mode
  }
}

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
    offhand: emptySlot(),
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

export function normalizeSlot(s: InventorySlot | undefined | null): InventorySlot {
  if (!s || s.item === null || s.item === undefined || s.count <= 0) {
    return emptySlot();
  }
  const cloned = cloneSlotData(s);
  if (typeof cloned.item === 'string' && cloned.item.startsWith('netherite_')) {
    cloned.item = `inferoid_${cloned.item.slice('netherite_'.length)}`;
  }
  return cloned;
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

function normalizeEquipment(raw: Partial<EquipmentState> | undefined): EquipmentState {
  const empty = createEmptyEquipment();
  if (!raw) return empty;
  return {
    helmet: normalizeSlot(raw.helmet),
    chestplate: normalizeSlot(raw.chestplate),
    leggings: normalizeSlot(raw.leggings),
    boots: normalizeSlot(raw.boots),
    shield: normalizeSlot(raw.shield),
    offhand: normalizeSlot(raw.offhand),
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

export function generateWorldId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `world_${ts}_${rand}`;
}

function isValidSavePayload(parsed: unknown): parsed is WorldSaveData {
  if (!parsed || typeof parsed !== 'object') return false;
  const candidate = parsed as Partial<WorldSaveData>;
  return (
    typeof candidate.seed === 'number' &&
    Number.isFinite(candidate.seed) &&
    Boolean(candidate.player) &&
    typeof candidate.player?.x === 'number' &&
    typeof candidate.player?.y === 'number' &&
    typeof candidate.player?.z === 'number'
  );
}

function parseRawWorld(
  raw: string | null,
  fallbackId?: string
): { data: WorldSaveData | null; error?: string } {
  if (!raw) return { data: null };
  try {
    const parsed = JSON.parse(raw);
    if (!isValidSavePayload(parsed)) {
      return { data: null, error: 'World save structure is incomplete or unrecognized.' };
    }
    return { data: migrateWorldSaveData(parsed, fallbackId) };
  } catch {
    return { data: null, error: 'World save data could not be parsed (corrupted JSON).' };
  }
}

function readDeletedLegacyIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_LEGACY_TOMBSTONE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function markLegacyDeleted(id: string): void {
  try {
    const set = readDeletedLegacyIds();
    set.add(id);
    localStorage.setItem(DELETED_LEGACY_TOMBSTONE_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // Ignore
  }
}

function unmarkLegacyDeleted(id: string): void {
  try {
    const set = readDeletedLegacyIds();
    if (!set.has(id)) return;
    set.delete(id);
    localStorage.setItem(DELETED_LEGACY_TOMBSTONE_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // Ignore
  }
}

export function migrateWorldSaveData(parsed: WorldSaveData, fallbackId?: string): WorldSaveData {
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

  const savedAt = Number.isFinite(parsed.savedAt) ? parsed.savedAt : Date.now();
  const id = parsed.id?.trim() || fallbackId || generateWorldId();
  const name =
    parsed.name?.trim() ||
    (id === LEGACY_WORLD_ID ? 'Previous World' : `World ${Math.abs(parsed.seed) % 9999}`);

  const dimension = parsed.dimension === 'inferno' ? 'inferno' : 'overworld';

  const migratedInferno = parsed.inferno
    ? {
        modifiedBlocks: Array.isArray(parsed.inferno.modifiedBlocks)
          ? parsed.inferno.modifiedBlocks
          : [],
        chests: Array.isArray(parsed.inferno.chests)
          ? parsed.inferno.chests.map(([k, slots]): [string, InventorySlot[]] => [
              k,
              Array.isArray(slots) ? slots.map((s) => normalizeSlot(s)) : createEmptyChestSlots(),
            ])
          : [],
        furnaces: Array.isArray(parsed.inferno.furnaces)
          ? parsed.inferno.furnaces.map(([k, f]): [string, FurnaceState] => [
              k,
              {
                ...createEmptyFurnaceState(),
                ...f,
                input: normalizeSlot(f?.input),
                fuel: normalizeSlot(f?.fuel),
                output: normalizeSlot(f?.output),
              },
            ])
          : [],
        stations: Array.isArray(parsed.inferno.stations)
          ? parsed.inferno.stations.filter((entry): entry is [string, StationState] =>
              Boolean(entry && entry[1] && entry[1].type)
            )
          : [],
      }
    : undefined;

  const migratedPortals = Array.isArray(parsed.portals)
    ? parsed.portals.filter(
        (p) =>
          p &&
          typeof p.id === 'string' &&
          (p.dim === 'overworld' || p.dim === 'inferno') &&
          Number.isFinite(p.x) &&
          Number.isFinite(p.y) &&
          Number.isFinite(p.z) &&
          (p.axis === 'x' || p.axis === 'z')
      )
    : undefined;

  const migratedVoidPortals = Array.isArray(parsed.voidPortals)
    ? parsed.voidPortals.filter(
        (p) =>
          p &&
          typeof p.id === 'string' &&
          (p.dim === 'overworld' || p.dim === 'void') &&
          Number.isFinite(p.x) &&
          Number.isFinite(p.y) &&
          Number.isFinite(p.z) &&
          (p.axis === 'x' || p.axis === 'z')
      )
    : undefined;

  return {
    ...parsed,
    version: 6,
    id,
    name,
    createdAt: Number.isFinite(parsed.createdAt) ? parsed.createdAt : savedAt,
    lastPlayedAt: Number.isFinite(parsed.lastPlayedAt) ? parsed.lastPlayedAt : savedAt,
    gameMode,
    savedAt,
    spawnOverride: migratedSpawnOverride,
    player: {
      ...parsed.player,
      y: parsed.player.y + (dimension === 'overworld' ? dy : 0),
      isFlying: gameMode === 'creative' ? Boolean(parsed.player.isFlying) : false,
    },
    inventory: normalizeInventory(parsed.inventory),
    equipment: normalizeEquipment(parsed.equipment),
    modifiedBlocks: migratedModified,
    chests: migratedChests,
    furnaces: migratedFurnaces,
    stations: Array.from(stationsMap.entries()),
    dimension,
    ...(migratedInferno ? { inferno: migratedInferno } : {}),
    ...(migratedPortals ? { portals: migratedPortals } : {}),
    ...(migratedVoidPortals ? { voidPortals: migratedVoidPortals } : {}),
  };
}

export function buildWorldSummary(
  data: WorldSaveData,
  source: WorldSummary['source'] = 'multi'
): WorldSummary {
  const savedAt = Number.isFinite(data.savedAt) ? data.savedAt : Date.now();
  return {
    id: data.id || LEGACY_WORLD_ID,
    name: data.name?.trim() || 'My World',
    seed: data.seed,
    gameMode: normalizeGameMode(data.gameMode),
    createdAt: Number.isFinite(data.createdAt) ? data.createdAt! : savedAt,
    lastPlayedAt: Number.isFinite(data.lastPlayedAt) ? data.lastPlayedAt! : savedAt,
    dayCount: Math.max(1, Number.isFinite(data.dayCount) ? data.dayCount : 1),
    modifiedBlockCount: Array.isArray(data.modifiedBlocks) ? data.modifiedBlocks.length : 0,
    thumbnail: data.thumbnail,
    source,
  };
}

function readWorldIndex(): WorldSummary[] {
  try {
    const raw = localStorage.getItem(WORLD_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((w): w is WorldSummary => Boolean(w && typeof w.id === 'string'));
  } catch {
    return [];
  }
}

function writeWorldIndex(list: WorldSummary[]): boolean {
  try {
    const sorted = [...list].sort((a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0));
    localStorage.setItem(WORLD_INDEX_KEY, JSON.stringify(sorted));
    return true;
  } catch {
    return false;
  }
}

function upsertSummaryInIndex(summary: WorldSummary): void {
  const current = readWorldIndex();
  const idx = current.findIndex((w) => w.id === summary.id);
  if (idx >= 0) {
    current[idx] = { ...current[idx], ...summary };
  } else {
    current.push(summary);
  }
  writeWorldIndex(current);
}

export function getActiveWorldId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_WORLD_ID_KEY);
  } catch {
    return null;
  }
}

export function setActiveWorldId(id: string | null): void {
  try {
    if (id) {
      localStorage.setItem(ACTIVE_WORLD_ID_KEY, id);
    } else {
      localStorage.removeItem(ACTIVE_WORLD_ID_KEY);
    }
  } catch {
    // Ignore
  }
}

/**
 * Non-destructive discovery & migration scanner.
 * - Never deletes any legacy, primary, or backup save key.
 * - Automatically migrates the original single-world save (`blockverse_world_save_v1`)
 *   into the multi-world registry while leaving the original key untouched as an archive.
 * - Recovers unindexed worlds or corrupted primary saves from backups whenever possible.
 * - Surfaces corrupted entries with an informative error instead of hiding/deleting them.
 */
export function listSavedWorlds(): WorldSummary[] {
  const map = new Map<string, WorldSummary>();
  const existingIndex = readWorldIndex();
  for (const item of existingIndex) {
    map.set(item.id, { ...item });
  }

  let keys: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k) keys.push(k);
    }
  } catch {
    keys = [];
  }

  const deletedLegacy = readDeletedLegacyIds();
  let indexDirty = false;

  // 1. Ensure legacy single-world save is safely migrated (unless explicitly deleted by user)
  if (keys.includes(WORLD_SAVE_KEY) && !deletedLegacy.has(LEGACY_WORLD_ID)) {
    const legacyRaw = localStorage.getItem(WORLD_SAVE_KEY);
    const parsedLegacy = parseRawWorld(legacyRaw, LEGACY_WORLD_ID);
    if (parsedLegacy.data) {
      const migrated = migrateWorldSaveData(
        {
          ...parsedLegacy.data,
          id: LEGACY_WORLD_ID,
          name: parsedLegacy.data.name || 'Previous World',
        },
        LEGACY_WORLD_ID
      );
      const multiKey = WORLD_DATA_PREFIX + LEGACY_WORLD_ID;
      if (!localStorage.getItem(multiKey)) {
        try {
          localStorage.setItem(multiKey, JSON.stringify(migrated));
        } catch {
          // Leave legacy key untouched; IndexedDB mirror will preserve it
        }
        void putWorldInIdb(migrated);
      }
      if (!map.has(LEGACY_WORLD_ID)) {
        map.set(LEGACY_WORLD_ID, buildWorldSummary(migrated, 'legacy'));
        indexDirty = true;
      }
    } else if (legacyRaw && !map.has(LEGACY_WORLD_ID)) {
      map.set(LEGACY_WORLD_ID, {
        id: LEGACY_WORLD_ID,
        name: 'Previous World (Needs Recovery)',
        seed: 0,
        gameMode: 'survival',
        createdAt: Date.now(),
        lastPlayedAt: Date.now(),
        dayCount: 1,
        modifiedBlockCount: 0,
        corrupted: true,
        errorMessage: parsedLegacy.error || 'Legacy world data could not be read.',
        source: 'legacy',
      });
    }
  }

  // 2. Scan all multi-world primary keys (recovers any worlds missing from index!)
  for (const key of keys) {
    if (!key.startsWith(WORLD_DATA_PREFIX)) continue;
    const id = key.slice(WORLD_DATA_PREFIX.length);
    if (!id) continue;
    const raw = localStorage.getItem(key);
    const parsed = parseRawWorld(raw, id);
    if (parsed.data) {
      const prev = map.get(id);
      if (!prev || prev.corrupted || (parsed.data.savedAt || 0) > (prev.lastPlayedAt || 0)) {
        map.set(id, buildWorldSummary({ ...parsed.data, id }, prev?.source ?? 'multi'));
        indexDirty = true;
      }
    } else if (raw) {
      // Primary save unreadable: try rolling backup before showing recovery warning
      const bRaw = localStorage.getItem(WORLD_BACKUP_PREFIX + id);
      const bParsed = parseRawWorld(bRaw, id);
      if (bParsed.data) {
        map.set(id, buildWorldSummary({ ...bParsed.data, id }, 'backup'));
        indexDirty = true;
      } else {
        const prev = map.get(id);
        map.set(id, {
          id,
          name: prev?.name || `Recovered World (${id.slice(-4)})`,
          seed: prev?.seed || 0,
          gameMode: prev?.gameMode || 'survival',
          createdAt: prev?.createdAt || Date.now(),
          lastPlayedAt: prev?.lastPlayedAt || Date.now(),
          dayCount: prev?.dayCount || 1,
          modifiedBlockCount: prev?.modifiedBlockCount || 0,
          corrupted: true,
          errorMessage: parsed.error || 'Save file is unreadable; original data has been preserved.',
          source: 'multi',
        });
      }
    }
  }

  // 3. Scan backup-only keys (in case primary key vanished during a crash)
  for (const key of keys) {
    if (!key.startsWith(WORLD_BACKUP_PREFIX)) continue;
    const id = key.slice(WORLD_BACKUP_PREFIX.length);
    if (!id || map.has(id)) continue;
    const bParsed = parseRawWorld(localStorage.getItem(key), id);
    if (bParsed.data) {
      map.set(id, buildWorldSummary({ ...bParsed.data, id }, 'backup'));
      indexDirty = true;
    }
  }

  const list = Array.from(map.values()).sort(
    (a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0)
  );
  if (indexDirty) {
    writeWorldIndex(list);
  }
  return list;
}

/**
 * Asynchronously merges any worlds stored in the IndexedDB backup mirror
 * (e.g., large worlds that exceeded localStorage quota on Android).
 */
export async function hydrateWorldsFromIdb(): Promise<WorldSummary[]> {
  const localList = listSavedWorlds();
  const map = new Map<string, WorldSummary>();
  for (const item of localList) map.set(item.id, item);

  const idbWorlds = await getAllWorldsFromIdb();
  let indexDirty = false;
  for (const raw of idbWorlds) {
    if (!isValidSavePayload(raw) || !raw.id) continue;
    const migrated = migrateWorldSaveData(raw, raw.id);
    const existing = map.get(migrated.id!);
    if (
      !existing ||
      existing.corrupted ||
      (migrated.savedAt || 0) > (existing.lastPlayedAt || 0)
    ) {
      map.set(migrated.id!, buildWorldSummary(migrated, existing ? existing.source : 'backup'));
      indexDirty = true;
    }
  }

  const merged = Array.from(map.values()).sort(
    (a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0)
  );
  if (indexDirty) {
    writeWorldIndex(merged);
  }
  return merged;
}

export function getNextDefaultWorldName(existing?: WorldSummary[]): string {
  const worlds = existing ?? listSavedWorlds();
  const used = new Set(worlds.map((w) => w.name.trim().toLowerCase()));
  for (let n = 1; n <= 999; n++) {
    const candidate = `World ${n}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  return `World ${Date.now() % 10000}`;
}

export function loadWorldById(
  id: string
): { data: WorldSaveData | null; recoveredFromBackup?: boolean; error?: string } {
  try {
    const primaryRaw = localStorage.getItem(WORLD_DATA_PREFIX + id);
    const primary = parseRawWorld(primaryRaw, id);
    if (primary.data) {
      return { data: primary.data };
    }

    // Check rolling backup for this world ID
    const backupRaw = localStorage.getItem(WORLD_BACKUP_PREFIX + id);
    const backup = parseRawWorld(backupRaw, id);
    if (backup.data) {
      return { data: backup.data, recoveredFromBackup: true };
    }

    // Check untouched legacy save archive if loading legacy world
    if (id === LEGACY_WORLD_ID) {
      const legacy = parseRawWorld(localStorage.getItem(WORLD_SAVE_KEY), LEGACY_WORLD_ID);
      if (legacy.data) {
        return {
          data: migrateWorldSaveData({ ...legacy.data, id: LEGACY_WORLD_ID }, LEGACY_WORLD_ID),
          recoveredFromBackup: true,
        };
      }
    }

    return {
      data: null,
      error: primary.error || backup.error || 'World data was not found in local storage.',
    };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Unexpected error reading saved world.',
    };
  }
}

export async function loadWorldByIdAsync(
  id: string
): Promise<{ data: WorldSaveData | null; recoveredFromBackup?: boolean; error?: string }> {
  const localRes = loadWorldById(id);
  if (localRes.data) return localRes;

  const idbPrimary = await getWorldFromIdb(id);
  if (idbPrimary && isValidSavePayload(idbPrimary)) {
    return { data: migrateWorldSaveData(idbPrimary, id), recoveredFromBackup: true };
  }

  const idbBackup = await getWorldBackupFromIdb(id);
  if (idbBackup && isValidSavePayload(idbBackup)) {
    return { data: migrateWorldSaveData(idbBackup, id), recoveredFromBackup: true };
  }

  return localRes;
}

export function saveWorldById(data: WorldSaveData): SaveWorldResult {
  if (!data || typeof data.seed !== 'number' || !data.player) {
    return { ok: false, id: data?.id ?? '', backend: 'none', error: 'Invalid world payload.' };
  }

  const now = Date.now();
  const id = data.id?.trim() || generateWorldId();
  const normalized: WorldSaveData = migrateWorldSaveData(
    {
      ...data,
      id,
      savedAt: now,
      lastPlayedAt: now,
      createdAt: Number.isFinite(data.createdAt) ? data.createdAt : now,
    },
    id
  );

  // If user re-saved a migrated legacy world, clear tombstone if any
  if (id === LEGACY_WORLD_ID) unmarkLegacyDeleted(LEGACY_WORLD_ID);

  let localOk = false;
  let errorMsg: string | undefined;
  let json = '';

  try {
    json = JSON.stringify(normalized);
  } catch (err) {
    return {
      ok: false,
      id,
      backend: 'none',
      error: err instanceof Error ? err.message : 'Could not serialize world data.',
    };
  }

  const primaryKey = WORLD_DATA_PREFIX + id;
  const backupKey = WORLD_BACKUP_PREFIX + id;

  try {
    // Atomic safety: preserve current valid primary save into rolling backup BEFORE replacing
    const prevRaw = localStorage.getItem(primaryKey);
    if (prevRaw && parseRawWorld(prevRaw).data) {
      try {
        localStorage.setItem(backupKey, prevRaw);
      } catch {
        // Backup quota full is non-fatal; IndexedDB mirror still stores rolling backup
      }
    }

    localStorage.setItem(primaryKey, json);

    // Quick verification read-back to prevent truncated/incomplete saves
    const verify = localStorage.getItem(primaryKey);
    if (verify && verify.length === json.length) {
      localOk = true;
    } else {
      errorMsg = 'Saved world verification failed.';
    }
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : 'Device storage quota exceeded.';
  }

  // Always update metadata index & active world ID (tiny JSON, keeps worlds visible)
  upsertSummaryInIndex(buildWorldSummary(normalized, 'multi'));
  setActiveWorldId(id);

  // Mirror asynchronously into dedicated IndexedDB database with rolling backup
  void putWorldInIdb(normalized);

  if (localOk) {
    return { ok: true, id, backend: 'local+idb' };
  }
  // Even if localStorage quota overflowed, IndexedDB mirror accepts much larger worlds
  return {
    ok: true,
    id,
    backend: 'idb',
    error: errorMsg,
  };
}

export function deleteWorldById(id: string): boolean {
  try {
    localStorage.removeItem(WORLD_DATA_PREFIX + id);
    localStorage.removeItem(WORLD_BACKUP_PREFIX + id);
    if (id === LEGACY_WORLD_ID) {
      // Do NOT destroy the original legacy archive key; only hide it via tombstone!
      markLegacyDeleted(LEGACY_WORLD_ID);
    }
    const nextList = readWorldIndex().filter((w) => w.id !== id);
    writeWorldIndex(nextList);
    if (getActiveWorldId() === id) {
      setActiveWorldId(nextList[0]?.id ?? null);
    }
    void deleteWorldFromIdb(id);
    return true;
  } catch {
    return false;
  }
}

export function hasSavedWorld(): boolean {
  return listSavedWorlds().length > 0;
}

/**
 * Backwards-compatible helper: loads the most recently played valid saved world
 * without creating, overwriting, or deleting any data.
 */
export function loadSavedWorld(): WorldSaveData | null {
  const worlds = listSavedWorlds();
  const activeId = getActiveWorldId();
  if (activeId) {
    const res = loadWorldById(activeId);
    if (res.data) return res.data;
  }
  for (const w of worlds) {
    const res = loadWorldById(w.id);
    if (res.data) return res.data;
  }
  return null;
}

export function saveWorld(data: WorldSaveData): boolean {
  return saveWorldById(data).ok;
}
