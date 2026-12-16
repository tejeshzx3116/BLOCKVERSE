import * as THREE from 'three';
import {
  CatCoatVariant,
  HorseCoatVariant,
  MobSpeciesId,
  PandaPersonality,
  RabbitCoatVariant,
  SHEEP_WOOL_HEX,
  SheepWoolColor,
  WolfCoatVariant,
} from './mobRegistry';

export interface MobPalette {
  body: string;
  bodyAlt: string;
  head: string;
  snout: string;
  legs: string;
  accent: string;
  eye: string;
  eyePupil: string;
  emissive?: string;
}

const textureCache = new Map<string, THREE.CanvasTexture>();

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shadeHex(hex: string, delta: number): string {
  const [r, g, b] = hexToRgb(hex);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${c(r + delta)},${c(g + delta)},${c(b + delta)})`;
}

function makePixelTexture(
  cacheKey: string,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  w = 16,
  h = 16,
  repeat = false
): THREE.CanvasTexture {
  const existing = textureCache.get(cacheKey);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, h);
  draw(ctx, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;

  textureCache.set(cacheKey, tex);
  return tex;
}

function fillMottled(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseHex: string,
  altHex: string,
  seed: number,
  altRatio = 0.25,
  jitterAmt = 14
) {
  const rand = mulberry32(seed);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hex = rand() < altRatio ? altHex : baseHex;
      const jitter = (rand() - 0.5) * jitterAmt;
      ctx.fillStyle = shadeHex(hex, jitter);
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

const WOLF_PALETTES: Record<WolfCoatVariant, MobPalette> = {
  pale: {
    body: '#d8d5d2',
    bodyAlt: '#b8b3ad',
    head: '#dfdcd8',
    snout: '#c7c1ba',
    legs: '#bcb7b0',
    accent: '#8a8279',
    eye: '#ffffff',
    eyePupil: '#18181b',
  },
  woods: {
    body: '#7f5e46',
    bodyAlt: '#5c412d',
    head: '#8c694f',
    snout: '#cbbca9',
    legs: '#533b2a',
    accent: '#3e2a1c',
    eye: '#ffffff',
    eyePupil: '#18181b',
  },
  ashen: {
    body: '#8894a0',
    bodyAlt: '#5d6875',
    head: '#99a5b2',
    snout: '#cbd2d9',
    legs: '#4c5661',
    accent: '#37414b',
    eye: '#ffffff',
    eyePupil: '#18181b',
  },
  black: {
    body: '#2a2d34',
    bodyAlt: '#1b1d22',
    head: '#32363e',
    snout: '#4a505b',
    legs: '#191b20',
    accent: '#636b78',
    eye: '#f8fafc',
    eyePupil: '#111827',
  },
  chestnut: {
    body: '#6e4934',
    bodyAlt: '#4f3324',
    head: '#7b533c',
    snout: '#a37b5f',
    legs: '#3e271b',
    accent: '#2c1b12',
    eye: '#ffffff',
    eyePupil: '#18181b',
  },
  rusty: {
    body: '#a8592b',
    bodyAlt: '#7e3f1b',
    head: '#b86432',
    snout: '#d9b99b',
    legs: '#6b3315',
    accent: '#3a2217',
    eye: '#ffffff',
    eyePupil: '#18181b',
  },
  spotted: {
    body: '#b48a57',
    bodyAlt: '#473321',
    head: '#bc935e',
    snout: '#dfc49c',
    legs: '#8f693e',
    accent: '#382515',
    eye: '#ffffff',
    eyePupil: '#18181b',
  },
  striped: {
    body: '#b6894b',
    bodyAlt: '#6c4b23',
    head: '#c29454',
    snout: '#e3cca4',
    legs: '#896331',
    accent: '#4a3114',
    eye: '#ffffff',
    eyePupil: '#18181b',
  },
  snowy: {
    body: '#eef4f8',
    bodyAlt: '#cfdce6',
    head: '#f4f8fb',
    snout: '#dce7ef',
    legs: '#c2d1dc',
    accent: '#8ca0b0',
    eye: '#ffffff',
    eyePupil: '#1e293b',
  },
};

const CAT_PALETTES: Record<CatCoatVariant, MobPalette> = {
  tabby: {
    body: '#9c7856',
    bodyAlt: '#5c432c',
    head: '#a5805d',
    snout: '#d6c2a8',
    legs: '#8c6949',
    accent: '#3f2c1b',
    eye: '#a3e635',
    eyePupil: '#111827',
  },
  tuxedo: {
    body: '#1e2026',
    bodyAlt: '#13151a',
    head: '#1e2026',
    snout: '#f1f5f9',
    legs: '#f1f5f9',
    accent: '#f8fafc',
    eye: '#84cc16',
    eyePupil: '#0f172a',
  },
  red: {
    body: '#df8234',
    bodyAlt: '#b85c1b',
    head: '#e68c3e',
    snout: '#f5dfc4',
    legs: '#d87a2e',
    accent: '#f8fafc',
    eye: '#4ade80',
    eyePupil: '#14532d',
  },
  siamese: {
    body: '#e6d8c3',
    bodyAlt: '#cbbba3',
    head: '#4f3d32',
    snout: '#3c2c23',
    legs: '#4a382d',
    accent: '#3b2b22',
    eye: '#38bdf8',
    eyePupil: '#0c4a6e',
  },
  british_shorthair: {
    body: '#8b929c',
    bodyAlt: '#6f7782',
    head: '#949ba5',
    snout: '#adb3bc',
    legs: '#7c838d',
    accent: '#565d67',
    eye: '#facc15',
    eyePupil: '#1e293b',
  },
  calico: {
    body: '#f2ece4',
    bodyAlt: '#d97724',
    head: '#f5f0e8',
    snout: '#ffffff',
    legs: '#ede6dc',
    accent: '#27272a',
    eye: '#eab308',
    eyePupil: '#18181b',
  },
  persian: {
    body: '#efe1cc',
    bodyAlt: '#d9c5a9',
    head: '#f4e8d6',
    snout: '#d9b59c',
    legs: '#e3d2ba',
    accent: '#c4ab8c',
    eye: '#60a5fa',
    eyePupil: '#1e3a8a',
  },
  ragdoll: {
    body: '#f2eee8',
    bodyAlt: '#c9bfb3',
    head: '#d8cfc4',
    snout: '#806d5e',
    legs: '#e6dfd6',
    accent: '#6c5a4c',
    eye: '#38bdf8',
    eyePupil: '#0f172a',
  },
  white: {
    body: '#f4f6f8',
    bodyAlt: '#e2e6eb',
    head: '#ffffff',
    snout: '#f5d0d5',
    legs: '#edf0f3',
    accent: '#cbd5e1',
    eye: '#60a5fa',
    eyePupil: '#1e293b',
  },
  jellie: {
    body: '#98a0a8',
    bodyAlt: '#646c75',
    head: '#a0a8b0',
    snout: '#f8fafc',
    legs: '#f1f5f9',
    accent: '#47505a',
    eye: '#4ade80',
    eyePupil: '#111827',
  },
  black: {
    body: '#1c1d22',
    bodyAlt: '#111216',
    head: '#212228',
    snout: '#2d2f37',
    legs: '#17181d',
    accent: '#3a3d47',
    eye: '#f97316',
    eyePupil: '#111827',
  },
};

const HORSE_PALETTES: Record<HorseCoatVariant, MobPalette> = {
  white: {
    body: '#edeae4',
    bodyAlt: '#dcd7cf',
    head: '#f2efe9',
    snout: '#d8c5be',
    legs: '#dfdad2',
    accent: '#cfc9bf',
    eye: '#1c1917',
    eyePupil: '#000000',
  },
  creamy: {
    body: '#cfa56a',
    bodyAlt: '#ba8f54',
    head: '#d4ab70',
    snout: '#b78950',
    legs: '#966d3c',
    accent: '#ede2ce',
    eye: '#1c1917',
    eyePupil: '#000000',
  },
  chestnut: {
    body: '#9c4e2a',
    bodyAlt: '#7e3b1c',
    head: '#a4542f',
    snout: '#6f3217',
    legs: '#5e2912',
    accent: '#3b1c10',
    eye: '#1c1917',
    eyePupil: '#000000',
  },
  brown: {
    body: '#74482a',
    bodyAlt: '#5c371e',
    head: '#7c4e2e',
    snout: '#4a2b17',
    legs: '#3b2212',
    accent: '#23140b',
    eye: '#1c1917',
    eyePupil: '#000000',
  },
  black: {
    body: '#25262b',
    bodyAlt: '#18191d',
    head: '#2a2c32',
    snout: '#1e1f24',
    legs: '#141518',
    accent: '#0f1013',
    eye: '#111827',
    eyePupil: '#000000',
  },
  gray: {
    body: '#8b9099',
    bodyAlt: '#6c717a',
    head: '#9499a2',
    snout: '#5b6068',
    legs: '#545860',
    accent: '#dfe3e8',
    eye: '#1c1917',
    eyePupil: '#000000',
  },
  dark_brown: {
    body: '#482d1c',
    bodyAlt: '#362013',
    head: '#4f3220',
    snout: '#2c1a0f',
    legs: '#24140b',
    accent: '#180d07',
    eye: '#1c1917',
    eyePupil: '#000000',
  },
};

const RABBIT_PALETTES: Record<RabbitCoatVariant, MobPalette> = {
  brown: {
    body: '#9a7552',
    bodyAlt: '#7b5a3c',
    head: '#a17b57',
    snout: '#e5b8b8',
    legs: '#866343',
    accent: '#e8dfd5',
    eye: '#1f2937',
    eyePupil: '#000000',
  },
  white: {
    body: '#f2f4f7',
    bodyAlt: '#dde2e8',
    head: '#ffffff',
    snout: '#f2b8c6',
    legs: '#e5e9ef',
    accent: '#ffffff',
    eye: '#dc2626',
    eyePupil: '#991b1b',
  },
  black: {
    body: '#272930',
    bodyAlt: '#1a1c21',
    head: '#2c2e36',
    snout: '#5a4e54',
    legs: '#1d1f24',
    accent: '#3e414c',
    eye: '#111827',
    eyePupil: '#000000',
  },
  black_and_white: {
    body: '#f1f3f5',
    bodyAlt: '#24262c',
    head: '#f4f6f8',
    snout: '#ebb4be',
    legs: '#272930',
    accent: '#23252a',
    eye: '#18181b',
    eyePupil: '#000000',
  },
  gold: {
    body: '#d8b679',
    bodyAlt: '#be9a5c',
    head: '#e0bf84',
    snout: '#e7b5a6',
    legs: '#c7a467',
    accent: '#f5e7ca',
    eye: '#1f2937',
    eyePupil: '#000000',
  },
  salt_and_pepper: {
    body: '#8e867c',
    bodyAlt: '#4f4942',
    head: '#999187',
    snout: '#d9b5b0',
    legs: '#6d665d',
    accent: '#d8d2ca',
    eye: '#1f2937',
    eyePupil: '#000000',
  },
};

export function getPaletteForMob(species: MobSpeciesId, variant: string): MobPalette {
  switch (species) {
    case 'cow':
      return {
        body: '#4e3828',
        bodyAlt: '#d6d3cb',
        head: '#59402e',
        snout: '#a39990',
        legs: '#422e20',
        accent: '#d6d3cb',
        eye: '#ffffff',
        eyePupil: '#18181b',
      };
    case 'sheep': {
      const wool = SHEEP_WOOL_HEX[(variant as SheepWoolColor) ?? 'white'] ?? '#eef2f6';
      return {
        body: wool,
        bodyAlt: shadeHex(wool, -18),
        head: '#e3c7b2',
        snout: '#d89b94',
        legs: '#d8baa4',
        accent: wool,
        eye: '#ffffff',
        eyePupil: '#18181b',
      };
    }
    case 'pig':
      return {
        body: '#f19da6',
        bodyAlt: '#df8590',
        head: '#f4a3ac',
        snout: '#e88b97',
        legs: '#dc8590',
        accent: '#a95561',
        eye: '#ffffff',
        eyePupil: '#1f2937',
      };
    case 'chicken':
      return {
        body: '#f2f4f7',
        bodyAlt: '#dce1e8',
        head: '#ffffff',
        snout: '#eab308',
        legs: '#d99a1e',
        accent: '#dc2626',
        eye: '#18181b',
        eyePupil: '#000000',
      };
    case 'horse':
      return HORSE_PALETTES[(variant as HorseCoatVariant) ?? 'brown'] ?? HORSE_PALETTES.brown;
    case 'wolf':
      return WOLF_PALETTES[(variant as WolfCoatVariant) ?? 'pale'] ?? WOLF_PALETTES.pale;
    case 'cat':
      return CAT_PALETTES[(variant as CatCoatVariant) ?? 'tabby'] ?? CAT_PALETTES.tabby;
    case 'rabbit':
      return RABBIT_PALETTES[(variant as RabbitCoatVariant) ?? 'brown'] ?? RABBIT_PALETTES.brown;
    case 'fox':
      if (variant === 'snow') {
        return {
          body: '#eef3f7',
          bodyAlt: '#d7e2ec',
          head: '#f4f8fb',
          snout: '#ffffff',
          legs: '#c2cfd9',
          accent: '#8ca1b2',
          eye: '#1f2937',
          eyePupil: '#000000',
        };
      }
      return {
        body: '#d86d24',
        bodyAlt: '#b55215',
        head: '#e0752a',
        snout: '#f4efe8',
        legs: '#2b2421',
        accent: '#f7f3ed',
        eye: '#22c55e',
        eyePupil: '#111827',
      };
    case 'polar_bear':
      return {
        body: '#eef2f6',
        bodyAlt: '#d9e2ec',
        head: '#f5f8fb',
        snout: '#e3eaf1',
        legs: '#dde5ee',
        accent: '#272a30',
        eye: '#18181b',
        eyePupil: '#000000',
      };
    case 'panda': {
      const isBrown = variant === 'brown';
      return {
        body: '#f0f2f5',
        bodyAlt: isBrown ? '#7c5539' : '#1b1d22',
        head: '#f4f6f8',
        snout: '#e2e6ec',
        legs: isBrown ? '#6d482f' : '#191b20',
        accent: isBrown ? '#6d482f' : '#191b20',
        eye: isBrown ? '#422006' : '#111827',
        eyePupil: '#000000',
      };
    }
    case 'goat':
      return {
        body: '#e6dfd5',
        bodyAlt: '#cfc5b6',
        head: '#ebe5dc',
        snout: '#c7baa8',
        legs: '#bdb09e',
        accent: '#594b3e',
        eye: '#facc15',
        eyePupil: '#1c1917',
      };
    case 'husk':
      return {
        body: '#8b7a5e',
        bodyAlt: '#6c5c43',
        head: '#9c8a6c',
        snout: '#75664d',
        legs: '#5e503c',
        accent: '#c2b08e',
        eye: '#262118',
        eyePupil: '#12100b',
      };
    case 'drowned':
      return {
        body: '#35776c',
        bodyAlt: '#245850',
        head: '#418b7e',
        snout: '#2e685e',
        legs: '#294854',
        accent: '#67f5db',
        eye: '#7efce5',
        eyePupil: '#ccfbf1',
        emissive: '#14b8a6',
      };
    case 'zombie_villager':
    case 'baby_zombie_villager':
      return {
        body: '#5d4232',
        bodyAlt: '#463124',
        head: '#638c4e',
        snout: '#527840',
        legs: '#3f2e24',
        accent: '#7ea664',
        eye: '#dc2626',
        eyePupil: '#7f1d1d',
      };
    case 'undead_zombie':
    case 'zombie':
    case 'baby_zombie':
      return {
        body: '#0c9898',
        bodyAlt: '#097777',
        head: '#588547',
        snout: '#456b37',
        legs: '#3d479c',
        accent: '#4a703b',
        eye: '#162013',
        eyePupil: '#080c07',
      };
    case 'stray':
      return {
        body: '#556b73',
        bodyAlt: '#3d4f57',
        head: '#9eb1b7',
        snout: '#7f9399',
        legs: '#475c63',
        accent: '#d8eff5',
        eye: '#e0f2fe',
        eyePupil: '#bae6fd',
        emissive: '#38bdf8',
      };
    case 'bogged':
      return {
        body: '#6e7e5b',
        bodyAlt: '#4d5c3f',
        head: '#889971',
        snout: '#5c6e4b',
        legs: '#5e6d4d',
        accent: '#a64d36',
        eye: '#1c2416',
        eyePupil: '#090d07',
      };
    case 'wither_skeleton':
      return {
        body: '#25262b',
        bodyAlt: '#16171b',
        head: '#2b2c32',
        snout: '#1d1e23',
        legs: '#1c1d22',
        accent: '#4b4e57',
        eye: '#0f1013',
        eyePupil: '#000000',
      };
    case 'skeleton':
      return {
        body: '#c8c8c8',
        bodyAlt: '#9e9e9e',
        head: '#d6d6d6',
        snout: '#b5b5b5',
        legs: '#b8b8b8',
        accent: '#4a4a4a',
        eye: '#1f2329',
        eyePupil: '#0d0f12',
      };
    case 'cave_spider':
    case 'crawler':
      return {
        body: '#103b45',
        bodyAlt: '#0a272e',
        head: '#154b57',
        snout: '#0d3139',
        legs: '#0d2f38',
        accent: '#ef4444',
        eye: '#ff2424',
        eyePupil: '#7f1d1d',
        emissive: '#ef4444',
      };
    case 'spider':
    case 'spider_jockey':
      return {
        body: '#2b252a',
        bodyAlt: '#1a161a',
        head: '#332c32',
        snout: '#211c21',
        legs: '#231e23',
        accent: '#c81e28',
        eye: '#ff2222',
        eyePupil: '#7f1d1d',
        emissive: '#dc2626',
      };
    case 'creeper':
    case 'charged_creeper':
      return {
        body: '#32a838',
        bodyAlt: '#1e7823',
        head: '#3bb541',
        snout: '#228228',
        legs: '#25872b',
        accent: '#121518',
        eye: '#0d0f12',
        eyePupil: '#000000',
      };
    case 'slime_large':
    case 'slime_medium':
    case 'slime_small':
      return {
        body: '#67c253',
        bodyAlt: '#489937',
        head: '#76d162',
        snout: '#489937',
        legs: '#489937',
        accent: '#23591b',
        eye: '#1a4214',
        eyePupil: '#0d260a',
      };
    case 'magma_cube_large':
    case 'magma_cube_medium':
    case 'magma_cube_small':
      return {
        body: '#2c1111',
        bodyAlt: '#4a1810',
        head: '#381412',
        snout: '#f97316',
        legs: '#240d0d',
        accent: '#facc15',
        eye: '#facc15',
        eyePupil: '#f97316',
        emissive: '#ea580c',
      };
  }
}

/**
 * Generates crisp 16x16 Minecraft-style face texture for a mob species + variant + mood state
 */
export function getMobFaceTexture(
  species: MobSpeciesId,
  variant: string,
  state: 'normal' | 'angry' | 'sleeping' | 'sheared' = 'normal'
): THREE.CanvasTexture {
  const key = `face:${species}:${variant}:${state}`;
  const pal = getPaletteForMob(species, variant);
  return makePixelTexture(key, (ctx, w, h) => {
    const seed = hashString(key);
    // Base face fill
    fillMottled(ctx, w, h, pal.head, pal.bodyAlt, seed, species === 'creeper' || species === 'charged_creeper' ? 0.42 : 0.16, 12);

    // Species-specific pixel facial features
    if (species === 'creeper' || species === 'charged_creeper') {
      // Iconic Minecraft Creeper camo + face
      const camo = ['#58cf5d', '#248f29', '#17661c', '#76e07a'];
      const rand = mulberry32(seed + 9);
      for (let i = 0; i < 36; i++) {
        ctx.fillStyle = camo[Math.floor(rand() * camo.length)];
        ctx.fillRect(Math.floor(rand() * 16), Math.floor(rand() * 16), 2, 2);
      }
      ctx.fillStyle = '#0d0f12';
      // Eyes
      ctx.fillRect(3, 4, 4, 4);
      ctx.fillRect(9, 4, 4, 4);
      // Iconic Creeper frown
      ctx.fillRect(6, 7, 4, 3);
      ctx.fillRect(5, 9, 6, 4);
      ctx.fillRect(5, 12, 2, 3);
      ctx.fillRect(9, 12, 2, 3);
      return;
    }

    if (species === 'spider' || species === 'cave_spider' || species === 'crawler' || species === 'spider_jockey') {
      // 8 glowing red Minecraft spider eyes + mandibles
      ctx.fillStyle = '#ff1f1f';
      ctx.fillRect(2, 6, 3, 2);
      ctx.fillRect(11, 6, 3, 2);
      ctx.fillRect(5, 8, 2, 2);
      ctx.fillRect(9, 8, 2, 2);
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(2, 6, 1, 1);
      ctx.fillRect(11, 6, 1, 1);
      ctx.fillRect(5, 8, 1, 1);
      ctx.fillRect(9, 8, 1, 1);
      // Chelicerae fangs
      ctx.fillStyle = '#120f12';
      ctx.fillRect(4, 12, 3, 3);
      ctx.fillRect(9, 12, 3, 3);
      return;
    }

    if (species === 'skeleton' || species === 'stray' || species === 'bogged' || species === 'wither_skeleton') {
      if (species === 'bogged') {
        // Mossy patches on Bogged skull
        ctx.fillStyle = '#4e7a34';
        ctx.fillRect(0, 0, 16, 3);
        ctx.fillRect(1, 3, 4, 2);
        ctx.fillRect(11, 2, 4, 3);
      }
      ctx.fillStyle = pal.eye;
      ctx.fillRect(2, 6, 4, 3);
      ctx.fillRect(10, 6, 4, 3);
      // Nasal cavity
      ctx.fillStyle = species === 'wither_skeleton' ? '#101114' : '#575757';
      ctx.fillRect(7, 9, 2, 2);
      // Grimacing skull jaw
      ctx.fillStyle = species === 'wither_skeleton' ? '#0f1014' : '#3a3a3a';
      ctx.fillRect(3, 12, 10, 2);
      ctx.fillStyle = pal.head;
      ctx.fillRect(5, 12, 1, 2);
      ctx.fillRect(8, 12, 1, 2);
      ctx.fillRect(11, 12, 1, 2);
      return;
    }

    if (
      species === 'undead_zombie' ||
      species === 'zombie' ||
      species === 'baby_zombie' ||
      species === 'husk' ||
      species === 'drowned' ||
      species === 'zombie_villager' ||
      species === 'baby_zombie_villager'
    ) {
      // Hairline / brow
      ctx.fillStyle = species === 'drowned' ? '#1f4a43' : species === 'husk' ? '#5e4f3a' : '#3d5e31';
      ctx.fillRect(0, 0, 16, 3);
      if (species === 'drowned') {
        // Glowing turquoise Drowned eyes & mouth
        ctx.fillStyle = '#5eead4';
        ctx.fillRect(2, 7, 4, 2);
        ctx.fillRect(10, 7, 4, 2);
        ctx.fillStyle = '#2dd4bf';
        ctx.fillRect(6, 11, 4, 2);
      } else {
        ctx.fillStyle = pal.eye;
        ctx.fillRect(2, 7, 4, 2);
        ctx.fillRect(10, 7, 4, 2);
        ctx.fillStyle = shadeHex(pal.head, -28);
        ctx.fillRect(6, 11, 4, 2);
      }
      if (species === 'zombie_villager' || species === 'baby_zombie_villager') {
        // Unibrow
        ctx.fillStyle = '#2b3d22';
        ctx.fillRect(2, 5, 12, 2);
      }
      return;
    }

    if (species === 'panda') {
      const p = variant as PandaPersonality;
      const patch = pal.accent;
      // Panda black/brown eye patches
      ctx.fillStyle = patch;
      ctx.fillRect(2, 5, 4, 4);
      ctx.fillRect(10, 5, 4, 4);
      // Personality expressions!
      if (p === 'aggressive') {
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(3, 7, 2, 1);
        ctx.fillRect(11, 7, 2, 1);
        // Slanted angry brow
        ctx.fillStyle = patch;
        ctx.fillRect(5, 6, 1, 1);
        ctx.fillRect(10, 6, 1, 1);
      } else if (p === 'worried') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(3, 6, 2, 2);
        ctx.fillRect(11, 6, 2, 2);
        ctx.fillStyle = '#111827';
        ctx.fillRect(4, 7, 1, 1);
        ctx.fillRect(11, 7, 1, 1);
      } else if (p === 'lazy') {
        ctx.fillStyle = '#d1d5db';
        ctx.fillRect(3, 7, 2, 1);
        ctx.fillRect(11, 7, 2, 1);
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(3, 6, 2, 2);
        ctx.fillRect(11, 6, 2, 2);
        ctx.fillStyle = '#111827';
        ctx.fillRect(3, 6, 1, 1);
        ctx.fillRect(12, 6, 1, 1);
      }
      // Snout & nose
      ctx.fillStyle = patch;
      ctx.fillRect(6, 9, 4, 2);
      if (p === 'weak') {
        // Cute runny nose droplet for weak panda
        ctx.fillStyle = '#84cc16';
        ctx.fillRect(8, 11, 2, 2);
      } else if (p === 'playful') {
        // Happy pink tongue
        ctx.fillStyle = '#f472b6';
        ctx.fillRect(7, 12, 2, 2);
      }
      return;
    }

    if (species === 'wolf') {
      // Forehead marking
      ctx.fillStyle = pal.bodyAlt;
      ctx.fillRect(0, 0, 16, 4);
      if (state === 'angry') {
        // Angry red wolf eyes + furrowed brow!
        ctx.fillStyle = '#18181b';
        ctx.fillRect(2, 5, 4, 2);
        ctx.fillRect(10, 5, 4, 2);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(3, 7, 3, 2);
        ctx.fillRect(10, 7, 3, 2);
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(2, 7, 4, 2);
        ctx.fillRect(10, 7, 4, 2);
        ctx.fillStyle = pal.eyePupil;
        ctx.fillRect(4, 7, 2, 2);
        ctx.fillRect(10, 7, 2, 2);
      }
      ctx.fillStyle = pal.snout;
      ctx.fillRect(5, 10, 6, 5);
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(6, 10, 4, 2);
      return;
    }

    if (species === 'fox') {
      // White lower cheeks
      ctx.fillStyle = pal.snout;
      ctx.fillRect(0, 10, 16, 6);
      if (state === 'sleeping') {
        ctx.fillStyle = '#1c1917';
        ctx.fillRect(2, 8, 4, 1);
        ctx.fillRect(10, 8, 4, 1);
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(2, 7, 4, 2);
        ctx.fillRect(10, 7, 4, 2);
        ctx.fillStyle = '#1c1917';
        ctx.fillRect(4, 7, 2, 2);
        ctx.fillRect(10, 7, 2, 2);
      }
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(6, 11, 4, 2);
      return;
    }

    if (species === 'cat') {
      if (state === 'sleeping') {
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(2, 7, 4, 1);
        ctx.fillRect(10, 7, 4, 1);
      } else {
        ctx.fillStyle = pal.eye;
        ctx.fillRect(2, 6, 4, 3);
        ctx.fillRect(10, 6, 4, 3);
        ctx.fillStyle = pal.eyePupil;
        ctx.fillRect(4, 6, 1, 3);
        ctx.fillRect(11, 6, 1, 3);
      }
      ctx.fillStyle = pal.snout;
      ctx.fillRect(5, 10, 6, 4);
      ctx.fillStyle = '#f48fb1';
      ctx.fillRect(7, 10, 2, 2);
      return;
    }

    if (species === 'sheep') {
      // Woolly top fringe on forehead
      if (state !== 'sheared') {
        ctx.fillStyle = pal.accent;
        ctx.fillRect(0, 0, 16, 4);
        ctx.fillRect(0, 4, 2, 4);
        ctx.fillRect(14, 4, 2, 4);
      }
      // Classic wide-set Minecraft sheep eyes
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(2, 7, 4, 2);
      ctx.fillRect(10, 7, 4, 2);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(2, 7, 2, 2);
      ctx.fillRect(12, 7, 2, 2);
      ctx.fillStyle = pal.snout;
      ctx.fillRect(5, 11, 6, 3);
      return;
    }

    if (species === 'pig') {
      // Classic side-set Minecraft pig eyes + snout
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(1, 6, 4, 2);
      ctx.fillRect(11, 6, 4, 2);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(1, 6, 2, 2);
      ctx.fillRect(13, 6, 2, 2);
      ctx.fillStyle = pal.snout;
      ctx.fillRect(4, 9, 8, 5);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(5, 10, 2, 2);
      ctx.fillRect(9, 10, 2, 2);
      return;
    }

    if (species === 'cow') {
      // White patch on forehead
      ctx.fillStyle = '#d8d5cd';
      ctx.fillRect(4, 0, 7, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(1, 6, 3, 2);
      ctx.fillRect(12, 6, 3, 2);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(1, 6, 2, 2);
      ctx.fillRect(13, 6, 2, 2);
      ctx.fillStyle = pal.snout;
      ctx.fillRect(3, 10, 10, 5);
      ctx.fillStyle = '#3f3834';
      ctx.fillRect(5, 11, 2, 2);
      ctx.fillRect(9, 11, 2, 2);
      return;
    }

    if (species === 'goat') {
      // Iconic horizontal rectangular goat pupils!
      ctx.fillStyle = pal.eye;
      ctx.fillRect(1, 6, 4, 2);
      ctx.fillRect(11, 6, 4, 2);
      ctx.fillStyle = pal.eyePupil;
      ctx.fillRect(2, 6, 2, 1);
      ctx.fillRect(12, 6, 2, 1);
      ctx.fillStyle = '#5c4b3c';
      ctx.fillRect(6, 11, 4, 2);
      return;
    }

    if (species === 'slime_large' || species === 'slime_medium' || species === 'slime_small') {
      ctx.fillStyle = pal.eye;
      ctx.fillRect(3, 5, 3, 3);
      ctx.fillRect(10, 5, 3, 3);
      ctx.fillRect(7, 10, 2, 2);
      return;
    }

    if (species === 'magma_cube_large' || species === 'magma_cube_medium' || species === 'magma_cube_small') {
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(0, 4, 16, 1);
      ctx.fillRect(0, 11, 16, 1);
      // Glowing molten eyes
      ctx.fillStyle = '#facc15';
      ctx.fillRect(3, 6, 3, 2);
      ctx.fillRect(10, 6, 3, 2);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(4, 6, 2, 2);
      ctx.fillRect(10, 6, 2, 2);
      return;
    }

    // Default crisp animal face (Horse, Chicken, Rabbit, Polar Bear)
    ctx.fillStyle = pal.eye;
    ctx.fillRect(2, 6, 3, 3);
    ctx.fillRect(11, 6, 3, 3);
    ctx.fillStyle = pal.eyePupil;
    ctx.fillRect(3, 7, 1, 2);
    ctx.fillRect(12, 7, 1, 2);
    ctx.fillStyle = pal.snout;
    ctx.fillRect(5, 10, 6, 4);
    if (species === 'polar_bear' || species === 'rabbit') {
      ctx.fillStyle = species === 'polar_bear' ? '#1c1917' : '#d68294';
      ctx.fillRect(6, 10, 4, 2);
    }
  });
}

/**
 * Generates crisp 16x16 body/coat texture including cow spots, horse markings, calico patches, skeleton ribcage, creeper camo, etc.
 */
export function getMobBodyTexture(
  species: MobSpeciesId,
  variant: string,
  markVariant?: string,
  sheared = false
): THREE.CanvasTexture {
  const key = `body:${species}:${variant}:${markVariant ?? 'none'}:${sheared ? 'sh' : 'fl'}`;
  const pal = getPaletteForMob(species, variant);
  return makePixelTexture(key, (ctx, w, h) => {
    const seed = hashString(key);
    const baseColor = species === 'sheep' && sheared ? '#e2c5af' : pal.body;
    const altColor = species === 'sheep' && sheared ? '#d0b29b' : pal.bodyAlt;
    fillMottled(ctx, w, h, baseColor, altColor, seed, 0.24, 14);

    if (species === 'cow') {
      // Iconic white cow blotches
      ctx.fillStyle = '#dbd7cf';
      ctx.fillRect(2, 2, 5, 4);
      ctx.fillRect(9, 8, 6, 5);
      ctx.fillRect(1, 11, 4, 4);
    } else if (species === 'panda') {
      // Classic Panda shoulder saddle band
      ctx.fillStyle = pal.accent;
      ctx.fillRect(0, 0, 16, 5);
      ctx.fillRect(0, 13, 16, 3);
    } else if (species === 'cat' && variant === 'calico') {
      ctx.fillStyle = '#d97724';
      ctx.fillRect(2, 2, 5, 5);
      ctx.fillRect(10, 9, 5, 5);
      ctx.fillStyle = '#27272a';
      ctx.fillRect(9, 2, 5, 4);
      ctx.fillRect(2, 10, 4, 4);
    } else if (species === 'cat' && variant === 'tabby') {
      ctx.fillStyle = pal.bodyAlt;
      for (let y = 2; y < 15; y += 3) {
        ctx.fillRect(0, y, 16, 1);
      }
    } else if (species === 'wolf' && variant === 'spotted') {
      ctx.fillStyle = pal.bodyAlt;
      ctx.fillRect(2, 3, 3, 3);
      ctx.fillRect(10, 4, 3, 2);
      ctx.fillRect(6, 9, 4, 3);
      ctx.fillRect(11, 11, 3, 3);
    } else if (species === 'wolf' && variant === 'striped') {
      ctx.fillStyle = pal.bodyAlt;
      for (let y = 1; y < 16; y += 3) ctx.fillRect(0, y, 16, 1);
    } else if (species === 'horse' && markVariant && markVariant !== 'none') {
      if (markVariant === 'white_field') {
        ctx.fillStyle = '#f2efe9';
        ctx.fillRect(2, 3, 6, 5);
        ctx.fillRect(8, 8, 7, 6);
      } else if (markVariant === 'white_dots') {
        ctx.fillStyle = '#f4f1eb';
        for (let i = 0; i < 12; i++) {
          ctx.fillRect((i * 5 + 2) % 14, (i * 3 + 1) % 14, 2, 2);
        }
      } else if (markVariant === 'black_dots') {
        ctx.fillStyle = '#201e1c';
        for (let i = 0; i < 12; i++) {
          ctx.fillRect((i * 5 + 1) % 14, (i * 3 + 2) % 14, 2, 2);
        }
      } else if (markVariant === 'white_socks') {
        ctx.fillStyle = '#f4f1eb';
        ctx.fillRect(0, 12, 16, 4);
      }
    } else if (species === 'skeleton' || species === 'stray' || species === 'bogged' || species === 'wither_skeleton') {
      // Ribcage stripes!
      ctx.fillStyle = species === 'wither_skeleton' ? '#101114' : '#3a3c40';
      ctx.fillRect(2, 3, 12, 2);
      ctx.fillRect(2, 7, 12, 2);
      ctx.fillRect(2, 11, 12, 2);
      ctx.fillStyle = pal.head;
      ctx.fillRect(7, 1, 2, 14);
      if (species === 'stray') {
        ctx.fillStyle = '#475f68';
        ctx.fillRect(0, 0, 16, 4);
      } else if (species === 'bogged') {
        ctx.fillStyle = '#4f7a35';
        ctx.fillRect(0, 0, 16, 3);
        ctx.fillRect(2, 8, 4, 3);
      }
    } else if (species === 'husk') {
      // Desert mummy bandages
      ctx.fillStyle = '#b9a684';
      ctx.fillRect(0, 3, 16, 2);
      ctx.fillRect(0, 9, 16, 2);
      ctx.fillRect(0, 13, 16, 1);
    } else if (species === 'drowned') {
      // Sea-moss & bioluminescent veins
      ctx.fillStyle = '#5eead4';
      ctx.fillRect(3, 4, 2, 5);
      ctx.fillRect(11, 6, 2, 6);
    } else if (species === 'creeper' || species === 'charged_creeper') {
      const camo = ['#58cf5d', '#248f29', '#17661c', '#76e07a'];
      const rand = mulberry32(seed + 19);
      for (let i = 0; i < 42; i++) {
        ctx.fillStyle = camo[Math.floor(rand() * camo.length)];
        ctx.fillRect(Math.floor(rand() * 16), Math.floor(rand() * 16), 2, 2);
      }
    } else if (species === 'magma_cube_large' || species === 'magma_cube_medium' || species === 'magma_cube_small') {
      // Volcanic cracks
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(0, 5, 16, 1);
      ctx.fillRect(0, 11, 16, 1);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(3, 5, 4, 1);
      ctx.fillRect(9, 11, 5, 1);
    }
  });
}

/**
 * Repeating animated lightning energy aura texture for Charged Creepers
 */
export function getChargedAuraTexture(): THREE.CanvasTexture {
  return makePixelTexture(
    'fx:charged_creeper_aura',
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.92)';
      // Jagged diagonal electric arcs
      for (let i = 0; i < 16; i++) {
        ctx.fillRect((i * 2) % 16, i, 2, 1);
        ctx.fillRect((i * 2 + 8) % 16, (i + 4) % 16, 1, 2);
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.fillRect(4, 3, 2, 2);
      ctx.fillRect(11, 10, 2, 2);
    },
    16,
    16,
    true
  );
}

export function disposeMobSkinCache() {
  for (const tex of textureCache.values()) {
    tex.dispose();
  }
  textureCache.clear();
}
