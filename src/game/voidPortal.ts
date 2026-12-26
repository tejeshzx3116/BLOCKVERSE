import { BlockType, DimensionId, PortalLinkRecord } from './types';

export interface VoidPortalWorldAccess {
  getBlock(wx: number, wy: number, wz: number): BlockType;
  setBlock(wx: number, wy: number, wz: number, type: BlockType): void;
  getTerrainHeight(wx: number, wz: number): number;
}

export interface VoidPortalFrameMatch {
  axis: 'x' | 'z';
  minU: number;
  maxU: number;
  minY: number;
  maxY: number;
  fixedCoord: number;
  centerX: number;
  centerY: number;
  centerZ: number;
  interiorBlocks: Array<{ x: number; y: number; z: number }>;
}

export const VOID_PORTAL_MIN_WIDTH = 2;
export const VOID_PORTAL_MIN_HEIGHT = 3;
export const VOID_PORTAL_MAX_SIZE = 21;
const VOID_LINK_RADIUS = 28;
const VOID_CHUNK_HEIGHT = 128;
const VOID_SAFE_BASE_Y = 60;

// Matches voidGen.ts VOID_MAIN_SPAWN coordinates (kept literal to avoid importing Three.js)
export const VOID_PORTAL_ARRIVAL_POS = { x: 0.5, y: 61, z: 12.5 };

function isRiftFrameBlock(block: BlockType): boolean {
  return block === BlockType.RIFT_OBSIDIAN;
}

function isVoidInteriorOrAir(block: BlockType): boolean {
  return (
    block === BlockType.AIR ||
    block === BlockType.VOID_PORTAL ||
    block === BlockType.TALL_GRASS ||
    block === BlockType.FERN ||
    block === BlockType.WILDFLOWER ||
    block === BlockType.DEAD_BUSH ||
    block === BlockType.ASH_SHRUB ||
    block === BlockType.INFERNAL_FLOWER ||
    block === BlockType.FROST_FERN
  );
}

function voidCoordsAlong(axis: 'x' | 'z', u: number, y: number, fixed: number): [number, number, number] {
  return axis === 'x' ? [u, y, fixed] : [fixed, y, u];
}

