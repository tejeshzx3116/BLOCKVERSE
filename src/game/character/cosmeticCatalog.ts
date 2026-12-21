export const COSMETIC_CATALOG_VERSION = '1.0.0';

export type AvatarMode = 'classic' | 'custom';

export type CosmeticCategory =
  | 'hairstyle'
  | 'headwear'
  | 'face_accessory'
  | 'shirt'
  | 'jacket'
  | 'hoodie'
  | 'trousers'
  | 'shorts'
  | 'shoes'
  | 'boots'
  | 'back_accessory'
  | 'special_accessory'
  | 'complete_outfit';

export type CosmeticRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type PlayerAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'swim'
  | 'sneak'
  | 'mine'
  | 'place'
  | 'attack'
  | 'hurt'
  | 'death'
  | 'wave'
  | 'portal_fly';

export interface CosmeticCategoryMeta {
  id: CosmeticCategory;
  label: string;
  slotGroup: 'head' | 'body' | 'legs' | 'feet' | 'accessories' | 'outfits';
}

export const COSMETIC_CATEGORIES: CosmeticCategoryMeta[] = [
  { id: 'complete_outfit', label: 'Complete Outfits', slotGroup: 'outfits' },
  { id: 'hairstyle', label: 'Hairstyles', slotGroup: 'head' },
  { id: 'headwear', label: 'Headwear', slotGroup: 'head' },
  { id: 'face_accessory', label: 'Face Accessories', slotGroup: 'head' },
  { id: 'shirt', label: 'Shirts', slotGroup: 'body' },
  { id: 'jacket', label: 'Jackets', slotGroup: 'body' },
  { id: 'hoodie', label: 'Hoodies', slotGroup: 'body' },
  { id: 'trousers', label: 'Trousers', slotGroup: 'legs' },
  { id: 'shorts', label: 'Shorts', slotGroup: 'legs' },
  { id: 'shoes', label: 'Shoes', slotGroup: 'feet' },
  { id: 'boots', label: 'Boots', slotGroup: 'feet' },
  { id: 'back_accessory', label: 'Back Accessories', slotGroup: 'accessories' },
  { id: 'special_accessory', label: 'Special Accessories', slotGroup: 'accessories' },
];

export interface CosmeticItemDef {
  id: string;
  name: string;
  category: CosmeticCategory;
  rarity: CosmeticRarity;
  availability: 'unlocked' | 'featured';
  priceLabel: string; // Display-only future-proof label (all items currently free/unlocked)
  primaryColor: string;
  secondaryColor?: string;
  accentColor?: string;
  style: string; // Model geometry variant
  description: string;
  outfitPreset?: Partial<EquippedCosmetics>;
}

export interface ClassicSkinDef {
  id: string;
  name: string;
  rarity: CosmeticRarity;
  description: string;
  skinTone: string;
  hairColor: string;
  eyeColor: string;
  shirtColor: string;
  sleeveColor: string;
  pantsColor: string;
  shoeColor: string;
  accentColor: string;
  pattern: 'ranger' | 'miner' | 'explorer' | 'frost' | 'ember' | 'pilot' | 'botanist' | 'guardian';
}

export interface SkinToneSwatch {
  id: string;
  name: string;
  hex: string;
}

export const SKIN_TONES: SkinToneSwatch[] = [
  { id: 'porcelain', name: 'Light', hex: '#f7d7be' },
  { id: 'warm', name: 'Warm', hex: '#f0c49b' },
  { id: 'olive', name: 'Sand', hex: '#d8a678' },
  { id: 'bronze', name: 'Bronze', hex: '#b57c50' },
  { id: 'espresso', name: 'Deep', hex: '#7c4d32' },
  { id: 'obsidian', name: 'Rich', hex: '#4f3020' },
];

export type EquippedCosmetics = Partial<Record<CosmeticCategory, string>>;

export interface SavedOutfitPreset {
  id: string;
  name: string;
  avatarMode: AvatarMode;
  activeSkinId: string;
  skinTone: string;
  equipped: EquippedCosmetics;
}

