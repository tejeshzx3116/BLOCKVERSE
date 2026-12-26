import { BlockType, InventorySlot, ItemId, ShapedRecipe, SmeltRecipe } from './types';

function makeToolSetRecipes(
  tierKey: string,
  tierLabel: string,
  material: ItemId,
  xpBase: number,
  includeSpear = true
): ShapedRecipe[] {
  const recipes: ShapedRecipe[] = [
    {
      id: `${tierKey}_pickaxe`,
      name: `${tierLabel} Pickaxe`,
      category: 'Tools',
      gridSize: 3,
      pattern: ['MMM', ' S ', ' S '],
      key: { M: material, S: 'stick' },
      output: { item: `${tierKey}_pickaxe`, count: 1 },
      xpReward: xpBase,
    },
    {
      id: `${tierKey}_axe`,
      name: `${tierLabel} Axe`,
      category: 'Tools',
      gridSize: 3,
      pattern: ['MM ', 'MS ', ' S '],
      key: { M: material, S: 'stick' },
      output: { item: `${tierKey}_axe`, count: 1 },
      xpReward: xpBase,
    },
    {
      id: `${tierKey}_shovel`,
      name: `${tierLabel} Shovel`,
      category: 'Tools',
      gridSize: 3,
      pattern: [' M ', ' S ', ' S '],
      key: { M: material, S: 'stick' },
      output: { item: `${tierKey}_shovel`, count: 1 },
      xpReward: xpBase,
    },
    {
      id: `${tierKey}_hoe`,
      name: `${tierLabel} Hoe`,
      category: 'Tools',
      gridSize: 3,
      pattern: ['MM ', ' S ', ' S '],
      key: { M: material, S: 'stick' },
      output: { item: `${tierKey}_hoe`, count: 1 },
      xpReward: xpBase,
    },
    {
      id: `${tierKey}_sword`,
      name: `${tierLabel} Sword`,
      category: 'Tools',
      gridSize: 3,
      pattern: [' M ', ' M ', ' S '],
      key: { M: material, S: 'stick' },
      output: { item: `${tierKey}_sword`, count: 1 },
      xpReward: xpBase,
    },
  ];
  if (includeSpear) {
    recipes.push({
      id: `${tierKey}_spear`,
      name: `${tierLabel} Spear`,
      category: 'Tools',
      gridSize: 3,
      pattern: ['  M', ' S ', 'S  '],
      key: { M: material, S: 'stick' },
      output: { item: `${tierKey}_spear`, count: 1 },
      xpReward: xpBase,
    });
  }
  return recipes;
}

function makeArmorSetRecipes(
  tierKey: string,
  tierLabel: string,
  material: ItemId,
  xpBase: number
): ShapedRecipe[] {
  return [
    {
      id: `${tierKey}_helmet`,
      name: `${tierLabel} Helmet`,
      category: 'Armour',
      gridSize: 3,
      pattern: ['MMM', 'M M'],
      key: { M: material },
      output: { item: `${tierKey}_helmet`, count: 1 },
      xpReward: xpBase,
    },
    {
      id: `${tierKey}_chestplate`,
      name: `${tierLabel} Chestplate`,
      category: 'Armour',
      gridSize: 3,
      pattern: ['M M', 'MMM', 'MMM'],
      key: { M: material },
      output: { item: `${tierKey}_chestplate`, count: 1 },
      xpReward: xpBase + 2,
    },
    {
      id: `${tierKey}_leggings`,
      name: `${tierLabel} Leggings`,
      category: 'Armour',
      gridSize: 3,
      pattern: ['MMM', 'M M', 'M M'],
      key: { M: material },
      output: { item: `${tierKey}_leggings`, count: 1 },
      xpReward: xpBase + 1,
    },
    {
      id: `${tierKey}_boots`,
      name: `${tierLabel} Boots`,
      category: 'Armour',
      gridSize: 3,
      pattern: ['M M', 'M M'],
      key: { M: material },
      output: { item: `${tierKey}_boots`, count: 1 },
      xpReward: xpBase,
    },
  ];
}

