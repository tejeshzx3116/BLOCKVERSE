import {
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  runTransaction,
  serverTimestamp,
  orderBy,
  limit,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  authPopupRedirectResolver,
  db,
  getAuthEnvironmentDiagnostics,
  googleProvider,
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
  type AuthEnvironmentDiagnostics,
} from '../../firebase';
import {
  DEFAULT_WARDROBE,
  SavedOutfitPreset,
  WardrobeStateData,
} from '../character/cosmeticCatalog';

const LOCAL_WARDROBE_KEY = 'blockverse_wardrobe_v1';

export interface UserProfileData {
  uid: string;
  username: string;
  usernameLower: string;
  avatarMode: 'classic' | 'custom';
  activeSkinId: string;
  status: 'online' | 'offline' | 'in_world';
  currentWorldName: string;
  allowFriendRequests: boolean;
  allowPrivateMessages: boolean;
  allowWorldInvites: boolean;
  showOnlineStatus: boolean;
}

export interface FriendRequestRecord {
  id: string;
  fromUid: string;
  fromUsername: string;
  toUid: string;
  toUsername: string;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface FriendshipRecord {
  pairId: string;
  friendUid: string;
  friendUsername: string;
}

export interface BlockedRecord {
  blockedUid: string;
  blockedUsername: string;
}

export interface WorldInviteRecord {
  id: string;
  fromUid: string;
  fromUsername: string;
  toUid: string;
  worldId: string;
  worldName: string;
  inviteCode: string;
  status: 'pending' | 'accepted' | 'dismissed';
}

export type ReportCategory =
  | 'harassment'
  | 'spam'
  | 'griefing'
  | 'impersonation'
  | 'inappropriate_chat'
  | 'other';

export interface DirectMessageRecord {
  id: string;
  senderUid: string;
  senderUsername: string;
  text: string;
}

export function pairIdFor(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export function normalizeHttpBaseUrl(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || parsed.hostname === 'null') return null;
    return parsed.origin + (parsed.pathname && parsed.pathname !== '/' ? parsed.pathname.replace(/\/+$/, '') : '');
  } catch {
    return null;
  }
}

export function isMpServerConfiguredForCurrentPlatform(): boolean {
  const envUrl = normalizeHttpBaseUrl(import.meta.env?.VITE_MP_SERVER_URL as string | undefined);
  if (envUrl) return true;
  if (getAuthEnvironmentDiagnostics().isCapacitorNative) {
    return false;
  }
  return true;
}

export function getMpBaseUrl(): string {
  const envUrl = normalizeHttpBaseUrl(import.meta.env?.VITE_MP_SERVER_URL as string | undefined);
  if (envUrl) return envUrl;
  if (typeof window !== 'undefined' && window.location) {
    const winOrigin = normalizeHttpBaseUrl(window.location.origin);
    if (winOrigin) return winOrigin;
    const winHref = normalizeHttpBaseUrl(window.location.href);
    if (winHref) {
      try {
        return new URL(winHref).origin;
      } catch {
        // Fallback below
      }
    }
  }
  return 'http://localhost:3000';
}

const OAUTH_REDIRECT_PENDING_KEY = 'blockverse_oauth_redirect_pending_v1';
let redirectCheckPromise: Promise<{
  user: User | null;
  wasRedirectFlow: boolean;
  error: AuthFlowError | null;
}> | null = null;

export class AuthFlowError extends Error {
  public readonly code: string;
  public readonly canTryRedirect: boolean;
  public readonly isCancellation: boolean;

  constructor(
    code: string,
    message: string,
    options: { canTryRedirect?: boolean; isCancellation?: boolean } = {}
  ) {
    super(message);
    this.name = 'AuthFlowError';
    this.code = code;
    this.canTryRedirect = Boolean(options.canTryRedirect);
    this.isCancellation = Boolean(options.isCancellation);
  }
}

function setRedirectPendingFlag(pending: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (pending) {
      window.sessionStorage.setItem(OAUTH_REDIRECT_PENDING_KEY, String(Date.now()));
    } else {
      window.sessionStorage.removeItem(OAUTH_REDIRECT_PENDING_KEY);
    }
  } catch {
    // sessionStorage unavailable (restricted iframe / privacy mode)
  }
}

function hasRedirectPendingFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.sessionStorage.getItem(OAUTH_REDIRECT_PENDING_KEY));
  } catch {
    return false;
  }
}

