import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Blocks,
  Cog,
  Compass,
  Gem,
  Grid2x2,
  Hammer,
  Lamp,
  Package,
  PawPrint,
  Pickaxe,
  RotateCcw,
  Scissors,
  Search,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Trees,
  Utensils,
  Wand2,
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

const CATEGORY_ICON_MAP: Record<ItemCategory | 'all', React.FC<{ className?: string }>> = {
  all: Grid2x2,
  building: Blocks,
  plants: Trees,
  minerals: Gem,
  tools: Pickaxe,
  weapons: Swords,
  armour: Shield,
  food: Utensils,
  machinery: Cog,
  transport: Compass,
  magic: Wand2,
  creature: PawPrint,
  decoration: Lamp,
  special: Sparkles,
};

const SHORT_CATEGORY_LABEL: Record<ItemCategory, string> = {
  building: 'Building',
  plants: 'Plants',
  minerals: 'Minerals',
  tools: 'Tools',
  weapons: 'Weapons',
  armour: 'Armour',
  food: 'Food',
  machinery: 'Machines',
  transport: 'Travel',
  magic: 'Potions',
  creature: 'Mobs',
  decoration: 'Decor',
  special: 'Special',
};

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
  const [lastCreativePicked, setLastCreativePicked] = useState<ItemId | null>(null);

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
      if (
        recipeCategory !== 'All' &&
        recipeCategory !== 'Craftable' &&
        r.category !== recipeCategory
      ) {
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

  // Active category counts for sidebar display
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: ALL_ITEMS.length };
    for (const item of ALL_ITEMS) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, []);

  // Helper to read slot currently inspected in bottom dock
  const inspectedSlot: InventorySlot | null = useMemo(() => {
    if (!selected) return inventory[selectedHotbar] ?? null;
    if (selected.kind === 'grid') return grid[selected.index] ?? null;
    if (selected.addr.kind === 'player') return inventory[selected.addr.index] ?? null;
    if (selected.addr.kind === 'equipment') return equipment[selected.addr.slot] ?? null;
    return null;
  }, [selected, inventory, equipment, grid, selectedHotbar]);

  const inspectedDef = useMemo(() => {
    if (effectiveViewMode === 'creative' && !selected && lastCreativePicked !== null) {
      return getItemDef(lastCreativePicked);
    }
    return getItemDef(inspectedSlot?.item ?? null);
  }, [effectiveViewMode, selected, lastCreativePicked, inspectedSlot]);

  // Move one item from player inventory into a crafting grid cell
  const placeOneInGridCell = (item: ItemId, cellIndex: number) => {
    const existing = grid[cellIndex];
    const def = getItemDef(item);
    const maxStack = def?.maxStack ?? 64;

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
        setLastCreativePicked(null);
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
        if (src.count <= 1) setSelected(null);
        return;
      }
    }

    if (selected?.kind === 'grid') {
      if (selected.index === cellIdx) {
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

  const handleFillRecipe = (recipe: ShapedRecipe) => {
    flushGridToPlayer();

    const nextGrid = Array.from({ length: gridLen }, () => emptySlot());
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
        }
      }
    }

    gridRef.current = nextGrid;
    setGrid(nextGrid);
    setSelected(null);
  };

  const handlePickCreativeItem = (itemId: ItemId, count: number) => {
    setLastCreativePicked(itemId);
    setSelected(null);
    onGiveCreativeItem(itemId, count);
  };

  const selectedPlayerIdx =
    selected?.kind === 'addr' && selected.addr.kind === 'player'
      ? selected.addr.index
      : selectedHotbar;
  const selectedPlayerSlot = inventory[selectedPlayerIdx];
  const selectedPlayerDef = getItemDef(selectedPlayerSlot?.item ?? null);

  const activeCategoryLabel =
    creativeCategory === 'all'
      ? 'All Items'
      : ITEM_CATEGORY_META.find((c) => c.id === creativeCategory)?.label ?? 'Items';

  const hotbarItemIds = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < 9; i++) {
      const s = inventory[i];
      if (s && s.item !== null && s.count > 0) set.add(String(s.item));
    }
    return set;
  }, [inventory]);

  return (
    <div
      className="fixed inset-0 z-40 w-[100dvw] h-[100dvh] bg-[#0e1318]/98 flex flex-col overflow-hidden select-none"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      {/* Compact Single-Row Top Bar (Bedrock-style full width) */}
      <header className="shrink-0 min-h-[42px] px-2.5 sm:px-4 py-1.5 bg-[#121a24] border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 shrink-0 min-w-0">
          {mode === 'crafting_table' ? (
            <Hammer className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : creativeAllowed && effectiveViewMode === 'creative' ? (
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <Package className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <h2 className="font-display text-sm sm:text-base font-bold text-white tracking-wide whitespace-nowrap truncate">
            {mode === 'crafting_table'
              ? 'Crafting Table'
              : creativeAllowed && effectiveViewMode === 'creative'
              ? 'Creative Inventory'
              : 'Inventory'}
          </h2>

          {/* Creative Mode Tab Switch (Strictly hidden in Survival Mode) */}
          {creativeAllowed && (
            <div className="flex items-center bg-[#0b1017] border border-white/12 rounded p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('creative')}
                className={`px-2 sm:px-2.5 py-1 rounded-xs text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveViewMode === 'creative'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Catalogue
              </button>
              <button
                type="button"
                onClick={() => setViewMode('survival')}
                className={`px-2 sm:px-2.5 py-1 rounded-xs text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveViewMode === 'survival'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Backpack
              </button>
            </div>
          )}
        </div>

        {/* Inline Creative Search Bar (saves an entire row on Android landscape!) */}
        {effectiveViewMode === 'creative' && (
          <div className="relative flex-1 max-w-md min-w-[110px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={creativeQuery}
              onChange={(e) => setCreativeQuery(e.target.value)}
              placeholder="Search items..."
              className="w-full h-8 pl-8 pr-7 rounded bg-[#0a0f16] border border-white/14 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
            {creativeQuery && (
              <button
                type="button"
                onClick={() => setCreativeQuery('')}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          {effectiveViewMode === 'survival' && (
            <button
              type="button"
              onClick={() => setSplitMode((v) => !v)}
              className={`h-8 px-2.5 rounded text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                splitMode
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-[#1a2433] text-slate-200 hover:bg-[#243247]'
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
            aria-label="Close Inventory"
            className="h-8 min-w-[36px] px-2.5 rounded bg-white/12 hover:bg-white/20 active:bg-white/28 text-white text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>
      </header>

      {/* Main Content Area — Maximizes usable space across full landscape screen */}
      {effectiveViewMode === 'creative' ? (
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
          {/* Bedrock-Style Category Tabs Rail (horizontal strip on portrait, vertical sidebar on landscape) */}
          <nav
            aria-label="Item Categories"
            className="shrink-0 bg-[#101720] border-b sm:border-b-0 sm:border-r border-white/10 flex flex-row sm:flex-col gap-0.5 p-1.5 overflow-x-auto sm:overflow-y-auto overscroll-contain touch-pan-x sm:touch-pan-y sm:w-[138px] md:w-[156px]"
          >
            {(() => {
              const AllIcon = CATEGORY_ICON_MAP.all;
              const active = creativeCategory === 'all';
              return (
                <button
                  type="button"
                  onClick={() => setCreativeCategory('all')}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 sm:py-1.5 rounded text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:bg-[#1a2433] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <AllIcon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">All</span>
                  </span>
                  <span
                    className={`hidden sm:inline font-mono-num text-[10px] ${
                      active ? 'text-slate-900/80' : 'text-slate-500'
                    }`}
                  >
                    {categoryCounts.all}
                  </span>
                </button>
              );
            })()}
            {ITEM_CATEGORY_META.map((cat) => {
              const Icon = CATEGORY_ICON_MAP[cat.id] ?? Blocks;
              const active = creativeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCreativeCategory(cat.id)}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 sm:py-1.5 rounded text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:bg-[#1a2433] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{SHORT_CATEGORY_LABEL[cat.id]}</span>
                  </span>
                  <span
                    className={`hidden sm:inline font-mono-num text-[10px] ${
                      active ? 'text-slate-900/80' : 'text-slate-500'
                    }`}
                  >
                    {categoryCounts[cat.id] ?? 0}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Right: Full-Height Scrollable Square Item Grid */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#0e1318]">
            <div className="shrink-0 px-3 py-1 border-b border-white/6 flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <div className="flex items-center gap-1.5 min-w-0 whitespace-nowrap truncate">
                <span className="font-semibold text-slate-200">{activeCategoryLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{filteredCreativeItems.length} items</span>
              </div>
              <span className="hidden sm:inline whitespace-nowrap shrink-0 text-slate-400">
                Tap an item to place it in your hotbar
              </span>
            </div>

            {filteredCreativeItems.length > 0 ? (
              <div
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-2 sm:p-2.5 grid content-start gap-1.5"
                style={{
                  gridTemplateColumns: 'repeat(auto-fill, minmax(clamp(50px, 7.2vw, 66px), 1fr))',
                }}
              >
                {filteredCreativeItems.map((item) => {
                  const iconUrl = getItemIconUrl(item.id);
                  const giveCount = getCreativeStackCount(item.maxStack, Boolean(item.isBlock));
                  const isActive = lastCreativePicked === item.id;
                  const inHotbar = hotbarItemIds.has(String(item.id));
                  return (
                    <button
                      key={String(item.id)}
                      type="button"
                      onClick={() => handlePickCreativeItem(item.id, giveCount)}
                      title={`${item.name} — ${item.description}`}
                      aria-label={`${item.name} (add ${giveCount})`}
                      className={`group relative aspect-square w-full rounded-sm flex items-center justify-center transition-colors cursor-pointer select-none ${
                        isActive
                          ? 'bg-amber-400/22 border-2 border-amber-400'
                          : inHotbar
                          ? `bg-[#1b2738] border ${rarityBorderClass(item.rarity)} ring-1 ring-inset ring-emerald-400/40 hover:bg-[#233246]`
                          : `bg-[#151e2b] border ${rarityBorderClass(item.rarity)} hover:bg-[#1f2d40] hover:border-white/40`
                      }`}
                    >
                      {iconUrl && (
                        <img
                          src={iconUrl}
                          alt={item.name}
                          className="w-[70%] h-[70%] object-contain pixelated pointer-events-none"
                        />
                      )}
                      {giveCount > 1 && (
                        <span className="absolute bottom-0.5 right-1 font-mono-num text-[10px] font-bold text-white/90 leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,1)]">
                          {giveCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center gap-2 p-6 text-center">
                <p className="text-sm text-slate-300">No items match "{creativeQuery}".</p>
                <button
                  type="button"
                  onClick={() => {
                    setCreativeQuery('');
                    setCreativeCategory('all');
                  }}
                  className="px-3 py-1.5 rounded bg-[#1a2433] hover:bg-[#25344a] text-xs font-semibold text-amber-300 cursor-pointer"
                >
                  Show All Items
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* SURVIVAL / BACKPACK & CRAFTING — Bedrock 2-Column Landscape Split (activates at sm: / 640px!) */
        <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-12 overflow-y-auto sm:overflow-hidden overscroll-contain touch-pan-y">
          {/* Left Panel (Bedrock order): Searchable Recipe Book */}
          <div className="sm:col-span-5 min-h-[240px] sm:min-h-0 flex flex-col p-2.5 sm:p-3 bg-[#101720] border-b sm:border-b-0 sm:border-r border-white/10 sm:overflow-hidden">
            <div className="shrink-0 flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 whitespace-nowrap">
                <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
                <span>Recipes</span>
              </div>
              <span className="text-[11px] text-slate-400 whitespace-nowrap">
                {mode === 'crafting_table' ? '2×2 & 3×3' : '2×2 Hand'}
              </span>
            </div>

            <div className="relative mb-1.5 shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={recipeQuery}
                onChange={(e) => setRecipeQuery(e.target.value)}
                placeholder="Search recipes..."
                className="w-full h-8 pl-8 pr-3 rounded bg-[#0a0f16] border border-white/12 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto overscroll-contain touch-pan-x pb-1.5 mb-1.5 shrink-0">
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

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y space-y-1 pr-0.5">
              {filteredRecipes.map((recipe) => {
                const craftable = canCraftShapedRecipe(combinedForCheck, recipe);
                const ingredients = getRecipeIngredients(recipe);
                const outIcon = getItemIconUrl(recipe.output.item);
                return (
                  <div
                    key={recipe.id}
                    className={`p-1.5 rounded border flex items-center justify-between gap-2 ${
                      craftable
                        ? 'bg-[#16202e] border-emerald-400/35'
                        : 'bg-[#121a24] border-white/8 opacity-80'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-sm bg-[#0c121a] border border-white/10 flex items-center justify-center shrink-0 relative">
                        {outIcon && (
                          <img src={outIcon} alt="" className="w-6 h-6 object-contain pixelated" />
                        )}
                        {recipe.output.count > 1 && (
                          <span className="absolute bottom-0 right-0.5 font-mono-num text-[9px] font-bold text-white leading-none">
                            {recipe.output.count}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {recipe.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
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
                      className={`px-2 py-1 rounded text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                        craftable
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      Fill
                    </button>
                  </div>
                );
              })}

              {filteredRecipes.length === 0 && (
                <div className="text-center text-xs text-slate-500 py-6">
                  No matching recipes for a {gridSize}×{gridSize} grid.
                  {gridSize === 2 && (
                    <div className="mt-1 text-slate-400">
                      Use a Crafting Table for 3×3 tools, armour, and machinery.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: Equipment + Crafting Grid + 27-Slot Backpack */}
          <div className="sm:col-span-7 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-2.5 sm:p-3 flex flex-col gap-2.5 bg-[#0e1318]">
            {/* Equipment + Crafting Row */}
            <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-3 bg-[#121a24] border border-white/10 rounded p-2.5">
              {/* Equipment Slots */}
              <div className="flex flex-col gap-1.5 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-300">Equipment</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono-num text-sky-300">
                    <Shield className="w-3 h-3" />
                    {armorDefense}
                  </span>
                </div>
                <div className="grid grid-cols-5 sm:grid-cols-3 gap-1">
                  {ARMOR_SLOTS.map((a) => {
                    const addr: SlotAddress = { kind: 'equipment', slot: a.key };
                    const isSel = selected?.kind === 'addr' && isSameAddr(selected.addr, addr);
                    return (
                      <SlotCell
                        key={a.key}
                        slot={equipment[a.key]}
                        label={a.label}
                        sizeClass="w-10 h-10 md:w-11 md:h-11"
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
              <div className="flex flex-col gap-1.5 min-w-0 flex-1 sm:border-l sm:border-white/10 sm:pl-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-emerald-300 whitespace-nowrap">
                    {gridSize}×{gridSize} Crafting
                  </span>
                  {grid.some((s) => s.item !== null) && (
                    <button
                      type="button"
                      onClick={flushGridToPlayer}
                      className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 sm:gap-3">
                  <div
                    className={`grid gap-1 ${gridSize === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}
                  >
                    {grid.map((cell, idx) => (
                      <SlotCell
                        key={idx}
                        slot={cell}
                        sizeClass={
                          gridSize === 3
                            ? 'w-9 h-9 md:w-11 md:h-11'
                            : 'w-11 h-11 md:w-12 md:h-12'
                        }
                        selected={selected?.kind === 'grid' && selected.index === idx}
                        onClick={() => handleGridCellClick(idx)}
                        onDoubleClick={() => handleGridCellReturn(idx)}
                        onDragStart={(e) => handleDragStartGrid(e, idx)}
                        onDrop={(e) => handleDropOnGrid(e, idx)}
                      />
                    ))}
                  </div>

                  <ArrowRight className="w-4 h-4 text-slate-500 shrink-0" />

                  <div className="flex flex-col items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={!matchedRecipe}
                      onClick={handleCraftOutput}
                      className={`relative w-12 h-12 md:w-14 md:h-14 rounded-sm flex items-center justify-center border-2 transition-colors ${
                        matchedRecipe
                          ? 'bg-emerald-500/20 border-emerald-400 hover:bg-emerald-500/30 cursor-pointer'
                          : 'bg-[#151e2b] border-white/10 cursor-not-allowed'
                      }`}
                      title={
                        matchedRecipe
                          ? `Craft ${matchedRecipe.output.count}x ${matchedRecipe.name}`
                          : 'Place matching recipe pattern in grid'
                      }
                    >
                      {matchedRecipe ? (
                        <>
                          <img
                            src={getItemIconUrl(matchedRecipe.output.item) ?? ''}
                            alt={matchedRecipe.name}
                            className="w-[74%] h-[74%] object-contain pixelated"
                          />
                          {matchedRecipe.output.count > 1 && (
                            <span className="absolute bottom-0 right-0.5 font-mono-num text-[10px] font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,1)]">
                              {matchedRecipe.output.count}
                            </span>
                          )}
                        </>
                      ) : (
                        <Hammer className="w-4 h-4 text-slate-600" />
                      )}
                    </button>
                    <span className="text-[10px] font-semibold text-emerald-300 whitespace-nowrap">
                      {matchedRecipe ? 'Craft' : 'Output'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 27-Slot Backpack Grid */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="font-semibold text-slate-300">Backpack</span>
                <span className="hidden sm:inline whitespace-nowrap">
                  Tap to move · Double-tap equips
                </span>
              </div>

              <div className="grid grid-cols-9 gap-1 sm:gap-1.5">
                {inventory.slice(9, 36).map((slot, idx) => {
                  const realIdx = idx + 9;
                  const addr: SlotAddress = { kind: 'player', index: realIdx };
                  const isSel = selected?.kind === 'addr' && isSameAddr(selected.addr, addr);
                  return (
                    <SlotCell
                      key={realIdx}
                      slot={slot}
                      sizeClass="w-full aspect-square max-h-[54px]"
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
        </div>
      )}

      {/* Docked Single-Row Hotbar + Selected Item Inspector & Quick Actions */}
      <footer className="shrink-0 px-2.5 sm:px-3 py-1.5 bg-[#121a24] border-t border-white/12 flex items-center justify-between gap-2">
        {/* Left: Compact Selected Item Inspector (visible on wide landscape/tablet/desktop) */}
        <div className="hidden md:flex items-center gap-2 min-w-0 flex-1 max-w-[270px]">
          {inspectedDef ? (
            <>
              <div className="w-8 h-8 rounded-sm bg-[#0b1017] border border-white/12 flex items-center justify-center shrink-0">
                <img
                  src={getItemIconUrl(inspectedDef.id) ?? ''}
                  alt=""
                  className="w-6 h-6 object-contain pixelated"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`text-xs font-bold truncate ${rarityTextClass(inspectedDef.rarity)}`}
                  >
                    {inspectedDef.name}
                  </span>
                  {inspectedDef.attackDamage && (
                    <span className="text-[10px] font-mono-num text-rose-300 shrink-0">
                      {inspectedDef.attackDamage} DMG
                    </span>
                  )}
                  {inspectedDef.armorDefense && (
                    <span className="text-[10px] font-mono-num text-sky-300 shrink-0">
                      +{inspectedDef.armorDefense} DEF
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {inspectedSlot?.maxDurability
                    ? `DUR ${inspectedSlot.durability ?? inspectedSlot.maxDurability}/${inspectedSlot.maxDurability} · `
                    : ''}
                  {inspectedDef.description}
                </div>
              </div>
            </>
          ) : (
            <span className="text-[11px] text-slate-500 truncate">
              Select a slot to inspect
            </span>
          )}
        </div>

        {/* Center: Always-Visible 9-Slot Hotbar (fixed compact square height for maximum grid space) */}
        <div className="min-w-0 overflow-x-auto overscroll-contain touch-pan-x mx-auto">
          <div className="flex items-center gap-1 w-max mx-auto">
            {inventory.slice(0, 9).map((slot, idx) => {
              const addr: SlotAddress = { kind: 'player', index: idx };
              const isSel = selected?.kind === 'addr' && isSameAddr(selected.addr, addr);
              return (
                <SlotCell
                  key={idx}
                  slot={slot}
                  highlight={idx === selectedHotbar}
                  sizeClass="w-[clamp(32px,4.9vw,46px)] h-[clamp(32px,4.9vw,46px)] shrink-0"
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

        {/* Right: Contextual Quick Actions */}
        <div className="flex items-center gap-1 shrink-0">
          {selectedPlayerDef && selectedPlayerSlot?.item !== null && (
            <>
              {(selectedPlayerDef.foodHunger || selectedPlayerDef.potionEffect) && (
                <button
                  type="button"
                  onClick={() => onEatSlot(selectedPlayerIdx)}
                  className="h-8 px-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  title={selectedPlayerDef.potionEffect ? 'Drink' : 'Eat'}
                >
                  <Utensils className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">
                    {selectedPlayerDef.potionEffect ? 'Drink' : 'Eat'}
                  </span>
                </button>
              )}
              {selectedPlayerDef.armorSlot && (
                <button
                  type="button"
                  onClick={() => {
                    onQuickTransfer({ kind: 'player', index: selectedPlayerIdx });
                    setSelected(null);
                  }}
                  className="h-8 px-2 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  title="Equip"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">Equip</span>
                </button>
              )}
              {creativeAllowed ? (
                <button
                  type="button"
                  onClick={() => {
                    onClearCreativeSlot(selectedPlayerIdx);
                    setSelected(null);
                  }}
                  className="h-8 px-2 rounded bg-rose-900/75 hover:bg-rose-800 border border-rose-500/35 text-rose-100 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  title="Clear selected slot"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">Clear</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onDropSlot(selectedPlayerIdx, false);
                    setSelected(null);
                  }}
                  className="h-8 px-2 rounded bg-rose-900/75 hover:bg-rose-800 border border-rose-500/35 text-rose-100 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  title="Drop selected item"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">Drop</span>
                </button>
              )}
            </>
          )}
          {creativeAllowed && effectiveViewMode === 'creative' && (
            <button
              type="button"
              onClick={() => {
                onClearCreativeHotbar();
                setSelected(null);
              }}
              className="h-8 px-2 rounded bg-[#1d2736] hover:bg-rose-900/80 border border-white/14 text-slate-200 hover:text-rose-100 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              title="Clear all 9 hotbar slots"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Clear Bar</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );
};
