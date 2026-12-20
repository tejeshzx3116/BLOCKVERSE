import { getFuelSeconds } from './blocks';
import { findSmeltRecipe, SMELT_RECIPES } from './crafting';
import {
  BannerColorId,
  BannerPatternId,
  BlockType,
  BrewingStandState,
  FurnaceState,
  InventorySlot,
  ItemId,
  SmeltRecipe,
  StationState,
  StationType,
} from './types';

export interface StationMeta {
  type: StationType;
  title: string;
  subtitle: string;
  accent: string;
  persistent: boolean;
  speedMultiplier?: number;
}

export const STATION_REGISTRY: Record<StationType, StationMeta> = {
  furnace: {
    type: 'furnace',
    title: 'Furnace',
    subtitle: 'Smelt ores, stone, sand & food',
    accent: 'text-amber-300',
    persistent: true,
    speedMultiplier: 1,
  },
  blast_furnace: {
    type: 'blast_furnace',
    title: 'Blast Furnace',
    subtitle: '2× faster ore & metal smelting',
    accent: 'text-orange-300',
    persistent: true,
    speedMultiplier: 2,
  },
  smoker: {
    type: 'smoker',
    title: 'Smoker',
    subtitle: '2× faster food cooking',
    accent: 'text-amber-200',
    persistent: true,
    speedMultiplier: 2,
  },
  campfire: {
    type: 'campfire',
    title: 'Campfire',
    subtitle: 'Fuel-free 4-slot food cooking',
    accent: 'text-orange-400',
    persistent: true,
  },
  crafting_table: {
    type: 'crafting_table',
    title: 'Crafting Table',
    subtitle: '3×3 crafting & recipe book',
    accent: 'text-emerald-300',
    persistent: false,
  },
  stonecutter: {
    type: 'stonecutter',
    title: 'Stonecutter',
    subtitle: 'Precision stone variant cutting',
    accent: 'text-slate-200',
    persistent: false,
  },
  smithing_table: {
    type: 'smithing_table',
    title: 'Smithing Table',
    subtitle: 'Upgrade diamond gear to Crystal',
    accent: 'text-purple-300',
    persistent: false,
  },
  crafter: {
    type: 'crafter',
    title: 'Crafter',
    subtitle: 'Automated 3×3 crafting',
    accent: 'text-rose-300',
    persistent: true,
  },
  anvil: {
    type: 'anvil',
    title: 'Anvil',
    subtitle: 'Repair, combine & rename gear',
    accent: 'text-slate-200',
    persistent: true,
  },
  grindstone: {
    type: 'grindstone',
    title: 'Grindstone',
    subtitle: 'Repair & remove enchantments',
    accent: 'text-amber-200',
    persistent: true,
  },
  enchanting_table: {
    type: 'enchanting_table',
    title: 'Enchanting Table',
    subtitle: 'Imbue gear with Lapis & XP',
    accent: 'text-purple-300',
    persistent: true,
  },
  loom: {
    type: 'loom',
    title: 'Loom',
    subtitle: 'Design custom banners',
    accent: 'text-sky-300',
    persistent: true,
  },
  brewing_stand: {
    type: 'brewing_stand',
    title: 'Brewing Stand',
    subtitle: 'Brew potions with heat fuel',
    accent: 'text-fuchsia-300',
    persistent: true,
  },
  cartography_table: {
    type: 'cartography_table',
    title: 'Cartography Table',
    subtitle: 'Create, copy, zoom & lock maps',
    accent: 'text-sky-300',
    persistent: true,
  },
  composter: {
    type: 'composter',
    title: 'Composter',
    subtitle: 'Recycle organics into Bone Meal',
    accent: 'text-emerald-300',
    persistent: true,
  },
  cauldron: {
    type: 'cauldron',
    title: 'Cauldron',
    subtitle: 'Store water & fill bottles',
    accent: 'text-sky-300',
    persistent: true,
  },
};

function empty(): InventorySlot {
  return { item: null, count: 0 };
}