export function mapAuthError(
  err: unknown,
  env: AuthEnvironmentDiagnostics = getAuthEnvironmentDiagnostics()
): AuthFlowError {
  if (err instanceof AuthFlowError) return err;
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message?: unknown }).message || '')
        : String(err || '');
  const lower = rawMessage.toLowerCase();
  const isEmbeddedWebView = env.isCapacitorNative || env.isAndroidWebView;
  const canRedirectSafely = !env.isIframe && !isEmbeddedWebView && env.sessionStorageAvailable;

  if (code === 'auth/popup-closed-by-user') {
    return new AuthFlowError(
      code,
      'Google sign-in window was closed before finishing. Tap "Continue with Google" to try again.',
      { isCancellation: true }
    );
  }

  if (code === 'auth/cancelled-popup-request') {
    return new AuthFlowError(
      code,
      'Another sign-in attempt is already open. Please finish or close that window first.',
      { isCancellation: true }
    );
  }

  if (
    code === 'auth/webview-oauth-blocked' ||
    lower.includes('disallowed_useragent')
  ) {
    return new AuthFlowError(
      'auth/webview-oauth-blocked',
      'Google blocks web sign-in inside embedded Android WebViews (disallowed_useragent). Open BLOCKVERSE in Chrome or use the native Android APK build with google-services.json configured.'
    );
  }

  if (
    code === 'auth/missing-id-token' ||
    lower.includes('will_be_overridden') ||
    lower.includes('default_web_client_id') ||
    lower.includes('developer_error') ||
    /\b10\s*:/.test(rawMessage)
  ) {
    return new AuthFlowError(
      code || 'auth/developer-error',
      'Android Google Sign-In configuration is incomplete. Verify android/app/google-services.json matches package "com.teanjugames.blockverse", Google Sign-In is enabled in Firebase Authentication, and your APK signing SHA-1/SHA-256 fingerprints are registered in Firebase Console.'
    );
  }

  if (
    isEmbeddedWebView &&
    (lower.includes('cancel') || lower.includes('12501') || lower.includes('getcredentialcancellationexception'))
  ) {
    return new AuthFlowError(
      'auth/popup-closed-by-user',
      'Google sign-in was canceled. Tap "Continue with Google" to try again.',
      { isCancellation: true }
    );
  }

  if (isEmbeddedWebView && (lower.includes('network_error') || /\b7\s*:/.test(rawMessage))) {
    return new AuthFlowError(
      'auth/network-request-failed',
      'Network connection interrupted during Google sign-in. Check your connection and try again.'
    );
  }

  if (code === 'auth/popup-blocked') {
    return new AuthFlowError(
      code,
      canRedirectSafely
        ? 'Your browser blocked the Google sign-in popup. Allow popups for this site, or use Redirect Sign-In below.'
        : 'Your browser blocked the Google sign-in popup. Please allow popups for this site and tap "Continue with Google" again.',
      { canTryRedirect: canRedirectSafely }
    );
  }

  if (code === 'auth/unauthorized-domain') {
    const host = env.hostname || 'this domain';
    const extraHint =
      isEmbeddedWebView && host === 'localhost'
        ? ' Because this APK runs inside a Capacitor WebView on https://localhost, native Google Sign-In (google-services.json + SHA-1 fingerprint) is required instead of web OAuth.'
        : '';
    return new AuthFlowError(
      code,
      `Sign-in is not authorized for "${host}". Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.${extraHint}`
    );
  }

  if (
    code === 'auth/missing-initial-state' ||
    lower.includes('missing initial state') ||
    lower.includes('sessionstorage')
  ) {
    return new AuthFlowError(
      code || 'auth/missing-initial-state',
      env.isIframe
        ? 'Browser storage partitioning prevented Google Sign-In from completing inside this embedded preview. Open BLOCKVERSE in its own browser tab (allowing popups and site cookies) and try again.'
        : isEmbeddedWebView
          ? 'Android WebView cannot preserve OAuth sessionState across the cross-origin redirect back to https://localhost. Use Chrome or a native Google Sign-In APK build.'
          : 'Browser storage was cleared or partitioned during the cross-origin Google Sign-In callback. Ensure cookies/site storage are allowed for this site, use the popup button instead of redirect, and try again.'
    );
  }

  if (
    code === 'auth/web-storage-unsupported' ||
    code === 'auth/operation-not-supported-in-this-environment'
  ) {
    return new AuthFlowError(
      code,
      env.isIframe
        ? 'This embedded frame blocks the storage required for Google Sign-In. Open BLOCKVERSE in a regular Chrome tab to sign in.'
        : isEmbeddedWebView
          ? 'Embedded Android WebView does not support web popup/redirect Google Sign-In. Open BLOCKVERSE in Chrome or integrate native Google Sign-In for Android.'
          : 'Your browser settings are blocking required storage for sign-in. Enable cookies/storage (or exit Incognito restrictions) and retry.',
      { canTryRedirect: canRedirectSafely && code === 'auth/operation-not-supported-in-this-environment' }
    );
  }

  if (code === 'auth/network-request-failed') {
    return new AuthFlowError(
      code,
      'Network connection interrupted during sign-in. Check your internet connection and try again.'
    );
  }

  return new AuthFlowError(
    code || 'auth/unknown',
    rawMessage || 'Google sign-in could not be completed. Please try again.'
  );
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

