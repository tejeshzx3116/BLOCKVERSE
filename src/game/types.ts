export enum BlockType {
  AIR = 0,
  GRASS = 1,
  DIRT = 2,
  STONE = 3,
  SAND = 4,
  WATER = 5,
  WOOD = 6,
  LEAVES = 7,
  COAL_ORE = 8,
  IRON_ORE = 9,
  GOLD_ORE = 10,
  PLANKS = 11,
  COBBLESTONE = 12,
  CRAFTING_TABLE = 13,
  TORCH = 14,
  GLASS = 15,
  SNOW = 16,
  BEDROCK = 17,
  BIRCH_WOOD = 18,
  CACTUS = 19,
  // Stage 1 Expanded Blocks (append-only for v1 save compatibility)
  FURNACE = 20,
  CHEST = 21,
  LANTERN = 22,
  CAMPFIRE = 23,
  BED = 24,
  BOOKSHELF = 25,
  STONE_BRICKS = 26,
  MOSSY_STONE = 27,
  BRICKS = 28,
  SANDSTONE = 29,
  RED_SAND = 30,
  OBSIDIAN = 31,
  ICE = 32,
  CLAY = 33,
  GRAVEL = 34,
  GRANITE = 35,
  DIORITE = 36,
  ANDESITE = 37,
  WOOL_WHITE = 38,
  WOOL_RED = 39,
  WOOL_BLUE = 40,
  WOOL_GREEN = 41,
  CONCRETE_SLATE = 42,
  CONCRETE_AMBER = 43,
  COPPER_ORE = 44,
  REDSTONE_ORE = 45,
  LAPIS_ORE = 46,
  DIAMOND_ORE = 47,
  EMERALD_ORE = 48,
  CRYSTAL_ORE = 49,
  SPRUCE_WOOD = 50,
  CHERRY_WOOD = 51,
  BAMBOO_BLOCK = 52,
  PUMPKIN = 53,
  MELON = 54,
  REDSTONE_LAMP = 55,
  RESPAWN_ANCHOR = 56,
  LADDER = 57,
  // Stage 2 Functional Utility & Crafting Stations (append-only for save compatibility)
  BLAST_FURNACE = 58,
  SMOKER = 59,
  STONECUTTER = 60,
  SMITHING_TABLE = 61,
  CRAFTER = 62,
  ANVIL = 63,
  GRINDSTONE = 64,
  ENCHANTING_TABLE = 65,
  LOOM = 66,
  BREWING_STAND = 67,
  CARTOGRAPHY_TABLE = 68,
  COMPOSTER = 69,
  CAULDRON = 70,
  // Stonecutter decorative voxel variants
  POLISHED_GRANITE = 71,
  POLISHED_DIORITE = 72,
  POLISHED_ANDESITE = 73,
  CHISELED_STONE = 74,
  CUT_SANDSTONE = 75,
  SMOOTH_STONE = 76,
}

export type ItemId = BlockType | string;

export type ToolCategory = 'none' | 'pickaxe' | 'axe' | 'shovel' | 'sword' | 'hoe' | 'shears';

export type ItemCategory =
  | 'building'
  | 'plants'
  | 'minerals'
  | 'tools'
  | 'weapons'
  | 'armour'
  | 'food'
  | 'machinery'
  | 'transport'
  | 'magic'
  | 'creature'
  | 'decoration'
  | 'special';

export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type ArmorSlotType = 'helmet' | 'chestplate' | 'leggings' | 'boots' | 'shield' | 'offhand';

export type PotionEffectType =
  | 'healing'
  | 'strength'
  | 'speed'
  | 'regeneration'
  | 'night_vision'
  | 'water_breathing'
  | 'fire_resistance'
  | 'slowness'
  | 'poison';

export type SpecialActionType =
  | 'ender_pearl'
  | 'firework_boost'
  | 'xp_bottle'
  | 'spawn_sheep'
  | 'spawn_zombie'
  | 'spawn_spider'
  | 'spawn_undead_zombie'
  | 'spawn_mob'
  | 'water_bucket'
  | 'flint_steel'
  | 'bow_shot'
  | 'bomb_throw'
  | 'glider_cloak'
  | 'boat_dash'
  | 'totem';

export type DamageCause =
  | 'mob'
  | 'fall'
  | 'drowning'
  | 'fire'
  | 'starvation'
  | 'void'
  | 'other';

export interface ActiveEffect {
  type: PotionEffectType;
  label: string;
  remaining: number;
  duration: number;
}

