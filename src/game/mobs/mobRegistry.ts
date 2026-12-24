import { BiomeType, BlockType, GraphicsQuality, ItemId } from '../types';

export type MobSpeciesId =
  // Passive & Neutral Animals (Stage 1 — 12 flagship species)
  | 'cow'
  | 'sheep'
  | 'pig'
  | 'chicken'
  | 'horse'
  | 'wolf'
  | 'fox'
  | 'rabbit'
  | 'polar_bear'
  | 'panda'
  | 'goat'
  | 'cat'
  // Zombie Family
  | 'undead_zombie'
  | 'zombie' // legacy alias -> Zombie
  | 'baby_zombie'
  | 'husk'
  | 'drowned'
  | 'zombie_villager'
  | 'baby_zombie_villager'
  // Skeleton Family
  | 'skeleton'
  | 'stray'
  | 'bogged'
  | 'wither_skeleton'
  // Spider Family
  | 'spider'
  | 'cave_spider'
  | 'crawler' // legacy alias -> Cave Spider
  | 'spider_jockey'
  // Creeper Family
  | 'creeper'
  | 'charged_creeper'
  // Slime Family
  | 'slime_large'
  | 'slime_medium'
  | 'slime_small'
  // Magma Cube Family
  | 'magma_cube_large'
  | 'magma_cube_medium'
  | 'magma_cube_small'
  // Biome Wildlife Expansion (16-Biome Overworld)
  | 'camel'
  | 'zebra'
  | 'deer'
  | 'grizzly_bear'
  | 'jungle_bird'
  | 'snow_owl'
  | 'ocelot'
  | 'swamp_frog'
  | 'crab'
  | 'cinder_hound'
  // Inferno Dimension Original Creatures (7 bespoke species)
  | 'cinder_strider'
  | 'ash_wraith'
  | 'ember_stalker'
  | 'sulfur_hopper'
  | 'crimson_crawler'
  | 'abyssal_ray'
  | 'frostbound_warden'
  // Approved BLOCKVERSE Inferno Ecosystem Roster (11 new + MAGMA & SKELETON above = 13 total)
  | 'flarex'
  | 'varkun'
  | 'kumbaron'
  | 'kratos'
  | 'ghast'
  | 'boarox'
  | 'ashwalker'
  | 'gravemaw'
  | 'endermen'
  | 'meglarox'
  | 'dracula'
  | 'blaze';

export type MobDisposition = 'passive' | 'neutral' | 'hostile';
export type MobBodyArchetype =
  | 'quadruped'
  | 'horse'
  | 'chicken'
  | 'rabbit'
  | 'fox'
  | 'wolf'
  | 'cat'
  | 'polar_bear'
  | 'panda'
  | 'goat'
  | 'biped_zombie'
  | 'biped_villager'
  | 'biped_skeleton'
  | 'spider'
  | 'creeper'
  | 'slime'
  | 'magma_cube'
  | 'cinder_strider'
  | 'ash_wraith'
  | 'ember_stalker'
  | 'sulfur_hopper'
  | 'crimson_crawler'
  | 'abyssal_ray'
  | 'frostbound_warden'
  | 'flarex'
  | 'varkun'
  | 'kumbaron'
  | 'kratos'
  | 'ghast'
  | 'boarox'
  | 'ashwalker'
  | 'gravemaw'
  | 'endermen'
  | 'meglarox'
  | 'dracula'
  | 'blaze';

export type MobSoundVoice =
  | 'cow'
  | 'sheep'
  | 'pig'
  | 'chicken'
  | 'horse'
  | 'wolf'
  | 'cat'
  | 'fox'
  | 'rabbit'
  | 'polar_bear'
  | 'panda'
  | 'goat'
  | 'screaming_goat'
  | 'zombie'
  | 'husk'
  | 'drowned'
  | 'skeleton'
  | 'spider'
  | 'creeper_hiss'
  | 'creeper_explode'
  | 'slime'
  | 'magma_cube'
  | 'tame'
  | 'shear'
  | 'egg'
  | 'cinder_strider'
  | 'ash_wraith'
  | 'ember_stalker'
  | 'sulfur_hopper'
  | 'crimson_crawler'
  | 'abyssal_ray'
  | 'frostbound_warden'
  | 'flarex'
  | 'varkun'
  | 'kumbaron'
  | 'kratos'
  | 'ghast'
  | 'boarox'
  | 'ashwalker'
  | 'gravemaw'
  | 'endermen'
  | 'meglarox'
  | 'dracula'
  | 'blaze';

export type SheepWoolColor =
  | 'white'
  | 'light_gray'
  | 'gray'
  | 'black'
  | 'brown'
  | 'red'
  | 'orange'
  | 'yellow'
  | 'lime'
  | 'green'
  | 'cyan'
  | 'light_blue'
  | 'blue'
  | 'purple'
  | 'magenta'
  | 'pink';

export type WolfCoatVariant =
  | 'pale'
  | 'woods'
  | 'ashen'
  | 'black'
  | 'chestnut'
  | 'rusty'
  | 'spotted'
  | 'striped'
  | 'snowy';

export type CatCoatVariant =
  | 'tabby'
  | 'tuxedo'
  | 'red'
  | 'siamese'
  | 'british_shorthair'
  | 'calico'
  | 'persian'
  | 'ragdoll'
  | 'white'
  | 'jellie'
  | 'black';

export type HorseCoatVariant =
  | 'white'
  | 'creamy'
  | 'chestnut'
  | 'brown'
  | 'black'
  | 'gray'
  | 'dark_brown';

export type HorseMarkVariant =
  | 'none'
  | 'white_socks'
  | 'white_field'
  | 'white_dots'
  | 'black_dots';

export type RabbitCoatVariant =
  | 'brown'
  | 'white'
  | 'black'
  | 'black_and_white'
  | 'gold'
  | 'salt_and_pepper';

export type PandaPersonality =
  | 'normal'
  | 'lazy'
  | 'worried'
  | 'playful'
  | 'aggressive'
  | 'brown'
  | 'weak';

export type FoxCoatVariant = 'red' | 'snow';
export type GoatVariant = 'normal' | 'screaming';

export const SHEEP_WOOL_HEX: Record<SheepWoolColor, string> = {
  white: '#eef2f6',
  light_gray: '#9ea5ae',
  gray: '#4b5563',
  black: '#1f232a',
  brown: '#724c2e',
  red: '#b92b27',
  orange: '#ea7820',
  yellow: '#ecd039',
  lime: '#7bc628',
  green: '#4b7325',
  cyan: '#1f8a96',
  light_blue: '#5cb3e5',
  blue: '#2d4ba6',
  purple: '#7b34b0',
  magenta: '#c149b3',
  pink: '#ec8bb1',
};

export const WOLF_BIOME_COATS: Record<BiomeType, WolfCoatVariant[]> = {
  Plains: ['pale', 'woods', 'spotted'],
  Forest: ['woods', 'chestnut', 'black', 'rusty'],
  'Dense Forest': ['black', 'chestnut', 'woods'],
  Desert: ['striped', 'spotted'],
  'Snowy Plains': ['snowy', 'pale', 'ashen'],
  'Snowy Mountains': ['snowy', 'ashen'],
  Jungle: ['rusty', 'spotted', 'black'],
  Swamp: ['woods', 'black', 'chestnut'],
  Savanna: ['spotted', 'striped', 'rusty'],
  Taiga: ['ashen', 'chestnut', 'black', 'pale'],
  Ocean: ['pale', 'ashen'],
  'Deep Ocean': ['ashen', 'pale'],
  Beach: ['pale', 'spotted'],
  River: ['pale', 'rusty'],
  Mountains: ['ashen', 'black', 'woods'],
  Volcano: ['black', 'ashen', 'rusty'],
  'Lava Fields': ['black', 'ashen', 'rusty'],
  'Ashen Wastes': ['ashen', 'black'],
  'Ember Forest': ['rusty', 'black', 'chestnut'],
  'Obsidian Highlands': ['black', 'ashen'],
  'Sulfur Marshes': ['ashen', 'striped'],
  'Crimson Caverns': ['rusty', 'black'],
  'Infernal Ocean': ['ashen', 'black'],
  'Frozen Inferno': ['snowy', 'ashen'],
  'Void Expanse': ['black', 'ashen'],
  'The End': ['black', 'ashen'],
};

export const ALL_WOLF_COATS: WolfCoatVariant[] = [
  'pale',
  'woods',
  'ashen',
  'black',
  'chestnut',
  'rusty',
  'spotted',
  'striped',
  'snowy',
];

export const ALL_CAT_COATS: CatCoatVariant[] = [
  'tabby',
  'tuxedo',
  'red',
  'siamese',
  'british_shorthair',
  'calico',
  'persian',
  'ragdoll',
  'white',
  'jellie',
  'black',
];

export const ALL_HORSE_COATS: HorseCoatVariant[] = [
  'white',
  'creamy',
  'chestnut',
  'brown',
  'black',
  'gray',
  'dark_brown',
];

export const ALL_HORSE_MARKS: HorseMarkVariant[] = [
  'none',
  'white_socks',
  'white_field',
  'white_dots',
  'black_dots',
];

export const ALL_RABBIT_COATS: RabbitCoatVariant[] = [
  'brown',
  'white',
  'black',
  'black_and_white',
  'gold',
  'salt_and_pepper',
];

export const ALL_PANDA_PERSONALITIES: PandaPersonality[] = [
  'normal',
  'lazy',
  'worried',
  'playful',
  'aggressive',
  'brown',
  'weak',
];

export interface MobDropEntry {
  item: ItemId;
  min: number;
  max: number;
  chance?: number; // default 1.0
}