function probeVoidFrameOnAxis(
  world: VoidPortalWorldAccess,
  startX: number,
  startY: number,
  startZ: number,
  axis: 'x' | 'z'
): VoidPortalFrameMatch | null {
  const startU = axis === 'x' ? startX : startZ;
  const fixed = axis === 'x' ? startZ : startX;

  if (!isVoidInteriorOrAir(world.getBlock(startX, startY, startZ))) return null;

  let minY = startY;
  let steps = 0;
  while (minY > 1 && steps < VOID_PORTAL_MAX_SIZE) {
    const [bx, by, bz] = voidCoordsAlong(axis, startU, minY - 1, fixed);
    const below = world.getBlock(bx, by, bz);
    if (isRiftFrameBlock(below)) break;
    if (!isVoidInteriorOrAir(below)) return null;
    minY--;
    steps++;
  }
  const [fx, fy, fz] = voidCoordsAlong(axis, startU, minY - 1, fixed);
  if (!isRiftFrameBlock(world.getBlock(fx, fy, fz))) return null;

  let minU = startU;
  steps = 0;
  while (steps < VOID_PORTAL_MAX_SIZE) {
    const [lx, ly, lz] = voidCoordsAlong(axis, minU - 1, minY, fixed);
    const left = world.getBlock(lx, ly, lz);
    if (isRiftFrameBlock(left)) break;
    if (!isVoidInteriorOrAir(left)) return null;
    minU--;
    steps++;
  }
  const [lwx, lwy, lwz] = voidCoordsAlong(axis, minU - 1, minY, fixed);
  if (!isRiftFrameBlock(world.getBlock(lwx, lwy, lwz))) return null;

  let maxU = startU;
  steps = 0;
  while (steps < VOID_PORTAL_MAX_SIZE) {
    const [rx, ry, rz] = voidCoordsAlong(axis, maxU + 1, minY, fixed);
    const right = world.getBlock(rx, ry, rz);
    if (isRiftFrameBlock(right)) break;
    if (!isVoidInteriorOrAir(right)) return null;
    maxU++;
    steps++;
  }
  const [rwx, rwy, rwz] = voidCoordsAlong(axis, maxU + 1, minY, fixed);
  if (!isRiftFrameBlock(world.getBlock(rwx, rwy, rwz))) return null;

  const width = maxU - minU + 1;
  if (width < VOID_PORTAL_MIN_WIDTH || width > VOID_PORTAL_MAX_SIZE) return null;

  let maxY = minY;
  steps = 0;
  while (maxY < VOID_CHUNK_HEIGHT - 2 && steps < VOID_PORTAL_MAX_SIZE) {
    const [ux, uy, uz] = voidCoordsAlong(axis, minU, maxY + 1, fixed);
    const above = world.getBlock(ux, uy, uz);
    if (isRiftFrameBlock(above)) break;
    if (!isVoidInteriorOrAir(above)) return null;
    maxY++;
    steps++;
  }
  const height = maxY - minY + 1;
  if (height < VOID_PORTAL_MIN_HEIGHT || height > VOID_PORTAL_MAX_SIZE) return null;

  // Validate full closed Rift Obsidian perimeter (corners optional)
  for (let u = minU; u <= maxU; u++) {
    const [bx, by, bz] = voidCoordsAlong(axis, u, minY - 1, fixed);
    const [tx, ty, tz] = voidCoordsAlong(axis, u, maxY + 1, fixed);
    if (!isRiftFrameBlock(world.getBlock(bx, by, bz))) return null;
    if (!isRiftFrameBlock(world.getBlock(tx, ty, tz))) return null;
  }
  for (let y = minY; y <= maxY; y++) {
    const [lx, ly, lz] = voidCoordsAlong(axis, minU - 1, y, fixed);
    const [rx, ry, rz] = voidCoordsAlong(axis, maxU + 1, y, fixed);
    if (!isRiftFrameBlock(world.getBlock(lx, ly, lz))) return null;
    if (!isRiftFrameBlock(world.getBlock(rx, ry, rz))) return null;
  }

  const interiorBlocks: Array<{ x: number; y: number; z: number }> = [];
  for (let y = minY; y <= maxY; y++) {
    for (let u = minU; u <= maxU; u++) {
      const [ix, iy, iz] = voidCoordsAlong(axis, u, y, fixed);
      if (!isVoidInteriorOrAir(world.getBlock(ix, iy, iz))) return null;
      interiorBlocks.push({ x: ix, y: iy, z: iz });
    }
  }

  const centerU = (minU + maxU + 1) * 0.5;
  const centerX = axis === 'x' ? centerU : fixed + 0.5;
  const centerZ = axis === 'z' ? centerU : fixed + 0.5;

  return {
    axis,
    minU,
    maxU,
    minY,
    maxY,
    fixedCoord: fixed,
    centerX,
    centerY: minY,
    centerZ,
    interiorBlocks,
  };
}

/**
 * Detects a valid closed rectangular Rift Obsidian portal frame.
 * Completely independent from Obsidian/Inferno frames.
 */
export function findVoidPortalFrame(
  world: VoidPortalWorldAccess,
  startX: number,
  startY: number,
  startZ: number
): VoidPortalFrameMatch | null {
  const ix = Math.floor(startX);
  const iy = Math.floor(startY);
  const iz = Math.floor(startZ);
  return probeVoidFrameOnAxis(world, ix, iy, iz, 'x') ?? probeVoidFrameOnAxis(world, ix, iy, iz, 'z');
}

/**
 * Ignites a validated Rift Obsidian frame with dedicated VOID_PORTAL blocks.
 */
export function igniteVoidPortalFrame(
  world: VoidPortalWorldAccess,
  x: number,
  y: number,
  z: number
): VoidPortalFrameMatch | null {
  const match = findVoidPortalFrame(world, x, y, z);
  if (!match) return null;
  for (const pos of match.interiorBlocks) {
    world.setBlock(pos.x, pos.y, pos.z, BlockType.VOID_PORTAL);
  }
  return match;
}

/**
 * Flood-fills and clears ONLY connected VOID_PORTAL blocks adjacent to a broken
 * Rift Obsidian frame block or Void Portal block. Never touches Inferno portals.
 */