export const SHAPED_RECIPES: ShapedRecipe[] = [
  // --- 2x2 Basic Crafting ---
  {
    id: 'planks_from_oak',
    name: 'Wood Planks',
    category: 'Basic',
    gridSize: 2,
    pattern: ['W'],
    key: { W: BlockType.WOOD },
    output: { item: BlockType.PLANKS, count: 4 },
    xpReward: 1,
  },
  {
    id: 'planks_from_birch',
    name: 'Wood Planks (Birch)',
    category: 'Basic',
    gridSize: 2,
    pattern: ['W'],
    key: { W: BlockType.BIRCH_WOOD },
    output: { item: BlockType.PLANKS, count: 4 },
    xpReward: 1,
  },
  {
    id: 'planks_from_spruce',
    name: 'Wood Planks (Spruce)',
    category: 'Basic',
    gridSize: 2,
    pattern: ['W'],
    key: { W: BlockType.SPRUCE_WOOD },
    output: { item: BlockType.PLANKS, count: 4 },
    xpReward: 1,
  },
  {
    id: 'sticks',
    name: 'Sticks',
    category: 'Basic',
    gridSize: 2,
    pattern: ['P', 'P'],
    key: { P: BlockType.PLANKS },
    output: { item: 'stick', count: 4 },
    xpReward: 1,
  },
  {
    id: 'crafting_table',
    name: 'Crafting Table',
    category: 'Machinery',
    gridSize: 2,
    pattern: ['PP', 'PP'],
    key: { P: BlockType.PLANKS },
    output: { item: BlockType.CRAFTING_TABLE, count: 1 },
    xpReward: 3,
  },
  {
    id: 'torches',
    name: 'Torches',
    category: 'Basic',
    gridSize: 2,
    pattern: ['C', 'S'],
    key: { C: 'coal', S: 'stick' },
    output: { item: BlockType.TORCH, count: 4 },
    xpReward: 1,
  },
  {
    id: 'sandstone_craft',
    name: 'Sandstone',
    category: 'Building',
    gridSize: 2,
    pattern: ['SS', 'SS'],
    key: { S: BlockType.SAND },
    output: { item: BlockType.SANDSTONE, count: 4 },
    xpReward: 1,
  },
  {
    id: 'stone_bricks_craft',
    name: 'Stone Bricks',
    category: 'Building',
    gridSize: 2,
    pattern: ['SS', 'SS'],
    key: { S: BlockType.STONE },
    output: { item: BlockType.STONE_BRICKS, count: 4 },
    xpReward: 2,
  },
  {
    id: 'wool_from_string',
    name: 'White Wool',
    category: 'Building',
    gridSize: 2,
    pattern: ['SS', 'SS'],
    key: { S: 'string' },
    output: { item: BlockType.WOOL_WHITE, count: 1 },
    xpReward: 1,
  },
  {
    id: 'shears_craft',
    name: 'Iron Shears',
    category: 'Tools',
    gridSize: 2,
    pattern: [' I', 'I '],
    key: { I: 'iron_ingot' },
    output: { item: 'shears', count: 1 },
    xpReward: 3,
  },
  {
    id: 'flint_and_steel',
    name: 'Flint & Steel',
    category: 'Tools',
    gridSize: 2,
    pattern: ['I ', ' C'],
    key: { I: 'iron_ingot', C: 'coal' },
    output: { item: 'flint_and_steel', count: 1 },
    xpReward: 3,
  },

  // --- 3x3 Workstations & Machinery ---
  {
    id: 'furnace_craft',
    name: 'Furnace',
    category: 'Machinery',
    gridSize: 3,
    pattern: ['CCC', 'C C', 'CCC'],
    key: { C: BlockType.COBBLESTONE },
    output: { item: BlockType.FURNACE, count: 1 },
    xpReward: 5,
  },
  {
    id: 'chest_craft',
    name: 'Storage Chest',
    category: 'Machinery',
    gridSize: 3,
    pattern: ['PPP', 'P P', 'PPP'],
    key: { P: BlockType.PLANKS },
    output: { item: BlockType.CHEST, count: 1 },
    xpReward: 4,
  },
  {
    id: 'lantern_craft',
    name: 'Iron Lantern',
    category: 'Machinery',
    gridSize: 3,
    pattern: [' I ', 'ITI', ' I '],
    key: { I: 'iron_ingot', T: BlockType.TORCH },
    output: { item: BlockType.LANTERN, count: 2 },
    xpReward: 4,
  },
  {
    id: 'campfire_craft',
    name: 'Campfire',
    category: 'Machinery',
    gridSize: 3,
    pattern: [' S ', 'SCS', 'WWW'],
    key: { S: 'stick', C: 'coal', W: BlockType.WOOD },
    output: { item: BlockType.CAMPFIRE, count: 1 },
    xpReward: 4,
  },
  {
    id: 'redstone_lamp_craft',
    name: 'Redstone Lamp',
    category: 'Machinery',
    gridSize: 3,
    pattern: [' R ', 'RGR', ' R '],
    key: { R: 'redstone', G: BlockType.GLASS },
    output: { item: BlockType.REDSTONE_LAMP, count: 2 },
    xpReward: 6,
  },
  {
    id: 'bed_craft',
    name: 'Expedition Bed',
    category: 'Building',
    gridSize: 3,
    pattern: ['WWW', 'PPP'],
    key: { W: BlockType.WOOL_WHITE, P: BlockType.PLANKS },
    output: { item: BlockType.BED, count: 1 },
    xpReward: 5,
  },
  {
    id: 'ladder_craft',
    name: 'Wooden Ladder',
    category: 'Building',
    gridSize: 3,
    pattern: ['S S', 'SSS', 'S S'],
    key: { S: 'stick' },
    output: { item: BlockType.LADDER, count: 4 },
    xpReward: 2,
  },
  {
    id: 'bookshelf_craft',
    name: 'Bookshelf',
    category: 'Building',
    gridSize: 3,
    pattern: ['PPP', 'LLL', 'PPP'],
    key: { P: BlockType.PLANKS, L: 'leather' },
    output: { item: BlockType.BOOKSHELF, count: 1 },
    xpReward: 4,
  },

  // --- Full 7-Tier V2.0 Progression (Wooden -> Stone -> Copper -> Iron -> Golden -> Diamond -> Inferoid) ---
  ...makeToolSetRecipes('wooden', 'Wooden', BlockType.PLANKS, 2, true),
  ...makeToolSetRecipes('stone', 'Stone', BlockType.COBBLESTONE, 4, true),
  ...makeToolSetRecipes('copper', 'Copper', 'copper_ingot', 5, true),
  ...makeToolSetRecipes('iron', 'Iron', 'iron_ingot', 7, true),
  ...makeToolSetRecipes('gold', 'Golden', 'gold_ingot', 9, true),
  ...makeToolSetRecipes('diamond', 'Diamond', 'diamond', 14, true),
  ...makeToolSetRecipes('inferoid', 'Inferoid', 'inferoid_ingot', 26, true),
  ...makeToolSetRecipes('crystal', 'Rare Crystal', 'rare_crystal', 22, false),

  // --- Full 6-Tier Armour Sets + Shield ---
  ...makeArmorSetRecipes('leather', 'Leather', 'leather', 4),
  ...makeArmorSetRecipes('iron', 'Iron', 'iron_ingot', 8),
  ...makeArmorSetRecipes('gold', 'Gold', 'gold_ingot', 10),
  ...makeArmorSetRecipes('diamond', 'Diamond', 'diamond', 15),
  ...makeArmorSetRecipes('crystal', 'Crystal', 'rare_crystal', 24),
  {
    id: 'battle_shield',
    name: 'Reinforced Shield',
    category: 'Armour',
    gridSize: 3,
    pattern: ['PIP', 'PPP', ' P '],
    key: { P: BlockType.PLANKS, I: 'iron_ingot' },
    output: { item: 'battle_shield', count: 1 },
    xpReward: 6,
  },

  // --- Ranged, Utilities, Food & Magic ---
  {
    id: 'hunter_bow',
    name: 'Hunter Bow',
    category: 'Tools',
    gridSize: 3,
    pattern: [' ST', 'S T', ' ST'],
    key: { S: 'stick', T: 'string' },
    output: { item: 'hunter_bow', count: 1 },
    xpReward: 5,
  },
  {
    id: 'arrows_craft',
    name: 'Arrows',
    category: 'Tools',
    gridSize: 3,
    pattern: ['I', 'S', 'F'],
    key: { I: 'iron_ingot', S: 'stick', F: 'feather' },
    output: { item: 'arrow', count: 8 },
    xpReward: 3,
  },
  {
    id: 'inferoid_ingot_craft',
    name: 'Inferoid Ingot',
    category: 'Basic',
    gridSize: 3,
    pattern: ['OEO', 'GCG', 'OEO'],
    key: { O: 'obsidian_shard', E: 'ember_shard', G: 'gold_ingot', C: 'crimson_crystal_shard' },
    output: { item: 'inferoid_ingot', count: 2 },
    xpReward: 18,
  },
  {
    id: 'inferoid_ingot_alt',
    name: 'Inferoid Ingot (Diamond Alloy)',
    category: 'Basic',
    gridSize: 3,
    pattern: ['OEO', 'EDE', 'OEO'],
    key: { O: 'obsidian_shard', E: 'ember_shard', D: 'diamond' },
    output: { item: 'inferoid_ingot', count: 2 },
    xpReward: 18,
  },
  {
    id: 'crossbow_craft',
    name: 'Crossbow',
    category: 'Tools',
    gridSize: 3,
    pattern: ['SIS', 'TRT', ' S '],
    key: { S: 'stick', I: 'iron_ingot', T: 'string', R: 'copper_ingot' },
    output: { item: 'crossbow', count: 1 },
    xpReward: 12,
  },
  {
    id: 'trident_craft',
    name: 'Trident',
    category: 'Tools',
    gridSize: 3,
    pattern: ['DDD', ' C ', ' I '],
    key: { D: 'diamond', C: 'copper_ingot', I: 'iron_ingot' },
    output: { item: 'trident', count: 1 },
    xpReward: 18,
  },
  {
    id: 'mace_craft',
    name: 'Mace',
    category: 'Tools',
    gridSize: 3,
    pattern: ['IOI', 'ICI', ' S '],
    key: { I: 'iron_ingot', O: 'obsidian_shard', C: 'rare_crystal', S: 'stick' },
    output: { item: 'mace', count: 1 },
    xpReward: 22,
  },
  {
    id: 'water_bucket_craft',
    name: 'Water Bucket',
    category: 'Tools',
    gridSize: 3,
    pattern: ['I I', ' I '],
    key: { I: 'iron_ingot' },
    output: { item: 'water_bucket', count: 1 },
    xpReward: 4,
  },
  {
    id: 'compass_craft',
    name: 'Explorer Compass',
    category: 'Tools',
    gridSize: 3,
    pattern: [' I ', 'IRI', ' I '],
    key: { I: 'iron_ingot', R: 'redstone' },
    output: { item: 'compass', count: 1 },
    xpReward: 5,
  },
  {
    id: 'golden_apple_craft',
    name: 'Golden Apple',
    category: 'Food',
    gridSize: 3,
    pattern: ['GGG', 'GAG', 'GGG'],
    key: { G: 'gold_ingot', A: 'apple' },
    output: { item: 'golden_apple', count: 1 },
    xpReward: 12,
  },
  {
    id: 'potion_healing_craft',
    name: 'Healing Elixir',
    category: 'Special',
    gridSize: 3,
    pattern: [' G ', 'MAM', ' G '],
    key: { G: BlockType.GLASS, M: 'melon_slice', A: 'apple' },
    output: { item: 'potion_healing', count: 2 },
    xpReward: 8,
  },
  {
    id: 'potion_speed_craft',
    name: 'Swiftness Potion',
    category: 'Special',
    gridSize: 3,
    pattern: [' G ', 'RCR', ' G '],
    key: { G: BlockType.GLASS, R: 'redstone', C: 'copper_ingot' },
    output: { item: 'potion_speed', count: 2 },
    xpReward: 8,
  },
  {
    id: 'blast_bomb_craft',
    name: 'Blast Charge',
    category: 'Special',
    gridSize: 3,
    pattern: ['GSG', 'SGS', 'GSG'],
    key: { G: 'gunpowder', S: BlockType.SAND },
    output: { item: 'blast_bomb', count: 3 },
    xpReward: 8,
  },
  {
    id: 'respawn_anchor_craft',
    name: 'Respawn Anchor',
    category: 'Special',
    gridSize: 3,
    pattern: ['OOO', 'CCC', 'OOO'],
    key: { O: BlockType.OBSIDIAN, C: 'rare_crystal' },
    output: { item: BlockType.RESPAWN_ANCHOR, count: 1 },
    xpReward: 20,
  },
  {
    id: 'glider_wings_craft',
    name: 'Sky Glider Wings',
    category: 'Special',
    gridSize: 3,
    pattern: ['FLF', 'LCL', 'F F'],
    key: { F: 'feather', L: 'leather', C: 'rare_crystal' },
    output: { item: 'glider_wings', count: 1 },
    xpReward: 22,
  },
  // --- Stage 2 Functional Utility & Crafting Stations (all craftable in Survival) ---
  {
    id: 'blast_furnace_craft',
    name: 'Blast Furnace',
    category: 'Machinery',
    gridSize: 3,
    pattern: ['III', 'IFI', 'SSS'],
    key: { I: 'iron_ingot', F: BlockType.FURNACE, S: BlockType.STONE },
    output: { item: BlockType.BLAST_FURNACE, count: 1 },
    xpReward: 8,
  },
  {
    id: 'smoker_craft',
    name: 'Smoker',
    category: 'Machinery',
    gridSize: 3,
    pattern: [' W ', 'WFW', ' W '],
    key: { W: BlockType.WOOD, F: BlockType.FURNACE },
    output: { item: BlockType.SMOKER, count: 1 },
    xpReward: 6,
  },
  {
    id: 'stonecutter_craft',
    name: 'Stonecutter',
    category: 'Machinery',
    gridSize: 3,
    pattern: [' I ', 'SSS'],
    key: { I: 'iron_ingot', S: BlockType.STONE },
    output: { item: BlockType.STONECUTTER, count: 1 },
    xpReward: 5,
  },
  {
    id: 'smithing_table_craft',
    name: 'Smithing Table',
    category: 'Machinery',
    gridSize: 3,
    pattern: ['II', 'PP', 'PP'],
    key: { I: 'iron_ingot', P: BlockType.PLANKS },
    output: { item: BlockType.SMITHING_TABLE, count: 1 },
    xpReward: 7,
  },
  {
    id: 'crafter_craft',
    name: 'Crafter',
    category: 'Machinery',
    gridSize: 3,
    pattern: ['III', 'ICI', 'RCR'],
    key: { I: 'iron_ingot', C: BlockType.CRAFTING_TABLE, R: 'redstone' },
    output: { item: BlockType.CRAFTER, count: 1 },
    xpReward: 10,
  },
  {
    id: 'anvil_craft',
    name: 'Anvil',
    category: 'Machinery',
    gridSize: 3,
    pattern: ['III', ' C ', 'III'],
    key: { I: 'iron_ingot', C: BlockType.COBBLESTONE },
    output: { item: BlockType.ANVIL, count: 1 },
    xpReward: 12,
  },
  {
    id: 'grindstone_craft',
    name: 'Grindstone',
    category: 'Machinery',
    gridSize: 3,
    pattern: ['TCT', 'P P'],
    key: { T: 'stick', C: BlockType.COBBLESTONE, P: BlockType.PLANKS },
    output: { item: BlockType.GRINDSTONE, count: 1 },
    xpReward: 6,
  },
  {
    id: 'enchanting_table_craft',
    name: 'Enchanting Table',
    category: 'Machinery',
    gridSize: 3,
    pattern: [' B ', 'DOD', 'OOO'],
    key: { B: 'leather', D: 'diamond', O: BlockType.OBSIDIAN },
    output: { item: BlockType.ENCHANTING_TABLE, count: 1 },
    xpReward: 18,
  },
  {
    id: 'loom_craft',
    name: 'Loom',
    category: 'Building',
    gridSize: 2,
    pattern: ['SS', 'PP'],
    key: { S: 'string', P: BlockType.PLANKS },
    output: { item: BlockType.LOOM, count: 1 },
    xpReward: 4,
  },
  {
    id: 'brewing_stand_craft',
    name: 'Brewing Stand',
    category: 'Machinery',
    gridSize: 3,
    pattern: [' B ', 'CCC'],
    key: { B: 'blaze_catalyst', C: BlockType.COBBLESTONE },
    output: { item: BlockType.BREWING_STAND, count: 1 },
    xpReward: 9,
  },
  {
    id: 'cartography_table_craft',
    name: 'Cartography Table',
    category: 'Building',
    gridSize: 3,
    pattern: ['MM', 'PP', 'PP'],
    key: { M: 'world_map', P: BlockType.PLANKS },
    output: { item: BlockType.CARTOGRAPHY_TABLE, count: 1 },
    xpReward: 5,
  },
  {
    id: 'composter_craft',
    name: 'Composter',
    category: 'Building',
    gridSize: 3,
    pattern: ['P P', 'P P', 'PPP'],
    key: { P: BlockType.PLANKS },
    output: { item: BlockType.COMPOSTER, count: 1 },
    xpReward: 4,
  },
  {
    id: 'cauldron_craft',
    name: 'Cauldron',
    category: 'Machinery',
    gridSize: 3,
    pattern: ['I I', 'I I', 'III'],
    key: { I: 'iron_ingot' },
    output: { item: BlockType.CAULDRON, count: 1 },
    xpReward: 7,
  },
  // Compact new support items
  {
    id: 'glass_bottle_craft',
    name: 'Glass Bottle',
    category: 'Basic',
    gridSize: 3,
    pattern: ['G G', ' G '],
    key: { G: BlockType.GLASS },
    output: { item: 'glass_bottle', count: 3 },
    xpReward: 2,
  },
  {
    id: 'banner_craft',
    name: 'Banner',
    category: 'Building',
    gridSize: 3,
    pattern: ['WWW', 'WWW', ' S '],
    key: { W: BlockType.WOOL_WHITE, S: 'stick' },
    output: { item: 'banner', count: 1 },
    xpReward: 3,
  },
  {
    id: 'world_map_craft',
    name: 'World Map',
    category: 'Basic',
    gridSize: 3,
    pattern: ['LLL', 'LCL', 'LLL'],
    key: { L: 'leather', C: 'compass' },
    output: { item: 'world_map', count: 1 },
    xpReward: 4,
  },
  {
    id: 'bone_meal_craft',
    name: 'Bone Meal',
    category: 'Basic',
    gridSize: 2,
    pattern: ['B'],
    key: { B: 'bone' },
    output: { item: 'bone_meal', count: 3 },
    xpReward: 1,
  },
  {
    id: 'blaze_catalyst_craft',
    name: 'Ember Catalyst',
    category: 'Special',
    gridSize: 2,
    pattern: ['CR', 'GC'],
    key: { C: 'coal', R: 'redstone', G: 'gunpowder' },
    output: { item: 'blaze_catalyst', count: 2 },
    xpReward: 5,
  },
  {
    id: 'smithing_template_craft',
    name: 'Upgrade Template',
    category: 'Special',
    gridSize: 3,
    pattern: ['DID', 'DCD', 'DDD'],
    key: { D: 'diamond', I: 'iron_ingot', C: BlockType.COBBLESTONE },
    output: { item: 'smithing_template', count: 2 },
    xpReward: 10,
  },
  // --- Stage 4 Inferno Dimension Recipes ---
  {
    id: 'volcanic_igniter_overworld',
    name: 'Volcanic Igniter',
    category: 'Special',
    gridSize: 2,
    pattern: ['I ', 'CG'],
    key: { I: 'iron_ingot', C: 'coal', G: 'gunpowder' },
    output: { item: 'volcanic_igniter', count: 1 },
    xpReward: 10,
  },
  {
    id: 'volcanic_igniter_ember',
    name: 'Volcanic Igniter (Ember)',
    category: 'Special',
    gridSize: 2,
    pattern: ['I ', 'E '],
    key: { I: 'iron_ingot', E: 'ember_shard' },
    output: { item: 'volcanic_igniter', count: 1 },
    xpReward: 10,
  },
  // --- Void Portal Recipes (Independent from Inferno) ---
  {
    id: 'rift_obsidian_craft',
    name: 'Rift Obsidian',
    category: 'Building',
    gridSize: 3,
    pattern: [' O ', 'OEO', ' O '],
    key: { O: BlockType.OBSIDIAN, E: 'ender_pearl' },
    output: { item: BlockType.RIFT_OBSIDIAN, count: 4 },
    xpReward: 14,
  },
  {
    id: 'void_igniter_craft',
    name: 'Void Igniter',
    category: 'Special',
    gridSize: 2,
    pattern: ['D ', 'EI'],
    key: { D: 'diamond', E: 'ender_pearl', I: 'iron_ingot' },
    output: { item: 'void_igniter', count: 1 },
    xpReward: 16,
  },
  {
    id: 'ember_planks_craft',
    name: 'Ember Planks',
    category: 'Building',
    gridSize: 2,
    pattern: ['L'],
    key: { L: BlockType.EMBER_LOG },
    output: { item: BlockType.EMBER_PLANKS, count: 4 },
    xpReward: 2,
  },
  {
    id: 'polished_basalt_craft',
    name: 'Polished Basalt',
    category: 'Building',
    gridSize: 2,
    pattern: ['BB', 'BB'],
    key: { B: BlockType.SCORCHED_BASALT },
    output: { item: BlockType.POLISHED_BASALT, count: 4 },
    xpReward: 2,
  },
  {
    id: 'basalt_bricks_craft',
    name: 'Basalt Bricks',
    category: 'Building',
    gridSize: 2,
    pattern: ['BB', 'BB'],
    key: { B: BlockType.POLISHED_BASALT },
    output: { item: BlockType.BASALT_BRICKS, count: 4 },
    xpReward: 3,
  },
  {
    id: 'glowing_obsidian_craft',
    name: 'Glowing Obsidian',
    category: 'Building',
    gridSize: 3,
    pattern: [' E ', 'EOE', ' E '],
    key: { E: 'ember_shard', O: BlockType.OBSIDIAN },
    output: { item: BlockType.GLOWING_OBSIDIAN, count: 2 },
    xpReward: 6,
  },
  {
    id: 'ember_lamp_craft',
    name: 'Ember Lamp',
    category: 'Building',
    gridSize: 3,
    pattern: ['GEG', 'ECE', 'GEG'],
    key: { G: BlockType.GLASS, E: 'ember_shard', C: 'inferno_quartz' },
    output: { item: BlockType.EMBER_LAMP, count: 2 },
    xpReward: 6,
  },
  {
    id: 'frost_obsidian_craft',
    name: 'Frost Obsidian',
    category: 'Building',
    gridSize: 3,
    pattern: [' R ', 'ROR', ' R '],
    key: { R: 'rime_shard', O: BlockType.OBSIDIAN },
    output: { item: BlockType.FROST_OBSIDIAN, count: 2 },
    xpReward: 8,
  },
  {
    id: 'obsidian_from_shards',
    name: 'Obsidian Block',
    category: 'Building',
    gridSize: 2,
    pattern: ['OO', 'OO'],
    key: { O: 'obsidian_shard' },
    output: { item: BlockType.OBSIDIAN, count: 1 },
    xpReward: 5,
  },
  // --- The End Progression Recipes (End Portal Frame is strictly non-craftable) ---
  {
    id: 'blaze_powder_craft',
    name: 'Blaze Powder',
    category: 'Special',
    gridSize: 2,
    pattern: ['R'],
    key: { R: 'blaze_rod' },
    output: { item: 'blaze_powder', count: 2 },
    xpReward: 4,
  },
  {
    id: 'eye_of_ender_craft',
    name: 'Eye of Ender',
    category: 'Special',
    gridSize: 2,
    pattern: ['PB'],
    key: { P: 'ender_pearl', B: 'blaze_powder' },
    output: { item: 'eye_of_ender', count: 1 },
    xpReward: 12,
  },
  {
    id: 'end_stone_bricks_craft',
    name: 'Void Stone Bricks',
    category: 'Building',
    gridSize: 2,
    pattern: ['EE', 'EE'],
    key: { E: BlockType.END_STONE },
    output: { item: BlockType.END_STONE_BRICKS, count: 4 },
    xpReward: 2,
  },
  {
    id: 'purpur_pillar_craft',
    name: 'Purpur Pillar',
    category: 'Building',
    gridSize: 2,
    pattern: ['P', 'P'],
    key: { P: BlockType.PURPUR_BLOCK },
    output: { item: BlockType.PURPUR_PILLAR, count: 2 },
    xpReward: 2,
  },
];

