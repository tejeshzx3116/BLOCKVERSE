import * as THREE from 'three';
import { BLOCK_DEFS, getItemDef } from './blocks';
import { BlockType, ItemId } from './types';

export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 32; // Exact power-of-two height (8x32 tiles -> 512x2048 padded GPU atlas; 0..127 untouched)
export const TILE_SIZE = 16;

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

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function drawNoiseTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  palette: string[],
  seed: number,
  alpha = 1
) {
  const rand = mulberry32(seed);
  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const idx = Math.floor(rand() * palette.length);
      const [r, g, b] = hexToRgb(palette[idx]);
      const jitter = (rand() - 0.5) * 14;
      ctx.fillStyle = `rgba(${clampByte(r + jitter)},${clampByte(g + jitter)},${clampByte(b + jitter)},${alpha})`;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
}

function drawOreTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  oreColors: string[],
  seed: number
) {
  // Crisp stratified stone base
  drawNoiseTile(ctx, ox, oy, ['#7d8289', '#72777e', '#868b92', '#686d74'], seed + 1);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(ox + 1, oy + 3, 6, 1);
  ctx.fillRect(ox + 8, oy + 10, 6, 1);
  ctx.fillStyle = 'rgba(34, 38, 44, 0.36)';
  ctx.fillRect(ox + 1, oy + 4, 6, 1);
  ctx.fillRect(ox + 8, oy + 11, 6, 1);

  const rand = mulberry32(seed + 77);
  // Clustered mineral pockets with recessed rock shadow & bright glint
  const clusters: Array<Array<[number, number]>> = [
    [[3, 3], [4, 3], [3, 4], [4, 4]],
    [[10, 3], [11, 3], [11, 4], [12, 4]],
    [[5, 9], [6, 9], [7, 9], [5, 10], [6, 10]],
    [[11, 11], [12, 11], [12, 12], [11, 12]],
    [[2, 12], [3, 12], [2, 13]],
  ];
  for (const cluster of clusters) {
    // Subtle dark recessed rim below each mineral pocket
    ctx.fillStyle = 'rgba(22, 25, 30, 0.45)';
    for (const [sx, sy] of cluster) {
      if (sy + 1 < 16) ctx.fillRect(ox + sx, oy + sy + 1, 1, 1);
    }
    for (let i = 0; i < cluster.length; i++) {
      const [sx, sy] = cluster[i];
      ctx.fillStyle =
        i === 0
          ? oreColors[oreColors.length - 1]
          : oreColors[Math.floor(rand() * oreColors.length)];
      ctx.fillRect(ox + sx, oy + sy, 1, 1);
    }
  }
}

function drawBrickPattern(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  brickPalette: string[],
  mortar: string,
  seed: number
) {
  drawNoiseTile(ctx, ox, oy, brickPalette, seed);
  ctx.fillStyle = mortar;
  for (let y = 0; y < 16; y += 4) ctx.fillRect(ox, oy + y, 16, 1);
  ctx.fillRect(ox + 7, oy, 1, 4);
  ctx.fillRect(ox + 3, oy + 4, 1, 4);
  ctx.fillRect(ox + 11, oy + 4, 1, 4);
  ctx.fillRect(ox + 7, oy + 8, 1, 4);
  ctx.fillRect(ox + 3, oy + 12, 1, 4);
  ctx.fillRect(ox + 11, oy + 12, 1, 4);
}

