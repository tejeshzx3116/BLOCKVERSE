import React from 'react';
import { Backpack, CloudRain, Compass, Feather, Moon, Pause, Sun, Wind } from 'lucide-react';
import { getItemDef } from '../game/blocks';
import { getModeCapabilities } from '../game/gameModeRules';
import { getItemIconUrl } from '../game/textures';
import { GameSettings, HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  settings: GameSettings;
  showTouchControls: boolean;
  damageFlash: boolean;
  onSelectHotbar: (idx: number) => void;
  onOpenInventory: () => void;
  onOpenPause: () => void;
  onSkipCinematic?: () => void;
}

function HeartIcon({ fill }: { fill: 'full' | 'half' | 'empty' }) {
  return (
    <svg
      viewBox="0 0 12 12"
      className="w-2.5 h-2.5 sm:w-3 sm:h-3 md:w-3.5 md:h-3.5 shrink-0"
      aria-hidden="true"
    >
      <path
        d="M2 2h3v1h2V2h3v1h1v3h-1v1H9v1H8v1H7v1H5V9H4V8H3V7H2V6H1V3h1V2z"
        fill="#141820"
      />
      {fill === 'full' && (
        <path
          d="M2 3h2v1h1v1h2V4h1V3h2v3H9v1H8v1H7v1H5V8H4V7H3V6H2V3z"
          fill="#ef4444"
        />
      )}
      {fill === 'half' && (
        <path
          d="M2 3h2v1h1v1h1v4H5V8H4V7H3V6H2V3z"
          fill="#ef4444"
        />
      )}
      {fill === 'full' && <rect x="3" y="4" width="1" height="1" fill="#fca5a5" />}
    </svg>
  );
}

function ArmorIcon({ fill }: { fill: 'full' | 'half' | 'empty' }) {
  return (
    <svg
      viewBox="0 0 12 12"
      className="w-2.5 h-2.5 sm:w-3 sm:h-3 md:w-3.5 md:h-3.5 shrink-0"
      aria-hidden="true"
    >
      <path d="M2 1h8v5H9v2H8v1H7v1H5V9H4V8H3V6H2V1z" fill="#141820" />
      {fill === 'full' && <path d="M3 2h6v4H8v2H7v1H5V8H4V6H3V2z" fill="#94a3b8" />}
      {fill === 'half' && <path d="M3 2h3v7H5V8H4V6H3V2z" fill="#94a3b8" />}
      {fill !== 'empty' && <rect x="4" y="3" width="2" height="2" fill="#e2e8f0" />}
    </svg>
  );
}

function HungerIcon({ fill }: { fill: 'full' | 'half' | 'empty' }) {
  return (
    <svg
      viewBox="0 0 12 12"
      className="w-2.5 h-2.5 sm:w-3 sm:h-3 md:w-3.5 md:h-3.5 shrink-0"
      aria-hidden="true"
    >
      <path
        d="M5 1h4v1h2v4h-1v1H8v1H6v1H5v1H3v1H1V9h1V8h1V6h1V4h1V1z"
        fill="#141820"
      />
      {fill !== 'empty' && (
        <path
          d={
            fill === 'full'
              ? 'M6 2h3v1h1v3H9v1H7v1H6V7H5V5h1V2z'
              : 'M6 2h2v5H6V6H5V5h1V2z'
          }
          fill="#d97706"
        />
      )}
      {fill === 'full' && <rect x="7" y="3" width="1" height="1" fill="#fde68a" />}
      <rect x="2" y="9" width="2" height="1" fill={fill === 'empty' ? '#334155' : '#e2e8f0'} />
    </svg>
  );
}

