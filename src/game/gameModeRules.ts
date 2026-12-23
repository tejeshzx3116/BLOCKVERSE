import { ActiveEffect, BlockType, GameMode } from './types';

export interface GameModeCapabilities {
  canFly: boolean;
  instantBreak: boolean;
  infiniteItems: boolean;
  invulnerable: boolean;
  hungerEnabled: boolean;
  oxygenEnabled: boolean;
  mobsTargetPlayer: boolean;
  spawnHostileMobs: boolean;
  creativeCatalogueAccess: boolean;
  showSurvivalVitalsHud: boolean;
  toolDurabilityEnabled: boolean;
  dropBlocksOnBreak: boolean;
}

const SURVIVAL_CAPABILITIES: GameModeCapabilities = {
  canFly: false,
  instantBreak: false,
  infiniteItems: false,
  invulnerable: false,
  hungerEnabled: true,
  oxygenEnabled: true,
  mobsTargetPlayer: true,
  spawnHostileMobs: true,
  creativeCatalogueAccess: false,
  showSurvivalVitalsHud: true,
  toolDurabilityEnabled: true,
  dropBlocksOnBreak: true,
};

const CREATIVE_CAPABILITIES: GameModeCapabilities = {
  canFly: true,
  instantBreak: true,
  infiniteItems: true,
  invulnerable: true,
  hungerEnabled: false,
  oxygenEnabled: false,
  mobsTargetPlayer: false,
  spawnHostileMobs: false,
  creativeCatalogueAccess: true,
  showSurvivalVitalsHud: false,
  toolDurabilityEnabled: false,
  dropBlocksOnBreak: false,
};

/**
 * Normalizes any persisted or untrusted mode value, defaulting safely to Survival.
 */
export function normalizeGameMode(raw: unknown): GameMode {
  return raw === 'creative' ? 'creative' : 'survival';
}

export function getModeCapabilities(mode: GameMode): GameModeCapabilities {
  return mode === 'creative' ? CREATIVE_CAPABILITIES : SURVIVAL_CAPABILITIES;
}

export function shouldConsumeItem(mode: GameMode): boolean {
  return !getModeCapabilities(mode).infiniteItems;
}

export function shouldDamageTool(mode: GameMode): boolean {
  return getModeCapabilities(mode).toolDurabilityEnabled;
}

export function shouldMobTargetPlayer(mode: GameMode): boolean {
  return getModeCapabilities(mode).mobsTargetPlayer;
}

export function shouldSpawnHostileMobs(mode: GameMode): boolean {
  return getModeCapabilities(mode).spawnHostileMobs;
}

export function canAccessCreativeCatalogue(mode: GameMode): boolean {
  return getModeCapabilities(mode).creativeCatalogueAccess;
}

export function canBreakBlockInMode(
  mode: GameMode,
  blockType: BlockType,
  blockY: number,
  breakable: boolean
): boolean {
  if (blockType === BlockType.AIR) return false;
  if (mode === 'creative') {
    // Protect bottom bedrock boundary (y === 0) from accidental void holes while allowing full sculpting above
    if (blockType === BlockType.BEDROCK) return blockY > 0;
    // Creative players can freely build, modify, and dismantle custom End Portals
    if (blockType === BlockType.END_PORTAL_FRAME || blockType === BlockType.END_PORTAL) {
      return true;
    }
    return breakable;
  }
  return breakable;
}

export function getCreativeStackCount(maxStack: number, isBlock: boolean): number {
  if (maxStack <= 1) return 1;
  return isBlock ? Math.min(64, maxStack) : Math.min(16, maxStack);
}

export interface ModeTransitionInput {
  fromMode: GameMode;
  toMode: GameMode;
  playerY: number;
  isFlying: boolean;
  health: number;
  maxHealth: number;
  hunger: number;
  maxHunger: number;
  oxygen: number;
  maxOxygen: number;
  burnTimer: number;
  activeEffects: ActiveEffect[];
}

export interface ModeTransitionResult {
  gameMode: GameMode;
  isFlying: boolean;
  highestYBeforeFall: number;
  health: number;
  hunger: number;
  oxygen: number;
  burnTimer: number;
  activeEffects: ActiveEffect[];
}

/**
 * Pure mode transition rule ensuring zero privilege leaks when moving Creative -> Survival
 * and clean hazard clearing when moving Survival -> Creative, without touching world/inventory data.
 */
export function computeModeTransitionState(input: ModeTransitionInput): ModeTransitionResult {
  const nextMode = normalizeGameMode(input.toMode);

  if (nextMode === 'survival') {
    return {
      gameMode: 'survival',
      // Strictly revoke flight immediately when entering Survival
      isFlying: false,
      // Reset fall origin to current altitude so toggling off mid-air doesn't unfairly kill the player
      highestYBeforeFall: input.playerY,
      health: Math.max(1, Math.min(input.maxHealth, input.health || input.maxHealth)),
      hunger: Math.max(0, Math.min(input.maxHunger, input.hunger)),
      oxygen: Math.max(1, Math.min(input.maxOxygen, input.oxygen)),
      burnTimer: Math.max(0, input.burnTimer),
      activeEffects: input.activeEffects.map((e) => ({ ...e })),
    };
  }

  // Entering Creative Mode: extinguish fire, refill oxygen & vitals underneath, strip harmful debuffs
  return {
    gameMode: 'creative',
    isFlying: input.isFlying,
    highestYBeforeFall: input.playerY,
    health: input.maxHealth,
    hunger: input.maxHunger,
    oxygen: input.maxOxygen,
    burnTimer: 0,
    activeEffects: input.activeEffects
      .filter((e) => e.type !== 'poison' && e.type !== 'slowness')
      .map((e) => ({ ...e })),
  };
}