export type EnchantmentId =
  | 'efficiency'
  | 'unbreaking'
  | 'fortune'
  | 'sharpness'
  | 'smite'
  | 'protection'
  | 'feather_falling'
  | 'power'
  | 'flame'
  | 'knockback';

export interface EnchantmentEntry {
  id: EnchantmentId;
  level: number;
}

export type BannerColorId =
  | 'white'
  | 'red'
  | 'blue'
  | 'green'
  | 'amber'
  | 'purple'
  | 'slate'
  | 'emerald';

export type BannerPatternId =
  | 'stripe_v'
  | 'stripe_h'
  | 'cross'
  | 'chevron'
  | 'border'
  | 'diamond'
  | 'circle'
  | 'gradient';

export interface BannerData {
  baseColor: BannerColorId;
  layers: Array<{ pattern: BannerPatternId; color: BannerColorId }>;
}

export interface MapData {
  id: number;
  centerX: number;
  centerZ: number;
  scale: 1 | 2 | 4;
  locked: boolean;
  label?: string;
}

export interface InventorySlot {
  item: ItemId | null;
  count: number;
  durability?: number;
  maxDurability?: number;
  enchantments?: EnchantmentEntry[];
  priorWorkCost?: number;
  customName?: string;
  bannerData?: BannerData;
  mapData?: MapData;
}

export interface EquipmentState {
  helmet: InventorySlot;
  chestplate: InventorySlot;
  leggings: InventorySlot;
  boots: InventorySlot;
  shield: InventorySlot;
  offhand: InventorySlot;
}

export interface FurnaceState {
  input: InventorySlot;
  fuel: InventorySlot;
  output: InventorySlot;
  burnRemaining: number;
  burnMax: number;
  smeltProgress: number;
  smeltTime: number;
}

export type BiomeType = 'Plains' | 'Forest' | 'Desert' | 'Mountains' | 'Snowy Peaks' | 'River';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type GraphicsMode = 'auto' | 'manual';

export type TouchMode = 'auto' | 'on' | 'off';

export type GameMode = 'survival' | 'creative';

export type WeatherMode = 'dynamic' | 'clear' | 'rain';

export type StationType =
  | 'furnace'
  | 'blast_furnace'
  | 'smoker'
  | 'campfire'
  | 'crafting_table'
  | 'stonecutter'
  | 'smithing_table'
  | 'crafter'
  | 'anvil'
  | 'grindstone'
  | 'enchanting_table'
  | 'loom'
  | 'brewing_stand'
  | 'cartography_table'
  | 'composter'
  | 'cauldron';

export interface CampfireSlotState {
  slot: InventorySlot;
  cookProgress: number;
  cookTime: number;
}

export interface BrewingStandState {
  ingredient: InventorySlot;
  fuel: InventorySlot;
  bottles: [InventorySlot, InventorySlot, InventorySlot];
  brewProgress: number;
  brewTime: number;
  fuelRemaining: number;
  fuelMax: number;
}

export interface CrafterState {
  grid: InventorySlot[]; // length 9
  locked: boolean[]; // length 9
  output: InventorySlot;
  lastPowered: boolean;
}

export interface EnchantOffer {
  id: EnchantmentId;
  level: number;
  extraEnchants?: EnchantmentEntry[];
  xpLevelCost: number;
  lapisCost: number;
}

export type StationState =
  | { type: 'furnace' | 'blast_furnace' | 'smoker'; furnace: FurnaceState }
  | { type: 'campfire'; slots: CampfireSlotState[] }
  | { type: 'crafter'; crafter: CrafterState }
  | { type: 'anvil'; left: InventorySlot; right: InventorySlot }
  | { type: 'grindstone'; top: InventorySlot; bottom: InventorySlot }
  | { type: 'enchanting_table'; item: InventorySlot; lapis: InventorySlot; seed: number }
  | { type: 'loom'; banner: InventorySlot; dye: InventorySlot }
  | { type: 'brewing_stand'; brewing: BrewingStandState }
  | { type: 'cartography_table'; mapSlot: InventorySlot; extraSlot: InventorySlot }
  | { type: 'composter'; fillLevel: number; hasBoneMeal: boolean }
  | { type: 'cauldron'; liquid: 'empty' | 'water'; level: 0 | 1 | 2 | 3 };

export type GameScreen =
  | 'menu'
  | 'playing'
  | 'paused'
  | 'inventory'
  | 'crafting_table'
  | 'furnace'
  | 'station'
  | 'chest'
  | 'dead'
  | 'exited';