function paintAtlas(ctx: CanvasRenderingContext2D) {
  ctx.clearRect(0, 0, ATLAS_COLS * TILE_SIZE, ATLAS_ROWS * TILE_SIZE);

  const pos = (tileIndex: number): [number, number] => [
    (tileIndex % ATLAS_COLS) * TILE_SIZE,
    Math.floor(tileIndex / ATLAS_COLS) * TILE_SIZE,
  ];

  // 0: Grass Top (lush Minecraft-style clustered turf blades & sunlit highlights)
  {
    const [ox, oy] = pos(0);
    drawNoiseTile(ctx, ox, oy, ['#59a838', '#4f9932', '#64b542', '#478d2c', '#6ec04a'], 101);
    const rand = mulberry32(201);
    // Soft organic 2x1 and 1x2 blade clusters for cohesive texture at distance
    for (let i = 0; i < 24; i++) {
      const gx = Math.floor(rand() * 14);
      const gy = Math.floor(rand() * 14);
      const bright = rand() > 0.45;
      ctx.fillStyle = bright ? '#78cc52' : '#3d7c24';
      if (rand() > 0.5) {
        ctx.fillRect(ox + gx, oy + gy, 2, 1);
      } else {
        ctx.fillRect(ox + gx, oy + gy, 1, 2);
      }
    }
    // Crisp bright dew highlights
    ctx.fillStyle = '#89d862';
    ctx.fillRect(ox + 3, oy + 3, 1, 1);
    ctx.fillRect(ox + 11, oy + 6, 1, 1);
    ctx.fillRect(ox + 6, oy + 12, 1, 1);
  }
  // 1: Grass Side (iconic stepped overhanging turf + dark shadow rim onto rich pebbled dirt)
  {
    const [ox, oy] = pos(1);
    drawNoiseTile(ctx, ox, oy, ['#8a5f3d', '#7c5435', '#966945', '#6e492d'], 102);
    // Scattered light/dark dirt pebbles
    ctx.fillStyle = '#5c4b3c';
    ctx.fillRect(ox + 3, oy + 9, 2, 1);
    ctx.fillRect(ox + 11, oy + 12, 2, 2);
    ctx.fillRect(ox + 6, oy + 13, 2, 1);
    ctx.fillStyle = '#a87d56';
    ctx.fillRect(ox + 2, oy + 12, 1, 1);
    ctx.fillRect(ox + 9, oy + 8, 2, 1);
    ctx.fillRect(ox + 13, oy + 9, 1, 1);

    // Classic stepped Minecraft grass overhang pattern
    const overhangPattern = [4, 5, 4, 3, 4, 6, 5, 4, 3, 4, 5, 4, 6, 5, 3, 4];
    const rand = mulberry32(103);
    for (let x = 0; x < 16; x++) {
      const overhang = overhangPattern[x];
      for (let y = 0; y < overhang; y++) {
        ctx.fillStyle =
          y === 0
            ? '#74c44e'
            : y === 1
              ? rand() > 0.35
                ? '#61b13f'
                : '#6dbe49'
              : y === overhang - 1
                ? '#3d7a24'
                : rand() > 0.45
                  ? '#539e35'
                  : '#4a912f';
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
      // Crisp drop shadow directly under overhanging grass lip
      ctx.fillStyle = 'rgba(38, 22, 10, 0.46)';
      ctx.fillRect(ox + x, oy + overhang, 1, 1);
    }
  }
  // 2: Dirt (rich mottled loam with distinct mineral pebbles & warm highlights)
  {
    const [ox, oy] = pos(2);
    drawNoiseTile(ctx, ox, oy, ['#895e3d', '#7b5234', '#966945', '#6d482c', '#a1744e'], 104);
    // Small dark soil clumps & pebbles
    ctx.fillStyle = '#5a4636';
    ctx.fillRect(ox + 2, oy + 4, 2, 1);
    ctx.fillRect(ox + 10, oy + 7, 2, 2);
    ctx.fillRect(ox + 5, oy + 12, 2, 1);
    ctx.fillRect(ox + 13, oy + 2, 2, 1);
    // Warm sunlit pebble tops
    ctx.fillStyle = '#b48a64';
    ctx.fillRect(ox + 10, oy + 6, 1, 1);
    ctx.fillRect(ox + 3, oy + 3, 1, 1);
    ctx.fillRect(ox + 7, oy + 9, 2, 1);
    ctx.fillRect(ox + 12, oy + 13, 1, 1);
  }
  // 3: Stone (clean layered geological strata, soft highlights & crisp fissures)
  {
    const [ox, oy] = pos(3);
    drawNoiseTile(ctx, ox, oy, ['#80858c', '#747980', '#8d939a', '#696e75'], 105);
    // Subtle lighter rock veins
    ctx.fillStyle = 'rgba(255, 255, 255, 0.13)';
    ctx.fillRect(ox + 1, oy + 2, 7, 1);
    ctx.fillRect(ox + 8, oy + 7, 6, 1);
    ctx.fillRect(ox + 2, oy + 12, 7, 1);
    // Subtle dark strata shadow beneath each ridge
    ctx.fillStyle = 'rgba(34, 38, 44, 0.38)';
    ctx.fillRect(ox + 2, oy + 3, 6, 1);
    ctx.fillRect(ox + 9, oy + 8, 5, 1);
    ctx.fillRect(ox + 1, oy + 13, 8, 1);
    ctx.fillRect(ox + 12, oy + 2, 3, 1);
    ctx.fillRect(ox + 5, oy + 6, 3, 1);
  }
  // 4: Sand (warm sunlit dunes with clean wind-ripple crests)
  {
    const [ox, oy] = pos(4);
    drawNoiseTile(ctx, ox, oy, ['#e6d7a0', '#dac98e', '#efe3b6', '#cfb980'], 106);
    ctx.fillStyle = 'rgba(255, 252, 232, 0.42)';
    ctx.fillRect(ox + 1, oy + 3, 9, 1);
    ctx.fillRect(ox + 6, oy + 9, 9, 1);
    ctx.fillRect(ox + 2, oy + 14, 7, 1);
    ctx.fillStyle = 'rgba(164, 138, 84, 0.28)';
    ctx.fillRect(ox + 2, oy + 4, 9, 1);
    ctx.fillRect(ox + 7, oy + 10, 8, 1);
    ctx.fillRect(ox + 3, oy + 15, 7, 1);
  }
  // 5: Water (layered turquoise-azure currents & luminous caustic wave glints)
  {
    const [ox, oy] = pos(5);
    drawNoiseTile(ctx, ox, oy, ['#1f79c8', '#2a8bde', '#1b6bb8', '#369be9'], 107, 0.88);
    ctx.fillStyle = 'rgba(186, 236, 255, 0.48)';
    ctx.fillRect(ox + 2, oy + 2, 6, 1);
    ctx.fillRect(ox + 9, oy + 6, 5, 1);
    ctx.fillRect(ox + 1, oy + 11, 7, 1);
    ctx.fillRect(ox + 10, oy + 14, 4, 1);
    ctx.fillStyle = 'rgba(232, 249, 255, 0.65)';
    ctx.fillRect(ox + 4, oy + 2, 2, 1);
    ctx.fillRect(ox + 11, oy + 6, 2, 1);
    ctx.fillRect(ox + 3, oy + 11, 2, 1);
    ctx.fillStyle = 'rgba(12, 68, 128, 0.30)';
    ctx.fillRect(ox + 3, oy + 4, 6, 1);
    ctx.fillRect(ox + 8, oy + 8, 6, 1);
    ctx.fillRect(ox + 2, oy + 13, 6, 1);
  }
  // 6: Oak Wood Side (structured vertical bark ridges & deep shadow grooves)
  {
    const [ox, oy] = pos(6);
    const rand = mulberry32(108);
    const colPalette = ['#6b4e2f', '#583e23', '#7d5c39', '#614629', '#4d351d', '#735333'];
    for (let x = 0; x < 16; x++) {
      const [r, g, b] = hexToRgb(colPalette[x % colPalette.length]);
      for (let y = 0; y < 16; y++) {
        const j = (rand() - 0.5) * 14;
        ctx.fillStyle = `rgb(${clampByte(r + j)},${clampByte(g + j)},${clampByte(b + j)})`;
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
    // Deep bark crevices
    ctx.fillStyle = 'rgba(30, 18, 8, 0.52)';
    ctx.fillRect(ox + 2, oy + 1, 1, 7);
    ctx.fillRect(ox + 6, oy + 8, 1, 7);
    ctx.fillRect(ox + 11, oy + 2, 1, 8);
    ctx.fillRect(ox + 14, oy + 9, 1, 6);
    // Warm sunlit bark highlights next to crevices
    ctx.fillStyle = 'rgba(176, 134, 88, 0.28)';
    ctx.fillRect(ox + 3, oy + 1, 1, 7);
    ctx.fillRect(ox + 12, oy + 2, 1, 8);
  }
  // 7: Wood Top (crisp concentric growth rings & dark outer bark collar)
  {
    const [ox, oy] = pos(7);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        if (d > 6.6) {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#553a20' : '#472f18';
        } else if (d > 5.6) {
          ctx.fillStyle = '#8b6538';
        } else {
          ctx.fillStyle = Math.floor(d) % 2 === 0 ? '#cfa56a' : '#ad834c';
        }
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
  }
  // 8: Leaves (lush sunlit canopy clusters with crisp depth & foliage pockets)
  {
    const [ox, oy] = pos(8);
    const rand = mulberry32(109);
    const leafColors = ['#347c26', '#429430', '#29631d', '#4fa939', '#225317'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const isGap = rand() < 0.14 && (x + y) % 2 === 0;
        ctx.fillStyle = isGap
          ? '#173a11'
          : leafColors[Math.floor(rand() * leafColors.length)];
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
    // Leaf cluster highlights & shaded underside
    ctx.fillStyle = 'rgba(148, 228, 108, 0.34)';
    ctx.fillRect(ox + 2, oy + 2, 2, 2);
    ctx.fillRect(ox + 10, oy + 4, 2, 2);
    ctx.fillRect(ox + 5, oy + 10, 2, 2);
    ctx.fillRect(ox + 12, oy + 11, 2, 2);
    ctx.fillStyle = 'rgba(18, 48, 12, 0.35)';
    ctx.fillRect(ox + 3, oy + 4, 2, 1);
    ctx.fillRect(ox + 10, oy + 6, 2, 1);
    ctx.fillRect(ox + 5, oy + 12, 2, 1);
  }
  // 9..11: Coal, Iron, Gold Ores
  drawOreTile(ctx, ...pos(9), ['#1b1e24', '#2b3038', '#121418', '#3c424c'], 110);
  drawOreTile(ctx, ...pos(10), ['#d5ab8a', '#c29370', '#e9ceb6', '#f7e4d2'], 111);
  drawOreTile(ctx, ...pos(11), ['#f5c52b', '#db9f14', '#ffe564', '#fff5a8'], 112);

  // 12: Planks (clean beveled wooden boards with warm highlights & seam shadows)
  {
    const [ox, oy] = pos(12);
    drawNoiseTile(ctx, ox, oy, ['#c29659', '#b5884d', '#cda264', '#a97e44'], 113);
    // Horizontal plank bevel highlights & grooves
    for (let y = 0; y < 16; y += 4) {
      ctx.fillStyle = '#6f4d23';
      ctx.fillRect(ox, oy + y, 16, 1);
      ctx.fillStyle = 'rgba(255, 232, 186, 0.22)';
      ctx.fillRect(ox, oy + y + 1, 16, 1);
    }
    // Staggered vertical plank joints
    ctx.fillStyle = '#6f4d23';
    ctx.fillRect(ox + 7, oy, 1, 4);
    ctx.fillRect(ox + 12, oy + 4, 1, 4);
    ctx.fillRect(ox + 4, oy + 8, 1, 4);
    ctx.fillRect(ox + 10, oy + 12, 1, 4);
  }
  // 13: Cobblestone (beveled irregular masonry stones with mortar shadow & top-left highlight)
  {
    const [ox, oy] = pos(13);
    drawNoiseTile(ctx, ox, oy, ['#787e85', '#8c929a', '#646a71', '#9aa0a8'], 114);
    // Crisp dark mortar lines
    ctx.fillStyle = '#3f444a';
    ctx.fillRect(ox, oy + 5, 16, 1);
    ctx.fillRect(ox, oy + 11, 16, 1);
    ctx.fillRect(ox + 5, oy, 1, 6);
    ctx.fillRect(ox + 12, oy, 1, 5);
    ctx.fillRect(ox + 11, oy + 5, 1, 6);
    ctx.fillRect(ox + 2, oy + 6, 1, 5);
    ctx.fillRect(ox + 3, oy + 11, 1, 5);
    ctx.fillRect(ox + 10, oy + 11, 1, 5);
    // Subtle sunlit bevel highlights on top edge of each cobble
    ctx.fillStyle = 'rgba(255, 255, 255, 0.20)';
    ctx.fillRect(ox + 1, oy + 1, 3, 1);
    ctx.fillRect(ox + 7, oy + 1, 4, 1);
    ctx.fillRect(ox + 4, oy + 7, 6, 1);
    ctx.fillRect(ox + 13, oy + 7, 2, 1);
    ctx.fillRect(ox + 5, oy + 12, 4, 1);
  }
  // 14: Crafting Table Top
  {
    const [ox, oy] = pos(14);
    drawNoiseTile(ctx, ox, oy, ['#b9894b', '#a87a3f', '#c7995a'], 115);
    ctx.fillStyle = '#5a3a18';
    ctx.fillRect(ox, oy, 16, 1);
    ctx.fillRect(ox, oy + 15, 16, 1);
    ctx.fillRect(ox, oy, 1, 16);
    ctx.fillRect(ox + 15, oy, 1, 16);
    ctx.fillRect(ox + 5, oy + 1, 1, 14);
    ctx.fillRect(ox + 10, oy + 1, 1, 14);
    ctx.fillRect(ox + 1, oy + 5, 14, 1);
    ctx.fillRect(ox + 1, oy + 10, 14, 1);
  }
  // 15: Crafting Table Side
  {
    const [ox, oy] = pos(15);
    drawNoiseTile(ctx, ox, oy, ['#ae7f44', '#9c6f37', '#bc8e50'], 116);
    ctx.fillStyle = '#5e3d1a';
    ctx.fillRect(ox, oy, 16, 2);
    ctx.fillRect(ox, oy + 14, 16, 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(ox + 4, oy + 5, 2, 6);
    ctx.fillRect(ox + 10, oy + 4, 3, 2);
    ctx.fillStyle = '#6b421c';
    ctx.fillRect(ox + 11, oy + 6, 1, 5);
  }
  // 16: Torch
  {
    const [ox, oy] = pos(16);
    ctx.fillStyle = '#5a3c1d';
    ctx.fillRect(ox + 6, oy + 6, 4, 10);
    ctx.fillStyle = '#7c5328';
    ctx.fillRect(ox + 7, oy + 6, 2, 10);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(ox + 5, oy + 2, 6, 5);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(ox + 6, oy + 3, 4, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox + 7, oy + 4, 2, 2);
  }
  // 17: Glass
  {
    const [ox, oy] = pos(17);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.25)';
    ctx.fillRect(ox, oy, 16, 16);
    ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
    ctx.fillRect(ox, oy, 16, 1);
    ctx.fillRect(ox, oy + 15, 16, 1);
    ctx.fillRect(ox, oy, 1, 16);
    ctx.fillRect(ox + 15, oy, 1, 16);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fillRect(ox + 3, oy + 4, 2, 1);
    ctx.fillRect(ox + 4, oy + 3, 2, 1);
  }
  // 18: Snow Top, 19: Snow Side, 20: Bedrock, 21: Birch, 22-23: Cactus
  drawNoiseTile(ctx, ...pos(18), ['#f1f5f9', '#e2ecf5', '#ffffff', '#d8e6f2'], 118);
  {
    const [ox, oy] = pos(19);
    drawNoiseTile(ctx, ox, oy, ['#865c3b', '#795234', '#946743'], 119);
    const rand = mulberry32(120);
    for (let x = 0; x < 16; x++) {
      const d = 4 + Math.floor(rand() * 3);
      for (let y = 0; y < d; y++) {
        ctx.fillStyle = y === d - 1 ? '#cbd5e1' : '#f8fafc';
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
  }
  drawNoiseTile(ctx, ...pos(20), ['#272a30', '#181a1f', '#3a3e46', '#101216'], 121);
  {
    const [ox, oy] = pos(21);
    drawNoiseTile(ctx, ox, oy, ['#ecebe4', '#e0dfd6', '#f4f3ed', '#d4d2c7'], 122);
    ctx.fillStyle = '#33363b';
    ctx.fillRect(ox + 2, oy + 3, 4, 1);
    ctx.fillRect(ox + 10, oy + 6, 4, 1);
    ctx.fillRect(ox + 4, oy + 10, 5, 1);
    ctx.fillRect(ox + 11, oy + 14, 3, 1);
  }
  {
    const [ox, oy] = pos(22);
    drawNoiseTile(ctx, ox, oy, ['#347d2d', '#2b6c25', '#3e8d35', '#245c1f'], 123);
    ctx.fillStyle = '#1d4b19';
    for (let x = 3; x < 16; x += 4) ctx.fillRect(ox + x, oy, 1, 16);
  }
  {
    const [ox, oy] = pos(23);
    drawNoiseTile(ctx, ox, oy, ['#3c8b34', '#2e7127', '#4a9b40'], 124);
    ctx.fillStyle = '#20521b';
    ctx.fillRect(ox + 6, oy + 6, 4, 4);
  }

  // --- Stage 1 Tiles (24..63) ---
  // 24: Furnace Front/Side (glowing firebox)
  {
    const [ox, oy] = pos(24);
    drawNoiseTile(ctx, ox, oy, ['#6b7280', '#585f6b', '#7b828e'], 201);
    ctx.fillStyle = '#374151';
    ctx.fillRect(ox, oy, 16, 2);
    ctx.fillRect(ox, oy + 14, 16, 2);
    // Upper vent & glowing lower hearth
    ctx.fillStyle = '#111827';
    ctx.fillRect(ox + 3, oy + 3, 10, 4);
    ctx.fillRect(ox + 3, oy + 9, 10, 5);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(ox + 4, oy + 11, 8, 3);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(ox + 6, oy + 12, 4, 2);
  }
  // 25: Furnace Top
  {
    const [ox, oy] = pos(25);
    drawNoiseTile(ctx, ox, oy, ['#737982', '#646a73', '#808791'], 202);
    ctx.fillStyle = '#474c54';
    ctx.fillRect(ox, oy, 16, 1);
    ctx.fillRect(ox, oy + 15, 16, 1);
    ctx.fillRect(ox, oy, 1, 16);
    ctx.fillRect(ox + 15, oy, 1, 16);
  }
  // 26: Chest Side (wood + iron latch)
  {
    const [ox, oy] = pos(26);
    drawNoiseTile(ctx, ox, oy, ['#9c6b36', '#8b5e2e', '#ad783e'], 203);
    ctx.fillStyle = '#4a3116';
    ctx.fillRect(ox, oy, 16, 1);
    ctx.fillRect(ox, oy + 5, 16, 1);
    ctx.fillRect(ox, oy + 15, 16, 1);
    ctx.fillRect(ox, oy, 1, 16);
    ctx.fillRect(ox + 15, oy, 1, 16);
    // Metallic latch
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(ox + 7, oy + 4, 2, 4);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(ox + 7, oy + 7, 2, 1);
  }
  // 27: Chest Top
  {
    const [ox, oy] = pos(27);
    drawNoiseTile(ctx, ox, oy, ['#a37039', '#926330', '#b17c42'], 204);
    ctx.fillStyle = '#4a3116';
    ctx.fillRect(ox, oy, 16, 2);
    ctx.fillRect(ox, oy + 14, 16, 2);
    ctx.fillRect(ox, oy, 2, 16);
    ctx.fillRect(ox + 14, oy, 2, 16);
  }
  // 28: Iron Lantern
  {
    const [ox, oy] = pos(28);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(ox, oy, 16, 16);
    ctx.fillStyle = '#475569';
    ctx.fillRect(ox + 1, oy + 1, 14, 14);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(ox + 3, oy + 3, 10, 10);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(ox + 5, oy + 5, 6, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox + 7, oy + 7, 2, 2);
  }
  // 29: Campfire
  {
    const [ox, oy] = pos(29);
    drawNoiseTile(ctx, ox, oy, ['#52371e', '#3e2915', '#684729'], 205);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(ox + 3, oy + 4, 10, 8);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(ox + 5, oy + 5, 6, 6);
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(ox + 7, oy + 7, 2, 3);
  }
  // 30: Bed Top (red quilt + white pillow)
  {
    const [ox, oy] = pos(30);
    drawNoiseTile(ctx, ox, oy, ['#dc2626', '#b91c1c', '#ef4444'], 206);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(ox + 1, oy + 1, 14, 5);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(ox + 1, oy + 5, 14, 1);
  }
  // 31: Bed Side
  {
    const [ox, oy] = pos(31);
    drawNoiseTile(ctx, ox, oy, ['#9a6b38', '#83582c'], 207);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(ox, oy, 16, 7);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(ox, oy, 5, 5);
  }
  // 32: Bookshelf Side
  {
    const [ox, oy] = pos(32);
    ctx.fillStyle = '#8b5e2e';
    ctx.fillRect(ox, oy, 16, 16);
    const books = ['#dc2626', '#2563eb', '#16a34a', '#d97706', '#7c3aed', '#0d9488'];
    for (let row = 0; row < 2; row++) {
      const y0 = row === 0 ? 2 : 9;
      for (let bx = 1; bx < 15; bx += 2) {
        ctx.fillStyle = books[(bx + row * 3) % books.length];
        ctx.fillRect(ox + bx, oy + y0, 2, 5);
      }
    }
    ctx.fillStyle = '#5a3a18';
    ctx.fillRect(ox, oy, 16, 2);
    ctx.fillRect(ox, oy + 7, 16, 2);
    ctx.fillRect(ox, oy + 14, 16, 2);
  }
  // 33: Stone Bricks
  drawBrickPattern(ctx, ...pos(33), ['#7c828a', '#70767e', '#888e96'], '#4b5057', 208);
  // 34: Mossy Stone
  {
    const [ox, oy] = pos(34);
    drawNoiseTile(ctx, ox, oy, ['#73787e', '#656a70', '#83888f'], 209);
    const rand = mulberry32(210);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (rand() < 0.28) {
          ctx.fillStyle = rand() > 0.5 ? '#3f7d2a' : '#539938';
          ctx.fillRect(ox + x, oy + y, 1, 1);
        }
      }
    }
  }
  // 35: Clay Bricks
  drawBrickPattern(ctx, ...pos(35), ['#a3483b', '#913e32', '#b55446'], '#d6d3cd', 211);
  // 36: Sandstone
  {
    const [ox, oy] = pos(36);
    drawNoiseTile(ctx, ox, oy, ['#e2cf96', '#d6c184', '#ebd9a4'], 212);
    ctx.fillStyle = 'rgba(130, 105, 60, 0.28)';
    ctx.fillRect(ox, oy + 4, 16, 1);
    ctx.fillRect(ox, oy + 11, 16, 1);
  }
  // 37: Red Sand
  drawNoiseTile(ctx, ...pos(37), ['#c86d3b', '#ba6030', '#d67a48'], 213);
  // 38: Obsidian
  drawNoiseTile(ctx, ...pos(38), ['#161124', '#221938', '#0e0a17', '#352459'], 214);
  // 39: Ice
  {
    const [ox, oy] = pos(39);
    drawNoiseTile(ctx, ox, oy, ['#7dd3fc', '#93c5fd', '#bae6fd'], 215, 0.85);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(ox + 2, oy + 3, 5, 1);
    ctx.fillRect(ox + 8, oy + 11, 6, 1);
  }
  // 40: Clay, 41: Gravel, 42: Granite, 43: Diorite, 44: Andesite
  drawNoiseTile(ctx, ...pos(40), ['#9ca3af', '#9098a6', '#a8b0bc'], 216);
  drawNoiseTile(ctx, ...pos(41), ['#7d7c7a', '#636260', '#969491', '#52504e'], 217);
  drawNoiseTile(ctx, ...pos(42), ['#9e6b58', '#8c5a48', '#b07b67', '#754c3d'], 218);
  drawNoiseTile(ctx, ...pos(43), ['#d6d7db', '#c4c6cc', '#e5e7eb', '#9ca3af'], 219);
  drawNoiseTile(ctx, ...pos(44), ['#83868a', '#74777b', '#919499'], 220);

  // 45..48: Wool White, Red, Blue, Green
  drawNoiseTile(ctx, ...pos(45), ['#f1f5f9', '#e2e8f0', '#ffffff'], 221);
  drawNoiseTile(ctx, ...pos(46), ['#dc2626', '#b91c1c', '#ef4444'], 222);
  drawNoiseTile(ctx, ...pos(47), ['#2563eb', '#1d4ed8', '#3b82f6'], 223);
  drawNoiseTile(ctx, ...pos(48), ['#16a34a', '#15803d', '#22c55e'], 224);

  // 49..50: Slate & Amber Concrete
  drawNoiseTile(ctx, ...pos(49), ['#334155', '#2d3a4c', '#3b4b61'], 225);
  drawNoiseTile(ctx, ...pos(50), ['#d97706', '#c96c05', '#e6840e'], 226);

  // 51..56: Copper, Redstone, Lapis, Diamond, Emerald, Ancient Crystal Ores
  drawOreTile(ctx, ...pos(51), ['#ea580c', '#c2410c', '#34d399'], 227);
  drawOreTile(ctx, ...pos(52), ['#ef4444', '#dc2626', '#fca5a5'], 228);
  drawOreTile(ctx, ...pos(53), ['#2563eb', '#1d4ed8', '#60a5fa'], 229);
  drawOreTile(ctx, ...pos(54), ['#38bdf8', '#0ea5e9', '#bae6fd'], 230);
  drawOreTile(ctx, ...pos(55), ['#10b981', '#059669', '#6ee7b7'], 231);
  drawOreTile(ctx, ...pos(56), ['#c084fc', '#a855f7', '#f0abfc'], 232);

  // 57: Spruce Wood Side (deep vertical dark bark), 58: Cherry Wood Side, 59: Bamboo
  {
    const [ox, oy] = pos(57);
    drawNoiseTile(ctx, ox, oy, ['#402b19', '#322011', '#4f3620', '#2b1b0e'], 233);
    ctx.fillStyle = 'rgba(18, 10, 5, 0.5)';
    ctx.fillRect(ox + 3, oy, 1, 16);
    ctx.fillRect(ox + 9, oy + 2, 1, 12);
    ctx.fillRect(ox + 13, oy, 1, 16);
  }
  drawNoiseTile(ctx, ...pos(58), ['#592e3b', '#492430', '#703b4a'], 234);
  {
    const [ox, oy] = pos(59);
    drawNoiseTile(ctx, ox, oy, ['#65a30d', '#4d7c0f', '#84cc16'], 235);
    ctx.fillStyle = '#365314';
    for (let x = 3; x < 16; x += 4) ctx.fillRect(ox + x, oy, 1, 16);
    ctx.fillRect(ox, oy + 5, 16, 1);
    ctx.fillRect(ox, oy + 12, 16, 1);
  }
  // 60: Pumpkin
  {
    const [ox, oy] = pos(60);
    drawNoiseTile(ctx, ox, oy, ['#ea580c', '#d95309', '#f97316'], 236);
    ctx.fillStyle = '#9a3412';
    for (let x = 3; x < 16; x += 4) ctx.fillRect(ox + x, oy, 1, 16);
  }
  // 61: Melon
  {
    const [ox, oy] = pos(61);
    drawNoiseTile(ctx, ox, oy, ['#4d7c0f', '#65a30d', '#3f6212'], 237);
    ctx.fillStyle = '#1a2e05';
    for (let x = 2; x < 16; x += 4) ctx.fillRect(ox + x, oy, 2, 16);
  }
  // 62: Redstone Lamp
  {
    const [ox, oy] = pos(62);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(ox, oy, 16, 16);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(ox + 2, oy + 2, 12, 12);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(ox + 4, oy + 4, 8, 8);
  }
  // 63: Respawn Anchor
  {
    const [ox, oy] = pos(63);
    drawNoiseTile(ctx, ox, oy, ['#1e1b4b', '#17153b', '#312e81'], 238);
    ctx.fillStyle = '#c084fc';
    ctx.fillRect(ox + 3, oy + 3, 10, 10);
    ctx.fillStyle = '#f5d0fe';
    ctx.fillRect(ox + 6, oy + 6, 4, 4);
  }
  // 64: Blast Furnace Top
  {
    const [ox, oy] = pos(64);
    drawNoiseTile(ctx, ox, oy, ['#475569', '#3f4b5c', '#526074'], 301);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(ox + 3, oy + 3, 10, 10);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(ox + 4, oy + 4, 8, 8);
  }
  // 65: Blast Furnace Side/Front
  {
    const [ox, oy] = pos(65);
    drawNoiseTile(ctx, ox, oy, ['#475569', '#334155', '#526074'], 302);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(ox + 2, oy + 7, 12, 7);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(ox + 4, oy + 9, 8, 4);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(ox + 6, oy + 10, 4, 2);
  }
  // 66: Smoker Top
  {
    const [ox, oy] = pos(66);
    drawNoiseTile(ctx, ox, oy, ['#6b4423', '#5c3a1e', '#784e2a'], 303);
    ctx.fillStyle = '#334155';
    ctx.fillRect(ox + 4, oy + 4, 8, 8);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(ox + 6, oy + 6, 4, 4);
  }
  // 67: Smoker Side/Front
  {
    const [ox, oy] = pos(67);
    drawNoiseTile(ctx, ox, oy, ['#6b4423', '#5c3a1e', '#784e2a'], 304);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(ox + 2, oy + 6, 12, 8);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(ox + 4, oy + 8, 8, 5);
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(ox + 5, oy + 10, 6, 2);
  }
  // 68: Stonecutter Top (saw slot)
  {
    const [ox, oy] = pos(68);
    drawNoiseTile(ctx, ox, oy, ['#94a3b8', '#8391a6', '#a3b1c4'], 305);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(ox + 2, oy + 7, 12, 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(ox + 4, oy + 6, 8, 1);
  }
  // 69: Stonecutter Side
  {
    const [ox, oy] = pos(69);
    drawNoiseTile(ctx, ox, oy, ['#94a3b8', '#7e8ba0'], 306);
    ctx.fillStyle = '#7c5328';
    ctx.fillRect(ox, oy + 7, 16, 9);
    ctx.fillStyle = '#475569';
    ctx.fillRect(ox + 2, oy + 9, 12, 5);
  }
  // 70: Smithing Table Top
  {
    const [ox, oy] = pos(70);
    drawNoiseTile(ctx, ox, oy, ['#334155', '#273244', '#3f4d63'], 307);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(ox + 3, oy + 4, 10, 3);
    ctx.fillRect(ox + 5, oy + 9, 6, 3);
  }
  // 71: Smithing Table Side
  {
    const [ox, oy] = pos(71);
    drawNoiseTile(ctx, ox, oy, ['#5b3421', '#4a291a'], 308);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(ox, oy, 16, 4);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(ox + 4, oy + 7, 3, 6);
    ctx.fillRect(ox + 9, oy + 7, 3, 6);
  }
  // 72: Crafter Top (3x3 copper-trimmed grid)
  {
    const [ox, oy] = pos(72);
    drawNoiseTile(ctx, ox, oy, ['#64748b', '#526074'], 309);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(ox, oy, 16, 2);
    ctx.fillRect(ox, oy + 14, 16, 2);
    ctx.fillStyle = '#1e293b';
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        ctx.fillRect(ox + 2 + c * 4, oy + 3 + r * 4, 3, 3);
      }
    }
  }
  // 73: Crafter Side (redstone face)
  {
    const [ox, oy] = pos(73);
    drawNoiseTile(ctx, ox, oy, ['#64748b', '#475569'], 310);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(ox + 5, oy + 4, 6, 2);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(ox + 4, oy + 8, 8, 4);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(ox + 6, oy + 9, 4, 2);
  }
  // 74: Anvil Top
  {
    const [ox, oy] = pos(74);
    drawNoiseTile(ctx, ox, oy, ['#334155', '#273142', '#475569'], 311);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(ox + 1, oy + 1, 14, 1);
  }
  // 75: Anvil Side
  {
    const [ox, oy] = pos(75);
    drawNoiseTile(ctx, ox, oy, ['#1e293b', '#273244'], 312);
    ctx.fillStyle = '#475569';
    ctx.fillRect(ox + 1, oy + 2, 14, 4);
    ctx.fillStyle = '#334155';
    ctx.fillRect(ox + 5, oy + 6, 6, 5);
    ctx.fillRect(ox + 2, oy + 11, 12, 4);
  }
  // 76: Grindstone Top
  {
    const [ox, oy] = pos(76);
    drawNoiseTile(ctx, ox, oy, ['#9ca3af', '#858d99', '#adb4bf'], 313);
    ctx.fillStyle = '#7c5328';
    ctx.fillRect(ox + 1, oy + 6, 2, 4);
    ctx.fillRect(ox + 13, oy + 6, 2, 4);
  }
  // 77: Grindstone Side
  {
    const [ox, oy] = pos(77);
    drawNoiseTile(ctx, ox, oy, ['#7c5328', '#6b4620'], 314);
    ctx.fillStyle = '#9ca3af';
    ctx.fillRect(ox + 4, oy + 2, 8, 8);
    ctx.fillStyle = '#6b7280';
    ctx.fillRect(ox + 5, oy + 4, 6, 4);
  }
  // 78: Enchanting Table Top
  {
    const [ox, oy] = pos(78);
    drawNoiseTile(ctx, ox, oy, ['#991b1b', '#7f1d1d', '#b91c1c'], 315);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(ox, oy, 3, 3);
    ctx.fillRect(ox + 13, oy, 3, 3);
    ctx.fillRect(ox, oy + 13, 3, 3);
    ctx.fillRect(ox + 13, oy + 13, 3, 3);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(ox + 5, oy + 4, 6, 8);
  }
  // 79: Enchanting Table Side
  {
    const [ox, oy] = pos(79);
    drawNoiseTile(ctx, ox, oy, ['#1e1b4b', '#17153b', '#27235d'], 316);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(ox, oy, 16, 4);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(ox + 2, oy + 2, 2, 4);
    ctx.fillRect(ox + 12, oy + 2, 2, 4);
  }
  // 80: Loom Top (warp threads)
  {
    const [ox, oy] = pos(80);
    drawNoiseTile(ctx, ox, oy, ['#a16207', '#8c5506'], 317);
    ctx.fillStyle = '#f8fafc';
    for (let x = 2; x < 14; x += 2) ctx.fillRect(ox + x, oy + 2, 1, 12);
  }
  // 81: Loom Side
  {
    const [ox, oy] = pos(81);
    drawNoiseTile(ctx, ox, oy, ['#b45309', '#92400e'], 318);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(ox + 3, oy + 3, 10, 5);
    ctx.fillStyle = '#475569';
    ctx.fillRect(ox + 3, oy + 8, 10, 1);
  }
  // 82: Brewing Stand Top
  {
    const [ox, oy] = pos(82);
    drawNoiseTile(ctx, ox, oy, ['#475569', '#334155'], 319);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(ox + 6, oy + 6, 4, 4);
    ctx.fillStyle = '#c084fc';
    ctx.fillRect(ox + 2, oy + 2, 3, 3);
    ctx.fillRect(ox + 11, oy + 2, 3, 3);
    ctx.fillRect(ox + 6, oy + 12, 4, 3);
  }
  // 83: Brewing Stand Side
  {
    const [ox, oy] = pos(83);
    drawNoiseTile(ctx, ox, oy, ['#334155', '#1e293b'], 320);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(ox + 7, oy + 2, 2, 12);
    ctx.fillStyle = '#ec4899';
    ctx.fillRect(ox + 2, oy + 8, 3, 5);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(ox + 11, oy + 8, 3, 5);
  }
  // 84: Cartography Table Top (map sheet)
  {
    const [ox, oy] = pos(84);
    drawNoiseTile(ctx, ox, oy, ['#78350f', '#6b2f0c'], 321);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(ox + 2, oy + 2, 12, 12);
    ctx.fillStyle = '#65a30d';
    ctx.fillRect(ox + 3, oy + 3, 6, 5);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(ox + 9, oy + 6, 4, 6);
  }
  // 85: Cartography Table Side
  {
    const [ox, oy] = pos(85);
    drawNoiseTile(ctx, ox, oy, ['#5c3a21', '#4b2f1a'], 322);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(ox + 3, oy + 5, 4, 4);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(ox + 9, oy + 4, 4, 6);
  }
  // 86: Composter Top (organic soil bed)
  {
    const [ox, oy] = pos(86);
    drawNoiseTile(ctx, ox, oy, ['#7c5328', '#6b4620'], 323);
    ctx.fillStyle = '#3f6212';
    ctx.fillRect(ox + 2, oy + 2, 12, 12);
    ctx.fillStyle = '#65a30d';
    ctx.fillRect(ox + 4, oy + 5, 4, 3);
    ctx.fillRect(ox + 9, oy + 8, 3, 3);
  }
  // 87: Composter Side
  {
    const [ox, oy] = pos(87);
    drawNoiseTile(ctx, ox, oy, ['#7c5328', '#6b4620'], 324);
    ctx.fillStyle = '#451a03';
    ctx.fillRect(ox, oy + 3, 16, 1);
    ctx.fillRect(ox, oy + 8, 16, 1);
    ctx.fillRect(ox, oy + 13, 16, 1);
  }
  // 88: Cauldron Top (water basin)
  {
    const [ox, oy] = pos(88);
    drawNoiseTile(ctx, ox, oy, ['#334155', '#1e293b'], 325);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(ox + 2, oy + 2, 12, 12);
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(ox + 4, oy + 4, 4, 2);
  }
  // 89: Cauldron Side
  {
    const [ox, oy] = pos(89);
    drawNoiseTile(ctx, ox, oy, ['#334155', '#273244', '#475569'], 326);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(ox + 4, oy + 13, 3, 3);
    ctx.fillRect(ox + 9, oy + 13, 3, 3);
  }
  // 90: Polished Granite
  drawBrickPattern(ctx, ...pos(90), ['#a66353', '#995849', '#b57060'], '#6b3e33', 327);
  // 91: Polished Diorite
  drawBrickPattern(ctx, ...pos(91), ['#e5e7eb', '#d1d5db', '#f3f4f6'], '#9ca3af', 328);
  // 92: Polished Andesite
  drawBrickPattern(ctx, ...pos(92), ['#8f969e', '#7e868f', '#9ca3ab'], '#5a6168', 329);
  // 93: Chiseled Stone
  {
    const [ox, oy] = pos(93);
    drawNoiseTile(ctx, ox, oy, ['#80858c', '#747980'], 330);
    ctx.strokeStyle = '#3f444a';
    ctx.lineWidth = 1;
    ctx.strokeRect(ox + 1.5, oy + 1.5, 13, 13);
    ctx.strokeRect(ox + 4.5, oy + 4.5, 7, 7);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(ox + 6, oy + 6, 4, 4);
  }
  // 94: Cut Sandstone
  {
    const [ox, oy] = pos(94);
    drawNoiseTile(ctx, ox, oy, ['#e3c88d', '#d6b97c', '#ecd39d'], 331);
    ctx.fillStyle = '#b89b62';
    ctx.fillRect(ox, oy + 2, 16, 1);
    ctx.fillRect(ox, oy + 13, 16, 1);
  }
  // 95: Smooth Stone
  {
    const [ox, oy] = pos(95);
    drawNoiseTile(ctx, ox, oy, ['#a1a5ab', '#969ba1', '#aeb2b8'], 332);
    ctx.strokeStyle = '#6b7280';
    ctx.strokeRect(ox + 0.5, oy + 0.5, 15, 15);
  }

  // --- Stage 3 Overworld 16-Biome Ecosystem Tiles (96..127 — exact 8x16 POT atlas!) ---
  // 96: Basalt Side (hexagonal dark volcanic striations)
  {
    const [ox, oy] = pos(96);
    drawNoiseTile(ctx, ox, oy, ['#34363d', '#2b2d33', '#3e4049', '#23252a'], 401);
    ctx.fillStyle = '#1b1c20';
    ctx.fillRect(ox + 3, oy, 1, 16);
    ctx.fillRect(ox + 8, oy, 1, 16);
    ctx.fillRect(ox + 13, oy, 1, 16);
    ctx.fillStyle = 'rgba(130, 136, 152, 0.25)';
    ctx.fillRect(ox + 4, oy, 1, 16);
    ctx.fillRect(ox + 9, oy, 1, 16);
  }
  // 97: Basalt Top
  {
    const [ox, oy] = pos(97);
    drawNoiseTile(ctx, ox, oy, ['#464952', '#3a3c45', '#52555f', '#2f3138'], 402);
    ctx.strokeStyle = '#1d1e24';
    ctx.strokeRect(ox + 1.5, oy + 1.5, 13, 13);
    ctx.fillStyle = '#26282e';
    ctx.fillRect(ox + 6, oy + 6, 4, 4);
  }
  // 98: Volcanic Rock
  drawNoiseTile(ctx, ...pos(98), ['#2a2326', '#211b1e', '#382c2c', '#181416'], 403);
  // 99: Volcanic Ash
  drawNoiseTile(ctx, ...pos(99), ['#68666a', '#5b595e', '#76747a', '#4f4d52'], 404);
  // 100: Magma Block (glowing molten fissures inside dark basalt crust)
  {
    const [ox, oy] = pos(100);
    drawNoiseTile(ctx, ox, oy, ['#2d1b18', '#1e1210', '#3d221c'], 405);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(ox + 2, oy + 3, 5, 2);
    ctx.fillRect(ox + 9, oy + 1, 3, 6);
    ctx.fillRect(ox + 4, oy + 10, 8, 2);
    ctx.fillRect(ox + 1, oy + 7, 4, 2);
    ctx.fillRect(ox + 12, oy + 11, 3, 4);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(ox + 3, oy + 3, 3, 1);
    ctx.fillRect(ox + 10, oy + 2, 1, 4);
    ctx.fillRect(ox + 5, oy + 10, 5, 1);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(ox + 10, oy + 3, 1, 1);
    ctx.fillRect(ox + 7, oy + 10, 1, 1);
  }
  // 101: Lava Fallback / Icon Tile
  {
    const [ox, oy] = pos(101);
    drawNoiseTile(ctx, ox, oy, ['#ea580c', '#f97316', '#dc2626', '#c2410c'], 406);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(ox + 2, oy + 2, 5, 2);
    ctx.fillRect(ox + 8, oy + 7, 6, 2);
    ctx.fillRect(ox + 1, oy + 12, 6, 2);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(ox + 3, oy + 2, 2, 1);
    ctx.fillRect(ox + 10, oy + 7, 2, 1);
  }
  // 102: Volcanic Ore
  drawOreTile(ctx, ...pos(102), ['#ea580c', '#f97316', '#facc15', '#fef08a'], 407);
  // 103: Swamp Mud
  drawNoiseTile(ctx, ...pos(103), ['#3f3833', '#352f2a', '#494039', '#2c2623'], 408);
  // 104: Moss Block
  drawNoiseTile(ctx, ...pos(104), ['#4e7a2b', '#5e8f34', '#406622', '#6fa33e'], 409);
  // 105: Packed Ice
  {
    const [ox, oy] = pos(105);
    drawNoiseTile(ctx, ox, oy, ['#8cb8de', '#9ac4e8', '#7baad1', '#b4d6f2'], 410);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(ox + 2, oy + 2, 6, 1);
    ctx.fillRect(ox + 7, oy + 9, 7, 1);
  }
  // 106: Jungle Wood Side (warm mossy brown bark)
  {
    const [ox, oy] = pos(106);
    drawNoiseTile(ctx, ox, oy, ['#59442b', '#4d3a23', '#664f33'], 411);
    ctx.fillStyle = '#4a7c28';
    ctx.fillRect(ox + 2, oy + 2, 2, 5);
    ctx.fillRect(ox + 10, oy + 8, 3, 4);
    ctx.fillStyle = '#362716';
    ctx.fillRect(ox + 6, oy, 1, 16);
    ctx.fillRect(ox + 13, oy, 1, 16);
  }
  // 107: Acacia Wood Side (silver-grey grooved bark)
  {
    const [ox, oy] = pos(107);
    drawNoiseTile(ctx, ox, oy, ['#6b6560', '#5e5853', '#78726d', '#504b47'], 412);
    ctx.fillStyle = '#3c3835';
    ctx.fillRect(ox + 4, oy, 1, 16);
    ctx.fillRect(ox + 10, oy + 3, 1, 13);
  }
  // 108: Swamp Wood Side (dark gnarled bogwood)
  {
    const [ox, oy] = pos(108);
    drawNoiseTile(ctx, ox, oy, ['#3d3024', '#31261c', '#493a2b'], 413);
    ctx.fillStyle = '#3f5a2d';
    ctx.fillRect(ox + 1, oy + 9, 4, 4);
    ctx.fillRect(ox + 11, oy + 3, 3, 5);
  }
  // 109: Palm Wood Side (ringed sandy bark)
  {
    const [ox, oy] = pos(109);
    drawNoiseTile(ctx, ox, oy, ['#9c7d56', '#8d6f49', '#ab8d64'], 414);
    ctx.fillStyle = '#634c30';
    ctx.fillRect(ox, oy + 3, 16, 1);
    ctx.fillRect(ox, oy + 8, 16, 1);
    ctx.fillRect(ox, oy + 13, 16, 1);
  }
  // 110..114: Jungle, Acacia, Spruce, Palm, Swamp Leaves
  const paintLeaf = (tileIdx: number, palette: string[], seed: number) => {
    const [ox, oy] = pos(tileIdx);
    const rand = mulberry32(seed);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (rand() < 0.14 && (x + y) % 2 === 0) continue;
        ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
  };
  paintLeaf(110, ['#237a24', '#2e912e', '#1a5f1b', '#3ca837'], 415);
  paintLeaf(111, ['#6a7d2d', '#7d9135', '#586923', '#90a33e'], 416);
  paintLeaf(112, ['#244d38', '#2e6147', '#1a3b2a', '#3b7356'], 417);
  paintLeaf(113, ['#4ea632', '#5ec03c', '#3c8724', '#75cf4a'], 418);
  paintLeaf(114, ['#44592c', '#384a24', '#526b36', '#2c3b1b'], 419);

  // 115: Tall Grass (transparent cross sprite)
  {
    const [ox, oy] = pos(115);
    const blades = [2, 4, 6, 8, 10, 12, 13];
    blades.forEach((bx, i) => {
      const h = 5 + ((i * 3) % 7);
      ctx.fillStyle = i % 2 === 0 ? '#5ea836' : '#4a8c28';
      ctx.fillRect(ox + bx, oy + 16 - h, 1, h);
      if (h > 8) {
        ctx.fillStyle = '#79c949';
        ctx.fillRect(ox + bx, oy + 16 - h, 1, 2);
      }
    });
  }
  // 116: Fern
  {
    const [ox, oy] = pos(116);
    ctx.fillStyle = '#2f7a2c';
    ctx.fillRect(ox + 7, oy + 6, 2, 10);
    for (let i = 0; i < 4; i++) {
      const y = oy + 4 + i * 3;
      const w = 2 + i;
      ctx.fillStyle = i % 2 === 0 ? '#3fa13b' : '#2c7028';
      ctx.fillRect(ox + 7 - w, y, w, 2);
      ctx.fillRect(ox + 9, y, w, 2);
    }
  }
  // 117: Wildflower
  {
    const [ox, oy] = pos(117);
    ctx.fillStyle = '#3f8a2c';
    ctx.fillRect(ox + 7, oy + 7, 2, 9);
    ctx.fillRect(ox + 5, oy + 11, 2, 2);
    ctx.fillRect(ox + 9, oy + 10, 2, 2);
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(ox + 5, oy + 4, 6, 4);
    ctx.fillRect(ox + 6, oy + 3, 4, 6);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(ox + 7, oy + 5, 2, 2);
  }
  // 118: Dead Bush
  {
    const [ox, oy] = pos(118);
    ctx.fillStyle = '#785634';
    ctx.fillRect(ox + 7, oy + 9, 2, 7);
    ctx.fillRect(ox + 4, oy + 6, 3, 2);
    ctx.fillRect(ox + 9, oy + 7, 3, 2);
    ctx.fillRect(ox + 2, oy + 4, 2, 3);
    ctx.fillRect(ox + 12, oy + 4, 2, 4);
    ctx.fillStyle = '#5c3f24';
    ctx.fillRect(ox + 6, oy + 12, 4, 4);
  }
  // 119: River Reeds
  {
    const [ox, oy] = pos(119);
    [3, 8, 12].forEach((bx, i) => {
      ctx.fillStyle = i === 1 ? '#578a2b' : '#699e36';
      ctx.fillRect(ox + bx, oy + (i === 1 ? 1 : 3), 2, i === 1 ? 15 : 13);
      ctx.fillStyle = '#59331e';
      ctx.fillRect(ox + bx, oy + (i === 1 ? 2 : 4), 2, 4);
    });
  }
  // 120: Lily Pad
  {
    const [ox, oy] = pos(120);
    ctx.fillStyle = '#2d7a2b';
    ctx.fillRect(ox + 3, oy + 3, 10, 10);
    ctx.fillRect(ox + 2, oy + 5, 12, 6);
    ctx.fillRect(ox + 5, oy + 2, 6, 12);
    ctx.fillStyle = '#4ea63f';
    ctx.fillRect(ox + 4, oy + 4, 7, 7);
    ctx.clearRect(ox + 8, oy + 8, 6, 2);
  }
  // 121: Ocean Kelp
  {
    const [ox, oy] = pos(121);
    for (let y = 0; y < 16; y++) {
      const sway = Math.round(Math.sin(y * 0.55) * 1.4);
      ctx.fillStyle = y % 3 === 0 ? '#1b6b45' : '#278a59';
      ctx.fillRect(ox + 6 + sway, oy + y, 3, 1);
    }
  }
  // 122..124: Pink, Blue, Gold Coral
  drawNoiseTile(ctx, ...pos(122), ['#ec4899', '#db2777', '#f472b6', '#be185d'], 420);
  drawNoiseTile(ctx, ...pos(123), ['#0ea5e9', '#0284c7', '#38bdf8', '#0369a1'], 421);
  drawNoiseTile(ctx, ...pos(124), ['#f59e0b', '#d97706', '#fbbf24', '#b45309'], 422);
  // 125: Glow Flora (bioluminescent teal-cyan mushrooms)
  {
    const [ox, oy] = pos(125);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(ox + 5, oy + 10, 2, 6);
    ctx.fillRect(ox + 10, oy + 11, 2, 5);
    ctx.fillStyle = '#0d9488';
    ctx.fillRect(ox + 3, oy + 6, 6, 4);
    ctx.fillRect(ox + 8, oy + 8, 6, 3);
    ctx.fillStyle = '#5eead4';
    ctx.fillRect(ox + 4, oy + 7, 4, 2);
    ctx.fillRect(ox + 9, oy + 8, 4, 2);
    ctx.fillStyle = '#ccfbf1';
    ctx.fillRect(ox + 5, oy + 7, 1, 1);
    ctx.fillRect(ox + 11, oy + 8, 1, 1);
  }
  // 126: Mossy Stone Bricks
  {
    const [ox, oy] = pos(126);
    drawBrickPattern(ctx, ox, oy, ['#787e85', '#6c7278', '#868c94'], '#43484f', 423);
    const rand = mulberry32(424);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (rand() < 0.25) {
          ctx.fillStyle = rand() > 0.5 ? '#3d7c2a' : '#529c36';
          ctx.fillRect(ox + x, oy + y, 1, 1);
        }
      }
    }
  }
  // 127: Jungle Planks (warm cinnamon timber)
  {
    const [ox, oy] = pos(127);
    drawNoiseTile(ctx, ox, oy, ['#a8744d', '#986642', '#b8835b'], 425);
    for (let y = 0; y < 16; y += 4) {
      ctx.fillStyle = '#5f3a21';
      ctx.fillRect(ox, oy + y, 16, 1);
    }
  }

  // --- Stage 4 Inferno Dimension Tiles (128..161) ---
  // 128: Inferno Portal (swirling amber-crimson-violet energy curtain)
  {
    const [ox, oy] = pos(128);
    const rand = mulberry32(501);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const wave = Math.sin(x * 0.65 + y * 0.45) + Math.cos(x * 0.4 - y * 0.7);
        const col =
          wave > 1.1 ? '#ff9d2e'
          : wave > 0.3 ? '#d946ef'
          : wave > -0.45 ? '#9333ea'
          : '#581c87';
        ctx.fillStyle = rand() > 0.9 ? '#fde047' : col;
        ctx.globalAlpha = 0.84;
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }
  // 129: Infernal Stone (deep charred volcanic slate)
  {
    const [ox, oy] = pos(129);
    drawNoiseTile(ctx, ox, oy, ['#342529', '#2b1e22', '#3f2e33', '#24181b'], 502);
    ctx.fillStyle = 'rgba(255, 110, 60, 0.1)';
    ctx.fillRect(ox + 2, oy + 6, 7, 1);
    ctx.fillRect(ox + 7, oy + 12, 6, 1);
  }
  // 130: Scorched Basalt side (vertical volcanic columns)
  {
    const [ox, oy] = pos(130);
    drawNoiseTile(ctx, ox, oy, ['#2d2f36', '#25272d', '#3a3d45', '#1f2026'], 503);
    for (let x = 0; x < 16; x += 4) {
      ctx.fillStyle = '#17181c';
      ctx.fillRect(ox + x, oy, 1, 16);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(ox + x + 1, oy, 1, 16);
    }
  }
  // 131: Scorched Basalt top
  {
    const [ox, oy] = pos(131);
    drawNoiseTile(ctx, ox, oy, ['#31343b', '#282b31', '#3b3e46'], 504);
    ctx.strokeStyle = '#1b1d22';
    ctx.strokeRect(ox + 1.5, oy + 1.5, 13, 13);
  }
  // 132: Polished Basalt
  {
    const [ox, oy] = pos(132);
    drawNoiseTile(ctx, ox, oy, ['#3c3e47', '#353740', '#454852'], 505);
    ctx.strokeStyle = '#25272e';
    ctx.strokeRect(ox + 0.5, oy + 0.5, 15, 15);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(ox + 1, oy + 1, 14, 1);
  }
  // 133: Basalt Bricks (fortress masonry)
  {
    const [ox, oy] = pos(133);
    drawNoiseTile(ctx, ox, oy, ['#36323a', '#2e2a32', '#413c46'], 506);
    ctx.fillStyle = '#1a171c';
    ctx.fillRect(ox, oy + 7, 16, 1);
    ctx.fillRect(ox, oy + 15, 16, 1);
    ctx.fillRect(ox + 7, oy, 1, 8);
    ctx.fillRect(ox + 3, oy + 8, 1, 7);
    ctx.fillRect(ox + 12, oy + 8, 1, 7);
  }
  // 134: Fractured Obsidian (indigo-black with violet fracture lines)
  {
    const [ox, oy] = pos(134);
    drawNoiseTile(ctx, ox, oy, ['#191426', '#110d1c', '#261e38', '#0d0916'], 507);
    ctx.fillStyle = '#6d28d9';
    ctx.fillRect(ox + 3, oy + 2, 2, 1);
    ctx.fillRect(ox + 4, oy + 3, 2, 1);
    ctx.fillRect(ox + 10, oy + 9, 3, 1);
    ctx.fillRect(ox + 11, oy + 10, 1, 3);
  }
  // 135: Glowing Obsidian (magma-veined volcanic glass)
  {
    const [ox, oy] = pos(135);
    drawNoiseTile(ctx, ox, oy, ['#1d1526', '#140f1c', '#2c1e36'], 508);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(ox + 2, oy + 4, 4, 1);
    ctx.fillRect(ox + 5, oy + 5, 2, 3);
    ctx.fillRect(ox + 10, oy + 3, 3, 2);
    ctx.fillRect(ox + 9, oy + 11, 4, 2);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(ox + 5, oy + 6, 1, 1);
    ctx.fillRect(ox + 11, oy + 11, 1, 1);
  }
  // 136: Dense Ash / Ash top
  {
    const [ox, oy] = pos(136);
    drawNoiseTile(ctx, ox, oy, ['#5b5454', '#4d4647', '#6a6261', '#3f3a3b'], 509);
  }
  // 137: Ash Soil side
  {
    const [ox, oy] = pos(137);
    drawNoiseTile(ctx, ox, oy, ['#3b2d2b', '#302422', '#473634'], 510);
    drawNoiseTile(ctx, ox, oy, ['#5d5555', '#4f4848', '#696060'], 511);
    ctx.fillStyle = '#3b2d2b';
    ctx.fillRect(ox, oy + 5, 16, 11);
    ctx.fillStyle = '#5d5555';
    ctx.fillRect(ox + 2, oy + 5, 3, 2);
    ctx.fillRect(ox + 9, oy + 5, 4, 2);
  }
  // 138: Infernal Soil side
  {
    const [ox, oy] = pos(138);
    drawNoiseTile(ctx, ox, oy, ['#3c221d', '#311a16', '#4a2923'], 512);
    ctx.fillStyle = '#b93818';
    ctx.fillRect(ox, oy, 16, 4);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(ox + 1, oy + 3, 3, 2);
    ctx.fillRect(ox + 8, oy + 3, 4, 2);
    ctx.fillRect(ox + 13, oy + 3, 2, 1);
  }
  // 139: Infernal Soil top (warm ember moss)
  {
    const [ox, oy] = pos(139);
    drawNoiseTile(ctx, ox, oy, ['#9c2f16', '#b83c1c', '#7c2411', '#d9571c'], 513);
  }
  // 140: Sulfur Soil side
  {
    const [ox, oy] = pos(140);
    drawNoiseTile(ctx, ox, oy, ['#4a4024', '#3d341c', '#574c2c'], 514);
    ctx.fillStyle = '#9ca128';
    ctx.fillRect(ox, oy, 16, 4);
    ctx.fillStyle = '#c9cf3c';
    ctx.fillRect(ox + 3, oy + 3, 3, 2);
    ctx.fillRect(ox + 10, oy + 3, 4, 2);
  }
  // 141: Sulfur Soil top
  {
    const [ox, oy] = pos(141);
    drawNoiseTile(ctx, ox, oy, ['#9ea32a', '#b5ba38', '#838720', '#c7cc43'], 515);
  }
  // 142: Sulfur Rock
  {
    const [ox, oy] = pos(142);
    drawNoiseTile(ctx, ox, oy, ['#8c8332', '#787028', '#a39940', '#635c20'], 516);
    ctx.fillStyle = '#e5df55';
    ctx.fillRect(ox + 3, oy + 5, 3, 2);
    ctx.fillRect(ox + 10, oy + 10, 2, 2);
  }
  // 143: Ember Log side
  {
    const [ox, oy] = pos(143);
    drawNoiseTile(ctx, ox, oy, ['#2e1d19', '#241612', '#3a2520'], 517);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(ox + 3, oy + 2, 1, 5);
    ctx.fillRect(ox + 11, oy + 6, 1, 7);
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(ox + 7, oy + 9, 1, 4);
  }
  // 144: Ember Log top
  {
    const [ox, oy] = pos(144);
    drawNoiseTile(ctx, ox, oy, ['#2c1a15', '#3d241d'], 518);
    ctx.strokeStyle = '#ea580c';
    ctx.strokeRect(ox + 2.5, oy + 2.5, 11, 11);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(ox + 6, oy + 6, 4, 4);
  }
  // 145: Ember Planks
  {
    const [ox, oy] = pos(145);
    drawNoiseTile(ctx, ox, oy, ['#6b2d1f', '#5c2519', '#7d3625'], 519);
    for (let y = 0; y < 16; y += 4) {
      ctx.fillStyle = '#38150e';
      ctx.fillRect(ox, oy + y, 16, 1);
    }
  }
  // 146: Ember Leaves (glowing cutout canopy)
  {
    const [ox, oy] = pos(146);
    const rand = mulberry32(520);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = rand();
        if (r > 0.24) {
          ctx.fillStyle = r > 0.85 ? '#fde047' : r > 0.62 ? '#f97316' : r > 0.42 ? '#dc2626' : '#9a3412';
          ctx.fillRect(ox + x, oy + y, 1, 1);
        }
      }
    }
  }
  // 147: Crimson Fungi Cap
  {
    const [ox, oy] = pos(147);
    drawNoiseTile(ctx, ox, oy, ['#8c1d40', '#751735', '#a8264e'], 521);
    ctx.fillStyle = '#fb7185';
    ctx.fillRect(ox + 2, oy + 3, 3, 2);
    ctx.fillRect(ox + 10, oy + 6, 3, 3);
    ctx.fillRect(ox + 5, oy + 11, 2, 2);
  }
  // 148: Crimson Stem
  {
    const [ox, oy] = pos(148);
    drawNoiseTile(ctx, ox, oy, ['#b88f9a', '#a17884', '#c9a4ae'], 522);
    for (let x = 2; x < 16; x += 5) {
      ctx.fillStyle = '#754e5a';
      ctx.fillRect(ox + x, oy, 1, 16);
    }
  }
  // 149: Glow Cap (cross plant)
  {
    const [ox, oy] = pos(149);
    ctx.fillStyle = '#d6b4bc';
    ctx.fillRect(ox + 7, oy + 8, 2, 8);
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(ox + 4, oy + 5, 8, 4);
    ctx.fillRect(ox + 5, oy + 4, 6, 2);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(ox + 6, oy + 5, 2, 1);
    ctx.fillRect(ox + 10, oy + 7, 1, 1);
  }
  // 150: Ash Shrub (cross plant)
  {
    const [ox, oy] = pos(150);
    ctx.fillStyle = '#524949';
    ctx.fillRect(ox + 7, oy + 9, 2, 7);
    ctx.fillRect(ox + 4, oy + 6, 3, 4);
    ctx.fillRect(ox + 9, oy + 5, 3, 5);
    ctx.fillStyle = '#786e6e';
    ctx.fillRect(ox + 5, oy + 5, 1, 2);
    ctx.fillRect(ox + 11, oy + 4, 1, 2);
  }
  // 151: Infernal Flower (Ember Bloom)
  {
    const [ox, oy] = pos(151);
    ctx.fillStyle = '#4f2419';
    ctx.fillRect(ox + 7, oy + 7, 2, 9);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(ox + 5, oy + 3, 6, 5);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(ox + 7, oy + 4, 2, 2);
  }
  // 152: Sulfur Reed
  {
    const [ox, oy] = pos(152);
    ctx.fillStyle = '#9ca326';
    ctx.fillRect(ox + 5, oy + 3, 2, 13);
    ctx.fillRect(ox + 10, oy + 1, 2, 15);
    ctx.fillStyle = '#d9e04f';
    ctx.fillRect(ox + 5, oy + 2, 2, 2);
    ctx.fillRect(ox + 10, oy + 1, 2, 3);
  }
  // 153: Frost Fern (crystalline cyan plant)
  {
    const [ox, oy] = pos(153);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(ox + 7, oy + 3, 2, 13);
    ctx.fillRect(ox + 4, oy + 6, 3, 2);
    ctx.fillRect(ox + 9, oy + 6, 3, 2);
    ctx.fillRect(ox + 3, oy + 9, 4, 2);
    ctx.fillRect(ox + 9, oy + 9, 4, 2);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(ox + 7, oy + 2, 2, 2);
  }
  // 154: Ember Ore (Ignite Ore)
  {
    const [ox, oy] = pos(154);
    drawNoiseTile(ctx, ox, oy, ['#342529', '#2b1e22', '#3f2e33'], 524);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(ox + 3, oy + 3, 3, 3);
    ctx.fillRect(ox + 10, oy + 8, 4, 3);
    ctx.fillRect(ox + 5, oy + 11, 2, 3);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(ox + 4, oy + 4, 1, 1);
    ctx.fillRect(ox + 11, oy + 9, 1, 1);
  }
  // 155: Inferno Quartz Ore
  {
    const [ox, oy] = pos(155);
    drawNoiseTile(ctx, ox, oy, ['#3b2a2d', '#302023', '#473438'], 525);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(ox + 3, oy + 4, 4, 2);
    ctx.fillRect(ox + 9, oy + 3, 3, 3);
    ctx.fillRect(ox + 6, oy + 10, 5, 3);
    ctx.fillStyle = '#fecdd3';
    ctx.fillRect(ox + 10, oy + 4, 1, 1);
  }
  // 156: Sulfur Ore
  {
    const [ox, oy] = pos(156);
    drawNoiseTile(ctx, ox, oy, ['#3d3724', '#302b1b', '#4a432c'], 526);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(ox + 2, oy + 3, 4, 3);
    ctx.fillRect(ox + 9, oy + 9, 4, 4);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(ox + 3, oy + 4, 1, 1);
    ctx.fillRect(ox + 10, oy + 10, 2, 1);
  }
  // 157: Crimson Crystal
  {
    const [ox, oy] = pos(157);
    drawNoiseTile(ctx, ox, oy, ['#881337', '#be123c', '#e11d48', '#fb7185'], 527);
    ctx.fillStyle = '#ffe4e6';
    ctx.fillRect(ox + 3, oy + 3, 3, 2);
    ctx.fillRect(ox + 9, oy + 9, 3, 3);
  }
  // 158: Ember Lamp
  {
    const [ox, oy] = pos(158);
    drawNoiseTile(ctx, ox, oy, ['#f59e0b', '#fbbf24', '#fde047', '#ea580c'], 528);
    ctx.strokeStyle = '#451a03';
    ctx.strokeRect(ox + 0.5, oy + 0.5, 15, 15);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(ox + 7, oy, 2, 16);
    ctx.fillRect(ox, oy + 7, 16, 2);
  }
  // 159: Frost Obsidian
  {
    const [ox, oy] = pos(159);
    drawNoiseTile(ctx, ox, oy, ['#10182e', '#0a1021', '#1a2744'], 529);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(ox + 2, oy + 3, 4, 1);
    ctx.fillRect(ox + 5, oy + 4, 2, 3);
    ctx.fillRect(ox + 9, oy + 10, 4, 2);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(ox + 10, oy + 10, 1, 1);
  }
  // 160: Rime Ice (glowing translucent cyan-white)
  {
    const [ox, oy] = pos(160);
    ctx.globalAlpha = 0.88;
    drawNoiseTile(ctx, ox, oy, ['#7dd3fc', '#bae6fd', '#38bdf8', '#e0f2fe'], 530);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox + 2, oy + 2, 4, 1);
    ctx.fillRect(ox + 10, oy + 8, 3, 1);
    ctx.globalAlpha = 1;
  }
  // 161: Frost Ash
  {
    const [ox, oy] = pos(161);
    drawNoiseTile(ctx, ox, oy, ['#cbd5e1', '#b6c7d9', '#e2e8f0', '#9db3c9'], 531);
  }
  // 162: Voidstone (stratified ancient dark slate-charcoal with subtle navy veins)
  {
    const [ox, oy] = pos(162);
    drawNoiseTile(ctx, ox, oy, ['#181826', '#141420', '#1e1e30', '#11111b'], 601);
    ctx.fillStyle = 'rgba(76, 86, 130, 0.22)';
    ctx.fillRect(ox + 1, oy + 3, 7, 1);
    ctx.fillRect(ox + 7, oy + 9, 7, 1);
    ctx.fillRect(ox + 2, oy + 13, 6, 1);
    ctx.fillStyle = 'rgba(4, 4, 10, 0.65)';
    ctx.fillRect(ox + 1, oy + 4, 7, 1);
    ctx.fillRect(ox + 8, oy + 10, 6, 1);
    ctx.fillRect(ox + 3, oy + 14, 5, 1);
  }
  // 163: Cracked Voidstone (monolith rock traced with subtle glowing violet fissures)
  {
    const [ox, oy] = pos(163);
    drawNoiseTile(ctx, ox, oy, ['#171625', '#12111d', '#201d32', '#0f0e19'], 602);
    ctx.fillStyle = '#090710';
    ctx.fillRect(ox + 2, oy + 2, 1, 6);
    ctx.fillRect(ox + 3, oy + 7, 5, 1);
    ctx.fillRect(ox + 7, oy + 8, 1, 5);
    ctx.fillRect(ox + 11, oy + 1, 1, 5);
    ctx.fillRect(ox + 10, oy + 5, 4, 1);
    ctx.fillStyle = 'rgba(139, 92, 246, 0.72)';
    ctx.fillRect(ox + 3, oy + 7, 3, 1);
    ctx.fillRect(ox + 11, oy + 3, 1, 2);
    ctx.fillRect(ox + 7, oy + 10, 1, 2);
  }
  // 164: Abyssal Slate (deep layered cavern shale)
  {
    const [ox, oy] = pos(164);
    drawNoiseTile(ctx, ox, oy, ['#11121e', '#0d0e18', '#17192a', '#0a0a13'], 603);
    ctx.fillStyle = 'rgba(54, 62, 102, 0.2)';
    for (let y = 1; y < 16; y += 3) {
      ctx.fillRect(ox + ((y * 3) % 5), oy + y, 10, 1);
    }
    ctx.fillStyle = 'rgba(3, 3, 8, 0.72)';
    for (let y = 2; y < 16; y += 3) {
      ctx.fillRect(ox, oy + y, 16, 1);
    }
  }
  // 165: Voidsoil Top (muted plum-charcoal organic dusk turf)
  {
    const [ox, oy] = pos(165);
    drawNoiseTile(ctx, ox, oy, ['#241b33', '#1e162b', '#2c2140', '#181224'], 604);
    const rand = mulberry32(605);
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = rand() > 0.55 ? '#392854' : '#140f1d';
      ctx.fillRect(ox + Math.floor(rand() * 14), oy + Math.floor(rand() * 14), 2, 1);
    }
    ctx.fillStyle = '#5b3f82';
    ctx.fillRect(ox + 4, oy + 3, 1, 1);
    ctx.fillRect(ox + 12, oy + 10, 1, 1);
  }
  // 166: Voidsoil Side (overhanging dusk turf over Voidstone base)
  {
    const [ox, oy] = pos(166);
    drawNoiseTile(ctx, ox, oy, ['#181826', '#141420', '#1e1e30', '#11111b'], 606);
    const rim = [4, 5, 4, 3, 4, 6, 4, 5, 3, 4, 5, 4, 6, 4, 3, 4];
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < rim[x]; y++) {
        ctx.fillStyle = y === 0 ? '#392854' : y === rim[x] - 1 ? '#1c1329' : '#261b38';
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
      ctx.fillStyle = 'rgba(6, 4, 12, 0.72)';
      ctx.fillRect(ox + x, oy + rim[x], 1, 1);
    }
  }
  // 167: Void Mycelium (dark-violet organic fibrous bark/fronds)
  {
    const [ox, oy] = pos(167);
    drawNoiseTile(ctx, ox, oy, ['#2d1b46', '#24143a', '#3b245c', '#1c102e'], 607);
    ctx.fillStyle = '#583482';
    ctx.fillRect(ox + 2, oy + 1, 1, 12);
    ctx.fillRect(ox + 6, oy + 3, 1, 11);
    ctx.fillRect(ox + 11, oy + 2, 1, 13);
    ctx.fillStyle = 'rgba(167, 139, 250, 0.45)';
    ctx.fillRect(ox + 2, oy + 4, 1, 2);
    ctx.fillRect(ox + 11, oy + 9, 1, 2);
    ctx.fillRect(ox + 6, oy + 7, 1, 1);
  }
  // 168: Void Crystal (dark glass prism housing radiant violet core facets)
  {
    const [ox, oy] = pos(168);
    drawNoiseTile(ctx, ox, oy, ['#2e1065', '#4c1d95', '#6d28d9', '#3b0764'], 608);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(ox + 3, oy + 2, 4, 5);
    ctx.fillRect(ox + 8, oy + 6, 5, 6);
    ctx.fillStyle = '#d8b4fe';
    ctx.fillRect(ox + 4, oy + 3, 2, 3);
    ctx.fillRect(ox + 9, oy + 7, 2, 3);
    ctx.fillStyle = '#f5f3ff';
    ctx.fillRect(ox + 4, oy + 3, 1, 1);
    ctx.fillRect(ox + 10, oy + 8, 1, 1);
  }
  // 169: Rift Obsidian (monolithic black glass with faint indigo sheen)
  {
    const [ox, oy] = pos(169);
    drawNoiseTile(ctx, ox, oy, ['#0a0812', '#0d0b18', '#06050c', '#130e24'], 609);
    ctx.fillStyle = 'rgba(67, 56, 202, 0.28)';
    ctx.fillRect(ox + 1, oy + 1, 4, 1);
    ctx.fillRect(ox + 9, oy + 5, 5, 1);
    ctx.fillRect(ox + 3, oy + 12, 6, 1);
    ctx.fillStyle = 'rgba(139, 92, 246, 0.18)';
    ctx.fillRect(ox + 2, oy + 2, 1, 3);
    ctx.fillRect(ox + 12, oy + 11, 2, 1);
  }
  // 170: Anomaly Lattice (ancient carved cosmic ring frame & violet pulsing core)
  {
    const [ox, oy] = pos(170);
    drawNoiseTile(ctx, ox, oy, ['#171526', '#100e1c', '#201c36'], 610);
    ctx.fillStyle = '#07060d';
    ctx.fillRect(ox + 2, oy + 2, 12, 12);
    ctx.fillStyle = '#312e59';
    ctx.fillRect(ox + 0, oy + 0, 16, 2);
    ctx.fillRect(ox + 0, oy + 14, 16, 2);
    ctx.fillRect(ox + 0, oy + 0, 2, 16);
    ctx.fillRect(ox + 14, oy + 0, 2, 16);
    ctx.fillStyle = '#7c3aed';
    ctx.fillRect(ox + 4, oy + 4, 8, 1);
    ctx.fillRect(ox + 4, oy + 11, 8, 1);
    ctx.fillRect(ox + 4, oy + 4, 1, 8);
    ctx.fillRect(ox + 11, oy + 4, 1, 8);
    ctx.fillStyle = '#c084fc';
    ctx.fillRect(ox + 6, oy + 6, 4, 4);
    ctx.fillStyle = '#ede9fe';
    ctx.fillRect(ox + 7, oy + 7, 2, 2);
  }
  // 171: End Portal Frame Top (carved pale-teal frame rim around pale End Stone inner socket)
  {
    const [ox, oy] = pos(171);
    drawNoiseTile(ctx, ox, oy, ['#d8daa4', '#cbc98f', '#e1e2b0'], 701);
    // Raised teal-slate outer rim
    ctx.fillStyle = '#2d6d68';
    ctx.fillRect(ox, oy, 16, 3);
    ctx.fillRect(ox, oy + 13, 16, 3);
    ctx.fillRect(ox, oy, 3, 16);
    ctx.fillRect(ox + 13, oy, 3, 16);
    ctx.fillStyle = '#3f8f88';
    ctx.fillRect(ox + 1, oy + 1, 14, 1);
    ctx.fillRect(ox + 1, oy + 1, 1, 14);
    ctx.fillStyle = '#1b4745';
    ctx.fillRect(ox + 3, oy + 3, 10, 1);
    ctx.fillRect(ox + 3, oy + 12, 10, 1);
    // Central recessed eye socket
    ctx.fillStyle = '#274442';
    ctx.fillRect(ox + 5, oy + 5, 6, 6);
    ctx.fillStyle = '#132827';
    ctx.fillRect(ox + 6, oy + 6, 4, 4);
    // Corner golden studs
    ctx.fillStyle = '#99d5cf';
    ctx.fillRect(ox + 1, oy + 1, 1, 1);
    ctx.fillRect(ox + 14, oy + 1, 1, 1);
    ctx.fillRect(ox + 1, oy + 14, 1, 1);
    ctx.fillRect(ox + 14, oy + 14, 1, 1);
  }
  // 172: End Portal Frame Side (pale End Stone lower body with carved teal cap overhang)
  {
    const [ox, oy] = pos(172);
    drawNoiseTile(ctx, ox, oy, ['#dedfa9', '#d2d096', '#e6e7b8', '#c6c48a'], 702);
    // Top teal collar
    ctx.fillStyle = '#2d6d68';
    ctx.fillRect(ox, oy, 16, 5);
    ctx.fillStyle = '#479e95';
    ctx.fillRect(ox, oy, 16, 2);
    ctx.fillStyle = '#1b4745';
    ctx.fillRect(ox, oy + 5, 16, 1);
    // Hanging ancient rune tabs
    ctx.fillStyle = '#337d77';
    ctx.fillRect(ox + 2, oy + 5, 3, 3);
    ctx.fillRect(ox + 11, oy + 5, 3, 3);
    ctx.fillStyle = '#99d5cf';
    ctx.fillRect(ox + 7, oy + 2, 2, 2);
  }
  // 173: End Stone (iconic pale porous buttercream stone)
  {
    const [ox, oy] = pos(173);
    drawNoiseTile(ctx, ox, oy, ['#dedfa9', '#d5d49c', '#e6e7ba', '#c8c78d'], 703);
    const rand = mulberry32(704);
    for (let i = 0; i < 16; i++) {
      const sx = Math.floor(rand() * 14);
      const sy = Math.floor(rand() * 14);
      ctx.fillStyle = rand() > 0.45 ? '#b9b87d' : '#f2f3cb';
      ctx.fillRect(ox + sx, oy + sy, 2, 1 + (rand() > 0.65 ? 1 : 0));
    }
  }
  // 174: End Portal fallback tile (deep starlit cosmic indigo)
  {
    const [ox, oy] = pos(174);
    drawNoiseTile(ctx, ox, oy, ['#070212', '#0e0524', '#160836', '#04010a'], 705);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(ox + 3, oy + 4, 2, 2);
    ctx.fillRect(ox + 11, oy + 9, 2, 2);
    ctx.fillStyle = '#5eead4';
    ctx.fillRect(ox + 8, oy + 3, 1, 1);
    ctx.fillRect(ox + 5, oy + 12, 1, 1);
  }
  // 175: End Stone Bricks
  {
    const [ox, oy] = pos(175);
    drawBrickPattern(ctx, ox, oy, ['#d8d9a4', '#cfce97', '#e2e3b4', '#c5c48c'], '#8d8c5c', 706);
  }
  // 176: Purpur Block (smooth lavender-mauve quadrants)
  {
    const [ox, oy] = pos(176);
    drawNoiseTile(ctx, ox, oy, ['#a97fb0', '#9c71a4', '#b48cba', '#93679b'], 707);
    ctx.fillStyle = '#6d4775';
    ctx.fillRect(ox, oy + 7, 16, 1);
    ctx.fillRect(ox + 7, oy, 1, 16);
    ctx.fillRect(ox, oy + 15, 16, 1);
    ctx.fillRect(ox + 15, oy, 1, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(ox + 1, oy + 1, 5, 1);
    ctx.fillRect(ox + 9, oy + 9, 5, 1);
  }
  // 177: Purpur Pillar Side (vertical fluted ridges)
  {
    const [ox, oy] = pos(177);
    drawNoiseTile(ctx, ox, oy, ['#a97fb0', '#9c71a4', '#b890be'], 708);
    for (let x = 0; x < 16; x += 4) {
      ctx.fillStyle = '#6d4775';
      ctx.fillRect(ox + x, oy, 1, 16);
      ctx.fillStyle = '#d3b2d9';
      ctx.fillRect(ox + x + 1, oy, 1, 16);
    }
  }
  // 178: Purpur Pillar Top (concentric rosette)
  {
    const [ox, oy] = pos(178);
    drawNoiseTile(ctx, ox, oy, ['#a97fb0', '#9d72a4'], 709);
    ctx.fillStyle = '#6d4775';
    ctx.fillRect(ox + 2, oy + 2, 12, 12);
    ctx.fillStyle = '#c59ccb';
    ctx.fillRect(ox + 4, oy + 4, 8, 8);
    ctx.fillStyle = '#7e5287';
    ctx.fillRect(ox + 6, oy + 6, 4, 4);
  }
  // 179: Chorus Blossom (luminescent violet-magenta cellular clusters)
  {
    const [ox, oy] = pos(179);
    drawNoiseTile(ctx, ox, oy, ['#4a205c', '#5c2870', '#3d194d', '#6b2f80'], 710);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(ox + 2, oy + 3, 4, 4);
    ctx.fillRect(ox + 9, oy + 8, 5, 4);
    ctx.fillStyle = '#e9d5ff';
    ctx.fillRect(ox + 3, oy + 4, 2, 2);
    ctx.fillRect(ox + 10, oy + 9, 2, 2);
  }
  // 180: Dragon Egg (obsidian shell flecked with glowing magenta-violet dragon spots)
  {
    const [ox, oy] = pos(180);
    drawNoiseTile(ctx, ox, oy, ['#0f0918', '#170d24', '#09050f', '#211233'], 711);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(ox + 3, oy + 4, 2, 2);
    ctx.fillRect(ox + 10, oy + 2, 2, 2);
    ctx.fillRect(ox + 8, oy + 9, 3, 2);
    ctx.fillRect(ox + 2, oy + 12, 2, 2);
    ctx.fillStyle = '#e879f9';
    ctx.fillRect(ox + 4, oy + 4, 1, 1);
    ctx.fillRect(ox + 9, oy + 9, 1, 1);
  }
}