let activeGoogleSignIn: Promise<User> | null = null;
let redirectLaunchInFlight = false;

export function isGoogleSignInInFlight(): boolean {
  return Boolean(activeGoogleSignIn || redirectLaunchInFlight);
}

function isCredentialManagerFallbackError(err: unknown): boolean {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message?: unknown }).message || '')
        : String(err || '');
  const lower = raw.toLowerCase();
  if (
    lower.includes('cancel') ||
    lower.includes('12501') ||
    lower.includes('developer_error') ||
    lower.includes('will_be_overridden')
  ) {
    return false;
  }
  return (
    lower.includes('no credential') ||
    lower.includes('nocredentialexception') ||
    lower.includes('unsupported') ||
    lower.includes('credential manager') ||
    lower.includes('getcredentialunsupportedexception') ||
    lower.includes('provider configuration') ||
    lower.includes('getcredentialproviderconfigurationexception') ||
    lower.includes('no provider')
  );
}

async function signInWithGoogleNativeCapacitor(env: AuthEnvironmentDiagnostics): Promise<User> {
  const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
  let nativeResult;
  try {
    nativeResult = await FirebaseAuthentication.signInWithGoogle({
      useCredentialManager: true,
    });
  } catch (err) {
    if (!isCredentialManagerFallbackError(err)) {
      throw mapAuthError(err, env);
    }
    try {
      // Fallback to native Play Services GoogleSignInClient intent picker (still 100% native, never WebView)
      nativeResult = await FirebaseAuthentication.signInWithGoogle({
        useCredentialManager: false,
      });
    } catch (fallbackErr) {
      throw mapAuthError(fallbackErr, env);
    }
  }

  const idToken = nativeResult?.credential?.idToken;
  const accessToken = nativeResult?.credential?.accessToken || undefined;
  if (!idToken) {
    throw new AuthFlowError(
      'auth/missing-id-token',
      'Native Google Sign-In did not return an ID token. Confirm android/app/google-services.json includes a Web OAuth client and your signing SHA-1/SHA-256 fingerprints are registered in Firebase Console.'
    );
  }

  try {
    const credential = GoogleAuthProvider.credential(idToken, accessToken);
    const cred = await signInWithCredential(auth, credential);
    setRedirectPendingFlag(false);
    return cred.user;
  } catch (err) {
    throw mapAuthError(err, env);
  }
}

/**
 * Primary Google Sign-In flow:
 * - Inside Capacitor Android APK: native Google Sign-In (@capacitor-firebase/authentication)
 *   exchanged via signInWithCredential(auth, GoogleAuthProvider.credential(idToken)).
 *   Never uses browser-based signInWithPopup or signInWithRedirect inside WebView.
 * - Inside external non-Capacitor Android WebViews: fails fast with a clear message.
 * - On Web (AI Studio preview & GitHub Pages): signInWithPopup with redirect guards preserved.
 */
