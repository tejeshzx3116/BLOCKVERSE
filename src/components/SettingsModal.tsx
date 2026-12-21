import React, { useState } from 'react';
import {
  Compass,
  Feather,
  Palette,
  Puzzle,
  Shield,
  Sliders,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { GRAPHICS_ORDER, GRAPHICS_PRESETS } from '../game/graphicsProfile';
import { GameMode, GameSettings, GraphicsQuality, TouchMode, WeatherMode } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  gameMode: GameMode;
  canSwitchGameMode: boolean;
  resolvedQuality?: GraphicsQuality;
  graphicsSummary?: string;
  currentFps?: number;
  activePackName?: string;
  activeAddonCount?: number;
  onChangeGameMode: (mode: GameMode) => void;
  onChange: (next: GameSettings) => void;
  onRequestGyroPermission: () => Promise<boolean>;
  onOpenTexturePacks: () => void;
  onOpenAddons: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  gameMode,
  canSwitchGameMode,
  resolvedQuality,
  graphicsSummary,
  currentFps,
  activePackName = 'BLOCKVERSE Default',
  activeAddonCount = 0,
  onChangeGameMode,
  onChange,
  onRequestGyroPermission,
  onOpenTexturePacks,
  onOpenAddons,
  onClose,
}) => {
  const [tab, setTab] = useState<'general' | 'graphics'>('general');
  const [gyroNotice, setGyroNotice] = useState<string | null>(null);

  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const handleToggleGyro = async () => {
    setGyroNotice(null);
    if (settings.gyroscope) {
      update('gyroscope', false);
      return;
    }
    const granted = await onRequestGyroPermission();
    if (granted) {
      update('gyroscope', true);
    } else {
      setGyroNotice('Motion sensor permission was denied or is unavailable on this browser.');
    }
  };

  const isAutoMode = (settings.graphicsMode ?? 'auto') === 'auto';
  const activeTier: GraphicsQuality = resolvedQuality ?? settings.quality;

  const touchModes: Array<{ value: TouchMode; label: string }> = [
    { value: 'auto', label: 'Auto' },
    { value: 'on', label: 'Always On' },
    { value: 'off', label: 'Off' },
  ];

  const weatherModes: Array<{ value: WeatherMode; label: string }> = [
    { value: 'dynamic', label: 'Dynamic' },
    { value: 'clear', label: 'Clear' },
    { value: 'rain', label: 'Rain' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4">
      <div className="w-full max-w-2xl bg-[#111822] border border-white/15 rounded-lg overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-white/10">
          <h2 className="font-display text-base sm:text-lg font-bold text-white tracking-wide">
            World & Game Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-3 rounded bg-white/10 hover:bg-white/18 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Done</span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 px-4 sm:px-5 py-2.5 bg-[#0d131b] border-b border-white/10">
          <button
            type="button"
            onClick={() => setTab('general')}
            className={`min-h-[36px] px-3.5 rounded text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'general'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-[#1a2433] text-slate-300 hover:bg-[#233145]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>General</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('graphics')}
            className={`min-h-[36px] px-3.5 rounded text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'graphics'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-[#1a2433] text-slate-300 hover:bg-[#233145]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Graphics & Packs</span>
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 max-h-[72vh] overflow-y-auto overscroll-contain touch-pan-y">
          {tab === 'graphics' ? (
            <>
              {/* Graphics Mode: Automatic vs Manual */}
              <div className="p-3.5 rounded-md bg-[#161f2c] border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <div className="text-sm font-semibold text-white">Graphics Mode</div>
                    <div className="text-[11px] text-slate-400">
                      {isAutoMode
                        ? `Auto detected: ${graphicsSummary || 'Adaptive'} · Live FPS scaling active`
                        : 'Manual quality selection applied immediately'}
                    </div>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className="text-xs font-bold text-emerald-400">
                      Active: {GRAPHICS_PRESETS[activeTier].label}
                    </div>
                    {typeof currentFps === 'number' && currentFps > 0 && (
                      <div className="text-[11px] text-slate-400">{currentFps} FPS</div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => update('graphicsMode', 'auto')}
                    className={`min-h-[40px] px-3 rounded text-xs font-bold transition-colors cursor-pointer ${
                      isAutoMode
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-[#1f2b3d] text-slate-300 hover:bg-[#29384f]'
                    }`}
                  >
                    Automatic (Recommended)
                  </button>
                  <button
                    type="button"
                    onClick={() => update('graphicsMode', 'manual')}
                    className={`min-h-[40px] px-3 rounded text-xs font-bold transition-colors cursor-pointer ${
                      !isAutoMode
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-[#1f2b3d] text-slate-300 hover:bg-[#29384f]'
                    }`}
                  >
                    Manual
                  </button>
                </div>
              </div>

              {/* 4 Selectable Graphics Tiers */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-slate-100">Graphics Quality</label>
                  <span className="text-[11px] text-slate-400">Applies instantly without restart</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {GRAPHICS_ORDER.map((tierId) => {
                    const preset = GRAPHICS_PRESETS[tierId];
                    const selected = isAutoMode ? activeTier === tierId : settings.quality === tierId;
                    return (
                      <button
                        key={tierId}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...settings,
                            graphicsMode: 'manual',
                            quality: tierId,
                          })
                        }
                        className={`min-h-[54px] px-2.5 py-2 rounded text-left transition-colors border cursor-pointer ${
                          selected
                            ? 'bg-emerald-500/20 border-emerald-400 text-white'
                            : 'bg-[#1a2433] border-white/10 text-slate-300 hover:bg-[#233145]'
                        }`}
                      >
                        <div className="text-xs font-bold">{preset.label}</div>
                        <div className="text-[10px] text-slate-400 leading-tight mt-0.5 line-clamp-2">
                          {preset.shortDesc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Individual Visual Effect Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  {
                    key: 'waterReflections' as const,
                    label: 'Water Reflections',
                    desc: 'Sky & sunlight sheen on water',
                    val: settings.waterReflections !== false,
                  },
                  {
                    key: 'animatedWater' as const,
                    label: 'Animated Flowing Water',
                    desc: 'Smooth surface waves, sheen & ripples',
                    val: settings.animatedWater !== false,
                  },
                  {
                    key: 'cloudDetail' as const,
                    label: 'Layered Clouds',
                    desc: 'Two-tier sunlit voxel sky clouds',
                    val: settings.cloudDetail !== false,
                  },
                  {
                    key: 'foliageDetail' as const,
                    label: 'Foliage & Biome Detail',
                    desc: 'Richer grass, leaf & AO shading',
                    val: settings.foliageDetail !== false,
                  },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => update(opt.key, !opt.val)}
                    className="p-3 rounded-md bg-[#161f2c] border border-white/10 hover:border-white/20 flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-100">{opt.label}</div>
                      <div className="text-[10px] text-slate-400 truncate">{opt.desc}</div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded text-[11px] font-bold shrink-0 ${
                        opt.val ? 'bg-emerald-500 text-slate-950' : 'bg-[#263448] text-slate-300'
                      }`}
                    >
                      {opt.val ? 'On' : 'Off'}
                    </span>
                  </button>
                ))}
              </div>

              {/* Dimensional Travel Cinematic Settings */}
              <div className="p-3.5 rounded-md bg-[#161f2c] border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <div className="text-xs font-semibold text-slate-100">Dimensional Travel Effects</div>
                    <div className="text-[10px] text-slate-400">
                      Tune 3D interdimensional particle &amp; structure density
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {(['full', 'balanced', 'reduced'] as const).map((lvl) => {
                      const active = (settings.cinematicEffects ?? 'full') === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => update('cinematicEffects', lvl)}
                          className={`px-2.5 py-1 rounded text-[11px] font-bold capitalize transition-colors cursor-pointer ${
                            active
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-[#1f2b3d] text-slate-300 hover:bg-[#29384f]'
                          }`}
                        >
                          {lvl}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-300">Cinematic Audio Volume</label>
                    <span className="font-mono-num text-xs text-purple-300">
                      {Math.round((settings.cinematicVolume ?? 0.85) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.cinematicVolume ?? 0.85}
                    onChange={(e) => update('cinematicVolume', parseFloat(e.target.value))}
                    className="w-full bv-slider"
                  />
                </div>
              </div>

              {/* Texture Pack & Add-on Manager Shortcuts */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={onOpenTexturePacks}
                  className="p-3.5 rounded-md bg-[#172430] hover:bg-[#1f3040] border border-emerald-500/35 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Palette className="w-5 h-5 text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">Texture Packs</div>
                      <div className="text-[11px] text-slate-300 truncate">{activePackName}</div>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-emerald-300 shrink-0">Manage</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenAddons}
                  className="p-3.5 rounded-md bg-[#231f1a] hover:bg-[#2f2920] border border-amber-400/35 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Puzzle className="w-5 h-5 text-amber-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">Add-ons</div>
                      <div className="text-[11px] text-slate-300">
                        {activeAddonCount} active offline
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-amber-300 shrink-0">Manage</span>
                </button>
              </div>
            </>
          ) : (
            <>
              {/* World Game Mode */}
              <div className="space-y-2.5 p-3.5 rounded-md bg-[#161f2c] border border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-medium text-slate-100">World Game Mode</label>
                  <span
                    className={`text-xs font-semibold ${
                      gameMode === 'creative' ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  >
                    Current: {gameMode === 'creative' ? 'Creative' : 'Survival'}
                  </span>
                </div>

                {canSwitchGameMode ? (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onChangeGameMode('survival')}
                        className={`py-2.5 px-3 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                          gameMode === 'survival'
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-[#1f2b3d] text-slate-300 hover:bg-[#29384f]'
                        }`}
                      >
                        <Shield className="w-3.5 h-3.5" />
                        <span>Survival</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeGameMode('creative')}
                        className={`py-2.5 px-3 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                          gameMode === 'creative'
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-[#1f2b3d] text-slate-300 hover:bg-[#29384f]'
                        }`}
                      >
                        <Feather className="w-3.5 h-3.5" />
                        <span>Creative</span>
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">
                      {gameMode === 'creative'
                        ? 'Flight, unlimited items, instant breaking, and passive mobs. Switching to Survival disables flight while keeping all builds and inventory.'
                        : 'Full survival rules: hearts, hunger, oxygen, tool mining, and hostile mobs. Switching modes never resets terrain, chests, or inventory.'}
                    </p>
                  </>
                ) : (
                  <p className="text-[11px] text-slate-400 leading-snug">
                    Start or continue a world to switch between Survival and Creative Mode at any time without losing world progress.
                  </p>
                )}
              </div>

              {/* Quick Customization Row */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onOpenTexturePacks}
                  className="min-h-[42px] px-3 rounded bg-[#16232c] hover:bg-[#1e303c] border border-white/10 text-xs font-semibold text-emerald-300 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Palette className="w-4 h-4" />
                  <span>Texture Packs</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenAddons}
                  className="min-h-[42px] px-3 rounded bg-[#231f1a] hover:bg-[#302921] border border-white/10 text-xs font-semibold text-amber-300 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Puzzle className="w-4 h-4" />
                  <span>Add-ons ({activeAddonCount})</span>
                </button>
              </div>

              {/* Camera Sensitivity */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-slate-200">Camera Sensitivity</label>
                  <span className="font-mono-num text-xs text-emerald-400">
                    {settings.sensitivity.toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={2.0}
                  step={0.1}
                  value={settings.sensitivity}
                  onChange={(e) => update('sensitivity', parseFloat(e.target.value))}
                  className="w-full bv-slider"
                />
              </div>

              {/* Gyroscope Camera Controls */}
              <div className="space-y-2.5 p-3 rounded-md bg-[#161f2c] border border-white/8">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-medium text-slate-200">
                      <Compass className="w-4 h-4 text-emerald-400" />
                      <span>Gyroscope Camera</span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Level-horizon tilt looking for mobile landscape play
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleGyro}
                    className={`px-3.5 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      settings.gyroscope
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-[#212e40] text-slate-300 hover:bg-[#2a3a50]'
                    }`}
                  >
                    {settings.gyroscope ? 'Enabled' : 'Disabled'}
                  </button>
                </div>

                {gyroNotice && <p className="text-[11px] text-amber-300">{gyroNotice}</p>}

                {settings.gyroscope && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-300">Gyroscope Sensitivity</label>
                      <span className="font-mono-num text-xs text-emerald-400">
                        {settings.gyroSensitivity.toFixed(1)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={2.0}
                      step={0.1}
                      value={settings.gyroSensitivity}
                      onChange={(e) => update('gyroSensitivity', parseFloat(e.target.value))}
                      className="w-full bv-slider"
                    />
                  </div>
                )}
              </div>

              {/* Field of View */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-slate-200">Field of View</label>
                  <span className="font-mono-num text-xs text-emerald-400">{settings.fov}°</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={100}
                  step={1}
                  value={settings.fov}
                  onChange={(e) => update('fov', parseInt(e.target.value, 10))}
                  className="w-full bv-slider"
                />
              </div>

              {/* Audio Volumes */}
              <div className="space-y-3 p-3.5 rounded-md bg-[#161f2c] border border-white/10">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-slate-100">Audio</label>
                  <button
                    type="button"
                    onClick={() => update('muted', !settings.muted)}
                    className="text-xs font-semibold text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    {settings.muted ? (
                      <>
                        <VolumeX className="w-4 h-4 text-rose-400" />
                        <span>Muted</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-4 h-4 text-emerald-400" />
                        <span>On</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-300">Master Volume</label>
                    <span className="font-mono-num text-xs text-emerald-400">
                      {Math.round(settings.volume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.volume}
                    onChange={(e) => update('volume', parseFloat(e.target.value))}
                    className="w-full bv-slider"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-300">Music Volume</label>
                    <span className="font-mono-num text-xs text-sky-400">
                      {Math.round((settings.musicVolume ?? 0.45) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.musicVolume ?? 0.45}
                    onChange={(e) => update('musicVolume', parseFloat(e.target.value))}
                    className="w-full bv-slider"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-300">Sound Effects Volume</label>
                    <span className="font-mono-num text-xs text-amber-300">
                      {Math.round((settings.sfxVolume ?? 0.8) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.sfxVolume ?? 0.8}
                    onChange={(e) => update('sfxVolume', parseFloat(e.target.value))}
                    className="w-full bv-slider"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-300">Ambient &amp; Environment</label>
                    <span className="font-mono-num text-xs text-teal-300">
                      {Math.round((settings.ambientVolume ?? 0.72) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.ambientVolume ?? 0.72}
                    onChange={(e) => update('ambientVolume', parseFloat(e.target.value))}
                    className="w-full bv-slider"
                  />
                </div>
              </div>

              {/* Touch Controls */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-slate-200">Touch Controls</label>
                  <span className="text-xs text-slate-400">On-screen joystick & buttons</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {touchModes.map((m) => (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() => update('touchMode', m.value)}
                      className={`py-2 px-3 rounded text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        settings.touchMode === m.value
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-[#1a2433] text-slate-300 hover:bg-[#233145]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Weather */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-200">Weather</label>
                <div className="grid grid-cols-3 gap-2">
                  {weatherModes.map((w) => (
                    <button
                      key={w.value}
                      type="button"
                      onClick={() => update('weatherMode', w.value)}
                      className={`py-2 px-3 rounded text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        settings.weatherMode === w.value
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-[#1a2433] text-slate-300 hover:bg-[#233145]'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Show Coordinates */}
              <div className="flex items-center justify-between pt-2 border-t border-white/10">
                <span className="text-sm font-medium text-slate-200">Show Coordinates</span>
                <button
                  type="button"
                  onClick={() => update('showCoords', !settings.showCoords)}
                  className={`px-3.5 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    settings.showCoords
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-[#1a2433] text-slate-300'
                  }`}
                >
                  {settings.showCoords ? 'Enabled' : 'Hidden'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
