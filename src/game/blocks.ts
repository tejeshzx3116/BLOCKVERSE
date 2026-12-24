import { BLOCK_DEFS, BlockDefinition } from './items/catalogBlocks';
import { buildConsumableItems } from './items/catalogConsumables';
import { buildGearItems, ItemDefinition } from './items/catalogGear';
import { BlockType, InventorySlot, ItemCategory, ItemId } from './types';

export { BLOCK_DEFS };
export type { BlockDefinition, ItemDefinition };

export const ITEM_CATEGORY_META: Array<{ id: ItemCategory; label: string }> = [
  { id: 'building', label: 'Building' },
  { id: 'plants', label: 'Wood & Plants' },
  { id: 'minerals', label: 'Minerals' },
  { id: 'tools', label: 'Tools' },
  { id: 'weapons', label: 'Weapons' },
  { id: 'armour', label: 'Armour' },
  { id: 'food', label: 'Food' },
  { id: 'machinery', label: 'Machinery' },
  { id: 'transport', label: 'Transport' },
  { id: 'magic', label: 'Potions' },
  { id: 'creature', label: 'Creatures' },
  { id: 'decoration', label: 'Decor' },
  { id: 'special', label: 'Special' },
];

export const ITEM_DEFS: Record<string, ItemDefinition> = {
  ...buildGearItems(),
  ...buildConsumableItems(),
};

// Auto-register all placeable blocks into unified ITEM_DEFS
for (const key of Object.keys(BLOCK_DEFS)) {
  const b = BLOCK_DEFS[Number(key) as BlockType];
  if (
    b.id !== BlockType.AIR &&
    b.id !== BlockType.WATER &&
    b.id !== BlockType.LAVA &&
    b.id !== BlockType.BEDROCK &&
    b.id !== BlockType.END_PORTAL &&
    b.id !== BlockType.INFERNO_PORTAL &&
    b.id !== BlockType.VOID_PORTAL
  ) {
    ITEM_DEFS[String(b.id)] = {
      id: b.id,
      name: b.name,
      category: b.category,
      rarity: b.rarity,
      description: b.description,
      isBlock: true,
      blockType: b.id,
      maxStack: b.id === BlockType.DRAGON_EGG ? 1 : 64,
      fuelSeconds: b.fuelSeconds,
    };
  }
}

export const ALL_ITEMS: ItemDefinition[] = Object.values(ITEM_DEFS);

export function getItemDef(item: ItemId | null | undefined): ItemDefinition | null {
  if (item === null || item === undefined) return null;
  return ITEM_DEFS[String(item)] ?? null;
}

export function createItemSlot(item: ItemId, count = 1): InventorySlot {
  const def = getItemDef(item);
  if (!def) return { item: null, count: 0 };
  const clamped = Math.max(1, Math.min(def.maxStack, count));
  if (def.maxDurability) {
    return {
      item,
      count: 1,
      durability: def.maxDurability,
      maxDurability: def.maxDurability,
    };
  }
  return { item, count: clamped };
}

export function getFuelSeconds(item: ItemId | null): number {
  const def = getItemDef(item);
  return def?.fuelSeconds ?? 0;
}

export function isBlockSolid(type: BlockType): boolean {
  return BLOCK_DEFS[type]?.solid ?? false;
}

export function isBlockTransparent(type: BlockType): boolean {
  return BLOCK_DEFS[type]?.transparent ?? true;
}

export function isBlockLiquid(type: BlockType): boolean {
  return BLOCK_DEFS[type]?.liquid ?? false;
}

export function isBlockClimbable(type: BlockType): boolean {
  return BLOCK_DEFS[type]?.climbable ?? false;
}
