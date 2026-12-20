import { getItemDef, ItemDefinition } from './blocks';
import { BlockType, ItemId } from './types';

export type CreativeTabId =
  | 'building_blocks'
  | 'nature'
  | 'equipment'
  | 'weapons'
  | 'food'
  | 'transportation'
  | 'redstone'
  | 'decoration'
  | 'search'
  | 'all';

export interface CreativeTabMeta {
  id: CreativeTabId;
  label: string;
  shortLabel: string;
}

export const CREATIVE_TABS: CreativeTabMeta[] = [
  { id: 'all', label: 'All Items', shortLabel: 'All' },
  { id: 'building_blocks', label: 'Building Blocks', shortLabel: 'Building' },
  { id: 'nature', label: 'Nature', shortLabel: 'Nature' },
  { id: 'equipment', label: 'Equipment', shortLabel: 'Equipment' },
  { id: 'weapons', label: 'Weapons', shortLabel: 'Weapons' },
  { id: 'food', label: 'Food', shortLabel: 'Food' },
  { id: 'transportation', label: 'Transportation', shortLabel: 'Transport' },
  { id: 'redstone', label: 'Redstone & Mechanisms', shortLabel: 'Redstone' },
  { id: 'decoration', label: 'Decoration', shortLabel: 'Decor' },
  { id: 'search', label: 'Search', shortLabel: 'Search' },
];

const NATURE_BLOCKS = new Set<number>([
  BlockType.GRASS,
  BlockType.DIRT,
  BlockType.SAND,
  BlockType.RED_SAND,
  BlockType.GRAVEL,
  BlockType.CLAY,
  BlockType.SNOW,
  BlockType.ICE,
  BlockType.WOOD,
  BlockType.LEAVES,
  BlockType.BIRCH_WOOD,
  BlockType.SPRUCE_WOOD,
  BlockType.CHERRY_WOOD,
  BlockType.CACTUS,
  BlockType.PUMPKIN,
  BlockType.MELON,
  BlockType.BAMBOO_BLOCK,
  BlockType.COAL_ORE,
  BlockType.IRON_ORE,
  BlockType.GOLD_ORE,
  BlockType.COPPER_ORE,
  BlockType.LAPIS_ORE,
  BlockType.DIAMOND_ORE,
  BlockType.EMERALD_ORE,
  BlockType.CRYSTAL_ORE,
]);

const DECORATION_BLOCKS = new Set<number>([
  BlockType.TORCH,
  BlockType.LANTERN,
  BlockType.CAMPFIRE,
  BlockType.BED,
  BlockType.BOOKSHELF,
  BlockType.LOOM,
  BlockType.CARTOGRAPHY_TABLE,
  BlockType.GLASS,
  BlockType.WOOL_WHITE,
  BlockType.WOOL_RED,
  BlockType.WOOL_BLUE,
  BlockType.WOOL_GREEN,
  BlockType.CONCRETE_SLATE,
  BlockType.CONCRETE_AMBER,
  BlockType.MOSSY_STONE,
]);

const REDSTONE_ITEMS = new Set<string>([
  String(BlockType.REDSTONE_ORE),
  String(BlockType.REDSTONE_LAMP),
  String(BlockType.CRAFTER),
  String(BlockType.BLAST_FURNACE),
  String(BlockType.SMOKER),
  String(BlockType.FURNACE),
  String(BlockType.STONECUTTER),
  String(BlockType.SMITHING_TABLE),
  String(BlockType.ANVIL),
  String(BlockType.GRINDSTONE),
  String(BlockType.CAULDRON),
  String(BlockType.COMPOSTER),
  'redstone',
  'clock',
]);

const TRANSPORT_ITEMS = new Set<string>([
  'glider_wings',
  'swift_boat',
  'world_map',
  'compass',
  'ender_pearl',
  'firework_rocket',
]);

const EQUIPMENT_BLOCK_ITEMS = new Set<number>([
  BlockType.CRAFTING_TABLE,
  BlockType.CHEST,
  BlockType.ENCHANTING_TABLE,
  BlockType.BREWING_STAND,
  BlockType.RESPAWN_ANCHOR,
]);

