import { BlockType, EndFrameFacing, EndPortalFrameMeta, EndProgressionState } from './types';

export interface StrongholdSite {
  index: number;
  centerX: number;
  centerY: number;
  centerZ: number;
  /** World-space bounds of the carved Stronghold room & corridor complex */
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface EndPortalFrameSlot {
  dx: number;
  dz: number;
  wx: number;
  wy: number;
  wz: number;
  facing: EndFrameFacing;
  key: string;
}

function hashSeed(seed: number, salt: number): number {
  let h = (seed ^ Math.imul(salt, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function endFrameKey(wx: number, wy: number, wz: number): string {
  return `${Math.floor(wx)},${Math.floor(wy)},${Math.floor(wz)}`;
}

/**
 * Generates 3 deterministic underground Stronghold locations per world seed
 * on a comfortable Survival ring (180..320 blocks from origin, y = 26..38) so
 * Eyes of Ender always point directly toward a real, reachable End Portal room.
 */
export function getStrongholdsForSeed(seed: number): StrongholdSite[] {
  const sites: StrongholdSite[] = [];
  const baseAngle = hashSeed(seed, 101) * Math.PI * 2;
  for (let i = 0; i < 3; i++) {
    const ang = baseAngle + (i * Math.PI * 2) / 3 + (hashSeed(seed, 200 + i) - 0.5) * 0.45;
    const radius = 190 + Math.floor(hashSeed(seed, 300 + i) * 125);
    const cx = Math.round(Math.cos(ang) * radius);
    const cz = Math.round(Math.sin(ang) * radius);
    const cy = 28 + Math.floor(hashSeed(seed, 400 + i) * 9);
    sites.push({
      index: i,
      centerX: cx,
      centerY: cy,
      centerZ: cz,
      minX: cx - 7,
      maxX: cx + 7,
      minY: cy - 3,
      maxY: cy + 8,
      minZ: cz - 10,
      maxZ: cz + 7,
    });
  }
  return sites;
}

/**
 * Finds the nearest Stronghold End Portal room center relative to (x, z).
 */
export function findNearestStronghold(seed: number, x: number, z: number): StrongholdSite {
  const sites = getStrongholdsForSeed(seed);
  let best = sites[0];
  let bestDistSq = Infinity;
  for (const s of sites) {
    const dx = s.centerX + 0.5 - x;
    const dz = s.centerZ + 0.5 - z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = s;
    }
  }
  return best;
}

/**
 * Returns the exact 12 inward-facing End Portal Frame slots encircling the
 * 3x3 portal center opening at (centerX, centerY, centerZ). Corners are empty.
 *
 *   .  N  N  N  .     (dz = -2, facing 'south' inward toward +Z)
 *   W  .  .  .  E     (dx = -2 facing 'east', dx = +2 facing 'west')
 *   W  .  C  .  E
 *   W  .  .  .  E
 *   .  S  S  S  .     (dz = +2, facing 'north' inward toward -Z)
 */
export function getStrongholdFrameSlots(site: StrongholdSite): EndPortalFrameSlot[] {
  const slots: EndPortalFrameSlot[] = [];
  const y = site.centerY;
  // North edge (dz = -2) faces south (+Z) into center
  for (let dx = -1; dx <= 1; dx++) {
    const wx = site.centerX + dx;
    const wz = site.centerZ - 2;
    slots.push({ dx, dz: -2, wx, wy: y, wz, facing: 'south', key: endFrameKey(wx, y, wz) });
  }
  // South edge (dz = +2) faces north (-Z) into center
  for (let dx = -1; dx <= 1; dx++) {
    const wx = site.centerX + dx;
    const wz = site.centerZ + 2;
    slots.push({ dx, dz: 2, wx, wy: y, wz, facing: 'north', key: endFrameKey(wx, y, wz) });
  }
  // West edge (dx = -2) faces east (+X) into center
  for (let dz = -1; dz <= 1; dz++) {
    const wx = site.centerX - 2;
    const wz = site.centerZ + dz;
    slots.push({ dx: -2, dz, wx, wy: y, wz, facing: 'east', key: endFrameKey(wx, y, wz) });
  }
  // East edge (dx = +2) faces west (-X) into center
  for (let dz = -1; dz <= 1; dz++) {
    const wx = site.centerX + 2;
    const wz = site.centerZ + dz;
    slots.push({ dx: 2, dz, wx, wy: y, wz, facing: 'west', key: endFrameKey(wx, y, wz) });
  }
  return slots;
}

/**
 * Returns the 9 interior blocks of the 3x3 End Portal opening.
 */
export function getStrongholdPortalInterior(
  site: StrongholdSite
): Array<{ x: number; y: number; z: number }> {
  const out: Array<{ x: number; y: number; z: number }> = [];
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      out.push({ x: site.centerX + dx, y: site.centerY, z: site.centerZ + dz });
    }
  }
  return out;
}

/**
 * Deterministic initial Eyes of Ender state (~10% per frame like Minecraft,
 * guaranteeing at least 0 and never all 12 pre-filled so players must craft & activate).
 */
export function getDefaultFrameHasEye(seed: number, siteIndex: number, slotIndex: number): boolean {
  return hashSeed(seed, 900 + siteIndex * 31 + slotIndex) < 0.1;
}

export function createDefaultEndState(seed?: number): EndProgressionState {
  const frames: Array<[string, EndPortalFrameMeta]> = [];
  if (typeof seed === 'number') {
    for (const site of getStrongholdsForSeed(seed)) {
      const slots = getStrongholdFrameSlots(site);
      let filled = 0;
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        const hasEye = filled < 10 && getDefaultFrameHasEye(seed, site.index, i);
        if (hasEye) filled++;
        frames.push([s.key, { facing: s.facing, hasEye }]);
      }
    }
  }
  return {
    portalFrames: frames,
    endPortalActivated: false,
    activePortalKey: null,
    dragonDefeated: false,
    destroyedCrystals: [],
    dragonEggCollected: false,
  };
}

