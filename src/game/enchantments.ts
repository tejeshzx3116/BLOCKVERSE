import { getItemDef } from './blocks';
import {
  EnchantmentEntry,
  EnchantmentId,
  EnchantOffer,
  EquipmentState,
  InventorySlot,
  ItemId,
} from './types';

export type EnchantTargetGroup =
  | 'pickaxe'
  | 'axe'
  | 'shovel'
  | 'hoe'
  | 'sword'
  | 'armor'
  | 'boots'
  | 'bow'
  | 'book';

export interface EnchantmentDef {
  id: EnchantmentId;
  name: string;
  maxLevel: number;
  targets: EnchantTargetGroup[];
  conflicts?: EnchantmentId[];
  weight: number;
  description: string;
}

export const ENCHANTMENT_DEFS: Record<EnchantmentId, EnchantmentDef> = {
  efficiency: {
    id: 'efficiency',
    name: 'Efficiency',
    maxLevel: 5,
    targets: ['pickaxe', 'axe', 'shovel', 'hoe', 'book'],
    weight: 4,
    description: 'Increases mining and harvesting speed.',
  },
  unbreaking: {
    id: 'unbreaking',
    name: 'Unbreaking',
    maxLevel: 3,
    targets: ['pickaxe', 'axe', 'shovel', 'hoe', 'sword', 'armor', 'boots', 'bow', 'book'],
    weight: 4,
    description: 'Reduces durability loss on every use.',
  },
  fortune: {
    id: 'fortune',
    name: 'Fortune',
    maxLevel: 3,
    targets: ['pickaxe', 'shovel', 'hoe', 'book'],
    weight: 2,
    description: 'Chance for bonus drops when mining ores.',
  },
  sharpness: {
    id: 'sharpness',
    name: 'Sharpness',
    maxLevel: 5,
    targets: ['sword', 'axe', 'book'],
    conflicts: ['smite'],
    weight: 4,
    description: 'Increases melee damage against all targets.',
  },
  smite: {
    id: 'smite',
    name: 'Smite',
    maxLevel: 5,
    targets: ['sword', 'axe', 'book'],
    conflicts: ['sharpness'],
    weight: 3,
    description: 'Deals heavy extra damage to undead mobs.',
  },
  protection: {
    id: 'protection',
    name: 'Protection',
    maxLevel: 4,
    targets: ['armor', 'boots', 'book'],
    weight: 4,
    description: 'Reduces incoming damage from most sources.',
  },
  feather_falling: {
    id: 'feather_falling',
    name: 'Feather Falling',
    maxLevel: 4,
    targets: ['boots', 'book'],
    weight: 2,
    description: 'Significantly reduces fall damage.',
  },
  power: {
    id: 'power',
    name: 'Power',
    maxLevel: 5,
    targets: ['bow', 'book'],
    weight: 4,
    description: 'Increases arrow damage.',
  },
  flame: {
    id: 'flame',
    name: 'Flame',
    maxLevel: 1,
    targets: ['bow', 'book'],
    weight: 2,
    description: 'Ignites targets struck by arrows.',
  },
  knockback: {
    id: 'knockback',
    name: 'Knockback',
    maxLevel: 2,
    targets: ['sword', 'book'],
    weight: 2,
    description: 'Pushes enemies further away on hit.',
  },
};

export const ALL_ENCHANTMENT_IDS = Object.keys(ENCHANTMENT_DEFS) as EnchantmentId[];

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];

export function toRoman(n: number): string {
  return ROMAN[n] ?? String(n);
}

export function formatEnchantment(entry: EnchantmentEntry): string {
  const def = ENCHANTMENT_DEFS[entry.id];
  if (!def) return `${entry.id} ${entry.level}`;
  return def.maxLevel === 1 ? def.name : `${def.name} ${toRoman(entry.level)}`;
}