function BubbleIcon({ state }: { state: 'full' | 'pop' | 'empty' }) {
  return (
    <svg
      viewBox="0 0 12 12"
      className="w-2.5 h-2.5 sm:w-3 sm:h-3 md:w-3.5 md:h-3.5 shrink-0"
      aria-hidden="true"
    >
      {state === 'full' && (
        <>
          <circle
            cx="6"
            cy="6"
            r="4.6"
            fill="#0ea5e9"
            fillOpacity="0.35"
            stroke="#38bdf8"
            strokeWidth="1.2"
          />
          <rect x="4" y="3.5" width="2" height="1.5" rx="0.5" fill="#e0f2fe" />
        </>
      )}
      {state === 'pop' && (
        <>
          <circle
            cx="6"
            cy="6"
            r="4.4"
            fill="none"
            stroke="#7dd3fc"
            strokeWidth="1.1"
            strokeDasharray="3 2"
          />
          <circle cx="4.5" cy="4.5" r="0.9" fill="#e0f2fe" />
        </>
      )}
      {state === 'empty' && (
        <circle
          cx="6"
          cy="6"
          r="4.2"
          fill="none"
          stroke="rgba(148,163,184,0.28)"
          strokeWidth="1"
        />
      )}
    </svg>
  );
}

function durabilityColor(ratio: number): string {
  if (ratio > 0.5) return '#34d399';
  if (ratio > 0.22) return '#f59e0b';
  return '#f43f5e';
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  settings,
  showTouchControls,
  damageFlash,
  onSelectHotbar,
  onOpenInventory,
  onOpenPause,
  onSkipCinematic,
}) => {
  const stopTouch = (e: React.TouchEvent) => {
    e.stopPropagation();
  };

  // During the 3D interdimensional travel cinematic, keep the full viewport unobstructed.
  // Skip appears only on subsequent completed trips once destination chunks are ready.
  if (hud.cinematicActive) {
    return (
      <div className="fixed inset-0 pointer-events-none z-40 select-none">
        {hud.cinematicCanSkip && onSkipCinematic && (
          <button
            type="button"
            onTouchStart={stopTouch}
            onClick={onSkipCinematic}
            className="absolute pointer-events-auto rounded-md border border-white/25 bg-[#0b1118]/65 hover:bg-[#172230]/85 px-4 py-2 text-xs font-semibold tracking-wider uppercase text-slate-100 backdrop-blur-sm transition-colors cursor-pointer"
            style={{
              bottom: 'max(18px, env(safe-area-inset-bottom))',
              right: 'max(18px, env(safe-area-inset-right))',
            }}
            aria-label="Skip dimensional travel cinematic"
          >
            Skip
          </button>
        )}
      </div>
    );
  }

  const selectedSlot = hud.inventory[hud.selectedHotbar];
  const selectedDef = getItemDef(selectedSlot?.item ?? null);
  const isNight = hud.timeLabel === 'Night';
  const hasCompass = hud.inventory.some((s) => s.item === 'compass');
  const xpRatio = Math.max(0, Math.min(1, hud.xpToNext > 0 ? hud.xp / hud.xpToNext : 0));
  const showSurvivalVitals = getModeCapabilities(hud.gameMode).showSurvivalVitalsHud;
  const showOxygen = showSurvivalVitals && (hud.isUnderwater || hud.oxygen < hud.maxOxygen);

  return (
    <div className="fixed inset-0 pointer-events-none z-30 select-none">
      {/* Underwater tint */}
      {hud.isUnderwater && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-200"
          style={{ backgroundColor: 'rgba(18, 86, 158, 0.34)' }}
        />
      )}

      {/* Burning ember edge vignette */}
      {hud.isBurning && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 70px 20px rgba(249, 115, 22, 0.52)',
          }}
        />
      )}

      {/* Damage vignette flash */}
      {damageFlash && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 84px 26px rgba(220, 38, 38, 0.58)',
          }}
        />
      )}

      {/* Portal lock-in shimmer (strictly matched to the active physical portal kind) */}
      {(hud.portalProgress ?? 0) > 0.01 && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-100"
          style={{
            opacity: Math.min(0.88, (hud.portalProgress ?? 0) * 0.92),
            background:
              hud.portalKind === 'end'
                ? 'radial-gradient(circle at center, rgba(216,180,254,0.12) 0%, rgba(126,34,206,0.44) 55%, rgba(30,27,75,0.72) 100%)'
                : hud.portalKind === 'void'
                  ? 'radial-gradient(circle at center, rgba(56,189,248,0.08) 0%, rgba(76,86,166,0.44) 55%, rgba(10,12,28,0.78) 100%)'
                  : hud.dimension === 'inferno'
                    ? 'radial-gradient(circle at center, rgba(56,189,248,0.08) 0%, rgba(14,165,233,0.34) 60%, rgba(250,204,21,0.52) 100%)'
                    : 'radial-gradient(circle at center, rgba(168,85,247,0.12) 0%, rgba(126,34,206,0.40) 60%, rgba(234,88,12,0.58) 100%)',
          }}
        />
      )}

      {/* Top-Left: Compact translucent coordinates & biome */}
      <div
        className="absolute flex flex-col gap-0.5 bg-[#0b1118]/62 border border-white/14 rounded px-2.5 py-1 text-[11px] text-slate-100"
        style={{
          top: 'max(8px, env(safe-area-inset-top))',
          left: 'max(10px, env(safe-area-inset-left))',
        }}
      >
        <div className="flex items-center gap-1.5 font-medium whitespace-nowrap leading-tight">
          {hud.isRaining ? (
            <CloudRain className="w-3.5 h-3.5 text-sky-300 shrink-0" />
          ) : isNight ? (
            <Moon className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
          ) : (
            <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          )}
          {hud.dimension === 'inferno' && (
            <span className="rounded bg-orange-600/35 border border-orange-400/50 px-1 py-0 text-[9px] font-bold tracking-wide text-orange-200">
              INF
            </span>
          )}
          {hud.dimension === 'void' && (
            <span className="rounded bg-violet-700/40 border border-violet-400/50 px-1 py-0 text-[9px] font-bold tracking-wide text-violet-200">
              VOID
            </span>
          )}
          {hud.dimension === 'end' && (
            <span className="rounded bg-fuchsia-800/45 border border-fuchsia-400/50 px-1 py-0 text-[9px] font-bold tracking-wide text-fuchsia-200">
              END
            </span>
          )}
          <span
            className={
              hud.dimension === 'inferno'
                ? 'text-orange-300 font-semibold'
                : hud.dimension === 'void'
                  ? 'text-violet-300 font-semibold'
                  : hud.dimension === 'end'
                    ? 'text-fuchsia-300 font-semibold'
                    : 'text-emerald-300 font-semibold'
            }
          >
            {hud.biome}
          </span>
          <span className="text-slate-400">·</span>
          <span
            className={
              hud.gameMode === 'creative'
                ? 'text-amber-300 font-semibold'
                : 'text-slate-300'
            }
          >
            {hud.gameMode === 'creative' ? 'Creative' : 'Survival'}
          </span>
          <span className="text-slate-400 hidden sm:inline">·</span>
          <span className="text-slate-200 hidden sm:inline">
            {hud.dimension === 'inferno'
              ? 'Inferno'
              : hud.dimension === 'void'
                ? 'Cosmic Abyss'
                : hud.dimension === 'end'
                  ? 'The End'
                  : `Day ${hud.dayCount} · ${hud.isRaining ? 'Rain' : hud.timeLabel}`}
          </span>
        </div>
        {hud.dimension === 'void' && hud.gravityMode && hud.gravityMode !== 'normal' && (
          <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-violet-200 bg-violet-950/75 border border-violet-500/40 rounded px-2 py-0.5 whitespace-nowrap">
            <span>{hud.gravityLabel}</span>
            {hud.unstableCountdown !== undefined && (
              <span className="font-mono-num text-violet-300">{hud.unstableCountdown}s</span>
            )}
          </div>
        )}
        {(settings.showCoords || hasCompass) && (
          <div className="flex items-center gap-2 font-mono-num text-[10px] text-slate-300 whitespace-nowrap leading-tight">
            {settings.showCoords && (
              <span>
                {hud.position.x}, {hud.position.y}, {hud.position.z}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-0.5 ${
                hasCompass ? 'text-amber-300 font-semibold' : 'text-slate-400'
              }`}
            >
              <Compass className="w-2.5 h-2.5" />
              {hud.compassHeading}
            </span>
          </div>
        )}
      </div>

      {hud.endBoss && !hud.endBoss.defeated && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-30 pointer-events-none flex flex-col items-center gap-1 w-[min(440px,72vw)]"
          style={{ top: 'max(10px, env(safe-area-inset-top))' }}
        >
          <div className="w-full flex items-baseline justify-between px-0.5 text-[11px] sm:text-xs font-bold tracking-wide text-violet-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
            <span className="flex items-center gap-1.5">
              <span>{hud.endBoss.name}</span>
              {hud.endBoss.phaseLabel && (
                <span className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-violet-300/90">
                  {hud.endBoss.phaseLabel}
                </span>
              )}
            </span>
            <span className="flex items-center gap-2 font-mono-num text-[10px] sm:text-[11px] text-violet-200/95">
              <span>
                Spheres {hud.endBoss.crystalsAlive}/{hud.endBoss.crystalsTotal}
              </span>
              <span>
                {hud.endBoss.hp}/{hud.endBoss.maxHp}
              </span>
            </span>
          </div>
          <div className="w-full h-2.5 sm:h-3 rounded-sm bg-[#0f061d]/92 border border-violet-400/65 overflow-hidden shadow-[0_2px_12px_rgba(109,40,217,0.55)]">
            <div
              className={`h-full transition-[width] duration-150 ease-out ${
                hud.endBoss.shieldsActive
                  ? 'bg-gradient-to-r from-indigo-700 via-violet-500 to-fuchsia-400'
                  : 'bg-gradient-to-r from-purple-700 via-fuchsia-500 to-rose-400'
              }`}
              style={{
                width: `${Math.max(0, Math.min(100, (hud.endBoss.hp / Math.max(1, hud.endBoss.maxHp)) * 100))}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Top-Right: Reliable Inventory & Pause buttons (above touch look layer) */}
      <div
        className="absolute flex items-center gap-2 pointer-events-auto"
        onTouchStart={stopTouch}
        style={{
          top: 'max(8px, env(safe-area-inset-top))',
          right: 'max(10px, env(safe-area-inset-right))',
        }}
      >
        {hud.activeEffects.length > 0 && (
          <div className="hidden md:flex items-center gap-1 pointer-events-none mr-1">
            {hud.activeEffects.map((eff) => (
              <div
                key={eff.type}
                className="bg-[#0b1118]/68 border border-cyan-400/30 rounded px-2 py-0.5 text-[10px] text-cyan-200 font-medium whitespace-nowrap"
              >
                {eff.label}{' '}
                <span className="font-mono-num text-cyan-300">{Math.ceil(eff.remaining)}s</span>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onTouchStart={stopTouch}
          onClick={onOpenInventory}
          className="h-11 min-w-11 px-3 rounded-md bg-[#0b1118]/70 hover:bg-[#172230]/90 active:bg-emerald-600/70 border border-white/20 text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="Inventory & Crafting (E)"
          aria-label="Open Inventory"
        >
          <Backpack className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="sm:hidden">Inv</span>
          <span className="hidden sm:inline">Inventory</span>
        </button>

        <button
          type="button"
          onTouchStart={stopTouch}
          onClick={onOpenPause}
          className="h-11 w-11 rounded-md bg-[#0b1118]/70 hover:bg-[#172230]/90 active:bg-white/25 border border-white/20 text-slate-100 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          title="Pause Game (Esc)"
          aria-label="Pause Game"
        >
          <Pause className="w-4 h-4" />
        </button>
      </div>

      {/* Compact Toast Notice */}
      {hud.toastMessage && (
        <div
          className="absolute left-1/2 -translate-x-1/2 bg-[#0b1118]/86 border border-emerald-400/35 px-3 py-1 rounded text-[11px] font-medium text-emerald-200 whitespace-nowrap"
          style={{ top: 'max(10px, env(safe-area-inset-top))' }}
        >
          {hud.toastMessage}
        </div>
      )}

      {/* Center: Clean Fixed Crosshair (Center remains unobstructed) */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
        <div className="relative w-7 h-7 flex items-center justify-center">
          <div className="w-3.5 h-[2px] bg-white/92 shadow-[0_0_2px_rgba(0,0,0,0.95)]" />
          <div className="absolute w-[2px] h-3.5 bg-white/92 shadow-[0_0_2px_rgba(0,0,0,0.95)]" />

          {hud.miningProgress > 0.01 && (
            <svg className="absolute inset-0 w-7 h-7 -rotate-90" viewBox="0 0 36 36">
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="rgba(0,0,0,0.5)"
                strokeWidth="3.5"
              />
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke={hud.miningCanHarvest === false ? '#f59e0b' : '#4ade80'}
                strokeWidth="3"
                strokeDasharray={88}
                strokeDashoffset={88 * (1 - hud.miningProgress)}
              />
            </svg>
          )}

          {hud.miningProgress <= 0.01 && (hud.weaponCharge ?? 0) > 0.02 && (
            <svg className="absolute inset-0 w-7 h-7 -rotate-90" viewBox="0 0 36 36">
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="rgba(0,0,0,0.45)"
                strokeWidth="3"
              />
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke={(hud.weaponCharge ?? 0) >= 0.85 ? '#38bdf8' : '#facc15'}
                strokeWidth="2.8"
                strokeDasharray={88}
                strokeDashoffset={88 * (1 - (hud.weaponCharge ?? 0))}
              />
            </svg>
          )}

          {hud.weaponActionKind === 'crossbow' && hud.crossbowLoaded && (
            <div className="absolute -bottom-1.5 w-1.5 h-1.5 rounded-full bg-sky-400 shadow-[0_0_4px_rgba(56,189,248,0.9)]" />
          )}
        </div>

        {/* Subtle target feedback only while actively aiming at a creature or workstation */}
        {hud.targetCreatureName &&
        hud.targetCreatureHp !== null &&
        hud.targetCreatureMaxHp !== null ? (
          <div className="mt-2 bg-[#0b1118]/72 border border-white/14 rounded px-2 py-0.5 flex flex-col items-center gap-0.5">
            <span className="text-[10px] font-semibold text-slate-100 whitespace-nowrap leading-tight">
              {hud.targetCreatureName}
            </span>
            <div className="w-20 h-1 bg-slate-800 rounded-xs overflow-hidden">
              <div
                className="h-full bg-rose-500 transition-all duration-100"
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(100, (hud.targetCreatureHp / hud.targetCreatureMaxHp) * 100)
                  )}%`,
                }}
              />
            </div>
            {hud.targetCreatureInteractHint && (
              <span className="text-[9px] text-emerald-300 font-medium whitespace-nowrap leading-tight">
                {showTouchControls ? 'Tap Place: ' : 'R-Click: '}
                {hud.targetCreatureInteractHint}
              </span>
            )}
          </div>
        ) : hud.targetBlockInteractHint && hud.miningProgress <= 0.02 ? (
          <div className="mt-2 bg-[#0b1118]/72 border border-emerald-400/35 px-2 py-0.5 rounded text-[10px] text-emerald-200 whitespace-nowrap">
            {showTouchControls ? 'Tap Place: ' : 'Right-Click: '}
            {hud.targetBlockInteractHint}
          </div>
        ) : null}
      </div>

      {/* Bottom-Center: Clean Minecraft-style Survival Stack locked to Hotbar width */}
      <div
        className="absolute left-1/2 -translate-x-1/2 w-fit max-w-[calc(100vw-20px)] flex flex-col items-center gap-0.5 sm:gap-1"
        style={{
          bottom: showTouchControls
            ? 'max(6px, env(safe-area-inset-bottom))'
            : 'max(12px, env(safe-area-inset-bottom))',
        }}
      >
        {/* Subtle held item name & active movement state */}
        <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-white/95 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] h-3.5 whitespace-nowrap">
          <span>{selectedDef ? selectedDef.name : ''}</span>
          {hud.ridingMobName ? (
            <span className="text-amber-300">
              · Riding {hud.ridingMobName} ({showTouchControls ? 'Sneak' : 'C'} to dismount)
            </span>
          ) : hud.isFlying ? (
            <span className="inline-flex items-center gap-0.5 text-amber-300">
              <Feather className="w-3 h-3" /> Flying
            </span>
          ) : hud.isGliding ? (
            <span className="inline-flex items-center gap-0.5 text-sky-300">
              <Wind className="w-3 h-3" /> Gliding
            </span>
          ) : hud.isCrouching ? (
            <span className="text-amber-200">· Sneak</span>
          ) : hud.isSprinting ? (
            <span className="text-emerald-200">· Sprint</span>
          ) : null}
        </div>

        {/* Survival Vitals (Hidden in Creative Mode for a clean unobstructed building HUD) */}
        {showSurvivalVitals && (
          <>
            {/* Armor (left) & Oxygen Bubbles (right) row — only rendered when active */}
            {(hud.armorDefense > 0 || showOxygen) && (
              <div className="w-full flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-px">
                  {hud.armorDefense > 0 &&
                    Array.from({ length: 10 }).map((_, i) => {
                      const val = hud.armorDefense - i * 2;
                      const fill = val >= 2 ? 'full' : val === 1 ? 'half' : 'empty';
                      return <ArmorIcon key={i} fill={fill} />;
                    })}
                </div>
                <div
                  className="flex items-center gap-px"
                  aria-label={`Oxygen ${Math.ceil(hud.oxygen)} of ${hud.maxOxygen}`}
                >
                  {showOxygen &&
                    Array.from({ length: 10 }).map((_, i) => {
                      const bubbleIdx = 9 - i;
                      const diff = hud.oxygen - bubbleIdx;
                      const state = diff >= 0.85 ? 'full' : diff >= 0.2 ? 'pop' : 'empty';
                      return <BubbleIcon key={i} state={state} />;
                    })}
                </div>
              </div>
            )}

            {/* Health Hearts (left) & Hunger Drumsticks (right) */}
            <div className="w-full flex items-center justify-between gap-2 px-0.5">
              <div
                className="flex items-center gap-px"
                aria-label={`Health ${hud.health} of ${hud.maxHealth}`}
              >
                {Array.from({ length: 10 }).map((_, i) => {
                  const hpVal = hud.health - i * 2;
                  const fill = hpVal >= 2 ? 'full' : hpVal === 1 ? 'half' : 'empty';
                  return <HeartIcon key={i} fill={fill} />;
                })}
              </div>
              <div
                className="flex items-center gap-px"
                aria-label={`Hunger ${hud.hunger} of ${hud.maxHunger}`}
              >
                {Array.from({ length: 10 }).map((_, i) => {
                  const hVal = hud.hunger - (9 - i) * 2;
                  const fill = hVal >= 2 ? 'full' : hVal === 1 ? 'half' : 'empty';
                  return <HungerIcon key={i} fill={fill} />;
                })}
              </div>
            </div>

            {/* Classic Minecraft XP Bar with Level centered cleanly above */}
            <div className="relative w-full px-0.5 pt-2">
              <span
                className="absolute -top-0.5 left-1/2 -translate-x-1/2 font-mono-num text-[10px] sm:text-[11px] font-bold text-lime-300 leading-none pointer-events-none"
                style={{ textShadow: '0 1px 2px rgba(0,0,0,1), 0 0 3px rgba(0,0,0,0.9)' }}
              >
                {hud.level}
              </span>
              <div className="w-full h-1.5 bg-[#0b1118]/80 border border-white/18 rounded-xs overflow-hidden">
                <div
                  className="h-full bg-lime-400 transition-all duration-150"
                  style={{ width: `${Math.round(xpRatio * 100)}%` }}
                />
              </div>
            </div>
          </>
        )}

        {/* Clean Responsive 9-Slot Hotbar + Equipped Off-hand Slot */}
        <div className="flex items-center gap-1.5 pointer-events-auto" onTouchStart={stopTouch}>
          {hud.equipment.offhand?.item && hud.equipment.offhand.count > 0 && (() => {
            const off = hud.equipment.offhand;
            const offIcon = getItemIconUrl(off.item);
            const offHasDur =
              off.maxDurability !== undefined &&
              off.durability !== undefined &&
              off.durability < off.maxDurability;
            const offDurRatio = offHasDur
              ? Math.max(0, Math.min(1, (off.durability ?? 0) / (off.maxDurability ?? 1)))
              : 1;
            return (
              <button
                type="button"
                onTouchStart={stopTouch}
                onClick={onOpenInventory}
                aria-label="Equipped Off-hand item"
                title={`Off-hand: ${getItemDef(off.item)?.name ?? ''}`}
                className="relative p-1 rounded-md bg-[#0b1118]/78 border border-amber-300/45 flex items-center justify-center cursor-pointer"
              >
                <div className="relative w-[clamp(27px,4.55vw,44px)] h-[clamp(27px,4.55vw,44px)] rounded-sm bg-[#182230]/85 border border-white/14 flex items-center justify-center">
                  {offIcon && (
                    <img
                      src={offIcon}
                      alt=""
                      className="w-[74%] h-[74%] pixelated pointer-events-none"
                    />
                  )}
                  {off.count > 1 && (
                    <span
                      className="absolute bottom-0 right-0.5 font-mono-num text-[9px] sm:text-[10px] font-bold text-white leading-none"
                      style={{ textShadow: '0 1px 2px rgba(0,0,0,1)' }}
                    >
                      {off.count}
                    </span>
                  )}
                  {offHasDur && (
                    <div className="absolute bottom-0.5 left-1 right-1 h-[2.5px] bg-black/75 rounded-xs overflow-hidden">
                      <div
                        className="h-full"
                        style={{
                          width: `${Math.round(offDurRatio * 100)}%`,
                          backgroundColor: durabilityColor(offDurRatio),
                        }}
                      />
                    </div>
                  )}
                </div>
              </button>
            );
          })()}
          <div className="flex items-center gap-0.5 sm:gap-1 p-1 rounded-md bg-[#0b1118]/72 border border-white/18">
          {hud.inventory.slice(0, 9).map((slot, idx) => {
            const active = idx === hud.selectedHotbar;
            const iconUrl = getItemIconUrl(slot.item);
            const hasDurability =
              slot.maxDurability !== undefined &&
              slot.durability !== undefined &&
              slot.durability < slot.maxDurability;
            const durRatio = hasDurability
              ? Math.max(0, Math.min(1, (slot.durability ?? 0) / (slot.maxDurability ?? 1)))
              : 1;

            return (
              <button
                key={idx}
                type="button"
                onTouchStart={stopTouch}
                onClick={() => onSelectHotbar(idx)}
                className={`relative w-[clamp(27px,4.55vw,44px)] h-[clamp(27px,4.55vw,44px)] rounded-sm flex items-center justify-center transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-500/28 border-2 border-emerald-300'
                    : 'bg-[#141d28]/78 border border-white/14 hover:border-white/32'
                }`}
                aria-label={`Hotbar slot ${idx + 1}`}
              >
                {!showTouchControls && (
                  <span className="absolute top-0.5 left-1 text-[8px] font-mono-num text-slate-400">
                    {idx + 1}
                  </span>
                )}
                {iconUrl && (
                  <img
                    src={iconUrl}
                    alt=""
                    className="w-[74%] h-[74%] pixelated pointer-events-none"
                  />
                )}
                {slot.count > 1 && (
                  <span
                    className="absolute bottom-0 right-0.5 font-mono-num text-[9px] sm:text-[10px] font-bold text-white leading-none"
                    style={{ textShadow: '0 1px 2px rgba(0,0,0,1)' }}
                  >
                    {slot.count}
                  </span>
                )}
                {hasDurability && (
                  <div className="absolute bottom-0.5 left-1 right-1 h-[2.5px] bg-black/75 rounded-xs overflow-hidden">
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
          })}
          </div>
        </div>

        {/* Desktop controls hint only when not on touch device */}
        {!showTouchControls && !hud.pointerLocked && (
          <div className="hidden md:block text-[11px] text-slate-300 bg-[#0b1118]/72 border border-white/10 rounded px-2.5 py-0.5 whitespace-nowrap">
            {hud.gameMode === 'creative'
              ? 'Click world to look · WASD move · Double-Space fly · Space/Shift up/down · L-Click instant break · R-Click place · E Creative items'
              : 'Click world to look · WASD move · Space jump · Shift sprint · C sneak · Q drop · L-Click mine · R-Click use · E inventory'}
          </div>
        )}
      </div>
    </div>
  );
};