export const SMELT_RECIPES: SmeltRecipe[] = [
  { input: 'raw_iron', output: 'iron_ingot', outputCount: 1, smeltTime: 4.5, xpReward: 5 },
  { input: BlockType.IRON_ORE, output: 'iron_ingot', outputCount: 1, smeltTime: 4.5, xpReward: 5 },
  { input: BlockType.COPPER_ORE, output: 'copper_ingot', outputCount: 1, smeltTime: 4.0, xpReward: 4 },
  { input: 'raw_gold', output: 'gold_ingot', outputCount: 1, smeltTime: 5.0, xpReward: 8 },
  { input: BlockType.GOLD_ORE, output: 'gold_ingot', outputCount: 1, smeltTime: 5.0, xpReward: 8 },
  { input: BlockType.SAND, output: BlockType.GLASS, outputCount: 1, smeltTime: 3.5, xpReward: 2 },
  { input: BlockType.RED_SAND, output: BlockType.GLASS, outputCount: 1, smeltTime: 3.5, xpReward: 2 },
  { input: BlockType.COBBLESTONE, output: BlockType.STONE, outputCount: 1, smeltTime: 3.5, xpReward: 2 },
  { input: BlockType.CLAY, output: BlockType.BRICKS, outputCount: 1, smeltTime: 4.0, xpReward: 3 },
  { input: 'raw_meat', output: 'cooked_meat', outputCount: 1, smeltTime: 3.5, xpReward: 4 },
  { input: BlockType.WOOD, output: 'coal', outputCount: 1, smeltTime: 4.0, xpReward: 2 },
  { input: BlockType.BIRCH_WOOD, output: 'coal', outputCount: 1, smeltTime: 4.0, xpReward: 2 },
  { input: BlockType.IGNITE_ORE, output: 'ember_shard', outputCount: 2, smeltTime: 4.5, xpReward: 6 },
  { input: BlockType.INFERNO_QUARTZ_ORE, output: 'inferno_quartz', outputCount: 2, smeltTime: 4.0, xpReward: 5 },
  { input: BlockType.SULFUR_ORE, output: 'sulfur_dust', outputCount: 3, smeltTime: 3.5, xpReward: 4 },
  { input: BlockType.EMBER_LOG, output: 'coal', outputCount: 1, smeltTime: 4.0, xpReward: 2 },
  { input: BlockType.SCORCHED_BASALT, output: BlockType.POLISHED_BASALT, outputCount: 1, smeltTime: 3.5, xpReward: 2 },
];

