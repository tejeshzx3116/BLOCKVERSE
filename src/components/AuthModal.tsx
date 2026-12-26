import React, { useEffect, useState } from 'react';
import { X, LogIn, UserCheck, ShieldCheck, LogOut, Loader2, ExternalLink } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  AuthFlowError,
  claimUniqueUsername,
  signInWithGoogle,
  signInWithGoogleRedirect,
  signOutAccount,
  UserProfileData,
} from '../game/multiplayer/socialService';

interface AuthModalProps {
  open: boolean;
  firebaseUser: User | null;
  profile: UserProfileData | null;
  authLoading?: boolean;
  authError?: string;
  canTryRedirect?: boolean;
  onClearAuthError?: () => void;
  onProfileReady: (profile: UserProfileData) => void;
  onSignedOut: () => void;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  firebaseUser,
  profile,
  authLoading = false,
  authError = '',
  canTryRedirect = false,
  onClearAuthError,
  onProfileReady,
  onSignedOut,
  onClose,
}) => {
  const [usernameInput, setUsernameInput] = useState(profile?.username || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showRedirectOption, setShowRedirectOption] = useState(false);

  useEffect(() => {
    if (profile?.username) {
      setUsernameInput(profile.username);
    }
  }, [profile?.username]);

  useEffect(() => {
    if (authError) {
      setError(authError);
    }
  }, [authError]);

  useEffect(() => {
    if (canTryRedirect) {
      setShowRedirectOption(true);
    }
  }, [canTryRedirect]);

  if (!open) return null;

  const displayedError = error || authError;

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setError('');
    setShowRedirectOption(false);
    onClearAuthError?.();
    try {
      await signInWithGoogle();
    } catch (err) {
      if (err instanceof AuthFlowError) {
        setError(err.message);
        setShowRedirectOption(err.canTryRedirect);
      } else {
        setError(err instanceof Error ? err.message : 'Sign-in cancelled or failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRedirectSignIn = async () => {
    setBusy(true);
    setError('');
    onClearAuthError?.();
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start redirect sign-in.');
      setShowRedirectOption(false);
      setBusy(false);
    }
  };

  const handleClaimUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setBusy(true);
    setError('');
    try {
      const saved = await claimUniqueUsername(firebaseUser, usernameInput);
      onProfileReady(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reserve that username.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    setError('');
    onClearAuthError?.();
    try {
      await signOutAccount();
      onSignedOut();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-white/10 bg-[#0e1318]/95 text-slate-100 shadow-2xl">
        <header className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <h2 className="font-display text-base font-bold tracking-wide text-white">
              BLOCKVERSE ACCOUNT
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-slate-300 hover:bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="space-y-4 p-5">
          {authLoading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-6 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
              <p className="text-sm text-slate-300">Completing sign-in and loading your account…</p>
            </div>
          ) : !firebaseUser ? (
            <>
              <p className="text-sm text-slate-300">
                Sign in with Google to unlock online multiplayer worlds, friends, cloud wardrobe presets, and your unique player username. Singleplayer always remains playable offline.
              </p>
              <button
                onClick={() => void handleGoogleSignIn()}
                disabled={busy}
                className="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-lg bg-emerald-500 px-4 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogIn className="h-4 w-4" />
                )}
                {busy ? 'Waiting for Google…' : 'Continue with Google'}
              </button>

              {showRedirectOption && (
                <button
                  type="button"
                  onClick={() => void handleRedirectSignIn()}
                  disabled={busy}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 text-xs font-semibold text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Try Redirect Sign-In Instead
                </button>
              )}
            </>
          ) : (
            <>
              <div className="rounded-lg border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs text-slate-300">
                Signed in as{' '}
                <span className="font-semibold text-white">
                  {firebaseUser.email || firebaseUser.displayName || 'Google Account'}
                </span>
              </div>

              <form onSubmit={(e) => void handleClaimUsername(e)} className="space-y-3">
                <div>
                  <label className="mb-1.5 block font-display text-xs font-bold tracking-wider text-slate-300 uppercase">
                    {profile ? 'Update Unique Username' : 'Choose Your Unique Username'}
                  </label>
                  <input
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="e.g. EmeraldBuilder"
                    minLength={3}
                    maxLength={18}
                    required
                    className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                  />
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    3–18 characters · Letters, numbers, underscores · Case-insensitive unique.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                >
                  <UserCheck className="h-4 w-4" />
                  {busy ? 'Saving…' : profile ? 'Save Username' : 'Claim Username & Continue'}
                </button>
              </form>

              <button
                onClick={() => void handleSignOut()}
                disabled={busy}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/5 text-xs font-semibold text-slate-300 transition hover:bg-rose-500/20 hover:text-rose-200"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </>
          )}

          {displayedError && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {displayedError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
