import React, { useState } from 'react';
import {
  ArrowLeft,
  Award,
  Feather,
  LogOut,
  Play,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Shield,
  Skull,
} from 'lucide-react';
import { normalizeGameMode } from '../game/gameModeRules';
import { GameMode, WorldSaveData } from '../game/types';

interface MainMenuProps {
  savedWorld: WorldSaveData | null;
  onContinue: () => void;
  onNewWorld: (seed: number | undefined, mode: GameMode) => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
}

const MODE_DESCRIPTIONS: Record<GameMode, string> = {
  survival: 'Health, hunger, crafting, tool mining, and hostile mobs.',
  creative: 'Flight, unlimited blocks & items, instant break, and no damage.',
};

export const MainMenu: React.FC<MainMenuProps> = ({
  savedWorld,
  onContinue,
  onNewWorld,
  onOpenSettings,
  onOpenCredits,
}) => {
  const [showPlayOverlay, setShowPlayOverlay] = useState(false);
  const [showNewWorldPanel, setShowNewWorldPanel] = useState(!savedWorld);
  const [selectedMode, setSelectedMode] = useState<GameMode>('survival');
  const [seedText, setSeedText] = useState('');

  const savedMode: GameMode = savedWorld ? normalizeGameMode(savedWorld.gameMode) : 'survival';

  const handleOpenPlay = () => {
    setShowNewWorldPanel(!savedWorld);
    setShowPlayOverlay(true);
  };

  const handleStartNew = () => {
    const parsed = seedText.trim() ? parseInt(seedText.trim(), 10) : undefined;
    onNewWorld(Number.isFinite(parsed) ? parsed : undefined, selectedMode);
  };

  return (
    <div className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between px-4 py-5 sm:py-8">
      {/* Subtle top & bottom sky legibility feathering — never darkens or covers the 3D world */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-32"
        style={{
          background:
            'linear-gradient(180deg, rgba(8, 22, 40, 0.42) 0%, rgba(8, 22, 40, 0) 100%)',
        }}
      />
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 h-24"
        style={{
          background:
            'linear-gradient(0deg, rgba(8, 22, 40, 0.48) 0%, rgba(8, 22, 40, 0) 100%)',
        }}
      />

      {/* Top Floating BLOCKVERSE Logo */}
      <div className="relative z-10 text-center pt-1 sm:pt-3 select-none">
        <h1
          className="font-display text-4xl sm:text-6xl font-bold tracking-[0.16em] text-white"
          style={{
            textShadow:
              '0 4px 0 rgba(12, 24, 42, 0.78), 0 10px 28px rgba(8, 18, 34, 0.65)',
            textWrap: 'balance',
          }}
        >
          BLOCKVERSE
        </h1>
      </div>

      {/* Center: Either compact home buttons OR clean Play overlay */}
      <div className="relative z-10 flex-1 flex items-center justify-center my-2">
        {!showPlayOverlay ? (
          <nav
            aria-label="Main Menu"
            className="pointer-events-auto w-full max-w-[260px] sm:max-w-[290px] flex flex-col gap-2.5 sm:gap-3"
          >
            <button
              type="button"
              onClick={handleOpenPlay}
              className="w-full py-3.5 sm:py-4 px-6 rounded-md bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] border-b-4 border-emerald-700 text-slate-950 font-display font-bold text-base sm:text-lg tracking-[0.12em] flex items-center justify-center gap-2.5 shadow-[0_10px_24px_rgba(6,24,18,0.45)] transition-all whitespace-nowrap cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>PLAY</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="w-full py-3 px-6 rounded-md bg-[#0f1b2d]/82 hover:bg-[#162740]/90 active:scale-[0.98] border border-white/22 border-b-[3px] border-b-[#070d16] text-white font-display font-semibold text-sm sm:text-base tracking-[0.12em] flex items-center justify-center gap-2.5 shadow-[0_8px_20px_rgba(7,16,30,0.42)] transition-all whitespace-nowrap cursor-pointer"
            >
              <Settings className="w-4 h-4 text-sky-300" />
              <span>SETTINGS</span>
            </button>

            <button
              type="button"
              onClick={onOpenCredits}
              className="w-full py-3 px-6 rounded-md bg-[#0f1b2d]/82 hover:bg-[#162740]/90 active:scale-[0.98] border border-white/22 border-b-[3px] border-b-[#070d16] text-white font-display font-semibold text-sm sm:text-base tracking-[0.12em] flex items-center justify-center gap-2.5 shadow-[0_8px_20px_rgba(7,16,30,0.42)] transition-all whitespace-nowrap cursor-pointer"
            >
              <Award className="w-4 h-4 text-amber-300" />
              <span>CREDITS</span>
            </button>
          </nav>
        ) : (
          <div className="pointer-events-auto w-full max-w-md max-h-[72vh] overflow-y-auto rounded-lg bg-[#0d1624]/92 border border-white/20 p-4 sm:p-5 flex flex-col gap-3.5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <button
                type="button"
                onClick={() => setShowPlayOverlay(false)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#182538] hover:bg-[#22344f] border border-white/12 text-xs font-semibold text-slate-100 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-emerald-400" />
                <span>Back</span>
              </button>
              <h2 className="font-display text-base sm:text-lg font-bold tracking-wider text-white">
                PLAY WORLD
              </h2>
              <div className="w-[62px]" aria-hidden="true" />
            </div>

            {savedWorld && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={onContinue}
                  className="w-full py-3 px-5 rounded bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Continue World</span>
                </button>
                <div className="text-center text-xs text-slate-300 font-mono-num">
                  <span
                    className={
                      savedMode === 'creative'
                        ? 'text-amber-300 font-semibold'
                        : 'text-emerald-300 font-semibold'
                    }
                  >
                    {savedMode === 'creative' ? 'Creative' : 'Survival'}
                  </span>
                  {' · '}Day {savedWorld.dayCount} · Seed {savedWorld.seed} ·{' '}
                  {savedWorld.modifiedBlocks.length} blocks edited
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewWorldPanel((v) => !v)}
                  className="w-full py-2.5 px-4 rounded bg-[#182538] hover:bg-[#22344f] border border-white/12 text-slate-100 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-emerald-400" />
                  <span>{showNewWorldPanel ? 'Hide New World Options' : 'Create New World'}</span>
                </button>
              </div>
            )}

            {showNewWorldPanel && (
              <div className="p-3.5 rounded bg-[#09101a] border border-white/12 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    {savedWorld ? 'New World Mode' : 'Choose Game Mode'}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {savedWorld ? 'Replaces current save' : 'Changeable in Settings'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedMode('survival')}
                    className={`py-2.5 px-3 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                      selectedMode === 'survival'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-[#1a2433] text-slate-300 hover:bg-[#233145]'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>Survival</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedMode('creative')}
                    className={`py-2.5 px-3 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                      selectedMode === 'creative'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-[#1a2433] text-slate-300 hover:bg-[#233145]'
                    }`}
                  >
                    <Feather className="w-3.5 h-3.5" />
                    <span>Creative</span>
                  </button>
                </div>

                <p className="text-[11px] text-slate-300 leading-snug">
                  {MODE_DESCRIPTIONS[selectedMode]}
                </p>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="Optional seed (e.g. 42088)"
                    value={seedText}
                    onChange={(e) => setSeedText(e.target.value)}
                    className="flex-1 min-w-0 px-2.5 py-2 rounded bg-[#111a27] border border-white/12 text-xs text-white placeholder-slate-400 outline-none focus:border-emerald-400 font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={handleStartNew}
                    className="px-4 py-2 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    {savedWorld ? 'Create' : `Play ${selectedMode === 'creative' ? 'Creative' : 'Survival'}`}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Version Info */}
      <div className="relative z-10 text-center pb-0.5 select-none">
        <span
          className="text-xs font-semibold tracking-[0.22em] text-white/90"
          style={{ textShadow: '0 2px 8px rgba(8, 18, 34, 0.8)' }}
        >
          BLOCKVERSE v1.0
        </span>
      </div>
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