export function findSmeltRecipe(input: ItemId | null): SmeltRecipe | null {
  if (input === null || input === undefined) return null;
  return SMELT_RECIPES.find((r) => r.input === input) ?? null;
}

export function countItemInInventory(inventory: InventorySlot[], item: ItemId): number {
  let total = 0;
  for (const slot of inventory) {
    if (slot.item === item) total += slot.count;
  }
  return total;
}

export function getRecipeIngredients(recipe: ShapedRecipe): Array<{ item: ItemId; count: number }> {
  const counts = new Map<ItemId, number>();
  for (const row of recipe.pattern) {
    for (const ch of row) {
      if (ch === ' ') continue;
      const item = recipe.key[ch];
      if (item !== undefined) {
        counts.set(item, (counts.get(item) ?? 0) + 1);
      }
    }
  }
  return Array.from(counts.entries()).map(([item, count]) => ({ item, count }));
}

export function canCraftShapedRecipe(inventory: InventorySlot[], recipe: ShapedRecipe): boolean {
  const reqs = getRecipeIngredients(recipe);
  return reqs.every((r) => countItemInInventory(inventory, r.item) >= r.count);
}

// Trim bounding box of non-empty items in a 2x2 or 3x3 crafting grid
function normalizeGrid(
  grid: Array<ItemId | null>,
  size: 2 | 3
): { width: number; height: number; cells: Array<ItemId | null> } | null {
  let minR: number = size;
  let maxR = -1;
  let minC: number = size;
  let maxC = -1;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r * size + c] !== null) {
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
      }
    }
  }
  if (maxR < 0) return null;

  const height = maxR - minR + 1;
  const width = maxC - minC + 1;
  const cells: Array<ItemId | null> = [];
  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      cells.push(grid[r * size + c]);
    }
  }
  return { width, height, cells };
}

