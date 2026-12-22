import {
  ArmorSlotType,
  BlockType,
  ItemCategory,
  ItemId,
  ItemRarity,
  PotionEffectType,
  SpecialActionType,
  ToolCategory,
} from '../types';

export interface ItemDefinition {
  id: ItemId;
  name: string;
  category: ItemCategory;
  rarity: ItemRarity;
  description: string;
  isBlock: boolean;
  blockType?: BlockType;
  maxStack: number;
  // Tool & Weapon progression (Wood=1, Stone=2, Iron=3, Gold=4, Diamond=5, Crystal=6)
  tier?: number;
  toolCategory?: ToolCategory;
  miningMultiplier?: number;
  attackDamage?: number;
  maxDurability?: number;
  // Armour
  armorSlot?: ArmorSlotType;
  armorDefense?: number;
  // Consumables & Effects
  foodHunger?: number;
  foodHealth?: number;
  potionEffect?: PotionEffectType;
  potionDuration?: number;
  // Furnace fuel duration in seconds
  fuelSeconds?: number;
  // Special functional item action
  specialAction?: SpecialActionType;
  spawnSpecies?: string;
  // Visual icon color hints for procedural renderer
  iconPrimary?: string;
  iconAccent?: string;
}

interface TierSpec {
  key: string;
  label: string;
  tier: number;
  rarity: ItemRarity;
  mineMult: number;
  swordDmg: number;
  axeDmg: number;
  durability: number;
  armorMult: number;
  primary: string;
  accent: string;
}

const PROGRESSION_TIERS: TierSpec[] = [
  {
    key: 'wooden',
    label: 'Wood',
    tier: 1,
    rarity: 'common',
    mineMult: 2.2,
    swordDmg: 5,
    axeDmg: 4,
    durability: 60,
    armorMult: 1,
    primary: '#b88649',
    accent: '#7c5328',
  },
  {
    key: 'stone',
    label: 'Stone',
    tier: 2,
    rarity: 'common',
    mineMult: 3.6,
    swordDmg: 7,
    axeDmg: 6,
    durability: 132,
    armorMult: 1.5,
    primary: '#94a3b8',
    accent: '#64748b',
  },
  {
    key: 'iron',
    label: 'Iron',
    tier: 3,
    rarity: 'uncommon',
    mineMult: 5.2,
    swordDmg: 9,
    axeDmg: 8,
    durability: 250,
    armorMult: 2.2,
    primary: '#e2e8f0',
    accent: '#94a3b8',
  },
  {
    key: 'gold',
    label: 'Gold',
    tier: 4,
    rarity: 'rare',
    mineMult: 7.4,
    swordDmg: 8,
    axeDmg: 7,
    durability: 95,
    armorMult: 1.8,
    primary: '#facc15',
    accent: '#ca8a04',
  },
  {
    key: 'diamond',
    label: 'Diamond',
    tier: 5,
    rarity: 'epic',
    mineMult: 8.5,
    swordDmg: 12,
    axeDmg: 10,
    durability: 640,
    armorMult: 3.1,
    primary: '#38bdf8',
    accent: '#0284c7',
  },
  {
    key: 'crystal',
    label: 'Rare Crystal',
    tier: 6,
    rarity: 'legendary',
    mineMult: 11.5,
    swordDmg: 16,
    axeDmg: 13,
    durability: 1200,
    armorMult: 4.0,
    primary: '#c084fc',
    accent: '#7e22ce',
  },
];

