import React, { useEffect, useState } from 'react';
import { ArrowLeft, ChevronRight, Flame, Layers, Shield, Sparkles, Sword, X } from 'lucide-react';

export const V2_VERSION_KEY = 'blockverse_seen_version';
export const CURRENT_APP_VERSION = '2.0';

interface V2LaunchModalProps {
  onDismiss: () => void;
}

const RELEASE_HIGHLIGHTS = [
  {
    icon: Sword,
    title: '7-Tier Equipment & Inferoid',
    body: '42 tools and weapons across Wooden, Stone, Copper, Iron, Golden, Diamond, and Inferoid — crafted with volcanic obsidian metal and molten amber-crimson veins.',
  },
  {
    icon: Flame,
    title: 'Spears With Charged Lunge',
    body: 'A dedicated Spear weapon category featuring extended thrust reach, forward knockback, and a hold-to-charge lunge attack.',
  },
  {
    icon: Layers,
    title: 'True 3D Dimensional Portals',
    body: 'Recessed 3D rift cavities, layered swirling veils, and glowing perimeter depth ribs keep Inferno and Void gateways volumetric from every angle.',
  },
  {
    icon: Sparkles,
    title: 'Separate Dimension Travel',
    body: 'Overworld returns stay fast and clean, Inferno brings fiery passage, and Void descends into the abyss with its own atmospheric score.',
  },
  {
    icon: Shield,
    title: 'Block Placement & Sun Fixes',
    body: 'Place blocks directly onto grass flora with an accurate adjacent preview box, and keep the sun properly occluded behind players and terrain.',
  },
];

export const V2LaunchModal: React.FC<V2LaunchModalProps> = ({ onDismiss }) => {
  const [showNotes, setShowNotes] = useState(false);
  const [closing, setClosing] = useState(false);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const handleClose = () => {
    if (closing) return;
    setClosing(true);
    try {
      localStorage.setItem(V2_VERSION_KEY, CURRENT_APP_VERSION);
    } catch {
      // Ignore storage errors in restricted environments
    }
    window.setTimeout(() => onDismiss(), 220);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  const visible = entered && !closing;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="v2-launch-title"
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 transition-opacity duration-300 motion-reduce:transition-none ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
      style={{ backgroundColor: 'rgba(9, 13, 21, 0.84)' }}
    >
      {/* Subtle geometric voxel horizon backdrop (solid alpha / gradients only — zero blur over WebGL) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 65% 48% at 50% 42%, rgba(249, 115, 22, 0.14), rgba(220, 38, 38, 0.05) 45%, transparent 78%), linear-gradient(180deg, rgba(16, 20, 28, 0.15) 0%, rgba(16, 20, 28, 0.72) 100%)',
        }}
      />

      <div
        className={`relative w-full max-w-2xl overflow-hidden rounded-xl border border-amber-500/35 bg-[#10141c] text-slate-100 shadow-[0_28px_80px_rgba(0,0,0,0.72)] transition-all duration-300 ease-out motion-reduce:transition-none ${
          visible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-4 scale-[0.97] opacity-0'
        }`}
      >
        {/* Forged Inferoid top vein accent bar */}
        <div
          aria-hidden="true"
          className="h-1 w-full"
          style={{
            background:
              'linear-gradient(90deg, #261c22 0%, #dc2626 26%, #f97316 50%, #fb923c 64%, #dc2626 82%, #261c22 100%)',
          }}
        />

        {/* Subtle beveled voxel grid texture inside card header */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1 h-44 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #f97316 1px, transparent 1px), linear-gradient(to bottom, #f97316 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />

        <button
          type="button"
          onClick={handleClose}
          aria-label="Close announcement"
          className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/80 bg-[#171d29] text-slate-300 transition-colors hover:border-amber-400/60 hover:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/70"
        >
          <X className="h-4 w-4" />
        </button>

        {!showNotes ? (
          <div className="relative flex flex-col items-center px-6 pb-8 pt-12 text-center sm:px-10 sm:pb-10 sm:pt-14">
            <p className="text-[11px] font-bold tracking-[0.34em] text-amber-400/95 uppercase">
              TEANJU GAMES
            </p>

            <h1
              id="v2-launch-title"
              className="mt-3 font-display text-4xl font-extrabold tracking-[0.08em] text-white sm:text-5xl"
              style={{ textShadow: '0 4px 24px rgba(249, 115, 22, 0.35)' }}
            >
              BLOCKVERSE V2.0
            </h1>

            <div
              aria-hidden="true"
              className="my-4 h-[2px] w-24"
              style={{
                background: 'linear-gradient(90deg, transparent, #f97316, #fb923c, transparent)',
              }}
            />

            <p className="font-display text-base font-semibold tracking-[0.26em] text-slate-200 uppercase sm:text-lg">
              A NEW CHAPTER BEGINS
            </p>

            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
              Forged Inferoid gear, charged spear combat, volumetric 3D portals, distinct
              dimensional travel, and seamless world building — your accounts and saved worlds
              are fully preserved.
            </p>

            <div className="mt-8 flex w-full max-w-sm flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handleClose}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-gradient-to-b from-amber-500 to-orange-600 px-5 py-3 text-sm font-bold tracking-[0.08em] text-[#140c08] uppercase shadow-[0_8px_24px_rgba(249,115,22,0.32)] transition-transform duration-150 hover:from-amber-400 hover:to-orange-500 active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-amber-300"
              >
                Continue
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowNotes(true)}
                className="flex flex-1 items-center justify-center rounded-lg border border-slate-600/80 bg-[#171d29] px-5 py-3 text-sm font-semibold tracking-[0.06em] text-slate-100 uppercase transition-colors hover:border-amber-400/60 hover:bg-[#1e2636] focus:outline-none focus:ring-2 focus:ring-amber-500/60"
              >
                What&apos;s New
              </button>
            </div>
          </div>
        ) : (
          <div className="relative flex flex-col px-6 pb-6 pt-6 sm:px-8 sm:pb-8 sm:pt-7">
            <div className="pr-10">
              <p className="text-[11px] font-bold tracking-[0.28em] text-amber-400 uppercase">
                TEANJU GAMES
              </p>
              <h2
                id="v2-launch-title"
                className="mt-1 font-display text-2xl font-extrabold tracking-[0.06em] text-white"
              >
                BLOCKVERSE V2.0 — WHAT&apos;S NEW
              </h2>
            </div>

            <div className="mt-4 max-h-[52vh] space-y-2.5 overflow-y-auto pr-1">
              {RELEASE_HIGHLIGHTS.map(({ icon: Icon, title, body }) => (
                <div
                  key={title}
                  className="flex items-start gap-3.5 rounded-lg border border-slate-800 bg-[#151b26] p-3.5"
                >
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-amber-500/30 bg-[#261c22] text-amber-400">
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-white">{title}</h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{body}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-between">
              <button
                type="button"
                onClick={() => setShowNotes(false)}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#171d29] px-4 py-2.5 text-sm font-semibold text-slate-200 transition-colors hover:border-amber-400/50 hover:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/60"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="flex items-center justify-center gap-2 rounded-lg bg-gradient-to-b from-amber-500 to-orange-600 px-6 py-2.5 text-sm font-bold tracking-[0.08em] text-[#140c08] uppercase shadow-[0_8px_24px_rgba(249,115,22,0.3)] transition-transform duration-150 hover:from-amber-400 hover:to-orange-500 active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-amber-300"
              >
                Continue
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
