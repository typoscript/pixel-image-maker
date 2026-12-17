/**
 * Browser auto-save persistence backed by IndexedDB with a safe `localStorage`
 * fallback (zero React dependencies).
 */

import { readLocalStorageItem, writeLocalStorageJson } from './localStorage';
import { parseProjectData, parseProjectJson } from './projectStorage';
import type { PixelProjectFile, RestoredProjectData } from './projectStorage';

const IDB_NAME = 'pixel-image-maker-storage';
const IDB_VERSION = 1;
const IDB_STORE_NAME = 'projects';
const IDB_AUTOSAVE_KEY = 'autosave';
const LOCAL_STORAGE_FALLBACK_KEY = 'pixel-image-maker.autosave.v1';

function openAutoSaveDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function saveToLocalStorageFallback(project: PixelProjectFile): void {
  writeLocalStorageJson(LOCAL_STORAGE_FALLBACK_KEY, project);
}

function loadFromLocalStorageFallback(): RestoredProjectData | null {
  const raw = readLocalStorageItem(LOCAL_STORAGE_FALLBACK_KEY);
  if (!raw) {
    return null;
  }
  const parsed = parseProjectJson(raw);
  return parsed.ok ? parsed.data : null;
}

/**
 * Persists the current workspace snapshot to IndexedDB (falling back to localStorage
 * when IndexedDB is unavailable) so work survives page refreshes.
 */
export async function saveAutoSaveProject(
  project: PixelProjectFile,
): Promise<boolean> {
  const db = await openAutoSaveDb();
  if (!db) {
    saveToLocalStorageFallback(project);
    return true;
  }

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      store.put(project, IDB_AUTOSAVE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        saveToLocalStorageFallback(project);
        resolve(false);
      };
    } catch {
      db.close();
      saveToLocalStorageFallback(project);
      resolve(false);
    }
  });
}

/**
 * Loads and validates the most recent auto-saved workspace from IndexedDB
 * (falling back to localStorage). Returns `null` if no valid snapshot exists.
 */
export async function loadAutoSaveProject(): Promise<RestoredProjectData | null> {
  const db = await openAutoSaveDb();
  if (!db) {
    return loadFromLocalStorageFallback();
  }

  const rawFromDb = await new Promise<unknown>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDB_STORE_NAME);
      const request = store.get(IDB_AUTOSAVE_KEY);
      request.onsuccess = () => {
        db.close();
        resolve(request.result);
      };
      request.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });

  if (rawFromDb) {
    const parsed = parseProjectData(rawFromDb);
    if (parsed.ok) {
      return parsed.data;
    }
  }

  return loadFromLocalStorageFallback();
}