export function findStrongholdByFrame(
  seed: number,
  wx: number,
  wy: number,
  wz: number
): { site: StrongholdSite; slot: EndPortalFrameSlot } | null {
  const key = endFrameKey(wx, wy, wz);
  for (const site of getStrongholdsForSeed(seed)) {
    if (wy !== site.centerY) continue;
    for (const slot of getStrongholdFrameSlots(site)) {
      if (slot.key === key) return { site, slot };
    }
  }
  return null;
}

/**
 * Validates whether all 12 frames of a Stronghold End Portal ring are present,
 * face strictly inward toward the center opening, and contain an Eye of Ender.
 */
export function validateStrongholdPortalReady(
  site: StrongholdSite,
  getBlock: (x: number, y: number, z: number) => BlockType,
  frameMap: Map<string, EndPortalFrameMeta>
): { ready: boolean; filledCount: number; validFacingCount: number } {
  const slots = getStrongholdFrameSlots(site);
  let filledCount = 0;
  let validFacingCount = 0;
  for (const slot of slots) {
    if (getBlock(slot.wx, slot.wy, slot.wz) !== BlockType.END_PORTAL_FRAME) {
      return { ready: false, filledCount, validFacingCount };
    }
    const meta = frameMap.get(slot.key);
    if (!meta || meta.facing !== slot.facing) continue;
    validFacingCount++;
    if (meta.hasEye) filledCount++;
  }
  return {
    ready: validFacingCount === 12 && filledCount === 12,
    filledCount,
    validFacingCount,
  };
}

/**
 * Minecraft-style End Portal Frame placement facing:
 * faces back toward the player placing it, so standing inside a 3x3 ring and
 * placing the 12 perimeter frames automatically points every frame inward.
 */
export function facingFromLookDirection(dirX: number, dirZ: number): EndFrameFacing {
  if (Math.abs(dirX) >= Math.abs(dirZ)) {
    return dirX > 0 ? 'west' : 'east';
  }
  return dirZ > 0 ? 'north' : 'south';
}

export function getPortalRingSlots(
  centerX: number,
  centerY: number,
  centerZ: number
): EndPortalFrameSlot[] {
  return getStrongholdFrameSlots({
    index: -1,
    centerX,
    centerY,
    centerZ,
    minX: centerX - 2,
    maxX: centerX + 2,
    minY: centerY,
    maxY: centerY,
    minZ: centerZ - 2,
    maxZ: centerZ + 2,
  });
}

