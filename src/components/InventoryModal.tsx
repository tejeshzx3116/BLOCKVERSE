import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  Blocks,
  Cog,
  Compass,
  Grid2x2,
  Hammer,
  Lamp,
  Package,
  RotateCcw,
  Scissors,
  Search,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Trees,
  Utensils,
  X,
} from 'lucide-react';
import { ALL_ITEMS, getItemDef } from '../game/blocks';
import {
  canCraftShapedRecipe,
  countItemInInventory,
  getRecipeIngredients,
  matchCraftingGrid,
  SHAPED_RECIPES,
} from '../game/crafting';
import {
  CREATIVE_TABS,
  CreativeTabId,
  getCreativeTabForItem,
  getOffhandRoleLabel,
  isSupportedOffhandItem,
  matchesCreativeFilter,
} from '../game/creativeCategories';
import { SlotAddress } from '../game/engine';
import { canAccessCreativeCatalogue, getCreativeStackCount } from '../game/gameModeRules';
import { emptySlot } from '../game/storage';
import { getItemIconUrl } from '../game/textures';
import {
  ArmorSlotType,
  EquipmentState,
  GameMode,
  InventorySlot,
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
  onGiveCreativeItemToSlot: (item: ItemId, slotIdx: number, count?: number) => void;
  onClearCreativeSlot: (slotIdx: number) => void;
  onClearCreativeRow: (rowIndex: number) => void;
  onClearCreativeHotbar: () => void;
  onSwapOffhand: (slotIdx: number) => void;
  onClose: () => void;
}

type SelectionTarget =
  | { kind: 'addr'; addr: SlotAddress }
  | { kind: 'grid'; index: number };

type DragPayload =
  | { kind: 'addr'; addr: SlotAddress; item: ItemId; count: number }
  | { kind: 'grid'; index: number; item: ItemId; count: number }
  | { kind: 'creative'; item: ItemId; count: number };

const ARMOR_COLUMN: Array<{ key: ArmorSlotType; label: string }> = [
  { key: 'helmet', label: 'Helmet' },
  { key: 'chestplate', label: 'Chest' },
  { key: 'leggings', label: 'Legs' },
  { key: 'boots', label: 'Boots' },
];