export function breakConnectedVoidPortal(
  world: VoidPortalWorldAccess,
  originX: number,
  originY: number,
  originZ: number
): Array<{ x: number; y: number; z: number }> {
  const ix = Math.floor(originX);
  const iy = Math.floor(originY);
  const iz = Math.floor(originZ);
  const dirs: Array<[number, number, number]> = [
    [0, 0, 0],
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];

  const visited = new Set<string>();
  const queue: Array<[number, number, number]> = [];
  for (const [dx, dy, dz] of dirs) {
    const nx = ix + dx;
    const ny = iy + dy;
    const nz = iz + dz;
    if (world.getBlock(nx, ny, nz) === BlockType.VOID_PORTAL) {
      const k = `${nx},${ny},${nz}`;
      if (!visited.has(k)) {
        visited.add(k);
        queue.push([nx, ny, nz]);
      }
    }
  }

  const cleared: Array<{ x: number; y: number; z: number }> = [];
  const MAX_FLOOD = 512;
  while (queue.length > 0 && cleared.length < MAX_FLOOD) {
    const [cx, cy, cz] = queue.shift()!;
    world.setBlock(cx, cy, cz, BlockType.AIR);
    cleared.push({ x: cx, y: cy, z: cz });
    for (let i = 1; i < dirs.length; i++) {
      const [dx, dy, dz] = dirs[i];
      const nx = cx + dx;
      const ny = cy + dy;
      const nz = cz + dz;
      const k = `${nx},${ny},${nz}`;
      if (!visited.has(k) && world.getBlock(nx, ny, nz) === BlockType.VOID_PORTAL) {
        visited.add(k);
        queue.push([nx, ny, nz]);
      }
    }
  }
  return cleared;
}

/**
 * Pure 1:1 safe coordinate destination for Overworld <-> Void portal travel.
 * Entering Void lands cleanly on the Void main island arrival zone.
 */
export function resolveVoidPortalDestination(
  fromAnchor: { x: number; z: number },
  fromDim: DimensionId,
  toDim: DimensionId,
  overworldSpawn?: { x: number; z: number }
): { x: number; z: number } {
  if (toDim === 'void') {
    return { x: Math.floor(VOID_PORTAL_ARRIVAL_POS.x), z: Math.floor(VOID_PORTAL_ARRIVAL_POS.z) };
  }
  if (fromDim === 'void' && toDim === 'overworld') {
    return {
      x: Math.floor(overworldSpawn?.x ?? fromAnchor.x),
      z: Math.floor(overworldSpawn?.z ?? fromAnchor.z),
    };
  }
  return { x: Math.floor(fromAnchor.x), z: Math.floor(fromAnchor.z) };
}

function isVoidSolidFloor(block: BlockType): boolean {
  return (
    block !== BlockType.AIR &&
    block !== BlockType.WATER &&
    block !== BlockType.LAVA &&
    block !== BlockType.VOID_PORTAL &&
    block !== BlockType.INFERNO_PORTAL
  );
}

export function getSafeVoidPortalStandingPos(
  world: VoidPortalWorldAccess,
  x: number,
  y: number,
  z: number,
  axis: 'x' | 'z'
): { x: number; y: number; z: number } {
  const bx = Math.floor(x);
  const by = Math.floor(y);
  const bz = Math.floor(z);
  const offsets: Array<[number, number]> =
    axis === 'x'
      ? [
          [0, 2],
          [0, -2],
          [0, 1],
          [0, -1],
          [0, 0],
        ]
      : [
          [2, 0],
          [-2, 0],
          [1, 0],
          [-1, 0],
          [0, 0],
        ];
  for (const [ox, oz] of offsets) {
    const px = bx + ox;
    const pz = bz + oz;
    const floor = world.getBlock(px, by - 1, pz);
    const feet = world.getBlock(px, by, pz);
    const head = world.getBlock(px, by + 1, pz);
    if (
      isVoidSolidFloor(floor) &&
      isVoidInteriorOrAir(feet) &&
      isVoidInteriorOrAir(head)
    ) {
      return { x: px + 0.5, y: by + 0.06, z: pz + 0.5 };
    }
  }
  return { x: bx + 0.5, y: by + 0.12, z: bz + 0.5 };
}

/**
 * Finds an existing Void portal in the Void registry near targetX/targetZ,
 * or constructs a fresh Rift Obsidian gateway on a reinforced Voidstone/Stone platform.
 */