export const ATLAS_RENDER_SCALE = 2; // Crisp 32x32 rendered tiles from 16x16 voxel motifs (256x512 logical atlas)
export const RENDER_TILE_SIZE = TILE_SIZE * ATLAS_RENDER_SCALE;
export const ATLAS_TILE_PAD = 16; // 16px extruded gutter per side -> 64x64 cell in power-of-two 512x1024 GPU atlas
export const ATLAS_CELL_SIZE = RENDER_TILE_SIZE + ATLAS_TILE_PAD * 2;

let cachedBaseAtlasCanvas: HTMLCanvasElement | null = null;
let cachedAtlasCanvas: HTMLCanvasElement | null = null;

/**
 * Deterministic sub-pixel voxel polish:
 * Upscales the crisp 16x16 pixel-art atlas to 32x32 with balanced micro-grain,
 * gentle sunlit edge bevels, and subtle seam grounding so blocks look crisp and
 * warm up close without shimmering or noisy over-sharpening at distance.
 */
function buildEnhancedAtlasCanvas(srcCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const srcCtx = srcCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w * ATLAS_RENDER_SCALE;
  outCanvas.height = h * ATLAS_RENDER_SCALE;
  const outCtx = outCanvas.getContext('2d')!;
  outCtx.imageSmoothingEnabled = false;
  const outImg = outCtx.createImageData(outCanvas.width, outCanvas.height);
  const out = outImg.data;

  const lumAt = (x: number, y: number): number => {
    const cx = Math.max(0, Math.min(w - 1, x));
    const cy = Math.max(0, Math.min(h - 1, y));
    const i = (cy * w + cx) * 4;
    return 0.299 * srcData[i] + 0.587 * srcData[i + 1] + 0.114 * srcData[i + 2];
  };

  for (let sy = 0; sy < h; sy++) {
    const tileY = sy % TILE_SIZE;
    const isTopEdge = tileY === 0;
    const isBotEdge = tileY === TILE_SIZE - 1;
    for (let sx = 0; sx < w; sx++) {
      const tileX = sx % TILE_SIZE;
      const isLeftEdge = tileX === 0;
      const isRightEdge = tileX === TILE_SIZE - 1;

      const si = (sy * w + sx) * 4;
      const r = srcData[si];
      const g = srcData[si + 1];
      const b = srcData[si + 2];
      const a = srcData[si + 3];
      if (a < 8) continue;

      const lSelf = 0.299 * r + 0.587 * g + 0.114 * b;
      const lUp = isTopEdge ? lSelf : lumAt(sx, sy - 1);
      const lDown = isBotEdge ? lSelf : lumAt(sx, sy + 1);
      const lLeft = isLeftEdge ? lSelf : lumAt(sx - 1, sy);
      const lRight = isRightEdge ? lSelf : lumAt(sx + 1, sy);

      // Gentle directional micro-bevel for crisp tactile depth without ringing
      const bevelUp = Math.max(-8, Math.min(8, (lSelf - lUp) * 0.12));
      const bevelDown = Math.max(-8, Math.min(8, (lDown - lSelf) * 0.1));
      const bevelLeft = Math.max(-6, Math.min(6, (lSelf - lLeft) * 0.09));
      const bevelRight = Math.max(-6, Math.min(6, (lRight - lSelf) * 0.08));

      // Balanced deterministic 2x2 micro-grain (subtle close-up detail, calm at distance)
      const hBase = Math.imul(sx * 73856093 ^ sy * 19349663, 2654435761) >>> 0;

      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const ox = sx * 2 + dx;
          const oy = sy * 2 + dy;
          const oi = (oy * outCanvas.width + ox) * 4;

          const subHash = (hBase ^ (dx * 374761393 + dy * 668265263)) >>> 0;
          const microGrain = ((subHash & 15) / 15 - 0.5) * (a > 240 ? 4.8 : 2.2);
          const edgeBoost =
            (dy === 0 ? bevelUp : -bevelDown) + (dx === 0 ? bevelLeft : -bevelRight);
          // Subtle contact seam shading inside opaque block borders
          const borderShade =
            a > 240
              ? (isTopEdge && dy === 0) || (isLeftEdge && dx === 0)
                ? 2.2
                : (isBotEdge && dy === 1) || (isRightEdge && dx === 1)
                  ? -2.8
                  : 0
              : 0;

          const delta = microGrain + edgeBoost * 0.48 + borderShade;
          // Subtle warm sunlit vibrancy lift on opaque midtones without washing out colors
          const warmLift = a > 240 ? 1.5 : 0;
          out[oi] = clampByte(r + delta + warmLift);
          out[oi + 1] = clampByte(g + delta + warmLift * 0.45);
          out[oi + 2] = clampByte(b + delta - warmLift * 0.4);
          out[oi + 3] = a;
        }
      }
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Copies every 32x32 tile from the logical 256x512 atlas into the center of its
 * 64x64 cell inside the 512x1024 power-of-two GPU atlas, extruding edge pixels
 * into the 16px gutters on all 4 sides + corners to prevent mipmap bleed.
 */
export function syncPaddedAtlasCanvas(
  srcCanvas: HTMLCanvasElement,
  gpuCanvas: HTMLCanvasElement
): void {
  const targetW = ATLAS_COLS * ATLAS_CELL_SIZE;
  const targetH = ATLAS_ROWS * ATLAS_CELL_SIZE;
  if (gpuCanvas.width !== targetW || gpuCanvas.height !== targetH) {
    gpuCanvas.width = targetW;
    gpuCanvas.height = targetH;
  }
  const ctx = gpuCanvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, targetW, targetH);

  const T = RENDER_TILE_SIZE;
  const P = ATLAS_TILE_PAD;
  const C = ATLAS_CELL_SIZE;

  for (let row = 0; row < ATLAS_ROWS; row++) {
    for (let col = 0; col < ATLAS_COLS; col++) {
      const sx = col * T;
      const sy = row * T;
      const cx = col * C + P;
      const cy = row * C + P;

      // Center tile (exact 1:1 copy, zero resampling)
      ctx.drawImage(srcCanvas, sx, sy, T, T, cx, cy, T, T);

      // Extrude edges outward into gutters so mipmaps never pull adjacent tiles
      ctx.drawImage(srcCanvas, sx, sy, T, 1, cx, cy - P, T, P); // Top edge
      ctx.drawImage(srcCanvas, sx, sy + T - 1, T, 1, cx, cy + T, T, P); // Bottom edge
      ctx.drawImage(srcCanvas, sx, sy, 1, T, cx - P, cy, P, T); // Left edge
      ctx.drawImage(srcCanvas, sx + T - 1, sy, 1, T, cx + T, cy, P, T); // Right edge

      // Extrude 4 corner pixels
      ctx.drawImage(srcCanvas, sx, sy, 1, 1, cx - P, cy - P, P, P); // Top-left
      ctx.drawImage(srcCanvas, sx + T - 1, sy, 1, 1, cx + T, cy - P, P, P); // Top-right
      ctx.drawImage(srcCanvas, sx, sy + T - 1, 1, 1, cx - P, cy + T, P, P); // Bottom-left
      ctx.drawImage(srcCanvas, sx + T - 1, sy + T - 1, 1, 1, cx + T, cy + T, P, P); // Bottom-right
    }
  }
}