/**
 * Returns every candidate 3x3 portal center (centerX, wy, centerZ) where
 * coordinate (wx, wy, wz) sits on one of the 12 perimeter frame slots.
 */
export function getFrameRingCandidates(
  wx: number,
  wy: number,
  wz: number
): Array<{ centerX: number; centerY: number; centerZ: number }> {
  const out: Array<{ centerX: number; centerY: number; centerZ: number }> = [];
  for (let offset = -1; offset <= 1; offset++) {
    // Frame on north edge (dz = -2) -> center at wz + 2
    out.push({ centerX: wx - offset, centerY: wy, centerZ: wz + 2 });
    // Frame on south edge (dz = +2) -> center at wz - 2
    out.push({ centerX: wx - offset, centerY: wy, centerZ: wz - 2 });
    // Frame on west edge (dx = -2) -> center at wx + 2
    out.push({ centerX: wx + 2, centerY: wy, centerZ: wz - offset });
    // Frame on east edge (dx = +2) -> center at wx - 2
    out.push({ centerX: wx - 2, centerY: wy, centerZ: wz - offset });
  }
  return out;
}

/**
 * Checks whether (wx, wy, wz) belongs to ANY valid 3x3 End Portal ring —
 * either a naturally generated Stronghold OR a custom Creative-built ring.
 * Returns activation readiness plus the best frame progress count.
 */
export function findValidPortalRingAtFrame(
  wx: number,
  wy: number,
  wz: number,
  getBlock: (x: number, y: number, z: number) => BlockType,
  frameMap: Map<string, EndPortalFrameMeta>
): {
  ready: boolean;
  centerX: number;
  centerY: number;
  centerZ: number;
  filledCount: number;
  validFacingCount: number;
  frameCount: number;
} {
  let best = {
    ready: false,
    centerX: wx,
    centerY: wy,
    centerZ: wz,
    filledCount: 0,
    validFacingCount: 0,
    frameCount: 1,
  };

  for (const cand of getFrameRingCandidates(wx, wy, wz)) {
    const slots = getPortalRingSlots(cand.centerX, cand.centerY, cand.centerZ);
    let frameCount = 0;
    let validFacingCount = 0;
    let filledCount = 0;
    for (const slot of slots) {
      if (getBlock(slot.wx, slot.wy, slot.wz) !== BlockType.END_PORTAL_FRAME) continue;
      frameCount++;
      const meta = frameMap.get(slot.key);
      if (!meta) continue;
      if (meta.facing === slot.facing) {
        validFacingCount++;
        if (meta.hasEye) filledCount++;
      }
    }
    const ready = frameCount === 12 && validFacingCount === 12 && filledCount === 12;
    if (ready) {
      return {
        ready: true,
        centerX: cand.centerX,
        centerY: cand.centerY,
        centerZ: cand.centerZ,
        filledCount,
        validFacingCount,
        frameCount,
      };
    }
    if (
      frameCount > best.frameCount ||
      (frameCount === best.frameCount && filledCount > best.filledCount)
    ) {
      best = {
        ready: false,
        centerX: cand.centerX,
        centerY: cand.centerY,
        centerZ: cand.centerZ,
        filledCount,
        validFacingCount,
        frameCount,
      };
    }
  }
  return best;
}

/**
 * When a Creative player removes an End Portal Frame, returns all END_PORTAL
 * interior blocks belonging to any active 3x3 ring connected to that frame so
 * disconnected floating portal surfaces are cleanly deactivated.
 */
