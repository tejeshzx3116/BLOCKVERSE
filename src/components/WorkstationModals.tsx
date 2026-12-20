import React, { useState } from 'react';
import { ArrowRight, Flame, Package, Scissors, X } from 'lucide-react';
import { getItemDef } from '../game/blocks';
import { SMELT_RECIPES } from '../game/crafting';
import { SlotAddress } from '../game/engine';
import { formatEnchantment } from '../game/enchantments';
import { BANNER_COLOR_HEX } from '../game/stations';
import { getItemIconUrl } from '../game/textures';
import { FurnaceState, InventorySlot, ItemRarity } from '../game/types';

export function rarityBorderClass(rarity?: ItemRarity): string {
  switch (rarity) {
    case 'uncommon':
      return 'border-emerald-400/50';
    case 'rare':
      return 'border-sky-400/60';
    case 'epic':
      return 'border-purple-400/65';
    case 'legendary':
      return 'border-amber-400/80';
    default:
      return 'border-white/12';
  }
}

export function rarityTextClass(rarity?: ItemRarity): string {
  switch (rarity) {
    case 'uncommon':
      return 'text-emerald-300';
    case 'rare':
      return 'text-sky-300';
    case 'epic':
      return 'text-purple-300';
    case 'legendary':
      return 'text-amber-300';
    default:
      return 'text-slate-100';
  }
}

function durabilityColor(ratio: number): string {
  if (ratio > 0.5) return '#34d399';
  if (ratio > 0.22) return '#f59e0b';
  return '#f43f5e';
}

interface SlotCellProps {
  slot: InventorySlot;
  selected?: boolean;
  highlight?: boolean;
  dragOver?: boolean;
  dataSlotKey?: string;
  label?: string;
  sizeClass?: string;
  onClick: (e: React.MouseEvent) => void;
  onDoubleClick?: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  onDragStart?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
  onPointerDown?: (e: React.PointerEvent) => void;
}