export function getBaseAtlasCanvas(): HTMLCanvasElement {
  if (!cachedBaseAtlasCanvas) {
    const raw = document.createElement('canvas');
    raw.width = ATLAS_COLS * TILE_SIZE;
    raw.height = ATLAS_ROWS * TILE_SIZE;
    const rawCtx = raw.getContext('2d')!;
    rawCtx.imageSmoothingEnabled = false;
    paintAtlas(rawCtx);
    cachedBaseAtlasCanvas = buildEnhancedAtlasCanvas(raw);
  }
  return cachedBaseAtlasCanvas;
}

export function createBlockAtlasTexture(): {
  texture: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
  gpuCanvas: HTMLCanvasElement;
} {
  const base = getBaseAtlasCanvas();
  const canvas = document.createElement('canvas');
  canvas.width = base.width;
  canvas.height = base.height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(base, 0, 0);
  cachedAtlasCanvas = canvas;

  const gpuCanvas = document.createElement('canvas');
  syncPaddedAtlasCanvas(canvas, gpuCanvas);

  const texture = new THREE.CanvasTexture(gpuCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter; // Crisp Minecraft-style close-up blocks
  texture.minFilter = THREE.LinearMipmapLinearFilter; // Zero shimmer at medium/far distance
  texture.generateMipmaps = true;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;

  return { texture, canvas, gpuCanvas };
}

/**
 * Seamlessly tileable 64x64 flowing caustic water texture for animated surface motion.
 */
export function paintAnimatedWaterCanvas(canvas: HTMLCanvasElement, tintHex?: string) {
  const size = canvas.width;
  const ctx = canvas.getContext('2d')!;
  const [tr, tg, tb] = hexToRgb(tintHex && /^#[0-9a-fA-F]{6}$/.test(tintHex) ? tintHex : '#2896e8');
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    const ny = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * Math.PI * 2;
      // Smooth periodic interference waves so UV scrolling tiles seamlessly with zero seams
      const w1 = Math.sin(nx * 2 + ny * 1.0);
      const w2 = Math.cos(nx * 1 - ny * 2.0 + 1.1);
      const w3 = Math.sin(nx * 3 + ny * 3.0 + 0.6) * 0.5;
      const wave = (w1 + w2 + w3) / 2.5; // -1..1
      const caustic = Math.pow(Math.max(0, 1 - Math.abs(wave - 0.15) * 2.1), 2.3);
      const pixelStep = ((x + y) & 1) === 0 ? 2 : -1.5;

      const idx = (y * size + x) * 4;
      d[idx] = clampByte(tr + wave * 16 + caustic * 84 + pixelStep);
      d[idx + 1] = clampByte(tg + wave * 21 + caustic * 90 + pixelStep);
      d[idx + 2] = clampByte(tb + wave * 18 + caustic * 68 + pixelStep);
      d[idx + 3] = clampByte(198 + caustic * 44);
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function createAnimatedWaterTexture(tintHex?: string): {
  texture: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  paintAnimatedWaterCanvas(canvas, tintHex);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return { texture, canvas };
}

/**
 * Seamlessly tileable 64x64 animated molten lava texture for volcanic craters & magma caves.
 */
export function createAnimatedLavaTexture(): {
  texture: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
} {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    const ny = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * Math.PI * 2;
      const v1 = Math.sin(nx * 2 + Math.cos(ny * 2));
      const v2 = Math.cos(ny * 3 - Math.sin(nx * 1.5 + 0.7));
      const v3 = Math.sin((nx + ny) * 2) * 0.5;
      const heat = Math.max(0, Math.min(1, (v1 + v2 + v3 + 2.5) / 5));
      const bright = Math.pow(heat, 1.5);
      const idx = (y * size + x) * 4;
      d[idx] = clampByte(185 + bright * 70);
      d[idx + 1] = clampByte(32 + bright * 188);
      d[idx + 2] = clampByte(8 + Math.pow(bright, 2.2) * 84);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return { texture, canvas };
}

export function getTileUVs(tileIndex: number): [number, number, number, number] {
  const col = tileIndex % ATLAS_COLS;
  const row = Math.floor(tileIndex / ATLAS_COLS);
  const totalW = ATLAS_COLS * ATLAS_CELL_SIZE;
  const totalH = ATLAS_ROWS * ATLAS_CELL_SIZE;
  const eps = 0.25; // Quarter-texel inset within the inner 32x32 tile
  const px0 = col * ATLAS_CELL_SIZE + ATLAS_TILE_PAD + eps;
  const px1 = col * ATLAS_CELL_SIZE + ATLAS_TILE_PAD + RENDER_TILE_SIZE - eps;
  const py0 = row * ATLAS_CELL_SIZE + ATLAS_TILE_PAD + eps;
  const py1 = row * ATLAS_CELL_SIZE + ATLAS_TILE_PAD + RENDER_TILE_SIZE - eps;
  const u0 = px0 / totalW;
  const u1 = px1 / totalW;
  const v1 = 1 - py0 / totalH;
  const v0 = 1 - py1 / totalH;
  return [u0, v0, u1, v1];
}

export function createCrackTextures(): THREE.CanvasTexture[] {
  const stages: THREE.CanvasTexture[] = [];
  for (let stage = 0; stage < 10; stage++) {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 16, 16);
    const rand = mulberry32(900 + stage * 19);
    const progress = (stage + 1) / 10;
    const branches = 2 + Math.floor(stage * 1.4);
    const darkAlpha = 0.34 + progress * 0.56;
    const lightAlpha = 0.1 + progress * 0.18;

    // Seed fractures radiating smoothly from center with crisp pixel stepping
    for (let b = 0; b < branches; b++) {
      const angle = (b / branches) * Math.PI * 2 + (rand() - 0.5) * 0.5;
      let cx = 7.5 + (rand() - 0.5) * 1.5;
      let cy = 7.5 + (rand() - 0.5) * 1.5;
      const steps = 2 + Math.round(stage * 1.15);
      for (let s = 0; s < steps; s++) {
        const px = Math.max(0, Math.min(15, Math.round(cx)));
        const py = Math.max(0, Math.min(15, Math.round(cy)));
        ctx.fillStyle = `rgba(10, 12, 16, ${darkAlpha.toFixed(2)})`;
        ctx.fillRect(px, py, 1, 1);

        // Subtle pale fracture bevel edge on deeper cracks for readability on dark stone/ores
        if (stage >= 2 && py > 0 && rand() > 0.52) {
          ctx.fillStyle = `rgba(226, 232, 240, ${lightAlpha.toFixed(2)})`;
          ctx.fillRect(px, py - 1, 1, 1);
        }

        if (stage >= 5 && s < steps - 2 && rand() > 0.58) {
          ctx.fillStyle = `rgba(10, 12, 16, ${(darkAlpha * 0.92).toFixed(2)})`;
          const ox = rand() > 0.5 ? 1 : -1;
          ctx.fillRect(Math.max(0, Math.min(15, px + ox)), py, 1, 1);
        }
        if (stage >= 8 && rand() > 0.55) {
          ctx.fillStyle = `rgba(10, 12, 16, ${darkAlpha.toFixed(2)})`;
          ctx.fillRect(px, Math.max(0, Math.min(15, py + 1)), 1, 1);
        }

        cx += Math.cos(angle) * 0.85 + (rand() - 0.5) * 1.25;
        cy += Math.sin(angle) * 0.85 + (rand() - 0.5) * 1.25;
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    stages.push(tex);
  }
  return stages;
}

const iconCache = new Map<string, string>();

export function clearIconCache() {
  iconCache.clear();
}

export function setActiveAtlasCanvas(canvas: HTMLCanvasElement) {
  cachedAtlasCanvas = canvas;
  iconCache.clear();
}

function ensureAtlasCanvas(): HTMLCanvasElement {
  if (!cachedAtlasCanvas) {
    const base = getBaseAtlasCanvas();
    const canvas = document.createElement('canvas');
    canvas.width = base.width;
    canvas.height = base.height;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(base, 0, 0);
    cachedAtlasCanvas = canvas;
  }
  return cachedAtlasCanvas;
}

function drawBlockIsoIcon(blockType: BlockType): string {
  const atlas = ensureAtlasCanvas();
  const def = BLOCK_DEFS[blockType];
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  if (
    blockType === BlockType.TORCH ||
    blockType === BlockType.TALL_GRASS ||
    blockType === BlockType.FERN ||
    blockType === BlockType.WILDFLOWER ||
    blockType === BlockType.DEAD_BUSH ||
    blockType === BlockType.REEDS ||
    blockType === BlockType.LILY_PAD ||
    blockType === BlockType.KELP ||
    blockType === BlockType.GLOW_FLORA ||
    blockType === BlockType.GLOW_CAP ||
    blockType === BlockType.ASH_SHRUB ||
    blockType === BlockType.INFERNAL_FLOWER ||
    blockType === BlockType.SULFUR_REED ||
    blockType === BlockType.FROST_FERN
  ) {
    const tx = (def.tiles.side % ATLAS_COLS) * RENDER_TILE_SIZE;
    const ty = Math.floor(def.tiles.side / ATLAS_COLS) * RENDER_TILE_SIZE;
    ctx.drawImage(atlas, tx, ty, RENDER_TILE_SIZE, RENDER_TILE_SIZE, 3, 2, 26, 28);
    return canvas.toDataURL();
  }

  if (blockType === BlockType.LADDER) {
    ctx.fillStyle = '#9a6b38';
    ctx.fillRect(7, 3, 3, 26);
    ctx.fillRect(22, 3, 3, 26);
    ctx.fillStyle = '#b9864c';
    ctx.fillRect(7, 7, 18, 3);
    ctx.fillRect(7, 15, 18, 3);
    ctx.fillRect(7, 23, 18, 3);
    return canvas.toDataURL();
  }

  const drawTile = (tileIdx: number, dx: number, dy: number, dw: number, dh: number, shade?: string) => {
    const sx = (tileIdx % ATLAS_COLS) * RENDER_TILE_SIZE;
    const sy = Math.floor(tileIdx / ATLAS_COLS) * RENDER_TILE_SIZE;
    ctx.drawImage(atlas, sx, sy, RENDER_TILE_SIZE, RENDER_TILE_SIZE, dx, dy, dw, dh);
    if (shade) {
      ctx.fillStyle = shade;
      ctx.fillRect(dx, dy, dw, dh);
    }
  };

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(16, 3);
  ctx.lineTo(29, 9);
  ctx.lineTo(16, 15);
  ctx.lineTo(3, 9);
  ctx.closePath();
  ctx.clip();
  drawTile(def.tiles.top, 3, 3, 26, 14, 'rgba(255,255,255,0.08)');
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(3, 9);
  ctx.lineTo(16, 15);
  ctx.lineTo(16, 29);
  ctx.lineTo(3, 23);
  ctx.closePath();
  ctx.clip();
  drawTile(def.tiles.side, 3, 9, 14, 20, 'rgba(0,0,0,0.08)');
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(16, 15);
  ctx.lineTo(29, 9);
  ctx.lineTo(29, 23);
  ctx.lineTo(16, 29);
  ctx.closePath();
  ctx.clip();
  drawTile(def.tiles.side, 15, 9, 14, 20, 'rgba(0,0,0,0.28)');
  ctx.restore();

  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(16, 3);
  ctx.lineTo(29, 9);
  ctx.lineTo(29, 23);
  ctx.lineTo(16, 29);
  ctx.lineTo(3, 23);
  ctx.lineTo(3, 9);
  ctx.closePath();
  ctx.stroke();

  return canvas.toDataURL();
}

function drawPixelItemIcon(item: string): string {
  const def = getItemDef(item);
  const main = def?.iconPrimary ?? '#94a3b8';
  const accent = def?.iconAccent ?? '#475569';

  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const px = (x: number, y: number, color: string, w = 1, h = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  if (item === 'stick') {
    for (let i = 0; i < 10; i++) px(3 + i, 12 - i, i % 2 === 0 ? accent : main, 2, 2);
  } else if (item.endsWith('_pickaxe')) {
    const isInferoid = item.startsWith('inferoid_');
    for (let i = 0; i < 9; i++) px(2 + i, 13 - i, isInferoid ? '#2c1d22' : '#7c5328', 2, 2);
    px(5, 2, main, 7, 2);
    px(10, 4, main, 3, 2);
    px(12, 6, main, 2, 4);
    px(4, 3, isInferoid ? '#fb923c' : accent, 2, 1);
    px(13, 9, isInferoid ? '#dc2626' : accent, 1, 2);
    if (isInferoid) {
      px(7, 2, '#f97316', 3, 1);
      px(11, 5, '#ef4444', 1, 2);
    }
  } else if (item.endsWith('_axe')) {
    const isInferoid = item.startsWith('inferoid_');
    for (let i = 0; i < 10; i++) px(2 + i, 13 - i, isInferoid ? '#2c1d22' : '#7c5328', 2, 2);
    px(7, 2, main, 6, 4);
    px(9, 6, main, 4, 3);
    px(12, 3, isInferoid ? '#fb923c' : accent, 2, 5);
    if (isInferoid) {
      px(8, 3, '#f97316', 2, 1);
      px(10, 6, '#dc2626', 2, 1);
    }
  } else if (item.endsWith('_shovel')) {
    const isInferoid = item.startsWith('inferoid_');
    for (let i = 0; i < 8; i++) px(2 + i, 13 - i, isInferoid ? '#2c1d22' : '#7c5328', 2, 2);
    px(9, 2, main, 5, 5);
    px(10, 1, isInferoid ? '#fb923c' : accent, 4, 1);
    px(13, 3, isInferoid ? '#dc2626' : accent, 1, 4);
    if (isInferoid) px(11, 3, '#f97316', 1, 3);
  } else if (item.endsWith('_hoe')) {
    const isInferoid = item.startsWith('inferoid_');
    for (let i = 0; i < 9; i++) px(2 + i, 13 - i, isInferoid ? '#2c1d22' : '#7c5328', 2, 2);
    px(6, 2, main, 7, 2);
    px(11, 4, main, 2, 3);
    px(5, 3, isInferoid ? '#fb923c' : accent, 2, 1);
    px(11, 6, isInferoid ? '#dc2626' : accent, 2, 1);
    if (isInferoid) px(8, 2, '#f97316', 3, 1);
  } else if (item.endsWith('_spear')) {
    const isInferoid = item.startsWith('inferoid_');
    for (let i = 0; i < 10; i++) {
      px(1 + i, 14 - i, isInferoid ? '#2c1d22' : i === 4 || i === 5 ? '#4a3019' : '#7c5328', 2, 2);
    }
    px(9, 4, isInferoid ? '#f97316' : accent, 3, 3);
    px(11, 2, main, 3, 3);
    px(12, 1, main, 3, 2);
    px(13, 1, isInferoid ? '#fb923c' : '#ffffff', 2, 1);
    if (isInferoid) px(11, 3, '#dc2626', 2, 1);
  } else if (item.endsWith('_sword')) {
    const isInferoid = item.startsWith('inferoid_');
    px(2, 12, isInferoid ? '#1d141a' : '#6b421c', 2, 2);
    px(3, 11, isInferoid ? '#2c1d22' : '#8c5e30', 2, 2);
    px(3, 8, isInferoid ? '#f97316' : accent, 2, 2);
    px(6, 11, isInferoid ? '#f97316' : accent, 2, 2);
    px(4, 9, isInferoid ? '#261c22' : accent, 3, 3);
    for (let i = 0; i < 7; i++) {
      px(6 + i, 8 - i, main, 2, 2);
      px(7 + i, 8 - i, isInferoid ? (i % 2 === 0 ? '#fb923c' : '#dc2626') : '#ffffff', 1, 1);
    }
    px(13, 1, isInferoid ? '#fb923c' : main, 2, 2);
  } else if (item === 'trident') {
    for (let i = 0; i < 8; i++) px(3 + i, 12 - i, accent, 2, 2);
    px(9, 4, main, 4, 2);
    px(11, 2, main, 2, 4);
    px(8, 2, main, 1, 3);
    px(13, 3, main, 1, 3);
    px(11, 1, '#e0f2fe', 1, 2);
  } else if (item === 'mace') {
    for (let i = 0; i < 7; i++) px(2 + i, 13 - i, '#64748b', 2, 2);
    px(8, 2, '#1e293b', 6, 6);
    px(9, 3, main, 4, 4);
    px(10, 4, accent, 2, 2);
    px(8, 2, '#94a3b8', 2, 1);
    px(13, 6, '#94a3b8', 1, 2);
  } else if (item === 'crossbow') {
    px(3, 8, main, 8, 2);
    px(2, 9, main, 2, 4);
    px(8, 3, accent, 2, 10);
    px(10, 2, accent, 2, 3);
    px(10, 11, accent, 2, 3);
    px(6, 3, '#e2e8f0', 1, 10);
    px(6, 8, '#38bdf8', 5, 1);
  } else if (item.endsWith('_helmet')) {
    px(3, 4, main, 10, 8);
    px(4, 3, main, 8, 2);
    px(4, 7, '#0f172a', 8, 3);
    px(7, 7, main, 2, 3);
    px(3, 10, accent, 3, 2);
    px(10, 10, accent, 3, 2);
  } else if (item.endsWith('_chestplate')) {
    px(2, 3, main, 12, 4);
    px(4, 5, main, 8, 9);
    px(6, 3, '#0f172a', 4, 2);
    px(5, 7, accent, 6, 2);
    px(4, 12, accent, 8, 2);
  } else if (item.endsWith('_leggings')) {
    px(3, 2, main, 10, 4);
    px(3, 6, main, 4, 8);
    px(9, 6, main, 4, 8);
    px(3, 5, accent, 10, 1);
  } else if (item.endsWith('_boots')) {
    px(2, 5, main, 4, 8);
    px(10, 5, main, 4, 8);
    px(1, 11, accent, 5, 2);
    px(10, 11, accent, 5, 2);
  } else if (item === 'battle_shield') {
    px(3, 2, accent, 10, 12);
    px(4, 3, main, 8, 10);
    px(7, 4, accent, 2, 8);
    px(5, 7, accent, 6, 2);
  } else if (item === 'glider_wings') {
    px(2, 4, main, 5, 9);
    px(9, 4, main, 5, 9);
    px(7, 3, accent, 2, 5);
    px(3, 6, accent, 3, 5);
    px(10, 6, accent, 3, 5);
  } else if (item.startsWith('potion_') || item === 'xp_bottle' || item === 'honey_bottle') {
    px(6, 1, '#92400e', 4, 2);
    px(5, 3, '#e2e8f0', 6, 2);
    px(3, 5, '#cbd5e1', 10, 9);
    px(4, 6, main, 8, 7);
    px(5, 7, accent, 3, 3);
  } else if (item === 'apple' || item === 'golden_apple') {
    px(7, 2, '#6b421c', 2, 2);
    px(9, 2, accent, 2, 2);
    px(4, 4, main, 8, 9);
    px(3, 5, main, 10, 6);
    px(5, 6, '#ffffff', 1, 2);
  } else if (item === 'raw_meat' || item === 'cooked_meat' || item === 'bread' || item === 'baked_potato') {
    px(3, 5, main, 10, 6);
    px(4, 4, main, 8, 8);
    px(5, 6, accent, 5, 3);
    px(10, 8, '#f8fafc', 2, 2);
  } else if (item === 'melon_slice') {
    px(3, 9, accent, 10, 3);
    px(4, 5, main, 8, 5);
    px(5, 7, '#0f172a', 1, 1);
    px(9, 6, '#0f172a', 1, 1);
  } else if (item === 'mushroom_stew') {
    px(2, 8, main, 12, 5);
    px(4, 13, main, 8, 1);
    px(3, 6, accent, 10, 3);
    px(6, 5, '#fef08a', 3, 2);
  } else if (item.endsWith('_ingot')) {
    const isInferoid = item === 'inferoid_ingot';
    px(2, 6, isInferoid ? '#171015' : accent, 12, 6);
    px(3, 5, main, 10, 5);
    px(4, 5, isInferoid ? '#fb923c' : '#ffffff', 6, 2);
    if (isInferoid) {
      px(5, 7, '#f97316', 5, 1);
      px(7, 8, '#dc2626', 4, 2);
    }
  } else if (item === 'diamond' || item === 'emerald' || item === 'rare_crystal' || item === 'lapis_lazuli') {
    px(6, 2, main, 4, 12);
    px(4, 4, main, 8, 8);
    px(3, 6, accent, 10, 4);
    px(6, 4, '#ffffff', 2, 3);
  } else if (item === 'ender_pearl' || item === 'blast_bomb') {
    px(4, 3, main, 8, 10);
    px(3, 4, main, 10, 8);
    px(5, 5, accent, 4, 4);
    px(6, 5, '#ffffff', 2, 1);
  } else if (item === 'hunter_bow') {
    px(9, 2, main, 2, 3);
    px(11, 5, main, 2, 6);
    px(9, 11, main, 2, 3);
    px(6, 2, accent, 1, 12);
  } else if (item === 'arrow') {
    for (let i = 0; i < 9; i++) px(3 + i, 12 - i, accent, 1, 1);
    px(11, 2, main, 3, 3);
    px(2, 11, '#f8fafc', 3, 3);
  } else if (item === 'water_bucket') {
    px(3, 4, main, 10, 10);
    px(4, 5, accent, 8, 4);
    px(5, 2, main, 6, 2);
  } else if (item === 'firework_rocket') {
    px(6, 2, main, 4, 10);
    px(7, 1, accent, 2, 2);
    px(7, 12, '#7c5328', 2, 3);
  } else if (item === 'totem_undying') {
    px(5, 2, main, 6, 12);
    px(2, 6, main, 12, 3);
    px(6, 4, accent, 1, 2);
    px(9, 4, accent, 1, 2);
  } else if (item.startsWith('spawn_egg_')) {
    px(5, 2, main, 6, 12);
    px(4, 4, main, 8, 9);
    px(6, 5, accent, 2, 2);
    px(9, 8, accent, 2, 2);
  } else if (item === 'compass' || item === 'clock') {
    px(4, 3, main, 8, 10);
    px(3, 4, main, 10, 8);
    px(5, 5, '#0f172a', 6, 6);
    px(7, 5, accent, 2, 5);
  } else if (item === 'glass_bottle' || item === 'water_bottle') {
    px(6, 1, '#92400e', 4, 2);
    px(5, 3, '#cbd5e1', 6, 2);
    px(3, 5, '#e2e8f0', 10, 9);
    px(4, 6, item === 'water_bottle' ? '#38bdf8' : '#0f172a', 8, 7);
    px(5, 7, item === 'water_bottle' ? '#bae6fd' : '#64748b', 2, 4);
  } else if (item === 'banner') {
    px(7, 1, '#7c5328', 2, 14);
    px(3, 2, main, 10, 10);
    px(4, 3, accent, 8, 2);
    px(4, 7, accent, 8, 2);
  } else if (item === 'world_map') {
    px(2, 2, '#fef3c7', 12, 12);
    px(3, 3, '#65a30d', 6, 6);
    px(8, 5, '#0ea5e9', 5, 7);
    px(4, 10, '#ca8a04', 4, 3);
  } else if (item === 'enchanted_book') {
    px(3, 2, '#581c87', 10, 12);
    px(4, 3, '#7c3aed', 8, 10);
    px(11, 3, '#fef3c7', 2, 10);
    px(5, 7, '#f5d0fe', 5, 2);
    px(7, 5, '#f5d0fe', 1, 6);
  } else if (item === 'smithing_template') {
    px(3, 2, '#334155', 10, 12);
    px(5, 4, main, 6, 8);
    px(6, 5, accent, 4, 6);
  } else if (item === 'blaze_catalyst') {
    px(6, 2, '#fde047', 4, 4);
    px(4, 5, main, 8, 7);
    px(5, 11, '#ef4444', 6, 3);
  } else if (item === 'blaze_rod') {
    // Diagonal glowing molten golden rod
    for (let i = 0; i < 11; i++) {
      px(3 + i, 12 - i, i > 7 ? '#fef08a' : i > 3 ? '#f59e0b' : '#b45309', 2, 2);
    }
    px(11, 2, '#fffbeb', 2, 2);
    px(2, 12, '#78350f', 2, 2);
  } else if (item === 'blaze_powder') {
    // Fiery sparkling dust mound
    px(5, 3, '#fef08a', 6, 3);
    px(3, 6, '#f97316', 10, 5);
    px(2, 10, '#ea580c', 12, 3);
    px(4, 7, '#fde047', 3, 2);
    px(9, 8, '#fde047', 2, 2);
    px(6, 2, '#fffbeb', 2, 1);
  } else if (item === 'eye_of_ender') {
    // Iconic emerald-teal iris glowing pearl with dark vertical slit pupil
    px(4, 2, '#064e3b', 8, 12);
    px(2, 4, '#064e3b', 12, 8);
    px(4, 4, '#0f766e', 8, 8);
    px(5, 5, '#14b8a6', 6, 6);
    px(6, 5, '#5eead4', 4, 6);
    px(7, 4, '#020617', 2, 8);
    px(5, 4, '#a855f7', 1, 2);
    px(10, 10, '#c084fc', 1, 2);
    px(6, 5, '#ffffff', 1, 2);
  } else if (item === 'volcanic_igniter') {
    px(3, 8, '#334155', 6, 6);
    px(4, 9, '#94a3b8', 4, 4);
    px(8, 6, '#f97316', 4, 4);
    px(9, 3, '#a855f7', 4, 4);
    px(10, 4, '#fde047', 2, 2);
  } else if (item === 'void_igniter') {
    px(3, 8, '#0f172a', 6, 6);
    px(4, 9, '#4c56a6', 4, 4);
    px(8, 5, '#312e81', 4, 5);
    px(9, 2, '#38bdf8', 3, 4);
    px(10, 3, '#e0f2fe', 1, 2);
  } else if (item === 'bone_meal') {
    px(4, 5, '#e2e8f0', 8, 8);
    px(5, 4, '#ffffff', 6, 4);
    px(3, 9, '#cbd5e1', 10, 4);
  } else {
    // Crisp gem/dust/resource silhouette
    px(4, 4, main, 8, 8);
    px(3, 6, accent, 10, 5);
    px(5, 5, '#ffffff', 2, 2);
  }

  return canvas.toDataURL();
}

export function getItemIconUrl(item: ItemId | null): string | null {
  if (item === null || item === undefined) return null;
  const key = String(item);
  const existing = iconCache.get(key);
  if (existing) return existing;

  const url = typeof item === 'number' ? drawBlockIsoIcon(item as BlockType) : drawPixelItemIcon(item);
  iconCache.set(key, url);
  return url;
}