export function cloneSlotData(slot: InventorySlot): InventorySlot {
  if (!slot || slot.item === null || slot.count <= 0) {
    return { item: null, count: 0 };
  }
  const out: InventorySlot = { item: slot.item, count: slot.count };
  if (slot.durability !== undefined) out.durability = slot.durability;
  if (slot.maxDurability !== undefined) out.maxDurability = slot.maxDurability;
  if (slot.enchantments && slot.enchantments.length > 0) {
    out.enchantments = slot.enchantments.map((e) => ({ id: e.id, level: e.level }));
  }
  if (slot.priorWorkCost !== undefined && slot.priorWorkCost > 0) {
    out.priorWorkCost = slot.priorWorkCost;
  }
  if (slot.customName) out.customName = slot.customName;
  if (slot.bannerData) {
    out.bannerData = {
      baseColor: slot.bannerData.baseColor,
      layers: slot.bannerData.layers.map((l) => ({ ...l })),
    };
  }
  if (slot.mapData) out.mapData = { ...slot.mapData };
  return out;
}

export function getItemEnchantGroup(item: ItemId | null): EnchantTargetGroup | null {
  if (item === null) return null;
  if (item === 'enchanted_book') return 'book';
  if (item === 'hunter_bow' || item === 'crossbow') return 'bow';
  const def = getItemDef(item);
  if (!def) return null;
  if (def.toolCategory === 'pickaxe') return 'pickaxe';
  if (def.toolCategory === 'axe') return 'axe';
  if (def.toolCategory === 'shovel') return 'shovel';
  if (def.toolCategory === 'hoe') return 'hoe';
  if (def.toolCategory === 'sword' || def.toolCategory === 'trident' || def.toolCategory === 'mace') return 'sword';
  if (def.armorSlot === 'boots') return 'boots';
  if (def.armorSlot === 'helmet' || def.armorSlot === 'chestplate' || def.armorSlot === 'leggings') {
    return 'armor';
  }
  return null;
}

export function isItemEnchantable(item: ItemId | null): boolean {
  return getItemEnchantGroup(item) !== null;
}

export function canApplyEnchantment(item: ItemId | null, enchantId: EnchantmentId): boolean {
  const group = getItemEnchantGroup(item);
  if (!group) return false;
  if (group === 'book') return true;
  return ENCHANTMENT_DEFS[enchantId].targets.includes(group);
}

export function areEnchantmentsCompatible(a: EnchantmentId, b: EnchantmentId): boolean {
  if (a === b) return true;
  const defA = ENCHANTMENT_DEFS[a];
  const defB = ENCHANTMENT_DEFS[b];
  if (defA.conflicts?.includes(b)) return false;
  if (defB.conflicts?.includes(a)) return false;
  return true;
}

