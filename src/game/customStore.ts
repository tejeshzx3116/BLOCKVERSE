/**
 * Offline-first IndexedDB storage for BLOCKVERSE custom Texture Packs and Add-ons.
 * Automatically falls back to an in-memory map in non-browser or restricted environments.
 */

const DB_NAME = 'blockverse_custom_assets_v1';
const DB_VERSION = 1;
const STORE_PACKS = 'texture_packs';
const STORE_ADDONS = 'addons';

const memoryPacks = new Map<string, unknown>();
const memoryAddons = new Map<string, unknown>();

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') {
    dbPromise = Promise.resolve(null);
    return dbPromise;
  }

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PACKS)) {
          db.createObjectStore(STORE_PACKS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_ADDONS)) {
          db.createObjectStore(STORE_ADDONS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbGetAll<T>(storeName: string, fallback: Map<string, unknown>): Promise<T[]> {
  const db = await openDb();
  if (!db) {
    return Array.from(fallback.values()) as T[];
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => resolve(Array.from(fallback.values()) as T[]);
    } catch {
      resolve(Array.from(fallback.values()) as T[]);
    }
  });
}

async function idbPut<T extends { id: string }>(
  storeName: string,
  value: T,
  fallback: Map<string, unknown>
): Promise<boolean> {
  fallback.set(value.id, value);
  const db = await openDb();
  if (!db) return true;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.put(value);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function idbDelete(
  storeName: string,
  id: string,
  fallback: Map<string, unknown>
): Promise<boolean> {
  fallback.delete(id);
  const db = await openDb();
  if (!db) return true;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.delete(id);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export function listStoredTexturePacks<T>(): Promise<T[]> {
  return idbGetAll<T>(STORE_PACKS, memoryPacks);
}

export function saveStoredTexturePack<T extends { id: string }>(pack: T): Promise<boolean> {
  return idbPut<T>(STORE_PACKS, pack, memoryPacks);
}

export function deleteStoredTexturePack(id: string): Promise<boolean> {
  return idbDelete(STORE_PACKS, id, memoryPacks);
}

export function listStoredAddons<T>(): Promise<T[]> {
  return idbGetAll<T>(STORE_ADDONS, memoryAddons);
}

export function saveStoredAddon<T extends { id: string }>(addon: T): Promise<boolean> {
  return idbPut<T>(STORE_ADDONS, addon, memoryAddons);
}

export function deleteStoredAddon(id: string): Promise<boolean> {
  return idbDelete(STORE_ADDONS, id, memoryAddons);
}