export const SlotCell: React.FC<SlotCellProps> = ({
  slot,
  selected = false,
  highlight = false,
  dragOver = false,
  dataSlotKey,
  label,
  sizeClass = 'w-11 h-11 sm:w-12 sm:h-12',
  onClick,
  onDoubleClick,
  onContextMenu,
  onDragStart,
  onDrop,
  onPointerDown,
}) => {
  const def = getItemDef(slot.item);
  const iconUrl = getItemIconUrl(slot.item);
  const hasDur =
    slot.maxDurability !== undefined &&
    slot.durability !== undefined &&
    slot.durability < slot.maxDurability;
  const durRatio = hasDur
    ? Math.max(0, Math.min(1, (slot.durability ?? 0) / (slot.maxDurability ?? 1)))
    : 1;
  const isEnchanted = Boolean(slot.enchantments && slot.enchantments.length > 0);
  const displayName = slot.customName ?? def?.name ?? '';
  const enchText = isEnchanted
    ? '\n' + slot.enchantments!.map((e) => formatEnchantment(e)).join(', ')
    : '';
  const mapText = slot.mapData
    ? `\nMap 1:${slot.mapData.scale}${slot.mapData.locked ? ' (Locked)' : ''} @ ${slot.mapData.centerX}, ${slot.mapData.centerZ}`
    : '';
  const bannerHex = slot.bannerData ? BANNER_COLOR_HEX[slot.bannerData.baseColor] : null;

  return (
    <button
      type="button"
      data-slot-key={dataSlotKey}
      draggable={Boolean(slot.item) && !onPointerDown}
      onDragStart={onDragStart}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      onPointerDown={onPointerDown}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
      title={
        def
          ? `${displayName}${slot.count > 1 ? ` (${slot.count})` : ''}${enchText}${mapText}`
          : label ?? 'Empty'
      }
      className={`relative ${sizeClass} rounded-sm flex items-center justify-center transition-colors duration-100 cursor-pointer select-none shrink-0 touch-manipulation ${
        dragOver
          ? 'bg-amber-400/28 border-2 border-amber-300'
          : selected
          ? 'bg-emerald-500/25 border-2 border-emerald-400'
          : highlight
          ? 'bg-[#1c2838] border-2 border-amber-300/80 hover:border-amber-200'
          : isEnchanted
          ? 'bg-purple-950/55 border border-purple-400/85 hover:border-fuchsia-300'
          : `bg-[#182230] border ${slot.item ? rarityBorderClass(def?.rarity) : 'border-white/12'} hover:border-white/35`
      }`}
    >
      {bannerHex && (
        <span
          className="absolute inset-1 rounded-[2px] opacity-20 pointer-events-none"
          style={{ backgroundColor: bannerHex }}
        />
      )}
      {isEnchanted && (
        <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-fuchsia-300 pointer-events-none" />
      )}
      {label && !iconUrl && (
        <span className="text-[9px] font-medium text-slate-500 uppercase tracking-tight leading-none text-center px-0.5 truncate max-w-full">
          {label}
        </span>
      )}
      {iconUrl && (
        <img
          src={iconUrl}
          alt={displayName}
          className="w-[74%] h-[74%] object-contain pixelated pointer-events-none"
        />
      )}
      {slot.count > 1 && (
        <span className="absolute bottom-0 right-0.5 font-mono-num text-[10px] font-bold text-white leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,1)]">
          {slot.count}
        </span>
      )}
      {hasDur && (
        <div className="absolute bottom-0.5 left-1 right-1 h-[3px] bg-black/80 rounded-xs overflow-hidden">
          <div
            className="h-full"
            style={{
              width: `${Math.round(durRatio * 100)}%`,
              backgroundColor: durabilityColor(durRatio),
            }}
          />
        </div>
      )}
    </button>
  );
};

function isSameAddress(a: SlotAddress | null, b: SlotAddress): boolean {
  if (!a || a.kind !== b.kind) return false;
  if ('index' in a && 'index' in b) return a.index === b.index;
  if ('slot' in a && 'slot' in b) return a.slot === b.slot;
  return false;
}

// ==========================================
// FURNACE SMELTING MODAL
// ==========================================

interface FurnaceModalProps {
  furnace: FurnaceState;
  inventory: InventorySlot[];
  onMoveOrSwap: (from: SlotAddress, to: SlotAddress, splitHalf?: boolean) => void;
  onQuickTransfer: (addr: SlotAddress) => void;
  onClose: () => void;
}

export const FurnaceModal: React.FC<FurnaceModalProps> = ({
  furnace,
  inventory,
  onMoveOrSwap,
  onQuickTransfer,
  onClose,
}) => {
  const [selectedAddr, setSelectedAddr] = useState<SlotAddress | null>(null);
  const [splitMode, setSplitMode] = useState(false);

  const burnRatio = furnace.burnMax > 0 ? Math.max(0, Math.min(1, furnace.burnRemaining / furnace.burnMax)) : 0;
  const smeltRatio = furnace.smeltTime > 0 ? Math.max(0, Math.min(1, furnace.smeltProgress / furnace.smeltTime)) : 0;

  const handleSlotClick = (addr: SlotAddress, isRightClick = false) => {
    if (!selectedAddr) {
      // Check if clicked slot actually has an item
      const hasItem =
        addr.kind === 'player'
          ? Boolean(inventory[addr.index]?.item)
          : addr.kind === 'furnace'
          ? Boolean(furnace[addr.slot]?.item)
          : false;
      if (hasItem) setSelectedAddr(addr);
      return;
    }

    if (isSameAddress(selectedAddr, addr)) {
      setSelectedAddr(null);
      return;
    }

    onMoveOrSwap(selectedAddr, addr, splitMode || isRightClick);
    setSelectedAddr(null);
  };

  const handleDragStart = (e: React.DragEvent, addr: SlotAddress) => {
    e.dataTransfer.setData('application/json', JSON.stringify(addr));
  };

  const handleDrop = (e: React.DragEvent, to: SlotAddress) => {
    e.preventDefault();
    try {
      const from = JSON.parse(e.dataTransfer.getData('application/json')) as SlotAddress;
      if (from) {
        onMoveOrSwap(from, to, splitMode);
        setSelectedAddr(null);
      }
    } catch {
      // Ignore non-slot drops
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-2 sm:p-4">
      <div className="w-full max-w-2xl max-h-[94vh] bg-[#111822] border border-white/15 rounded-lg flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-400" />
            <h2 className="font-display text-base sm:text-lg font-bold text-white">Stone Furnace</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSplitMode((v) => !v)}
              className={`h-8 px-2.5 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                splitMode
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-[#1a2433] text-slate-300 hover:bg-[#243247]'
              }`}
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Split Half</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded bg-white/10 hover:bg-white/18 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {/* Smelting Workbench */}
          <div className="bg-[#0d131b] border border-white/10 rounded-md p-4 flex flex-col sm:flex-row items-center justify-between gap-5">
            <div className="flex items-center gap-5">
              {/* Input + Flame + Fuel column */}
              <div className="flex flex-col items-center gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Input
                </span>
                <SlotCell
                  slot={furnace.input}
                  label="Ore"
                  selected={isSameAddress(selectedAddr, { kind: 'furnace', slot: 'input' })}
                  onClick={() => handleSlotClick({ kind: 'furnace', slot: 'input' })}
                  onDoubleClick={() => onQuickTransfer({ kind: 'furnace', slot: 'input' })}
                  onDragStart={(e) => handleDragStart(e, { kind: 'furnace', slot: 'input' })}
                  onDrop={(e) => handleDrop(e, { kind: 'furnace', slot: 'input' })}
                />

                {/* Burn flame bar */}
                <div className="flex items-center gap-1.5">
                  <Flame
                    className={`w-4 h-4 ${burnRatio > 0 ? 'text-amber-400' : 'text-slate-600'}`}
                  />
                  <div className="w-12 h-2 bg-slate-800 rounded-xs overflow-hidden">
                    <div
                      className="h-full bg-amber-500 transition-all duration-100"
                      style={{ width: `${Math.round(burnRatio * 100)}%` }}
                    />
                  </div>
                </div>

                <SlotCell
                  slot={furnace.fuel}
                  label="Fuel"
                  selected={isSameAddress(selectedAddr, { kind: 'furnace', slot: 'fuel' })}
                  onClick={() => handleSlotClick({ kind: 'furnace', slot: 'fuel' })}
                  onDoubleClick={() => onQuickTransfer({ kind: 'furnace', slot: 'fuel' })}
                  onDragStart={(e) => handleDragStart(e, { kind: 'furnace', slot: 'fuel' })}
                  onDrop={(e) => handleDrop(e, { kind: 'furnace', slot: 'fuel' })}
                />
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Coal / Wood
                </span>
              </div>

              {/* Smelt Progress Arrow */}
              <div className="flex flex-col items-center gap-1.5">
                <ArrowRight className="w-5 h-5 text-slate-400" />
                <div className="w-20 h-2.5 bg-slate-800 border border-white/10 rounded-xs overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-100"
                    style={{ width: `${Math.round(smeltRatio * 100)}%` }}
                  />
                </div>
                <span className="font-mono-num text-[10px] text-slate-400">
                  {Math.round(smeltRatio * 100)}%
                </span>
              </div>

              {/* Output Slot */}
              <div className="flex flex-col items-center gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                  Result
                </span>
                <SlotCell
                  slot={furnace.output}
                  label="Out"
                  highlight={Boolean(furnace.output.item)}
                  sizeClass="w-14 h-14"
                  selected={isSameAddress(selectedAddr, { kind: 'furnace', slot: 'output' })}
                  onClick={() => {
                    if (furnace.output.item) {
                      onQuickTransfer({ kind: 'furnace', slot: 'output' });
                    }
                  }}
                  onDoubleClick={() => onQuickTransfer({ kind: 'furnace', slot: 'output' })}
                  onDragStart={(e) => handleDragStart(e, { kind: 'furnace', slot: 'output' })}
                  onDrop={(e) => e.preventDefault()}
                />
                <span className="text-[10px] text-slate-400">Tap to collect</span>
              </div>
            </div>

            {/* Compact Smelting Guide */}
            <div className="w-full sm:w-52 bg-[#141d29] border border-white/8 rounded p-2.5 space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Smelting Recipes
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-1 gap-1 max-h-32 overflow-y-auto">
                {SMELT_RECIPES.slice(0, 8).map((r, i) => {
                  const inDef = getItemDef(r.input);
                  const outDef = getItemDef(r.output);
                  return (
                    <div
                      key={i}
                      className="flex items-center justify-between text-[11px] text-slate-300 gap-1"
                    >
                      <span className="truncate">{inDef?.name}</span>
                      <span className="text-slate-500">→</span>
                      <span className="text-emerald-300 truncate">{outDef?.name}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Player Inventory (Double-click auto-loads ore/fuel!) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Your Inventory
              </span>
              <span className="text-[11px] text-slate-400">
                Drag, tap-move, or double-click to load furnace
              </span>
            </div>
            <div className="grid grid-cols-9 gap-1.5">
              {inventory.slice(9, 36).map((slot, idx) => {
                const realIdx = idx + 9;
                const addr: SlotAddress = { kind: 'player', index: realIdx };
                return (
                  <SlotCell
                    key={realIdx}
                    slot={slot}
                    sizeClass="w-full aspect-square"
                    selected={isSameAddress(selectedAddr, addr)}
                    onClick={() => handleSlotClick(addr)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      handleSlotClick(addr, true);
                    }}
                    onDoubleClick={() => onQuickTransfer(addr)}
                    onDragStart={(e) => handleDragStart(e, addr)}
                    onDrop={(e) => handleDrop(e, addr)}
                  />
                );
              })}
            </div>
            <div className="pt-1 border-t border-white/10 grid grid-cols-9 gap-1.5">
              {inventory.slice(0, 9).map((slot, idx) => {
                const addr: SlotAddress = { kind: 'player', index: idx };
                return (
                  <SlotCell
                    key={idx}
                    slot={slot}
                    highlight
                    sizeClass="w-full aspect-square"
                    selected={isSameAddress(selectedAddr, addr)}
                    onClick={() => handleSlotClick(addr)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      handleSlotClick(addr, true);
                    }}
                    onDoubleClick={() => onQuickTransfer(addr)}
                    onDragStart={(e) => handleDragStart(e, addr)}
                    onDrop={(e) => handleDrop(e, addr)}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// STORAGE CHEST MODAL
// ==========================================

interface ChestModalProps {
  chestSlots: InventorySlot[];
  inventory: InventorySlot[];
  onMoveOrSwap: (from: SlotAddress, to: SlotAddress, splitHalf?: boolean) => void;
  onQuickTransfer: (addr: SlotAddress) => void;
  onClose: () => void;
}

export const ChestModal: React.FC<ChestModalProps> = ({
  chestSlots,
  inventory,
  onMoveOrSwap,
  onQuickTransfer,
  onClose,
}) => {
  const [selectedAddr, setSelectedAddr] = useState<SlotAddress | null>(null);
  const [splitMode, setSplitMode] = useState(false);

  const handleSlotClick = (addr: SlotAddress, isRightClick = false) => {
    if (!selectedAddr) {
      const hasItem =
        addr.kind === 'player'
          ? Boolean(inventory[addr.index]?.item)
          : addr.kind === 'chest'
          ? Boolean(chestSlots[addr.index]?.item)
          : false;
      if (hasItem) setSelectedAddr(addr);
      return;
    }

    if (isSameAddress(selectedAddr, addr)) {
      setSelectedAddr(null);
      return;
    }

    onMoveOrSwap(selectedAddr, addr, splitMode || isRightClick);
    setSelectedAddr(null);
  };

  const handleDragStart = (e: React.DragEvent, addr: SlotAddress) => {
    e.dataTransfer.setData('application/json', JSON.stringify(addr));
  };

  const handleDrop = (e: React.DragEvent, to: SlotAddress) => {
    e.preventDefault();
    try {
      const from = JSON.parse(e.dataTransfer.getData('application/json')) as SlotAddress;
      if (from) {
        onMoveOrSwap(from, to, splitMode);
        setSelectedAddr(null);
      }
    } catch {
      // Ignore
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-2 sm:p-4">
      <div className="w-full max-w-2xl max-h-[94vh] bg-[#111822] border border-white/15 rounded-lg flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-amber-400" />
            <h2 className="font-display text-base sm:text-lg font-bold text-white">Storage Chest</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSplitMode((v) => !v)}
              className={`h-8 px-2.5 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                splitMode
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-[#1a2433] text-slate-300 hover:bg-[#243247]'
              }`}
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Split Half</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded bg-white/10 hover:bg-white/18 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {/* 27-Slot Chest Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                Chest Storage (27 Slots)
              </span>
              <span className="text-[11px] text-slate-400">
                Double-click any item to quick-transfer
              </span>
            </div>
            <div className="grid grid-cols-9 gap-1.5 bg-[#0d131b] p-2.5 rounded border border-white/10">
              {chestSlots.map((slot, idx) => {
                const addr: SlotAddress = { kind: 'chest', index: idx };
                return (
                  <SlotCell
                    key={idx}
                    slot={slot}
                    sizeClass="w-full aspect-square"
                    selected={isSameAddress(selectedAddr, addr)}
                    onClick={() => handleSlotClick(addr)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      handleSlotClick(addr, true);
                    }}
                    onDoubleClick={() => onQuickTransfer(addr)}
                    onDragStart={(e) => handleDragStart(e, addr)}
                    onDrop={(e) => handleDrop(e, addr)}
                  />
                );
              })}
            </div>
          </div>

          {/* 36-Slot Player Inventory */}
          <div className="space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Your Inventory
            </span>
            <div className="grid grid-cols-9 gap-1.5">
              {inventory.slice(9, 36).map((slot, idx) => {
                const realIdx = idx + 9;
                const addr: SlotAddress = { kind: 'player', index: realIdx };
                return (
                  <SlotCell
                    key={realIdx}
                    slot={slot}
                    sizeClass="w-full aspect-square"
                    selected={isSameAddress(selectedAddr, addr)}
                    onClick={() => handleSlotClick(addr)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      handleSlotClick(addr, true);
                    }}
                    onDoubleClick={() => onQuickTransfer(addr)}
                    onDragStart={(e) => handleDragStart(e, addr)}
                    onDrop={(e) => handleDrop(e, addr)}
                  />
                );
              })}
            </div>
            <div className="pt-1 border-t border-white/10 grid grid-cols-9 gap-1.5">
              {inventory.slice(0, 9).map((slot, idx) => {
                const addr: SlotAddress = { kind: 'player', index: idx };
                return (
                  <SlotCell
                    key={idx}
                    slot={slot}
                    highlight
                    sizeClass="w-full aspect-square"
                    selected={isSameAddress(selectedAddr, addr)}
                    onClick={() => handleSlotClick(addr)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      handleSlotClick(addr, true);
                    }}
                    onDoubleClick={() => onQuickTransfer(addr)}
                    onDragStart={(e) => handleDragStart(e, addr)}
                    onDrop={(e) => handleDrop(e, addr)}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
