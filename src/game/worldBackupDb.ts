import { WorldSaveData } from './types';

const DB_NAME = 'blockverse_worlds_db_v1';
const DB_VERSION = 1;
const STORE_WORLDS = 'worlds';
const STORE_BACKUPS = 'backups';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openWorldsDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_WORLDS)) {
          db.createObjectStore(STORE_WORLDS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_BACKUPS)) {
          db.createObjectStore(STORE_BACKUPS, { keyPath: 'id' });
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

export async function putWorldInIdb(data: WorldSaveData): Promise<boolean> {
  if (!data.id) return false;
  const db = await openWorldsDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_WORLDS, STORE_BACKUPS], 'readwrite');
      const worldsStore = tx.objectStore(STORE_WORLDS);
      const backupsStore = tx.objectStore(STORE_BACKUPS);

      const existingReq = worldsStore.get(data.id!);
      existingReq.onsuccess = () => {
        if (existingReq.result) {
          // Keep last-known-good snapshot before writing new version
          backupsStore.put(existingReq.result);
        }
        worldsStore.put(data);
      };
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function getWorldFromIdb(id: string): Promise<WorldSaveData | null> {
  const db = await openWorldsDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_WORLDS, 'readonly');
      const req = tx.objectStore(STORE_WORLDS).get(id);
      req.onsuccess = () => resolve((req.result as WorldSaveData) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getWorldBackupFromIdb(id: string): Promise<WorldSaveData | null> {
  const db = await openWorldsDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_BACKUPS, 'readonly');
      const req = tx.objectStore(STORE_BACKUPS).get(id);
      req.onsuccess = () => resolve((req.result as WorldSaveData) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getAllWorldsFromIdb(): Promise<WorldSaveData[]> {
  const db = await openWorldsDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_WORLDS, 'readonly');
      const req = tx.objectStore(STORE_WORLDS).getAll();
      req.onsuccess = () => {
        const res = req.result;
        resolve(Array.isArray(res) ? (res as WorldSaveData[]) : []);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function deleteWorldFromIdb(id: string): Promise<boolean> {
  const db = await openWorldsDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_WORLDS, STORE_BACKUPS], 'readwrite');
      tx.objectStore(STORE_WORLDS).delete(id);
      tx.objectStore(STORE_BACKUPS).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}
