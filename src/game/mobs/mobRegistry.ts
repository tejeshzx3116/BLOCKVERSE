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
  | 'magma_cube_small';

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
  | 'magma_cube';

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
  | 'egg';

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
  Desert: ['striped', 'spotted'],
  Mountains: ['ashen', 'black', 'woods'],
  'Snowy Peaks': ['snowy', 'ashen'],
  River: ['pale', 'rusty'],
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
    | 'magma_cube';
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
    arrowEffect: 'none' | 'slowness' | 'poison';
    preferredDist: number;
    cooldown: number;
  };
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
  attackEffect?: 'hunger' | 'poison' | 'wither';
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
    biomes: ['Plains', 'Forest', 'River'],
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
    biomes: ['Plains', 'Forest', 'Mountains'],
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
    biomes: ['Plains', 'Forest'],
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
    biomes: ['Plains', 'Forest', 'River'],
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
    biomes: ['Plains'],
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
    biomes: ['Forest', 'Plains', 'Mountains', 'Snowy Peaks', 'Desert'],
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
    biomes: ['Forest', 'Snowy Peaks'],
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
    biomes: ['Plains', 'Desert', 'Snowy Peaks', 'Forest'],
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
    biomes: ['Snowy Peaks'],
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
    biomes: ['Forest'],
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
    biomes: ['Mountains', 'Snowy Peaks'],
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
    biomes: ['Plains', 'Forest'],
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
    biomes: ['Plains', 'Forest', 'Mountains', 'River', 'Snowy Peaks'],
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
    biomes: ['Plains', 'Forest', 'Mountains'],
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
    biomes: ['Desert'],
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
    biomes: ['River', 'Plains'],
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
    displayName: 'Skeleton',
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
    biomes: ['Plains', 'Forest', 'Desert', 'Mountains'],
    spawnWeight: 10,
    spawnTime: 'night',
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
    biomes: ['Snowy Peaks'],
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
    biomes: ['River', 'Forest'],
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
    biomes: ['Mountains'],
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
    biomes: ['Plains', 'Forest', 'Desert', 'Mountains'],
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
    biomes: ['Mountains', 'Forest'],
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
    biomes: ['Plains', 'Forest', 'Desert', 'Mountains'],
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
    biomes: ['River', 'Plains'],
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
    biomes: ['River', 'Plains'],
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
    displayName: 'Magma Cube',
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
    biomes: ['Mountains', 'Desert'],
    spawnWeight: 3,
    spawnTime: 'night',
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
    displayName: 'Magma Cube',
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
    biomes: ['Mountains'],
    spawnWeight: 2,
    spawnTime: 'night',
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
    displayName: 'Magma Cube',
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
      if (biome === 'Snowy Peaks') {
        return { variant: Math.random() < 0.7 ? 'white' : 'black_and_white' };
      }
      if (biome === 'Desert') {
        return { variant: 'gold' };
      }
      return { variant: ALL_RABBIT_COATS[Math.floor(Math.random() * ALL_RABBIT_COATS.length)] };
    }
    case 'fox':
      return { variant: biome === 'Snowy Peaks' ? 'snow' : Math.random() < 0.18 ? 'snow' : 'red' };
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