export function createDefaultStationState(type: StationType, seed = 1): StationState | null {
  switch (type) {
    case 'furnace':
    case 'blast_furnace':
    case 'smoker':
      return {
        type,
        furnace: {
          input: empty(),
          fuel: empty(),
          output: empty(),
          burnRemaining: 0,
          burnMax: 1,
          smeltProgress: 0,
          smeltTime: 4,
        },
      };
    case 'campfire':
      return {
        type: 'campfire',
        slots: Array.from({ length: 4 }, () => ({
          slot: empty(),
          cookProgress: 0,
          cookTime: 5.5,
        })),
      };
    case 'crafter':
      return {
        type: 'crafter',
        crafter: {
          grid: Array.from({ length: 9 }, () => empty()),
          locked: Array.from({ length: 9 }, () => false),
          output: empty(),
          lastPowered: false,
        },
      };
    case 'anvil':
      return { type: 'anvil', left: empty(), right: empty() };
    case 'grindstone':
      return { type: 'grindstone', top: empty(), bottom: empty() };
    case 'enchanting_table':
      return { type: 'enchanting_table', item: empty(), lapis: empty(), seed: Math.max(1, seed | 0) };
    case 'loom':
      return { type: 'loom', banner: empty(), dye: empty() };
    case 'brewing_stand':
      return {
        type: 'brewing_stand',
        brewing: {
          ingredient: empty(),
          fuel: empty(),
          bottles: [empty(), empty(), empty()],
          brewProgress: 0,
          brewTime: 6.5,
          fuelRemaining: 0,
          fuelMax: 1,
        },
      };
    case 'cartography_table':
      return { type: 'cartography_table', mapSlot: empty(), extraSlot: empty() };
    case 'composter':
      return { type: 'composter', fillLevel: 0, hasBoneMeal: false };
    case 'cauldron':
      return { type: 'cauldron', liquid: 'empty', level: 0 };
    default:
      return null;
  }
}

// ==========================================
// 1. THERMAL RECIPES (Furnace / Blast Furnace / Smoker / Campfire)
// ==========================================

const ORE_METAL_INPUTS = new Set<ItemId>([
  'raw_iron',
  'raw_gold',
  'raw_copper',
  BlockType.IRON_ORE,
  BlockType.GOLD_ORE,
  BlockType.COPPER_ORE,
  BlockType.COAL_ORE,
  BlockType.DIAMOND_ORE,
  BlockType.EMERALD_ORE,
  BlockType.LAPIS_ORE,
  BlockType.REDSTONE_ORE,
  BlockType.CRYSTAL_ORE,
]);

const FOOD_COOK_INPUTS = new Set<ItemId>(['raw_meat', BlockType.PUMPKIN]);

export const EXTRA_THERMAL_RECIPES: SmeltRecipe[] = [
  { input: 'raw_copper', output: 'copper_ingot', outputCount: 1, smeltTime: 4.0, xpReward: 4 },
  { input: BlockType.COPPER_ORE, output: 'copper_ingot', outputCount: 1, smeltTime: 4.0, xpReward: 4 },
  { input: BlockType.COAL_ORE, output: 'coal', outputCount: 1, smeltTime: 3.5, xpReward: 2 },
  { input: BlockType.DIAMOND_ORE, output: 'diamond', outputCount: 1, smeltTime: 6.0, xpReward: 10 },
  { input: BlockType.EMERALD_ORE, output: 'emerald', outputCount: 1, smeltTime: 6.0, xpReward: 10 },
  { input: BlockType.LAPIS_ORE, output: 'lapis_lazuli', outputCount: 2, smeltTime: 4.5, xpReward: 5 },
  { input: BlockType.REDSTONE_ORE, output: 'redstone', outputCount: 2, smeltTime: 4.5, xpReward: 5 },
  { input: BlockType.CRYSTAL_ORE, output: 'rare_crystal', outputCount: 1, smeltTime: 7.0, xpReward: 15 },
  { input: BlockType.PUMPKIN, output: 'baked_potato', outputCount: 2, smeltTime: 3.5, xpReward: 3 },
];

