import { initializeApp, getApps } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  inMemoryPersistence,
  type Auth,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export interface AuthEnvironmentDiagnostics {
  isBrowser: boolean;
  isIframe: boolean;
  isAndroidChrome: boolean;
  sessionStorageAvailable: boolean;
  localStorageAvailable: boolean;
  origin: string;
  hostname: string;
  authDomain: string;
}

function testStorage(kind: 'sessionStorage' | 'localStorage'): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const store = window[kind];
    if (!store) return false;
    const probeKey = '__bv_storage_probe__';
    store.setItem(probeKey, '1');
    const ok = store.getItem(probeKey) === '1';
    store.removeItem(probeKey);
    return ok;
  } catch {
    return false;
  }
}

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    // Cross-origin frame access throws SecurityError when embedded in another origin.
    return true;
  }
}

export function isAndroidChrome(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Android/i.test(ua) && /Chrome\//i.test(ua) && !/EdgA|OPR|SamsungBrowser/i.test(ua);
}

export function isSessionStorageAvailable(): boolean {
  return testStorage('sessionStorage');
}

export function getAuthEnvironmentDiagnostics(): AuthEnvironmentDiagnostics {
  const isBrowser = typeof window !== 'undefined';
  return {
    isBrowser,
    isIframe: isEmbeddedIframe(),
    isAndroidChrome: isAndroidChrome(),
    sessionStorageAvailable: isSessionStorageAvailable(),
    localStorageAvailable: testStorage('localStorage'),
    origin: isBrowser ? window.location.origin : '',
    hostname: isBrowser ? window.location.hostname : '',
    authDomain: firebaseConfig.authDomain,
  };
}

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

export const authPopupRedirectResolver =
  typeof window !== 'undefined' ? browserPopupRedirectResolver : undefined;

function initFirebaseAuth(): Auth {
  if (typeof window === 'undefined') {
    return getAuth(app);
  }
  try {
    return initializeAuth(app, {
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
        inMemoryPersistence,
      ],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    // Already initialized (e.g., Vite HMR reload) — reuse existing Auth instance safely.
    return getAuth(app);
  }
}

export const auth = initFirebaseAuth();
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

function initDb() {
  const transportOptions =
    typeof window !== 'undefined'
      ? { experimentalForceLongPolling: true }
      : {};

  try {
    return initializeFirestore(
      app,
      {
        ...transportOptions,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          ...transportOptions,
          localCache: memoryLocalCache(),
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch {
      return getFirestore(app, firebaseConfig.firestoreDatabaseId);
    }
  }
}

export const db = initDb();
export const firebaseProjectId = firebaseConfig.projectId;
export const firestoreDatabaseId = firebaseConfig.firestoreDatabaseId;

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    const message = error instanceof Error ? error.message : String(error);
    if (code === 'permission-denied' || code === 'not-found') {
      // Rules responded, confirming live connectivity to the named database.
      return true;
    }
    if (
      code === 'unavailable' ||
      code === 'deadline-exceeded' ||
      message.includes('the client is offline')
    ) {
      console.warn('Firestore backend unavailable; operating in offline mode.');
      return false;
    }
    console.warn('Firestore connectivity check failed:', message);
    return false;
  }
}
