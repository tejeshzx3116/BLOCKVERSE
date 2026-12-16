import * as THREE from 'three';
import { BLOCK_DEFS, getItemDef } from './blocks';
import { BlockType, ItemId } from './types';

export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 8;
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
}

let cachedAtlasCanvas: HTMLCanvasElement | null = null;

export function createBlockAtlasTexture(): {
  texture: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
} {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_COLS * TILE_SIZE;
  canvas.height = ATLAS_ROWS * TILE_SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  paintAtlas(ctx);
  cachedAtlasCanvas = canvas;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;

  return { texture, canvas };
}

export function getTileUVs(tileIndex: number): [number, number, number, number] {
  const col = tileIndex % ATLAS_COLS;
  const row = Math.floor(tileIndex / ATLAS_COLS);
  const eps = 0.0018;
  const u0 = col / ATLAS_COLS + eps;
  const u1 = (col + 1) / ATLAS_COLS - eps;
  const v1 = 1 - row / ATLAS_ROWS - eps;
  const v0 = 1 - (row + 1) / ATLAS_ROWS + eps;
  return [u0, v0, u1, v1];
}

export function createCrackTextures(): THREE.CanvasTexture[] {
  const stages: THREE.CanvasTexture[] = [];
  for (let stage = 0; stage < 6; stage++) {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 16, 16);
    const rand = mulberry32(900 + stage * 31);
    const branches = 2 + stage * 2;
    ctx.fillStyle = `rgba(12, 14, 18, ${0.42 + stage * 0.08})`;
    for (let b = 0; b < branches; b++) {
      let cx = 7 + Math.floor((rand() - 0.5) * 4);
      let cy = 7 + Math.floor((rand() - 0.5) * 4);
      const steps = 3 + stage * 2;
      for (let s = 0; s < steps; s++) {
        ctx.fillRect(cx, cy, 1, 1);
        if (stage >= 4 && rand() > 0.5) ctx.fillRect(cx + 1, cy, 1, 1);
        cx = Math.max(0, Math.min(15, cx + Math.floor(rand() * 3) - 1));
        cy = Math.max(0, Math.min(15, cy + Math.floor(rand() * 3) - 1));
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

function ensureAtlasCanvas(): HTMLCanvasElement {
  if (!cachedAtlasCanvas) {
    const canvas = document.createElement('canvas');
    canvas.width = ATLAS_COLS * TILE_SIZE;
    canvas.height = ATLAS_ROWS * TILE_SIZE;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    paintAtlas(ctx);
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

  if (blockType === BlockType.TORCH) {
    const tx = (def.tiles.side % ATLAS_COLS) * TILE_SIZE;
    const ty = Math.floor(def.tiles.side / ATLAS_COLS) * TILE_SIZE;
    ctx.drawImage(atlas, tx, ty, 16, 16, 4, 2, 24, 28);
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
    const sx = (tileIdx % ATLAS_COLS) * TILE_SIZE;
    const sy = Math.floor(tileIdx / ATLAS_COLS) * TILE_SIZE;
    ctx.drawImage(atlas, sx, sy, TILE_SIZE, TILE_SIZE, dx, dy, dw, dh);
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
    for (let i = 0; i < 9; i++) px(2 + i, 13 - i, '#7c5328', 2, 2);
    px(5, 2, main, 7, 2);
    px(10, 4, main, 3, 2);
    px(12, 6, main, 2, 4);
    px(4, 3, accent, 2, 1);
    px(13, 9, accent, 1, 2);
  } else if (item.endsWith('_axe')) {
    for (let i = 0; i < 10; i++) px(2 + i, 13 - i, '#7c5328', 2, 2);
    px(7, 2, main, 6, 4);
    px(9, 6, main, 4, 3);
    px(12, 3, accent, 2, 5);
  } else if (item.endsWith('_shovel')) {
    for (let i = 0; i < 8; i++) px(2 + i, 13 - i, '#7c5328', 2, 2);
    px(9, 2, main, 5, 5);
    px(10, 1, accent, 4, 1);
    px(13, 3, accent, 1, 4);
  } else if (item.endsWith('_sword') || item === 'iron_spear') {
    px(2, 12, '#6b421c', 2, 2);
    px(3, 11, '#8c5e30', 2, 2);
    px(3, 8, accent, 2, 2);
    px(6, 11, accent, 2, 2);
    px(4, 9, accent, 3, 3);
    for (let i = 0; i < 7; i++) {
      px(6 + i, 8 - i, main, 2, 2);
      px(7 + i, 8 - i, '#ffffff', 1, 1);
    }
    px(13, 1, main, 2, 2);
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
    px(2, 6, accent, 12, 6);
    px(3, 5, main, 10, 5);
    px(4, 5, '#ffffff', 6, 2);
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