const HAND_COLUMN: Array<{ key: ArmorSlotType; label: string }> = [
  { key: 'shield', label: 'Shield' },
  { key: 'offhand', label: 'Off-hand' },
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

const TAB_ICON_MAP: Record<CreativeTabId, React.FC<{ className?: string }>> = {
  all: Grid2x2,
  building_blocks: Blocks,
  nature: Trees,
  equipment: Shield,
  weapons: Swords,
  food: Utensils,
  transportation: Compass,
  redstone: Cog,
  decoration: Lamp,
  search: Search,
};

function isSameAddr(a: SlotAddress, b: SlotAddress): boolean {
  if (a.kind !== b.kind) return false;
  if ('index' in a && 'index' in b) return a.index === b.index;
  if ('slot' in a && 'slot' in b) return a.slot === b.slot;
  return false;
}

function serializeSlotKey(target: SelectionTarget): string {
  if (target.kind === 'grid') return `grid:${target.index}`;
  if (target.addr.kind === 'player') return `player:${target.addr.index}`;
  if (target.addr.kind === 'equipment') return `equip:${target.addr.slot}`;
  return '';
}

function parseSlotKey(key: string): SelectionTarget | null {
  if (!key) return null;
  if (key.startsWith('grid:')) {
    const idx = Number(key.slice(5));
    return Number.isFinite(idx) ? { kind: 'grid', index: idx } : null;
  }
  if (key.startsWith('player:')) {
    const idx = Number(key.slice(7));
    return Number.isFinite(idx) ? { kind: 'addr', addr: { kind: 'player', index: idx } } : null;
  }
  if (key.startsWith('equip:')) {
    const slot = key.slice(6) as ArmorSlotType;
    if (
      slot === 'helmet' ||
      slot === 'chestplate' ||
      slot === 'leggings' ||
      slot === 'boots' ||
      slot === 'shield' ||
      slot === 'offhand'
    ) {
      return { kind: 'addr', addr: { kind: 'equipment', slot } };
    }
  }
  return null;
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
  onGiveCreativeItemToSlot,
  onClearCreativeSlot,
  onClearCreativeRow,
  onClearCreativeHotbar,
  onSwapOffhand,
  onClose,
}) => {
  const gridSize: 2 | 3 = mode === 'crafting_table' ? 3 : 2;
  const gridLen = gridSize * gridSize;
  const creativeAllowed = canAccessCreativeCatalogue(gameMode);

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

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [selected, setSelected] = useState<SelectionTarget | null>(null);
  const [splitMode, setSplitMode] = useState(false);

  // Recipe book filters
  const [recipeCategory, setRecipeCategory] = useState<
    ShapedRecipe['category'] | 'All' | 'Craftable'
  >('All');
  const [recipeQuery, setRecipeQuery] = useState('');

  // Creative catalogue filters
  const [creativeTab, setCreativeTab] = useState<CreativeTabId>('all');
  const [creativeQuery, setCreativeQuery] = useState('');
  const [lastCreativePicked, setLastCreativePicked] = useState<ItemId | null>(null);

  // Touch + Mouse unified pointer drag state (reliable on Android WebView!)
  const pendingDragRef = useRef<{
    payload: DragPayload;
    startX: number;
    startY: number;
    pointerId: number;
    dragging: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const [activeDrag, setActiveDrag] = useState<{
    payload: DragPayload;
    x: number;
    y: number;
  } | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string>('');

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

  // Move one item from player inventory into a crafting grid cell
  const placeOneInGridCell = (item: ItemId, cellIndex: number) => {
    const existing = gridRef.current[cellIndex];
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

  const handleGridCellReturn = (cellIdx: number) => {
    const cell = gridRef.current[cellIdx];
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

  // Unified pointer drop resolver (works identically on Android touch & desktop mouse)
  const finishPointerDropRef = useRef<(payload: DragPayload, targetKey: string) => void>(() => {});
  finishPointerDropRef.current = (payload: DragPayload, targetKey: string) => {
    const target = parseSlotKey(targetKey);
    if (!target) return;

    if (payload.kind === 'creative') {
      if (target.kind === 'addr' && target.addr.kind === 'player') {
        onGiveCreativeItemToSlot(payload.item, target.addr.index, payload.count);
        setLastCreativePicked(payload.item);
        setSelected(null);
      } else if (
        target.kind === 'addr' &&
        target.addr.kind === 'equipment' &&
        target.addr.slot === 'offhand' &&
        isSupportedOffhandItem(payload.item)
      ) {
        // Place directly in selected empty/current hotbar slot and swap cleanly to offhand
        onGiveCreativeItemToSlot(payload.item, selectedHotbar, payload.count);
        onSwapOffhand(selectedHotbar);
        setSelected(null);
      }
      return;
    }

    if (target.kind === 'addr') {
      if (payload.kind === 'addr') {
        if (!isSameAddr(payload.addr, target.addr)) {
          onMoveOrSwap(payload.addr, target.addr, splitMode);
        }
      } else if (payload.kind === 'grid') {
        handleGridCellReturn(payload.index);
      }
      setSelected(null);
      return;
    }

    if (target.kind === 'grid') {
      if (payload.kind === 'addr' && payload.addr.kind === 'player') {
        const src = inventory[payload.addr.index];
        if (src && src.item !== null) {
          placeOneInGridCell(src.item, target.index);
        }
      } else if (payload.kind === 'grid' && payload.index !== target.index) {
        setGrid((prev) => {
          const next = prev.map((s) => ({ ...s }));
          const tmp = next[payload.index];
          next[payload.index] = next[target.index];
          next[target.index] = tmp;
          return next;
        });
      }
      setSelected(null);
    }
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const pending = pendingDragRef.current;
      if (!pending || pending.pointerId !== e.pointerId) return;
      const dist = Math.hypot(e.clientX - pending.startX, e.clientY - pending.startY);
      if (!pending.dragging && dist > 8) {
        pending.dragging = true;
        suppressClickRef.current = true;
      }
      if (pending.dragging) {
        setActiveDrag({ payload: pending.payload, x: e.clientX, y: e.clientY });
        const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
        const slotEl = el?.closest?.('[data-slot-key]') as HTMLElement | null;
        setDragOverKey(slotEl?.dataset?.slotKey ?? '');
      }
    };

    const onUp = (e: PointerEvent) => {
      const pending = pendingDragRef.current;
      if (!pending || pending.pointerId !== e.pointerId) return;
      pendingDragRef.current = null;
      if (pending.dragging) {
        const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
        const slotEl = el?.closest?.('[data-slot-key]') as HTMLElement | null;
        const key = slotEl?.dataset?.slotKey ?? '';
        if (key) {
          finishPointerDropRef.current(pending.payload, key);
        }
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 60);
      }
      setActiveDrag(null);
      setDragOverKey('');
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  const beginPointerDrag = (e: React.PointerEvent, payload: DragPayload) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pendingDragRef.current = {
      payload,
      startX: e.clientX,
      startY: e.clientY,
      pointerId: e.pointerId,
      dragging: false,
    };
  };

  // Live crafting grid match
  const matchedRecipe = useMemo(() => matchCraftingGrid(grid, gridSize), [grid, gridSize]);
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

  const filteredCreativeItems = useMemo(
    () => ALL_ITEMS.filter((item) => matchesCreativeFilter(item, creativeTab, creativeQuery)),
    [creativeTab, creativeQuery]
  );

  const tabCounts = useMemo(() => {
    const counts: Record<CreativeTabId, number> = {
      all: ALL_ITEMS.length,
      building_blocks: 0,
      nature: 0,
      equipment: 0,
      weapons: 0,
      food: 0,
      transportation: 0,
      redstone: 0,
      decoration: 0,
      search: ALL_ITEMS.length,
    };
    for (const item of ALL_ITEMS) {
      counts[getCreativeTabForItem(item)] += 1;
    }
    return counts;
  }, []);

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

  // Tap-to-swap / select handler for player & equipment slots
  const handleAddrClick = (addr: SlotAddress, isRightClick = false) => {
    if (suppressClickRef.current) return;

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

  const handleGridCellClick = (cellIdx: number) => {
    if (suppressClickRef.current) return;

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
        handleGridCellReturn(cellIdx);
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
    if (suppressClickRef.current) return;
    setLastCreativePicked(itemId);
    // If a player inventory slot is explicitly selected, replace that slot cleanly!
    if (selected?.kind === 'addr' && selected.addr.kind === 'player') {
      onGiveCreativeItemToSlot(itemId, selected.addr.index, count);
      setSelected(null);
      return;
    }
    setSelected(null);
    onGiveCreativeItem(itemId, count);
  };

  const selectedPlayerIdx =
    selected?.kind === 'addr' && selected.addr.kind === 'player'
      ? selected.addr.index
      : selectedHotbar;
  const selectedPlayerSlot = inventory[selectedPlayerIdx];
  const selectedPlayerDef = getItemDef(selectedPlayerSlot?.item ?? null);
  const canSwapToOffhand =
    selectedPlayerSlot?.item !== null && isSupportedOffhandItem(selectedPlayerSlot?.item);

  const activeTabLabel =
    CREATIVE_TABS.find((t) => t.id === creativeTab)?.label ?? 'All Items';

  const hotbarItemIds = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < 9; i++) {
      const s = inventory[i];
      if (s && s.item !== null && s.count > 0) set.add(String(s.item));
    }
    return set;
  }, [inventory]);

  const activeDragIcon = activeDrag ? getItemIconUrl(activeDrag.payload.item) : null;

  const renderBackpackRows = (allowClearRow: boolean) => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
        <span className="font-semibold text-slate-200">Main Inventory</span>
        <span className="hidden sm:inline whitespace-nowrap">
          Drag or tap to swap · Double-tap equips
        </span>
      </div>

      {[1, 2, 3].map((rowIndex) => {
        const start = rowIndex * 9;
        const rowSlots = inventory.slice(start, start + 9);
        const rowHasItems = rowSlots.some((s) => s.item !== null && s.count > 0);
        return (
          <div key={rowIndex} className="flex items-center gap-1.5">
            <div className="grid grid-cols-9 gap-1 sm:gap-1.5 flex-1 min-w-0">
              {rowSlots.map((slot, colIdx) => {
                const realIdx = start + colIdx;
                const addr: SlotAddress = { kind: 'player', index: realIdx };
                const targetKey = serializeSlotKey({ kind: 'addr', addr });
                const isSel = selected?.kind === 'addr' && isSameAddr(selected.addr, addr);
                return (
                  <SlotCell
                    key={realIdx}
                    slot={slot}
                    dataSlotKey={targetKey}
                    dragOver={dragOverKey === targetKey}
                    sizeClass="w-full aspect-square max-h-[52px]"
                    selected={isSel}
                    onClick={() => handleAddrClick(addr)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      handleAddrClick(addr, true);
                    }}
                    onDoubleClick={() => onQuickTransfer(addr)}
                    onPointerDown={
                      slot.item
                        ? (e) =>
                            beginPointerDrag(e, {
                              kind: 'addr',
                              addr,
                              item: slot.item!,
                              count: slot.count,
                            })
                        : undefined
                    }
                  />
                );
              })}
            </div>

            {allowClearRow && (
              <button
                type="button"
                disabled={!rowHasItems}
                onClick={() => {
                  onClearCreativeRow(rowIndex);
                  setSelected(null);
                }}
                aria-label={`Clear row ${rowIndex}`}
                title={`Clear row ${rowIndex}`}
                className={`h-9 min-w-[36px] px-1.5 rounded flex items-center justify-center shrink-0 transition-colors ${
                  rowHasItems
                    ? 'bg-[#1a2433] hover:bg-rose-900/80 border border-white/12 text-slate-300 hover:text-rose-100 cursor-pointer'
                    : 'bg-[#121a24] border border-white/6 text-slate-600 cursor-not-allowed'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );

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
      {/* Compact Single-Row Top Bar */}
      <header className="shrink-0 min-h-[44px] px-2.5 sm:px-4 py-1.5 bg-[#121a24] border-b border-white/10 flex items-center justify-between gap-2">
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

          {creativeAllowed && (
            <div className="flex items-center bg-[#0b1017] border border-white/12 rounded p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('creative')}
                className={`px-2.5 py-1 rounded-xs text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer touch-manipulation ${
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
                className={`px-2.5 py-1 rounded-xs text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer touch-manipulation ${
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

        {/* Inline Creative Search Bar */}
        {effectiveViewMode === 'creative' && (
          <div className="relative flex-1 max-w-md min-w-[115px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={creativeQuery}
              onChange={(e) => setCreativeQuery(e.target.value)}
              placeholder="Search items, tools, ores..."
              className="w-full h-9 pl-8 pr-7 rounded bg-[#0a0f16] border border-white/14 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
            {creativeQuery && (
              <button
                type="button"
                onClick={() => setCreativeQuery('')}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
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
              className={`h-9 px-2.5 rounded text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer touch-manipulation ${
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
            className="h-9 min-w-[40px] px-2.5 rounded bg-white/12 hover:bg-white/20 active:bg-white/28 text-white text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap shrink-0 cursor-pointer touch-manipulation"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      {effectiveViewMode === 'creative' ? (
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
          {/* Category Tabs Rail */}
          <nav
            aria-label="Creative Item Categories"
            className="shrink-0 bg-[#101720] border-b sm:border-b-0 sm:border-r border-white/10 flex flex-row sm:flex-col gap-0.5 p-1.5 overflow-x-auto sm:overflow-y-auto overscroll-contain touch-pan-x sm:touch-pan-y sm:w-[152px] md:w-[172px]"
          >
            {CREATIVE_TABS.map((tab) => {
              const Icon = TAB_ICON_MAP[tab.id];
              const active = creativeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setCreativeTab(tab.id);
                    if (tab.id === 'search') {
                      window.setTimeout(() => searchInputRef.current?.focus(), 20);
                    }
                  }}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 sm:py-2 rounded text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer touch-manipulation ${
                    active
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:bg-[#1a2433] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tab.shortLabel}</span>
                  </span>
                  {tab.id !== 'search' && (
                    <span
                      className={`hidden sm:inline font-mono-num text-[10px] ${
                        active ? 'text-slate-900/80' : 'text-slate-500'
                      }`}
                    >
                      {tabCounts[tab.id]}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Creative Item Grid */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#0e1318]">
            <div className="shrink-0 px-3 py-1.5 border-b border-white/6 flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <div className="flex items-center gap-1.5 min-w-0 whitespace-nowrap truncate">
                <span className="font-semibold text-slate-200">{activeTabLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{filteredCreativeItems.length} items</span>
              </div>
              <span className="hidden sm:inline whitespace-nowrap shrink-0 text-slate-400">
                {selected?.kind === 'addr' && selected.addr.kind === 'player'
                  ? 'Tap any item to replace selected slot'
                  : 'Drag onto a slot or tap to add'}
              </span>
            </div>

            {filteredCreativeItems.length > 0 ? (
              <div
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-2 sm:p-2.5 grid content-start gap-1.5"
                style={{
                  gridTemplateColumns: 'repeat(auto-fill, minmax(clamp(50px, 7vw, 66px), 1fr))',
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
                      onPointerDown={(e) =>
                        beginPointerDrag(e, {
                          kind: 'creative',
                          item: item.id,
                          count: giveCount,
                        })
                      }
                      onClick={() => handlePickCreativeItem(item.id, giveCount)}
                      title={`${item.name} — ${item.description}`}
                      aria-label={`${item.name} (add ${giveCount})`}
                      className={`group relative aspect-square w-full rounded-sm flex items-center justify-center transition-colors duration-100 cursor-pointer select-none touch-manipulation ${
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
                    setCreativeTab('all');
                  }}
                  className="px-3.5 py-2 rounded bg-[#1a2433] hover:bg-[#25344a] text-xs font-semibold text-amber-300 cursor-pointer"
                >
                  Show All Items
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* SURVIVAL / BACKPACK & CRAFTING — Landscape 2-Column Split */
        <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-12 overflow-y-auto sm:overflow-hidden overscroll-contain touch-pan-y">
          {/* Left Panel: Searchable Recipe Book */}
          <div className="sm:col-span-5 min-h-[220px] sm:min-h-0 flex flex-col p-2.5 sm:p-3 bg-[#101720] border-b sm:border-b-0 sm:border-r border-white/10 sm:overflow-hidden">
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
                className="w-full h-9 pl-8 pr-3 rounded bg-[#0a0f16] border border-white/12 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto overscroll-contain touch-pan-x pb-1.5 mb-1.5 shrink-0">
              {RECIPE_FILTERS.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setRecipeCategory(cat)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer touch-manipulation ${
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
                      className={`px-2.5 py-1.5 rounded text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors touch-manipulation ${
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

          {/* Right Panel: Familiar Equipment + Crafting + Main Inventory Rows */}
          <div className="sm:col-span-7 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-2.5 sm:p-3 flex flex-col gap-3 bg-[#0e1318]">
            <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-3 bg-[#121a24] border border-white/10 rounded p-2.5">
              {/* Equipment Silhouette: 4 Armor Slots + Shield & Off-hand Column */}
              <div className="flex flex-col gap-1.5 shrink-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-semibold text-slate-200">Equipment</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono-num text-sky-300">
                    <Shield className="w-3 h-3" />
                    {armorDefense}
                  </span>
                </div>

                <div className="flex items-start gap-2">
                  {/* Helmet / Chestplate / Leggings / Boots */}
                  <div className="grid grid-cols-2 sm:grid-cols-1 gap-1">
                    {ARMOR_COLUMN.map((a) => {
                      const addr: SlotAddress = { kind: 'equipment', slot: a.key };
                      const targetKey = serializeSlotKey({ kind: 'addr', addr });
                      const slot = equipment[a.key];
                      const isSel = selected?.kind === 'addr' && isSameAddr(selected.addr, addr);
                      return (
                        <SlotCell
                          key={a.key}
                          slot={slot}
                          label={a.label}
                          dataSlotKey={targetKey}
                          dragOver={dragOverKey === targetKey}
                          sizeClass="w-10 h-10 md:w-11 md:h-11"
                          selected={isSel}
                          onClick={() => handleAddrClick(addr)}
                          onDoubleClick={() => onQuickTransfer(addr)}
                          onPointerDown={
                            slot.item
                              ? (e) =>
                                  beginPointerDrag(e, {
                                    kind: 'addr',
                                    addr,
                                    item: slot.item!,
                                    count: slot.count,
                                  })
                              : undefined
                          }
                        />
                      );
                    })}
                  </div>

                  {/* Shield & Off-hand Column */}
                  <div className="flex flex-col gap-1.5 pt-0 sm:pt-1">
                    {HAND_COLUMN.map((a) => {
                      const addr: SlotAddress = { kind: 'equipment', slot: a.key };
                      const targetKey = serializeSlotKey({ kind: 'addr', addr });
                      const slot = equipment[a.key];
                      const isSel = selected?.kind === 'addr' && isSameAddr(selected.addr, addr);
                      const isOffhand = a.key === 'offhand';
                      return (
                        <div key={a.key} className="flex items-center gap-1.5">
                          <SlotCell
                            slot={slot}
                            label={a.label}
                            dataSlotKey={targetKey}
                            dragOver={dragOverKey === targetKey}
                            highlight={isOffhand && Boolean(slot.item)}
                            sizeClass="w-10 h-10 md:w-11 md:h-11"
                            selected={isSel}
                            onClick={() => handleAddrClick(addr)}
                            onDoubleClick={() => onQuickTransfer(addr)}
                            onPointerDown={
                              slot.item
                                ? (e) =>
                                    beginPointerDrag(e, {
                                      kind: 'addr',
                                      addr,
                                      item: slot.item!,
                                      count: slot.count,
                                    })
                                : undefined
                            }
                          />
                          <div className="hidden lg:flex flex-col min-w-0 leading-tight">
                            <span className="text-[10px] font-semibold text-slate-300">
                              {a.label}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              {isOffhand
                                ? getOffhandRoleLabel(slot.item)
                                : slot.item
                                ? 'Equipped'
                                : 'Empty'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                    <div className="text-[10px] text-slate-400 leading-tight max-w-[100px] sm:max-w-[116px]">
                      Off-hand holds Shields, Torches, Lanterns &amp; Totems
                    </div>
                  </div>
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
                    {grid.map((cell, idx) => {
                      const targetKey = serializeSlotKey({ kind: 'grid', index: idx });
                      return (
                        <SlotCell
                          key={idx}
                          slot={cell}
                          dataSlotKey={targetKey}
                          dragOver={dragOverKey === targetKey}
                          sizeClass={
                            gridSize === 3
                              ? 'w-10 h-10 md:w-11 md:h-11'
                              : 'w-11 h-11 md:w-12 md:h-12'
                          }
                          selected={selected?.kind === 'grid' && selected.index === idx}
                          onClick={() => handleGridCellClick(idx)}
                          onDoubleClick={() => handleGridCellReturn(idx)}
                          onPointerDown={
                            cell.item
                              ? (e) =>
                                  beginPointerDrag(e, {
                                    kind: 'grid',
                                    index: idx,
                                    item: cell.item!,
                                    count: cell.count,
                                  })
                              : undefined
                          }
                        />
                      );
                    })}
                  </div>

                  <ArrowRight className="w-4 h-4 text-slate-500 shrink-0" />

                  <div className="flex flex-col items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={!matchedRecipe}
                      onClick={handleCraftOutput}
                      className={`relative w-12 h-12 md:w-14 md:h-14 rounded-sm flex items-center justify-center border-2 transition-colors touch-manipulation ${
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

            {renderBackpackRows(creativeAllowed)}
          </div>
        </div>
      )}

      {/* Docked Hotbar + Item Inspector + Quick Actions */}
      <footer className="shrink-0 px-2.5 sm:px-3 py-1.5 bg-[#121a24] border-t border-white/12 flex items-center justify-between gap-2">
        {/* Left: Compact Inspector */}
        <div className="hidden md:flex items-center gap-2 min-w-0 flex-1 max-w-[260px]">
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
                    {inspectedSlot?.customName ?? inspectedDef.name}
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
              Tap or drag any slot
            </span>
          )}
        </div>

        {/* Center: Always-Visible 9-Slot Hotbar */}
        <div className="min-w-0 overflow-x-auto overscroll-contain touch-pan-x mx-auto">
          <div className="flex items-center gap-1 w-max mx-auto">
            {inventory.slice(0, 9).map((slot, idx) => {
              const addr: SlotAddress = { kind: 'player', index: idx };
              const targetKey = serializeSlotKey({ kind: 'addr', addr });
              const isSel = selected?.kind === 'addr' && isSameAddr(selected.addr, addr);
              return (
                <SlotCell
                  key={idx}
                  slot={slot}
                  dataSlotKey={targetKey}
                  dragOver={dragOverKey === targetKey}
                  highlight={idx === selectedHotbar}
                  sizeClass="w-[clamp(34px,4.9vw,46px)] h-[clamp(34px,4.9vw,46px)] shrink-0"
                  selected={isSel}
                  onClick={() => handleAddrClick(addr)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    handleAddrClick(addr, true);
                  }}
                  onDoubleClick={() => onQuickTransfer(addr)}
                  onPointerDown={
                    slot.item
                      ? (e) =>
                          beginPointerDrag(e, {
                            kind: 'addr',
                            addr,
                            item: slot.item!,
                            count: slot.count,
                          })
                      : undefined
                  }
                />
              );
            })}
          </div>
        </div>

        {/* Right: Quick Actions */}
        <div className="flex items-center gap-1 shrink-0">
          {selectedPlayerDef && selectedPlayerSlot?.item !== null && (
            <>
              {(selectedPlayerDef.foodHunger || selectedPlayerDef.potionEffect) && (
                <button
                  type="button"
                  onClick={() => onEatSlot(selectedPlayerIdx)}
                  className="h-9 px-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer touch-manipulation"
                  title={selectedPlayerDef.potionEffect ? 'Drink' : 'Eat'}
                >
                  <Utensils className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">
                    {selectedPlayerDef.potionEffect ? 'Drink' : 'Eat'}
                  </span>
                </button>
              )}
              {canSwapToOffhand && (
                <button
                  type="button"
                  onClick={() => {
                    onSwapOffhand(selectedPlayerIdx);
                    setSelected(null);
                  }}
                  className="h-9 px-2 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer touch-manipulation"
                  title="Equip in Off-hand"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">Off-hand</span>
                </button>
              )}
              {selectedPlayerDef.armorSlot && (
                <button
                  type="button"
                  onClick={() => {
                    onQuickTransfer({ kind: 'player', index: selectedPlayerIdx });
                    setSelected(null);
                  }}
                  className="h-9 px-2 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer touch-manipulation"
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
                  className="h-9 px-2 rounded bg-rose-900/75 hover:bg-rose-800 border border-rose-500/35 text-rose-100 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer touch-manipulation"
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
                  className="h-9 px-2 rounded bg-rose-900/75 hover:bg-rose-800 border border-rose-500/35 text-rose-100 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer touch-manipulation"
                  title="Drop selected item"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">Drop</span>
                </button>
              )}
            </>
          )}
          {creativeAllowed && (
            <button
              type="button"
              onClick={() => {
                onClearCreativeHotbar();
                setSelected(null);
              }}
              className="h-9 px-2 rounded bg-[#1d2736] hover:bg-rose-900/80 border border-white/14 text-slate-200 hover:text-rose-100 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer touch-manipulation"
              title="Clear entire hotbar row"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Clear Row</span>
            </button>
          )}
        </div>
      </footer>

      {/* GPU-Composited Floating Touch/Mouse Drag Ghost */}
      {activeDrag && (
        <div
          className="fixed top-0 left-0 z-50 w-12 h-12 rounded-sm bg-[#121a24]/92 border-2 border-amber-300 flex items-center justify-center pointer-events-none shadow-lg"
          style={{
            transform: `translate3d(${activeDrag.x - 24}px, ${activeDrag.y - 24}px, 0)`,
          }}
        >
          {activeDragIcon && (
            <img
              src={activeDragIcon}
              alt=""
              className="w-9 h-9 object-contain pixelated"
            />
          )}
          {activeDrag.payload.count > 1 && (
            <span className="absolute bottom-0.5 right-1 font-mono-num text-[10px] font-bold text-white leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,1)]">
              {activeDrag.payload.count}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