export function findActivePortalNearRemovedFrame(
  wx: number,
  wy: number,
  wz: number,
  getBlock: (x: number, y: number, z: number) => BlockType
): Array<{ x: number; y: number; z: number }> {
  const toClear = new Map<string, { x: number; y: number; z: number }>();
  for (const cand of getFrameRingCandidates(wx, wy, wz)) {
    let hasPortalInterior = false;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (getBlock(cand.centerX + dx, cand.centerY, cand.centerZ + dz) === BlockType.END_PORTAL) {
          hasPortalInterior = true;
          break;
        }
      }
      if (hasPortalInterior) break;
    }
    if (!hasPortalInterior) continue;
    // Confirm this candidate ring actually surrounds the removed frame (at least 1 remaining neighbor frame)
    let remainingFrames = 0;
    for (const slot of getPortalRingSlots(cand.centerX, cand.centerY, cand.centerZ)) {
      if (getBlock(slot.wx, slot.wy, slot.wz) === BlockType.END_PORTAL_FRAME) {
        remainingFrames++;
      }
    }
    if (remainingFrames < 8) continue;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const px = cand.centerX + dx;
        const py = cand.centerY;
        const pz = cand.centerZ + dz;
        if (getBlock(px, py, pz) === BlockType.END_PORTAL) {
          toClear.set(`${px},${py},${pz}`, { x: px, y: py, z: pz });
        }
      }
    }
  }
  return Array.from(toClear.values());
}

/**
 * Computes a normalized horizontal + slight upward direction vector from the
 * player's throw origin toward the nearest Stronghold End Portal center.
 */
export function computeEyeOfEnderDirection(
  seed: number,
  originX: number,
  originY: number,
  originZ: number
): {
  dirX: number;
  dirY: number;
  dirZ: number;
  target: StrongholdSite;
  horizontalDist: number;
} {
  const target = findNearestStronghold(seed, originX, originZ);
  const dx = target.centerX + 0.5 - originX;
  const dz = target.centerZ + 0.5 - originZ;
  const horizontalDist = Math.hypot(dx, dz);
  if (horizontalDist < 1.5) {
    // Directly above or inside the portal room: dive slightly downward toward portal center
    const dy = target.centerY + 0.5 - originY;
    const len = Math.max(0.001, Math.hypot(dx, dy, dz));
    return {
      dirX: dx / len,
      dirY: dy / len,
      dirZ: dz / len,
      target,
      horizontalDist,
    };
  }
  // Smooth arc upward slightly so players can follow its glowing silhouette
  const ux = dx / horizontalDist;
  const uz = dz / horizontalDist;
  const rawY = horizontalDist < 14 ? (target.centerY - originY) / 18 : 0.34;
  const len = Math.hypot(ux, rawY, uz);
  return {
    dirX: ux / len,
    dirY: rawY / len,
    dirZ: uz / len,
    target,
    horizontalDist,
  };
}

/**
 * Stamps a Stronghold underground stone-brick dungeon chamber + 12 inward-facing
 * End Portal Frames around a 3x3 air pit during Overworld chunk generation.
 */