export async function signInWithGoogle(): Promise<User> {
  if (activeGoogleSignIn) return activeGoogleSignIn;
  const env = getAuthEnvironmentDiagnostics();
  if (!env.isBrowser) {
    throw new AuthFlowError('auth/no-browser', 'Google sign-in is only available in a browser.');
  }
  if (env.isCapacitorNative) {
    activeGoogleSignIn = signInWithGoogleNativeCapacitor(env).finally(() => {
      activeGoogleSignIn = null;
    });
    return activeGoogleSignIn;
  }
  if (env.isAndroidWebView) {
    throw new AuthFlowError(
      'auth/webview-oauth-blocked',
      'Google blocks web OAuth popups and redirects inside embedded Android WebViews. Open BLOCKVERSE in Chrome or use the official Android APK.'
    );
  }
  activeGoogleSignIn = (async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider, authPopupRedirectResolver);
      setRedirectPendingFlag(false);
      return cred.user;
    } catch (err) {
      throw mapAuthError(err, env);
    } finally {
      activeGoogleSignIn = null;
    }
  })();
  return activeGoogleSignIn;
}

/**
 * Explicit redirect fallback ONLY for top-level non-iframe, non-WebView browsers
 * where sessionStorage is verified writable (never invoked inside iframes or APKs).
 */
export async function signInWithGoogleRedirect(): Promise<void> {
  if (redirectLaunchInFlight) return;
  const env = getAuthEnvironmentDiagnostics();
  if (env.isCapacitorNative || env.isAndroidWebView) {
    throw new AuthFlowError(
      'auth/webview-oauth-blocked',
      'Redirect sign-in cannot return to https://localhost inside an Android WebView APK. Open BLOCKVERSE in Chrome or use a native Google Sign-In APK build.'
    );
  }
  if (env.isIframe) {
    throw new AuthFlowError(
      'auth/iframe-redirect-blocked',
      'Redirect sign-in cannot run inside an embedded frame. Allow popups or open BLOCKVERSE in a full browser tab.'
    );
  }
  if (!env.sessionStorageAvailable) {
    throw new AuthFlowError(
      'auth/web-storage-unsupported',
      'Redirect sign-in requires sessionStorage, which is blocked in this browser session. Enable site storage or use popup sign-in.'
    );
  }
  redirectLaunchInFlight = true;
  setRedirectPendingFlag(true);
  try {
    await signInWithRedirect(auth, googleProvider, authPopupRedirectResolver);
  } catch (err) {
    setRedirectPendingFlag(false);
    throw mapAuthError(err, env);
  } finally {
    redirectLaunchInFlight = false;
  }
}

/**
 * Processes a pending Firebase OAuth redirect result once on startup so
 * returning users always land back in the BLOCKVERSE account interface.
 */
export function consumeGoogleRedirectResult(): Promise<{
  user: User | null;
  wasRedirectFlow: boolean;
  error: AuthFlowError | null;
}> {
  if (redirectCheckPromise) return redirectCheckPromise;
  const env = getAuthEnvironmentDiagnostics();
  if (env.isCapacitorNative || env.isAndroidWebView) {
    redirectCheckPromise = Promise.resolve({
      user: auth.currentUser,
      wasRedirectFlow: false,
      error: null,
    });
    return redirectCheckPromise;
  }
  const wasPending = hasRedirectPendingFlag();
  redirectCheckPromise = (async () => {
    try {
      const result = await getRedirectResult(auth, authPopupRedirectResolver);
      if (result?.user) {
        return { user: result.user, wasRedirectFlow: true, error: null };
      }
      return { user: auth.currentUser, wasRedirectFlow: wasPending, error: null };
    } catch (err) {
      if (auth.currentUser) {
        return { user: auth.currentUser, wasRedirectFlow: wasPending, error: null };
      }
      return {
        user: null,
        wasRedirectFlow: wasPending,
        error: mapAuthError(err, env),
      };
    } finally {
      setRedirectPendingFlag(false);
    }
  })();
  return redirectCheckPromise;
}

export async function signOutAccount(): Promise<void> {
  setRedirectPendingFlag(false);
  activeGoogleSignIn = null;
  redirectLaunchInFlight = false;
  redirectCheckPromise = null;
  if (getAuthEnvironmentDiagnostics().isCapacitorNative) {
    try {
      const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
      await FirebaseAuthentication.signOut();
    } catch {
      // Proceed to clear JS Firebase Auth session even if native credential state clear fails
    }
  }
  await signOut(auth);
}

export async function getFreshIdToken(forceRefresh = false): Promise<string> {
  if (!auth.currentUser) {
    throw new Error('Sign in required for multiplayer.');
  }
  return auth.currentUser.getIdToken(forceRefresh);
}

