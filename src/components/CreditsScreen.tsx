import React from 'react';
import { ArrowLeft, Compass, Cpu, Crown, Layers, Sparkles } from 'lucide-react';

interface CreditsScreenProps {
  onBack: () => void;
}

const CREATOR_ROLES: string[] = [
  'Original creator and founder of BLOCKVERSE',
  'Game concept and creative vision',
  'Game design and direction',
  'World-building vision',
  'Gameplay and feature planning',
  'Survival and Creative Mode concepts',
  'Mob and wildlife design direction',
  'User interface and player experience direction',
  'Testing ideas and development decisions',
];

const PROJECT_TECHNOLOGIES: Array<{ name: string; role: string }> = [
  {
    name: 'Three.js',
    role: 'Real-time 3D voxel rendering, lighting, shadows, and mob animation',
  },
  {
    name: 'React & TypeScript',
    role: 'User interface, menus, HUD, inventory, and typed gameplay systems',
  },
  {
    name: 'Vite',
    role: 'Web application bundler and build pipeline',
  },
  {
    name: 'Tailwind CSS',
    role: 'Responsive styling for desktop and Android touch screens',
  },
  {
    name: 'Lucide Icons',
    role: 'Interface iconography',
  },
  {
    name: 'WebGL & HTML5 Canvas',
    role: 'Real-time 3D graphics and procedural voxel block textures',
  },
  {
    name: 'Web Audio API',
    role: 'Procedural sound effects and ambient audio',
  },
];