export interface MobProfile {
  id: MobSpeciesId;
  displayName: string; // Used in HUD & death attribution (e.g. "Spider", "Skeleton", "Charged Creeper")
  family:
    | 'livestock'
    | 'equine'
    | 'canine'
    | 'feline'
    | 'wildlife'
    | 'zombie'
    | 'skeleton'
    | 'spider'
    | 'creeper'
    | 'slime'
    | 'magma_cube'
    | 'inferno';
  disposition: MobDisposition;
  archetype: MobBodyArchetype;
  maxHp: number;
  hpRange?: [number, number]; // e.g., Horse 15..30
  walkSpeed: number; // blocks/sec
  chaseSpeed: number; // blocks/sec
  attackDamage: number;
  attackRange: number;
  detectRange: number;
  radius: number;
  height: number;
  babyScale?: number;
  isBabyByDefault?: boolean;
  /** Spawn rules */
  biomes: BiomeType[];
  spawnWeight: number;
  spawnTime: 'day' | 'night' | 'any';
  aquatic?: boolean;
  naturalSpawn?: boolean;
  /** Bedrock 1.21 behavior flags */
  burnsInSunlight?: boolean;
  climbsWalls?: boolean;
  hops?: boolean;
  hopInterval?: number;
  hopHeight?: number;
  slowFall?: boolean;
  nocturnal?: boolean;
  fleesPlayer?: boolean;
  fleeCats?: boolean;
  tameItems?: ItemId[];
  breedItems?: ItemId[];
  temptItems?: ItemId[];
  shearable?: boolean;
  rideable?: boolean;
  laysEggs?: boolean;
  ramming?: boolean;
  rangedAttack?: {
    arrowEffect: 'none' | 'slowness' | 'poison' | 'firebolt' | 'fireball' | 'poison_spit';
    preferredDist: number;
    cooldown: number;
    projectileSpeed?: number;
  };
  flies?: boolean;
  flyHeight?: number;
  lavaWalker?: boolean;
  teleports?: boolean;
  stareAggro?: boolean;
  socialGroup?: boolean;
  goldNeutral?: boolean;
  barterable?: boolean;
  charges?: boolean;
  bossRare?: boolean;
  explodeFuse?: {
    fuseSeconds: number;
    triggerDist: number;
    cancelDist: number;
    blastRadius: number;
    blastDamage: number;
    charged?: boolean;
  };
  splitOnDeath?: {
    childSpecies: MobSpeciesId;
    minCount: number;
    maxCount: number;
  };
  huntsPrey?: MobSpeciesId[];
  attackEffect?: 'hunger' | 'poison' | 'wither' | 'fire';
  fireImmune?: boolean;
  slimeTier?: 1 | 2 | 3; // 1=small, 2=medium, 3=large
  soundVoice: MobSoundVoice;
  xpReward: number;
  drops: MobDropEntry[];
  /** Spawn egg visual colors */
  eggPrimary: string;
  eggAccent: string;
  eggDescription: string;
}

/**
 * Adaptive mobile entity limits by Graphics Quality (Decision 4)
 */
export function getAdaptiveMobCap(quality: GraphicsQuality): {
  total: number;
  passive: number;
  hostile: number;
} {
  if (quality === 'low') return { total: 16, passive: 9, hostile: 7 };
  if (quality === 'ultra') return { total: 38, passive: 22, hostile: 16 };
  if (quality === 'high') return { total: 32, passive: 18, hostile: 14 };
  return { total: 24, passive: 14, hostile: 10 };
}

