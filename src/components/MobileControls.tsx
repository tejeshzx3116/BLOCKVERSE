import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Feather, Hammer, Layers, RotateCw, Shield, X } from 'lucide-react';
import { GameMode } from '../game/types';

interface MobileControlsProps {
  gameMode: GameMode;
  isFlying: boolean;
  isCrouching: boolean;
  onJoystick: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onAction: (action: 'jump' | 'mine' | 'crouch' | 'fly_up' | 'fly_down', active: boolean) => void;
  onToggleFlight: () => void;
  onPlaceOrUse: () => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  gameMode,
  isFlying,
  isCrouching,
  onJoystick,
  onLookDelta,
  onAction,
  onToggleFlight,
  onPlaceOrUse,
}) => {
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyTouchId = useRef<number | null>(null);
  const lookTouchId = useRef<number | null>(null);
  const jumpTouchId = useRef<number | null>(null);
  const mineTouchId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastMinePos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastTouchActionMs = useRef<number>(0);

  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);
  const [mineHeld, setMineHeld] = useState(false);
  const [jumpHeld, setJumpHeld] = useState(false);
  const [flyDownHeld, setFlyDownHeld] = useState(false);
  const [isCompactPortrait, setIsCompactPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 560 : false
  );

  // Reset held vertical flight states cleanly whenever flight turns off
  useEffect(() => {
    if (!isFlying) {
      setFlyDownHeld(false);
      onAction('fly_up', false);
      onAction('fly_down', false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFlying]);

  // Automatically adapt control clearance on orientation or resize changes so controls never overlap the hotbar
  useEffect(() => {
    const syncLayout = () => {
      setIsCompactPortrait(window.innerWidth < 560);
    };
    window.addEventListener('resize', syncLayout);
    window.addEventListener('orientationchange', syncLayout);
    return () => {
      window.removeEventListener('resize', syncLayout);
      window.removeEventListener('orientationchange', syncLayout);
    };
  }, []);

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const maxRadius = Math.max(30, rect.width * 0.36);
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnobOffset({ x: dx, y: dy });
    // Invert Y so pushing up = +1 forward
    onJoystick(dx / maxRadius, -dy / maxRadius);
  };

  const handleJoyStart = (e: React.TouchEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (joyTouchId.current !== null) return;
    const t = e.changedTouches[0];
    joyTouchId.current = t.identifier;
    setJoyActive(true);
    updateJoystick(t.clientX, t.clientY);
  };

  const handleJoyMove = (e: React.TouchEvent) => {
    e.preventDefault();
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === joyTouchId.current) {
        updateJoystick(t.clientX, t.clientY);
        break;
      }
    }
  };

  const handleJoyEnd = (e: React.TouchEvent) => {
    e.preventDefault();
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchId.current) {
        joyTouchId.current = null;
        setJoyActive(false);
        setKnobOffset({ x: 0, y: 0 });
        onJoystick(0, 0);
        break;
      }
    }
  };

  // Full open-screen drag-to-look layer (z-10, cleanly behind HUD z-30 and controls z-20)
  const handleLookStart = (e: React.TouchEvent) => {
    if (lookTouchId.current !== null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      // Never steal active joystick, jump/swim, or hold-to-mine finger
      if (
        t.identifier === joyTouchId.current ||
        t.identifier === jumpTouchId.current ||
        t.identifier === mineTouchId.current
      ) {
        continue;
      }
      lookTouchId.current = t.identifier;
      lastLookPos.current = { x: t.clientX, y: t.clientY };
      break;
    }
  };

  const handleLookMove = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchId.current) {
        const dx = t.clientX - lastLookPos.current.x;
        const dy = t.clientY - lastLookPos.current.y;
        lastLookPos.current = { x: t.clientX, y: t.clientY };
        onLookDelta(dx * 1.15, dy * 1.15);
        break;
      }
    }
  };

  const handleLookEnd = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchId.current) {
        lookTouchId.current = null;
        break;
      }
    }
  };

  // Same-finger Hold-to-Mine + Drag-to-Aim: keeps the button fixed while sliding rotates camera & crosshair
  const handleMineStart = (e: React.TouchEvent) => {
    e.preventDefault();
    e.stopPropagation();
    markTouchAction();
    if (mineTouchId.current === null && e.changedTouches.length > 0) {
      const t = e.changedTouches[0];
      mineTouchId.current = t.identifier;
      lastMinePos.current = { x: t.clientX, y: t.clientY };
    }
    onAction('mine', true);
    setMineHeld(true);
  };

  const handleMineMove = (e: React.TouchEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (mineTouchId.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === mineTouchId.current) {
        const dx = t.clientX - lastMinePos.current.x;
        const dy = t.clientY - lastMinePos.current.y;
        lastMinePos.current = { x: t.clientX, y: t.clientY };
        if (dx !== 0 || dy !== 0) {
          onLookDelta(dx * 1.15, dy * 1.15);
        }
        break;
      }
    }
  };

  const handleMineEnd = (e: React.TouchEvent) => {
    e.preventDefault();
    e.stopPropagation();
    let released = mineTouchId.current === null;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === mineTouchId.current) {
        mineTouchId.current = null;
        released = true;
        break;
      }
    }
    if (released) {
      onAction('mine', false);
      setMineHeld(false);
    }
  };

  const handleMineCancel = (e: React.TouchEvent) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === mineTouchId.current) {
        mineTouchId.current = null;
        onAction('mine', false);
        setMineHeld(false);
        return;
      }
    }
    if (mineTouchId.current === null) {
      onAction('mine', false);
      setMineHeld(false);
    }
  };

  // Guard against browser ghost-click double firing right after touchstart
  const markTouchAction = () => {
    lastTouchActionMs.current = performance.now();
  };
  const isGhostClick = () => performance.now() - lastTouchActionMs.current < 450;

  const bottomOffset = isCompactPortrait
    ? 'max(112px, calc(env(safe-area-inset-bottom) + 108px))'
    : 'max(14px, calc(env(safe-area-inset-bottom) + 6px))';

  const isCreative = gameMode === 'creative';
  const flyingControlsActive = isCreative && isFlying;

  return (
    <>
      {/* Layer z-10: Open viewport drag-to-look touch surface (sits cleanly beneath controls & HUD buttons) */}
      <div
        className="fixed inset-0 z-10 pointer-events-auto touch-none select-none"
        onTouchStart={handleLookStart}
        onTouchMove={handleLookMove}
        onTouchEnd={handleLookEnd}
        onTouchCancel={handleLookEnd}
      />

      {/* Layer z-20: Ergonomic Bottom-Left Joystick & Bottom-Right Action Buttons */}
      <div className="fixed inset-0 pointer-events-none z-20 select-none">
        {/* Bottom-Left Transparent Movement Joystick */}
        <div
          ref={joyBaseRef}
          onTouchStart={handleJoyStart}
          onTouchMove={handleJoyMove}
          onTouchEnd={handleJoyEnd}
          onTouchCancel={handleJoyEnd}
          style={{
            bottom: bottomOffset,
            left: 'max(12px, env(safe-area-inset-left))',
          }}
          className="absolute w-[104px] h-[104px] sm:w-[116px] sm:h-[116px] rounded-full bg-[#0b1118]/36 border border-white/28 flex items-center justify-center pointer-events-auto touch-none"
        >
          {/* Subtle cardinal direction ticks */}
          <div className="absolute top-2 w-1 h-2 rounded-full bg-white/30 pointer-events-none" />
          <div className="absolute bottom-2 w-1 h-2 rounded-full bg-white/30 pointer-events-none" />
          <div className="absolute left-2 w-2 h-1 rounded-full bg-white/30 pointer-events-none" />
          <div className="absolute right-2 w-2 h-1 rounded-full bg-white/30 pointer-events-none" />

          <div
            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border pointer-events-none transition-colors ${
              joyActive
                ? 'bg-emerald-400/80 border-emerald-200'
                : 'bg-white/36 border-white/60'
            }`}
            style={{
              transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
            }}
          />
        </div>

        {/* Bottom-Right Ergonomic Action Cluster (+ Creative Fly Toggle above cluster) */}
        <div
          style={{
            bottom: bottomOffset,
            right: 'max(12px, env(safe-area-inset-right))',
          }}
          className="absolute flex flex-col items-end gap-2 pointer-events-auto touch-none"
        >
          {/* Dedicated Creative Flight Toggle Button (only shown in Creative Mode) */}
          {isCreative && (
            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                e.stopPropagation();
                markTouchAction();
                onToggleFlight();
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (isGhostClick()) return;
                onToggleFlight();
              }}
              className={`h-11 px-3.5 rounded-full border flex items-center justify-center gap-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                isFlying
                  ? 'bg-amber-400/90 border-amber-100 text-slate-950'
                  : 'bg-[#0b1118]/58 border-amber-300/45 text-amber-200'
              }`}
              aria-label={isFlying ? 'Disable Flight' : 'Enable Flight'}
            >
              <Feather className="w-3.5 h-3.5" />
              <span>{isFlying ? 'Flying' : 'Fly'}</span>
            </button>
          )}

          {/* 2x2 Action Cluster */}
          <div className="grid grid-cols-2 gap-2">
            {/* Mine / Instant Break (Hold or Tap, slide same finger to aim freely) */}
            <button
              type="button"
              onTouchStart={handleMineStart}
              onTouchMove={handleMineMove}
              onTouchEnd={handleMineEnd}
              onTouchCancel={handleMineCancel}
              onMouseDown={(e) => {
                if (isGhostClick()) return;
                e.stopPropagation();
                onAction('mine', true);
                setMineHeld(true);
              }}
              onMouseUp={() => {
                onAction('mine', false);
                setMineHeld(false);
              }}
              onMouseLeave={() => {
                onAction('mine', false);
                setMineHeld(false);
              }}
              className={`w-12 h-12 sm:w-13 sm:h-13 rounded-full border flex flex-col items-center justify-center text-[9px] font-semibold leading-tight transition-colors cursor-pointer ${
                mineHeld
                  ? 'bg-rose-500/82 border-rose-200 text-white'
                  : 'bg-[#0b1118]/48 border-white/28 text-slate-100'
              }`}
              aria-label={isCreative ? 'Break Block or Attack' : 'Mine or Attack'}
            >
              <Hammer className="w-4 h-4" />
              <span>{isCreative ? 'Break' : 'Mine'}</span>
            </button>

            {/* Place / Interact (Tap) */}
            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                e.stopPropagation();
                markTouchAction();
                onPlaceOrUse();
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (isGhostClick()) return;
                onPlaceOrUse();
              }}
              className="w-12 h-12 sm:w-13 sm:h-13 rounded-full bg-emerald-600/60 active:bg-emerald-500/85 border border-emerald-200/60 text-white flex flex-col items-center justify-center text-[9px] font-semibold leading-tight cursor-pointer"
              aria-label="Place or Use"
            >
              <Layers className="w-4 h-4" />
              <span>Place</span>
            </button>

            {/* Bottom-Left Slot: Descend (hold) while flying, or Sneak (toggle) on ground */}
            {flyingControlsActive ? (
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  markTouchAction();
                  onAction('fly_down', true);
                  setFlyDownHeld(true);
                }}
                onTouchEnd={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onAction('fly_down', false);
                  setFlyDownHeld(false);
                }}
                onTouchCancel={(e) => {
                  e.stopPropagation();
                  onAction('fly_down', false);
                  setFlyDownHeld(false);
                }}
                onMouseDown={(e) => {
                  if (isGhostClick()) return;
                  e.stopPropagation();
                  onAction('fly_down', true);
                  setFlyDownHeld(true);
                }}
                onMouseUp={() => {
                  onAction('fly_down', false);
                  setFlyDownHeld(false);
                }}
                onMouseLeave={() => {
                  onAction('fly_down', false);
                  setFlyDownHeld(false);
                }}
                className={`w-12 h-12 sm:w-13 sm:h-13 rounded-full border flex flex-col items-center justify-center text-[9px] font-semibold leading-tight transition-colors cursor-pointer ${
                  flyDownHeld
                    ? 'bg-amber-400/90 border-amber-100 text-slate-950'
                    : 'bg-[#0b1118]/52 border-amber-300/45 text-amber-100'
                }`}
                aria-label="Fly Down"
              >
                <ArrowDown className="w-4 h-4" />
                <span>Down</span>
              </button>
            ) : (
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  markTouchAction();
                  onAction('crouch', !isCrouching);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isGhostClick()) return;
                  onAction('crouch', !isCrouching);
                }}
                className={`w-12 h-12 sm:w-13 sm:h-13 rounded-full border flex flex-col items-center justify-center text-[9px] font-semibold leading-tight transition-colors cursor-pointer ${
                  isCrouching
                    ? 'bg-amber-500/85 border-amber-200 text-slate-950'
                    : 'bg-[#0b1118]/48 border-white/28 text-slate-100'
                }`}
                aria-label="Toggle Sneak"
              >
                <Shield className="w-4 h-4" />
                <span>Sneak</span>
              </button>
            )}

            {/* Bottom-Right Slot: Ascend (hold) while flying, or Jump / Swim Up on ground */}
            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                e.stopPropagation();
                markTouchAction();
                if (jumpTouchId.current === null && e.changedTouches.length > 0) {
                  jumpTouchId.current = e.changedTouches[0].identifier;
                }
                onAction(flyingControlsActive ? 'fly_up' : 'jump', true);
                setJumpHeld(true);
              }}
              onTouchEnd={(e) => {
                e.preventDefault();
                e.stopPropagation();
                let released = jumpTouchId.current === null;
                for (let i = 0; i < e.changedTouches.length; i++) {
                  if (e.changedTouches[i].identifier === jumpTouchId.current) {
                    jumpTouchId.current = null;
                    released = true;
                    break;
                  }
                }
                if (released) {
                  onAction('fly_up', false);
                  onAction('jump', false);
                  setJumpHeld(false);
                }
              }}
              onTouchCancel={(e) => {
                e.stopPropagation();
                jumpTouchId.current = null;
                onAction('fly_up', false);
                onAction('jump', false);
                setJumpHeld(false);
              }}
              onMouseDown={(e) => {
                if (isGhostClick()) return;
                e.stopPropagation();
                onAction(flyingControlsActive ? 'fly_up' : 'jump', true);
                setJumpHeld(true);
              }}
              onMouseUp={() => {
                onAction('fly_up', false);
                onAction('jump', false);
                setJumpHeld(false);
              }}
              onMouseLeave={() => {
                onAction('fly_up', false);
                onAction('jump', false);
                setJumpHeld(false);
              }}
              className={`w-12 h-12 sm:w-13 sm:h-13 rounded-full border flex flex-col items-center justify-center text-[9px] font-semibold leading-tight transition-colors cursor-pointer ${
                jumpHeld
                  ? 'bg-sky-500/85 border-sky-200 text-white'
                  : flyingControlsActive
                  ? 'bg-[#0b1118]/52 border-sky-300/50 text-sky-100'
                  : 'bg-[#0b1118]/50 border-white/28 text-white'
              }`}
              aria-label={flyingControlsActive ? 'Fly Up' : 'Jump'}
            >
              <ArrowUp className="w-4 h-4" />
              <span>{flyingControlsActive ? 'Up' : 'Jump'}</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
};

interface RotateLandscapeBannerProps {
  onTryLock: () => void;
  onDismiss: () => void;
}

export const RotateLandscapeBanner: React.FC<RotateLandscapeBannerProps> = ({
  onTryLock,
  onDismiss,
}) => {
  return (
    <div
      className="fixed left-3 right-3 z-40 flex items-center justify-between gap-2.5 rounded-md bg-[#111822]/94 border border-amber-400/45 px-3 py-2 shadow-lg"
      style={{ top: 'max(56px, calc(env(safe-area-inset-top) + 52px))' }}
    >
      <div className="flex items-center gap-2 min-w-0">
        <RotateCw className="w-4 h-4 text-amber-300 shrink-0" />
        <p className="text-xs text-slate-100 leading-snug">
          Rotate to <span className="font-semibold text-amber-200">landscape</span> for full
          dual-thumb gameplay.
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onTryLock}
          className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold whitespace-nowrap cursor-pointer"
        >
          Landscape
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="w-7 h-7 rounded bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center cursor-pointer"
          aria-label="Dismiss rotate notice"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