export function stampStrongholdInChunk(
  seed: number,
  blocks: Uint8Array,
  indexFn: (lx: number, y: number, lz: number) => number,
  baseX: number,
  baseZ: number,
  chunkSize: number,
  chunkHeight: number,
  getInitialHasEye?: (key: string) => boolean
): boolean {
  let stampedAny = false;
  for (const site of getStrongholdsForSeed(seed)) {
    // Fast AABB reject against this chunk
    if (
      site.maxX < baseX ||
      site.minX >= baseX + chunkSize ||
      site.maxZ < baseZ ||
      site.minZ >= baseZ + chunkSize
    ) {
      continue;
    }

    const setLocal = (wx: number, wy: number, wz: number, block: BlockType) => {
      const lx = wx - baseX;
      const lz = wz - baseZ;
      if (lx < 0 || lx >= chunkSize || lz < 0 || lz >= chunkSize || wy < 1 || wy >= chunkHeight - 1) {
        return;
      }
      blocks[indexFn(lx, wy, lz)] = block;
      stampedAny = true;
    };

    const yBase = site.centerY;
    // Outer stone-brick shell & vaulted chamber interior (13x13 around portal)
    for (let dz = -6; dz <= 6; dz++) {
      for (let dx = -6; dx <= 6; dx++) {
        for (let dy = -2; dy <= 7; dy++) {
          const wx = site.centerX + dx;
          const wz = site.centerZ + dz;
          const wy = yBase + dy;
          const isWall = Math.abs(dx) === 6 || Math.abs(dz) === 6;
          const isFloor = dy === -2;
          const isCeil = dy === 7;
          const hash = hashSeed(seed, wx * 37 + wz * 17 + wy * 11);

          if (isWall || isFloor || isCeil) {
            const brick =
              hash < 0.28
                ? BlockType.MOSSY_BRICKS
                : hash < 0.45
                  ? BlockType.END_STONE_BRICKS
                  : BlockType.STONE_BRICKS;
            setLocal(wx, wy, wz, brick);
          } else if (dy === -1) {
            // Beneath the portal ring: recessed dark lava-accented floor dais
            if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) {
              setLocal(wx, wy, wz, BlockType.LAVA);
            } else if (Math.abs(dx) <= 3 && Math.abs(dz) <= 3) {
              setLocal(wx, wy, wz, BlockType.STONE_BRICKS);
            } else {
              setLocal(wx, wy, wz, BlockType.MOSSY_BRICKS);
            }
          } else if (dy === 0 && Math.abs(dx) <= 3 && Math.abs(dz) <= 3) {
            // Raised portal platform perimeter step
            if (Math.abs(dx) === 3 || Math.abs(dz) === 3) {
              setLocal(wx, wy, wz, BlockType.STONE_BRICKS);
            } else {
              setLocal(wx, wy, wz, BlockType.AIR);
            }
          } else {
            setLocal(wx, wy, wz, BlockType.AIR);
          }
        }
      }
    }

    // Corner decorative mossy stone pillars & warm lanterns so the room reads heroically underground
    for (const sx of [-5, 5]) {
      for (const sz of [-5, 5]) {
        for (let dy = -1; dy <= 6; dy++) {
          setLocal(site.centerX + sx, yBase + dy, site.centerZ + sz, BlockType.MOSSY_STONE);
        }
        setLocal(site.centerX + sx * 0.8, yBase + 4, site.centerZ + sz * 0.8, BlockType.LANTERN);
      }
    }
    // Corner lanterns directly beside the portal dais
    setLocal(site.centerX - 3, yBase + 1, site.centerZ - 3, BlockType.LANTERN);
    setLocal(site.centerX + 3, yBase + 1, site.centerZ - 3, BlockType.LANTERN);
    setLocal(site.centerX - 3, yBase + 1, site.centerZ + 3, BlockType.LANTERN);
    setLocal(site.centerX + 3, yBase + 1, site.centerZ + 3, BlockType.LANTERN);

    // Subtle vertical shaft entrance leading up near (centerX, centerZ - 6) for natural caving discovery
    for (let dy = 0; dy <= 10; dy++) {
      setLocal(site.centerX, yBase + dy, site.centerZ - 7, BlockType.AIR);
      setLocal(site.centerX + 1, yBase + dy, site.centerZ - 7, BlockType.AIR);
      setLocal(site.centerX - 1, yBase + dy, site.centerZ - 7, BlockType.MOSSY_BRICKS);
      setLocal(site.centerX + 2, yBase + dy, site.centerZ - 7, BlockType.MOSSY_BRICKS);
    }
    // Doorway connecting stairwell to portal room
    for (let dy = 0; dy <= 3; dy++) {
      setLocal(site.centerX, yBase + dy, site.centerZ - 6, BlockType.AIR);
      setLocal(site.centerX + 1, yBase + dy, site.centerZ - 6, BlockType.AIR);
    }
    // Stepped stone stairs descending toward the portal dais
    for (let i = 0; i < 3; i++) {
      setLocal(site.centerX - 1 + i, yBase, site.centerZ - 4, BlockType.STONE_BRICKS);
    }

    // Exact 12 fixed inward-facing End Portal Frame blocks around 3x3 air center
    const slots = getStrongholdFrameSlots(site);
    for (const slot of slots) {
      setLocal(slot.wx, slot.wy, slot.wz, BlockType.END_PORTAL_FRAME);
      // Mark callback touch without mutating saved state
      void getInitialHasEye?.(slot.key);
    }
    // Center 3x3 remains empty air until all 12 Eyes of Ender are inserted
    for (const interior of getStrongholdPortalInterior(site)) {
      setLocal(interior.x, interior.y, interior.z, BlockType.AIR);
    }
  }
  return stampedAny;
}