export const MOB_PROFILES: Record<MobSpeciesId, MobProfile> = {
  // =========================================================================
  // PASSIVE & NEUTRAL ANIMALS (12 FLAGSHIP SPECIES — BEDROCK 1.21)
  // =========================================================================
  cow: {
    id: 'cow',
    displayName: 'Cow',
    family: 'livestock',
    disposition: 'passive',
    archetype: 'quadruped',
    maxHp: 10,
    walkSpeed: 1.5,
    chaseSpeed: 3.1,
    attackDamage: 0,
    attackRange: 0,
    detectRange: 10,
    radius: 0.48,
    height: 1.38,
    babyScale: 0.52,
    biomes: ['Plains', 'Forest', 'Savanna', 'River'],
    spawnWeight: 10,
    spawnTime: 'day',
    naturalSpawn: true,
    breedItems: ['bread', 'apple', 'melon_slice'],
    temptItems: ['bread', 'apple'],
    soundVoice: 'cow',
    xpReward: 3,
    drops: [
      { item: 'raw_meat', min: 1, max: 3 },
      { item: 'leather', min: 0, max: 2 },
    ],
    eggPrimary: '#4a3525',
    eggAccent: '#d6d2c8',
    eggDescription: 'Spawns a grazing Bedrock Cow (breed with Bread or Apple).',
  },
  sheep: {
    id: 'sheep',
    displayName: 'Sheep',
    family: 'livestock',
    disposition: 'passive',
    archetype: 'quadruped',
    maxHp: 8,
    walkSpeed: 1.55,
    chaseSpeed: 3.0,
    attackDamage: 0,
    attackRange: 0,
    detectRange: 10,
    radius: 0.46,
    height: 1.28,
    babyScale: 0.52,
    biomes: ['Plains', 'Forest', 'Mountains', 'Taiga', 'Savanna'],
    spawnWeight: 12,
    spawnTime: 'day',
    naturalSpawn: true,
    shearable: true,
    breedItems: ['bread', 'apple', 'melon_slice'],
    temptItems: ['bread', 'apple'],
    soundVoice: 'sheep',
    xpReward: 3,
    drops: [
      { item: 'raw_meat', min: 1, max: 2 },
      { item: BlockType.WOOL_WHITE, min: 1, max: 1 },
    ],
    eggPrimary: '#eceef2',
    eggAccent: '#e2a79e',
    eggDescription: 'Spawns a Sheep with 16 Bedrock wool colors (shearable & regrows wool).',
  },
  pig: {
    id: 'pig',
    displayName: 'Pig',
    family: 'livestock',
    disposition: 'passive',
    archetype: 'quadruped',
    maxHp: 10,
    walkSpeed: 1.65,
    chaseSpeed: 3.2,
    attackDamage: 0,
    attackRange: 0,
    detectRange: 10,
    radius: 0.45,
    height: 0.92,
    babyScale: 0.52,
    biomes: ['Plains', 'Forest', 'Dense Forest', 'Swamp', 'Savanna'],
    spawnWeight: 10,
    spawnTime: 'day',
    naturalSpawn: true,
    breedItems: ['baked_potato', 'apple', 'melon_slice'],
    temptItems: ['baked_potato', 'apple'],
    soundVoice: 'pig',
    xpReward: 3,
    drops: [{ item: 'raw_meat', min: 1, max: 3 }],
    eggPrimary: '#f19ba4',
    eggAccent: '#c46470',
    eggDescription: 'Spawns a foraging Pig (breed with Baked Potato or Apple).',
  },
  chicken: {
    id: 'chicken',
    displayName: 'Chicken',
    family: 'livestock',
    disposition: 'passive',
    archetype: 'chicken',
    maxHp: 4,
    walkSpeed: 1.7,
    chaseSpeed: 3.3,
    attackDamage: 0,
    attackRange: 0,
    detectRange: 9,
    radius: 0.3,
    height: 0.72,
    babyScale: 0.52,
    biomes: ['Plains', 'Forest', 'Jungle', 'Savanna', 'River', 'Beach'],
    spawnWeight: 10,
    spawnTime: 'day',
    naturalSpawn: true,
    slowFall: true,
    laysEggs: true,
    breedItems: ['apple', 'melon_slice', 'bread'],
    temptItems: ['apple', 'melon_slice', 'bread'],
    soundVoice: 'chicken',
    xpReward: 2,
    drops: [
      { item: 'raw_meat', min: 1, max: 1 },
      { item: 'feather', min: 1, max: 2 },
    ],
    eggPrimary: '#d8d8d8',
    eggAccent: '#c62828',
    eggDescription: 'Spawns a fluttering Chicken that lays Eggs and glides gently down drops.',
  },
  horse: {
    id: 'horse',
    displayName: 'Horse',
    family: 'equine',
    disposition: 'passive',
    archetype: 'horse',
    maxHp: 22,
    hpRange: [15, 30],
    walkSpeed: 2.3,
    chaseSpeed: 6.4,
    attackDamage: 0,
    attackRange: 0,
    detectRange: 12,
    radius: 0.62,
    height: 1.68,
    babyScale: 0.54,
    biomes: ['Plains', 'Savanna'],
    spawnWeight: 7,
    spawnTime: 'day',
    naturalSpawn: true,
    rideable: true,
    breedItems: ['golden_apple', 'apple', 'bread'],
    temptItems: ['golden_apple', 'apple', 'bread'],
    soundVoice: 'horse',
    xpReward: 4,
    drops: [{ item: 'leather', min: 1, max: 2 }],
    eggPrimary: '#8d5b34',
    eggAccent: '#e8dcc8',
    eggDescription: 'Spawns a rideable Horse (7 coats x 5 markings; tap empty hand to mount & tame).',
  },
  wolf: {
    id: 'wolf',
    displayName: 'Wolf',
    family: 'canine',
    disposition: 'neutral',
    archetype: 'wolf',
    maxHp: 8, // Upgrades to 40 HP on tame (Bedrock 1.21 Armored Paws)
    walkSpeed: 2.1,
    chaseSpeed: 4.5,
    attackDamage: 4,
    attackRange: 1.7,
    detectRange: 15,
    radius: 0.4,
    height: 0.88,
    babyScale: 0.52,
    biomes: ['Forest', 'Dense Forest', 'Taiga', 'Plains', 'Mountains', 'Snowy Mountains', 'Snowy Plains', 'Desert', 'Savanna'],
    spawnWeight: 7,
    spawnTime: 'any',
    naturalSpawn: true,
    tameItems: ['bone'],
    breedItems: ['raw_meat', 'cooked_meat'],
    temptItems: ['bone', 'raw_meat', 'cooked_meat'],
    huntsPrey: ['sheep', 'rabbit', 'fox'],
    soundVoice: 'wolf',
    xpReward: 4,
    drops: [],
    eggPrimary: '#d7d3d3',
    eggAccent: '#8e6246',
    eggDescription: 'Spawns a Bedrock 1.21 Wolf (9 biome coats; tame with Bones, guards owner).',
  },
  fox: {
    id: 'fox',
    displayName: 'Fox',
    family: 'wildlife',
    disposition: 'passive',
    archetype: 'fox',
    maxHp: 20, // Authentic Bedrock 1.21 Fox HP
    walkSpeed: 2.2,
    chaseSpeed: 4.7,
    attackDamage: 2,
    attackRange: 1.5,
    detectRange: 14,
    radius: 0.36,
    height: 0.68,
    babyScale: 0.54,
    biomes: ['Forest', 'Dense Forest', 'Taiga', 'Snowy Plains', 'Snowy Mountains'],
    spawnWeight: 7,
    spawnTime: 'any',
    naturalSpawn: true,
    nocturnal: true,
    fleesPlayer: true,
    breedItems: ['apple', 'honey_bottle', 'melon_slice'],
    temptItems: ['apple', 'honey_bottle'],
    huntsPrey: ['chicken', 'rabbit'],
    soundVoice: 'fox',
    xpReward: 3,
    drops: [{ item: 'feather', min: 0, max: 1, chance: 0.35 }],
    eggPrimary: '#d96f24',
    eggAccent: '#f5efe6',
    eggDescription: 'Spawns a Red or Snow Fox (sleeps by day, hunts Chickens & Rabbits at night).',
  },
  rabbit: {
    id: 'rabbit',
    displayName: 'Rabbit',
    family: 'wildlife',
    disposition: 'passive',
    archetype: 'rabbit',
    maxHp: 3,
    walkSpeed: 2.1,
    chaseSpeed: 4.4,
    attackDamage: 0,
    attackRange: 0,
    detectRange: 10,
    radius: 0.28,
    height: 0.56,
    babyScale: 0.55,
    biomes: ['Plains', 'Desert', 'Snowy Plains', 'Snowy Mountains', 'Taiga', 'Forest', 'Savanna'],
    spawnWeight: 8,
    spawnTime: 'day',
    naturalSpawn: true,
    hops: true,
    hopInterval: 0.72,
    hopHeight: 5.2,
    fleesPlayer: true,
    breedItems: ['apple', 'baked_potato', 'melon_slice'],
    temptItems: ['apple', 'baked_potato'],
    soundVoice: 'rabbit',
    xpReward: 2,
    drops: [
      { item: 'raw_meat', min: 1, max: 1 },
      { item: 'leather', min: 0, max: 1, chance: 0.6 },
    ],
    eggPrimary: '#9d7651',
    eggAccent: '#694e34',
    eggDescription: 'Spawns a hopping Rabbit (6 vanilla coats; flees threats in agile bounds).',
  },
  polar_bear: {
    id: 'polar_bear',
    displayName: 'Polar Bear',
    family: 'wildlife',
    disposition: 'neutral',
    archetype: 'polar_bear',
    maxHp: 30,
    walkSpeed: 1.85,
    chaseSpeed: 3.9,
    attackDamage: 6,
    attackRange: 2.1,
    detectRange: 13,
    radius: 0.72,
    height: 1.42,
    babyScale: 0.52,
    biomes: ['Snowy Plains', 'Snowy Mountains'],
    spawnWeight: 8,
    spawnTime: 'any',
    naturalSpawn: true,
    soundVoice: 'polar_bear',
    xpReward: 5,
    drops: [{ item: 'raw_meat', min: 1, max: 2 }],
    eggPrimary: '#f2f4f7',
    eggAccent: '#9aa5b1',
    eggDescription: 'Spawns a Polar Bear (neutral unless provoked or defending nearby Cubs).',
  },
  panda: {
    id: 'panda',
    displayName: 'Panda',
    family: 'wildlife',
    disposition: 'neutral',
    archetype: 'panda',
    maxHp: 20, // Weak variant dynamically uses 10 HP
    walkSpeed: 1.35,
    chaseSpeed: 2.8,
    attackDamage: 6,
    attackRange: 1.9,
    detectRange: 12,
    radius: 0.65,
    height: 1.28,
    babyScale: 0.52,
    biomes: ['Jungle', 'Forest'],
    spawnWeight: 6,
    spawnTime: 'day',
    naturalSpawn: true,
    breedItems: [BlockType.BAMBOO_BLOCK, 'apple'],
    temptItems: [BlockType.BAMBOO_BLOCK],
    soundVoice: 'panda',
    xpReward: 4,
    drops: [{ item: BlockType.BAMBOO_BLOCK, min: 1, max: 1 }],
    eggPrimary: '#eef1f5',
    eggAccent: '#1b1d21',
    eggDescription: 'Spawns a Panda with all 7 Bedrock personalities (playful, lazy, worried, aggressive, brown, weak).',
  },
  goat: {
    id: 'goat',
    displayName: 'Goat',
    family: 'wildlife',
    disposition: 'neutral',
    archetype: 'goat',
    maxHp: 10,
    walkSpeed: 1.9,
    chaseSpeed: 5.4,
    attackDamage: 2,
    attackRange: 1.8,
    detectRange: 14,
    radius: 0.45,
    height: 1.25,
    babyScale: 0.52,
    biomes: ['Mountains', 'Snowy Mountains'],
    spawnWeight: 9,
    spawnTime: 'day',
    naturalSpawn: true,
    ramming: true,
    breedItems: ['bread', 'apple'],
    temptItems: ['bread', 'apple'],
    soundVoice: 'goat',
    xpReward: 3,
    drops: [{ item: 'raw_meat', min: 1, max: 2 }],
    eggPrimary: '#d5cbbd',
    eggAccent: '#776657',
    eggDescription: 'Spawns a Mountain Goat (high jumps, random ramming, rare Screaming Goat).',
  },
  cat: {
    id: 'cat',
    displayName: 'Cat',
    family: 'feline',
    disposition: 'passive',
    archetype: 'cat',
    maxHp: 10,
    walkSpeed: 2.0,
    chaseSpeed: 4.3,
    attackDamage: 0,
    attackRange: 0,
    detectRange: 12,
    radius: 0.34,
    height: 0.72,
    babyScale: 0.54,
    biomes: ['Plains', 'Forest', 'Swamp', 'Beach'],
    spawnWeight: 6,
    spawnTime: 'any',
    naturalSpawn: true,
    slowFall: true,
    fleesPlayer: true, // When untamed
    tameItems: ['raw_meat', 'cooked_meat'],
    breedItems: ['raw_meat', 'cooked_meat'],
    temptItems: ['raw_meat', 'cooked_meat'],
    soundVoice: 'cat',
    xpReward: 3,
    drops: [{ item: 'string', min: 0, max: 2 }],
    eggPrimary: '#e3b77d',
    eggAccent: '#7f5434',
    eggDescription: 'Spawns a Cat (11 vanilla coats; tame with meat, scares away Creepers!).',
  },

  // =========================================================================
  // HOSTILE FAMILY 1 — ZOMBIE FAMILY (BEDROCK 1.21)
  // =========================================================================
  undead_zombie: {
    id: 'undead_zombie',
    displayName: 'Zombie',
    family: 'zombie',
    disposition: 'hostile',
    archetype: 'biped_zombie',
    maxHp: 20,
    walkSpeed: 1.55,
    chaseSpeed: 2.85,
    attackDamage: 3,
    attackRange: 1.75,
    detectRange: 20,
    radius: 0.36,
    height: 1.92,
    biomes: ['Plains', 'Forest', 'Dense Forest', 'Taiga', 'Savanna', 'Swamp', 'Mountains', 'River', 'Snowy Plains', 'Snowy Mountains', 'Beach'],
    spawnWeight: 12,
    spawnTime: 'night',
    naturalSpawn: true,
    burnsInSunlight: true,
    soundVoice: 'zombie',
    xpReward: 6,
    drops: [
      { item: 'raw_meat', min: 1, max: 2 },
      { item: 'iron_ingot', min: 1, max: 1, chance: 0.08 },
    ],
    eggPrimary: '#00a6a6',
    eggAccent: '#4d7c3f',
    eggDescription: 'Spawns a classic Bedrock Zombie (hostile at night, burns in sunlight).',
  },
  zombie: {
    id: 'zombie',
    displayName: 'Zombie',
    family: 'zombie',
    disposition: 'hostile',
    archetype: 'biped_zombie',
    maxHp: 20,
    walkSpeed: 1.55,
    chaseSpeed: 2.85,
    attackDamage: 3,
    attackRange: 1.75,
    detectRange: 20,
    radius: 0.36,
    height: 1.92,
    biomes: ['Plains', 'Forest'],
    spawnWeight: 0,
    spawnTime: 'night',
    naturalSpawn: false,
    burnsInSunlight: true,
    soundVoice: 'zombie',
    xpReward: 6,
    drops: [{ item: 'raw_meat', min: 1, max: 2 }],
    eggPrimary: '#00a6a6',
    eggAccent: '#4d7c3f',
    eggDescription: 'Spawns a Zombie.',
  },
  baby_zombie: {
    id: 'baby_zombie',
    displayName: 'Baby Zombie',
    family: 'zombie',
    disposition: 'hostile',
    archetype: 'biped_zombie',
    maxHp: 20,
    walkSpeed: 2.1,
    chaseSpeed: 4.15,
    attackDamage: 3,
    attackRange: 1.5,
    detectRange: 20,
    radius: 0.28,
    height: 1.05,
    babyScale: 0.56,
    isBabyByDefault: true,
    biomes: ['Plains', 'Forest', 'Dense Forest', 'Taiga', 'Mountains', 'Savanna'],
    spawnWeight: 3,
    spawnTime: 'night',
    naturalSpawn: true,
    burnsInSunlight: true,
    soundVoice: 'zombie',
    xpReward: 12,
    drops: [{ item: 'raw_meat', min: 1, max: 2 }],
    eggPrimary: '#24b5b5',
    eggAccent: '#639b50',
    eggDescription: 'Spawns a fast, compact Baby Zombie with 20 HP and high sprint speed.',
  },
  husk: {
    id: 'husk',
    displayName: 'Husk',
    family: 'zombie',
    disposition: 'hostile',
    archetype: 'biped_zombie',
    maxHp: 20,
    walkSpeed: 1.55,
    chaseSpeed: 2.85,
    attackDamage: 3,
    attackRange: 1.75,
    detectRange: 20,
    radius: 0.38,
    height: 1.98,
    biomes: ['Desert', 'Savanna'],
    spawnWeight: 12,
    spawnTime: 'any',
    naturalSpawn: true,
    burnsInSunlight: false, // Sun-immune desert zombie!
    attackEffect: 'hunger',
    soundVoice: 'husk',
    xpReward: 7,
    drops: [
      { item: 'raw_meat', min: 1, max: 2 },
      { item: BlockType.SAND, min: 1, max: 2, chance: 0.4 },
    ],
    eggPrimary: '#7d6e58',
    eggAccent: '#d6c18f',
    eggDescription: 'Spawns a sun-immune Desert Husk that drains hunger on attack.',
  },
  drowned: {
    id: 'drowned',
    displayName: 'Drowned',
    family: 'zombie',
    disposition: 'hostile',
    archetype: 'biped_zombie',
    maxHp: 20,
    walkSpeed: 1.55,
    chaseSpeed: 3.1,
    attackDamage: 3,
    attackRange: 1.75,
    detectRange: 18,
    radius: 0.36,
    height: 1.92,
    biomes: ['River', 'Ocean', 'Deep Ocean', 'Swamp', 'Beach'],
    spawnWeight: 8,
    spawnTime: 'any',
    aquatic: true,
    naturalSpawn: true,
    burnsInSunlight: true, // Protected while submerged in water
    soundVoice: 'drowned',
    xpReward: 7,
    drops: [
      { item: 'raw_meat', min: 1, max: 2 },
      { item: 'copper_ingot', min: 1, max: 1, chance: 0.25 },
      { item: 'trident', min: 1, max: 1, chance: 0.08 },
    ],
    eggPrimary: '#36998c',
    eggAccent: '#8fffe7',
    eggDescription: 'Spawns an aquatic Drowned that swims swiftly in rivers and emerges at night.',
  },
  zombie_villager: {
    id: 'zombie_villager',
    displayName: 'Zombie Villager',
    family: 'zombie',
    disposition: 'hostile',
    archetype: 'biped_villager',
    maxHp: 20,
    walkSpeed: 1.5,
    chaseSpeed: 2.75,
    attackDamage: 3,
    attackRange: 1.75,
    detectRange: 19,
    radius: 0.36,
    height: 1.95,
    biomes: ['Plains', 'Forest'],
    spawnWeight: 3,
    spawnTime: 'night',
    naturalSpawn: true,
    burnsInSunlight: true,
    soundVoice: 'zombie',
    xpReward: 8,
    drops: [
      { item: 'raw_meat', min: 1, max: 2 },
      { item: 'emerald', min: 1, max: 1, chance: 0.12 },
    ],
    eggPrimary: '#563c33',
    eggAccent: '#779458',
    eggDescription: 'Spawns an infected Zombie Villager with villager brow and tattered robes.',
  },
  baby_zombie_villager: {
    id: 'baby_zombie_villager',
    displayName: 'Baby Zombie Villager',
    family: 'zombie',
    disposition: 'hostile',
    archetype: 'biped_villager',
    maxHp: 20,
    walkSpeed: 2.05,
    chaseSpeed: 4.05,
    attackDamage: 3,
    attackRange: 1.5,
    detectRange: 19,
    radius: 0.28,
    height: 1.05,
    babyScale: 0.56,
    isBabyByDefault: true,
    biomes: ['Plains', 'Forest'],
    spawnWeight: 1,
    spawnTime: 'night',
    naturalSpawn: true,
    burnsInSunlight: true,
    soundVoice: 'zombie',
    xpReward: 12,
    drops: [{ item: 'raw_meat', min: 1, max: 2 }],
    eggPrimary: '#6a4b3f',
    eggAccent: '#8cad66',
    eggDescription: 'Spawns a speedy Baby Zombie Villager.',
  },

  // =========================================================================
  // HOSTILE FAMILY 2 — SKELETON FAMILY (BEDROCK 1.21)
  // =========================================================================
  skeleton: {
    id: 'skeleton',
    displayName: 'SKELETON',
    family: 'skeleton',
    disposition: 'hostile',
    archetype: 'biped_skeleton',
    maxHp: 20,
    walkSpeed: 1.6,
    chaseSpeed: 2.9,
    attackDamage: 3,
    attackRange: 14,
    detectRange: 20,
    radius: 0.34,
    height: 1.96,
    biomes: [
      'Plains',
      'Forest',
      'Dense Forest',
      'Taiga',
      'Desert',
      'Savanna',
      'Mountains',
      'Volcano',
      'Ashen Wastes',
      'Crimson Caverns',
      'Frozen Inferno',
    ],
    spawnWeight: 10,
    spawnTime: 'any',
    naturalSpawn: true,
    burnsInSunlight: true,
    rangedAttack: {
      arrowEffect: 'none',
      preferredDist: 8.5,
      cooldown: 2.0,
    },
    soundVoice: 'skeleton',
    xpReward: 7,
    drops: [
      { item: 'bone', min: 1, max: 2 },
      { item: 'arrow', min: 1, max: 3 },
      { item: 'hunter_bow', min: 1, max: 1, chance: 0.05 },
      { item: 'crossbow', min: 1, max: 1, chance: 0.035 },
    ],
    eggPrimary: '#c9c9c9',
    eggAccent: '#494949',
    eggDescription: 'Spawns a bow-wielding Skeleton that strafes and fires physical Arrows.',
  },
  stray: {
    id: 'stray',
    displayName: 'Stray',
    family: 'skeleton',
    disposition: 'hostile',
    archetype: 'biped_skeleton',
    maxHp: 20,
    walkSpeed: 1.6,
    chaseSpeed: 2.9,
    attackDamage: 3,
    attackRange: 14,
    detectRange: 20,
    radius: 0.34,
    height: 1.96,
    biomes: ['Snowy Plains', 'Snowy Mountains', 'Taiga'],
    spawnWeight: 10,
    spawnTime: 'night',
    naturalSpawn: true,
    burnsInSunlight: true,
    rangedAttack: {
      arrowEffect: 'slowness',
      preferredDist: 8.5,
      cooldown: 2.05,
    },
    soundVoice: 'skeleton',
    xpReward: 8,
    drops: [
      { item: 'bone', min: 1, max: 2 },
      { item: 'arrow', min: 1, max: 2 },
    ],
    eggPrimary: '#607478',
    eggAccent: '#cde5ea',
    eggDescription: 'Spawns a frozen Stray that fires Slowness Arrows in snowy biomes.',
  },
  bogged: {
    id: 'bogged',
    displayName: 'Bogged',
    family: 'skeleton',
    disposition: 'hostile',
    archetype: 'biped_skeleton',
    maxHp: 16, // Authentic Bedrock 1.21 Bogged HP (16)
    walkSpeed: 1.55,
    chaseSpeed: 2.8,
    attackDamage: 3,
    attackRange: 13.5,
    detectRange: 19,
    radius: 0.34,
    height: 1.96,
    biomes: ['Swamp', 'Dense Forest', 'Jungle', 'River', 'Forest'],
    spawnWeight: 5,
    spawnTime: 'night',
    naturalSpawn: true,
    burnsInSunlight: true,
    rangedAttack: {
      arrowEffect: 'poison',
      preferredDist: 8.0,
      cooldown: 2.6, // Bedrock 1.21 slower 3.5s cadence scaled to fun mobile combat
    },
    soundVoice: 'skeleton',
    xpReward: 8,
    drops: [
      { item: 'bone', min: 1, max: 2 },
      { item: 'arrow', min: 1, max: 2 },
    ],
    eggPrimary: '#6d8255',
    eggAccent: '#a5543e',
    eggDescription: 'Spawns a Bedrock 1.21 Bogged mossy skeleton firing Poison Arrows.',
  },
  wither_skeleton: {
    id: 'wither_skeleton',
    displayName: 'Wither Skeleton',
    family: 'skeleton',
    disposition: 'hostile',
    archetype: 'biped_skeleton',
    maxHp: 20,
    walkSpeed: 1.8,
    chaseSpeed: 3.45,
    attackDamage: 6,
    attackRange: 2.0,
    detectRange: 18,
    radius: 0.4,
    height: 2.38, // Tall 2.4-block Wither Skeleton
    biomes: ['Volcano', 'Mountains'],
    spawnWeight: 2,
    spawnTime: 'night',
    naturalSpawn: true,
    burnsInSunlight: false,
    fireImmune: true,
    attackEffect: 'wither',
    soundVoice: 'skeleton',
    xpReward: 12,
    drops: [
      { item: 'coal', min: 1, max: 2 },
      { item: 'bone', min: 1, max: 2 },
      { item: 'inferoid_sword', min: 1, max: 1, chance: 0.035 },
    ],
    eggPrimary: '#1a1a1d',
    eggAccent: '#48484e',
    eggDescription: 'Spawns a tall, sun-immune Wither Skeleton wielding a dark Stone Sword.',
  },

  // =========================================================================
  // HOSTILE FAMILY 3 — SPIDER FAMILY (BEDROCK 1.21)
  // =========================================================================
  spider: {
    id: 'spider',
    displayName: 'Spider',
    family: 'spider',
    disposition: 'hostile',
    archetype: 'spider',
    maxHp: 16,
    walkSpeed: 2.0,
    chaseSpeed: 3.85,
    attackDamage: 3,
    attackRange: 1.9,
    detectRange: 18,
    radius: 0.68,
    height: 0.9,
    biomes: ['Plains', 'Forest', 'Dense Forest', 'Jungle', 'Swamp', 'Taiga', 'Desert', 'Savanna', 'Mountains'],
    spawnWeight: 9,
    spawnTime: 'night',
    naturalSpawn: true,
    climbsWalls: true,
    soundVoice: 'spider',
    xpReward: 7,
    drops: [{ item: 'string', min: 1, max: 2 }],
    eggPrimary: '#2f292e',
    eggAccent: '#c41c24',
    eggDescription: 'Spawns a wall-climbing 8-legged Spider (neutral by day, hostile at night).',
  },
  cave_spider: {
    id: 'cave_spider',
    displayName: 'Cave Spider',
    family: 'spider',
    disposition: 'hostile',
    archetype: 'spider',
    maxHp: 12,
    walkSpeed: 2.2,
    chaseSpeed: 4.15,
    attackDamage: 2,
    attackRange: 1.65,
    detectRange: 17,
    radius: 0.45,
    height: 0.56,
    biomes: ['Mountains', 'Dense Forest', 'Jungle', 'Swamp', 'Forest'],
    spawnWeight: 4,
    spawnTime: 'night',
    naturalSpawn: true,
    climbsWalls: true,
    attackEffect: 'poison',
    soundVoice: 'spider',
    xpReward: 8,
    drops: [{ item: 'string', min: 1, max: 2 }],
    eggPrimary: '#103b45',
    eggAccent: '#c41c24',
    eggDescription: 'Spawns a compact, venomous teal Cave Spider that climbs walls.',
  },
  crawler: {
    id: 'crawler',
    displayName: 'Cave Spider',
    family: 'spider',
    disposition: 'hostile',
    archetype: 'spider',
    maxHp: 12,
    walkSpeed: 2.2,
    chaseSpeed: 4.15,
    attackDamage: 2,
    attackRange: 1.65,
    detectRange: 17,
    radius: 0.45,
    height: 0.56,
    biomes: ['Mountains'],
    spawnWeight: 0,
    spawnTime: 'night',
    naturalSpawn: false,
    climbsWalls: true,
    attackEffect: 'poison',
    soundVoice: 'spider',
    xpReward: 8,
    drops: [{ item: 'string', min: 1, max: 2 }],
    eggPrimary: '#103b45',
    eggAccent: '#c41c24',
    eggDescription: 'Spawns a Cave Spider.',
  },
  spider_jockey: {
    id: 'spider_jockey',
    displayName: 'Spider Jockey',
    family: 'spider',
    disposition: 'hostile',
    archetype: 'spider',
    maxHp: 16,
    walkSpeed: 2.0,
    chaseSpeed: 3.8,
    attackDamage: 3,
    attackRange: 1.9,
    detectRange: 20,
    radius: 0.68,
    height: 2.1,
    biomes: ['Plains', 'Forest', 'Desert'],
    spawnWeight: 2,
    spawnTime: 'night',
    naturalSpawn: true,
    climbsWalls: true,
    soundVoice: 'spider',
    xpReward: 14,
    drops: [
      { item: 'string', min: 1, max: 2 },
      { item: 'bone', min: 1, max: 2 },
    ],
    eggPrimary: '#2d272c',
    eggAccent: '#d4d4d4',
    eggDescription: 'Spawns a true two-entity Spider Jockey (Skeleton rider mounted on Spider).',
  },

  // =========================================================================
  // HOSTILE FAMILY 4 — CREEPER FAMILY (BEDROCK 1.21)
  // =========================================================================
  creeper: {
    id: 'creeper',
    displayName: 'Creeper',
    family: 'creeper',
    disposition: 'hostile',
    archetype: 'creeper',
    maxHp: 20,
    walkSpeed: 1.5,
    chaseSpeed: 2.95,
    attackDamage: 0,
    attackRange: 3.2,
    detectRange: 18,
    radius: 0.36,
    height: 1.7,
    biomes: ['Plains', 'Forest', 'Dense Forest', 'Taiga', 'Jungle', 'Swamp', 'Desert', 'Savanna', 'Mountains'],
    spawnWeight: 9,
    spawnTime: 'night',
    naturalSpawn: true,
    fleeCats: true,
    explodeFuse: {
      fuseSeconds: 1.5,
      triggerDist: 3.2,
      cancelDist: 6.2,
      blastRadius: 2.4,
      blastDamage: 12,
      charged: false,
    },
    soundVoice: 'creeper_hiss',
    xpReward: 9,
    drops: [{ item: 'gunpowder', min: 1, max: 2 }],
    eggPrimary: '#1ca325',
    eggAccent: '#111418',
    eggDescription: 'Spawns a stalking Creeper (swells, hisses, explodes; terrified of Cats!).',
  },
  charged_creeper: {
    id: 'charged_creeper',
    displayName: 'Charged Creeper',
    family: 'creeper',
    disposition: 'hostile',
    archetype: 'creeper',
    maxHp: 20,
    walkSpeed: 1.55,
    chaseSpeed: 3.1,
    attackDamage: 0,
    attackRange: 3.5,
    detectRange: 20,
    radius: 0.38,
    height: 1.72,
    biomes: ['Plains', 'Mountains'],
    spawnWeight: 1,
    spawnTime: 'night',
    naturalSpawn: true,
    fleeCats: true,
    explodeFuse: {
      fuseSeconds: 1.5,
      triggerDist: 3.5,
      cancelDist: 6.5,
      blastRadius: 3.6,
      blastDamage: 18,
      charged: true,
    },
    soundVoice: 'creeper_hiss',
    xpReward: 16,
    drops: [{ item: 'gunpowder', min: 2, max: 4 }],
    eggPrimary: '#1ca325',
    eggAccent: '#38bdf8',
    eggDescription: 'Spawns a lightning-charged Creeper with shimmering electric shell & huge blast.',
  },

  // =========================================================================
  // HOSTILE FAMILY 5 — SLIME FAMILY (BEDROCK 1.21)
  // =========================================================================
  slime_large: {
    id: 'slime_large',
    displayName: 'Slime',
    family: 'slime',
    disposition: 'hostile',
    archetype: 'slime',
    maxHp: 16,
    walkSpeed: 1.8,
    chaseSpeed: 2.8,
    attackDamage: 4,
    attackRange: 1.75,
    detectRange: 16,
    radius: 0.92,
    height: 1.85,
    slimeTier: 3,
    biomes: ['Swamp', 'River', 'Plains'],
    spawnWeight: 5,
    spawnTime: 'night',
    naturalSpawn: true,
    hops: true,
    hopInterval: 1.05,
    hopHeight: 6.2,
    splitOnDeath: {
      childSpecies: 'slime_medium',
      minCount: 2,
      maxCount: 4,
    },
    soundVoice: 'slime',
    xpReward: 6,
    drops: [{ item: 'slime_ball', min: 1, max: 2 }],
    eggPrimary: '#51a03e',
    eggAccent: '#86d96e',
    eggDescription: 'Spawns a Large bouncing Slime (16 HP) that splits into Medium Slimes on death.',
  },
  slime_medium: {
    id: 'slime_medium',
    displayName: 'Slime',
    family: 'slime',
    disposition: 'hostile',
    archetype: 'slime',
    maxHp: 4,
    walkSpeed: 1.7,
    chaseSpeed: 2.7,
    attackDamage: 2,
    attackRange: 1.25,
    detectRange: 15,
    radius: 0.5,
    height: 1.0,
    slimeTier: 2,
    biomes: ['Swamp', 'River', 'Plains'],
    spawnWeight: 4,
    spawnTime: 'night',
    naturalSpawn: true,
    hops: true,
    hopInterval: 0.88,
    hopHeight: 5.5,
    splitOnDeath: {
      childSpecies: 'slime_small',
      minCount: 2,
      maxCount: 4,
    },
    soundVoice: 'slime',
    xpReward: 3,
    drops: [{ item: 'slime_ball', min: 0, max: 1, chance: 0.6 }],
    eggPrimary: '#5fb34a',
    eggAccent: '#9ce884',
    eggDescription: 'Spawns a Medium Slime (4 HP) that splits into Small Slimes.',
  },
  slime_small: {
    id: 'slime_small',
    displayName: 'Slime',
    family: 'slime',
    disposition: 'passive', // Authentic Bedrock: Tiny Slimes deal 0 damage!
    archetype: 'slime',
    maxHp: 1,
    walkSpeed: 1.6,
    chaseSpeed: 2.5,
    attackDamage: 0,
    attackRange: 0.9,
    detectRange: 12,
    radius: 0.28,
    height: 0.52,
    slimeTier: 1,
    biomes: ['River'],
    spawnWeight: 0,
    spawnTime: 'night',
    naturalSpawn: false,
    hops: true,
    hopInterval: 0.72,
    hopHeight: 4.8,
    soundVoice: 'slime',
    xpReward: 1,
    drops: [{ item: 'slime_ball', min: 1, max: 2 }],
    eggPrimary: '#72c95d',
    eggAccent: '#b4f59f',
    eggDescription: 'Spawns a Tiny Slime (1 HP, harmless hopper that drops Slimeballs).',
  },

  // =========================================================================
  // HOSTILE FAMILY 6 — MAGMA CUBE FAMILY (BEDROCK 1.21)
  // =========================================================================
  magma_cube_large: {
    id: 'magma_cube_large',
    displayName: 'MAGMA',
    family: 'magma_cube',
    disposition: 'hostile',
    archetype: 'magma_cube',
    maxHp: 16,
    walkSpeed: 1.9,
    chaseSpeed: 3.1,
    attackDamage: 6,
    attackRange: 1.85,
    detectRange: 17,
    radius: 0.92,
    height: 1.85,
    slimeTier: 3,
    biomes: ['Volcano', 'Mountains', 'Lava Fields'],
    spawnWeight: 8,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    hops: true,
    hopInterval: 1.0,
    hopHeight: 7.4,
    splitOnDeath: {
      childSpecies: 'magma_cube_medium',
      minCount: 2,
      maxCount: 4,
    },
    soundVoice: 'magma_cube',
    xpReward: 8,
    drops: [{ item: 'magma_cream', min: 1, max: 2 }],
    eggPrimary: '#360808',
    eggAccent: '#f97316',
    eggDescription: 'Spawns a Large accordion-leaping Magma Cube (16 HP) that splits on defeat.',
  },
  magma_cube_medium: {
    id: 'magma_cube_medium',
    displayName: 'MAGMA',
    family: 'magma_cube',
    disposition: 'hostile',
    archetype: 'magma_cube',
    maxHp: 4,
    walkSpeed: 1.8,
    chaseSpeed: 2.95,
    attackDamage: 4,
    attackRange: 1.3,
    detectRange: 15,
    radius: 0.5,
    height: 1.0,
    slimeTier: 2,
    biomes: ['Volcano', 'Mountains', 'Lava Fields'],
    spawnWeight: 6,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    hops: true,
    hopInterval: 0.85,
    hopHeight: 6.5,
    splitOnDeath: {
      childSpecies: 'magma_cube_small',
      minCount: 2,
      maxCount: 4,
    },
    soundVoice: 'magma_cube',
    xpReward: 4,
    drops: [{ item: 'magma_cream', min: 0, max: 1, chance: 0.65 }],
    eggPrimary: '#470d08',
    eggAccent: '#fb923c',
    eggDescription: 'Spawns a Medium Magma Cube (4 HP) that splits into Small Magma Cubes.',
  },
  magma_cube_small: {
    id: 'magma_cube_small',
    displayName: 'MAGMA',
    family: 'magma_cube',
    disposition: 'hostile', // Authentic Bedrock: even Tiny Magma Cubes deal 3 damage!
    archetype: 'magma_cube',
    maxHp: 1,
    walkSpeed: 1.7,
    chaseSpeed: 2.75,
    attackDamage: 3,
    attackRange: 1.0,
    detectRange: 13,
    radius: 0.28,
    height: 0.52,
    slimeTier: 1,
    biomes: ['Mountains'],
    spawnWeight: 0,
    spawnTime: 'night',
    naturalSpawn: false,
    fireImmune: true,
    hops: true,
    hopInterval: 0.72,
    hopHeight: 5.8,
    soundVoice: 'magma_cube',
    xpReward: 2,
    drops: [{ item: 'magma_cream', min: 1, max: 1, chance: 0.5 }],
    eggPrimary: '#59140a',
    eggAccent: '#facc15',
    eggDescription: 'Spawns a fiery Tiny Magma Cube (1 HP, deals 3 damage).',
  },

  // =========================================================================
  // BIOME WILDLIFE EXPANSION (16-BIOME OVERWORLD ECOSYSTEM)
  // =========================================================================
  camel: {
    id: 'camel',
    displayName: 'Camel',
    family: 'equine',
    disposition: 'passive',
    archetype: 'horse',
    maxHp: 32,
    walkSpeed: 1.9,
    chaseSpeed: 4.8,
    attackDamage: 0,
    attackRange: 0,
    detectRange: 12,
    radius: 0.68,
    height: 1.95,
    babyScale: 0.56,
    biomes: ['Desert'],
    spawnWeight: 10,
    spawnTime: 'day',
    naturalSpawn: true,
    rideable: true,
    breedItems: ['apple', 'bread'],
    temptItems: ['apple', 'bread'],
    soundVoice: 'horse',
    xpReward: 4,
    drops: [{ item: 'leather', min: 1, max: 2 }],
    eggPrimary: '#d7b47c',
    eggAccent: '#9f7c49',
    eggDescription: 'Spawns a sturdy Desert Camel (rideable desert traveler).',
  },
  zebra: {
    id: 'zebra',
    displayName: 'Zebra',
    family: 'equine',
    disposition: 'passive',
    archetype: 'horse',
    maxHp: 22,
    walkSpeed: 2.35,
    chaseSpeed: 6.2,
    attackDamage: 0,
    attackRange: 0,
    detectRange: 12,
    radius: 0.6,
    height: 1.65,
    babyScale: 0.54,
    biomes: ['Savanna'],
    spawnWeight: 11,
    spawnTime: 'day',
    naturalSpawn: true,
    rideable: true,
    breedItems: ['apple', 'bread'],
    temptItems: ['apple', 'bread'],
    soundVoice: 'horse',
    xpReward: 4,
    drops: [{ item: 'leather', min: 1, max: 2 }],
    eggPrimary: '#f1f5f9',
    eggAccent: '#18181b',
    eggDescription: 'Spawns a striped Savanna Zebra (rideable steppe mount).',
  },
  deer: {
    id: 'deer',
    displayName: 'Forest Deer',
    family: 'wildlife',
    disposition: 'passive',
    archetype: 'goat',
    maxHp: 12,
    walkSpeed: 2.0,
    chaseSpeed: 5.2,
    attackDamage: 0,
    attackRange: 0,
    detectRange: 12,
    radius: 0.45,
    height: 1.32,
    babyScale: 0.52,
    biomes: ['Forest', 'Dense Forest', 'Taiga'],
    spawnWeight: 11,
    spawnTime: 'day',
    naturalSpawn: true,
    fleesPlayer: true,
    breedItems: ['apple', 'bread'],
    temptItems: ['apple', 'bread'],
    soundVoice: 'goat',
    xpReward: 3,
    drops: [
      { item: 'raw_meat', min: 1, max: 2 },
      { item: 'leather', min: 1, max: 1, chance: 0.7 },
    ],
    eggPrimary: '#9c683d',
    eggAccent: '#f2e8dc',
    eggDescription: 'Spawns a dappled Forest Deer roaming temperate & taiga woods.',
  },
  grizzly_bear: {
    id: 'grizzly_bear',
    displayName: 'Grizzly Bear',
    family: 'wildlife',
    disposition: 'neutral',
    archetype: 'polar_bear',
    maxHp: 32,
    walkSpeed: 1.75,
    chaseSpeed: 3.8,
    attackDamage: 6,
    attackRange: 2.1,
    detectRange: 13,
    radius: 0.72,
    height: 1.44,
    babyScale: 0.52,
    biomes: ['Taiga', 'Dense Forest', 'Mountains'],
    spawnWeight: 6,
    spawnTime: 'any',
    naturalSpawn: true,
    soundVoice: 'polar_bear',
    xpReward: 5,
    drops: [
      { item: 'raw_meat', min: 1, max: 3 },
      { item: 'leather', min: 0, max: 1, chance: 0.5 },
    ],
    eggPrimary: '#6a4429',
    eggAccent: '#3d2514',
    eggDescription: 'Spawns a powerful Grizzly Bear of the northern woods and peaks.',
  },
  jungle_bird: {
    id: 'jungle_bird',
    displayName: 'Tropical Bird',
    family: 'wildlife',
    disposition: 'passive',
    archetype: 'chicken',
    maxHp: 6,
    walkSpeed: 1.9,
    chaseSpeed: 3.8,
    attackDamage: 0,
    attackRange: 0,
    detectRange: 10,
    radius: 0.28,
    height: 0.68,
    babyScale: 0.55,
    biomes: ['Jungle', 'Beach'],
    spawnWeight: 12,
    spawnTime: 'day',
    naturalSpawn: true,
    slowFall: true,
    breedItems: ['melon_slice', 'apple'],
    temptItems: ['melon_slice', 'apple'],
    soundVoice: 'chicken',
    xpReward: 2,
    drops: [{ item: 'feather', min: 1, max: 3 }],
    eggPrimary: '#e11d48',
    eggAccent: '#facc15',
    eggDescription: 'Spawns a vivid Tropical Bird fluttering across Jungle canopies & beaches.',
  },
  snow_owl: {
    id: 'snow_owl',
    displayName: 'Snow Owl',
    family: 'wildlife',
    disposition: 'passive',
    archetype: 'chicken',
    maxHp: 8,
    walkSpeed: 1.85,
    chaseSpeed: 3.7,
    attackDamage: 0,
    attackRange: 0,
    detectRange: 12,
    radius: 0.3,
    height: 0.72,
    babyScale: 0.55,
    biomes: ['Snowy Plains', 'Snowy Mountains', 'Taiga'],
    spawnWeight: 9,
    spawnTime: 'any',
    naturalSpawn: true,
    slowFall: true,
    soundVoice: 'chicken',
    xpReward: 2,
    drops: [{ item: 'feather', min: 1, max: 2 }],
    eggPrimary: '#eef4f8',
    eggAccent: '#64748b',
    eggDescription: 'Spawns a serene Snow Owl adapted to icy plains & alpine peaks.',
  },
  ocelot: {
    id: 'ocelot',
    displayName: 'Ocelot',
    family: 'feline',
    disposition: 'passive',
    archetype: 'cat',
    maxHp: 12,
    walkSpeed: 2.25,
    chaseSpeed: 4.8,
    attackDamage: 0,
    attackRange: 0,
    detectRange: 13,
    radius: 0.36,
    height: 0.74,
    babyScale: 0.54,
    biomes: ['Jungle'],
    spawnWeight: 10,
    spawnTime: 'any',
    naturalSpawn: true,
    slowFall: true,
    fleesPlayer: true,
    tameItems: ['raw_meat', 'cooked_meat'],
    breedItems: ['raw_meat', 'cooked_meat'],
    temptItems: ['raw_meat', 'cooked_meat'],
    soundVoice: 'cat',
    xpReward: 4,
    drops: [{ item: 'string', min: 0, max: 1, chance: 0.4 }],
    eggPrimary: '#eab308',
    eggAccent: '#422006',
    eggDescription: 'Spawns an agile spotted Jungle Ocelot that darts through dense foliage.',
  },
  swamp_frog: {
    id: 'swamp_frog',
    displayName: 'Swamp Frog',
    family: 'wildlife',
    disposition: 'passive',
    archetype: 'rabbit',
    maxHp: 8,
    walkSpeed: 1.85,
    chaseSpeed: 3.6,
    attackDamage: 0,
    attackRange: 0,
    detectRange: 9,
    radius: 0.3,
    height: 0.46,
    babyScale: 0.55,
    biomes: ['Swamp', 'River'],
    spawnWeight: 13,
    spawnTime: 'any',
    naturalSpawn: true,
    hops: true,
    hopInterval: 0.9,
    hopHeight: 5.8,
    soundVoice: 'slime',
    xpReward: 2,
    drops: [{ item: 'slime_ball', min: 0, max: 1, chance: 0.5 }],
    eggPrimary: '#52803a',
    eggAccent: '#d9c55b',
    eggDescription: 'Spawns a bouncy Swamp Frog that hops across lily pads and mud flats.',
  },
  crab: {
    id: 'crab',
    displayName: 'Shore Crab',
    family: 'wildlife',
    disposition: 'passive',
    archetype: 'spider',
    maxHp: 8,
    walkSpeed: 1.45,
    chaseSpeed: 2.9,
    attackDamage: 0,
    attackRange: 0,
    detectRange: 8,
    radius: 0.42,
    height: 0.52,
    babyScale: 0.55,
    biomes: ['Beach', 'Ocean'],
    spawnWeight: 12,
    spawnTime: 'any',
    naturalSpawn: true,
    fleesPlayer: true,
    soundVoice: 'spider',
    xpReward: 2,
    drops: [{ item: 'raw_meat', min: 0, max: 1, chance: 0.6 }],
    eggPrimary: '#ea580c',
    eggAccent: '#fed7aa',
    eggDescription: 'Spawns a bright Shore Crab scuttling along sandy beaches.',
  },
  cinder_hound: {
    id: 'cinder_hound',
    displayName: 'Cinder Hound',
    family: 'canine',
    disposition: 'neutral',
    archetype: 'wolf',
    maxHp: 24,
    walkSpeed: 2.2,
    chaseSpeed: 4.8,
    attackDamage: 5,
    attackRange: 1.75,
    detectRange: 16,
    radius: 0.44,
    height: 0.94,
    babyScale: 0.52,
    biomes: ['Volcano'],
    spawnWeight: 8,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    soundVoice: 'wolf',
    xpReward: 6,
    drops: [
      { item: 'magma_cream', min: 0, max: 1, chance: 0.6 },
      { item: 'coal', min: 1, max: 2, chance: 0.8 },
    ],
    eggPrimary: '#292524',
    eggAccent: '#f97316',
    eggDescription: 'Spawns a volcanic Cinder Hound immune to magma & lava heat.',
  },

  // =========================================================================
  // INFERNO DIMENSION ORIGINAL CREATURES (7 BESPOKE SPECIES)
  // =========================================================================
  cinder_strider: {
    id: 'cinder_strider',
    displayName: 'Cinder Strider',
    family: 'inferno',
    disposition: 'neutral',
    archetype: 'cinder_strider',
    maxHp: 22,
    walkSpeed: 2.0,
    chaseSpeed: 3.8,
    attackDamage: 4,
    attackRange: 1.9,
    detectRange: 15,
    radius: 0.56,
    height: 1.95,
    biomes: ['Lava Fields', 'Ashen Wastes'],
    spawnWeight: 12,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    soundVoice: 'cinder_strider',
    xpReward: 7,
    drops: [
      { item: 'ember_shard', min: 1, max: 2 },
      { item: 'coal', min: 0, max: 1, chance: 0.5 },
    ],
    eggPrimary: '#3f2e2b',
    eggAccent: '#fb923c',
    eggDescription: 'Tall heat-proof Inferno walker roaming Lava Fields and Ashen Wastes.',
  },
  ash_wraith: {
    id: 'ash_wraith',
    displayName: 'Ash Wraith',
    family: 'inferno',
    disposition: 'hostile',
    archetype: 'ash_wraith',
    maxHp: 20,
    walkSpeed: 2.1,
    chaseSpeed: 3.9,
    attackDamage: 5,
    attackRange: 2.0,
    detectRange: 18,
    radius: 0.44,
    height: 1.85,
    biomes: ['Ashen Wastes', 'Obsidian Highlands'],
    spawnWeight: 10,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    slowFall: true,
    soundVoice: 'ash_wraith',
    xpReward: 9,
    drops: [
      { item: 'sulfur_dust', min: 1, max: 2 },
      { item: 'ember_shard', min: 0, max: 1, chance: 0.55 },
    ],
    eggPrimary: '#27272a',
    eggAccent: '#e2e8f0',
    eggDescription: 'Hovering soot spirit haunting the Ashen Wastes and Obsidian Highlands.',
  },
  ember_stalker: {
    id: 'ember_stalker',
    displayName: 'Ember Stalker',
    family: 'inferno',
    disposition: 'hostile',
    archetype: 'ember_stalker',
    maxHp: 24,
    walkSpeed: 2.4,
    chaseSpeed: 5.0,
    attackDamage: 6,
    attackRange: 1.85,
    detectRange: 19,
    radius: 0.48,
    height: 1.12,
    biomes: ['Ember Forest', 'Lava Fields'],
    spawnWeight: 11,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    soundVoice: 'ember_stalker',
    xpReward: 10,
    drops: [
      { item: 'ember_shard', min: 1, max: 3 },
    ],
    eggPrimary: '#5c1f14',
    eggAccent: '#facc15',
    eggDescription: 'Agile amber-veined predator stalking beneath glowing Ember Forest canopies.',
  },
  sulfur_hopper: {
    id: 'sulfur_hopper',
    displayName: 'Sulfur Hopper',
    family: 'inferno',
    disposition: 'neutral',
    archetype: 'sulfur_hopper',
    maxHp: 14,
    walkSpeed: 1.8,
    chaseSpeed: 3.4,
    attackDamage: 3,
    attackRange: 1.5,
    detectRange: 12,
    radius: 0.44,
    height: 0.84,
    biomes: ['Sulfur Marshes'],
    spawnWeight: 13,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    hops: true,
    hopInterval: 0.95,
    hopHeight: 6.2,
    soundVoice: 'sulfur_hopper',
    xpReward: 5,
    drops: [
      { item: 'sulfur_dust', min: 1, max: 3 },
    ],
    eggPrimary: '#a16207',
    eggAccent: '#fde047',
    eggDescription: 'Ochre carapace hopper thriving across steaming Sulfur Marshes.',
  },
  crimson_crawler: {
    id: 'crimson_crawler',
    displayName: 'Crimson Crawler',
    family: 'inferno',
    disposition: 'hostile',
    archetype: 'crimson_crawler',
    maxHp: 26,
    walkSpeed: 2.0,
    chaseSpeed: 3.7,
    attackDamage: 5,
    attackRange: 1.9,
    detectRange: 17,
    radius: 0.62,
    height: 0.92,
    biomes: ['Crimson Caverns', 'Obsidian Highlands'],
    spawnWeight: 9,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    climbsWalls: true,
    soundVoice: 'crimson_crawler',
    xpReward: 11,
    drops: [
      { item: 'crimson_crystal_shard', min: 1, max: 2 },
    ],
    eggPrimary: '#4c0519',
    eggAccent: '#fb7185',
    eggDescription: 'Armored crystal-backed crawler lurking in Crimson Caverns and highlands.',
  },
  abyssal_ray: {
    id: 'abyssal_ray',
    displayName: 'Abyssal Ray',
    family: 'inferno',
    disposition: 'passive',
    archetype: 'abyssal_ray',
    maxHp: 16,
    walkSpeed: 2.2,
    chaseSpeed: 4.0,
    attackDamage: 0,
    attackRange: 0,
    detectRange: 12,
    radius: 0.68,
    height: 0.62,
    biomes: ['Infernal Ocean'],
    spawnWeight: 12,
    spawnTime: 'any',
    aquatic: true,
    naturalSpawn: true,
    fireImmune: true,
    slowFall: true,
    soundVoice: 'abyssal_ray',
    xpReward: 6,
    drops: [
      { item: 'obsidian_shard', min: 1, max: 2 },
    ],
    eggPrimary: '#1e1b4b',
    eggAccent: '#38bdf8',
    eggDescription: 'Bioluminescent obsidian swimmer gliding through the Infernal Ocean.',
  },
  frostbound_warden: {
    id: 'frostbound_warden',
    displayName: 'Frostbound Warden',
    family: 'inferno',
    disposition: 'hostile',
    archetype: 'frostbound_warden',
    maxHp: 44,
    walkSpeed: 1.75,
    chaseSpeed: 3.35,
    attackDamage: 8,
    attackRange: 2.35,
    detectRange: 20,
    radius: 0.62,
    height: 2.38,
    biomes: ['Frozen Inferno'],
    spawnWeight: 8,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    soundVoice: 'frostbound_warden',
    xpReward: 22,
    drops: [
      { item: 'rime_shard', min: 1, max: 3 },
      { item: 'obsidian_shard', min: 0, max: 2, chance: 0.7 },
    ],
    eggPrimary: '#1e3a5f',
    eggAccent: '#7dd3fc',
    eggDescription: 'Rare crystalline sentinel guarding the anomalous Frozen Inferno.',
  },

  // =========================================================================
  // APPROVED BLOCKVERSE INFERNO CREATURE ECOSYSTEM (11 NEW + MAGMA & SKELETON)
  // =========================================================================
  flarex: {
    id: 'flarex',
    displayName: 'FLAREX',
    family: 'inferno',
    disposition: 'hostile',
    archetype: 'flarex',
    maxHp: 22,
    walkSpeed: 2.3,
    chaseSpeed: 3.4,
    attackDamage: 5,
    attackRange: 14,
    detectRange: 22,
    radius: 0.48,
    height: 1.78,
    biomes: ['Lava Fields', 'Obsidian Highlands'],
    spawnWeight: 10,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    flies: true,
    flyHeight: 3.2,
    rangedAttack: {
      arrowEffect: 'firebolt',
      preferredDist: 9.5,
      cooldown: 2.35,
      projectileSpeed: 15.5,
    },
    attackEffect: 'fire',
    soundVoice: 'flarex',
    xpReward: 12,
    drops: [
      { item: 'ember_shard', min: 1, max: 3 },
      { item: 'magma_cream', min: 0, max: 1, chance: 0.55 },
    ],
    eggPrimary: '#f59e0b',
    eggAccent: '#7c2d12',
    eggDescription: 'Hovering fire-core entity encircled by blazing ember rods that fires scorching bolts.',
  },
  varkun: {
    id: 'varkun',
    displayName: 'VARKUN',
    family: 'inferno',
    disposition: 'neutral',
    archetype: 'varkun',
    maxHp: 24,
    walkSpeed: 2.05,
    chaseSpeed: 3.9,
    attackDamage: 5,
    attackRange: 1.9,
    detectRange: 18,
    radius: 0.42,
    height: 1.92,
    biomes: ['Ember Forest', 'Crimson Caverns'],
    spawnWeight: 11,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    socialGroup: true,
    goldNeutral: true,
    barterable: true,
    soundVoice: 'varkun',
    xpReward: 9,
    drops: [
      { item: 'ember_shard', min: 1, max: 2 },
      { item: 'gold_ingot', min: 0, max: 1, chance: 0.35 },
      { item: 'crossbow', min: 1, max: 1, chance: 0.05 },
    ],
    eggPrimary: '#9a3412',
    eggAccent: '#eab308',
    eggDescription: 'Intelligent tusked Inferno humanoid. Respects gold armor & barters for Gold Ingots.',
  },
  kumbaron: {
    id: 'kumbaron',
    displayName: 'KUMBARON',
    family: 'inferno',
    disposition: 'hostile',
    archetype: 'kumbaron',
    maxHp: 50,
    walkSpeed: 2.0,
    chaseSpeed: 3.95,
    attackDamage: 10,
    attackRange: 2.25,
    detectRange: 20,
    radius: 0.52,
    height: 2.12,
    biomes: ['Ember Forest'],
    spawnWeight: 2,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    socialGroup: true,
    soundVoice: 'kumbaron',
    xpReward: 24,
    drops: [
      { item: 'gold_ingot', min: 1, max: 3 },
      { item: 'obsidian_shard', min: 1, max: 2, chance: 0.7 },
      { item: 'mace', min: 1, max: 1, chance: 0.08 },
      { item: 'inferoid_sword', min: 1, max: 1, chance: 0.04 },
      { item: 'inferoid_spear', min: 1, max: 1, chance: 0.035 },
    ],
    eggPrimary: '#3f1d1d',
    eggAccent: '#f59e0b',
    eggDescription: 'Elite armored bastion warrior wielding a heavy cleaver. Never appeased by gold.',
  },
  kratos: {
    id: 'kratos',
    displayName: 'KRATOS',
    family: 'inferno',
    disposition: 'hostile',
    archetype: 'kratos',
    maxHp: 32,
    walkSpeed: 1.9,
    chaseSpeed: 3.65,
    attackDamage: 7,
    attackRange: 2.2,
    detectRange: 21,
    radius: 0.44,
    height: 2.38,
    biomes: ['Obsidian Highlands', 'Frozen Inferno'],
    spawnWeight: 6,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    attackEffect: 'wither',
    soundVoice: 'kratos',
    xpReward: 16,
    drops: [
      { item: 'bone', min: 1, max: 3 },
      { item: 'obsidian_shard', min: 1, max: 2, chance: 0.65 },
      { item: 'coal', min: 1, max: 2, chance: 0.75 },
    ],
    eggPrimary: '#18181b',
    eggAccent: '#f97316',
    eggDescription: 'Ancient horned skeletal guardian protecting Infernal Fortresses with scorched steel.',
  },
  ghast: {
    id: 'ghast',
    displayName: 'GHAST',
    family: 'inferno',
    disposition: 'hostile',
    archetype: 'ghast',
    maxHp: 18,
    walkSpeed: 1.75,
    chaseSpeed: 2.4,
    attackDamage: 8,
    attackRange: 26,
    detectRange: 30,
    radius: 1.45,
    height: 2.9,
    biomes: ['Ashen Wastes'],
    spawnWeight: 7,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    flies: true,
    flyHeight: 7.5,
    rangedAttack: {
      arrowEffect: 'fireball',
      preferredDist: 16,
      cooldown: 3.6,
      projectileSpeed: 13.0,
    },
    attackEffect: 'fire',
    soundVoice: 'ghast',
    xpReward: 15,
    drops: [
      { item: 'sulfur_dust', min: 1, max: 3 },
      { item: 'gunpowder', min: 1, max: 2 },
    ],
    eggPrimary: '#e5e7eb',
    eggAccent: '#991b1b',
    eggDescription: 'Enormous drifting sky specter that fires explosive Inferno fireballs across open wastes.',
  },
  boarox: {
    id: 'boarox',
    displayName: 'BOAROX',
    family: 'inferno',
    disposition: 'hostile',
    archetype: 'boarox',
    maxHp: 38,
    walkSpeed: 2.1,
    chaseSpeed: 4.35,
    attackDamage: 7,
    attackRange: 2.1,
    detectRange: 17,
    radius: 0.72,
    height: 1.38,
    biomes: ['Ember Forest', 'Crimson Caverns'],
    spawnWeight: 9,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    charges: true,
    soundVoice: 'boarox',
    xpReward: 13,
    drops: [
      { item: 'raw_meat', min: 2, max: 4 },
      { item: 'leather', min: 1, max: 2 },
    ],
    eggPrimary: '#7c2d12',
    eggAccent: '#fca5a5',
    eggDescription: 'Massive horned fungal-forest beast that launches crushing territorial charges.',
  },
  ashwalker: {
    id: 'ashwalker',
    displayName: 'ASHWALKER',
    family: 'inferno',
    disposition: 'passive',
    archetype: 'ashwalker',
    maxHp: 22,
    walkSpeed: 2.15,
    chaseSpeed: 3.6,
    attackDamage: 0,
    attackRange: 0,
    detectRange: 12,
    radius: 0.56,
    height: 1.56,
    biomes: ['Lava Fields', 'Infernal Ocean'],
    spawnWeight: 10,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    lavaWalker: true,
    soundVoice: 'ashwalker',
    xpReward: 5,
    drops: [
      { item: 'string', min: 1, max: 3 },
      { item: 'sulfur_dust', min: 0, max: 1, chance: 0.5 },
    ],
    eggPrimary: '#7f1d1d',
    eggAccent: '#fdba74',
    eggDescription: 'Heat-forged strider capable of walking serenely across open lava lakes.',
  },
  gravemaw: {
    id: 'gravemaw',
    displayName: 'GRAVEMAW',
    family: 'inferno',
    disposition: 'neutral',
    archetype: 'gravemaw',
    maxHp: 24,
    walkSpeed: 1.65,
    chaseSpeed: 3.55,
    attackDamage: 5,
    attackRange: 1.85,
    detectRange: 18,
    radius: 0.4,
    height: 1.92,
    biomes: ['Ashen Wastes', 'Ember Forest', 'Sulfur Marshes'],
    spawnWeight: 11,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    socialGroup: true,
    soundVoice: 'gravemaw',
    xpReward: 8,
    drops: [
      { item: 'gold_ingot', min: 0, max: 1, chance: 0.35 },
      { item: 'bone', min: 1, max: 2, chance: 0.7 },
    ],
    eggPrimary: '#7f4f42',
    eggAccent: '#84cc16',
    eggDescription: 'Undead Inferno wanderer inhabiting ruins. Calm alone, relentless as a provoked pack.',
  },
  endermen: {
    id: 'endermen',
    displayName: 'ENDERMEN',
    family: 'inferno',
    disposition: 'neutral',
    archetype: 'endermen',
    maxHp: 40,
    walkSpeed: 2.2,
    chaseSpeed: 4.9,
    attackDamage: 7,
    attackRange: 2.0,
    detectRange: 26,
    radius: 0.42,
    height: 2.86,
    biomes: ['Crimson Caverns', 'Frozen Inferno', 'The End'],
    spawnWeight: 6,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    teleports: true,
    stareAggro: true,
    soundVoice: 'endermen',
    xpReward: 16,
    drops: [
      { item: 'ender_pearl', min: 1, max: 2 },
      { item: 'obsidian_shard', min: 0, max: 1, chance: 0.45 },
    ],
    eggPrimary: '#09090b',
    eggAccent: '#c084fc',
    eggDescription: 'Tall shadowy teleporter. Drops Ender Pearls and attacks when stared at or struck.',
  },
  meglarox: {
    id: 'meglarox',
    displayName: 'MEGLAROX',
    family: 'inferno',
    disposition: 'hostile',
    archetype: 'meglarox',
    maxHp: 30,
    walkSpeed: 2.15,
    chaseSpeed: 3.9,
    attackDamage: 6,
    attackRange: 11,
    detectRange: 19,
    radius: 0.62,
    height: 1.18,
    biomes: ['Sulfur Marshes'],
    spawnWeight: 10,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    attackEffect: 'poison',
    rangedAttack: {
      arrowEffect: 'poison_spit',
      preferredDist: 6.5,
      cooldown: 3.1,
      projectileSpeed: 13.5,
    },
    soundVoice: 'meglarox',
    xpReward: 13,
    drops: [
      { item: 'sulfur_dust', min: 2, max: 4 },
      { item: 'slime_ball', min: 1, max: 2, chance: 0.65 },
    ],
    eggPrimary: '#365314',
    eggAccent: '#bef264',
    eggDescription: 'Armored Sulfur Marsh predator that spits corrosive poison spores and strikes up close.',
  },
  dracula: {
    id: 'dracula',
    displayName: 'DRACULA',
    family: 'inferno',
    disposition: 'hostile',
    archetype: 'dracula',
    maxHp: 140,
    walkSpeed: 3.2,
    chaseSpeed: 4.8,
    attackDamage: 12,
    attackRange: 28,
    detectRange: 38,
    radius: 1.9,
    height: 3.2,
    biomes: ['Obsidian Highlands'],
    spawnWeight: 1,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    flies: true,
    flyHeight: 9.5,
    bossRare: true,
    attackEffect: 'fire',
    rangedAttack: {
      arrowEffect: 'fireball',
      preferredDist: 17,
      cooldown: 2.4,
      projectileSpeed: 16.5,
    },
    soundVoice: 'dracula',
    xpReward: 85,
    drops: [
      { item: 'crimson_crystal_shard', min: 2, max: 5 },
      { item: 'obsidian_shard', min: 3, max: 6 },
      { item: 'gold_ingot', min: 2, max: 4 },
    ],
    eggPrimary: '#18181b',
    eggAccent: '#dc2626',
    eggDescription: 'Ancient winged Inferno apex dragon. Extremely rare sovereign of Obsidian Highlands & Volcanic Lairs.',
  },
  blaze: {
    id: 'blaze',
    displayName: 'BLAZE',
    family: 'inferno',
    disposition: 'hostile',
    archetype: 'blaze',
    maxHp: 22,
    walkSpeed: 2.3,
    chaseSpeed: 3.4,
    attackDamage: 5,
    attackRange: 13,
    detectRange: 22,
    radius: 0.46,
    height: 1.85,
    biomes: ['Lava Fields', 'Obsidian Highlands', 'Ashen Wastes'],
    spawnWeight: 14,
    spawnTime: 'any',
    naturalSpawn: true,
    fireImmune: true,
    flyHeight: 3.2,
    rangedAttack: {
      arrowEffect: 'fireball',
      preferredDist: 11,
      cooldown: 2.3,
      projectileSpeed: 13.5,
    },
    soundVoice: 'blaze',
    xpReward: 14,
    drops: [
      { item: 'blaze_rod', min: 1, max: 2 },
      { item: 'ember_shard', min: 0, max: 1, chance: 0.35 },
    ],
    eggPrimary: '#f59e0b',
    eggAccent: '#fef08a',
    eggDescription: 'Hovering fiery sentinel orbited by golden rods. Drops Blaze Rods used to craft Eyes of Ender.',
  },
};