export function buildGearItems(): Record<string, ItemDefinition> {
  const map: Record<string, ItemDefinition> = {};

  // Generate full 6-tier Tools & Swords: Wood -> Stone -> Iron -> Gold -> Diamond -> Rare Crystal
  for (const t of PROGRESSION_TIERS) {
    map[`${t.key}_pickaxe`] = {
      id: `${t.key}_pickaxe`,
      name: `${t.label} Pickaxe`,
      category: 'tools',
      rarity: t.rarity,
      description: `Tier ${t.tier} pickaxe (${t.mineMult}x speed, ${t.durability} durability). Mines stone & tier-${t.tier} ores.`,
      isBlock: false,
      maxStack: 1,
      tier: t.tier,
      toolCategory: 'pickaxe',
      miningMultiplier: t.mineMult,
      attackDamage: Math.max(3, Math.floor(t.swordDmg * 0.55)),
      maxDurability: t.durability,
      iconPrimary: t.primary,
      iconAccent: t.accent,
    };

    map[`${t.key}_axe`] = {
      id: `${t.key}_axe`,
      name: `${t.label} Axe`,
      category: 'tools',
      rarity: t.rarity,
      description: `Tier ${t.tier} axe for rapid timber harvesting and heavy chops.`,
      isBlock: false,
      maxStack: 1,
      tier: t.tier,
      toolCategory: 'axe',
      miningMultiplier: t.mineMult,
      attackDamage: t.axeDmg,
      maxDurability: t.durability,
      iconPrimary: t.primary,
      iconAccent: t.accent,
    };

    map[`${t.key}_shovel`] = {
      id: `${t.key}_shovel`,
      name: `${t.label} Shovel`,
      category: 'tools',
      rarity: t.rarity,
      description: `Tier ${t.tier} shovel for fast excavation of dirt, sand, clay, and snow.`,
      isBlock: false,
      maxStack: 1,
      tier: t.tier,
      toolCategory: 'shovel',
      miningMultiplier: t.mineMult * 1.1,
      attackDamage: 3,
      maxDurability: t.durability,
      iconPrimary: t.primary,
      iconAccent: t.accent,
    };

    map[`${t.key}_hoe`] = {
      id: `${t.key}_hoe`,
      name: `${t.label} Hoe`,
      category: 'tools',
      rarity: t.rarity,
      description: `Tier ${t.tier} hoe (${t.mineMult}x speed, ${t.durability} durability). Quickly harvests leaves, crops, pumpkins, melons, and foliage.`,
      isBlock: false,
      maxStack: 1,
      tier: t.tier,
      toolCategory: 'hoe',
      miningMultiplier: t.mineMult,
      attackDamage: Math.max(2, Math.floor(t.swordDmg * 0.4)),
      maxDurability: t.durability,
      iconPrimary: t.primary,
      iconAccent: t.accent,
    };

    map[`${t.key}_sword`] = {
      id: `${t.key}_sword`,
      name: `${t.label} Sword`,
      category: 'weapons',
      rarity: t.rarity,
      description: `Tier ${t.tier} melee blade dealing ${t.swordDmg} combat damage.`,
      isBlock: false,
      maxStack: 1,
      tier: t.tier,
      toolCategory: 'sword',
      miningMultiplier: 1.4,
      attackDamage: t.swordDmg,
      maxDurability: t.durability,
      iconPrimary: t.primary,
      iconAccent: t.accent,
    };
  }

  // Additional Functional Tools
  map.shears = {
    id: 'shears',
    name: 'Iron Shears',
    category: 'tools',
    rarity: 'uncommon',
    description: 'Quickly trims leaves and wool blocks cleanly.',
    isBlock: false,
    maxStack: 1,
    tier: 3,
    toolCategory: 'shears',
    miningMultiplier: 5.0,
    attackDamage: 2,
    maxDurability: 200,
    iconPrimary: '#e2e8f0',
    iconAccent: '#64748b',
  };

  map.water_bucket = {
    id: 'water_bucket',
    name: 'Water Bucket',
    category: 'tools',
    rarity: 'uncommon',
    description: 'Use on any block face to pour a water source block.',
    isBlock: false,
    maxStack: 1,
    specialAction: 'water_bucket',
    iconPrimary: '#94a3b8',
    iconAccent: '#38bdf8',
  };

  map.flint_and_steel = {
    id: 'flint_and_steel',
    name: 'Flint & Steel',
    category: 'tools',
    rarity: 'uncommon',
    description: 'Ignites a bright campfire block wherever you aim.',
    isBlock: false,
    maxStack: 1,
    maxDurability: 64,
    specialAction: 'flint_steel',
    iconPrimary: '#cbd5e1',
    iconAccent: '#f97316',
  };

  map.compass = {
    id: 'compass',
    name: 'Explorer Compass',
    category: 'tools',
    rarity: 'uncommon',
    description: 'Displays your exact cardinal heading on the HUD while carried.',
    isBlock: false,
    maxStack: 1,
    iconPrimary: '#94a3b8',
    iconAccent: '#ef4444',
  };

  map.clock = {
    id: 'clock',
    name: 'Solar Clock',
    category: 'tools',
    rarity: 'uncommon',
    description: 'Tracks exact sun and moon phases even deep underground.',
    isBlock: false,
    maxStack: 1,
    iconPrimary: '#facc15',
    iconAccent: '#38bdf8',
  };

  // Ranged & Combat Weapons
  map.hunter_bow = {
    id: 'hunter_bow',
    name: 'Hunter Bow',
    category: 'weapons',
    rarity: 'uncommon',
    description: 'Right-click / Place to fire a high-velocity arrow (consumes Arrows).',
    isBlock: false,
    maxStack: 1,
    attackDamage: 10,
    maxDurability: 220,
    specialAction: 'bow_shot',
    iconPrimary: '#a16207',
    iconAccent: '#e2e8f0',
  };

  map.arrow = {
    id: 'arrow',
    name: 'Arrow',
    category: 'weapons',
    rarity: 'common',
    description: 'Ammunition for the Hunter Bow.',
    isBlock: false,
    maxStack: 64,
    iconPrimary: '#cbd5e1',
    iconAccent: '#7c5328',
  };

  map.iron_spear = {
    id: 'iron_spear',
    name: 'Iron Spear',
    category: 'weapons',
    rarity: 'rare',
    description: 'Long-reach polearm dealing 11 melee damage.',
    isBlock: false,
    maxStack: 1,
    tier: 3,
    toolCategory: 'sword',
    attackDamage: 11,
    maxDurability: 240,
    iconPrimary: '#cbd5e1',
    iconAccent: '#7c5328',
  };

  map.blast_bomb = {
    id: 'blast_bomb',
    name: 'Blast Charge',
    category: 'weapons',
    rarity: 'rare',
    description: 'Throw to detonate a 2-block radius excavation blast on impact.',
    isBlock: false,
    maxStack: 16,
    specialAction: 'bomb_throw',
    iconPrimary: '#334155',
    iconAccent: '#f97316',
  };

  // 6-Tier Armour Sets (Leather, Chain, Iron, Gold, Diamond, Rare Crystal)
  const armorTiers: Array<{
    key: string;
    label: string;
    rarity: ItemRarity;
    dur: number;
    def: [number, number, number, number]; // helmet, chest, legs, boots
    primary: string;
    accent: string;
  }> = [
    { key: 'leather', label: 'Leather', rarity: 'common', dur: 90, def: [1, 3, 2, 1], primary: '#a16207', accent: '#713f12' },
    { key: 'chain', label: 'Chain', rarity: 'uncommon', dur: 160, def: [2, 4, 3, 1], primary: '#94a3b8', accent: '#475569' },
    { key: 'iron', label: 'Iron', rarity: 'uncommon', dur: 240, def: [2, 6, 5, 2], primary: '#e2e8f0', accent: '#94a3b8' },
    { key: 'gold', label: 'Gold', rarity: 'rare', dur: 110, def: [2, 5, 3, 1], primary: '#facc15', accent: '#ca8a04' },
    { key: 'diamond', label: 'Diamond', rarity: 'epic', dur: 450, def: [3, 8, 6, 3], primary: '#38bdf8', accent: '#0369a1' },
    { key: 'crystal', label: 'Crystal', rarity: 'legendary', dur: 820, def: [4, 9, 7, 4], primary: '#c084fc', accent: '#6b21a8' },
  ];

  const armorParts: Array<{ slot: ArmorSlotType; suffix: string; label: string; idx: number }> = [
    { slot: 'helmet', suffix: 'helmet', label: 'Helmet', idx: 0 },
    { slot: 'chestplate', suffix: 'chestplate', label: 'Chestplate', idx: 1 },
    { slot: 'leggings', suffix: 'leggings', label: 'Leggings', idx: 2 },
    { slot: 'boots', suffix: 'boots', label: 'Boots', idx: 3 },
  ];

  for (const a of armorTiers) {
    for (const part of armorParts) {
      const defense = a.def[part.idx];
      map[`${a.key}_${part.suffix}`] = {
        id: `${a.key}_${part.suffix}`,
        name: `${a.label} ${part.label}`,
        category: 'armour',
        rarity: a.rarity,
        description: `Equip in ${part.label} slot for +${defense} armour defense.`,
        isBlock: false,
        maxStack: 1,
        armorSlot: part.slot,
        armorDefense: defense,
        maxDurability: a.dur,
        iconPrimary: a.primary,
        iconAccent: a.accent,
      };
    }
  }

  map.battle_shield = {
    id: 'battle_shield',
    name: 'Reinforced Shield',
    category: 'armour',
    rarity: 'uncommon',
    description: 'Equip in Shield slot for +4 defense against hostile melee strikes.',
    isBlock: false,
    maxStack: 1,
    armorSlot: 'shield',
    armorDefense: 4,
    maxDurability: 320,
    iconPrimary: '#a16207',
    iconAccent: '#cbd5e1',
  };

  // Transportation & Special Functional Items
  map.glider_wings = {
    id: 'glider_wings',
    name: 'Sky Glider Wings',
    category: 'transport',
    rarity: 'epic',
    description: 'Equip in Chestplate slot or hold and press Jump mid-air to glide smoothly.',
    isBlock: false,
    maxStack: 1,
    armorSlot: 'chestplate',
    armorDefense: 2,
    maxDurability: 400,
    specialAction: 'glider_cloak',
    iconPrimary: '#64748b',
    iconAccent: '#38bdf8',
  };

  map.swift_boat = {
    id: 'swift_boat',
    name: 'Oak Skiff',
    category: 'transport',
    rarity: 'uncommon',
    description: 'Use while in or near water for a burst of rapid water traversal.',
    isBlock: false,
    maxStack: 1,
    specialAction: 'boat_dash',
    iconPrimary: '#b88649',
    iconAccent: '#7c5328',
  };

  map.ender_pearl = {
    id: 'ender_pearl',
    name: 'Ender Pearl',
    category: 'special',
    rarity: 'rare',
    description: 'Dropped by Endermen. Use to teleport forward up to 18 blocks, or craft Eyes of Ender.',
    isBlock: false,
    maxStack: 16,
    specialAction: 'ender_pearl',
    iconPrimary: '#0f766e',
    iconAccent: '#5eead4',
  };

  map.firework_rocket = {
    id: 'firework_rocket',
    name: 'Skyrocket Boost',
    category: 'special',
    rarity: 'rare',
    description: 'Use to launch upward and forward—pairs with Sky Glider Wings!',
    isBlock: false,
    maxStack: 64,
    specialAction: 'firework_boost',
    iconPrimary: '#ef4444',
    iconAccent: '#fde047',
  };

  map.totem_undying = {
    id: 'totem_undying',
    name: 'Totem of Renewal',
    category: 'special',
    rarity: 'legendary',
    description: 'Keep in your hotbar or shield slot to automatically cheat death once.',
    isBlock: false,
    maxStack: 1,
    armorSlot: 'shield',
    armorDefense: 2,
    specialAction: 'totem',
    iconPrimary: '#facc15',
    iconAccent: '#4ade80',
  };

  map.volcanic_igniter = {
    id: 'volcanic_igniter',
    name: 'Volcanic Igniter',
    category: 'special',
    rarity: 'rare',
    description: 'Strike inside a closed rectangular Obsidian frame to ignite a portal to the Inferno dimension.',
    isBlock: false,
    maxStack: 1,
    maxDurability: 48,
    specialAction: 'ignite_portal',
    iconPrimary: '#f97316',
    iconAccent: '#a855f7',
  };

  map.eye_of_ender = {
    id: 'eye_of_ender',
    name: 'Eye of Ender',
    category: 'special',
    rarity: 'epic',
    description: 'Throw to locate the nearest Stronghold End Portal, or place into empty End Portal Frames.',
    isBlock: false,
    maxStack: 16,
    specialAction: 'eye_of_ender',
    iconPrimary: '#0d9488',
    iconAccent: '#a855f7',
  };

  return map;
}
