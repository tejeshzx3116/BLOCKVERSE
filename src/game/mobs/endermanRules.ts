export interface EndermanTeleportCheckInput {
  isAlive: boolean;
  fromPlayer: boolean;
  cooldownRemaining: number;
  roll: number;
  chance?: number;
}

export interface EndermanCandidateCheck {
  chunkLoaded: boolean;
  supportSolid: boolean;
  supportIsLiquid: boolean;
  feetClear: boolean;
  torsoClear: boolean;
  headClear: boolean;
}

export const ENDERMAN_TELEPORT_CHANCE = 0.36;
export const ENDERMAN_TELEPORT_COOLDOWN_MIN = 3.2;
export const ENDERMAN_TELEPORT_COOLDOWN_MAX = 5.8;

/**
 * Determines whether an Enderman should teleport after being struck.
 * Teleportation is strictly occasional, hit-triggered, and cooldown-gated.
 */
export function shouldEndermanTeleportOnHit(input: EndermanTeleportCheckInput): boolean {
  if (!input.isAlive || !input.fromPlayer) return false;
  if (input.cooldownRemaining > 0) return false;
  const chance = input.chance ?? ENDERMAN_TELEPORT_CHANCE;
  return input.roll >= 0 && input.roll < chance;
}

/**
 * Validates that a candidate Enderman teleport destination is loaded,
 * supported by dry solid ground, and has full 3-block vertical headspace.
 */
export function isEndermanTeleportSpotSafe(spot: EndermanCandidateCheck): boolean {
  if (!spot.chunkLoaded) return false;
  if (!spot.supportSolid || spot.supportIsLiquid) return false;
  if (!spot.feetClear || !spot.torsoClear || !spot.headClear) return false;
  return true;
}

/**
 * Generates deterministic multi-ring angular candidate offsets around the anchor
 * so Endermen flank smoothly without clipping into walls or disappearing far away.
 */
export function buildTeleportCandidateOffsets(
  anchorAngleRad: number,
  seed: number
): Array<{ dx: number; dz: number }> {
  const offsets: Array<{ dx: number; dz: number }> = [];
  const rings = [
    { count: 8, minR: 4.5, maxR: 8.5 },
    { count: 8, minR: 8.5, maxR: 13.5 },
  ];
  let rngState = (seed >>> 0) || 1;
  const nextRand = () => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };
  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const ang =
        anchorAngleRad + ((i + 0.5) / ring.count) * Math.PI * 2 + (nextRand() - 0.5) * 0.45;
      const dist = ring.minR + nextRand() * (ring.maxR - ring.minR);
      offsets.push({ dx: Math.cos(ang) * dist, dz: Math.sin(ang) * dist });
    }
  }
  return offsets;
}