function normalizePattern(recipe: ShapedRecipe): {
  width: number;
  height: number;
  cells: Array<ItemId | null>;
} {
  const h = recipe.pattern.length;
  const w = Math.max(...recipe.pattern.map((row) => row.length));
  const cells: Array<ItemId | null> = [];
  for (let r = 0; r < h; r++) {
    const row = recipe.pattern[r];
    for (let c = 0; c < w; c++) {
      const ch = row[c] ?? ' ';
      cells.push(ch === ' ' ? null : recipe.key[ch] ?? null);
    }
  }
  return { width: w, height: h, cells };
}

export function matchCraftingGrid(
  gridSlots: InventorySlot[],
  gridSize: 2 | 3
): ShapedRecipe | null {
  const items = gridSlots.slice(0, gridSize * gridSize).map((s) => (s.count > 0 ? s.item : null));
  const norm = normalizeGrid(items, gridSize);
  if (!norm) return null;

  for (const recipe of SHAPED_RECIPES) {
    if (recipe.gridSize > gridSize) continue;
    const pat = normalizePattern(recipe);
    if (pat.width !== norm.width || pat.height !== norm.height) continue;

    // Direct match
    let direct = true;
    for (let i = 0; i < pat.cells.length; i++) {
      if (pat.cells[i] !== norm.cells[i]) {
        direct = false;
        break;
      }
    }
    if (direct) return recipe;

    // Horizontally mirrored match (e.g. axes, bows facing left or right)
    let mirrored = true;
    for (let r = 0; r < pat.height; r++) {
      for (let c = 0; c < pat.width; c++) {
        if (pat.cells[r * pat.width + (pat.width - 1 - c)] !== norm.cells[r * pat.width + c]) {
          mirrored = false;
          break;
        }
      }
      if (!mirrored) break;
    }
    if (mirrored) return recipe;
  }

  return null;
}
