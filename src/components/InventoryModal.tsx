import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  Hammer,
  Package,
  RotateCcw,
  Scissors,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { ALL_ITEMS, getItemDef, ITEM_CATEGORY_META } from '../game/blocks';
import {
  canCraftShapedRecipe,
  countItemInInventory,
  getRecipeIngredients,
  matchCraftingGrid,
  SHAPED_RECIPES,
} from '../game/crafting';
import { SlotAddress } from '../game/engine';
import { canAccessCreativeCatalogue, getCreativeStackCount } from '../game/gameModeRules';
import { emptySlot } from '../game/storage';
import { getItemIconUrl } from '../game/textures';
import {
  ArmorSlotType,
  EquipmentState,
  GameMode,
  InventorySlot,
  ItemCategory,
  ItemId,
  ShapedRecipe,
} from '../game/types';
import { rarityBorderClass, rarityTextClass, SlotCell } from './WorkstationModals';

interface InventoryModalProps {
  mode: 'inventory' | 'crafting_table';
  gameMode: GameMode;
  inventory: InventorySlot[];
  equipment: EquipmentState;
  armorDefense: number;
  selectedHotbar: number;
  onMoveOrSwap: (from: SlotAddress, to: SlotAddress, splitHalf?: boolean) => void;
  onQuickTransfer: (addr: SlotAddress) => void;
  onDropSlot: (slotIdx: number, dropSingle?: boolean) => void;
  onEatSlot: (slotIdx: number) => void;
  onTakeOneItem: (item: ItemId) => InventorySlot | null;
  onReturnSlot: (slot: InventorySlot) => void;
  onCompleteCraft: (item: ItemId, count: number, xpReward?: number) => void;
  onGiveCreativeItem: (item: ItemId, count?: number) => void;
  onClearCreativeSlot: (slotIdx: number) => void;
  onClearCreativeHotbar: () => void;
  onClose: () => void;
}

type SelectionTarget =
  | { kind: 'addr'; addr: SlotAddress }
  | { kind: 'grid'; index: number };

const ARMOR_SLOTS: Array<{ key: ArmorSlotType; label: string }> = [
  { key: 'helmet', label: 'Head' },
  { key: 'chestplate', label: 'Chest' },
  { key: 'leggings', label: 'Legs' },
  { key: 'boots', label: 'Feet' },
  { key: 'shield', label: 'Shield' },
];

const RECIPE_FILTERS: Array<ShapedRecipe['category'] | 'All' | 'Craftable'> = [
  'All',
  'Craftable',
  'Basic',
  'Tools',
  'Armour',
  'Building',
  'Machinery',
  'Food',
  'Special',
];

function isSameAddr(a: SlotAddress, b: SlotAddress): boolean {
  if (a.kind !== b.kind) return false;
  if ('index' in a && 'index' in b) return a.index === b.index;
  if ('slot' in a && 'slot' in b) return a.slot === b.slot;
  return false;
}