export interface PlayerAppearancePayload {
  mode: AvatarMode;
  skinId: string;
  skinTone: string;
  hairstyle: string;
  headwear: string;
  faceAccessory: string;
  shirt: string;
  jacket: string;
  hoodie: string;
  trousers: string;
  shorts: string;
  shoes: string;
  boots: string;
  backAccessory: string;
  specialAccessory: string;
  completeOutfit: string;
}

export interface WardrobeStateData {
  avatarMode: AvatarMode;
  activeSkinId: string;
  skinTone: string;
  equipped: EquippedCosmetics;
  outfits: SavedOutfitPreset[];
}

export const CLASSIC_SKINS: ClassicSkinDef[] = [
  {
    id: 'classic_ranger',
    name: 'Emerald Ranger',
    rarity: 'common',
    description: 'Signature BLOCKVERSE woodland tunic and field pack strap.',
    skinTone: '#f0c49b',
    hairColor: '#3f2a1d',
    eyeColor: '#22c55e',
    shirtColor: '#226f4c',
    sleeveColor: '#2b865c',
    pantsColor: '#2b3948',
    shoeColor: '#3b2b20',
    accentColor: '#4ade80',
    pattern: 'ranger',
  },
  {
    id: 'classic_miner',
    name: 'Deepstone Miner',
    rarity: 'common',
    description: 'Reinforced slate jacket with brass harness buckles.',
    skinTone: '#d8a678',
    hairColor: '#231f20',
    eyeColor: '#38bdf8',
    shirtColor: '#4a5568',
    sleeveColor: '#364152',
    pantsColor: '#252c37',
    shoeColor: '#1f1f24',
    accentColor: '#f59e0b',
    pattern: 'miner',
  },
  {
    id: 'classic_explorer',
    name: 'Canyon Explorer',
    rarity: 'uncommon',
    description: 'Sun-bleached desert shirt built for long expeditions.',
    skinTone: '#b57c50',
    hairColor: '#1e1612',
    eyeColor: '#f59e0b',
    shirtColor: '#d9a066',
    sleeveColor: '#c48a4f',
    pantsColor: '#5c4b37',
    shoeColor: '#3c2e21',
    accentColor: '#ef4444',
    pattern: 'explorer',
  },
  {
    id: 'classic_frost',
    name: 'Glacier Scout',
    rarity: 'rare',
    description: 'Insulated arctic parka trimmed with icy sky highlights.',
    skinTone: '#f7d7be',
    hairColor: '#cbd5e1',
    eyeColor: '#0ea5e9',
    shirtColor: '#dbeafe',
    sleeveColor: '#93c5fd',
    pantsColor: '#1e3a5f',
    shoeColor: '#0f172a',
    accentColor: '#38bdf8',
    pattern: 'frost',
  },
  {
    id: 'classic_ember',
    name: 'Volcano Smith',
    rarity: 'epic',
    description: 'Charcoal forge apron lit by molten amber seams.',
    skinTone: '#7c4d32',
    hairColor: '#18181b',
    eyeColor: '#fb923c',
    shirtColor: '#27272a',
    sleeveColor: '#3f3f46',
    pantsColor: '#18181b',
    shoeColor: '#292524',
    accentColor: '#f97316',
    pattern: 'ember',
  },
  {
    id: 'classic_botanist',
    name: 'Jungle Botanist',
    rarity: 'uncommon',
    description: 'Leaf-woven field vest with mossy cuffs and sun scarf.',
    skinTone: '#d8a678',
    hairColor: '#5b3a24',
    eyeColor: '#10b981',
    shirtColor: '#4d7c0f',
    sleeveColor: '#3f6212',
    pantsColor: '#365314',
    shoeColor: '#422006',
    accentColor: '#a3e635',
    pattern: 'botanist',
  },
  {
    id: 'classic_pilot',
    name: 'Skyline Aviator',
    rarity: 'rare',
    description: 'Leather flight jacket paired with crisp ivory scarf.',
    skinTone: '#f0c49b',
    hairColor: '#6b4423',
    eyeColor: '#6366f1',
    shirtColor: '#78350f',
    sleeveColor: '#92400e',
    pantsColor: '#334155',
    shoeColor: '#1c1917',
    accentColor: '#fde68a',
    pattern: 'pilot',
  },
  {
    id: 'classic_guardian',
    name: 'Obsidian Sentinel',
    rarity: 'legendary',
    description: 'Ceremonial dark basalt plating with radiant emerald trim.',
    skinTone: '#4f3020',
    hairColor: '#0f172a',
    eyeColor: '#34d399',
    shirtColor: '#111827',
    sleeveColor: '#1f2937',
    pantsColor: '#0b1120',
    shoeColor: '#0f172a',
    accentColor: '#10b981',
    pattern: 'guardian',
  },
];

