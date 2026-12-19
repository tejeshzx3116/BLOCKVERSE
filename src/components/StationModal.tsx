import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  Droplets,
  Flame,
  Hammer,
  Lock,
  Play,
  Scissors,
  Sparkles,
  Unlock,
  X,
  Zap,
} from 'lucide-react';
import { getItemDef } from '../game/blocks';
import { matchCraftingGrid } from '../game/crafting';
import {
  computeAnvilResult,
  computeGrindstoneResult,
  formatEnchantment,
  generateEnchantOffers,
} from '../game/enchantments';
import {
  BANNER_COLOR_HEX,
  BANNER_COLORS,
  BANNER_PATTERNS,
  BREWING_RECIPES,
  dyeItemToBannerColor,
  findSmithingRecipe,
  getCompostChance,
  getStonecutterRecipes,
  listRecipesForThermalStation,
  STATION_REGISTRY,
} from '../game/stations';
import { getItemIconUrl } from '../game/textures';
import {
  BannerColorId,
  BannerData,
  BannerPatternId,
  GameMode,
  InventorySlot,
  StationState,
  StationType,
} from '../game/types';
import { SlotCell } from './WorkstationModals';

interface StationModalProps {
  stationType: StationType;
  station: StationState | null;
  inventory: InventorySlot[];
  gameMode: GameMode;
  playerLevel: number;
  bookshelfCount: number;
  playerPos: { x: number; y: number; z: number };
  sampleMapPixels: (centerX: number, centerZ: number, scale: number, size: number) => string[];
  onPlaceFromPlayer: (playerSlotIdx: number, stationKey: string, splitHalf?: boolean) => void;
  onTakeToPlayer: (stationKey: string) => void;
  onSwapInternal: (fromKey: string, toKey: string) => void;
  onSelectStonecutter: (playerSlotIdx: number, recipeId: string) => void;
  onConfirmSmithing: (templateIdx: number, baseIdx: number, matIdx: number) => void;
  onToggleCrafterLock: (idx: number) => void;
  onTriggerCrafter: () => void;
  onConfirmAnvil: (renameText: string) => void;
  onConfirmGrindstone: () => void;
  onConfirmEnchant: (offerIdx: number) => void;
  onConfirmLoom: (pattern: BannerPatternId, color: BannerColorId) => void;
  onCartographyAction: (action: 'create' | 'copy' | 'zoom' | 'lock') => void;
  onComposterAdd: (playerSlotIdx: number) => void;
  onComposterCollect: () => void;
  onCauldronAction: (action: 'fill_bucket' | 'empty_bucket' | 'fill_bottle' | 'empty_bottle') => void;
  onClose: () => void;
}

const EMPTY_SLOT: InventorySlot = { item: null, count: 0 };

const BannerPreviewSvg: React.FC<{ data: BannerData; size?: number }> = ({ data, size = 84 }) => {
  const baseHex = BANNER_COLOR_HEX[data.baseColor] ?? '#e2e8f0';
  return (
    <svg
      width={size}
      height={Math.round(size * 1.45)}
      viewBox="0 0 40 58"
      className="border border-white/20 rounded-sm bg-[#0f172a]"
    >
      <rect x="0" y="0" width="40" height="58" fill={baseHex} />
      {data.layers.map((layer, idx) => {
        const c = BANNER_COLOR_HEX[layer.color] ?? '#3b82f6';
        switch (layer.pattern) {
          case 'stripe_v':
            return <rect key={idx} x="15" y="0" width="10" height="58" fill={c} />;
          case 'stripe_h':
            return <rect key={idx} x="0" y="23" width="40" height="12" fill={c} />;
          case 'cross':
            return (
              <g key={idx} fill={c}>
                <rect x="16" y="0" width="8" height="58" />
                <rect x="0" y="25" width="40" height="8" />
              </g>
            );
          case 'chevron':
            return <polygon key={idx} points="0,58 20,30 40,58" fill={c} />;
          case 'border':
            return (
              <rect
                key={idx}
                x="3"
                y="3"
                width="34"
                height="52"
                fill="none"
                stroke={c}
                strokeWidth="6"
              />
            );
          case 'diamond':
            return <polygon key={idx} points="20,10 34,29 20,48 6,29" fill={c} />;
          case 'circle':
            return <circle key={idx} cx="20" cy="29" r="11" fill={c} />;
          case 'gradient':
            return (
              <g key={idx}>
                <rect x="0" y="0" width="40" height="20" fill={c} fillOpacity="0.85" />
                <rect x="0" y="20" width="40" height="14" fill={c} fillOpacity="0.4" />
              </g>
            );
          default:
            return null;
        }
      })}
    </svg>
  );
};

const LiveMapCanvas: React.FC<{
  centerX: number;
  centerZ: number;
  scale: number;
  locked: boolean;
  sampleMapPixels: (cx: number, cz: number, scale: number, size: number) => string[];
}> = ({ centerX, centerZ, scale, locked, sampleMapPixels }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const size = 28;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pixels = sampleMapPixels(centerX, centerZ, scale, size);
    const cell = canvas.width / size;
    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        ctx.fillStyle = pixels[z * size + x] ?? '#1e293b';
        ctx.fillRect(x * cell, z * cell, cell + 0.5, cell + 0.5);
      }
    }
    // Center player marker
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(canvas.width / 2 - 2.5, canvas.height / 2 - 2.5, 5, 5);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1;
    ctx.strokeRect(canvas.width / 2 - 2.5, canvas.height / 2 - 2.5, 5, 5);
  }, [centerX, centerZ, scale, sampleMapPixels]);

  return (
    <div className="relative inline-block border-2 border-amber-300/60 rounded-sm overflow-hidden bg-[#0f172a]">
      <canvas ref={ref} width={112} height={112} className="block pixelated" />
      {locked && (
        <span className="absolute top-1 right-1 bg-black/75 text-amber-300 p-0.5 rounded-xs">
          <Lock className="w-3 h-3" />
        </span>
      )}
    </div>
  );
};