export function getEnchantLevel(slot: InventorySlot | null | undefined, id: EnchantmentId): number {
  if (!slot?.enchantments) return 0;
  const found = slot.enchantments.find((e) => e.id === id);
  return found ? found.level : 0;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates 3 deterministic Minecraft-style enchantment offers scaled by nearby Bookshelves (0..15).
 */
export function generateEnchantOffers(
  seed: number,
  bookshelfCount: number,
  item: ItemId | null
): EnchantOffer[] {
  const group = getItemEnchantGroup(item);
  if (!group) return [];
  const pool = ALL_ENCHANTMENT_IDS.filter((id) =>
    group === 'book' ? true : ENCHANTMENT_DEFS[id].targets.includes(group)
  );
  if (pool.length === 0) return [];

  const shelves = Math.max(0, Math.min(15, bookshelfCount));
  const rand = seededRand(seed * 73856093 + String(item).length * 19349663 + shelves * 83492791);
  const baseLevels = [
    Math.max(1, Math.min(8, 1 + Math.floor(shelves * 0.4) + Math.floor(rand() * 3))),
    Math.max(2, Math.min(18, 3 + Math.floor(shelves * 0.85) + Math.floor(rand() * 4))),
    Math.max(3, Math.min(30, 5 + Math.floor(shelves * 1.55) + Math.floor(rand() * 4))),
  ];

  const offers: EnchantOffer[] = [];
  for (let tier = 0; tier < 3; tier++) {
    const reqLevel = baseLevels[tier];
    const weightedPool: EnchantmentId[] = [];
    for (const id of pool) {
      const w = ENCHANTMENT_DEFS[id].weight;
      for (let i = 0; i < w; i++) weightedPool.push(id);
    }
    const primary = weightedPool[Math.floor(rand() * weightedPool.length)];
    const pDef = ENCHANTMENT_DEFS[primary];
    const frac = Math.min(1, reqLevel / 28);
    const level = Math.max(1, Math.min(pDef.maxLevel, Math.round(1 + frac * (pDef.maxLevel - 1))));

    const extraEnchants: EnchantmentEntry[] = [];
    if (tier >= 1 && rand() < (tier === 2 ? 0.55 : 0.25)) {
      const compatible = pool.filter(
        (cand) => cand !== primary && areEnchantmentsCompatible(primary, cand)
      );
      if (compatible.length > 0) {
        const extraId = compatible[Math.floor(rand() * compatible.length)];
        const eDef = ENCHANTMENT_DEFS[extraId];
        const eLevel = Math.max(
          1,
          Math.min(eDef.maxLevel, Math.ceil(frac * eDef.maxLevel * 0.85))
        );
        extraEnchants.push({ id: extraId, level: eLevel });
      }
    }

    offers.push({
      id: primary,
      level,
      extraEnchants: extraEnchants.length > 0 ? extraEnchants : undefined,
      xpLevelCost: reqLevel,
      lapisCost: tier + 1,
    });
  }
  return offers;
}

export function getRepairMaterialForItem(item: ItemId | null): ItemId | null {
  if (typeof item !== 'string') return null;
  if (item.startsWith('wooden_')) return 11; // BlockType.PLANKS
  if (item.startsWith('stone_')) return 12; // BlockType.COBBLESTONE
  if (item.startsWith('iron_')) return 'iron_ingot';
  if (item.startsWith('gold_')) return 'gold_ingot';
  if (item.startsWith('diamond_')) return 'diamond';
  if (item.startsWith('crystal_')) return 'rare_crystal';
  if (item.startsWith('leather_')) return 'leather';
  return null;
}

export interface AnvilResult {
  valid: boolean;
  output: InventorySlot;
  xpCost: number;
  rightConsumeCount: number;
  reason?: string;
}

export function computeAnvilResult(
  left: InventorySlot,
  right: InventorySlot,
  renameText: string
): AnvilResult {
  if (!left.item || left.count <= 0) {
    return {
      valid: false,
      output: { item: null, count: 0 },
      xpCost: 0,
      rightConsumeCount: 0,
      reason: 'Place an item in the left slot.',
    };
  }

  const trimmedName = renameText.trim().slice(0, 28);
  const currentName = left.customName ?? '';
  const isRenaming = trimmedName.length > 0 && trimmedName !== currentName;
  const baseWork = (left.priorWorkCost ?? 0);
  const result = cloneSlotData(left);
  let cost = 0;
  let rightConsume = 0;
  let modified = false;

  if (right.item && right.count > 0) {
    const repairMat = getRepairMaterialForItem(left.item);

    // Case 1: Repair with matching ingot/gem/plank/leather
    if (repairMat !== null && right.item === repairMat && left.maxDurability) {
      const curDur = left.durability ?? left.maxDurability;
      if (curDur >= left.maxDurability) {
        return {
          valid: false,
          output: { item: null, count: 0 },
          xpCost: 0,
          rightConsumeCount: 0,
          reason: 'Item is already at full durability.',
        };
      }
      const perUnit = Math.ceil(left.maxDurability * 0.25);
      const needed = Math.ceil((left.maxDurability - curDur) / perUnit);
      const used = Math.min(right.count, needed);
      result.durability = Math.min(left.maxDurability, curDur + used * perUnit);
      cost += used + baseWork;
      rightConsume = used;
      modified = true;
    }
    // Case 2: Combine matching item OR apply Enchanted Book
    else if (right.item === left.item || right.item === 'enchanted_book') {
      const sameItem = right.item === left.item;
      if (!sameItem && !isItemEnchantable(left.item)) {
        return {
          valid: false,
          output: { item: null, count: 0 },
          xpCost: 0,
          rightConsumeCount: 0,
          reason: 'This item cannot accept enchantments.',
        };
      }

      if (sameItem && left.maxDurability && right.maxDurability) {
        const lDur = left.durability ?? left.maxDurability;
        const rDur = right.durability ?? right.maxDurability;
        if (lDur < left.maxDurability) {
          const bonus = Math.floor(left.maxDurability * 0.12);
          result.durability = Math.min(left.maxDurability, lDur + rDur + bonus);
          cost += 2;
          modified = true;
        }
      }

      const incoming = right.enchantments ?? [];
      if (incoming.length > 0) {
        const merged: EnchantmentEntry[] = (result.enchantments ?? []).map((e) => ({ ...e }));
        let appliedAny = false;

        for (const inc of incoming) {
          if (!canApplyEnchantment(left.item, inc.id)) continue;
          const hasConflict = merged.some(
            (existing) => existing.id !== inc.id && !areEnchantmentsCompatible(existing.id, inc.id)
          );
          if (hasConflict) {
            cost += 1;
            continue;
          }
          const idx = merged.findIndex((e) => e.id === inc.id);
          const maxLvl = ENCHANTMENT_DEFS[inc.id].maxLevel;
          if (idx >= 0) {
            const cur = merged[idx].level;
            const next = cur === inc.level ? Math.min(maxLvl, cur + 1) : Math.max(cur, inc.level);
            if (next !== cur) {
              merged[idx].level = next;
              cost += next * 2;
              appliedAny = true;
            }
          } else {
            merged.push({ id: inc.id, level: Math.min(maxLvl, inc.level) });
            cost += Math.max(1, inc.level * 2);
            appliedAny = true;
          }
        }

        if (appliedAny) {
          result.enchantments = merged;
          modified = true;
        }
      }

      if (!modified) {
        return {
          valid: false,
          output: { item: null, count: 0 },
          xpCost: 0,
          rightConsumeCount: 0,
          reason: 'No compatible repairs or enchantments to combine.',
        };
      }
      cost += Math.max(baseWork, right.priorWorkCost ?? 0);
      rightConsume = 1;
    } else {
      return {
        valid: false,
        output: { item: null, count: 0 },
        xpCost: 0,
        rightConsumeCount: 0,
        reason: 'Incompatible combination.',
      };
    }
  }

  if (isRenaming) {
    result.customName = trimmedName;
    cost += 1;
    modified = true;
  }

  if (!modified) {
    return {
      valid: false,
      output: { item: null, count: 0 },
      xpCost: 0,
      rightConsumeCount: 0,
      reason: 'Add a material, matching item, Enchanted Book, or new name.',
    };
  }

  // Update prior work penalty cleanly (capped to stay fair & usable in Survival)
  result.priorWorkCost = Math.min(15, baseWork === 0 ? 1 : baseWork * 2 + 1);
  return {
    valid: true,
    output: result,
    xpCost: Math.max(1, Math.min(39, cost)),
    rightConsumeCount: rightConsume,
  };
}

export interface GrindstoneResult {
  valid: boolean;
  output: InventorySlot;
  xpRefund: number;
  reason?: string;
}

export function computeGrindstoneResult(top: InventorySlot, bottom: InventorySlot): GrindstoneResult {
  const hasTop = Boolean(top.item && top.count > 0);
  const hasBottom = Boolean(bottom.item && bottom.count > 0);
  if (!hasTop && !hasBottom) {
    return {
      valid: false,
      output: { item: null, count: 0 },
      xpRefund: 0,
      reason: 'Place an enchanted or damaged item to grind.',
    };
  }

  // Combine two matching durable items (+5% bonus durability, strip enchantments)
  if (hasTop && hasBottom) {
    if (top.item !== bottom.item || !top.maxDurability || !bottom.maxDurability) {
      return {
        valid: false,
        output: { item: null, count: 0 },
        xpRefund: 0,
        reason: 'To combine, both slots must hold the same durable item.',
      };
    }
    const d1 = top.durability ?? top.maxDurability;
    const d2 = bottom.durability ?? bottom.maxDurability;
    const bonus = Math.floor(top.maxDurability * 0.05);
    const mergedDur = Math.min(top.maxDurability, d1 + d2 + bonus);
    const totalLevels =
      (top.enchantments ?? []).reduce((s, e) => s + e.level, 0) +
      (bottom.enchantments ?? []).reduce((s, e) => s + e.level, 0);
    return {
      valid: true,
      output: {
        item: top.item,
        count: 1,
        durability: mergedDur,
        maxDurability: top.maxDurability,
        ...(top.customName ? { customName: top.customName } : {}),
      },
      xpRefund: totalLevels * 12,
    };
  }

  // Single item: strip enchantments and refund XP
  const single = hasTop ? top : bottom;
  if (!single.enchantments || single.enchantments.length === 0) {
    return {
      valid: false,
      output: { item: null, count: 0 },
      xpRefund: 0,
      reason: 'Item has no enchantments to remove.',
    };
  }

  const totalLevels = single.enchantments.reduce((s, e) => s + e.level, 0);
  const out = cloneSlotData(single);
  delete out.enchantments;
  delete out.priorWorkCost;
  if (out.item === 'enchanted_book') {
    out.item = 'leather';
  }
  return {
    valid: true,
    output: out,
    xpRefund: totalLevels * 15,
  };
}

// ---------- Live Gameplay Multipliers ----------

export function getEfficiencyMultiplier(slot: InventorySlot | null | undefined): number {
  const lvl = getEnchantLevel(slot, 'efficiency');
  return lvl > 0 ? 1 + lvl * 0.35 : 1.0;
}

export function shouldConsumeDurability(slot: InventorySlot | null | undefined): boolean {
  const lvl = getEnchantLevel(slot, 'unbreaking');
  if (lvl <= 0) return true;
  return Math.random() < 1 / (lvl + 1);
}

export function getFortuneBonusDrops(slot: InventorySlot | null | undefined): number {
  const lvl = getEnchantLevel(slot, 'fortune');
  if (lvl <= 0) return 0;
  return Math.random() < 0.35 + lvl * 0.12 ? 1 + Math.floor(Math.random() * lvl) : 0;
}

export function getMeleeEnchantBonus(
  slot: InventorySlot | null | undefined,
  isUndead: boolean
): number {
  const sharp = getEnchantLevel(slot, 'sharpness');
  const smite = getEnchantLevel(slot, 'smite');
  let bonus = 0;
  if (sharp > 0) bonus += 1 + (sharp - 1) * 0.75;
  if (smite > 0 && isUndead) bonus += smite * 1.5;
  return bonus;
}

export function getKnockbackBonus(slot: InventorySlot | null | undefined): number {
  return getEnchantLevel(slot, 'knockback') * 2.5;
}

export function getProtectionReduction(equipment: EquipmentState): number {
  const pieces = [
    equipment.helmet,
    equipment.chestplate,
    equipment.leggings,
    equipment.boots,
  ];
  const totalLevels = pieces.reduce((sum, s) => sum + getEnchantLevel(s, 'protection'), 0);
  // Up to 56% extra mitigation from full Protection IV armor
  return Math.min(0.56, totalLevels * 0.035);
}

export function getFeatherFallingReduction(equipment: EquipmentState): number {
  const lvl = getEnchantLevel(equipment.boots, 'feather_falling');
  return Math.min(0.6, lvl * 0.15);
}

export function getPowerBowBonus(slot: InventorySlot | null | undefined): number {
  const lvl = getEnchantLevel(slot, 'power');
  return lvl > 0 ? lvl * 1.4 : 0;
}

export function hasFlameBow(slot: InventorySlot | null | undefined): boolean {
  return getEnchantLevel(slot, 'flame') > 0;
}