export function findThermalRecipe(
  stationType: 'furnace' | 'blast_furnace' | 'smoker' | 'campfire',
  input: ItemId | null
): SmeltRecipe | null {
  if (input === null || input === undefined) return null;
  const base =
    findSmeltRecipe(input) ??
    EXTRA_THERMAL_RECIPES.find((r) => r.input === input) ??
    null;
  if (!base) return null;

  if (stationType === 'blast_furnace') {
    if (!ORE_METAL_INPUTS.has(input)) return null;
    return { ...base, smeltTime: Math.max(1.2, base.smeltTime / 2) };
  }
  if (stationType === 'smoker') {
    if (!FOOD_COOK_INPUTS.has(input)) return null;
    return { ...base, smeltTime: Math.max(1.2, base.smeltTime / 2) };
  }
  if (stationType === 'campfire') {
    if (!FOOD_COOK_INPUTS.has(input)) return null;
    return { ...base, smeltTime: 5.5 };
  }
  return base;
}

export function listRecipesForThermalStation(
  stationType: 'furnace' | 'blast_furnace' | 'smoker' | 'campfire'
): SmeltRecipe[] {
  const all = [...SMELT_RECIPES, ...EXTRA_THERMAL_RECIPES];
  const seen = new Set<string>();
  const out: SmeltRecipe[] = [];
  for (const r of all) {
    const key = String(r.input);
    if (seen.has(key)) continue;
    const match = findThermalRecipe(stationType, r.input);
    if (match) {
      seen.add(key);
      out.push(match);
    }
  }
  return out;
}

export function tickThermalFurnace(
  type: 'furnace' | 'blast_furnace' | 'smoker',
  furnace: FurnaceState,
  dt: number
): boolean {
  let dirty = false;
  const recipe = findThermalRecipe(type, furnace.input.item);
  const canFitOutput =
    recipe !== null &&
    (furnace.output.item === null ||
      (furnace.output.item === recipe.output && furnace.output.count + recipe.outputCount <= 64));

  if (furnace.burnRemaining > 0) {
    furnace.burnRemaining = Math.max(0, furnace.burnRemaining - dt);
    dirty = true;
  }

  if (recipe && canFitOutput) {
    if (furnace.burnRemaining <= 0 && furnace.fuel.item !== null && furnace.fuel.count > 0) {
      const fuelDur = getFuelSeconds(furnace.fuel.item);
      if (fuelDur > 0) {
        furnace.fuel.count -= 1;
        if (furnace.fuel.count <= 0) furnace.fuel = empty();
        furnace.burnRemaining = fuelDur;
        furnace.burnMax = fuelDur;
        dirty = true;
      }
    }

    if (furnace.burnRemaining > 0) {
      furnace.smeltTime = recipe.smeltTime;
      furnace.smeltProgress += dt;
      dirty = true;
      if (furnace.smeltProgress >= recipe.smeltTime) {
        furnace.smeltProgress = 0;
        furnace.input.count -= 1;
        if (furnace.input.count <= 0) furnace.input = empty();
        if (furnace.output.item === null) {
          furnace.output = { item: recipe.output, count: recipe.outputCount };
        } else {
          furnace.output.count += recipe.outputCount;
        }
      }
    } else if (furnace.smeltProgress > 0) {
      furnace.smeltProgress = Math.max(0, furnace.smeltProgress - dt * 0.5);
      dirty = true;
    }
  } else if (furnace.smeltProgress > 0) {
    furnace.smeltProgress = 0;
    dirty = true;
  }
  return dirty;
}

// ==========================================
// 2. STONECUTTER RECIPES
// ==========================================

export interface StonecutterRecipe {
  id: string;
  input: ItemId;
  output: ItemId;
  count: number;
  label: string;
}

