import { BlockType, DimensionId, PortalLinkRecord } from './types';
import { CHUNK_HEIGHT, WATER_LEVEL } from './world';

/**
 * Minimal structural interface over VoxelWorld so portal logic stays cleanly
 * testable headlessly (Node/tsx) without constructing Three.js WebGL contexts.
 */
export interface PortalWorldAccess {
  getBlock(wx: number, wy: number, wz: number): BlockType;
  setBlock(wx: number, wy: number, wz: number, type: BlockType): void;
  getTerrainHeight(wx: number, wz: number): number;
  getBiomeAt?(wx: number, wz: number): string;
}

export interface PortalFrameMatch {
  axis: 'x' | 'z';
  /** Bottom-left interior voxel coordinate along the frame axis */
  minU: number;
  maxU: number;
  minY: number;
  maxY: number;
  /** Fixed perpendicular coordinate (z when axis === 'x', x when axis === 'z') */
  fixedCoord: number;
  /** World-space center of the portal bottom opening */
  centerX: number;
  centerY: number;
  centerZ: number;
  interiorBlocks: Array<{ x: number; y: number; z: number }>;
}

const MIN_INNER_WIDTH = 2;
const MIN_INNER_HEIGHT = 3;
const MAX_INNER_SIZE = 21;
const LINK_SEARCH_RADIUS = 24;

function isPortalFrameBlock(block: BlockType): boolean {
  return block === BlockType.OBSIDIAN;
}

function isIgnitableInterior(block: BlockType): boolean {
  return block === BlockType.AIR || block === BlockType.INFERNO_PORTAL;
}

function coordsAlongAxis(axis: 'x' | 'z', u: number, y: number, fixed: number): [number, number, number] {
  return axis === 'x' ? [u, y, fixed] : [fixed, y, u];
}

