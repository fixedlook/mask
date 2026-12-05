import { BacktestSession, Candle } from '../types';

const DB_NAME = 'nq-backtest-v1';
const DB_VERSION = 1;
const STORE_SESSIONS = 'sessions';
const STORE_DATASETS = 'datasets';

export interface StoredDataset {
  id: string;
  name: string;
  importedAt: number;
  barCount: number;
  firstTime: number;
  lastTime: number;
  bars: Candle[];
}

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
        db.createObjectStore(STORE_SESSIONS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_DATASETS)) {
        db.createObjectStore(STORE_DATASETS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx<T>(
  store: string,
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const req = fn(t.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

// ---------------- Sessions ----------------

export async function getAllSessions(): Promise<BacktestSession[]> {
  try {
    const all = await tx<BacktestSession[]>(STORE_SESSIONS, 'readonly', (s) => s.getAll());
    return (all || []).sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function saveSession(session: BacktestSession): Promise<void> {
  try {
    await tx(STORE_SESSIONS, 'readwrite', (s) => s.put({ ...session, updatedAt: Date.now() }));
  } catch (e) {
    console.warn('saveSession failed', e);
  }
}

export async function deleteSession(id: string): Promise<void> {
  try {
    await tx(STORE_SESSIONS, 'readwrite', (s) => s.delete(id));
  } catch (e) {
    console.warn('deleteSession failed', e);
  }
}

// ---------------- Datasets (CSV imports) ----------------

export async function getAllDatasets(): Promise<StoredDataset[]> {
  try {
    const all = await tx<StoredDataset[]>(STORE_DATASETS, 'readonly', (s) => s.getAll());
    return (all || []).sort((a, b) => b.importedAt - a.importedAt);
  } catch {
    return [];
  }
}

export async function saveDataset(ds: StoredDataset): Promise<void> {
  await tx(STORE_DATASETS, 'readwrite', (s) => s.put(ds));
}

export async function deleteDataset(id: string): Promise<void> {
  try {
    await tx(STORE_DATASETS, 'readwrite', (s) => s.delete(id));
  } catch (e) {
    console.warn('deleteDataset failed', e);
  }
}

export function clearDbCache() {
  dbPromise = null;
}