/**
 * Maps every single existing BLOCKVERSE item deterministically into one of the
 * 8 Creative inventory tabs without renaming, deleting, or altering any item.
 */
export function getCreativeTabForItem(item: ItemDefinition): Exclude<CreativeTabId, 'all' | 'search'> {
  const idKey = String(item.id);
  const blockNum = typeof item.id === 'number' ? item.id : -1;

  if (item.category === 'weapons') return 'weapons';
  if (item.category === 'food') return 'food';
  if (TRANSPORT_ITEMS.has(idKey)) return 'transportation';
  if (REDSTONE_ITEMS.has(idKey)) return 'redstone';

  if (item.category === 'armour' || item.category === 'tools' || item.category === 'magic') {
    return 'equipment';
  }

  if (idKey === 'upgrade_template' || idKey === 'totem_undying' || EQUIPMENT_BLOCK_ITEMS.has(blockNum)) {
    return 'equipment';
  }

  if (idKey === 'banner' || item.category === 'decoration' || DECORATION_BLOCKS.has(blockNum)) {
    return 'decoration';
  }

  if (
    item.category === 'plants' ||
    item.category === 'creature' ||
    item.category === 'minerals' ||
    NATURE_BLOCKS.has(blockNum)
  ) {
    return 'nature';
  }

  return 'building_blocks';
}

export function getCreativeSearchKeywords(item: ItemDefinition): string {
  const tab = getCreativeTabForItem(item);
  const extra: string[] = [tab.replace('_', ' '), item.category];
  if (isSupportedOffhandItem(item.id)) extra.push('offhand off-hand left hand');
  if (item.armorSlot === 'shield') extra.push('shield block defense');
  if (item.id === BlockType.TORCH || item.id === BlockType.LANTERN) extra.push('light glow torch');
  if (item.armorSlot) extra.push('armor armour gear', item.armorSlot);
  if (item.toolCategory) extra.push('tool', item.toolCategory);
  if (item.fuelSeconds && item.fuelSeconds > 0) extra.push('fuel burn smelt');
  if (item.foodHunger) extra.push('eat edible hunger food');
  if (item.potionEffect) extra.push('potion elixir drink', item.potionEffect);
  return `${item.name} ${item.description} ${String(item.id)} ${extra.join(' ')}`.toLowerCase();
}

export function matchesCreativeFilter(
  item: ItemDefinition,
  tab: CreativeTabId,
  query: string
): boolean {
  if (tab !== 'all' && tab !== 'search') {
    if (getCreativeTabForItem(item) !== tab) return false;
  }
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = getCreativeSearchKeywords(item);
  return q.split(/\s+/).every((part) => hay.includes(part));
}

/**
 * Checks whether an item is supported in the dedicated Off-hand equipment slot:
 * shields, torches, lanterns, and Totem of Renewal.
 */
export function isSupportedOffhandItem(item: ItemId | null | undefined): boolean {
  if (item === null || item === undefined) return false;
  if (item === BlockType.TORCH || item === BlockType.LANTERN) return true;
  if (item === 'totem_undying') return true;
  const def = getItemDef(item);
  return def?.armorSlot === 'shield';
}

export function isLightSourceItem(item: ItemId | null | undefined): boolean {
  if (item === null || item === undefined) return false;
  return (
    item === BlockType.TORCH ||
    item === BlockType.LANTERN ||
    item === BlockType.CAMPFIRE ||
    item === BlockType.REDSTONE_LAMP ||
    item === BlockType.RESPAWN_ANCHOR
  );
}

export function getOffhandRoleLabel(item: ItemId | null | undefined): string {
  if (item === null || item === undefined) return 'Shield or Torch';
  if (item === BlockType.TORCH || item === BlockType.LANTERN) return 'Active Light';
  if (item === 'totem_undying') return 'Auto-Revive';
  const def = getItemDef(item);
  if (def?.armorSlot === 'shield') return 'Guard';
  return 'Equipped';
}
