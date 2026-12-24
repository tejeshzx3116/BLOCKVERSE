import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Feather,
  Globe,
  LogOut,
  Play,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Shield,
  Skull,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { normalizeGameMode } from '../game/gameModeRules';
import { GameMode, WorldSummary } from '../game/types';

interface MainMenuProps {
  worlds: WorldSummary[];
  activeWorldId: string | null;
  worldLoadError: string | null;
  usernameLabel?: string | null;
  onDismissWorldError: () => void;
  onPlayWorld: (worldId: string) => void;
  onDeleteWorld: (worldId: string) => void;
  onNewWorld: (seed: number | undefined, mode: GameMode, name: string | undefined) => void;
  onOpenMultiplayer: () => void;
  onOpenWardrobe: () => void;
  onOpenFriends: () => void;
  onOpenAccount: () => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
}

const MODE_DESCRIPTIONS: Record<GameMode, string> = {
  survival: 'Health, hunger, crafting, tool mining, and hostile mobs.',
  creative: 'Flight, unlimited blocks & items, instant break, and no damage.',
};

function formatLastPlayed(timestamp: number): string {
  if (!timestamp || !Number.isFinite(timestamp)) return 'Unknown';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'Yesterday';
  if (diffDay < 7) return `${diffDay}d ago`;
  try {
    return new Date(timestamp).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: diffDay > 330 ? 'numeric' : undefined,
    });
  } catch {
    return `${diffDay}d ago`;
  }
}

const WorldPreviewThumb: React.FC<{ world: WorldSummary }> = ({ world }) => {
  if (world.thumbnail) {
    return (
      <img
        src={world.thumbnail}
        alt={`${world.name} preview`}
        className="w-full h-full object-cover block"
        loading="lazy"
      />
    );
  }

  // Deterministic procedural voxel-horizon fallback seeded by world.seed
  const s = Math.abs(Math.trunc(world.seed || 1));
  const paletteIdx = s % 4;
  const palettes = [
    { skyTop: '#38bdf8', skyBot: '#bae6fd', far: '#5c9a72', near: '#3d7d47', top: '#65b84d', sun: '#fef08a' },
    { skyTop: '#60a5fa', skyBot: '#dbeafe', far: '#6b8aa6', near: '#47627a', top: '#cbd5e1', sun: '#fde68a' },
    { skyTop: '#f59e0b', skyBot: '#fde68a', far: '#c0844f', near: '#a16236', top: '#d99b52', sun: '#fef9c3' },
    { skyTop: '#2dd4bf', skyBot: '#ccfbf1', far: '#2e8a7e', near: '#286d4c', top: '#4ade80', sun: '#fef08a' },
  ];
  const p = palettes[paletteIdx];
  const h1 = 42 + (s % 16);
  const h2 = 34 + ((s >> 3) % 18);
  const h3 = 48 + ((s >> 6) % 14);
  const sunX = 28 + (s % 104);
  const treeX = 18 + ((s >> 4) % 90);
  const gradId = `bv-sky-${world.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <svg
      viewBox="0 0 160 90"
      className="w-full h-full block"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.skyTop} />
          <stop offset="100%" stopColor={p.skyBot} />
        </linearGradient>
      </defs>
      <rect width="160" height="90" fill={`url(#${gradId})`} />
      <rect x={sunX} y="14" width="14" height="14" fill={p.sun} opacity="0.95" />
      <rect x="14" y="18" width="26" height="8" fill="#ffffff" opacity="0.72" />
      <rect x="96" y="24" width="32" height="7" fill="#ffffff" opacity="0.65" />
      <polygon
        points={`0,90 0,${h1} 36,${h1} 36,${h2} 78,${h2} 78,${h3} 122,${h3} 122,${h1 - 4} 160,${h1 - 4} 160,90`}
        fill={p.far}
      />
      <rect x="0" y="64" width="160" height="26" fill={p.near} />
      <rect x="0" y="60" width="160" height="7" fill={p.top} />
      <rect x={treeX} y="44" width="6" height="16" fill="#6b4423" />
      <rect x={treeX - 7} y="34" width="20" height="12" fill="#2d6a32" />
      <rect x={treeX - 4} y="28" width="14" height="8" fill="#3f8f45" />
      {world.corrupted && (
        <rect width="160" height="90" fill="#7f1d1d" opacity="0.45" />
      )}
    </svg>
  );
};

