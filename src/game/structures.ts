import { BiomeType, BlockType, DimensionId } from './types';

export interface StructureBlock {
  wx: number;
  wy: number;
  wz: number;
  block: BlockType;
}

export interface StructureSampler {
  seed: number;
  dimension?: DimensionId;
  getBiomeAt: (wx: number, wz: number) => BiomeType;
  getTerrainHeight: (wx: number, wz: number) => number;
  waterLevel: number;
  chunkSize: number;
  chunkHeight: number;
}

const CELL_SIZE = 128; // Macro-grid spacing for deterministic multi-chunk landmarks

function cellHash(cx: number, cz: number, seed: number, salt = 0): number {
  let h = (Math.imul(cx, 374761393) + Math.imul(cz, 668265263) + Math.imul(seed ^ salt, 1442695041)) | 0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export type InfernoStructureKind =
  | 'infernal_fortress'
  | 'bastion_ruin'
  | 'fungal_den'
  | 'abandoned_settlement'
  | 'deep_volcanic_lair'
  | 'lava_pier';

export interface InfernoStructureSite {
  kind: InfernoStructureKind;
  anchorX: number;
  anchorZ: number;
  baseY: number;
}

interface PlacedStructure {
  anchorX: number;
  anchorZ: number;
  baseY: number;
  kind?: InfernoStructureKind;
  blocks: Array<{ dx: number; dy: number; dz: number; block: BlockType }>;
}

function addBox(
  list: Array<{ dx: number; dy: number; dz: number; block: BlockType }>,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  block: BlockType,
  hollow = false
) {
  for (let y = y0; y <= y1; y++) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (
          hollow &&
          x > x0 &&
          x < x1 &&
          z > z0 &&
          z < z1 &&
          y > y0 &&
          y < y1
        ) {
          continue;
        }
        list.push({ dx: x, dy: y, dz: z, block });
      }
    }
  }
}