export const COSMETIC_ITEMS: CosmeticItemDef[] = [
  // Hairstyles
  { id: 'hair_short', name: 'Cropped Trail', category: 'hairstyle', rarity: 'common', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#3d281a', style: 'short', description: 'Clean everyday adventurer cut.' },
  { id: 'hair_spiky', name: 'Windburst Spikes', category: 'hairstyle', rarity: 'uncommon', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#1e293b', secondaryColor: '#38bdf8', style: 'spiky', description: 'Swept-up peaks built for high winds.' },
  { id: 'hair_long', name: 'River Wave', category: 'hairstyle', rarity: 'common', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#6c3e26', style: 'long', description: 'Layered hair draping past the shoulders.' },
  { id: 'hair_bun', name: 'Top Knot', category: 'hairstyle', rarity: 'uncommon', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#1f1b18', style: 'bun', description: 'Tied back high for clear sightlines.' },
  { id: 'hair_ponytail', name: 'High Ponytail', category: 'hairstyle', rarity: 'common', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#92400e', style: 'ponytail', description: 'Athletic ponytail flowing behind.' },
  { id: 'hair_frost', name: 'Frost Fade', category: 'hairstyle', rarity: 'rare', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#e2e8f0', secondaryColor: '#93c5fd', style: 'spiky', description: 'Pale icy tips inspired by snowy peaks.' },

  // Headwear
  { id: 'hat_cap', name: 'Emerald Field Cap', category: 'headwear', rarity: 'common', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#166534', secondaryColor: '#4ade80', style: 'cap', description: 'Forward-brim canvas cap.' },
  { id: 'hat_beanie', name: 'Alpine Beanie', category: 'headwear', rarity: 'common', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#b91c1c', secondaryColor: '#f8fafc', style: 'beanie', description: 'Warm knitted cap with cuffed rim.' },
  { id: 'hat_miner', name: 'Lantern Hardhat', category: 'headwear', rarity: 'rare', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#f59e0b', accentColor: '#fef08a', style: 'hardhat', description: 'Sturdy excavation helmet with glowing lamp.' },
  { id: 'hat_crown', name: 'Sovereign Crown', category: 'headwear', rarity: 'legendary', availability: 'featured', priceLabel: 'Free', primaryColor: '#eab308', accentColor: '#34d399', style: 'crown', description: 'Faceted gold crown inset with emeralds.' },
  { id: 'hat_hood', name: 'Nomad Hood', category: 'headwear', rarity: 'uncommon', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#334155', secondaryColor: '#64748b', style: 'hood', description: 'Layered travel hood for misty biomes.' },

  // Face Accessories
  { id: 'face_shades', name: 'Obsidian Shades', category: 'face_accessory', rarity: 'common', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#0f172a', accentColor: '#38bdf8', style: 'glasses', description: 'Sleek tinted horizon sunglasses.' },
  { id: 'face_goggles', name: 'Brass Goggles', category: 'face_accessory', rarity: 'rare', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#b45309', accentColor: '#7dd3fc', style: 'goggles', description: 'Aviator lenses framed in aged brass.' },
  { id: 'face_mask', name: 'Dust Bandana', category: 'face_accessory', rarity: 'uncommon', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#1e293b', secondaryColor: '#4ade80', style: 'mask', description: 'Sandstorm-ready lower face wrap.' },
  { id: 'face_visor', name: 'Holo Visor', category: 'face_accessory', rarity: 'epic', availability: 'featured', priceLabel: 'Free', primaryColor: '#06b6d4', accentColor: '#a5f3fc', style: 'visor', description: 'Translucent cyan tactical visor.' },

  // Shirts
  { id: 'shirt_emerald_tee', name: 'Emerald Tee', category: 'shirt', rarity: 'common', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#16a34a', secondaryColor: '#14532d', style: 'tee', description: 'Breathable forest-green crew shirt.' },
  { id: 'shirt_cobalt_tunic', name: 'Cobalt Tunic', category: 'shirt', rarity: 'common', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#2563eb', secondaryColor: '#93c5fd', style: 'tunic', description: 'Woven coastal shirt with light collar.' },
  { id: 'shirt_sand_flannel', name: 'Camp Flannel', category: 'shirt', rarity: 'uncommon', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#b45309', secondaryColor: '#fde68a', style: 'flannel', description: 'Classic lumberjack weave for timber runs.' },
  { id: 'shirt_crimson_jersey', name: 'Ember Jersey', category: 'shirt', rarity: 'uncommon', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#dc2626', secondaryColor: '#fecaca', style: 'tee', description: 'High-contrast athletic top.' },
  { id: 'shirt_obsidian_vest', name: 'Slate Field Shirt', category: 'shirt', rarity: 'rare', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#334155', secondaryColor: '#10b981', style: 'tunic', description: 'Dark utility shirt with emerald piping.' },

  // Jackets
  { id: 'jacket_leather', name: 'Aviator Jacket', category: 'jacket', rarity: 'rare', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#713f12', secondaryColor: '#fde68a', style: 'bomber', description: 'Structured flight jacket with fleece collar.' },
  { id: 'jacket_ranger', name: 'Trailbreaker Coat', category: 'jacket', rarity: 'rare', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#14532d', secondaryColor: '#a3e635', style: 'open_coat', description: 'Open weatherproof shell for thick forests.' },
  { id: 'jacket_frost', name: 'Tundra Parka', category: 'jacket', rarity: 'epic', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#e2e8f0', secondaryColor: '#38bdf8', style: 'parka', description: 'Heavy padded coat lined for blizzards.' },
  { id: 'jacket_ember', name: 'Magma Bomber', category: 'jacket', rarity: 'epic', availability: 'featured', priceLabel: 'Free', primaryColor: '#18181b', secondaryColor: '#f97316', style: 'bomber', description: 'Reinforced dark shell with glowing seams.' },

  // Hoodies
  { id: 'hoodie_slate', name: 'Cloudslate Hoodie', category: 'hoodie', rarity: 'common', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#475569', secondaryColor: '#cbd5e1', style: 'hoodie', description: 'Relaxed pullover hoodie with front pocket.' },
  { id: 'hoodie_emerald', name: 'Blockverse Hoodie', category: 'hoodie', rarity: 'uncommon', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#0f172a', secondaryColor: '#4ade80', style: 'hoodie', description: 'Signature dark hoodie with emerald drawstrings.' },
  { id: 'hoodie_coral', name: 'Reef Pulse Hoodie', category: 'hoodie', rarity: 'rare', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#e11d48', secondaryColor: '#fda4af', style: 'hoodie', description: 'Bright coral pullover for easy spotting.' },

  // Trousers
  { id: 'trousers_slate', name: 'Slate Cargo Pants', category: 'trousers', rarity: 'common', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#334155', secondaryColor: '#1e293b', style: 'cargo', description: 'Sturdy pocketed trousers for daily survival.' },
  { id: 'trousers_denim', name: 'Indigo Denim', category: 'trousers', rarity: 'common', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#1e40af', secondaryColor: '#1e3a8a', style: 'straight', description: 'Classic straight-cut explorer jeans.' },
  { id: 'trousers_khaki', name: 'Savanna Khakis', category: 'trousers', rarity: 'uncommon', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#854d0e', secondaryColor: '#a16207', style: 'cargo', description: 'Dust-resistant utility trousers.' },
  { id: 'trousers_obsidian', name: 'Basalt Greaves', category: 'trousers', rarity: 'rare', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#111827', secondaryColor: '#10b981', style: 'armored', description: 'Reinforced dark weave with emerald stitching.' },

  // Shorts
  { id: 'shorts_olive', name: 'Canopy Shorts', category: 'shorts', rarity: 'common', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#3f6212', secondaryColor: '#1a2e05', style: 'shorts', description: 'Lightweight trail shorts for warm biomes.' },
  { id: 'shorts_ocean', name: 'Lagoon Boardshorts', category: 'shorts', rarity: 'uncommon', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#0284c7', secondaryColor: '#38bdf8', style: 'shorts', description: 'Quick-dry swim shorts for ocean dives.' },
  { id: 'shorts_charcoal', name: 'Runner Shorts', category: 'shorts', rarity: 'common', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#27272a', secondaryColor: '#a1a1aa', style: 'shorts', description: 'Minimal athletic cut for fast sprints.' },

  // Shoes
  { id: 'shoes_runner', name: 'Emerald Runners', category: 'shoes', rarity: 'common', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#1e293b', accentColor: '#4ade80', style: 'sneaker', description: 'Low-profile trail sneakers.' },
  { id: 'shoes_ivory', name: 'Cloud High-Tops', category: 'shoes', rarity: 'uncommon', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#f1f5f9', accentColor: '#38bdf8', style: 'sneaker', description: 'Crisp high-top canvas shoes.' },
  { id: 'shoes_ember', name: 'Cinder Kicks', category: 'shoes', rarity: 'rare', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#292524', accentColor: '#f97316', style: 'sneaker', description: 'Ash-colored runners with glowing heel.' },

  // Boots
  { id: 'boots_timber', name: 'Timber Hikers', category: 'boots', rarity: 'common', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#713f12', accentColor: '#d97706', style: 'boot', description: 'Rugged laced mountain boots.' },
  { id: 'boots_iron', name: 'Deepstone Boots', category: 'boots', rarity: 'rare', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#334155', accentColor: '#94a3b8', style: 'heavy_boot', description: 'Heavy forged mining boots.' },
  { id: 'boots_glacier', name: 'Frost Striders', category: 'boots', rarity: 'epic', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#1e3a5f', accentColor: '#7dd3fc', style: 'heavy_boot', description: 'Insulated tall snow boots.' },

  // Back Accessories
  { id: 'back_pack', name: 'Scout Backpack', category: 'back_accessory', rarity: 'common', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#92400e', secondaryColor: '#d97706', style: 'backpack', description: 'Canvas field pack with brass clasps.' },
  { id: 'back_cape', name: 'Verdant Cape', category: 'back_accessory', rarity: 'rare', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#166534', secondaryColor: '#4ade80', style: 'cape', description: 'Flowing woven cloak reacting to movement.' },
  { id: 'back_wings', name: 'Skyglider Wings', category: 'back_accessory', rarity: 'legendary', availability: 'featured', priceLabel: 'Free', primaryColor: '#1e293b', accentColor: '#38bdf8', style: 'wings', description: 'Cosmetic folded voxel wings.' },
  { id: 'back_quiver', name: 'Timber Quiver', category: 'back_accessory', rarity: 'uncommon', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#5c4033', accentColor: '#f8fafc', style: 'quiver', description: 'Leather arrow quiver slung diagonally.' },
  { id: 'back_lantern', name: 'Jetpack Lantern', category: 'back_accessory', rarity: 'epic', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#475569', accentColor: '#fbbf24', style: 'jetpack', description: 'Decorative twin-pack with warm ember glow.' },

  // Special Accessories
  { id: 'spec_scarf', name: 'Trail Scarf', category: 'special_accessory', rarity: 'uncommon', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#dc2626', secondaryColor: '#fecaca', style: 'scarf', description: 'Woven neck scarf with trailing tail.' },
  { id: 'spec_halo', name: 'Aether Halo', category: 'special_accessory', rarity: 'legendary', availability: 'featured', priceLabel: 'Free', primaryColor: '#fde047', accentColor: '#fef9c3', style: 'halo', description: 'Floating ring of golden light.' },
  { id: 'spec_pauldrons', name: 'Ranger Pauldrons', category: 'special_accessory', rarity: 'rare', availability: 'unlocked', priceLabel: 'Free', primaryColor: '#334155', accentColor: '#4ade80', style: 'pauldrons', description: 'Angular cosmetic shoulder guards.' },
  { id: 'spec_aura', name: 'Emerald Aura', category: 'special_accessory', rarity: 'epic', availability: 'featured', priceLabel: 'Free', primaryColor: '#34d399', accentColor: '#6ee7b7', style: 'aura', description: 'Subtle orbiting cosmetic crystal motes.' },

  // Complete Outfits
  {
    id: 'outfit_emerald_pioneer',
    name: 'Emerald Pioneer',
    category: 'complete_outfit',
    rarity: 'rare',
    availability: 'featured',
    priceLabel: 'Free',
    primaryColor: '#166534',
    accentColor: '#4ade80',
    style: 'preset',
    description: 'Signature BLOCKVERSE hoodie, field cap, cargo pants, and flowing cape.',
    outfitPreset: {
      hairstyle: 'hair_short',
      headwear: 'hat_cap',
      face_accessory: '',
      shirt: 'shirt_emerald_tee',
      hoodie: 'hoodie_emerald',
      jacket: '',
      trousers: 'trousers_slate',
      shorts: '',
      shoes: 'shoes_runner',
      boots: '',
      back_accessory: 'back_cape',
      special_accessory: 'spec_pauldrons',
    },
  },
  {
    id: 'outfit_volcano_warden',
    name: 'Volcano Warden',
    category: 'complete_outfit',
    rarity: 'epic',
    availability: 'featured',
    priceLabel: 'Free',
    primaryColor: '#18181b',
    accentColor: '#f97316',
    style: 'preset',
    description: 'Magma bomber, visor, heavy iron boots, and twin lantern pack.',
    outfitPreset: {
      hairstyle: 'hair_spiky',
      headwear: '',
      face_accessory: 'face_visor',
      shirt: 'shirt_crimson_jersey',
      jacket: 'jacket_ember',
      hoodie: '',
      trousers: 'trousers_obsidian',
      shorts: '',
      shoes: '',
      boots: 'boots_iron',
      back_accessory: 'back_lantern',
      special_accessory: 'spec_aura',
    },
  },
  {
    id: 'outfit_glacier_voyager',
    name: 'Glacier Voyager',
    category: 'complete_outfit',
    rarity: 'rare',
    availability: 'unlocked',
    priceLabel: 'Free',
    primaryColor: '#e2e8f0',
    accentColor: '#38bdf8',
    style: 'preset',
    description: 'Tundra parka, alpine beanie, scarf, and frost strider boots.',
    outfitPreset: {
      hairstyle: 'hair_frost',
      headwear: 'hat_beanie',
      face_accessory: 'face_goggles',
      shirt: 'shirt_cobalt_tunic',
      jacket: 'jacket_frost',
      hoodie: '',
      trousers: 'trousers_denim',
      shorts: '',
      shoes: '',
      boots: 'boots_glacier',
      back_accessory: 'back_pack',
      special_accessory: 'spec_scarf',
    },
  },
  {
    id: 'outfit_sky_monarch',
    name: 'Sky Monarch',
    category: 'complete_outfit',
    rarity: 'legendary',
    availability: 'featured',
    priceLabel: 'Free',
    primaryColor: '#eab308',
    accentColor: '#38bdf8',
    style: 'preset',
    description: 'Sovereign crown, skyglider wings, basalt greaves, and aether halo.',
    outfitPreset: {
      hairstyle: 'hair_long',
      headwear: 'hat_crown',
      face_accessory: 'face_shades',
      shirt: 'shirt_obsidian_vest',
      jacket: '',
      hoodie: '',
      trousers: 'trousers_obsidian',
      shorts: '',
      shoes: 'shoes_ivory',
      boots: '',
      back_accessory: 'back_wings',
      special_accessory: 'spec_halo',
    },
  },
];

export const DEFAULT_WARDROBE: WardrobeStateData = {
  avatarMode: 'custom',
  activeSkinId: 'classic_ranger',
  skinTone: '#f0c49b',
  equipped: {
    hairstyle: 'hair_short',
    shirt: 'shirt_emerald_tee',
    trousers: 'trousers_slate',
    shoes: 'shoes_runner',
    back_accessory: 'back_pack',
  },
  outfits: [
    {
      id: 'default_pioneer',
      name: 'Starter Explorer',
      avatarMode: 'custom',
      activeSkinId: 'classic_ranger',
      skinTone: '#f0c49b',
      equipped: {
        hairstyle: 'hair_short',
        shirt: 'shirt_emerald_tee',
        trousers: 'trousers_slate',
        shoes: 'shoes_runner',
        back_accessory: 'back_pack',
      },
    },
  ],
};

export function getCosmeticById(id?: string): CosmeticItemDef | undefined {
  if (!id) return undefined;
  return COSMETIC_ITEMS.find((i) => i.id === id);
}

export function getClassicSkinById(id?: string): ClassicSkinDef {
  return CLASSIC_SKINS.find((s) => s.id === id) || CLASSIC_SKINS[0];
}

export function getCosmeticsByCategory(category: CosmeticCategory): CosmeticItemDef[] {
  return COSMETIC_ITEMS.filter((i) => i.category === category);
}

export function toAppearancePayload(w: WardrobeStateData): PlayerAppearancePayload {
  return {
    mode: w.avatarMode,
    skinId: w.activeSkinId,
    skinTone: w.skinTone,
    hairstyle: w.equipped.hairstyle || '',
    headwear: w.equipped.headwear || '',
    faceAccessory: w.equipped.face_accessory || '',
    shirt: w.equipped.shirt || '',
    jacket: w.equipped.jacket || '',
    hoodie: w.equipped.hoodie || '',
    trousers: w.equipped.trousers || '',
    shorts: w.equipped.shorts || '',
    shoes: w.equipped.shoes || '',
    boots: w.equipped.boots || '',
    backAccessory: w.equipped.back_accessory || '',
    specialAccessory: w.equipped.special_accessory || '',
    completeOutfit: w.equipped.complete_outfit || '',
  };
}

export function fromAppearancePayload(p: Partial<PlayerAppearancePayload>): WardrobeStateData {
  return {
    avatarMode: p.mode === 'classic' ? 'classic' : 'custom',
    activeSkinId: p.skinId || 'classic_ranger',
    skinTone: p.skinTone || '#f0c49b',
    equipped: {
      hairstyle: p.hairstyle || '',
      headwear: p.headwear || '',
      face_accessory: p.faceAccessory || '',
      shirt: p.shirt || '',
      jacket: p.jacket || '',
      hoodie: p.hoodie || '',
      trousers: p.trousers || '',
      shorts: p.shorts || '',
      shoes: p.shoes || '',
      boots: p.boots || '',
      back_accessory: p.backAccessory || '',
      special_accessory: p.specialAccessory || '',
      complete_outfit: p.completeOutfit || '',
    },
    outfits: [],
  };
}

export function rarityColor(rarity: CosmeticRarity): string {
  switch (rarity) {
    case 'legendary':
      return '#facc15';
    case 'epic':
      return '#c084fc';
    case 'rare':
      return '#38bdf8';
    case 'uncommon':
      return '#4ade80';
    default:
      return '#94a3b8';
  }
}