export const InventoryModal: React.FC<InventoryModalProps> = ({
  mode,
  gameMode,
  inventory,
  equipment,
  armorDefense,
  selectedHotbar,
  onMoveOrSwap,
  onQuickTransfer,
  onDropSlot,
  onEatSlot,
  onTakeOneItem,
  onReturnSlot,
  onCompleteCraft,
  onGiveCreativeItem,
  onClearCreativeSlot,
  onClearCreativeHotbar,
  onClose,
}) => {
  const gridSize: 2 | 3 = mode === 'crafting_table' ? 3 : 2;
  const gridLen = gridSize * gridSize;
  const creativeAllowed = canAccessCreativeCatalogue(gameMode);

  // In Creative Mode opening Inventory defaults straight to the full Creative Item Catalogue;
  // in Survival Mode, Creative Catalogue is strictly disabled and unreachable.
  const [viewMode, setViewMode] = useState<'survival' | 'creative'>(() =>
    creativeAllowed && mode === 'inventory' ? 'creative' : 'survival'
  );
  const effectiveViewMode: 'survival' | 'creative' = creativeAllowed ? viewMode : 'survival';

  useEffect(() => {
    if (!creativeAllowed && viewMode !== 'survival') {
      setViewMode('survival');
    }
  }, [creativeAllowed, viewMode]);

  const [grid, setGrid] = useState<InventorySlot[]>(() =>
    Array.from({ length: gridLen }, () => emptySlot())
  );
  const gridRef = useRef<InventorySlot[]>(grid);
  gridRef.current = grid;

  const returnRef = useRef(onReturnSlot);
  returnRef.current = onReturnSlot;

  const [selected, setSelected] = useState<SelectionTarget | null>(null);
  const [splitMode, setSplitMode] = useState(false);

  // Recipe book filters
  const [recipeCategory, setRecipeCategory] = useState<
    ShapedRecipe['category'] | 'All' | 'Craftable'
  >('All');
  const [recipeQuery, setRecipeQuery] = useState('');

  // Creative catalogue filters
  const [creativeCategory, setCreativeCategory] = useState<ItemCategory | 'all'>('all');
  const [creativeQuery, setCreativeQuery] = useState('');

  // Return any items left in the crafting grid when closing or unmounting
  const flushGridToPlayer = () => {
    const current = gridRef.current;
    let hadAny = false;
    for (let i = 0; i < current.length; i++) {
      if (current[i].item !== null && current[i].count > 0) {
        returnRef.current({ ...current[i] });
        hadAny = true;
      }
    }
    if (hadAny) {
      const cleared = Array.from({ length: gridLen }, () => emptySlot());
      gridRef.current = cleared;
      setGrid(cleared);
    }
  };

  useEffect(() => {
    return () => {
      flushGridToPlayer();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleClose = () => {
    flushGridToPlayer();
    onClose();
  };

  // Live crafting grid match
  const matchedRecipe = useMemo(() => matchCraftingGrid(grid, gridSize), [grid, gridSize]);

  // Combined inventory + grid view for Recipe Book craftable indicators
  const combinedForCheck = useMemo(() => [...inventory, ...grid], [inventory, grid]);

  const filteredRecipes = useMemo(() => {
    const q = recipeQuery.trim().toLowerCase();
    return SHAPED_RECIPES.filter((r) => {
      if (r.gridSize > gridSize) return false;
      if (recipeCategory === 'Craftable' && !canCraftShapedRecipe(combinedForCheck, r)) {
        return false;
      }
      if (recipeCategory !== 'All' && recipeCategory !== 'Craftable' && r.category !== recipeCategory) {
        return false;
      }
      if (q && !r.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [gridSize, recipeCategory, recipeQuery, combinedForCheck]);

  const filteredCreativeItems = useMemo(() => {
    const q = creativeQuery.trim().toLowerCase();
    return ALL_ITEMS.filter((item) => {
      if (creativeCategory !== 'all' && item.category !== creativeCategory) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [creativeCategory, creativeQuery]);

  // Helper to read slot currently inspected in footer
  const inspectedSlot: InventorySlot | null = useMemo(() => {
    if (!selected) return inventory[selectedHotbar] ?? null;
    if (selected.kind === 'grid') return grid[selected.index] ?? null;
    if (selected.addr.kind === 'player') return inventory[selected.addr.index] ?? null;
    if (selected.addr.kind === 'equipment') return equipment[selected.addr.slot] ?? null;
    return null;
  }, [selected, inventory, equipment, grid, selectedHotbar]);

  const inspectedDef = getItemDef(inspectedSlot?.item ?? null);

  // Move one item from player inventory into a crafting grid cell
  const placeOneInGridCell = (item: ItemId, cellIndex: number) => {
    const existing = grid[cellIndex];
    const def = getItemDef(item);
    const maxStack = def?.maxStack ?? 64;

    // If cell holds a different item, return it first
    if (existing.item !== null && existing.item !== item) {
      onReturnSlot({ ...existing });
      const taken = onTakeOneItem(item);
      if (!taken) return;
      setGrid((prev) => {
        const next = prev.map((s) => ({ ...s }));
        next[cellIndex] = taken;
        return next;
      });
      return;
    }

    if (existing.item === item && existing.count >= maxStack) return;

    const taken = onTakeOneItem(item);
    if (!taken) return;

    setGrid((prev) => {
      const next = prev.map((s) => ({ ...s }));
      if (next[cellIndex].item === null) {
        next[cellIndex] = taken;
      } else {
        next[cellIndex].count += taken.count;
      }
      return next;
    });
  };

  // Click on player or equipment slot
  const handleAddrClick = (addr: SlotAddress, isRightClick = false) => {
    if (!selected) {
      const slot =
        addr.kind === 'player'
          ? inventory[addr.index]
          : addr.kind === 'equipment'
          ? equipment[addr.slot]
          : null;
      if (slot && slot.item !== null) {
        setSelected({ kind: 'addr', addr });
      }
      return;
    }

    if (selected.kind === 'addr') {
      if (isSameAddr(selected.addr, addr)) {
        setSelected(null);
        return;
      }
      onMoveOrSwap(selected.addr, addr, splitMode || isRightClick);
      setSelected(null);
      return;
    }

    // Moving from crafting grid back to player inventory
    if (selected.kind === 'grid') {
      const cell = grid[selected.index];
      if (cell.item !== null && cell.count > 0) {
        onReturnSlot({ ...cell });
        setGrid((prev) => {
          const next = prev.map((s) => ({ ...s }));
          next[selected.index] = emptySlot();
          return next;
        });
      }
      setSelected(null);
    }
  };

  // Click on crafting grid cell
  const handleGridCellClick = (cellIdx: number) => {
    if (selected?.kind === 'addr' && selected.addr.kind === 'player') {
      const src = inventory[selected.addr.index];
      if (src && src.item !== null && src.count > 0) {
        placeOneInGridCell(src.item, cellIdx);
        // Keep selection active if player still has more of the same item to paint across the grid!
        if (src.count <= 1) setSelected(null);
        return;
      }
    }

    if (selected?.kind === 'grid') {
      if (selected.index === cellIdx) {
        // Clicking the same grid cell again returns it to player inventory
        const cell = grid[cellIdx];
        if (cell.item !== null) {
          onReturnSlot({ ...cell });
          setGrid((prev) => {
            const next = prev.map((s) => ({ ...s }));
            next[cellIdx] = emptySlot();
            return next;
          });
        }
        setSelected(null);
        return;
      }

      // Swap two crafting grid cells
      setGrid((prev) => {
        const next = prev.map((s) => ({ ...s }));
        const tmp = next[selected.index];
        next[selected.index] = next[cellIdx];
        next[cellIdx] = tmp;
        return next;
      });
      setSelected(null);
      return;
    }

    // Nothing selected: select filled grid cell (or return on double click)
    if (grid[cellIdx].item !== null) {
      setSelected({ kind: 'grid', index: cellIdx });
    }
  };

  const handleGridCellReturn = (cellIdx: number) => {
    const cell = grid[cellIdx];
    if (cell.item !== null && cell.count > 0) {
      onReturnSlot({ ...cell });
      setGrid((prev) => {
        const next = prev.map((s) => ({ ...s }));
        next[cellIdx] = emptySlot();
        return next;
      });
    }
    setSelected(null);
  };

  // Drag & Drop handlers
  const handleDragStartAddr = (e: React.DragEvent, addr: SlotAddress) => {
    e.dataTransfer.setData('application/json', JSON.stringify({ kind: 'addr', addr }));
  };

  const handleDragStartGrid = (e: React.DragEvent, index: number) => {
    e.dataTransfer.setData('application/json', JSON.stringify({ kind: 'grid', index }));
  };

  const handleDropOnAddr = (e: React.DragEvent, to: SlotAddress) => {
    e.preventDefault();
    try {
      const payload = JSON.parse(e.dataTransfer.getData('application/json')) as SelectionTarget;
      if (payload.kind === 'addr') {
        onMoveOrSwap(payload.addr, to, splitMode);
      } else if (payload.kind === 'grid') {
        handleGridCellReturn(payload.index);
      }
      setSelected(null);
    } catch {
      // Ignore
    }
  };

  const handleDropOnGrid = (e: React.DragEvent, cellIdx: number) => {
    e.preventDefault();
    try {
      const payload = JSON.parse(e.dataTransfer.getData('application/json')) as SelectionTarget;
      if (payload.kind === 'addr' && payload.addr.kind === 'player') {
        const src = inventory[payload.addr.index];
        if (src && src.item !== null) {
          placeOneInGridCell(src.item, cellIdx);
        }
      } else if (payload.kind === 'grid' && payload.index !== cellIdx) {
        setGrid((prev) => {
          const next = prev.map((s) => ({ ...s }));
          const tmp = next[payload.index];
          next[payload.index] = next[cellIdx];
          next[cellIdx] = tmp;
          return next;
        });
      }
      setSelected(null);
    } catch {
      // Ignore
    }
  };

  // Execute craft from the current grid
  const handleCraftOutput = () => {
    if (!matchedRecipe) return;
    const nextGrid = grid.map((s) => {
      if (s.item === null || s.count <= 0) return emptySlot();
      const rem = s.count - 1;
      return rem > 0 ? { ...s, count: rem } : emptySlot();
    });
    gridRef.current = nextGrid;
    setGrid(nextGrid);
    onCompleteCraft(
      matchedRecipe.output.item,
      matchedRecipe.output.count,
      matchedRecipe.xpReward ?? 2
    );
  };

  // One-click Recipe Book Fill Grid!
  const handleFillRecipe = (recipe: ShapedRecipe) => {
    // First return anything currently on the grid so player has all items available
    flushGridToPlayer();

    const nextGrid = Array.from({ length: gridLen }, () => emptySlot());
    let missingAny = false;

    for (let r = 0; r < recipe.pattern.length; r++) {
      const row = recipe.pattern[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === ' ') continue;
        const neededItem = recipe.key[ch];
        if (neededItem === undefined) continue;
        const taken = onTakeOneItem(neededItem);
        if (taken) {
          nextGrid[r * gridSize + c] = taken;
        } else {
          missingAny = true;
        }
      }
    }

    gridRef.current = nextGrid;
    setGrid(nextGrid);
    setSelected(null);

    if (missingAny) {
      // Partial fill stayed on grid so player can see what's missing or clear it
    }
  };

  const selectedPlayerIdx =
    selected?.kind === 'addr' && selected.addr.kind === 'player'
      ? selected.addr.index
      : selectedHotbar;
  const selectedPlayerSlot = inventory[selectedPlayerIdx];
  const selectedPlayerDef = getItemDef(selectedPlayerSlot?.item ?? null);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-2 sm:p-4">
      <div className="w-full max-w-5xl max-h-[94vh] bg-[#111822] border border-white/15 rounded-lg flex flex-col overflow-hidden">
        {/* Top Modal Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            {mode === 'crafting_table' ? (
              <Hammer className="w-4 h-4 text-emerald-400" />
            ) : (
              <Package className="w-4 h-4 text-emerald-400" />
            )}
            <h2 className="font-display text-sm sm:text-base font-bold text-white tracking-wide whitespace-nowrap">
              {mode === 'crafting_table'
                ? 'Crafting Table (3×3)'
                : creativeAllowed
                ? 'Creative Inventory'
                : 'Inventory & Crafting'}
            </h2>

            {/* Creative Mode Tab Switch (Strictly hidden in Survival Mode) */}
            {creativeAllowed && (
              <div className="flex items-center bg-[#0c121a] border border-white/12 rounded p-0.5 ml-1">
                <button
                  type="button"
                  onClick={() => setViewMode('creative')}
                  className={`px-2.5 py-1 rounded-xs text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                    effectiveViewMode === 'creative'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>All Items</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('survival')}
                  className={`px-2.5 py-1 rounded-xs text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    effectiveViewMode === 'survival'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Backpack & Craft
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {effectiveViewMode === 'survival' && (
              <button
                type="button"
                onClick={() => setSplitMode((v) => !v)}
                className={`h-8 px-2.5 rounded text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  splitMode
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-[#1a2433] text-slate-300 hover:bg-[#243247]'
                }`}
                title="Toggle split-half mode when moving stacks"
              >
                <Scissors className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Split Half</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              className="h-8 px-3 rounded bg-white/10 hover:bg-white/18 text-slate-100 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Main Modal Body */}
        {effectiveViewMode === 'survival' ? (
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-y-auto touch-pan-y lg:overflow-hidden">
            {/* Left/Center: Equipment + Crafting Grid + 36-Slot Inventory */}
            <div className="lg:col-span-7 p-3.5 sm:p-4 flex flex-col gap-3.5 border-b lg:border-b-0 lg:border-r border-white/10 lg:overflow-y-auto lg:touch-pan-y">
              {/* Top Row: Equipment Slots + Interactive 2x2 or 3x3 Crafting Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-[#0d131b] border border-white/10 rounded-md p-3">
                {/* Equipment Column */}
                <div className="sm:col-span-5 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Equipment
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono-num text-sky-300">
                      <Shield className="w-3 h-3" />
                      DEF {armorDefense}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 sm:grid-cols-3 gap-1.5">
                    {ARMOR_SLOTS.map((a) => {
                      const addr: SlotAddress = { kind: 'equipment', slot: a.key };
                      const isSel = selected?.kind === 'addr' && isSameAddr(selected.addr, addr);
                      return (
                        <SlotCell
                          key={a.key}
                          slot={equipment[a.key]}
                          label={a.label}
                          sizeClass="w-full aspect-square"
                          selected={isSel}
                          onClick={() => handleAddrClick(addr)}
                          onDoubleClick={() => onQuickTransfer(addr)}
                          onDragStart={(e) => handleDragStartAddr(e, addr)}
                          onDrop={(e) => handleDropOnAddr(e, addr)}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Crafting Grid + Output */}
                <div className="sm:col-span-7 flex flex-col gap-2 sm:border-l sm:border-white/10 sm:pl-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                      {gridSize}×{gridSize} Crafting Grid
                    </span>
                    {grid.some((s) => s.item !== null) && (
                      <button
                        type="button"
                        onClick={flushGridToPlayer}
                        className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Clear</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-center sm:justify-start gap-3">
                    <div
                      className={`grid gap-1.5 ${
                        gridSize === 3 ? 'grid-cols-3' : 'grid-cols-2'
                      }`}
                    >
                      {grid.map((cell, idx) => (
                        <SlotCell
                          key={idx}
                          slot={cell}
                          sizeClass={gridSize === 3 ? 'w-10 h-10 sm:w-11 sm:h-11' : 'w-12 h-12'}
                          selected={selected?.kind === 'grid' && selected.index === idx}
                          onClick={() => handleGridCellClick(idx)}
                          onDoubleClick={() => handleGridCellReturn(idx)}
                          onDragStart={(e) => handleDragStartGrid(e, idx)}
                          onDrop={(e) => handleDropOnGrid(e, idx)}
                        />
                      ))}
                    </div>

                    <ArrowRight className="w-5 h-5 text-slate-500 shrink-0" />

                    {/* Craft Result Button */}
                    <div className="flex flex-col items-center gap-1">
                      <button
                        type="button"
                        disabled={!matchedRecipe}
                        onClick={handleCraftOutput}
                        className={`relative w-14 h-14 rounded-sm flex items-center justify-center border-2 transition-colors ${
                          matchedRecipe
                            ? 'bg-emerald-500/20 border-emerald-400 hover:bg-emerald-500/30 cursor-pointer'
                            : 'bg-[#141c27] border-white/10 cursor-not-allowed'
                        }`}
                        title={
                          matchedRecipe
                            ? `Click to craft ${matchedRecipe.output.count}x ${matchedRecipe.name}`
                            : 'Place matching recipe pattern in grid'
                        }
                      >
                        {matchedRecipe ? (
                          <>
                            <img
                              src={getItemIconUrl(matchedRecipe.output.item) ?? ''}
                              alt={matchedRecipe.name}
                              className="w-9 h-9 pixelated"
                            />
                            {matchedRecipe.output.count > 1 && (
                              <span className="absolute bottom-0.5 right-1 font-mono-num text-[11px] font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,1)]">
                                {matchedRecipe.output.count}
                              </span>
                            )}
                          </>
                        ) : (
                          <Hammer className="w-5 h-5 text-slate-600" />
                        )}
                      </button>
                      <span className="text-[10px] font-semibold text-emerald-300 max-w-[84px] truncate text-center">
                        {matchedRecipe ? 'Click to Craft' : 'Output'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 27-Slot Backpack + 9-Slot Hotbar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Backpack & Hotbar
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Drag or tap-move · Double-click equips armour
                  </span>
                </div>

                {/* 27 Backpack slots */}
                <div className="grid grid-cols-9 gap-1.5">
                  {inventory.slice(9, 36).map((slot, idx) => {
                    const realIdx = idx + 9;
                    const addr: SlotAddress = { kind: 'player', index: realIdx };
                    const isSel = selected?.kind === 'addr' && isSameAddr(selected.addr, addr);
                    return (
                      <SlotCell
                        key={realIdx}
                        slot={slot}
                        sizeClass="w-full aspect-square"
                        selected={isSel}
                        onClick={() => handleAddrClick(addr)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          handleAddrClick(addr, true);
                        }}
                        onDoubleClick={() => onQuickTransfer(addr)}
                        onDragStart={(e) => handleDragStartAddr(e, addr)}
                        onDrop={(e) => handleDropOnAddr(e, addr)}
                      />
                    );
                  })}
                </div>

                {/* 9 Hotbar slots */}
                <div className="pt-1.5 border-t border-white/10 grid grid-cols-9 gap-1.5">
                  {inventory.slice(0, 9).map((slot, idx) => {
                    const addr: SlotAddress = { kind: 'player', index: idx };
                    const isSel = selected?.kind === 'addr' && isSameAddr(selected.addr, addr);
                    return (
                      <SlotCell
                        key={idx}
                        slot={slot}
                        highlight={idx === selectedHotbar}
                        sizeClass="w-full aspect-square"
                        selected={isSel}
                        onClick={() => handleAddrClick(addr)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          handleAddrClick(addr, true);
                        }}
                        onDoubleClick={() => onQuickTransfer(addr)}
                        onDragStart={(e) => handleDragStartAddr(e, addr)}
                        onDrop={(e) => handleDropOnAddr(e, addr)}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Panel: Searchable Recipe Book with One-Click Fill Grid */}
            <div className="lg:col-span-5 p-3.5 sm:p-4 flex flex-col min-h-[280px] lg:min-h-0 lg:overflow-hidden">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-emerald-400" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                    Recipe Book
                  </span>
                </div>
                <span className="text-[11px] text-slate-400">
                  {mode === 'crafting_table' ? '2×2 & 3×3 Recipes' : '2×2 Hand Recipes'}
                </span>
              </div>

              {/* Search Input */}
              <div className="relative mb-2">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={recipeQuery}
                  onChange={(e) => setRecipeQuery(e.target.value)}
                  placeholder="Search recipes..."
                  className="w-full pl-8 pr-3 py-1.5 rounded bg-[#0c121a] border border-white/12 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                />
              </div>

              {/* Category Filter Strip */}
              <div className="flex items-center gap-1 overflow-x-auto touch-pan-x pb-2 mb-2">
                {RECIPE_FILTERS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setRecipeCategory(cat)}
                    className={`px-2 py-1 rounded text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      recipeCategory === cat
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-[#182230] text-slate-300 hover:bg-[#223044]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Recipe List */}
              <div className="flex-1 overflow-y-auto touch-pan-y space-y-1.5 pr-1">
                {filteredRecipes.map((recipe) => {
                  const craftable = canCraftShapedRecipe(combinedForCheck, recipe);
                  const ingredients = getRecipeIngredients(recipe);
                  const outIcon = getItemIconUrl(recipe.output.item);
                  return (
                    <div
                      key={recipe.id}
                      className={`p-2 rounded border flex items-center justify-between gap-2 ${
                        craftable
                          ? 'bg-[#16202e] border-emerald-400/35'
                          : 'bg-[#121a24] border-white/8 opacity-80'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-sm bg-[#0c121a] border border-white/10 flex items-center justify-center shrink-0 relative">
                          {outIcon && <img src={outIcon} alt="" className="w-7 h-7 pixelated" />}
                          {recipe.output.count > 1 && (
                            <span className="absolute bottom-0 right-0.5 font-mono-num text-[10px] font-bold text-white">
                              {recipe.output.count}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {recipe.name}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            {ingredients.map((ing, i) => {
                              const have = countItemInInventory(combinedForCheck, ing.item);
                              const ingDef = getItemDef(ing.item);
                              return (
                                <span
                                  key={i}
                                  className={`text-[10px] font-mono-num ${
                                    have >= ing.count ? 'text-emerald-300' : 'text-rose-300'
                                  }`}
                                >
                                  {ing.count}× {ingDef?.name ?? String(ing.item)}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!craftable}
                        onClick={() => handleFillRecipe(recipe)}
                        className={`px-2.5 py-1.5 rounded text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                          craftable
                            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        Fill Grid
                      </button>
                    </div>
                  );
                })}

                {filteredRecipes.length === 0 && (
                  <div className="text-center text-xs text-slate-500 py-8">
                    No matching recipes for a {gridSize}×{gridSize} grid.
                    {gridSize === 2 && (
                      <div className="mt-1 text-slate-400">
                        Place and open a Crafting Table for 3×3 tools, armour, and machinery.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* CREATIVE CATALOGUE VIEW (All 13 Categories, Searchable, Functional Items) */
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden p-3.5 sm:p-4 gap-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={creativeQuery}
                  onChange={(e) => setCreativeQuery(e.target.value)}
                  placeholder="Search all 13 categories (blocks, crystal gear, potions, spawn eggs, glider...)"
                  className="w-full pl-9 pr-3 py-2 rounded bg-[#0c121a] border border-white/15 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>
              <span className="text-[11px] text-amber-300/90 whitespace-nowrap self-center">
                Tap any item to add directly to your inventory
              </span>
            </div>

            {/* 13 Category Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto touch-pan-x pb-1 shrink-0">
              <button
                type="button"
                onClick={() => setCreativeCategory('all')}
                className={`px-2.5 py-1.5 rounded text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  creativeCategory === 'all'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-[#182230] text-slate-300 hover:bg-[#233146]'
                }`}
              >
                All ({ALL_ITEMS.length})
              </button>
              {ITEM_CATEGORY_META.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCreativeCategory(cat.id)}
                  className={`px-2.5 py-1.5 rounded text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    creativeCategory === cat.id
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-[#182230] text-slate-300 hover:bg-[#233146]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Creative Item Grid */}
            <div className="flex-1 overflow-y-auto touch-pan-y grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 pr-1">
              {filteredCreativeItems.map((item) => {
                const iconUrl = getItemIconUrl(item.id);
                const giveCount = getCreativeStackCount(item.maxStack, Boolean(item.isBlock));
                return (
                  <button
                    key={String(item.id)}
                    type="button"
                    onClick={() => onGiveCreativeItem(item.id, giveCount)}
                    className={`p-2 rounded bg-[#151e2b] hover:bg-[#1e2c3f] border ${rarityBorderClass(
                      item.rarity
                    )} flex items-center gap-2.5 text-left transition-colors cursor-pointer`}
                  >
                    <div className="w-9 h-9 rounded-sm bg-[#0c121a] border border-white/10 flex items-center justify-center shrink-0">
                      {iconUrl && <img src={iconUrl} alt="" className="w-7 h-7 pixelated" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className={`text-xs font-semibold truncate ${rarityTextClass(item.rarity)}`}>
                        {item.name}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        ×{giveCount} · {item.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Quick Hotbar Strip & Clear Utility at Bottom of Creative Mode */}
            <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[11px] font-semibold text-slate-400 uppercase hidden sm:inline">
                Hotbar
              </span>
              <div className="grid grid-cols-9 gap-1.5 flex-1 max-w-xl">
                {inventory.slice(0, 9).map((slot, idx) => {
                  const addr: SlotAddress = { kind: 'player', index: idx };
                  return (
                    <SlotCell
                      key={idx}
                      slot={slot}
                      highlight={idx === selectedHotbar}
                      sizeClass="w-full aspect-square"
                      selected={selected?.kind === 'addr' && isSameAddr(selected.addr, addr)}
                      onClick={() => handleAddrClick(addr)}
                      onDoubleClick={() => onQuickTransfer(addr)}
                      onDragStart={(e) => handleDragStartAddr(e, addr)}
                      onDrop={(e) => handleDropOnAddr(e, addr)}
                    />
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  onClearCreativeHotbar();
                  setSelected(null);
                }}
                className="h-9 px-2.5 rounded bg-rose-950/75 hover:bg-rose-900/85 border border-rose-500/35 text-rose-200 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                title="Clear all 9 hotbar slots"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Clear Bar</span>
              </button>
            </div>
          </div>
        )}

        {/* Item Inspector & Action Footer */}
        <div className="px-4 py-2.5 bg-[#0c121a] border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {inspectedDef ? (
              <>
                <div className="w-8 h-8 rounded-sm bg-[#16202e] border border-white/10 flex items-center justify-center shrink-0">
                  <img
                    src={getItemIconUrl(inspectedDef.id) ?? ''}
                    alt=""
                    className="w-6 h-6 pixelated"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-xs font-bold ${rarityTextClass(inspectedDef.rarity)}`}>
                      {inspectedDef.name}
                    </span>
                    {inspectedDef.attackDamage && (
                      <span className="text-[10px] font-mono-num text-rose-300">
                        DMG {inspectedDef.attackDamage}
                      </span>
                    )}
                    {inspectedDef.armorDefense && (
                      <span className="text-[10px] font-mono-num text-sky-300">
                        DEF +{inspectedDef.armorDefense}
                      </span>
                    )}
                    {inspectedSlot?.maxDurability && (
                      <span className="text-[10px] font-mono-num text-emerald-300">
                        DUR {inspectedSlot.durability ?? inspectedSlot.maxDurability}/
                        {inspectedSlot.maxDurability}
                      </span>
                    )}
                    {inspectedDef.fuelSeconds && (
                      <span className="text-[10px] font-mono-num text-amber-300">
                        FUEL {inspectedDef.fuelSeconds}s
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate max-w-md">
                    {inspectedDef.description}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Compass className="w-4 h-4" />
                <span>Select any item slot to inspect stats, equip, consume, or drop</span>
              </div>
            )}
          </div>

          {/* Quick Actions for Selected Player Slot */}
          {selectedPlayerDef && selectedPlayerSlot?.item !== null && (
            <div className="flex items-center gap-1.5 shrink-0">
              {(selectedPlayerDef.foodHunger || selectedPlayerDef.potionEffect) && (
                <button
                  type="button"
                  onClick={() => onEatSlot(selectedPlayerIdx)}
                  className="h-8 px-2.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Utensils className="w-3.5 h-3.5" />
                  <span>{selectedPlayerDef.potionEffect ? 'Drink' : 'Eat'}</span>
                </button>
              )}
              {selectedPlayerDef.armorSlot && (
                <button
                  type="button"
                  onClick={() => {
                    onQuickTransfer({ kind: 'player', index: selectedPlayerIdx });
                    setSelected(null);
                  }}
                  className="h-8 px-2.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Equip</span>
                </button>
              )}
              {creativeAllowed ? (
                <button
                  type="button"
                  onClick={() => {
                    onClearCreativeSlot(selectedPlayerIdx);
                    setSelected(null);
                  }}
                  className="h-8 px-2.5 rounded bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear Slot</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onDropSlot(selectedPlayerIdx, false);
                    setSelected(null);
                  }}
                  className="h-8 px-2.5 rounded bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Drop</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
