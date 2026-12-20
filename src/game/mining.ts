import type { BlockDefinition } from './items/catalogBlocks';
import type { ItemDefinition } from './items/catalogGear';
import { getEfficiencyMultiplier } from './enchantments';
import { InventorySlot, ToolCategory } from './types';

export const CRACK_STAGE_COUNT = 10;
export const MIN_BREAK_DURATION = 0.05;
export const HARVESTABLE_FACTOR = 1.5;
export const UNHARVESTABLE_FACTOR = 5.0;

export interface MiningCalculation {
  breakDuration: number;
  baseHardness: number;
  effectiveSpeed: number;
  harvestFactor: number;
  isCorrectTool: boolean;
  canHarvest: boolean;
  meetsTier: boolean;
  requiredTier: number;
  requiresCorrectTool: boolean;
  toolCategory: ToolCategory;
}

export interface MiningModifierOptions {
  /** Multiplicative bonus/penalty from potions, weather, water, or add-ons (default 1.0). */
  speedModifier?: number;
  /** Optional Efficiency multiplier override for deterministic testing. */
  efficiencyMultiplier?: number;
}

/**
 * Checks whether a held item's tool category is genuinely effective against a block.
 * Never grants a universal bonus to unrelated tool categories (e.g. swords on stone,
 * pickaxes on dirt, or axes on gravel).
 */
export function isToolEffectiveForBlock(
  block: Pick<BlockDefinition, 'preferredTool' | 'secondaryTools'>,
  tool: Pick<ItemDefinition, 'toolCategory'> | null | undefined
): boolean {
  const heldCategory = tool?.toolCategory;
  if (!heldCategory || heldCategory === 'none') return false;
  if (block.preferredTool !== 'none' && heldCategory === block.preferredTool) {
    return true;
  }
  if (block.secondaryTools && block.secondaryTools.includes(heldCategory)) {
    return true;
  }
  return false;
}

/**
 * Determines whether a block requires a compatible tool of adequate tier
 * in order to break at normal speed and drop items/XP.
 */
export function blockRequiresCorrectTool(
  block: Pick<BlockDefinition, 'preferredTool' | 'minTier' | 'requiresCorrectTool'>
): boolean {
  if (block.requiresCorrectTool === true) return true;
  if (block.requiresCorrectTool === false) return false;
  return (block.minTier ?? 0) > 0;
}

/**
 * Computes the independent breaking duration and harvest rules for any
 * (block, tool, enchantment, modifier) combination using classic voxel pacing:
 *
 *   duration = (hardness * harvestFactor) / effectiveSpeed
 *
 * - harvestFactor = 1.5 when harvestable (no tool required, OR matching tool >= minTier)
 * - harvestFactor = 5.0 when unharvestable (missing required tool or tier too low)
 * - Wrong tools receive 1.0x speed (same as bare hands, zero accidental speed boost)
 * - Efficiency enchantment applies ONLY when using the right tool category
 */
export function calculateMiningStats(
  block: Pick<
    BlockDefinition,
    'hardness' | 'preferredTool' | 'secondaryTools' | 'minTier' | 'requiresCorrectTool'
  >,
  toolDef: Pick<ItemDefinition, 'toolCategory' | 'tier' | 'miningMultiplier'> | null | undefined,
  heldSlot: InventorySlot | null | undefined,
  modifiers: MiningModifierOptions = {}
): MiningCalculation {
  const baseHardness = Math.max(0, block.hardness);
  const toolCategory: ToolCategory = toolDef?.toolCategory ?? 'none';
  const requiredTier = block.minTier ?? 0;
  const requiresCorrectTool = blockRequiresCorrectTool(block);
  const isCorrectTool = isToolEffectiveForBlock(block, toolDef);
  const toolTier = isCorrectTool ? toolDef?.tier ?? 0 : 0;
  const meetsTier = requiredTier === 0 || (isCorrectTool && toolTier >= requiredTier);
  const canHarvest = !requiresCorrectTool || (isCorrectTool && meetsTier);

  let effectiveSpeed = 1.0;
  if (isCorrectTool && toolDef?.miningMultiplier && toolDef.miningMultiplier > 0) {
    effectiveSpeed = toolDef.miningMultiplier;
    const effMult =
      modifiers.efficiencyMultiplier !== undefined
        ? modifiers.efficiencyMultiplier
        : getEfficiencyMultiplier(heldSlot);
    if (effMult > 0) {
      effectiveSpeed *= effMult;
    }
  }

  if (modifiers.speedModifier !== undefined && modifiers.speedModifier > 0) {
    effectiveSpeed *= modifiers.speedModifier;
  }

  const harvestFactor = canHarvest ? HARVESTABLE_FACTOR : UNHARVESTABLE_FACTOR;
  const rawDuration = (baseHardness * harvestFactor) / Math.max(0.05, effectiveSpeed);
  const breakDuration = Math.max(MIN_BREAK_DURATION, rawDuration);

  return {
    breakDuration,
    baseHardness,
    effectiveSpeed,
    harvestFactor,
    isCorrectTool,
    canHarvest,
    meetsTier,
    requiredTier,
    requiresCorrectTool,
    toolCategory,
  };
}

/**
 * Maps continuous breaking progress [0, 1] into discrete crack overlay stage [0, 9].
 */
export function getMiningCrackStage(progress: number): number {
  if (!Number.isFinite(progress) || progress <= 0) return 0;
  if (progress >= 1) return CRACK_STAGE_COUNT - 1;
  return Math.min(CRACK_STAGE_COUNT - 1, Math.floor(progress * CRACK_STAGE_COUNT));
}

/**
 * Compact signature for held-slot enchantments so mining calculations can be cached
 * cleanly and invalidated only when enchantments change.
 */
export function getMiningSlotSignature(slot: InventorySlot | null | undefined): string {
  if (!slot || !slot.item) return 'empty';
  const eff = slot.enchantments?.find((e) => e.id === 'efficiency')?.level ?? 0;
  return `${slot.item}#e${eff}`;
}