export const MainMenu: React.FC<MainMenuProps> = ({
  worlds,
  activeWorldId,
  worldLoadError,
  usernameLabel,
  onDismissWorldError,
  onPlayWorld,
  onDeleteWorld,
  onNewWorld,
  onOpenMultiplayer,
  onOpenWardrobe,
  onOpenFriends,
  onOpenAccount,
  onOpenSettings,
  onOpenCredits,
}) => {
  const [showPlayOverlay, setShowPlayOverlay] = useState(false);
  const [showNewWorldPanel, setShowNewWorldPanel] = useState(false);
  const [selectedMode, setSelectedMode] = useState<GameMode>('survival');
  const [worldName, setWorldName] = useState('');
  const [seedText, setSeedText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const hasWorlds = worlds.length > 0;

  const handleOpenPlay = () => {
    setConfirmDeleteId(null);
    setShowNewWorldPanel(!hasWorlds);
    setShowPlayOverlay(true);
  };

  const handleStartNew = () => {
    const parsed = seedText.trim() ? parseInt(seedText.trim(), 10) : undefined;
    const trimmedName = worldName.trim() || undefined;
    onNewWorld(Number.isFinite(parsed) ? parsed : undefined, selectedMode, trimmedName);
    setWorldName('');
    setSeedText('');
  };

  return (
    <div className="fixed inset-0 z-30 pointer-events-none flex flex-col overflow-hidden pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1.25rem,env(safe-area-inset-top))] sm:pt-[max(2rem,env(safe-area-inset-top))] short:pt-[max(0.625rem,env(safe-area-inset-top))] pb-[max(1.125rem,env(safe-area-inset-bottom))] sm:pb-[max(1.75rem,env(safe-area-inset-bottom))] short:pb-[max(0.625rem,env(safe-area-inset-bottom))]">
      {/* Subtle top & bottom sky legibility feathering — never darkens or covers the 3D world */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-32 short:h-20"
        style={{
          background:
            'linear-gradient(180deg, rgba(8, 22, 40, 0.42) 0%, rgba(8, 22, 40, 0) 100%)',
        }}
      />
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 h-24 short:h-16"
        style={{
          background:
            'linear-gradient(0deg, rgba(8, 22, 40, 0.48) 0%, rgba(8, 22, 40, 0) 100%)',
        }}
      />

      {/* Zone 1: Top Floating BLOCKVERSE Logo (locked, never overlapped) */}
      <header className="relative z-10 shrink-0 text-center pt-1 sm:pt-2 short:pt-0 select-none">
        <h1
          className="font-display font-bold leading-none tracking-[0.12em] sm:tracking-[0.16em] text-white"
          style={{
            fontSize: 'clamp(1.875rem, min(9.2vw, 9.2vh), 3.75rem)',
            textShadow:
              '0 4px 0 rgba(12, 24, 42, 0.78), 0 10px 28px rgba(8, 18, 34, 0.65)',
            textWrap: 'balance',
          }}
        >
          BLOCKVERSE
        </h1>
      </header>

      {/* Zone 2: Scroll-safe centered menu buttons OR multi-world selection overlay */}
      <div className="relative z-10 flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden touch-pan-y py-3 short:py-2">
        <div className="min-h-full w-full flex flex-col items-center justify-center">
        {!showPlayOverlay ? (
          <nav
            aria-label="Main Menu"
            className="pointer-events-auto bv-menu-grid w-full max-w-[270px] sm:max-w-[300px] short:max-w-[384px] gap-2 sm:gap-2.5 short:gap-2"
          >
            <button
              type="button"
              onClick={handleOpenPlay}
              className="bv-menu-play w-full h-[48px] sm:h-[54px] short:h-[44px] px-5 rounded-md bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] border-b-4 border-emerald-700 text-slate-950 font-display font-bold text-base sm:text-lg short:text-[15px] tracking-[0.12em] flex items-center justify-center gap-2.5 shadow-[0_10px_24px_rgba(6,24,18,0.45)] transition-all whitespace-nowrap cursor-pointer"
            >
              <Play className="w-5 h-5 short:w-4 short:h-4 fill-current shrink-0" />
              <span>SINGLEPLAYER</span>
            </button>

            <button
              type="button"
              onClick={onOpenMultiplayer}
              className="bv-menu-multi w-full h-[44px] sm:h-[48px] short:h-[40px] px-4 short:px-3 rounded-md bg-sky-500 hover:bg-sky-400 active:scale-[0.98] border-b-4 short:border-b-[3px] border-sky-700 text-slate-950 font-display font-bold text-sm sm:text-base short:text-[13px] tracking-[0.12em] short:tracking-[0.07em] flex items-center justify-center gap-2 short:gap-1.5 shadow-[0_10px_24px_rgba(8,22,42,0.45)] transition-all whitespace-nowrap cursor-pointer"
            >
              <Globe className="w-4 h-4 short:w-3.5 short:h-3.5 shrink-0" />
              <span>MULTIPLAYER</span>
            </button>

            <button
              type="button"
              onClick={onOpenWardrobe}
              className="bv-menu-wardrobe h-[40px] sm:h-[42px] short:h-[40px] px-3 rounded-md bg-[#0f1b2d]/85 hover:bg-[#162740]/95 active:scale-[0.98] border border-white/22 border-b-[3px] border-b-[#070d16] text-white font-display font-semibold text-xs sm:text-sm short:text-[13px] tracking-[0.08em] short:tracking-[0.07em] flex items-center justify-center gap-1.5 shadow-[0_8px_20px_rgba(7,16,30,0.42)] transition-all whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>WARDROBE</span>
            </button>

            <button
              type="button"
              onClick={onOpenFriends}
              className="bv-menu-friends h-[40px] sm:h-[42px] short:h-[40px] px-3 rounded-md bg-[#0f1b2d]/85 hover:bg-[#162740]/95 active:scale-[0.98] border border-white/22 border-b-[3px] border-b-[#070d16] text-white font-display font-semibold text-xs sm:text-sm short:text-[13px] tracking-[0.08em] short:tracking-[0.07em] flex items-center justify-center gap-1.5 shadow-[0_8px_20px_rgba(7,16,30,0.42)] transition-all whitespace-nowrap cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span>FRIENDS</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="bv-menu-settings h-[40px] sm:h-[42px] short:h-[40px] px-3 rounded-md bg-[#0f1b2d]/82 hover:bg-[#162740]/90 active:scale-[0.98] border border-white/22 border-b-[3px] border-b-[#070d16] text-white font-display font-semibold text-xs sm:text-sm short:text-[13px] tracking-[0.08em] short:tracking-[0.07em] flex items-center justify-center gap-1.5 shadow-[0_8px_20px_rgba(7,16,30,0.42)] transition-all whitespace-nowrap cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span>SETTINGS</span>
            </button>

            <div className="bv-menu-utility">
              <button
                type="button"
                onClick={onOpenCredits}
                className="bv-menu-credits h-[40px] sm:h-[42px] short:h-[34px] px-3 rounded-md bg-[#0f1b2d]/82 hover:bg-[#162740]/90 active:scale-[0.98] border border-white/22 border-b-[3px] short:border-b-2 border-b-[#070d16] text-white font-display font-semibold text-xs sm:text-sm short:text-xs tracking-[0.08em] short:tracking-[0.06em] flex items-center justify-center gap-1.5 shadow-[0_8px_20px_rgba(7,16,30,0.42)] transition-all whitespace-nowrap cursor-pointer"
              >
                <Award className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>CREDITS</span>
              </button>

              <button
                type="button"
                onClick={onOpenAccount}
                className="bv-menu-account mt-0.5 short:mt-0 h-[36px] short:h-[34px] px-4 short:px-3.5 rounded-md bg-[#0c141f]/78 hover:bg-[#162436]/92 active:scale-[0.98] border border-white/18 text-slate-200 font-medium text-xs flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">{usernameLabel ? `Account · ${usernameLabel}` : 'Sign In for Multiplayer'}</span>
              </button>
            </div>
          </nav>
        ) : (
          <div className="pointer-events-auto w-full max-w-2xl max-h-full flex flex-col rounded-lg bg-[#0d1624]/94 border border-white/20 p-3.5 sm:p-5 short:p-3 gap-3 short:gap-2 shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (showNewWorldPanel && hasWorlds) {
                    setShowNewWorldPanel(false);
                  } else {
                    setShowPlayOverlay(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded bg-[#182538] hover:bg-[#22344f] border border-white/12 text-xs font-semibold text-slate-100 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-emerald-400" />
                <span>{showNewWorldPanel && hasWorlds ? 'Worlds' : 'Back'}</span>
              </button>

              <h2 className="font-display text-sm sm:text-lg font-bold tracking-wider text-white truncate">
                {showNewWorldPanel ? 'CREATE NEW WORLD' : `SELECT WORLD (${worlds.length})`}
              </h2>

              {!showNewWorldPanel ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteId(null);
                    setShowNewWorldPanel(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold whitespace-nowrap cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>New World</span>
                </button>
              ) : (
                <div className="w-[82px] shrink-0" aria-hidden="true" />
              )}
            </div>

            {/* Load error notice (never deletes data) */}
            {worldLoadError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2.5 p-2.5 rounded bg-rose-950/75 border border-rose-500/35 text-xs text-rose-100 shrink-0"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <p className="leading-snug">{worldLoadError}</p>
                </div>
                <button
                  type="button"
                  onClick={onDismissWorldError}
                  aria-label="Dismiss error"
                  className="p-1 rounded hover:bg-rose-900/70 text-rose-200 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Create New World panel */}
            {showNewWorldPanel ? (
              <div className="p-3.5 sm:p-4 short:p-3 rounded bg-[#09101a] border border-white/12 space-y-3 short:space-y-2 overflow-y-auto touch-pan-y">
                <div className="space-y-1">
                  <label htmlFor="bv-world-name" className="block text-xs font-semibold text-slate-200">
                    World Name
                  </label>
                  <input
                    id="bv-world-name"
                    type="text"
                    maxLength={40}
                    placeholder={`World ${worlds.length + 1}`}
                    value={worldName}
                    onChange={(e) => setWorldName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded bg-[#111a27] border border-white/12 text-xs sm:text-sm text-white placeholder-slate-400 outline-none focus:border-emerald-400"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200">Game Mode</span>
                    <span className="text-[11px] text-slate-400">
                      Creates an independent world · existing worlds stay saved
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedMode('survival')}
                      className={`py-2.5 px-3 min-h-[40px] rounded text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                        selectedMode === 'survival'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-[#1a2433] text-slate-300 hover:bg-[#233145]'
                      }`}
                    >
                      <Shield className="w-4 h-4" />
                      <span>Survival</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedMode('creative')}
                      className={`py-2.5 px-3 min-h-[40px] rounded text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                        selectedMode === 'creative'
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-[#1a2433] text-slate-300 hover:bg-[#233145]'
                      }`}
                    >
                      <Feather className="w-4 h-4" />
                      <span>Creative</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug">
                    {MODE_DESCRIPTIONS[selectedMode]}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
                  <div className="flex-1 min-w-0 space-y-1">
                    <label htmlFor="bv-world-seed" className="block text-xs font-semibold text-slate-200">
                      Optional Seed
                    </label>
                    <input
                      id="bv-world-seed"
                      type="text"
                      inputMode="numeric"
                      placeholder="Leave blank for random (e.g. 42088)"
                      value={seedText}
                      onChange={(e) => setSeedText(e.target.value)}
                      className="w-full px-3 py-2.5 rounded bg-[#111a27] border border-white/12 text-xs text-white placeholder-slate-400 outline-none focus:border-emerald-400 font-mono-num"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleStartNew}
                    className="px-5 py-2.5 min-h-[40px] rounded bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer"
                  >
                    Create & Play
                  </button>
                </div>
              </div>
            ) : (
              /* Scrollable Saved Worlds List */
              <div className="overflow-y-auto touch-pan-y space-y-2 pr-0.5 flex-1 min-h-0">
                {worlds.map((world) => {
                  const mode = normalizeGameMode(world.gameMode);
                  const isActive = world.id === activeWorldId;
                  const isConfirmingDelete = confirmDeleteId === world.id;

                  return (
                    <div
                      key={world.id}
                      className={`flex items-center gap-3 p-2.5 rounded-md border transition-colors ${
                        world.corrupted
                          ? 'bg-rose-950/35 border-rose-500/35'
                          : isActive
                            ? 'bg-[#122033] border-emerald-500/40'
                            : 'bg-[#0b131f] border-white/10 hover:border-white/22'
                      }`}
                    >
                      {/* Thumbnail */}
                      <div className="w-24 sm:w-28 aspect-video rounded overflow-hidden bg-[#060b12] border border-white/10 shrink-0">
                        <WorldPreviewThumb world={world} />
                      </div>

                      {/* Metadata */}
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex items-baseline gap-2 min-w-0">
                          <span className="font-display font-bold text-sm sm:text-base text-white truncate">
                            {world.name}
                          </span>
                          {isActive && !world.corrupted && (
                            <span className="text-[10px] font-semibold text-emerald-300 shrink-0">
                              Last Played
                            </span>
                          )}
                        </div>

                        {world.corrupted ? (
                          <p className="text-[11px] text-rose-200 leading-snug line-clamp-2">
                            {world.errorMessage || 'Save data could not be read. Preserved for recovery.'}
                          </p>
                        ) : (
                          <>
                            <div className="text-[11px] sm:text-xs text-slate-300 font-mono-num truncate">
                              <span
                                className={
                                  mode === 'creative'
                                    ? 'text-amber-300 font-semibold'
                                    : 'text-emerald-300 font-semibold'
                                }
                              >
                                {mode === 'creative' ? 'Creative' : 'Survival'}
                              </span>
                              {' · '}Day {world.dayCount} · Seed {world.seed}
                            </div>
                            <div className="text-[10px] sm:text-[11px] text-slate-400 font-mono-num truncate">
                              {world.modifiedBlockCount} blocks edited · {formatLastPlayed(world.lastPlayedAt)}
                              {world.source === 'backup' ? ' · Recovered backup' : ''}
                            </div>
                          </>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isConfirmingDelete ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteWorld(world.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2.5 py-2 min-h-[36px] rounded bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-2 min-h-[36px] rounded bg-[#1c283a] hover:bg-[#273750] text-slate-200 text-xs font-semibold whitespace-nowrap cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onPlayWorld(world.id)}
                              className={`px-3 sm:px-4 py-2 min-h-[36px] rounded text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                                world.corrupted
                                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                              }`}
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>{world.corrupted ? 'Recover' : 'Play'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(world.id)}
                              aria-label={`Delete ${world.name}`}
                              title={`Delete ${world.name}`}
                              className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded bg-[#1a2433] hover:bg-rose-950/80 border border-white/10 hover:border-rose-500/40 text-slate-300 hover:text-rose-300 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
        </div>
      </div>

      {/* Zone 3: Bottom Version Info (locked, centered on all screens) */}
      <footer className="relative z-10 shrink-0 text-center pt-1 short:pt-0 pb-0.5 select-none">
        <span
          className="inline-block text-xs leading-tight font-semibold tracking-[0.22em] text-white/90"
          style={{ textShadow: '0 2px 8px rgba(8, 18, 34, 0.8)' }}
        >
          BLOCKVERSE V2.0
        </span>
      </footer>
    </div>
  );
};

interface PauseMenuProps {
  gameMode: GameMode;
  onResume: () => void;
  onSave: () => void;
  onOpenSettings: () => void;
  onRespawn: () => void;
  onSaveAndQuit: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  gameMode,
  onResume,
  onSave,
  onOpenSettings,
  onRespawn,
  onSaveAndQuit,
}) => {
  const [savedFeedback, setSavedFeedback] = useState(false);

  const handleSave = () => {
    onSave();
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-sm bg-[#111822] border border-white/15 rounded-lg p-6 flex flex-col gap-3">
        <div className="text-center space-y-0.5 mb-1">
          <h2 className="font-display text-2xl font-bold text-white">
            Game Paused
          </h2>
          <p className="text-xs text-slate-400">
            World Mode:{' '}
            <span className={gameMode === 'creative' ? 'text-amber-300 font-semibold' : 'text-emerald-300 font-semibold'}>
              {gameMode === 'creative' ? 'Creative' : 'Survival'}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onResume}
          className="w-full py-3 px-4 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>Resume Game</span>
        </button>

        <button
          type="button"
          onClick={handleSave}
          className="w-full py-2.5 px-4 rounded bg-[#1a2433] hover:bg-[#243247] border border-white/12 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Save className="w-4 h-4 text-emerald-400" />
          <span>{savedFeedback ? 'World Saved!' : 'Save World'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full py-2.5 px-4 rounded bg-[#1a2433] hover:bg-[#243247] border border-white/12 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Settings className="w-4 h-4 text-slate-300" />
          <span>World & Game Settings</span>
        </button>

        <button
          type="button"
          onClick={onRespawn}
          className="w-full py-2.5 px-4 rounded bg-[#1a2433] hover:bg-[#243247] border border-white/12 text-slate-200 font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <RotateCcw className="w-4 h-4 text-amber-300" />
          <span>Respawn at Spawn</span>
        </button>

        <button
          type="button"
          onClick={onSaveAndQuit}
          className="w-full py-2.5 px-4 rounded bg-rose-950/75 hover:bg-rose-900/80 border border-rose-500/30 text-rose-100 font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer mt-1"
        >
          <LogOut className="w-4 h-4" />
          <span>Save & Main Menu</span>
        </button>
      </div>
    </div>
  );
};

interface DeathScreenProps {
  deathMessage: string | null;
  onRespawn: () => void;
  onMainMenu: () => void;
}

export const DeathScreen: React.FC<DeathScreenProps> = ({
  deathMessage,
  onRespawn,
  onMainMenu,
}) => (
  <div className="fixed inset-0 z-40 flex items-center justify-center bg-rose-950/78 p-4">
    <div className="w-full max-w-sm bg-[#141016] border border-rose-500/35 rounded-lg p-6 text-center flex flex-col gap-4">
      <div className="flex justify-center">
        <Skull className="w-10 h-10 text-rose-400" />
      </div>
      <div className="space-y-1.5">
        <h2
          className="font-display text-2xl font-bold text-white leading-snug"
          style={{ textWrap: 'balance' }}
        >
          {deathMessage || 'You died'}
        </h2>
        <p className="text-xs text-slate-300">
          Your world and inventory are preserved.
        </p>
      </div>
      <div className="flex flex-col gap-2.5 pt-1">
        <button
          type="button"
          onClick={onRespawn}
          className="w-full py-3 px-4 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm cursor-pointer"
        >
          Respawn
        </button>
        <button
          type="button"
          onClick={onMainMenu}
          className="w-full py-2.5 px-4 rounded bg-[#1e2430] hover:bg-[#2a3242] text-slate-200 font-semibold text-sm cursor-pointer"
        >
          Return to Main Menu
        </button>
      </div>
    </div>
  </div>
);

interface ExitScreenProps {
  onReturnToTitle: () => void;
}

export const ExitScreen: React.FC<ExitScreenProps> = ({ onReturnToTitle }) => (
  <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0b1017]/92 p-4">
    <div className="w-full max-w-sm bg-[#111822] border border-white/15 rounded-lg p-7 text-center flex flex-col gap-4">
      <h2 className="font-display text-2xl font-bold text-white">Thanks for Playing</h2>
      <p className="text-sm text-slate-300">
        Your BLOCKVERSE world progress is safely saved in your browser.
      </p>
      <button
        type="button"
        onClick={onReturnToTitle}
        className="w-full py-3 px-4 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm cursor-pointer"
      >
        Return to Main Menu
      </button>
    </div>
  </div>
);