export const STONECUTTER_RECIPES: StonecutterRecipe[] = [
  // Stone
  { id: 'sc_stone_bricks', input: BlockType.STONE, output: BlockType.STONE_BRICKS, count: 1, label: 'Stone Bricks' },
  { id: 'sc_stone_chiseled', input: BlockType.STONE, output: BlockType.CHISELED_STONE, count: 1, label: 'Chiseled Stone' },
  { id: 'sc_stone_smooth', input: BlockType.STONE, output: BlockType.SMOOTH_STONE, count: 1, label: 'Smooth Stone' },
  { id: 'sc_stone_slab', input: BlockType.STONE, output: BlockType.SMOOTH_STONE, count: 2, label: 'Stone Slab (×2)' },
  { id: 'sc_stone_stairs', input: BlockType.STONE, output: BlockType.STONE_BRICKS, count: 1, label: 'Stone Stair Block' },
  { id: 'sc_stone_wall', input: BlockType.STONE, output: BlockType.COBBLESTONE, count: 1, label: 'Stone Wall Block' },
  // Cobblestone
  { id: 'sc_cobble_mossy', input: BlockType.COBBLESTONE, output: BlockType.MOSSY_STONE, count: 1, label: 'Mossy Stone' },
  { id: 'sc_cobble_bricks', input: BlockType.COBBLESTONE, output: BlockType.STONE_BRICKS, count: 1, label: 'Cobble Bricks' },
  { id: 'sc_cobble_wall', input: BlockType.COBBLESTONE, output: BlockType.CHISELED_STONE, count: 1, label: 'Carved Wall Block' },
  { id: 'sc_cobble_slab', input: BlockType.COBBLESTONE, output: BlockType.SMOOTH_STONE, count: 2, label: 'Smooth Slab (×2)' },
  // Stone Bricks
  { id: 'sc_sb_chiseled', input: BlockType.STONE_BRICKS, output: BlockType.CHISELED_STONE, count: 1, label: 'Chiseled Stone' },
  { id: 'sc_sb_mossy', input: BlockType.STONE_BRICKS, output: BlockType.MOSSY_STONE, count: 1, label: 'Mossy Bricks' },
  // Granite / Diorite / Andesite
  { id: 'sc_granite_pol', input: BlockType.GRANITE, output: BlockType.POLISHED_GRANITE, count: 1, label: 'Polished Granite' },
  { id: 'sc_granite_slab', input: BlockType.GRANITE, output: BlockType.POLISHED_GRANITE, count: 2, label: 'Granite Slab (×2)' },
  { id: 'sc_diorite_pol', input: BlockType.DIORITE, output: BlockType.POLISHED_DIORITE, count: 1, label: 'Polished Diorite' },
  { id: 'sc_diorite_slab', input: BlockType.DIORITE, output: BlockType.POLISHED_DIORITE, count: 2, label: 'Diorite Slab (×2)' },
  { id: 'sc_andesite_pol', input: BlockType.ANDESITE, output: BlockType.POLISHED_ANDESITE, count: 1, label: 'Polished Andesite' },
  { id: 'sc_andesite_slab', input: BlockType.ANDESITE, output: BlockType.POLISHED_ANDESITE, count: 2, label: 'Andesite Slab (×2)' },
  // Sandstone & Sand
  { id: 'sc_sandstone_cut', input: BlockType.SANDSTONE, output: BlockType.CUT_SANDSTONE, count: 1, label: 'Cut Sandstone' },
  { id: 'sc_sandstone_slab', input: BlockType.SANDSTONE, output: BlockType.CUT_SANDSTONE, count: 2, label: 'Sandstone Slab (×2)' },
  // Bricks
  { id: 'sc_bricks_slate', input: BlockType.BRICKS, output: BlockType.CONCRETE_SLATE, count: 1, label: 'Slate Tile Block' },
];

export function getStonecutterRecipes(input: ItemId | null): StonecutterRecipe[] {
  if (input === null) return [];
  return STONECUTTER_RECIPES.filter((r) => r.input === input);
}

// ==========================================
// 3. SMITHING TABLE RECIPES
// ==========================================

export interface SmithingRecipe {
  id: string;
  template: ItemId;
  base: ItemId;
  material: ItemId;
  output: ItemId;
  label: string;
}