export function loadLocalWardrobe(): WardrobeStateData {
  try {
    const raw = localStorage.getItem(LOCAL_WARDROBE_KEY);
    if (!raw) return DEFAULT_WARDROBE;
    const parsed = JSON.parse(raw) as Partial<WardrobeStateData>;
    return {
      avatarMode: parsed.avatarMode === 'classic' ? 'classic' : 'custom',
      activeSkinId: parsed.activeSkinId || DEFAULT_WARDROBE.activeSkinId,
      skinTone: parsed.skinTone || DEFAULT_WARDROBE.skinTone,
      equipped: parsed.equipped && typeof parsed.equipped === 'object' ? parsed.equipped : { ...DEFAULT_WARDROBE.equipped },
      outfits: Array.isArray(parsed.outfits) ? parsed.outfits.slice(0, 12) : [...DEFAULT_WARDROBE.outfits],
    };
  } catch {
    return DEFAULT_WARDROBE;
  }
}

export function saveLocalWardrobe(data: WardrobeStateData): void {
  try {
    localStorage.setItem(LOCAL_WARDROBE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

function mapWardrobeDoc(d: Record<string, unknown>): WardrobeStateData {
  return {
    avatarMode: d.avatarMode === 'classic' ? 'classic' : 'custom',
    activeSkinId: String(d.activeSkinId || DEFAULT_WARDROBE.activeSkinId),
    skinTone: String(d.skinTone || DEFAULT_WARDROBE.skinTone),
    equipped: (d.equipped && typeof d.equipped === 'object' ? d.equipped : {}) as WardrobeStateData['equipped'],
    outfits: Array.isArray(d.outfits) ? (d.outfits as SavedOutfitPreset[]).slice(0, 12) : [...DEFAULT_WARDROBE.outfits],
  };
}

function mapUserProfileDoc(d: Record<string, unknown>): UserProfileData {
  return {
    uid: String(d.uid),
    username: String(d.username),
    usernameLower: String(d.usernameLower),
    avatarMode: d.avatarMode === 'classic' ? 'classic' : 'custom',
    activeSkinId: String(d.activeSkinId || 'classic_ranger'),
    status: d.status === 'in_world' ? 'in_world' : d.status === 'online' ? 'online' : 'offline',
    currentWorldName: String(d.currentWorldName || ''),
    allowFriendRequests: Boolean(d.allowFriendRequests ?? true),
    allowPrivateMessages: Boolean(d.allowPrivateMessages ?? true),
    allowWorldInvites: Boolean(d.allowWorldInvites ?? true),
    showOnlineStatus: Boolean(d.showOnlineStatus ?? true),
  };
}

export async function loadWardrobeForUser(uid?: string | null): Promise<WardrobeStateData> {
  const local = loadLocalWardrobe();
  if (!uid) return local;
  const path = `wardrobe/${uid}`;
  const ref = doc(db, 'wardrobe', uid);
  try {
    const snap =
      typeof navigator !== 'undefined' && navigator.onLine === false
        ? await getDocFromCache(ref)
        : await getDoc(ref);
    if (!snap.exists()) return local;
    const loaded = mapWardrobeDoc(snap.data() as Record<string, unknown>);
    saveLocalWardrobe(loaded);
    return loaded;
  } catch (err) {
    if (isFirestoreOfflineError(err) || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      try {
        const cached = await getDocFromCache(ref);
        if (cached.exists()) {
          const loaded = mapWardrobeDoc(cached.data() as Record<string, unknown>);
          saveLocalWardrobe(loaded);
          return loaded;
        }
      } catch {
        // No cached wardrobe document available yet; fall back to local storage.
      }
      console.warn('[Wardrobe] Cloud unavailable; using local wardrobe.');
      return local;
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveWardrobeForUser(uid: string | null | undefined, data: WardrobeStateData): Promise<void> {
  saveLocalWardrobe(data);
  if (!uid) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    console.warn('[Wardrobe] Offline; saved locally and will sync when back online.');
    return;
  }
  const path = `wardrobe/${uid}`;
  try {
    await setDoc(doc(db, 'wardrobe', uid), {
      uid,
      avatarMode: data.avatarMode,
      activeSkinId: data.activeSkinId,
      skinTone: data.skinTone,
      equipped: data.equipped,
      outfits: data.outfits.slice(0, 12),
      updatedAt: serverTimestamp(),
    });
    // Mirror summary mode/skin on public profile if exists
    const pRef = doc(db, 'users', uid);
    const pSnap = await getDoc(pRef);
    if (pSnap.exists()) {
      await updateDoc(pRef, {
        avatarMode: data.avatarMode,
        activeSkinId: data.activeSkinId,
        lastSeen: serverTimestamp(),
      });
    }
  } catch (err) {
    if (isFirestoreOfflineError(err)) {
      console.warn('[Wardrobe] Cloud unavailable; saved locally.');
      return;
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadUserProfile(uid: string): Promise<UserProfileData | null> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap =
      typeof navigator !== 'undefined' && navigator.onLine === false
        ? await getDocFromCache(ref)
        : await getDoc(ref);
    if (!snap.exists()) return null;
    return mapUserProfileDoc(snap.data() as Record<string, unknown>);
  } catch (err) {
    if (isFirestoreOfflineError(err) || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      try {
        const cached = await getDocFromCache(ref);
        if (cached.exists()) {
          return mapUserProfileDoc(cached.data() as Record<string, unknown>);
        }
      } catch {
        // No cached user profile available while offline.
      }
      console.warn('[Auth] Profile unavailable while offline; continuing in offline mode.');
      return null;
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function validateUsernamePolicy(username: string): Promise<{ valid: boolean; reason?: string }> {
  const trimmed = username.trim();
  if (trimmed.length < 3 || trimmed.length > 18) {
    return { valid: false, reason: 'Username must be 3 to 18 characters.' };
  }
  if (!/^[a-zA-Z0-9_]+$/.test(trimmed)) {
    return { valid: false, reason: 'Use only letters, numbers, and underscores.' };
  }
  if (isMpServerConfiguredForCurrentPlatform()) {
    try {
      const res = await fetch(`${getMpBaseUrl()}/api/validate-username`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: trimmed }),
      });
      if (res.ok) {
        return (await res.json()) as { valid: boolean; reason?: string };
      }
    } catch {
      // Fallback client policy if server unreachable temporarily
    }
  }
  const lower = trimmed.toLowerCase();
  const reserved = ['admin', 'moderator', 'blockverse', 'staff', 'official', 'support', 'system', 'owner'];
  if (reserved.some((t) => lower.includes(t))) {
    return { valid: false, reason: 'That name is reserved to prevent impersonation.' };
  }
  return { valid: true };
}

/**
 * Atomically claims a case-insensitive unique username and initializes public + private profile records.
 */
export async function claimUniqueUsername(user: User, rawUsername: string): Promise<UserProfileData> {
  const trimmed = rawUsername.trim();
  const policy = await validateUsernamePolicy(trimmed);
  if (!policy.valid) {
    throw new Error(policy.reason || 'Invalid username.');
  }
  const lower = trimmed.toLowerCase();
  const wardrobe = loadLocalWardrobe();

  try {
    await runTransaction(db, async (tx) => {
      const unameRef = doc(db, 'usernames', lower);
      const userRef = doc(db, 'users', user.uid);
      const privateRef = doc(db, 'users', user.uid, 'private', 'info');

      const [unameSnap, userSnap] = await Promise.all([tx.get(unameRef), tx.get(userRef)]);
      if (unameSnap.exists() && unameSnap.data().uid !== user.uid) {
        throw new Error('That username is already taken. Please pick another.');
      }

      // Release old username reservation if changing
      if (userSnap.exists()) {
        const oldLower = String(userSnap.data().usernameLower || '');
        if (oldLower && oldLower !== lower) {
          tx.delete(doc(db, 'usernames', oldLower));
        }
      }

      if (!unameSnap.exists()) {
        tx.set(unameRef, {
          uid: user.uid,
          username: trimmed,
          claimedAt: serverTimestamp(),
        });
      }

      if (userSnap.exists()) {
        tx.update(userRef, {
          username: trimmed,
          usernameLower: lower,
          lastSeen: serverTimestamp(),
        });
      } else {
        tx.set(userRef, {
          uid: user.uid,
          username: trimmed,
          usernameLower: lower,
          avatarMode: wardrobe.avatarMode,
          activeSkinId: wardrobe.activeSkinId,
          status: 'online',
          currentWorldName: '',
          lastSeen: serverTimestamp(),
          allowFriendRequests: true,
          allowPrivateMessages: true,
          allowWorldInvites: true,
          showOnlineStatus: true,
          createdAt: serverTimestamp(),
        });
      }

      tx.set(privateRef, {
        uid: user.uid,
        email: (user.email || `${user.uid}@local.invalid`).slice(0, 254),
        displayName: (user.displayName || trimmed).slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    });

    const fresh = await loadUserProfile(user.uid);
    if (!fresh) throw new Error('Profile creation failed.');
    return fresh;
  } catch (err) {
    if (err instanceof Error && (err.message.includes('already taken') || err.message.includes('reserved'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `usernames/${lower}`);
  }
}

export async function updatePrivacySettings(
  uid: string,
  settings: Partial<
    Pick<
      UserProfileData,
      'allowFriendRequests' | 'allowPrivateMessages' | 'allowWorldInvites' | 'showOnlineStatus'
    >
  >
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...settings,
      lastSeen: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function searchPlayerByUsername(rawUsername: string): Promise<UserProfileData | null> {
  const lower = rawUsername.trim().toLowerCase();
  if (!lower) return null;
  try {
    const unameSnap = await getDoc(doc(db, 'usernames', lower));
    if (!unameSnap.exists()) return null;
    const targetUid = String(unameSnap.data().uid);
    return await loadUserProfile(targetUid);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `usernames/${lower}`);
  }
}

export async function sendFriendRequest(
  me: UserProfileData,
  target: UserProfileData
): Promise<void> {
  if (me.uid === target.uid) throw new Error('You cannot add yourself.');
  if (!target.allowFriendRequests) {
    throw new Error('This player is not accepting friend requests right now.');
  }
  const id = `fr_${pairIdFor(me.uid, target.uid)}`;
  const reqRef = doc(db, 'friendRequests', id);
  const payload = {
    fromUid: me.uid,
    fromUsername: me.username,
    toUid: target.uid,
    toUsername: target.username,
    status: 'pending' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(reqRef, payload);
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (code === 'permission-denied') {
      try {
        const existing = await getDoc(reqRef);
        if (existing.exists()) {
          const data = existing.data();
          if (data.status === 'pending') {
            throw new Error('A friend request is already pending with this player.');
          }
          if (data.status === 'accepted') {
            throw new Error('You are already friends with this player.');
          }
          if (data.status === 'rejected' && (data.fromUid === me.uid || data.toUid === me.uid)) {
            await deleteDoc(reqRef);
            await setDoc(reqRef, payload);
            return;
          }
        }
      } catch (innerErr) {
        if (
          innerErr instanceof Error &&
          (innerErr.message.includes('already pending') || innerErr.message.includes('already friends'))
        ) {
          throw innerErr;
        }
      }
    }
    handleFirestoreError(err, OperationType.CREATE, `friendRequests/${id}`);
  }
}

export async function loadFriendRequests(uid: string): Promise<{
  incoming: FriendRequestRecord[];
  outgoing: FriendRequestRecord[];
}> {
  try {
    const [inSnap, outSnap] = await Promise.all([
      getDocs(query(collection(db, 'friendRequests'), where('toUid', '==', uid), where('status', '==', 'pending'))),
      getDocs(query(collection(db, 'friendRequests'), where('fromUid', '==', uid), where('status', '==', 'pending'))),
    ]);
    const mapDoc = (d: { id: string; data: () => Record<string, unknown> }): FriendRequestRecord => {
      const data = d.data();
      return {
        id: d.id,
        fromUid: String(data.fromUid),
        fromUsername: String(data.fromUsername),
        toUid: String(data.toUid),
        toUsername: String(data.toUsername),
        status: data.status as 'pending' | 'accepted' | 'rejected',
      };
    };
    return {
      incoming: inSnap.docs.map(mapDoc),
      outgoing: outSnap.docs.map(mapDoc),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'friendRequests');
  }
}

export async function respondFriendRequest(
  req: FriendRequestRecord,
  accept: boolean
): Promise<void> {
  try {
    if (accept) {
      const batch = writeBatch(db);
      batch.update(doc(db, 'friendRequests', req.id), {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });
      const pid = pairIdFor(req.fromUid, req.toUid);
      const sorted = [
        { uid: req.fromUid, username: req.fromUsername },
        { uid: req.toUid, username: req.toUsername },
      ].sort((a, b) => a.uid.localeCompare(b.uid));
      batch.set(doc(db, 'friendships', pid), {
        memberUids: [sorted[0].uid, sorted[1].uid],
        uidA: sorted[0].uid,
        usernameA: sorted[0].username,
        uidB: sorted[1].uid,
        usernameB: sorted[1].username,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await updateDoc(doc(db, 'friendRequests', req.id), {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `friendRequests/${req.id}`);
  }
}

export async function loadFriendships(uid: string): Promise<FriendshipRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'friendships'), where('memberUids', 'array-contains', uid))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      const isA = data.uidA === uid;
      return {
        pairId: d.id,
        friendUid: String(isA ? data.uidB : data.uidA),
        friendUsername: String(isA ? data.usernameB : data.usernameA),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'friendships');
  }
}

export async function removeFriendship(pairId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'friendships', pairId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friendships/${pairId}`);
  }
}

export async function blockPlayer(ownerUid: string, targetUid: string, targetUsername: string): Promise<void> {
  try {
    await setDoc(doc(db, 'blocks', ownerUid, 'blocked', targetUid), {
      ownerUid,
      blockedUid: targetUid,
      blockedUsername: targetUsername,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `blocks/${ownerUid}/blocked/${targetUid}`);
  }
}

export async function unblockPlayer(ownerUid: string, targetUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'blocks', ownerUid, 'blocked', targetUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `blocks/${ownerUid}/blocked/${targetUid}`);
  }
}

export async function loadBlockedUsers(ownerUid: string): Promise<BlockedRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'blocks', ownerUid, 'blocked'));
    return snap.docs.map((d) => ({
      blockedUid: String(d.data().blockedUid),
      blockedUsername: String(d.data().blockedUsername),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `blocks/${ownerUid}/blocked`);
  }
}

export async function submitReport(
  reporter: UserProfileData,
  targetUid: string,
  targetUsername: string,
  worldId: string,
  category: ReportCategory,
  details: string
): Promise<void> {
  const id = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'reports', id), {
      reporterUid: reporter.uid,
      reporterUsername: reporter.username,
      targetUid,
      targetUsername,
      worldId,
      category,
      details: details.trim().slice(0, 500),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${id}`);
  }
}

export async function sendWorldInviteDoc(
  me: UserProfileData,
  toUid: string,
  worldId: string,
  worldName: string,
  inviteCode: string
): Promise<void> {
  const id = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'worldInvites', id), {
      fromUid: me.uid,
      fromUsername: me.username,
      toUid,
      worldId,
      worldName: worldName.slice(0, 48),
      inviteCode: inviteCode.toUpperCase(),
      status: 'pending',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `worldInvites/${id}`);
  }
}

export async function loadIncomingWorldInvites(uid: string): Promise<WorldInviteRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'worldInvites'), where('toUid', '==', uid), where('status', '==', 'pending'))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        fromUid: String(data.fromUid),
        fromUsername: String(data.fromUsername),
        toUid: String(data.toUid),
        worldId: String(data.worldId),
        worldName: String(data.worldName),
        inviteCode: String(data.inviteCode),
        status: 'pending',
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'worldInvites');
  }
}

export async function dismissWorldInvite(inviteId: string, status: 'accepted' | 'dismissed'): Promise<void> {
  try {
    await updateDoc(doc(db, 'worldInvites', inviteId), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `worldInvites/${inviteId}`);
  }
}

export async function loadDirectMessages(uidA: string, uidB: string): Promise<DirectMessageRecord[]> {
  const pid = pairIdFor(uidA, uidB);
  try {
    const snap = await getDocs(
      query(collection(db, 'directMessages', pid, 'messages'), orderBy('createdAt', 'asc'), limit(40))
    );
    return snap.docs.map((d) => ({
      id: d.id,
      senderUid: String(d.data().senderUid),
      senderUsername: String(d.data().senderUsername),
      text: String(d.data().text),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `directMessages/${pid}/messages`);
  }
}

export async function sendDirectMessage(
  me: UserProfileData,
  targetUid: string,
  text: string
): Promise<void> {
  const clean = text.trim().slice(0, 400);
  if (!clean) return;
  const pid = pairIdFor(me.uid, targetUid);
  const id = `dm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'directMessages', pid, 'messages', id), {
      senderUid: me.uid,
      senderUsername: me.username,
      text: clean,
      channel: 'direct',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `directMessages/${pid}/messages/${id}`);
  }
}