export const StationModal: React.FC<StationModalProps> = ({
  stationType,
  station,
  inventory,
  gameMode,
  playerLevel,
  bookshelfCount,
  playerPos,
  sampleMapPixels,
  onPlaceFromPlayer,
  onTakeToPlayer,
  onSwapInternal,
  onSelectStonecutter,
  onConfirmSmithing,
  onToggleCrafterLock,
  onTriggerCrafter,
  onConfirmAnvil,
  onConfirmGrindstone,
  onConfirmEnchant,
  onConfirmLoom,
  onCartographyAction,
  onComposterAdd,
  onComposterCollect,
  onCauldronAction,
  onClose,
}) => {
  const meta = STATION_REGISTRY[stationType];
  const [selectedPlayerIdx, setSelectedPlayerIdx] = useState<number | null>(null);
  const [selectedStationKey, setSelectedStationKey] = useState<string | null>(null);
  const [splitMode, setSplitMode] = useState(false);

  // Station-local UI selections
  const [anvilRename, setAnvilRename] = useState('');
  const [loomPattern, setLoomPattern] = useState<BannerPatternId>('stripe_v');
  const [loomColor, setLoomColor] = useState<BannerColorId>('red');
  const [smithTemplateIdx, setSmithTemplateIdx] = useState<number | null>(null);
  const [smithBaseIdx, setSmithBaseIdx] = useState<number | null>(null);
  const [smithMatIdx, setSmithMatIdx] = useState<number | null>(null);
  const [smithAssignSlot, setSmithAssignSlot] = useState<'template' | 'base' | 'mat'>('base');
  const [crafterLockMode, setCrafterLockMode] = useState(false);

  // Auto-sync anvil rename box when left item changes
  const anvilLeftName =
    station?.type === 'anvil' && station.left.item
      ? station.left.customName ?? getItemDef(station.left.item)?.name ?? ''
      : '';
  useEffect(() => {
    setAnvilRename(anvilLeftName);
  }, [anvilLeftName]);

  // Unified click handler for station slots
  const handleStationSlotClick = (key: string, takeOnly = false) => {
    if (selectedPlayerIdx !== null && !takeOnly) {
      onPlaceFromPlayer(selectedPlayerIdx, key, splitMode);
      setSelectedPlayerIdx(null);
      setSelectedStationKey(null);
      return;
    }
    if (selectedStationKey !== null && selectedStationKey !== key && !takeOnly) {
      onSwapInternal(selectedStationKey, key);
      setSelectedStationKey(null);
      return;
    }
    if (selectedStationKey === key || takeOnly) {
      onTakeToPlayer(key);
      setSelectedStationKey(null);
      return;
    }
    setSelectedStationKey(key);
  };

  // Unified click handler for player inventory / hotbar slots
  const handlePlayerSlotClick = (idx: number) => {
    const slot = inventory[idx];
    if (stationType === 'smithing_table') {
      if (slot?.item === 'smithing_template') {
        setSmithTemplateIdx(idx);
        return;
      }
      if (slot?.item === 'rare_crystal' || slot?.item === 'diamond') {
        setSmithMatIdx(idx);
        return;
      }
      if (smithAssignSlot === 'template') setSmithTemplateIdx(idx);
      else if (smithAssignSlot === 'mat') setSmithMatIdx(idx);
      else setSmithBaseIdx(idx);
      return;
    }
    if (stationType === 'composter') {
      if (slot?.item && getCompostChance(slot.item) > 0) {
        onComposterAdd(idx);
        return;
      }
      setSelectedPlayerIdx(selectedPlayerIdx === idx ? null : idx);
      return;
    }
    if (selectedStationKey !== null) {
      onTakeToPlayer(selectedStationKey);
      setSelectedStationKey(null);
      return;
    }
    if (selectedPlayerIdx === idx) {
      setSelectedPlayerIdx(null);
    } else if (slot?.item) {
      setSelectedPlayerIdx(idx);
    }
  };

  // Live previews
  const stonecutterList = useMemo(() => {
    if (selectedPlayerIdx === null) return [];
    const s = inventory[selectedPlayerIdx];
    return s?.item ? getStonecutterRecipes(s.item) : [];
  }, [selectedPlayerIdx, inventory]);

  const smithRecipe = useMemo(() => {
    if (smithTemplateIdx === null || smithBaseIdx === null || smithMatIdx === null) return null;
    return findSmithingRecipe(
      inventory[smithTemplateIdx]?.item ?? null,
      inventory[smithBaseIdx]?.item ?? null,
      inventory[smithMatIdx]?.item ?? null
    );
  }, [smithTemplateIdx, smithBaseIdx, smithMatIdx, inventory]);

  const selectedSlotInfo =
    selectedPlayerIdx !== null && inventory[selectedPlayerIdx]?.item
      ? inventory[selectedPlayerIdx]
      : null;

  const renderStationBody = () => {
    // 1. BLAST FURNACE & SMOKER
    if (
      (stationType === 'blast_furnace' || stationType === 'smoker') &&
      station &&
      (station.type === 'blast_furnace' || station.type === 'smoker')
    ) {
      const f = station.furnace;
      const burnRatio = f.burnMax > 0 ? Math.max(0, Math.min(1, f.burnRemaining / f.burnMax)) : 0;
      const progRatio = f.smeltTime > 0 ? Math.max(0, Math.min(1, f.smeltProgress / f.smeltTime)) : 0;
      const validList = listRecipesForThermalStation(stationType);
      return (
        <div className="flex flex-col sm:flex-row gap-3 items-stretch h-full">
          <div className="flex flex-col items-center justify-center gap-2 bg-[#141c27] border border-white/10 rounded-md p-3 sm:w-[46%] shrink-0">
            <div className="flex items-center gap-3">
              <div className="flex flex-col items-center gap-1.5">
                <span className="text-[10px] uppercase text-slate-400">Input</span>
                <SlotCell
                  slot={f.input}
                  selected={selectedStationKey === 'furnace_in'}
                  highlight={selectedPlayerIdx !== null}
                  label="In"
                  onClick={() => handleStationSlotClick('furnace_in')}
                  onDoubleClick={() => onTakeToPlayer('furnace_in')}
                />
                <div className="w-6 h-5 relative flex items-end justify-center">
                  <Flame className="w-4 h-4 text-slate-700" />
                  {burnRatio > 0 && (
                    <div
                      className="absolute bottom-0 left-0 right-0 overflow-hidden flex items-end justify-center"
                      style={{ height: `${Math.max(20, Math.round(burnRatio * 100))}%` }}
                    >
                      <Flame className="w-4 h-4 text-orange-400 shrink-0" />
                    </div>
                  )}
                </div>
                <SlotCell
                  slot={f.fuel}
                  selected={selectedStationKey === 'furnace_fuel'}
                  highlight={selectedPlayerIdx !== null}
                  label="Fuel"
                  onClick={() => handleStationSlotClick('furnace_fuel')}
                  onDoubleClick={() => onTakeToPlayer('furnace_fuel')}
                />
              </div>
              <div className="flex flex-col items-center gap-1 w-14">
                <ArrowRight className="w-5 h-5 text-slate-400" />
                <div className="w-full h-2 bg-slate-800 rounded-xs overflow-hidden border border-white/10">
                  <div
                    className="h-full bg-amber-400 transition-all"
                    style={{ width: `${Math.round(progRatio * 100)}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono-num text-amber-300">2× Speed</span>
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <span className="text-[10px] uppercase text-slate-400">Output</span>
                <SlotCell
                  slot={f.output}
                  sizeClass="w-12 h-12"
                  label="Out"
                  onClick={() => handleStationSlotClick('furnace_out', true)}
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-400 text-center">
              Tap an item below, then tap Input or Fuel. Tap Output to collect.
            </p>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y bg-[#141c27] border border-white/10 rounded-md p-2">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1.5">
              Accepted {stationType === 'blast_furnace' ? 'Ores & Metals' : 'Food Recipes'}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {validList.map((r) => {
                const inDef = getItemDef(r.input);
                const outDef = getItemDef(r.output);
                const inIcon = getItemIconUrl(r.input);
                const outIcon = getItemIconUrl(r.output);
                return (
                  <div
                    key={String(r.input)}
                    className="flex items-center gap-1.5 bg-[#0f1620] border border-white/8 rounded-sm px-1.5 py-1 text-[11px]"
                  >
                    {inIcon && <img src={inIcon} alt="" className="w-5 h-5 pixelated shrink-0" />}
                    <span className="text-slate-300 truncate">{inDef?.name}</span>
                    <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" />
                    {outIcon && <img src={outIcon} alt="" className="w-5 h-5 pixelated shrink-0" />}
                    <span className="text-amber-200 truncate hidden sm:inline">
                      {r.outputCount > 1 ? `${r.outputCount}× ` : ''}
                      {outDef?.name}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    // 2. CAMPFIRE (4 fuel-free slots)
    if (stationType === 'campfire' && station?.type === 'campfire') {
      return (
        <div className="flex flex-col items-center justify-center gap-3 bg-[#141c27] border border-white/10 rounded-md p-4">
          <div className="flex items-center gap-2 text-orange-300 text-xs font-semibold">
            <Flame className="w-4 h-4" /> Fuel-free cooking · 4 food spots
          </div>
          <div className="grid grid-cols-4 gap-3">
            {station.slots.map((cs, i) => {
              const key = `camp_${i}`;
              const ratio = cs.cookTime > 0 ? Math.min(1, cs.cookProgress / cs.cookTime) : 0;
              return (
                <div key={key} className="flex flex-col items-center gap-1.5">
                  <SlotCell
                    slot={cs.slot}
                    selected={selectedStationKey === key}
                    highlight={selectedPlayerIdx !== null}
                    label={`#${i + 1}`}
                    sizeClass="w-12 h-12"
                    onClick={() => handleStationSlotClick(key)}
                    onDoubleClick={() => onTakeToPlayer(key)}
                  />
                  <div className="w-12 h-1.5 bg-slate-800 rounded-xs overflow-hidden">
                    <div
                      className="h-full bg-orange-400"
                      style={{ width: `${Math.round(ratio * 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-400 text-center">
            Tap Raw Meat or Pumpkin below, then tap an open Campfire spot. Tap cooked food to collect.
          </p>
        </div>
      );
    }

    // 3. STONECUTTER
    if (stationType === 'stonecutter') {
      const selSlot = selectedPlayerIdx !== null ? inventory[selectedPlayerIdx] : null;
      return (
        <div className="flex flex-col sm:flex-row gap-3 items-stretch h-full">
          <div className="flex flex-col items-center justify-center gap-2 bg-[#141c27] border border-white/10 rounded-md p-3 sm:w-40 shrink-0">
            <Scissors className="w-5 h-5 text-slate-300" />
            <span className="text-[10px] uppercase text-slate-400">Selected Block</span>
            <SlotCell
              slot={selSlot ?? EMPTY_SLOT}
              sizeClass="w-12 h-12"
              highlight
              label="Tap Bag"
              onClick={() => setSelectedPlayerIdx(null)}
            />
            <span className="text-[11px] text-slate-300 text-center">
              {selSlot?.item ? getItemDef(selSlot.item)?.name : 'Tap stone below'}
            </span>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y bg-[#141c27] border border-white/10 rounded-md p-2">
            {stonecutterList.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 text-center px-3">
                Select Stone, Cobblestone, Stone Bricks, Granite, Diorite, Andesite, Sandstone, or Bricks from your inventory below.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {stonecutterList.map((r) => {
                  const icon = getItemIconUrl(r.output);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => selectedPlayerIdx !== null && onSelectStonecutter(selectedPlayerIdx, r.id)}
                      className="flex items-center gap-2 bg-[#1b2738] hover:bg-emerald-600/30 border border-white/12 hover:border-emerald-400 rounded-sm p-2 text-left transition-colors"
                    >
                      {icon && <img src={icon} alt="" className="w-7 h-7 pixelated shrink-0" />}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-100 truncate">{r.label}</div>
                        <div className="text-[10px] text-emerald-300">Yield: ×{r.count}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      );
    }

    // 4. SMITHING TABLE
    if (stationType === 'smithing_table') {
      const tSlot = smithTemplateIdx !== null ? inventory[smithTemplateIdx] ?? EMPTY_SLOT : EMPTY_SLOT;
      const bSlot = smithBaseIdx !== null ? inventory[smithBaseIdx] ?? EMPTY_SLOT : EMPTY_SLOT;
      const mSlot = smithMatIdx !== null ? inventory[smithMatIdx] ?? EMPTY_SLOT : EMPTY_SLOT;
      return (
        <div className="flex flex-col items-center justify-center gap-3 bg-[#141c27] border border-white/10 rounded-md p-3">
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-center">
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] text-slate-400 uppercase">Template</span>
              <SlotCell
                slot={tSlot}
                selected={smithAssignSlot === 'template'}
                label="Tmpl"
                onClick={() => setSmithAssignSlot('template')}
                onDoubleClick={() => setSmithTemplateIdx(null)}
              />
            </div>
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] text-slate-400 uppercase">Base Gear</span>
              <SlotCell
                slot={bSlot}
                selected={smithAssignSlot === 'base'}
                label="Gear"
                onClick={() => setSmithAssignSlot('base')}
                onDoubleClick={() => setSmithBaseIdx(null)}
              />
            </div>
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] text-slate-400 uppercase">Material</span>
              <SlotCell
                slot={mSlot}
                selected={smithAssignSlot === 'mat'}
                label="Gem"
                onClick={() => setSmithAssignSlot('mat')}
                onDoubleClick={() => setSmithMatIdx(null)}
              />
            </div>
            <ArrowRight className="w-5 h-5 text-purple-300" />
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] text-purple-300 uppercase">Result</span>
              <SlotCell
                slot={
                  smithRecipe
                    ? { item: smithRecipe.output, count: 1, enchantments: bSlot.enchantments }
                    : EMPTY_SLOT
                }
                highlight={Boolean(smithRecipe)}
                label="Out"
                onClick={() => {
                  if (smithRecipe && smithTemplateIdx !== null && smithBaseIdx !== null && smithMatIdx !== null) {
                    onConfirmSmithing(smithTemplateIdx, smithBaseIdx, smithMatIdx);
                    setSmithBaseIdx(null);
                  }
                }}
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={!smithRecipe}
              onClick={() => {
                if (smithTemplateIdx !== null && smithBaseIdx !== null && smithMatIdx !== null) {
                  onConfirmSmithing(smithTemplateIdx, smithBaseIdx, smithMatIdx);
                  setSmithBaseIdx(null);
                }
              }}
              className="px-4 py-1.5 rounded-sm bg-purple-600 hover:bg-purple-500 disabled:bg-slate-700 disabled:text-slate-400 text-xs font-bold text-white transition-colors"
            >
              {smithRecipe ? `Upgrade to ${smithRecipe.label}` : 'Select Template + Gear + Material'}
            </button>
          </div>
          <p className="text-[11px] text-slate-400 text-center">
            Enchantments, custom name, and durability ratio carry over. Upgrades Diamond→Crystal (w/ Rare Crystal) or Iron→Diamond.
          </p>
        </div>
      );
    }

    // 5. CRAFTER
    if (stationType === 'crafter' && station?.type === 'crafter') {
      const matched = matchCraftingGrid(station.crafter.grid, 3);
      return (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 bg-[#141c27] border border-white/10 rounded-md p-3">
          <div className="grid grid-cols-3 gap-1.5">
            {station.crafter.grid.map((g, idx) => {
              const locked = station.crafter.locked[idx];
              const key = `craft_${idx}`;
              return (
                <div key={key} className="relative">
                  <SlotCell
                    slot={g}
                    selected={selectedStationKey === key}
                    highlight={selectedPlayerIdx !== null && !locked}
                    sizeClass="w-11 h-11"
                    label={locked ? 'LOCK' : undefined}
                    onClick={() => {
                      if (crafterLockMode) onToggleCrafterLock(idx);
                      else if (!locked) handleStationSlotClick(key);
                    }}
                    onDoubleClick={() => onTakeToPlayer(key)}
                  />
                  {locked && (
                    <Lock className="w-3 h-3 text-rose-400 absolute top-0.5 left-0.5 pointer-events-none" />
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex flex-col items-center gap-2">
            <div className="flex items-center gap-1.5 text-[11px]">
              <Zap
                className={`w-4 h-4 ${station.crafter.lastPowered ? 'text-amber-400' : 'text-slate-500'}`}
              />
              <span className={station.crafter.lastPowered ? 'text-amber-300 font-semibold' : 'text-slate-400'}>
                {station.crafter.lastPowered ? 'Redstone Lamp Active' : 'No Adjacent Lamp'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onTriggerCrafter}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
              >
                <Play className="w-3.5 h-3.5" /> Trigger
              </button>
              <button
                type="button"
                onClick={() => setCrafterLockMode((v) => !v)}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-sm text-xs font-semibold border ${
                  crafterLockMode
                    ? 'bg-rose-600/30 border-rose-400 text-rose-200'
                    : 'bg-slate-800 border-white/15 text-slate-300'
                }`}
              >
                {crafterLockMode ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                Lock
              </button>
            </div>
            <span className="text-[11px] text-slate-300">
              {matched ? `Ready: ${matched.output.count}× ${getItemDef(matched.output.item)?.name}` : 'Load a 3×3 recipe'}
            </span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <span className="text-[10px] uppercase text-slate-400">Output</span>
            <SlotCell
              slot={station.crafter.output}
              sizeClass="w-12 h-12"
              label="Out"
              onClick={() => handleStationSlotClick('craft_out', true)}
            />
          </div>
        </div>
      );
    }

    // 6. ANVIL
    if (stationType === 'anvil' && station?.type === 'anvil') {
      const preview = computeAnvilResult(station.left, station.right, anvilRename);
      const canAfford = gameMode === 'creative' || playerLevel >= preview.xpCost;
      return (
        <div className="flex flex-col gap-3 bg-[#141c27] border border-white/10 rounded-md p-3">
          <div className="flex items-center gap-2">
            <Hammer className="w-4 h-4 text-slate-300 shrink-0" />
            <input
              type="text"
              value={anvilRename}
              maxLength={28}
              onChange={(e) => setAnvilRename(e.target.value)}
              placeholder="Rename item..."
              className="flex-1 bg-[#0c121a] border border-white/15 rounded-sm px-2.5 py-1 text-xs text-white focus:outline-none focus:border-emerald-400"
            />
            <span className="text-[11px] font-mono-num text-emerald-300 shrink-0">
              Lv {playerLevel}
            </span>
          </div>
          <div className="flex items-center justify-center gap-3 flex-wrap">
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] uppercase text-slate-400">Target</span>
              <SlotCell
                slot={station.left}
                selected={selectedStationKey === 'anvil_left'}
                highlight={selectedPlayerIdx !== null}
                label="Item"
                onClick={() => handleStationSlotClick('anvil_left')}
                onDoubleClick={() => onTakeToPlayer('anvil_left')}
              />
            </div>
            <span className="text-lg font-bold text-slate-400">+</span>
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] uppercase text-slate-400">Sacrifice / Book</span>
              <SlotCell
                slot={station.right}
                selected={selectedStationKey === 'anvil_right'}
                highlight={selectedPlayerIdx !== null}
                label="Mat"
                onClick={() => handleStationSlotClick('anvil_right')}
                onDoubleClick={() => onTakeToPlayer('anvil_right')}
              />
            </div>
            <ArrowRight className="w-5 h-5 text-slate-400" />
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] uppercase text-emerald-300">Result</span>
              <SlotCell
                slot={preview.valid ? preview.output : EMPTY_SLOT}
                highlight={preview.valid && canAfford}
                label="Out"
                onClick={() => preview.valid && onConfirmAnvil(anvilRename)}
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className={preview.valid ? (canAfford ? 'text-emerald-300' : 'text-rose-300') : 'text-slate-400'}>
              {preview.valid
                ? `Cost: ${preview.xpCost} XP Level${preview.xpCost > 1 ? 's' : ''}${
                    station.left.priorWorkCost ? ` (Prior work +${station.left.priorWorkCost})` : ''
                  }`
                : preview.reason}
            </span>
            <button
              type="button"
              disabled={!preview.valid || !canAfford}
              onClick={() => onConfirmAnvil(anvilRename)}
              className="px-4 py-1.5 rounded-sm bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-400 font-bold text-white shrink-0"
            >
              Forge
            </button>
          </div>
        </div>
      );
    }

    // 7. GRINDSTONE
    if (stationType === 'grindstone' && station?.type === 'grindstone') {
      const preview = computeGrindstoneResult(station.top, station.bottom);
      return (
        <div className="flex flex-col items-center justify-center gap-3 bg-[#141c27] border border-white/10 rounded-md p-3">
          <div className="flex items-center gap-4">
            <div className="flex flex-col gap-2">
              <SlotCell
                slot={station.top}
                selected={selectedStationKey === 'grind_top'}
                highlight={selectedPlayerIdx !== null}
                label="Top"
                onClick={() => handleStationSlotClick('grind_top')}
                onDoubleClick={() => onTakeToPlayer('grind_top')}
              />
              <SlotCell
                slot={station.bottom}
                selected={selectedStationKey === 'grind_bottom'}
                highlight={selectedPlayerIdx !== null}
                label="Bot"
                onClick={() => handleStationSlotClick('grind_bottom')}
                onDoubleClick={() => onTakeToPlayer('grind_bottom')}
              />
            </div>
            <ArrowRight className="w-5 h-5 text-slate-400" />
            <div className="flex flex-col items-center gap-1">
              <SlotCell
                slot={preview.valid ? preview.output : EMPTY_SLOT}
                highlight={preview.valid}
                sizeClass="w-12 h-12"
                label="Out"
                onClick={() => preview.valid && onConfirmGrindstone()}
              />
              {preview.valid && preview.xpRefund > 0 && (
                <span className="text-[11px] font-bold text-emerald-300">+{preview.xpRefund} XP</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-300">{preview.valid ? 'Ready to grind & disenchant' : preview.reason}</span>
            <button
              type="button"
              disabled={!preview.valid}
              onClick={onConfirmGrindstone}
              className="px-4 py-1.5 rounded-sm bg-amber-600 hover:bg-amber-500 disabled:bg-slate-700 disabled:text-slate-400 text-xs font-bold text-white"
            >
              Confirm
            </button>
          </div>
        </div>
      );
    }

    // 8. ENCHANTING TABLE
    if (stationType === 'enchanting_table' && station?.type === 'enchanting_table') {
      const offers = generateEnchantOffers(station.seed, bookshelfCount, station.item.item);
      const lapisCount = station.lapis.item === 'lapis_lazuli' ? station.lapis.count : 0;
      const alreadyEnch = Boolean(
        station.item.enchantments?.length && station.item.item !== 'enchanted_book'
      );
      return (
        <div className="flex flex-col sm:flex-row gap-3 items-stretch h-full">
          <div className="flex flex-col items-center justify-center gap-2 bg-[#141c27] border border-white/10 rounded-md p-3 sm:w-40 shrink-0">
            <div className="flex items-center gap-1.5 text-purple-300 text-xs font-semibold">
              <BookOpen className="w-3.5 h-3.5" /> {bookshelfCount}/15 Shelves
            </div>
            <div className="flex items-center gap-2">
              <SlotCell
                slot={station.item}
                selected={selectedStationKey === 'ench_item'}
                highlight={selectedPlayerIdx !== null}
                label="Gear"
                onClick={() => handleStationSlotClick('ench_item')}
                onDoubleClick={() => onTakeToPlayer('ench_item')}
              />
              <SlotCell
                slot={station.lapis}
                selected={selectedStationKey === 'ench_lapis'}
                highlight={selectedPlayerIdx !== null}
                label="Lapis"
                onClick={() => handleStationSlotClick('ench_lapis')}
                onDoubleClick={() => onTakeToPlayer('ench_lapis')}
              />
            </div>
            <span className="text-[11px] font-mono-num text-emerald-300">Player Lv {playerLevel}</span>
          </div>
          <div className="flex-1 flex flex-col gap-1.5 bg-[#141c27] border border-white/10 rounded-md p-2 overflow-y-auto overscroll-contain touch-pan-y">
            {!station.item.item ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400 text-center">
                Place gear, bow, armor, or an Enchanted Book in the Gear slot + Lapis Lazuli.
              </div>
            ) : alreadyEnch ? (
              <div className="flex-1 flex items-center justify-center text-xs text-purple-300 text-center">
                Already enchanted. Use a Grindstone to reset or an Anvil to upgrade.
              </div>
            ) : offers.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
                This item cannot be enchanted.
              </div>
            ) : (
              offers.map((offer, idx) => {
                const ok =
                  gameMode === 'creative' ||
                  (playerLevel >= offer.xpLevelCost && lapisCount >= offer.lapisCost);
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!ok}
                    onClick={() => onConfirmEnchant(idx)}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-sm border text-left transition-colors ${
                      ok
                        ? 'bg-purple-950/50 hover:bg-purple-900/60 border-purple-400/60 text-white'
                        : 'bg-[#0f1620] border-white/10 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-fuchsia-300" />
                        {formatEnchantment({ id: offer.id, level: offer.level })}
                      </div>
                      {offer.extraEnchants && (
                        <div className="text-[10px] text-purple-200">
                          + {offer.extraEnchants.map((e) => formatEnchantment(e)).join(', ')}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-mono-num shrink-0">
                      <span className={playerLevel >= offer.xpLevelCost || gameMode === 'creative' ? 'text-emerald-300' : 'text-rose-400'}>
                        Lv {offer.xpLevelCost}
                      </span>
                      <span className={lapisCount >= offer.lapisCost || gameMode === 'creative' ? 'text-sky-300' : 'text-rose-400'}>
                        {offer.lapisCost} Lapis
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      );
    }

    // 9. LOOM
    if (stationType === 'loom' && station?.type === 'loom') {
      const detectedDyeColor = dyeItemToBannerColor(station.dye.item);
      const activeColor = detectedDyeColor ?? loomColor;
      const baseData: BannerData = station.banner.bannerData ?? { baseColor: 'white', layers: [] };
      const previewData: BannerData = {
        baseColor: baseData.baseColor,
        layers: [...baseData.layers, { pattern: loomPattern, color: activeColor }],
      };
      return (
        <div className="flex flex-col sm:flex-row gap-3 items-stretch h-full">
          <div className="flex items-center justify-center gap-3 bg-[#141c27] border border-white/10 rounded-md p-3 shrink-0">
            <div className="flex flex-col gap-2">
              <SlotCell
                slot={station.banner}
                selected={selectedStationKey === 'loom_banner'}
                highlight={selectedPlayerIdx !== null}
                label="Banner"
                onClick={() => handleStationSlotClick('loom_banner')}
                onDoubleClick={() => onTakeToPlayer('loom_banner')}
              />
              <SlotCell
                slot={station.dye}
                selected={selectedStationKey === 'loom_dye'}
                highlight={selectedPlayerIdx !== null}
                label="Dye"
                onClick={() => handleStationSlotClick('loom_dye')}
                onDoubleClick={() => onTakeToPlayer('loom_dye')}
              />
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <BannerPreviewSvg data={previewData} size={56} />
              <button
                type="button"
                onClick={() => onConfirmLoom(loomPattern, activeColor)}
                className="px-3 py-1 rounded-sm bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white"
              >
                Weave
              </button>
            </div>
          </div>
          <div className="flex-1 flex flex-col gap-2 bg-[#141c27] border border-white/10 rounded-md p-2 overflow-y-auto overscroll-contain touch-pan-y">
            <div className="grid grid-cols-4 gap-1.5">
              {BANNER_PATTERNS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setLoomPattern(p.id)}
                  className={`px-1.5 py-1.5 rounded-sm text-[10px] font-semibold border transition-colors ${
                    loomPattern === p.id
                      ? 'bg-sky-600/35 border-sky-400 text-white'
                      : 'bg-[#0f1620] border-white/10 text-slate-300'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] text-slate-400 uppercase mr-1">
                {detectedDyeColor ? 'Dye color:' : 'Color:'}
              </span>
              {BANNER_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setLoomColor(c)}
                  title={c}
                  className={`w-6 h-6 rounded-sm border-2 ${
                    activeColor === c ? 'border-white' : 'border-white/15'
                  }`}
                  style={{ backgroundColor: BANNER_COLOR_HEX[c] }}
                />
              ))}
            </div>
            <span className="text-[10px] text-slate-400">
              Layers: {baseData.layers.length}/6 · Use Wool, Redstone, Lapis, Emerald, Gold, Coal, or Diamond as dye.
            </span>
          </div>
        </div>
      );
    }

    // 10. BREWING STAND
    if (stationType === 'brewing_stand' && station?.type === 'brewing_stand') {
      const br = station.brewing;
      const progRatio = br.brewTime > 0 ? Math.min(1, br.brewProgress / br.brewTime) : 0;
      const fuelRatio = br.fuelMax > 0 ? Math.min(1, br.fuelRemaining / br.fuelMax) : 0;
      return (
        <div className="flex flex-col sm:flex-row gap-3 items-stretch h-full">
          <div className="flex flex-col items-center justify-center gap-2 bg-[#141c27] border border-white/10 rounded-md p-3 sm:w-[46%] shrink-0">
            <div className="flex items-center gap-3">
              <div className="flex flex-col items-center gap-1">
                <span className="text-[10px] text-slate-400">Heat</span>
                <SlotCell
                  slot={br.fuel}
                  selected={selectedStationKey === 'brew_fuel'}
                  highlight={selectedPlayerIdx !== null}
                  label="Fuel"
                  onClick={() => handleStationSlotClick('brew_fuel')}
                  onDoubleClick={() => onTakeToPlayer('brew_fuel')}
                />
                <div className="w-11 h-1.5 bg-slate-800 rounded-xs overflow-hidden">
                  <div className="h-full bg-amber-400" style={{ width: `${Math.round(fuelRatio * 100)}%` }} />
                </div>
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <SlotCell
                  slot={br.ingredient}
                  selected={selectedStationKey === 'brew_ing'}
                  highlight={selectedPlayerIdx !== null}
                  label="Reagent"
                  onClick={() => handleStationSlotClick('brew_ing')}
                  onDoubleClick={() => onTakeToPlayer('brew_ing')}
                />
                <div className="w-24 h-1.5 bg-slate-800 rounded-xs overflow-hidden">
                  <div className="h-full bg-fuchsia-400" style={{ width: `${Math.round(progRatio * 100)}%` }} />
                </div>
                <div className="flex items-center gap-1.5">
                  {[0, 1, 2].map((i) => (
                    <SlotCell
                      key={i}
                      slot={br.bottles[i]}
                      selected={selectedStationKey === `brew_bot_${i}`}
                      highlight={selectedPlayerIdx !== null}
                      sizeClass="w-10 h-10"
                      label={`B${i + 1}`}
                      onClick={() => handleStationSlotClick(`brew_bot_${i}`)}
                      onDoubleClick={() => onTakeToPlayer(`brew_bot_${i}`)}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y bg-[#141c27] border border-white/10 rounded-md p-2">
            <div className="text-[10px] font-semibold uppercase text-slate-400 mb-1">
              Water Bottle Recipes (Heat: Ember Catalyst or Coal)
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {BREWING_RECIPES.map((r) => (
                <div
                  key={String(r.ingredient) + r.outputBottle}
                  className="bg-[#0f1620] border border-white/8 rounded-sm px-2 py-1 text-[11px]"
                >
                  <div className="text-fuchsia-200 font-semibold truncate">{r.label}</div>
                  <div className="text-slate-400 truncate">+ {getItemDef(r.ingredient)?.name}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    // 11. CARTOGRAPHY TABLE
    if (stationType === 'cartography_table' && station?.type === 'cartography_table') {
      const mData = station.mapSlot.mapData;
      return (
        <div className="flex flex-col sm:flex-row gap-3 items-center justify-center bg-[#141c27] border border-white/10 rounded-md p-3">
          <div className="flex flex-col items-center gap-2">
            <div className="flex items-center gap-2">
              <SlotCell
                slot={station.mapSlot}
                selected={selectedStationKey === 'cart_map'}
                highlight={selectedPlayerIdx !== null}
                label="Map"
                onClick={() => handleStationSlotClick('cart_map')}
                onDoubleClick={() => onTakeToPlayer('cart_map')}
              />
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onCartographyAction('create')}
                  className="px-2.5 py-1.5 rounded-sm bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
                >
                  Create
                </button>
                <button
                  type="button"
                  onClick={() => onCartographyAction('copy')}
                  className="px-2.5 py-1.5 rounded-sm bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white"
                >
                  Copy
                </button>
                <button
                  type="button"
                  onClick={() => onCartographyAction('zoom')}
                  className="px-2.5 py-1.5 rounded-sm bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white"
                >
                  Zoom Out
                </button>
                <button
                  type="button"
                  onClick={() => onCartographyAction('lock')}
                  className="px-2.5 py-1.5 rounded-sm bg-slate-600 hover:bg-slate-500 text-xs font-bold text-white"
                >
                  Lock
                </button>
              </div>
            </div>
            <div className="text-[11px] text-slate-300 flex items-center gap-1">
              <Compass className="w-3.5 h-3.5 text-sky-300" />
              {mData
                ? `Scale 1:${mData.scale} · Center ${mData.centerX}, ${mData.centerZ}${mData.locked ? ' · Locked' : ''}`
                : `Your Pos: ${playerPos.x}, ${playerPos.z}`}
            </div>
          </div>
          <LiveMapCanvas
            centerX={mData ? mData.centerX : playerPos.x}
            centerZ={mData ? mData.centerZ : playerPos.z}
            scale={mData ? mData.scale : 1}
            locked={Boolean(mData?.locked)}
            sampleMapPixels={sampleMapPixels}
          />
        </div>
      );
    }

    // 12. COMPOSTER
    if (stationType === 'composter' && station?.type === 'composter') {
      const pct = Math.round((station.fillLevel / 8) * 100);
      return (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 bg-[#141c27] border border-white/10 rounded-md p-4">
          <div className="w-24 h-28 bg-[#2c1f12] border-2 border-[#7c5328] rounded-sm relative overflow-hidden">
            <div
              className="absolute bottom-0 left-0 right-0 transition-all"
              style={{
                height: `${pct}%`,
                backgroundColor: station.hasBoneMeal ? '#e2e8f0' : '#4d7c0f',
              }}
            />
            <span className="absolute inset-0 flex items-center justify-center font-mono-num text-sm font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,1)]">
              {station.fillLevel}/8
            </span>
          </div>
          <div className="flex flex-col gap-2 max-w-xs">
            <div className="text-xs text-slate-200 font-semibold">
              {station.hasBoneMeal
                ? 'Rich compost complete! Collect Bone Meal.'
                : 'Tap any organic item below (Leaves, Apple, Melon, Pumpkin, Bread, Cactus, Feather) to fill.'}
            </div>
            <button
              type="button"
              disabled={!station.hasBoneMeal}
              onClick={onComposterCollect}
              className="px-4 py-2 rounded-sm bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-400 text-xs font-bold text-white"
            >
              Collect Bone Meal
            </button>
          </div>
        </div>
      );
    }

    // 13. CAULDRON
    if (stationType === 'cauldron' && station?.type === 'cauldron') {
      const pct = Math.round((station.level / 3) * 100);
      return (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 bg-[#141c27] border border-white/10 rounded-md p-4">
          <div className="w-24 h-28 bg-[#1e293b] border-2 border-slate-500 rounded-sm relative overflow-hidden">
            <div
              className="absolute bottom-0 left-0 right-0 bg-sky-500/85 transition-all"
              style={{ height: `${pct}%` }}
            />
            <div className="absolute inset-0 flex flex-col items-center justify-center text-white drop-shadow-[0_1px_2px_rgba(0,0,0,1)]">
              <Droplets className="w-5 h-5" />
              <span className="font-mono-num text-sm font-bold">{station.level}/3</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onCauldronAction('fill_bucket')}
              className="px-3 py-2 rounded-sm bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white"
            >
              Pour Bucket
            </button>
            <button
              type="button"
              onClick={() => onCauldronAction('empty_bucket')}
              className="px-3 py-2 rounded-sm bg-slate-700 hover:bg-slate-600 text-xs font-bold text-white"
            >
              Scoop Bucket
            </button>
            <button
              type="button"
              onClick={() => onCauldronAction('fill_bottle')}
              className="px-3 py-2 rounded-sm bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
            >
              Fill Bottle
            </button>
            <button
              type="button"
              onClick={() => onCauldronAction('empty_bottle')}
              className="px-3 py-2 rounded-sm bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white"
            >
              Pour Bottle
            </button>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-1.5 sm:p-2.5">
      <div className="w-full h-full max-w-[960px] max-h-[540px] flex flex-col bg-[#111822]/96 border border-white/15 rounded-lg overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#0b1018] border-b border-white/10 shrink-0">
          <div className="min-w-0">
            <h2 className={`font-display text-sm sm:text-base font-bold leading-tight ${meta.accent}`}>
              {meta.title}
            </h2>
            <p className="text-[11px] text-slate-400 truncate">{meta.subtitle}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSplitMode((v) => !v)}
              className={`px-2.5 py-1 rounded-sm text-[11px] font-semibold border ${
                splitMode
                  ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                  : 'bg-[#182230] border-white/15 text-slate-300'
              }`}
            >
              {splitMode ? 'Split: Half' : 'Move: Full'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close station"
              className="p-1.5 rounded-sm bg-[#1b2636] hover:bg-rose-600/80 border border-white/15 text-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Station Functional Body */}
        <div className="flex-1 min-h-0 p-2 sm:p-2.5 overflow-y-auto overscroll-contain touch-pan-y">
          {renderStationBody()}
        </div>

        {/* Shared Selected Item Readout + Backpack + Docked Hotbar */}
        <div className="shrink-0 bg-[#0b1018] border-t border-white/10 px-2.5 py-2 flex flex-col gap-1.5">
          {selectedSlotInfo && (
            <div className="text-[11px] text-emerald-200 truncate">
              Selected: <strong>{selectedSlotInfo.customName ?? getItemDef(selectedSlotInfo.item)?.name}</strong>
              {selectedSlotInfo.enchantments?.length
                ? ` · ${selectedSlotInfo.enchantments.map((e) => formatEnchantment(e)).join(', ')}`
                : ''}
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center">
            <div className="w-full overflow-x-auto overscroll-contain touch-pan-x pb-0.5">
              <div className="grid grid-cols-9 gap-1 w-max">
                {inventory.slice(9, 36).map((slot, i) => {
                  const idx = i + 9;
                  return (
                    <SlotCell
                      key={idx}
                      slot={slot}
                      sizeClass="w-9 h-9 sm:w-10 sm:h-10"
                      selected={selectedPlayerIdx === idx}
                      highlight={
                        (stationType === 'smithing_table' &&
                          (smithTemplateIdx === idx || smithBaseIdx === idx || smithMatIdx === idx)) ||
                        (stationType === 'composter' && Boolean(slot.item && getCompostChance(slot.item) > 0))
                      }
                      onClick={() => handlePlayerSlotClick(idx)}
                    />
                  );
                })}
              </div>
            </div>
          </div>
          <div className="w-full overflow-x-auto overscroll-contain touch-pan-x border-t border-white/10 pt-1.5">
            <div className="flex items-center gap-1 w-max">
              {inventory.slice(0, 9).map((slot, idx) => (
                <SlotCell
                  key={idx}
                  slot={slot}
                  sizeClass="w-9 h-9 sm:w-10 sm:h-10"
                  selected={selectedPlayerIdx === idx}
                  highlight={
                    (stationType === 'smithing_table' &&
                      (smithTemplateIdx === idx || smithBaseIdx === idx || smithMatIdx === idx)) ||
                    (stationType === 'composter' && Boolean(slot.item && getCompostChance(slot.item) > 0))
                  }
                  onClick={() => handlePlayerSlotClick(idx)}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
