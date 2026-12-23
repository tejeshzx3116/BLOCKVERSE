import React from 'react';

interface AppErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Top-level safety boundary so unexpected auth/runtime errors never produce
 * a blank white screen.
 */
export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  override componentDidCatch(error: Error) {
    console.error('[BLOCKVERSE] Unhandled UI error:', error);
  }

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#0e1318] p-6 text-slate-100">
        <div className="w-full max-w-md space-y-4 rounded-xl border border-white/15 bg-[#141c24] p-6 shadow-2xl">
          <h1 className="font-display text-lg font-bold tracking-wide text-white">
            BLOCKVERSE Encountered an Error
          </h1>
          <p className="text-sm text-slate-300">
            Something interrupted the interface, but your local worlds remain safe. You can reload to continue playing.
          </p>
          {this.state.message && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {this.state.message}
            </p>
          )}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[44px] w-full rounded-lg bg-emerald-500 px-4 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
          >
            Reload BLOCKVERSE
          </button>
        </div>
      </div>
    );
  }
}