const UPGRADE_PAIRS: Array<{ base: string; out: string; label: string }> = [
  { base: 'diamond_pickaxe', out: 'crystal_pickaxe', label: 'Crystal Pickaxe' },
  { base: 'diamond_axe', out: 'crystal_axe', label: 'Crystal Axe' },
  { base: 'diamond_shovel', out: 'crystal_shovel', label: 'Crystal Shovel' },
  { base: 'diamond_hoe', out: 'crystal_hoe', label: 'Crystal Hoe' },
  { base: 'diamond_sword', out: 'crystal_sword', label: 'Crystal Sword' },
  { base: 'diamond_helmet', out: 'crystal_helmet', label: 'Crystal Helmet' },
  { base: 'diamond_chestplate', out: 'crystal_chestplate', label: 'Crystal Chestplate' },
  { base: 'diamond_leggings', out: 'crystal_leggings', label: 'Crystal Leggings' },
  { base: 'diamond_boots', out: 'crystal_boots', label: 'Crystal Boots' },
  { base: 'iron_pickaxe', out: 'diamond_pickaxe', label: 'Diamond Pickaxe' },
  { base: 'iron_hoe', out: 'diamond_hoe', label: 'Diamond Hoe' },
  { base: 'iron_sword', out: 'diamond_sword', label: 'Diamond Sword' },
  { base: 'iron_chestplate', out: 'diamond_chestplate', label: 'Diamond Chestplate' },
];

export const SMITHING_RECIPES: SmithingRecipe[] = UPGRADE_PAIRS.map((p) => ({
  id: `smith_${p.base}_to_${p.out}`,
  template: 'smithing_template',
  base: p.base,
  material: p.out.startsWith('crystal_') ? 'rare_crystal' : 'diamond',
  output: p.out,
  label: p.label,
}));

export function findSmithingRecipe(
  template: ItemId | null,
  base: ItemId | null,
  material: ItemId | null
): SmithingRecipe | null {
  if (!template || !base || !material) return null;
  return (
    SMITHING_RECIPES.find(
      (r) => r.template === template && r.base === base && r.material === material
    ) ?? null
  );
}

// ==========================================
// 4. BREWING STAND RECIPES
// ==========================================

export interface BrewingRecipe {
  ingredient: ItemId;
  inputBottle: ItemId;
  outputBottle: ItemId;
  label: string;
}

export const BREWING_RECIPES: BrewingRecipe[] = [
  { ingredient: 'melon_slice', inputBottle: 'water_bottle', outputBottle: 'potion_healing', label: 'Healing Potion' },
  { ingredient: 'redstone', inputBottle: 'water_bottle', outputBottle: 'potion_speed', label: 'Swiftness Potion' },
  { ingredient: 'copper_ingot', inputBottle: 'water_bottle', outputBottle: 'potion_strength', label: 'Strength Potion' },
  { ingredient: 'golden_apple', inputBottle: 'water_bottle', outputBottle: 'potion_regeneration', label: 'Regeneration Potion' },
  { ingredient: 'lapis_lazuli', inputBottle: 'water_bottle', outputBottle: 'potion_night_vision', label: 'Night Vision Potion' },
  { ingredient: 'feather', inputBottle: 'water_bottle', outputBottle: 'potion_water_breathing', label: 'Water Breathing Potion' },
  { ingredient: 'coal', inputBottle: 'water_bottle', outputBottle: 'potion_fire_resistance', label: 'Fire Resistance Potion' },
  { ingredient: 'gunpowder', inputBottle: 'water_bottle', outputBottle: 'potion_strength', label: 'Volatile Strength Potion' },
];

export function isBrewingFuel(item: ItemId | null): number {
  if (item === 'blaze_catalyst') return 4; // 4 brew charges per catalyst
  if (item === 'coal') return 1;
  return 0;
}

export function findBrewingRecipe(
  ingredient: ItemId | null,
  bottle: ItemId | null
): BrewingRecipe | null {
  if (!ingredient || !bottle) return null;
  return (
    BREWING_RECIPES.find((r) => r.ingredient === ingredient && r.inputBottle === bottle) ?? null
  );
}