export function findOrCreateVoidReturnPortal(
  targetWorld: VoidPortalWorldAccess,
  targetDim: 'overworld' | 'void',
  targetX: number,
  targetZ: number,
  axis: 'x' | 'z',
  existingVoidPortals: PortalLinkRecord[],
  fromAnchor?: { dim: DimensionId; x: number; y: number; z: number }
): {
  portal: PortalLinkRecord;
  spawnPos: { x: number; y: number; z: number };
  created: boolean;
} {
  const tx = Math.floor(targetX);
  const tz = Math.floor(targetZ);

  let best: PortalLinkRecord | null = null;
  let bestDistSq = VOID_LINK_RADIUS * VOID_LINK_RADIUS;
  for (const rec of existingVoidPortals) {
    if (rec.dim !== targetDim) continue;
    const dx = rec.x - tx;
    const dz = rec.z - tz;
    const distSq = dx * dx + dz * dz;
    if (distSq <= bestDistSq) {
      const b1 = targetWorld.getBlock(Math.floor(rec.x), Math.floor(rec.y), Math.floor(rec.z));
      const b2 = targetWorld.getBlock(Math.floor(rec.x), Math.floor(rec.y) + 1, Math.floor(rec.z));
      if (b1 === BlockType.VOID_PORTAL || b2 === BlockType.VOID_PORTAL) {
        best = rec;
        bestDistSq = distSq;
      }
    }
  }
  if (best) {
    return {
      portal: best,
      spawnPos: getSafeVoidPortalStandingPos(targetWorld, best.x, best.y, best.z, best.axis),
      created: false,
    };
  }

  const rawHeight = targetWorld.getTerrainHeight(tx, tz);
  const baseY =
    targetDim === 'void'
      ? Math.max(VOID_SAFE_BASE_Y, Math.min(VOID_CHUNK_HEIGHT - 12, Number.isFinite(rawHeight) ? rawHeight : VOID_SAFE_BASE_Y))
      : Math.max(12, Math.min(VOID_CHUNK_HEIGHT - 12, Number.isFinite(rawHeight) ? rawHeight : 28));
  const platformMat =
    targetDim === 'void' ? BlockType.ABYSSAL_SLATE : BlockType.STONE_BRICKS;

  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      targetWorld.setBlock(tx + dx, baseY, tz + dz, platformMat);
      for (let dy = 1; dy <= 5; dy++) {
        targetWorld.setBlock(tx + dx, baseY + dy, tz + dz, BlockType.AIR);
      }
    }
  }

  const frameMinU = (axis === 'x' ? tx : tz) - 1;
  const frameMaxU = frameMinU + 3;
  const fixedCoord = axis === 'x' ? tz : tx;
  const interiorMinY = baseY + 1;
  const interiorMaxY = baseY + 3;

  for (let u = frameMinU; u <= frameMaxU; u++) {
    const [bx, by, bz] = voidCoordsAlong(axis, u, baseY, fixedCoord);
    const [ux, uy, uz] = voidCoordsAlong(axis, u, interiorMaxY + 1, fixedCoord);
    targetWorld.setBlock(bx, by, bz, BlockType.RIFT_OBSIDIAN);
    targetWorld.setBlock(ux, uy, uz, BlockType.RIFT_OBSIDIAN);
  }
  for (let y = interiorMinY; y <= interiorMaxY; y++) {
    const [lx, ly, lz] = voidCoordsAlong(axis, frameMinU, y, fixedCoord);
    const [rx, ry, rz] = voidCoordsAlong(axis, frameMaxU, y, fixedCoord);
    targetWorld.setBlock(lx, ly, lz, BlockType.RIFT_OBSIDIAN);
    targetWorld.setBlock(rx, ry, rz, BlockType.RIFT_OBSIDIAN);
    for (let u = frameMinU + 1; u <= frameMaxU - 1; u++) {
      const [ix, iy, iz] = voidCoordsAlong(axis, u, y, fixedCoord);
      targetWorld.setBlock(ix, iy, iz, BlockType.VOID_PORTAL);
    }
  }

  const centerU = (frameMinU + 1 + frameMaxU - 1 + 1) * 0.5;
  const anchorX = axis === 'x' ? centerU : fixedCoord + 0.5;
  const anchorZ = axis === 'z' ? centerU : fixedCoord + 0.5;

  const portal: PortalLinkRecord = {
    id: `void:${targetDim}:${Math.floor(anchorX)},${interiorMinY},${Math.floor(anchorZ)}`,
    dim: targetDim,
    x: anchorX,
    y: interiorMinY,
    z: anchorZ,
    axis,
    linkedDim: fromAnchor?.dim,
    linkedX: fromAnchor?.x,
    linkedY: fromAnchor?.y,
    linkedZ: fromAnchor?.z,
  };

  return {
    portal,
    spawnPos: getSafeVoidPortalStandingPos(targetWorld, anchorX, interiorMinY, anchorZ, axis),
    created: true,
  };
}