function probeFrameOnAxis(
  world: PortalWorldAccess,
  startX: number,
  startY: number,
  startZ: number,
  axis: 'x' | 'z'
): PortalFrameMatch | null {
  const startU = axis === 'x' ? startX : startZ;
  const fixed = axis === 'x' ? startZ : startX;

  const startBlock = world.getBlock(startX, startY, startZ);
  if (!isIgnitableInterior(startBlock)) return null;

  // Walk down to bottom interior row above Obsidian floor
  let minY = startY;
  let steps = 0;
  while (minY > 1 && steps < MAX_INNER_SIZE) {
    const [bx, by, bz] = coordsAlongAxis(axis, startU, minY - 1, fixed);
    const below = world.getBlock(bx, by, bz);
    if (isPortalFrameBlock(below)) break;
    if (!isIgnitableInterior(below)) return null;
    minY--;
    steps++;
  }
  const [floorX, floorY, floorZ] = coordsAlongAxis(axis, startU, minY - 1, fixed);
  if (!isPortalFrameBlock(world.getBlock(floorX, floorY, floorZ))) return null;

  // Expand left & right along axis to find vertical Obsidian pillars
  let minU = startU;
  steps = 0;
  while (steps < MAX_INNER_SIZE) {
    const [lx, ly, lz] = coordsAlongAxis(axis, minU - 1, minY, fixed);
    const left = world.getBlock(lx, ly, lz);
    if (isPortalFrameBlock(left)) break;
    if (!isIgnitableInterior(left)) return null;
    minU--;
    steps++;
  }
  const [leftWallX, leftWallY, leftWallZ] = coordsAlongAxis(axis, minU - 1, minY, fixed);
  if (!isPortalFrameBlock(world.getBlock(leftWallX, leftWallY, leftWallZ))) return null;

  let maxU = startU;
  steps = 0;
  while (steps < MAX_INNER_SIZE) {
    const [rx, ry, rz] = coordsAlongAxis(axis, maxU + 1, minY, fixed);
    const right = world.getBlock(rx, ry, rz);
    if (isPortalFrameBlock(right)) break;
    if (!isIgnitableInterior(right)) return null;
    maxU++;
    steps++;
  }
  const [rightWallX, rightWallY, rightWallZ] = coordsAlongAxis(axis, maxU + 1, minY, fixed);
  if (!isPortalFrameBlock(world.getBlock(rightWallX, rightWallY, rightWallZ))) return null;

  const width = maxU - minU + 1;
  if (width < MIN_INNER_WIDTH || width > MAX_INNER_SIZE) return null;

  // Expand upward to find Obsidian lintel
  let maxY = minY;
  steps = 0;
  while (maxY < CHUNK_HEIGHT - 2 && steps < MAX_INNER_SIZE) {
    const [ux, uy, uz] = coordsAlongAxis(axis, minU, maxY + 1, fixed);
    const above = world.getBlock(ux, uy, uz);
    if (isPortalFrameBlock(above)) break;
    if (!isIgnitableInterior(above)) return null;
    maxY++;
    steps++;
  }
  const height = maxY - minY + 1;
  if (height < MIN_INNER_HEIGHT || height > MAX_INNER_SIZE) return null;

  // Verify entire perimeter (floor, ceiling, left pillar, right pillar; corners optional like Minecraft)
  for (let u = minU; u <= maxU; u++) {
    const [bx, by, bz] = coordsAlongAxis(axis, u, minY - 1, fixed);
    const [tx, ty, tz] = coordsAlongAxis(axis, u, maxY + 1, fixed);
    if (!isPortalFrameBlock(world.getBlock(bx, by, bz))) return null;
    if (!isPortalFrameBlock(world.getBlock(tx, ty, tz))) return null;
  }
  for (let y = minY; y <= maxY; y++) {
    const [lx, ly, lz] = coordsAlongAxis(axis, minU - 1, y, fixed);
    const [rx, ry, rz] = coordsAlongAxis(axis, maxU + 1, y, fixed);
    if (!isPortalFrameBlock(world.getBlock(lx, ly, lz))) return null;
    if (!isPortalFrameBlock(world.getBlock(rx, ry, rz))) return null;
  }

  // Verify interior contains only air or portal blocks
  const interiorBlocks: Array<{ x: number; y: number; z: number }> = [];
  for (let y = minY; y <= maxY; y++) {
    for (let u = minU; u <= maxU; u++) {
      const [ix, iy, iz] = coordsAlongAxis(axis, u, y, fixed);
      if (!isIgnitableInterior(world.getBlock(ix, iy, iz))) return null;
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
 * Detects a valid rectangular Obsidian portal frame containing (startX, startY, startZ).
 * Supports classic 2x3 interior openings (4x5 frame) up to 21x21 along either X or Z axis.
 */
export function findPortalFrame(
  world: PortalWorldAccess,
  startX: number,
  startY: number,
  startZ: number
): PortalFrameMatch | null {
  const ix = Math.floor(startX);
  const iy = Math.floor(startY);
  const iz = Math.floor(startZ);
  return probeFrameOnAxis(world, ix, iy, iz, 'x') ?? probeFrameOnAxis(world, ix, iy, iz, 'z');
}

/**
 * Attempts to ignite an Obsidian portal frame at the given interior air voxel.
 * Returns the matched frame if lit, or null if no valid frame exists.
 */
export function ignitePortalFrame(
  world: PortalWorldAccess,
  x: number,
  y: number,
  z: number
): PortalFrameMatch | null {
  const match = findPortalFrame(world, x, y, z);
  if (!match) return null;
  for (const pos of match.interiorBlocks) {
    world.setBlock(pos.x, pos.y, pos.z, BlockType.INFERNO_PORTAL);
  }
  return match;
}

/**
 * Flood-fills and clears connected INFERNO_PORTAL blocks adjacent to a broken
 * Obsidian frame block or portal block.
 */
export function breakConnectedPortal(
  world: PortalWorldAccess,
  originX: number,
  originY: number,
  originZ: number
): Array<{ x: number; y: number; z: number }> {
  const startDirs: Array<[number, number, number]> = [
    [0, 0, 0],
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  const ix = Math.floor(originX);
  const iy = Math.floor(originY);
  const iz = Math.floor(originZ);

  const visited = new Set<string>();
  const queue: Array<[number, number, number]> = [];
  for (const [dx, dy, dz] of startDirs) {
    const nx = ix + dx;
    const ny = iy + dy;
    const nz = iz + dz;
    if (world.getBlock(nx, ny, nz) === BlockType.INFERNO_PORTAL) {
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
    for (const [dx, dy, dz] of [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ]) {
      const nx = cx + dx;
      const ny = cy + dy;
      const nz = cz + dz;
      const k = `${nx},${ny},${nz}`;
      if (!visited.has(k) && world.getBlock(nx, ny, nz) === BlockType.INFERNO_PORTAL) {
        visited.add(k);
        queue.push([nx, ny, nz]);
      }
    }
  }
  return cleared;
}

/**
 * Classic 1:8 coordinate scaling between Overworld and Inferno dimensions.
 */
export function scalePortalCoords(
  x: number,
  z: number,
  fromDim: DimensionId,
  toDim: DimensionId
): { x: number; z: number } {
  if (fromDim === toDim) return { x: Math.floor(x), z: Math.floor(z) };
  if (fromDim === 'overworld' && toDim === 'inferno') {
    return { x: Math.floor(x / 8), z: Math.floor(z / 8) };
  }
  return { x: Math.floor(x * 8), z: Math.floor(z * 8) };
}

function isDangerousSurface(block: BlockType): boolean {
  return block === BlockType.LAVA || block === BlockType.WATER || block === BlockType.MAGMA;
}

function isSolidFloorBlock(block: BlockType): boolean {
  return (
    block !== BlockType.AIR &&
    block !== BlockType.WATER &&
    block !== BlockType.LAVA &&
    block !== BlockType.INFERNO_PORTAL
  );
}

/**
 * Computes a safe standing position right beside/in front of a portal anchor.
 */
export function getSafePortalStandingPos(
  world: PortalWorldAccess,
  x: number,
  y: number,
  z: number,
  axis: 'x' | 'z'
): { x: number; y: number; z: number } {
  const bx = Math.floor(x);
  const by = Math.floor(y);
  const bz = Math.floor(z);

  // Try stepping 1.5 blocks perpendicular off the portal sheet so the player doesn't sit inside it
  const offsets: Array<[number, number]> =
    axis === 'x'
      ? [
          [0, 1],
          [0, -1],
          [0, 0],
        ]
      : [
          [1, 0],
          [-1, 0],
          [0, 0],
        ];

  for (const [ox, oz] of offsets) {
    const px = bx + ox;
    const pz = bz + oz;
    const feet = world.getBlock(px, by, pz);
    const head = world.getBlock(px, by + 1, pz);
    const floor = world.getBlock(px, by - 1, pz);
    if (
      (feet === BlockType.AIR || feet === BlockType.INFERNO_PORTAL) &&
      (head === BlockType.AIR || head === BlockType.INFERNO_PORTAL) &&
      isSolidFloorBlock(floor) &&
      !isDangerousSurface(floor)
    ) {
      return { x: px + 0.5, y: by + 0.05, z: pz + 0.5 };
    }
  }
  return { x: bx + 0.5, y: by + 0.1, z: bz + 0.5 };
}

/**
 * Finds an existing linked portal near (targetX, targetZ) in targetDim, or
 * constructs a safe Obsidian frame + reinforced landing platform (preventing
 * spawning inside solid terrain, lava, or Infernal Ocean).
 */
export function findOrCreateReturnPortal(
  targetWorld: PortalWorldAccess,
  targetDim: DimensionId,
  targetX: number,
  targetZ: number,
  axis: 'x' | 'z',
  existingPortals: PortalLinkRecord[],
  fromAnchor?: { dim: DimensionId; x: number; y: number; z: number }
): {
  portal: PortalLinkRecord;
  spawnPos: { x: number; y: number; z: number };
  created: boolean;
} {
  const tx = Math.floor(targetX);
  const tz = Math.floor(targetZ);

  // 1. Reuse existing linked portal in target dimension within LINK_SEARCH_RADIUS
  let best: PortalLinkRecord | null = null;
  let bestDistSq = LINK_SEARCH_RADIUS * LINK_SEARCH_RADIUS;
  for (const rec of existingPortals) {
    if (rec.dim !== targetDim) continue;
    const dx = rec.x - tx;
    const dz = rec.z - tz;
    const distSq = dx * dx + dz * dz;
    if (distSq <= bestDistSq) {
      // Confirm the portal interior still exists (or re-ignite if frame intact)
      const b = targetWorld.getBlock(Math.floor(rec.x), Math.floor(rec.y), Math.floor(rec.z));
      const b2 = targetWorld.getBlock(Math.floor(rec.x), Math.floor(rec.y) + 1, Math.floor(rec.z));
      if (b === BlockType.INFERNO_PORTAL || b2 === BlockType.INFERNO_PORTAL) {
        best = rec;
        bestDistSq = distSq;
      }
    }
  }

  if (best) {
    return {
      portal: best,
      spawnPos: getSafePortalStandingPos(targetWorld, best.x, best.y, best.z, best.axis),
      created: false,
    };
  }

  // 2. Locate best safe dry ground nearby (up to 14 blocks out); fallback to reinforced bridge over lava/ocean
  let chosenX = tx;
  let chosenZ = tz;
  let chosenFloorY = Math.max(WATER_LEVEL + 2, Math.min(CHUNK_HEIGHT - 12, targetWorld.getTerrainHeight(tx, tz)));
  let foundDryLand = false;

  for (let r = 0; r <= 14 && !foundDryLand; r += 2) {
    const steps = r === 0 ? 1 : 8;
    for (let i = 0; i < steps; i++) {
      const ang = (i * Math.PI * 2) / steps;
      const sx = Math.floor(tx + Math.cos(ang) * r);
      const sz = Math.floor(tz + Math.sin(ang) * r);
      const th = targetWorld.getTerrainHeight(sx, sz);
      if (th < WATER_LEVEL + 1 || th > CHUNK_HEIGHT - 14) continue;
      const surf = targetWorld.getBlock(sx, th, sz);
      const above1 = targetWorld.getBlock(sx, th + 1, sz);
      const above2 = targetWorld.getBlock(sx, th + 2, sz);
      if (
        isSolidFloorBlock(surf) &&
        !isDangerousSurface(surf) &&
        above1 !== BlockType.WATER &&
        above1 !== BlockType.LAVA &&
        above2 !== BlockType.WATER &&
        above2 !== BlockType.LAVA
      ) {
        chosenX = sx;
        chosenZ = sz;
        chosenFloorY = th;
        foundDryLand = true;
        break;
      }
    }
  }

  const baseY = Math.max(WATER_LEVEL + 1, Math.min(CHUNK_HEIGHT - 10, chosenFloorY));
  const platformBlock =
    targetDim === 'inferno' ? BlockType.POLISHED_BASALT : BlockType.STONE_BRICKS;

  // 3. Build a 5x5 reinforced landing platform beneath and around the portal
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      const px = chosenX + dx;
      const pz = chosenZ + dz;
      targetWorld.setBlock(px, baseY, pz, platformBlock);
      // Support pillar down one block if floating over lava or ocean
      if (!foundDryLand && Math.abs(dx) === 2 && Math.abs(dz) === 2) {
        for (let py = baseY - 1; py >= Math.max(WATER_LEVEL - 4, baseY - 12); py--) {
          if (isSolidFloorBlock(targetWorld.getBlock(px, py, pz))) break;
          targetWorld.setBlock(px, py, pz, BlockType.SCORCHED_BASALT);
        }
      }
      // Clear headroom above the landing pad so player never spawns suffocated
      for (let dy = 1; dy <= 5; dy++) {
        targetWorld.setBlock(px, baseY + dy, pz, BlockType.AIR);
      }
    }
  }

  // 4. Construct 4x5 Obsidian frame (2x3 glowing interior) along `axis`
  const frameMinU = (axis === 'x' ? chosenX : chosenZ) - 1;
  const frameMaxU = frameMinU + 3;
  const fixedCoord = axis === 'x' ? chosenZ : chosenX;
  const interiorMinY = baseY + 1;
  const interiorMaxY = baseY + 3;

  for (let u = frameMinU; u <= frameMaxU; u++) {
    const [bx, by, bz] = coordsAlongAxis(axis, u, baseY, fixedCoord);
    const [tx2, ty2, tz2] = coordsAlongAxis(axis, u, interiorMaxY + 1, fixedCoord);
    targetWorld.setBlock(bx, by, bz, BlockType.OBSIDIAN);
    targetWorld.setBlock(tx2, ty2, tz2, BlockType.OBSIDIAN);
  }
  for (let y = interiorMinY; y <= interiorMaxY; y++) {
    const [lx, ly, lz] = coordsAlongAxis(axis, frameMinU, y, fixedCoord);
    const [rx, ry, rz] = coordsAlongAxis(axis, frameMaxU, y, fixedCoord);
    targetWorld.setBlock(lx, ly, lz, BlockType.OBSIDIAN);
    targetWorld.setBlock(rx, ry, rz, BlockType.OBSIDIAN);
    for (let u = frameMinU + 1; u <= frameMaxU - 1; u++) {
      const [ix, iy, iz] = coordsAlongAxis(axis, u, y, fixedCoord);
      targetWorld.setBlock(ix, iy, iz, BlockType.INFERNO_PORTAL);
    }
  }

  const centerU = (frameMinU + 1 + frameMaxU - 1 + 1) * 0.5;
  const anchorX = axis === 'x' ? centerU : fixedCoord + 0.5;
  const anchorZ = axis === 'z' ? centerU : fixedCoord + 0.5;

  const portal: PortalLinkRecord = {
    id: `${targetDim}:${Math.floor(anchorX)},${interiorMinY},${Math.floor(anchorZ)}`,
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
    spawnPos: getSafePortalStandingPos(targetWorld, anchorX, interiorMinY, anchorZ, axis),
    created: true,
  };
}