export const CreditsScreen: React.FC<CreditsScreenProps> = ({ onBack }) => {
  return (
    <div
      className="fixed inset-0 z-40 flex flex-col overflow-hidden"
      style={{
        background:
          'linear-gradient(180deg, rgba(8, 16, 28, 0.78) 0%, rgba(10, 18, 30, 0.86) 52%, rgba(7, 13, 24, 0.94) 100%)',
      }}
    >
      {/* Subtle ambient background shimmer (lightweight, never blocks scroll or taps) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[220px] rounded-full opacity-20"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(251, 191, 36, 0.45) 0%, rgba(56, 189, 248, 0.14) 55%, transparent 75%)',
          }}
        />
        <div
          className="absolute bottom-16 right-8 w-64 h-64 rounded-full opacity-15"
          style={{
            background:
              'radial-gradient(circle, rgba(56, 189, 248, 0.4) 0%, transparent 72%)',
          }}
        />
      </div>

      {/* Top Bar with accessible BACK button */}
      <header className="relative z-10 shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#0b1320]/75">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded bg-[#182436] hover:bg-[#23344d] active:scale-[0.98] border border-white/15 text-slate-100 text-xs sm:text-sm font-semibold transition-all cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-amber-300" />
          <span>BACK</span>
        </button>

        <div className="text-center">
          <div className="text-[10px] sm:text-[11px] uppercase tracking-[0.26em] text-amber-300/90 font-semibold">
            Official Creator Credits
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold tracking-[0.18em] text-white">
            BLOCKVERSE
          </h2>
        </div>

        <div className="w-[78px] sm:w-[88px]" aria-hidden="true" />
      </header>

      {/* Scrollable Credits Content */}
      <main
        className="relative z-10 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-8 py-6 sm:py-8"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        <div className="max-w-2xl mx-auto flex flex-col gap-6 sm:gap-7 pb-4">
          {/* CREATOR Spotlight */}
          <section className="rounded-lg border border-amber-400/30 bg-[#0f1a2b]/90 p-5 sm:p-7 shadow-xl">
            <div className="flex flex-col items-center text-center gap-2 pb-5 border-b border-white/10">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.28em] text-amber-300">
                <Crown className="w-3.5 h-3.5" />
                <span>Creator</span>
              </div>
              <h1
                className="font-display text-3xl sm:text-5xl font-bold tracking-[0.18em] text-white"
                style={{
                  textShadow: '0 4px 20px rgba(251, 191, 36, 0.28)',
                }}
              >
                TEJESH
              </h1>
              <p className="text-xs sm:text-sm text-amber-200/85 font-medium">
                Founder &amp; Creative Director of BLOCKVERSE
              </p>
            </div>

            <ul className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-xs sm:text-sm text-slate-200">
              {CREATOR_ROLES.map((role) => (
                <li key={role} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                  <span>{role}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* ABOUT THE CREATOR */}
          <section className="rounded-lg border border-white/12 bg-[#0d1624]/88 p-5 sm:p-6 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-sky-300">
              <Compass className="w-4 h-4" />
              <span>About the Creator</span>
            </div>
            <div className="space-y-3 text-sm sm:text-[15px] text-slate-200 leading-relaxed">
              <p>
                BLOCKVERSE was created from a passion for sandbox games, exploration, creativity,
                building and survival adventures.
              </p>
              <p>
                The vision is to create a living block-based world where players can explore, build,
                survive and create their own adventures.
              </p>
              <p className="text-slate-100 font-medium">
                Every feature should contribute to making BLOCKVERSE a unique gaming experience.
              </p>
            </div>
          </section>

          {/* GAME INFORMATION */}
          <section className="rounded-lg border border-white/12 bg-[#0d1624]/88 p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-emerald-300">
              <Layers className="w-4 h-4" />
              <span>Game Information</span>
            </div>
            <dl className="grid grid-cols-2 gap-3 sm:gap-4">
              <div className="rounded bg-[#09111d] border border-white/10 px-3.5 py-2.5">
                <dt className="text-[11px] uppercase tracking-[0.16em] text-slate-400">Game</dt>
                <dd className="mt-0.5 text-sm sm:text-base font-display font-bold text-white tracking-wide">
                  BLOCKVERSE
                </dd>
              </div>
              <div className="rounded bg-[#09111d] border border-white/10 px-3.5 py-2.5">
                <dt className="text-[11px] uppercase tracking-[0.16em] text-slate-400">Edition</dt>
                <dd className="mt-0.5 text-sm sm:text-base font-semibold text-slate-100">
                  Version 1.0
                </dd>
              </div>
              <div className="rounded bg-[#09111d] border border-white/10 px-3.5 py-2.5">
                <dt className="text-[11px] uppercase tracking-[0.16em] text-slate-400">Creator</dt>
                <dd className="mt-0.5 text-sm sm:text-base font-semibold text-amber-300">
                  Tejesh
                </dd>
              </div>
              <div className="rounded bg-[#09111d] border border-white/10 px-3.5 py-2.5">
                <dt className="text-[11px] uppercase tracking-[0.16em] text-slate-400">Studio</dt>
                <dd className="mt-0.5 text-sm sm:text-base font-display font-bold text-white tracking-wider">
                  TEANJU GAMES
                </dd>
              </div>
            </dl>
          </section>

          {/* DEVELOPMENT CREDITS */}
          <section className="rounded-lg border border-white/12 bg-[#0d1624]/88 p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-sky-300">
              <Cpu className="w-4 h-4" />
              <span>Development Credits</span>
            </div>

            {/* Clearly distinguish conceptual & creative direction from technical stack */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-amber-300">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Creative &amp; Design Contributions</span>
              </div>
              <div className="rounded bg-[#09111d] border border-white/10 px-4 py-3 text-xs sm:text-sm text-slate-200 leading-relaxed">
                <span className="font-semibold text-white">TEJESH</span> — Original concept,
                creative vision, world-building direction, Survival &amp; Creative Mode concepts,
                mob and wildlife direction, UX direction, and feature planning.
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-300">
                Engines, Libraries &amp; Web Technologies Used
              </div>
              <div className="divide-y divide-white/8 rounded bg-[#09111d] border border-white/10">
                {PROJECT_TECHNOLOGIES.map((tech) => (
                  <div
                    key={tech.name}
                    className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                  >
                    <span className="text-xs sm:text-sm font-semibold text-white">
                      {tech.name}
                    </span>
                    <span className="text-xs text-slate-300 sm:text-right">{tech.role}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Fixed Bottom Footer: BLOCKVERSE v1.0 visible above TEANJU GAMES as the absolute final line */}
      <footer className="relative z-10 shrink-0 border-t border-white/12 bg-[#070e19]/95 px-4 py-3 text-center flex flex-col items-center gap-0.5">
        <div className="text-[11px] font-medium tracking-[0.2em] text-slate-400">
          BLOCKVERSE v1.0
        </div>
        <div className="font-display text-sm sm:text-base font-bold tracking-[0.28em] text-amber-300">
          TEANJU GAMES
        </div>
      </footer>
    </div>
  );
};