/**
 * Primary Stage 1 species list exposed in Creative Spawn Eggs (excludes legacy aliases & tiny split-only defaults except where requested)
 */
export const STAGE1_SPAWN_EGG_SPECIES: MobSpeciesId[] = [
  'cow',
  'sheep',
  'pig',
  'chicken',
  'horse',
  'wolf',
  'fox',
  'rabbit',
  'polar_bear',
  'panda',
  'goat',
  'cat',
  'undead_zombie',
  'baby_zombie',
  'husk',
  'drowned',
  'zombie_villager',
  'baby_zombie_villager',
  'skeleton',
  'stray',
  'bogged',
  'wither_skeleton',
  'spider',
  'cave_spider',
  'spider_jockey',
  'creeper',
  'charged_creeper',
  'slime_large',
  'slime_medium',
  'slime_small',
  'magma_cube_large',
  'magma_cube_medium',
  'magma_cube_small',
  'camel',
  'zebra',
  'deer',
  'grizzly_bear',
  'jungle_bird',
  'snow_owl',
  'ocelot',
  'swamp_frog',
  'crab',
  'cinder_hound',
  'cinder_strider',
  'ash_wraith',
  'ember_stalker',
  'sulfur_hopper',
  'crimson_crawler',
  'abyssal_ray',
  'frostbound_warden',
  'flarex',
  'varkun',
  'kumbaron',
  'kratos',
  'ghast',
  'boarox',
  'ashwalker',
  'gravemaw',
  'endermen',
  'meglarox',
  'dracula',
  'blaze',
];