export function tickBrewingStand(brewing: BrewingStandState, dt: number): boolean {
  let dirty = false;
  const hasValidTarget = brewing.bottles.some(
    (b) => b.item !== null && findBrewingRecipe(brewing.ingredient.item, b.item) !== null
  );

  if (!hasValidTarget) {
    if (brewing.brewProgress > 0) {
      brewing.brewProgress = 0;
      dirty = true;
    }
    return dirty;
  }

  if (brewing.fuelRemaining <= 0 && brewing.fuel.item !== null && brewing.fuel.count > 0) {
    const charges = isBrewingFuel(brewing.fuel.item);
    if (charges > 0) {
      brewing.fuel.count -= 1;
      if (brewing.fuel.count <= 0) brewing.fuel = empty();
      brewing.fuelRemaining = charges;
      brewing.fuelMax = Math.max(charges, 4);
      dirty = true;
    }
  }

  if (brewing.fuelRemaining > 0) {
    brewing.brewProgress += dt;
    dirty = true;
    if (brewing.brewProgress >= brewing.brewTime) {
      brewing.brewProgress = 0;
      brewing.fuelRemaining = Math.max(0, brewing.fuelRemaining - 1);
      let consumedIngredient = false;
      for (let i = 0; i < 3; i++) {
        const b = brewing.bottles[i];
        const r = findBrewingRecipe(brewing.ingredient.item, b.item);
        if (r) {
          brewing.bottles[i] = { item: r.outputBottle, count: 1 };
          consumedIngredient = true;
        }
      }
      if (consumedIngredient && brewing.ingredient.item !== null) {
        brewing.ingredient.count -= 1;
        if (brewing.ingredient.count <= 0) brewing.ingredient = empty();
      }
    }
  }
  return dirty;
}

// ==========================================
// 5. COMPOSTER WEIGHTS
// ==========================================

export function getCompostChance(item: ItemId | null): number {
  if (item === null) return 0;
  const map: Record<string, number> = {
    [String(BlockType.LEAVES)]: 0.5,
    [String(BlockType.CACTUS)]: 0.65,
    [String(BlockType.PUMPKIN)]: 0.85,
    [String(BlockType.MELON)]: 0.85,
    [String(BlockType.BAMBOO_BLOCK)]: 0.65,
    apple: 0.75,
    melon_slice: 0.65,
    bread: 0.9,
    baked_potato: 0.85,
    feather: 0.4,
    string: 0.4,
  };
  return map[String(item)] ?? 0;
}

// ==========================================
// 6. LOOM BANNERS & DYES
// ==========================================

export const BANNER_COLOR_HEX: Record<BannerColorId, string> = {
  white: '#e2e8f0',
  red: '#ef4444',
  blue: '#3b82f6',
  green: '#22c55e',
  amber: '#f59e0b',
  purple: '#a855f7',
  slate: '#475569',
  emerald: '#10b981',
};

export const BANNER_COLORS: BannerColorId[] = [
  'white',
  'red',
  'blue',
  'green',
  'amber',
  'purple',
  'slate',
  'emerald',
];

export const BANNER_PATTERNS: Array<{ id: BannerPatternId; label: string }> = [
  { id: 'stripe_v', label: 'Center Stripe' },
  { id: 'stripe_h', label: 'Band' },
  { id: 'cross', label: 'Cross' },
  { id: 'chevron', label: 'Chevron' },
  { id: 'border', label: 'Border' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'circle', label: 'Emblem' },
  { id: 'gradient', label: 'Fade' },
];

export function dyeItemToBannerColor(item: ItemId | null): BannerColorId | null {
  if (item === null) return null;
  if (item === BlockType.WOOL_WHITE || item === 'bone_meal') return 'white';
  if (item === BlockType.WOOL_RED || item === 'redstone') return 'red';
  if (item === BlockType.WOOL_BLUE || item === 'lapis_lazuli') return 'blue';
  if (item === BlockType.WOOL_GREEN || item === 'emerald') return 'green';
  if (item === BlockType.CONCRETE_AMBER || item === 'gold_ingot') return 'amber';
  if (item === 'rare_crystal') return 'purple';
  if (item === BlockType.CONCRETE_SLATE || item === 'coal') return 'slate';
  if (item === 'diamond') return 'emerald';
  return null;
}

export function isFurnaceLike(
  type: StationType | null
): type is 'furnace' | 'blast_furnace' | 'smoker' {
  return type === 'furnace' || type === 'blast_furnace' || type === 'smoker';
}
