import React, { useState } from 'react';
import { Compass, Feather, Shield, Volume2, VolumeX, X } from 'lucide-react';
import { GameMode, GameSettings, GraphicsQuality, TouchMode, WeatherMode } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  gameMode: GameMode;
  canSwitchGameMode: boolean;
  onChangeGameMode: (mode: GameMode) => void;
  onChange: (next: GameSettings) => void;
  onRequestGyroPermission: () => Promise<boolean>;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  gameMode,
  canSwitchGameMode,
  onChangeGameMode,
  onChange,
  onRequestGyroPermission,
  onClose,
}) => {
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

  const qualities: Array<{ value: GraphicsQuality; label: string }> = [
    { value: 'low', label: 'Low (Mobile)' },
    { value: 'medium', label: 'Medium' },
    { value: 'high', label: 'High' },
  ];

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg bg-[#111822] border border-white/15 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <h2 className="font-display text-lg font-bold text-white tracking-wide">
            World & Game Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3 rounded bg-white/8 hover:bg-white/15 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Done</span>
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[78vh] overflow-y-auto touch-pan-y">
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

          {/* Graphics Quality */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-slate-200">Graphics Quality</label>
              <span className="text-xs text-slate-400">Render distance & shadows</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {qualities.map((q) => (
                <button
                  key={q.value}
                  type="button"
                  onClick={() => update('quality', q.value)}
                  className={`py-2 px-3 rounded text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    settings.quality === q.value
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-[#1a2433] text-slate-300 hover:bg-[#233145]'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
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

          {/* Sound Volume */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-slate-200">Sound Volume</label>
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
                    <span className="font-mono-num">{Math.round(settings.volume * 100)}%</span>
                  </>
                )}
              </button>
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
        </div>
      </div>
    </div>
  );
};