export interface GameSettings {
  quality: GraphicsQuality;
  graphicsMode?: GraphicsMode;
  waterReflections?: boolean;
  animatedWater?: boolean;
  cloudDetail?: boolean;
  foliageDetail?: boolean;
  activeTexturePackId?: string;
  sensitivity: number; // 0.3 to 2.0
  gyroscope: boolean;
  gyroSensitivity: number; // 0.3 to 2.0
  fov: number; // 60 to 100
  volume: number; // 0 to 1 (master)
  musicVolume: number; // 0 to 1 (background music)
  sfxVolume: number; // 0 to 1 (sound effects)
  ambientVolume?: number; // 0 to 1 (ambient & environment sounds)
  muted: boolean;
  touchMode: TouchMode;
  weatherMode: WeatherMode;
  showCoords: boolean;
}

export interface CraftingIngredient {
  item: ItemId;
  count: number;
}

export interface ShapedRecipe {
  id: string;
  name: string;
  category: 'Basic' | 'Tools' | 'Armour' | 'Building' | 'Machinery' | 'Food' | 'Special';
  gridSize: 2 | 3;
  // Pattern rows using single-character keys mapped in `key` (space = empty)
  pattern: string[];
  key: Record<string, ItemId>;
  output: { item: ItemId; count: number };
  xpReward?: number;
}

export interface SmeltRecipe {
  input: ItemId;
  output: ItemId;
  outputCount: number;
  smeltTime: number;
  xpReward: number;
}

export interface HudSnapshot {
  gameMode: GameMode;
  isFlying: boolean;
  health: number;
  maxHealth: number;
  hunger: number;
  maxHunger: number;
  oxygen: number;
  maxOxygen: number;
  isBurning: boolean;
  deathCause: DamageCause | null;
  deathMessage: string | null;
  armorDefense: number;
  xp: number;
  xpToNext: number;
  level: number;
  selectedHotbar: number;
  inventory: InventorySlot[];
  equipment: EquipmentState;
  activeEffects: ActiveEffect[];
  position: { x: number; y: number; z: number };
  compassHeading: string;
  biome: BiomeType;
  dayCount: number;
  timeOfDay: number;
  timeLabel: string;
  isRaining: boolean;
  isUnderwater: boolean;
  isCrouching: boolean;
  isSprinting: boolean;
  isGliding: boolean;
  pointerLocked: boolean;
  miningProgress: number;
  miningCanHarvest?: boolean;
  targetBlockName: string | null;
  targetBlockInteractHint: string | null;
  targetCreatureName: string | null;
  targetCreatureHp: number | null;
  targetCreatureMaxHp: number | null;
  targetCreatureInteractHint: string | null;
  ridingMobName: string | null;
  activeChestPos: string | null;
  activeChestSlots: InventorySlot[] | null;
  activeFurnacePos: string | null;
  activeFurnace: FurnaceState | null;
  activeStationPos: string | null;
  activeStationType: StationType | null;
  activeStation: StationState | null;
  activeBookshelfCount: number;
  fps: number;
  resolvedQuality?: GraphicsQuality;
  graphicsSummary?: string;
  loadedChunks: number;
  toastMessage: string | null;
}

export interface WorldSaveData {
  version: number;
  id?: string;
  name?: string;
  createdAt?: number;
  lastPlayedAt?: number;
  thumbnail?: string;
  worldSettings?: {
    weatherMode?: GameSettings['weatherMode'];
  };
  gameMode?: GameMode;
  seed: number;
  savedAt: number;
  dayCount: number;
  timeOfDay: number;
  isRaining: boolean;
  spawnOverride?: { x: number; y: number; z: number } | null;
  player: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    health: number;
    hunger: number;
    selectedHotbar: number;
    xp?: number;
    level?: number;
    isFlying?: boolean;
  };
  inventory: InventorySlot[];
  equipment?: EquipmentState;
  modifiedBlocks: Array<[string, number]>;
  chests?: Array<[string, InventorySlot[]]>;
  furnaces?: Array<[string, FurnaceState]>;
  stations?: Array<[string, StationState]>;
}

export interface WorldSummary {
  id: string;
  name: string;
  seed: number;
  gameMode: GameMode;
  createdAt: number;
  lastPlayedAt: number;
  dayCount: number;
  modifiedBlockCount: number;
  thumbnail?: string;
  corrupted?: boolean;
  errorMessage?: string;
  source: 'multi' | 'legacy' | 'backup';
}

export interface SaveWorldResult {
  ok: boolean;
  id: string;
  backend: 'local+idb' | 'local' | 'idb' | 'none';
  error?: string;
}
