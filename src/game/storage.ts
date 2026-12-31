import { createInitialDeltaSave, DEFAULT_SEED, parseSaveJson } from './rules';
import type { DeltaSave } from './types';

const DB_NAME = 'aphelion_protocol_db';
const STORE_NAME = 'delta_saves';
const SAVE_KEY = 'active_slot';
const LS_FALLBACK_KEY = 'aphelion_protocol_delta_save_v1';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadDeltaSave(): Promise<DeltaSave | null> {
  const db = await openDb();
  if (db) {
    try {
      const result = await new Promise<string | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(SAVE_KEY);
        req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
        req.onerror = () => resolve(null);
      });
      const parsed = parseSaveJson(result);
      if (parsed) return parsed;
    } catch {
      // Fall through to localStorage
    }
  }
  try {
    return parseSaveJson(localStorage.getItem(LS_FALLBACK_KEY));
  } catch {
    return null;
  }
}

export async function persistDeltaSave(save: DeltaSave): Promise<void> {
  const stamped: DeltaSave = {
    ...save,
    savedAtIso: new Date().toISOString(),
  };
  const serialized = JSON.stringify(stamped);

  try {
    localStorage.setItem(LS_FALLBACK_KEY, serialized);
  } catch {
    // Ignore storage quota issues in restricted iframes
  }

  const db = await openDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(serialized, SAVE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // localStorage fallback already stored
    }
  }
}

export async function resetDeltaSave(seedKey: string = DEFAULT_SEED): Promise<DeltaSave> {
  const fresh = createInitialDeltaSave(seedKey);
  await persistDeltaSave(fresh);
  return fresh;
}