export function pickWeightedSheepColor(): SheepWoolColor {
  const r = Math.random();
  if (r < 0.72) return 'white';
  if (r < 0.79) return 'light_gray';
  if (r < 0.85) return 'gray';
  if (r < 0.91) return 'black';
  if (r < 0.96) return 'brown';
  if (r < 0.98) return 'pink';
  const extras: SheepWoolColor[] = [
    'red',
    'orange',
    'yellow',
    'lime',
    'green',
    'cyan',
    'light_blue',
    'blue',
    'purple',
    'magenta',
  ];
  return extras[Math.floor(Math.random() * extras.length)];
}

export function pickVariantForSpecies(
  species: MobSpeciesId,
  biome: BiomeType
): { variant: string; markVariant?: string } {
  switch (species) {
    case 'sheep':
      return { variant: pickWeightedSheepColor() };
    case 'wolf': {
      const pool = WOLF_BIOME_COATS[biome] ?? ALL_WOLF_COATS;
      // 80% biome-native coat, 20% wider Bedrock 1.21 variety so players see rich diversity
      const src = Math.random() < 0.8 ? pool : ALL_WOLF_COATS;
      return { variant: src[Math.floor(Math.random() * src.length)] };
    }
    case 'cat':
      return { variant: ALL_CAT_COATS[Math.floor(Math.random() * ALL_CAT_COATS.length)] };
    case 'horse':
      return {
        variant: ALL_HORSE_COATS[Math.floor(Math.random() * ALL_HORSE_COATS.length)],
        markVariant: ALL_HORSE_MARKS[Math.floor(Math.random() * ALL_HORSE_MARKS.length)],
      };
    case 'rabbit': {
      if (biome === 'Snowy Plains' || biome === 'Snowy Mountains') {
        return { variant: Math.random() < 0.7 ? 'white' : 'black_and_white' };
      }
      if (biome === 'Desert') {
        return { variant: 'gold' };
      }
      return { variant: ALL_RABBIT_COATS[Math.floor(Math.random() * ALL_RABBIT_COATS.length)] };
    }
    case 'fox':
      return {
        variant:
          biome === 'Snowy Plains' || biome === 'Snowy Mountains'
            ? 'snow'
            : Math.random() < 0.18
              ? 'snow'
              : 'red',
      };
    case 'panda': {
      // Authentic Bedrock gene weights (brown & weak rarer, playful/lazy/worried/aggressive/normal common)
      const r = Math.random();
      if (r < 0.32) return { variant: 'normal' };
      if (r < 0.48) return { variant: 'lazy' };
      if (r < 0.63) return { variant: 'playful' };
      if (r < 0.77) return { variant: 'worried' };
      if (r < 0.88) return { variant: 'aggressive' };
      if (r < 0.95) return { variant: 'weak' };
      return { variant: 'brown' };
    }
    case 'goat':
      return { variant: Math.random() < 0.1 ? 'screaming' : 'normal' };
    default:
      return { variant: 'default' };
  }
}

export function getWoolBlockForSheepColor(color: string): BlockType {
  if (color === 'red' || color === 'orange' || color === 'pink' || color === 'magenta') {
    return BlockType.WOOL_RED;
  }
  if (color === 'blue' || color === 'light_blue' || color === 'cyan' || color === 'purple') {
    return BlockType.WOOL_BLUE;
  }
  if (color === 'green' || color === 'lime') {
    return BlockType.WOOL_GREEN;
  }
  return BlockType.WOOL_WHITE;
}