function buildStructureTemplate(
  biome: BiomeType,
  roll: number
): Array<{ dx: number; dy: number; dz: number; block: BlockType }> {
  const b: Array<{ dx: number; dy: number; dz: number; block: BlockType }> = [];

  switch (biome) {
    case 'Plains': {
      // Cozy Plains village cottage + lantern post
      addBox(b, -3, 0, -3, 3, 0, 3, BlockType.COBBLESTONE);
      addBox(b, -3, 1, -3, 3, 3, 3, BlockType.PLANKS, true);
      // Corner log posts
      for (let y = 1; y <= 4; y++) {
        b.push({ dx: -3, dy: y, dz: -3, block: BlockType.WOOD });
        b.push({ dx: 3, dy: y, dz: -3, block: BlockType.WOOD });
        b.push({ dx: -3, dy: y, dz: 3, block: BlockType.WOOD });
        b.push({ dx: 3, dy: y, dz: 3, block: BlockType.WOOD });
      }
      // Pitched roof
      addBox(b, -4, 4, -4, 4, 4, 4, BlockType.WOOD);
      addBox(b, -3, 5, -3, 3, 5, 3, BlockType.PLANKS);
      addBox(b, -2, 6, -2, 2, 6, 2, BlockType.WOOD);
      // Doorway, windows & interior utility
      b.push({ dx: 0, dy: 1, dz: 3, block: BlockType.AIR });
      b.push({ dx: 0, dy: 2, dz: 3, block: BlockType.AIR });
      b.push({ dx: -2, dy: 2, dz: 3, block: BlockType.GLASS });
      b.push({ dx: 2, dy: 2, dz: 3, block: BlockType.GLASS });
      b.push({ dx: -3, dy: 2, dz: 0, block: BlockType.GLASS });
      b.push({ dx: 3, dy: 2, dz: 0, block: BlockType.GLASS });
      b.push({ dx: -2, dy: 1, dz: -2, block: BlockType.CRAFTING_TABLE });
      b.push({ dx: 2, dy: 1, dz: -2, block: BlockType.CHEST });
      b.push({ dx: 0, dy: 3, dz: 0, block: BlockType.LANTERN });
      b.push({ dx: 0, dy: 2, dz: 4, block: BlockType.TORCH });
      // Optional small side well
      if (roll > 0.5) {
        addBox(b, 5, 0, -1, 7, 1, 1, BlockType.COBBLESTONE, true);
        b.push({ dx: 6, dy: 0, dz: 0, block: BlockType.WATER });
        b.push({ dx: 5, dy: 2, dz: -1, block: BlockType.WOOD });
        b.push({ dx: 7, dy: 2, dz: 1, block: BlockType.WOOD });
        addBox(b, 5, 3, -1, 7, 3, 1, BlockType.PLANKS);
      }
      return b;
    }

    case 'Forest': {
      // Abandoned Woodland Cabin
      addBox(b, -3, 0, -2, 3, 0, 2, BlockType.MOSSY_STONE);
      addBox(b, -3, 1, -2, 3, 3, 2, BlockType.PLANKS, true);
      addBox(b, -3, 4, -3, 3, 4, 3, BlockType.WOOD);
      b.push({ dx: 0, dy: 1, dz: 2, block: BlockType.AIR });
      b.push({ dx: 0, dy: 2, dz: 2, block: BlockType.AIR });
      b.push({ dx: -2, dy: 2, dz: 2, block: BlockType.GLASS });
      b.push({ dx: 2, dy: 2, dz: -2, block: BlockType.BOOKSHELF });
      b.push({ dx: 1, dy: 1, dz: -1, block: BlockType.CHEST });
      b.push({ dx: -2, dy: 1, dz: 4, block: BlockType.CAMPFIRE });
      b.push({ dx: 0, dy: 3, dz: 0, block: BlockType.LANTERN });
      return b;
    }

    case 'Dense Forest': {
      // Ancient Woodland Ruin Archway
      addBox(b, -4, 0, -4, 4, 0, 4, BlockType.MOSSY_BRICKS);
      for (const [cx, cz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
        for (let y = 1; y <= 5; y++) {
          b.push({ dx: cx, dy: y, dz: cz, block: y % 2 === 0 ? BlockType.MOSSY_STONE : BlockType.MOSSY_BRICKS });
        }
      }
      addBox(b, -3, 5, -3, 3, 5, 3, BlockType.MOSSY_BRICKS, true);
      b.push({ dx: 0, dy: 1, dz: 0, block: BlockType.CHISELED_STONE });
      b.push({ dx: 0, dy: 2, dz: 0, block: BlockType.LANTERN });
      b.push({ dx: -1, dy: 1, dz: -1, block: BlockType.GLOW_FLORA });
      b.push({ dx: 1, dy: 1, dz: 1, block: BlockType.GLOW_FLORA });
      b.push({ dx: 0, dy: 1, dz: -2, block: BlockType.CHEST });
      return b;
    }

    case 'Desert': {
      if (roll > 0.45) {
        // Sandstone Temple Pyramid
        addBox(b, -5, 0, -5, 5, 0, 5, BlockType.SANDSTONE);
        addBox(b, -4, 1, -4, 4, 4, 4, BlockType.CUT_SANDSTONE, true);
        addBox(b, -3, 5, -3, 3, 5, 3, BlockType.SANDSTONE);
        addBox(b, -2, 6, -2, 2, 6, 2, BlockType.CUT_SANDSTONE);
        addBox(b, -1, 7, -1, 1, 7, 1, BlockType.SANDSTONE);
        b.push({ dx: 0, dy: 8, dz: 0, block: BlockType.GOLD_ORE });
        b.push({ dx: 0, dy: 1, dz: 4, block: BlockType.AIR });
        b.push({ dx: 0, dy: 2, dz: 4, block: BlockType.AIR });
        b.push({ dx: -1, dy: 2, dz: 5, block: BlockType.TORCH });
        b.push({ dx: 1, dy: 2, dz: 5, block: BlockType.TORCH });
        b.push({ dx: 0, dy: 1, dz: 0, block: BlockType.CHEST });
        b.push({ dx: -2, dy: 1, dz: -2, block: BlockType.LAPIS_ORE });
        b.push({ dx: 2, dy: 1, dz: -2, block: BlockType.CONCRETE_AMBER });
      } else {
        // Desert Oasis Well
        addBox(b, -2, 0, -2, 2, 1, 2, BlockType.CUT_SANDSTONE, true);
        addBox(b, -1, 0, -1, 1, 0, 1, BlockType.WATER);
        for (const [cx, cz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
          b.push({ dx: cx, dy: 2, dz: cz, block: BlockType.SANDSTONE });
          b.push({ dx: cx, dy: 3, dz: cz, block: BlockType.SANDSTONE });
        }
        addBox(b, -2, 4, -2, 2, 4, 2, BlockType.CUT_SANDSTONE);
        b.push({ dx: 0, dy: 3, dz: 0, block: BlockType.LANTERN });
      }
      return b;
    }

    case 'Snowy Plains': {
      // Snow Village Igloo
      addBox(b, -3, 0, -3, 3, 0, 3, BlockType.PACKED_ICE);
      for (let y = 1; y <= 3; y++) {
        const r = y === 3 ? 2 : 3;
        for (let dz = -r; dz <= r; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            const dist = dx * dx + dz * dz;
            if (dist >= (r - 1) * (r - 1) && dist <= r * r + 1) {
              b.push({ dx, dy: y, dz, block: BlockType.SNOW });
            }
          }
        }
      }
      addBox(b, -1, 4, -1, 1, 4, 1, BlockType.SNOW);
      b.push({ dx: 0, dy: 1, dz: 3, block: BlockType.AIR });
      b.push({ dx: 0, dy: 2, dz: 3, block: BlockType.AIR });
      b.push({ dx: 0, dy: 1, dz: 4, block: BlockType.AIR });
      b.push({ dx: -1, dy: 1, dz: 4, block: BlockType.SNOW });
      b.push({ dx: 1, dy: 1, dz: 4, block: BlockType.SNOW });
      b.push({ dx: 0, dy: 2, dz: -1, block: BlockType.LANTERN });
      b.push({ dx: -1, dy: 1, dz: -1, block: BlockType.BED });
      b.push({ dx: 1, dy: 1, dz: -1, block: BlockType.CHEST });
      return b;
    }

    case 'Snowy Mountains':
    case 'Mountains': {
      // Alpine Stone Shelter / Watchtower
      addBox(b, -3, 0, -3, 3, 0, 3, BlockType.STONE_BRICKS);
      addBox(b, -2, 1, -2, 2, 4, 2, BlockType.COBBLESTONE, true);
      addBox(b, -3, 5, -3, 3, 5, 3, BlockType.SPRUCE_WOOD);
      b.push({ dx: -3, dy: 6, dz: -3, block: BlockType.STONE_BRICKS });
      b.push({ dx: 3, dy: 6, dz: -3, block: BlockType.STONE_BRICKS });
      b.push({ dx: -3, dy: 6, dz: 3, block: BlockType.STONE_BRICKS });
      b.push({ dx: 3, dy: 6, dz: 3, block: BlockType.STONE_BRICKS });
      b.push({ dx: 0, dy: 6, dz: 0, block: BlockType.CAMPFIRE });
      b.push({ dx: 0, dy: 1, dz: 2, block: BlockType.AIR });
      b.push({ dx: 0, dy: 2, dz: 2, block: BlockType.AIR });
      b.push({ dx: 0, dy: 1, dz: -1, block: BlockType.FURNACE });
      b.push({ dx: 1, dy: 1, dz: -1, block: BlockType.CHEST });
      b.push({ dx: 0, dy: 3, dz: 0, block: BlockType.LANTERN });
      return b;
    }

    case 'Jungle': {
      // Overgrown Jungle Temple
      addBox(b, -4, 0, -4, 4, 0, 4, BlockType.MOSSY_BRICKS);
      addBox(b, -4, 1, -4, 4, 4, 4, BlockType.MOSSY_BRICKS, true);
      addBox(b, -3, 5, -3, 3, 5, 3, BlockType.MOSS);
      addBox(b, -2, 6, -2, 2, 6, 2, BlockType.MOSSY_BRICKS);
      b.push({ dx: 0, dy: 7, dz: 0, block: BlockType.EMERALD_ORE });
      b.push({ dx: 0, dy: 1, dz: 4, block: BlockType.AIR });
      b.push({ dx: 0, dy: 2, dz: 4, block: BlockType.AIR });
      b.push({ dx: -2, dy: 2, dz: 4, block: BlockType.GLOW_FLORA });
      b.push({ dx: 2, dy: 2, dz: 4, block: BlockType.GLOW_FLORA });
      b.push({ dx: 0, dy: 1, dz: 0, block: BlockType.CHEST });
      b.push({ dx: -2, dy: 1, dz: -2, block: BlockType.JUNGLE_WOOD });
      b.push({ dx: 2, dy: 1, dz: -2, block: BlockType.JUNGLE_WOOD });
      b.push({ dx: 0, dy: 3, dz: 0, block: BlockType.LANTERN });
      return b;
    }

    case 'Swamp': {
      // Stilted Swamp Hut
      for (const [cx, cz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
        for (let y = -1; y <= 2; y++) {
          b.push({ dx: cx, dy: y, dz: cz, block: BlockType.SWAMP_WOOD });
        }
      }
      addBox(b, -2, 2, -2, 2, 2, 2, BlockType.SWAMP_PLANKS);
      addBox(b, -2, 3, -2, 2, 5, 2, BlockType.SWAMP_PLANKS, true);
      addBox(b, -3, 6, -3, 3, 6, 3, BlockType.SWAMP_WOOD);
      b.push({ dx: 0, dy: 3, dz: 2, block: BlockType.AIR });
      b.push({ dx: 0, dy: 4, dz: 2, block: BlockType.AIR });
      b.push({ dx: -1, dy: 3, dz: -1, block: BlockType.CAULDRON });
      b.push({ dx: 1, dy: 3, dz: -1, block: BlockType.CRAFTING_TABLE });
      b.push({ dx: 0, dy: 5, dz: 0, block: BlockType.GLOW_FLORA });
      b.push({ dx: -2, dy: 4, dz: 2, block: BlockType.LANTERN });
      return b;
    }

    case 'Savanna': {
      // Acacia Outpost Camp
      addBox(b, -3, 0, -3, 3, 0, 3, BlockType.ACACIA_PLANKS);
      for (const [cx, cz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
        b.push({ dx: cx, dy: 1, dz: cz, block: BlockType.ACACIA_WOOD });
        b.push({ dx: cx, dy: 2, dz: cz, block: BlockType.ACACIA_WOOD });
        b.push({ dx: cx, dy: 3, dz: cz, block: BlockType.ACACIA_WOOD });
      }
      addBox(b, -3, 4, -3, 3, 4, 3, BlockType.WOOL_RED);
      b.push({ dx: 0, dy: 1, dz: 0, block: BlockType.CAMPFIRE });
      b.push({ dx: -2, dy: 1, dz: -2, block: BlockType.CHEST });
      b.push({ dx: 2, dy: 1, dz: -2, block: BlockType.CRAFTING_TABLE });
      b.push({ dx: 3, dy: 3, dz: 3, block: BlockType.LANTERN });
      return b;
    }

    case 'Taiga': {
      // Timber Taiga Ranger Cabin
      addBox(b, -3, 0, -3, 3, 0, 3, BlockType.COBBLESTONE);
      addBox(b, -3, 1, -3, 3, 3, 3, BlockType.SPRUCE_WOOD, true);
      addBox(b, -4, 4, -4, 4, 4, 4, BlockType.SPRUCE_WOOD);
      addBox(b, -2, 5, -2, 2, 5, 2, BlockType.SNOW);
      b.push({ dx: 0, dy: 1, dz: 3, block: BlockType.AIR });
      b.push({ dx: 0, dy: 2, dz: 3, block: BlockType.AIR });
      b.push({ dx: -2, dy: 2, dz: 3, block: BlockType.GLASS });
      b.push({ dx: 2, dy: 2, dz: 3, block: BlockType.GLASS });
      b.push({ dx: 0, dy: 1, dz: -2, block: BlockType.CAMPFIRE });
      b.push({ dx: 0, dy: 5, dz: -2, block: BlockType.COBBLESTONE });
      b.push({ dx: 0, dy: 6, dz: -2, block: BlockType.COBBLESTONE });
      b.push({ dx: -2, dy: 1, dz: -2, block: BlockType.CHEST });
      b.push({ dx: 0, dy: 3, dz: 0, block: BlockType.LANTERN });
      return b;
    }

    case 'Ocean': {
      // Sunken Shipwreck on the ocean floor
      addBox(b, -2, 0, -5, 2, 2, 5, BlockType.WOOD, true);
      addBox(b, -1, 0, -4, 1, 0, 4, BlockType.PLANKS);
      for (let y = 1; y <= 6; y++) {
        b.push({ dx: 0, dy: y, dz: 0, block: BlockType.WOOD });
      }
      addBox(b, -2, 5, 0, 2, 5, 0, BlockType.WOOL_WHITE);
      b.push({ dx: 0, dy: 1, dz: -3, block: BlockType.CHEST });
      b.push({ dx: 1, dy: 1, dz: -2, block: BlockType.GOLD_ORE });
      b.push({ dx: -2, dy: 3, dz: 2, block: BlockType.LANTERN });
      return b;
    }

    case 'Deep Ocean': {
      // Deep-Sea Glowing Monolith Ring
      addBox(b, -3, 0, -3, 3, 0, 3, BlockType.OBSIDIAN);
      for (const [cx, cz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
        for (let y = 1; y <= 5; y++) {
          b.push({ dx: cx, dy: y, dz: cz, block: y === 5 ? BlockType.CORAL_BLUE : BlockType.STONE_BRICKS });
        }
      }
      b.push({ dx: 0, dy: 1, dz: 0, block: BlockType.LAPIS_ORE });
      b.push({ dx: 0, dy: 2, dz: 0, block: BlockType.GLOW_FLORA });
      b.push({ dx: 0, dy: 3, dz: 0, block: BlockType.LANTERN });
      return b;
    }

    case 'Beach': {
      // Coastal Palm Fishing Dock
      addBox(b, -2, 1, -4, 2, 1, 4, BlockType.PALM_PLANKS);
      for (const [cx, cz] of [[-2, -4], [2, -4], [-2, 0], [2, 0], [-2, 4], [2, 4]]) {
        b.push({ dx: cx, dy: 0, dz: cz, block: BlockType.PALM_WOOD });
        b.push({ dx: cx, dy: -1, dz: cz, block: BlockType.PALM_WOOD });
      }
      b.push({ dx: -2, dy: 2, dz: 4, block: BlockType.PALM_WOOD });
      b.push({ dx: -2, dy: 3, dz: 4, block: BlockType.LANTERN });
      b.push({ dx: 2, dy: 2, dz: -3, block: BlockType.CHEST });
      return b;
    }

    case 'River': {
      // Timber River Watch Pier / Bridge Deck
      addBox(b, -4, 1, -1, 4, 1, 1, BlockType.PLANKS);
      for (const cx of [-4, 0, 4]) {
        b.push({ dx: cx, dy: 0, dz: -1, block: BlockType.WOOD });
        b.push({ dx: cx, dy: 0, dz: 1, block: BlockType.WOOD });
        b.push({ dx: cx, dy: 2, dz: -1, block: BlockType.WOOD });
        b.push({ dx: cx, dy: 2, dz: 1, block: BlockType.WOOD });
      }
      b.push({ dx: 0, dy: 3, dz: -1, block: BlockType.LANTERN });
      b.push({ dx: 0, dy: 3, dz: 1, block: BlockType.LANTERN });
      return b;
    }

    case 'Volcano': {
      // Rare Volcanic Obsidian Shrine
      addBox(b, -4, 0, -4, 4, 0, 4, BlockType.BASALT);
      for (const [cx, cz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
        for (let y = 1; y <= 5; y++) {
          b.push({ dx: cx, dy: y, dz: cz, block: y % 2 === 0 ? BlockType.OBSIDIAN : BlockType.BASALT });
        }
        b.push({ dx: cx, dy: 6, dz: cz, block: BlockType.MAGMA });
      }
      addBox(b, -1, 1, -1, 1, 1, 1, BlockType.OBSIDIAN);
      b.push({ dx: 0, dy: 1, dz: 0, block: BlockType.LAVA });
      b.push({ dx: 0, dy: 2, dz: 0, block: BlockType.AIR });
      b.push({ dx: -2, dy: 1, dz: 0, block: BlockType.VOLCANIC_ORE });
      b.push({ dx: 2, dy: 1, dz: 0, block: BlockType.VOLCANIC_ORE });
      b.push({ dx: 0, dy: 1, dz: -2, block: BlockType.CHEST });
      return b;
    }

    case 'Lava Fields': {
      if (roll < 0.14) {
        // Rare Deep Volcanic Lair (obsidian caldera ring + magma crystal spires)
        addBox(b, -6, 0, -6, 6, 0, 6, BlockType.OBSIDIAN);
        addBox(b, -4, 0, -4, 4, 0, 4, BlockType.SCORCHED_BASALT);
        for (const [cx, cz] of [[-5, -5], [5, -5], [-5, 5], [5, 5], [-6, 0], [6, 0], [0, -6], [0, 6]]) {
          const spireH = Math.abs(cx) === 5 && Math.abs(cz) === 5 ? 9 : 6;
          for (let y = 1; y <= spireH; y++) {
            b.push({
              dx: cx,
              dy: y,
              dz: cz,
              block: y >= spireH - 1 ? BlockType.GLOWING_OBSIDIAN : BlockType.OBSIDIAN,
            });
          }
          b.push({ dx: cx, dy: spireH + 1, dz: cz, block: BlockType.CRIMSON_CRYSTAL });
        }
        addBox(b, -2, 1, -2, 2, 1, 2, BlockType.GLOWING_OBSIDIAN, true);
        b.push({ dx: 0, dy: 1, dz: 0, block: BlockType.CHEST });
        b.push({ dx: 0, dy: 2, dz: 0, block: BlockType.EMBER_LAMP });
        return b;
      }
      // Grand Infernal Fortress Citadel (multi-tower keep + raised walkway)
      addBox(b, -6, 0, -5, 6, 0, 5, BlockType.BASALT_BRICKS);
      addBox(b, -5, 1, -4, 5, 5, 4, BlockType.BASALT_BRICKS, true);
      for (const [cx, cz] of [[-5, -4], [5, -4], [-5, 4], [5, 4]]) {
        for (let y = 1; y <= 9; y++) b.push({ dx: cx, dy: y, dz: cz, block: BlockType.POLISHED_BASALT });
        b.push({ dx: cx, dy: 10, dz: cz, block: BlockType.EMBER_LAMP });
        b.push({ dx: cx - Math.sign(cx), dy: 8, dz: cz, block: BlockType.SCORCHED_BASALT });
        b.push({ dx: cx, dy: 8, dz: cz - Math.sign(cz), block: BlockType.SCORCHED_BASALT });
      }
      // Raised fortress bridge extending forward
      addBox(b, -2, 0, 5, 2, 0, 9, BlockType.BASALT_BRICKS);
      addBox(b, -2, 1, 5, -2, 2, 9, BlockType.POLISHED_BASALT);
      addBox(b, 2, 1, 5, 2, 2, 9, BlockType.POLISHED_BASALT);
      b.push({ dx: -2, dy: 3, dz: 9, block: BlockType.EMBER_LAMP });
      b.push({ dx: 2, dy: 3, dz: 9, block: BlockType.EMBER_LAMP });
      addBox(b, -4, 5, -3, 4, 5, 3, BlockType.SCORCHED_BASALT);
      b.push({ dx: 0, dy: 1, dz: 4, block: BlockType.AIR });
      b.push({ dx: 0, dy: 2, dz: 4, block: BlockType.AIR });
      b.push({ dx: 0, dy: 3, dz: 4, block: BlockType.AIR });
      b.push({ dx: 0, dy: 1, dz: 0, block: BlockType.GLOWING_OBSIDIAN });
      b.push({ dx: 2, dy: 1, dz: -2, block: BlockType.CHEST });
      b.push({ dx: -2, dy: 1, dz: -2, block: BlockType.CHEST });
      b.push({ dx: 0, dy: 4, dz: 0, block: BlockType.EMBER_LAMP });
      return b;
    }

    case 'Ashen Wastes': {
      // Abandoned Settlement (clustered ruined ash huts + courtyard)
      addBox(b, -5, 0, -4, 5, 0, 4, BlockType.POLISHED_BASALT);
      // Primary ruined hut
      addBox(b, -5, 1, -3, -1, 3, 2, BlockType.ASH_BLOCK, true);
      addBox(b, -4, 1, -2, -2, 2, 1, BlockType.AIR);
      b.push({ dx: -1, dy: 1, dz: 0, block: BlockType.AIR });
      b.push({ dx: -1, dy: 2, dz: 0, block: BlockType.AIR });
      b.push({ dx: -4, dy: 1, dz: -2, block: BlockType.CHEST });
      // Secondary collapsed hut
      addBox(b, 1, 1, -3, 5, 2, 2, BlockType.SCORCHED_BASALT, true);
      addBox(b, 2, 1, -2, 4, 2, 1, BlockType.AIR);
      b.push({ dx: 1, dy: 1, dz: 0, block: BlockType.AIR });
      b.push({ dx: 4, dy: 1, dz: -2, block: BlockType.EMBER_LAMP });
      b.push({ dx: 0, dy: 1, dz: 3, block: BlockType.EMBER_LAMP });
      return b;
    }

    case 'Ember Forest': {
      if (roll <= 0.56) {
        // Ancient Bastion Ruin (tiered basalt-and-ember keep + gold vault)
        addBox(b, -5, 0, -5, 5, 0, 5, BlockType.BASALT_BRICKS);
        addBox(b, -5, 1, -5, 5, 4, 5, BlockType.SCORCHED_BASALT, true);
        addBox(b, -3, 1, -3, 3, 6, 3, BlockType.POLISHED_BASALT, true);
        for (const [cx, cz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
          for (let y = 1; y <= 6; y++) b.push({ dx: cx, dy: y, dz: cz, block: BlockType.POLISHED_BASALT });
          b.push({ dx: cx, dy: 7, dz: cz, block: BlockType.EMBER_LAMP });
        }
        b.push({ dx: 0, dy: 1, dz: 5, block: BlockType.AIR });
        b.push({ dx: 0, dy: 2, dz: 5, block: BlockType.AIR });
        b.push({ dx: 0, dy: 1, dz: 3, block: BlockType.AIR });
        b.push({ dx: 0, dy: 2, dz: 3, block: BlockType.AIR });
        b.push({ dx: -1, dy: 1, dz: -1, block: BlockType.GOLD_ORE });
        b.push({ dx: 1, dy: 1, dz: -1, block: BlockType.GOLD_ORE });
        b.push({ dx: 0, dy: 1, dz: 0, block: BlockType.CHEST });
        b.push({ dx: 0, dy: 5, dz: 0, block: BlockType.EMBER_LAMP });
        return b;
      }
      // Fungal Forest Den (ember canopy archway + glowing den floor)
      addBox(b, -4, 0, -4, 4, 0, 4, BlockType.EMBER_PLANKS);
      for (const [cx, cz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) {
        for (let y = 1; y <= 5; y++) b.push({ dx: cx, dy: y, dz: cz, block: BlockType.EMBER_LOG });
      }
      addBox(b, -4, 5, -4, 4, 5, 4, BlockType.EMBER_PLANKS);
      addBox(b, -2, 6, -2, 2, 6, 2, BlockType.CRIMSON_FUNGI_BLOCK);
      b.push({ dx: 0, dy: 1, dz: -1, block: BlockType.CHEST });
      b.push({ dx: 0, dy: 4, dz: 0, block: BlockType.EMBER_LAMP });
      b.push({ dx: -2, dy: 1, dz: 2, block: BlockType.GLOW_CAP });
      b.push({ dx: 2, dy: 1, dz: 2, block: BlockType.INFERNAL_FLOWER });
      return b;
    }

    case 'Obsidian Highlands': {
      if (roll < 0.34) {
        // Deep Volcanic Lair (obsidian monolith arena — rare DRACULA nesting site)
        addBox(b, -6, 0, -6, 6, 0, 6, BlockType.FRACTURED_OBSIDIAN);
        addBox(b, -3, 0, -3, 3, 0, 3, BlockType.OBSIDIAN);
        for (const [cx, cz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
          for (let y = 1; y <= 9; y++) {
            b.push({ dx: cx, dy: y, dz: cz, block: y % 3 === 0 ? BlockType.GLOWING_OBSIDIAN : BlockType.OBSIDIAN });
          }
          b.push({ dx: cx, dy: 10, dz: cz, block: BlockType.EMBER_LAMP });
        }
        b.push({ dx: 0, dy: 1, dz: 0, block: BlockType.CHEST });
        b.push({ dx: -2, dy: 1, dz: -2, block: BlockType.CRIMSON_CRYSTAL });
        b.push({ dx: 2, dy: 1, dz: -2, block: BlockType.CRIMSON_CRYSTAL });
        return b;
      }
      // Obsidian Infernal Fortress Bastion
      addBox(b, -4, 0, -4, 4, 0, 4, BlockType.FRACTURED_OBSIDIAN);
      addBox(b, -3, 1, -3, 3, 5, 3, BlockType.OBSIDIAN, true);
      for (const [cx, cz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) {
        for (let y = 1; y <= 7; y++) b.push({ dx: cx, dy: y, dz: cz, block: BlockType.GLOWING_OBSIDIAN });
        b.push({ dx: cx, dy: 8, dz: cz, block: BlockType.EMBER_LAMP });
      }
      b.push({ dx: 0, dy: 1, dz: 3, block: BlockType.AIR });
      b.push({ dx: 0, dy: 2, dz: 3, block: BlockType.AIR });
      b.push({ dx: 0, dy: 1, dz: 0, block: BlockType.CHEST });
      b.push({ dx: -1, dy: 1, dz: -1, block: BlockType.CRIMSON_CRYSTAL });
      b.push({ dx: 1, dy: 1, dz: -1, block: BlockType.CRIMSON_CRYSTAL });
      b.push({ dx: 0, dy: 4, dz: 0, block: BlockType.EMBER_LAMP });
      return b;
    }

    case 'Sulfur Marshes': {
      // Abandoned Sulfur Marsh Settlement (stilted huts + planked walkway)
      for (const [cx, cz] of [[-3, -2], [3, -2], [-3, 2], [3, 2]]) {
        for (let y = -2; y <= 3; y++) b.push({ dx: cx, dy: y, dz: cz, block: BlockType.SULFUR_ROCK });
      }
      addBox(b, -4, 1, -3, 4, 1, 3, BlockType.POLISHED_BASALT);
      addBox(b, -3, 2, -2, -1, 4, 2, BlockType.BASALT_BRICKS, true);
      addBox(b, 1, 2, -2, 3, 4, 2, BlockType.SULFUR_ROCK, true);
      b.push({ dx: 0, dy: 2, dz: 0, block: BlockType.CHEST });
      b.push({ dx: 0, dy: 3, dz: 0, block: BlockType.EMBER_LAMP });
      b.push({ dx: -2, dy: 2, dz: 3, block: BlockType.SULFUR_ORE });
      return b;
    }

    case 'Crimson Caverns': {
      // Crimson Fungal Forest Den
      addBox(b, -4, 0, -4, 4, 0, 4, BlockType.INFERNAL_STONE);
      for (const [cx, cz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) {
        for (let y = 1; y <= 5; y++) b.push({ dx: cx, dy: y, dz: cz, block: BlockType.CRIMSON_STEM });
      }
      addBox(b, -4, 5, -4, 4, 5, 4, BlockType.CRIMSON_FUNGI_BLOCK);
      b.push({ dx: 0, dy: 1, dz: 0, block: BlockType.CRIMSON_CRYSTAL });
      b.push({ dx: 1, dy: 1, dz: -1, block: BlockType.CHEST });
      b.push({ dx: -2, dy: 1, dz: 1, block: BlockType.GLOW_CAP });
      b.push({ dx: 2, dy: 1, dz: 2, block: BlockType.GLOW_CAP });
      b.push({ dx: 0, dy: 4, dz: 0, block: BlockType.EMBER_LAMP });
      return b;
    }

    case 'Infernal Ocean': {
      // Volcanic Lava-Side Pier & Island Beacon
      addBox(b, -3, -2, -2, 3, 0, 2, BlockType.SCORCHED_BASALT);
      addBox(b, -2, 0, 2, 2, 0, 8, BlockType.BASALT_BRICKS);
      addBox(b, -1, 1, -1, 1, 7, 1, BlockType.BASALT_BRICKS, true);
      b.push({ dx: 0, dy: 1, dz: 1, block: BlockType.AIR });
      b.push({ dx: 0, dy: 2, dz: 1, block: BlockType.AIR });
      b.push({ dx: 0, dy: 1, dz: 0, block: BlockType.CHEST });
      b.push({ dx: 0, dy: 8, dz: 0, block: BlockType.EMBER_LAMP });
      b.push({ dx: -2, dy: 1, dz: 8, block: BlockType.EMBER_LAMP });
      b.push({ dx: 2, dy: 1, dz: 8, block: BlockType.EMBER_LAMP });
      b.push({ dx: -1, dy: 8, dz: 0, block: BlockType.GLOWING_OBSIDIAN });
      b.push({ dx: 1, dy: 8, dz: 0, block: BlockType.GLOWING_OBSIDIAN });
      return b;
    }

    case 'Frozen Inferno': {
      // Frozen Bastion Ruin Sanctum
      addBox(b, -4, 0, -4, 4, 0, 4, BlockType.FROST_OBSIDIAN);
      for (const [cx, cz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) {
        for (let y = 1; y <= 6; y++) b.push({ dx: cx, dy: y, dz: cz, block: BlockType.RIME_ICE });
      }
      addBox(b, -3, 6, -3, 3, 6, 3, BlockType.FROST_OBSIDIAN);
      b.push({ dx: 0, dy: 7, dz: 0, block: BlockType.RIME_ICE });
      b.push({ dx: 0, dy: 1, dz: 0, block: BlockType.CHEST });
      b.push({ dx: -2, dy: 1, dz: 2, block: BlockType.FROST_FERN });
      b.push({ dx: 2, dy: 1, dz: 2, block: BlockType.FROST_FERN });
      b.push({ dx: 0, dy: 5, dz: 0, block: BlockType.EMBER_LAMP });
      return b;
    }

    default:
      return b;
  }
}

function getPlacedStructureForCell(
  cellX: number,
  cellZ: number,
  sampler: StructureSampler
): PlacedStructure | null {
  const spawnRoll = cellHash(cellX, cellZ, sampler.seed, 17);
  if (spawnRoll > (sampler.dimension === 'inferno' ? 0.56 : 0.42)) return null;

  const anchorX = cellX * CELL_SIZE + 24 + Math.floor(cellHash(cellX, cellZ, sampler.seed, 41) * (CELL_SIZE - 48));
  const anchorZ = cellZ * CELL_SIZE + 24 + Math.floor(cellHash(cellX, cellZ, sampler.seed, 73) * (CELL_SIZE - 48));
  const biome = sampler.getBiomeAt(anchorX, anchorZ);
  const h = sampler.getTerrainHeight(anchorX, anchorZ);

  // Respect aquatic vs dry ground placement
  const isWaterBiome = biome === 'Ocean' || biome === 'Deep Ocean' || biome === 'Infernal Ocean';
  if (isWaterBiome) {
    if (h > sampler.waterLevel - 2) return null;
  } else if (biome === 'Beach' || biome === 'River' || biome === 'Swamp' || biome === 'Sulfur Marshes') {
    if (h < sampler.waterLevel - 4 || h > sampler.waterLevel + 12) return null;
  } else {
    if (h <= sampler.waterLevel + 1 || h >= sampler.chunkHeight - 16) return null;
  }

  // Gentle local flatness check on dry land structures so nothing floats off vertical cliffs
  if (!isWaterBiome && biome !== 'River') {
    const h1 = sampler.getTerrainHeight(anchorX + 4, anchorZ);
    const h2 = sampler.getTerrainHeight(anchorX - 4, anchorZ);
    const h3 = sampler.getTerrainHeight(anchorX, anchorZ + 4);
    const h4 = sampler.getTerrainHeight(anchorX, anchorZ - 4);
    const slope = Math.max(Math.abs(h1 - h), Math.abs(h2 - h), Math.abs(h3 - h), Math.abs(h4 - h));
    const maxSlope =
      biome === 'Volcano' || biome === 'Mountains' || biome === 'Snowy Mountains' || biome === 'Obsidian Highlands'
        ? 9
        : 6;
    if (slope > maxSlope) return null;
  }

  const baseY =
    biome === 'Beach' || biome === 'River' || biome === 'Infernal Ocean'
      ? Math.max(h, sampler.waterLevel)
      : h;

  const variantRoll = cellHash(cellX, cellZ, sampler.seed, 109);
  const blocks = buildStructureTemplate(biome, variantRoll);
  if (blocks.length === 0) return null;
  let kind: InfernoStructureKind | undefined;
  switch (biome) {
    case 'Lava Fields':
      kind = variantRoll < 0.14 ? 'deep_volcanic_lair' : 'infernal_fortress';
      break;
    case 'Ashen Wastes':
    case 'Sulfur Marshes':
      kind = 'abandoned_settlement';
      break;
    case 'Ember Forest':
      kind = variantRoll <= 0.56 ? 'bastion_ruin' : 'fungal_den';
      break;
    case 'Obsidian Highlands':
      kind = variantRoll < 0.34 ? 'deep_volcanic_lair' : 'infernal_fortress';
      break;
    case 'Crimson Caverns':
      kind = 'fungal_den';
      break;
    case 'Infernal Ocean':
      kind = 'lava_pier';
      break;
    case 'Frozen Inferno':
      kind = 'bastion_ruin';
      break;
    default:
      kind = undefined;
  }
  return { anchorX, anchorZ, baseY, kind, blocks };
}

/**
 * Returns deterministic Inferno structure anchors within `radius` blocks of `(x, z)`
 * so the Inferno creature spawner can populate Fortresses, Bastions, Dens, Settlements, Lairs & Piers.
 */
export function getInfernoStructuresNear(
  x: number,
  z: number,
  radius: number,
  sampler: StructureSampler
): InfernoStructureSite[] {
  const cellMinX = Math.floor((x - radius) / CELL_SIZE);
  const cellMaxX = Math.floor((x + radius) / CELL_SIZE);
  const cellMinZ = Math.floor((z - radius) / CELL_SIZE);
  const cellMaxZ = Math.floor((z + radius) / CELL_SIZE);
  const rSq = radius * radius;
  const out: InfernoStructureSite[] = [];
  for (let gz = cellMinZ; gz <= cellMaxZ; gz++) {
    for (let gx = cellMinX; gx <= cellMaxX; gx++) {
      const st = getPlacedStructureForCell(gx, gz, sampler);
      if (!st || !st.kind) continue;
      const dx = st.anchorX - x;
      const dz = st.anchorZ - z;
      if (dx * dx + dz * dz <= rSq) {
        out.push({
          kind: st.kind,
          anchorX: st.anchorX,
          anchorZ: st.anchorZ,
          baseY: st.baseY,
        });
      }
    }
  }
  return out;
}

/**
 * Returns every structure voxel falling inside chunk (cx, cz), evaluated strictly
 * deterministically from the world seed and macro-cell grid (load-order independent).
 */
export function getChunkStructureBlocks(
  cx: number,
  cz: number,
  sampler: StructureSampler
): StructureBlock[] {
  const minX = cx * sampler.chunkSize;
  const maxX = minX + sampler.chunkSize - 1;
  const minZ = cz * sampler.chunkSize;
  const maxZ = minZ + sampler.chunkSize - 1;

  const cellMinX = Math.floor((minX - 10) / CELL_SIZE);
  const cellMaxX = Math.floor((maxX + 10) / CELL_SIZE);
  const cellMinZ = Math.floor((minZ - 10) / CELL_SIZE);
  const cellMaxZ = Math.floor((maxZ + 10) / CELL_SIZE);

  const out: StructureBlock[] = [];
  for (let gz = cellMinZ; gz <= cellMaxZ; gz++) {
    for (let gx = cellMinX; gx <= cellMaxX; gx++) {
      const st = getPlacedStructureForCell(gx, gz, sampler);
      if (!st) continue;
      for (let i = 0; i < st.blocks.length; i++) {
        const part = st.blocks[i];
        const wx = st.anchorX + part.dx;
        const wy = st.baseY + part.dy;
        const wz = st.anchorZ + part.dz;
        if (
          wx >= minX &&
          wx <= maxX &&
          wz >= minZ &&
          wz <= maxZ &&
          wy >= 1 &&
          wy < sampler.chunkHeight - 1
        ) {
          out.push({ wx, wy, wz, block: part.block });
        }
      }
    }
  }
  return out;
}
