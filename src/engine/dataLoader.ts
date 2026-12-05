import { Candle } from '../types';
import { decodeBinaryCandles, parseHistoricalCSV } from './resampler';
import { getAllDatasets, saveDataset, StoredDataset } from './db';

export interface LoadedData {
  bars1m: Candle[];
  preHistory1h: Candle[];
  customDatasets: StoredDataset[];
  bundledBars: number;
  bundledFrom: number;
  bundledTo: number;
}

let cache: LoadedData | null = null;

async function fetchBin(url: string): Promise<Candle[]> {
  const res = await fetch(url, { cache: 'force-cache' });
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  const buf = await res.arrayBuffer();
  return decodeBinaryCandles(buf);
}

/**
 * Loads the bundled real CME NQ history (1-minute intraday + 1-hour macro context)
 * and overlays any user-imported CSV datasets persisted in IndexedDB.
 */
export async function loadAllData(force = false): Promise<LoadedData> {
  if (cache && !force) return cache;

  const base = import.meta.env.BASE_URL || './';
  const [bars1m, preHistory1h, datasets] = await Promise.all([
    fetchBin(`${base}data/nq_1m.bin`).catch(() => [] as Candle[]),
    fetchBin(`${base}data/nq_1h_pre.bin`).catch(() => [] as Candle[]),
    getAllDatasets(),
  ]);

  const bundledBars = bars1m.length;
  const bundledFrom = bars1m[0]?.time ?? 0;
  const bundledTo = bars1m[bars1m.length - 1]?.time ?? 0;

  // Merge all custom imported candles into the intraday base (dedupe by timestamp)
  if (datasets.length > 0) {
    const map = new Map<number, Candle>();
    for (const ds of datasets) for (const b of ds.bars) map.set(b.time, b);
    // Imported data wins for overlapping timestamps
    const merged = [...bars1m];
    for (const b of map.values()) merged.push(b);
    merged.sort((a, b) => a.time - b.time);
    const dedup: Candle[] = [];
    for (let i = 0; i < merged.length; i++) {
      if (i === 0 || merged[i].time !== merged[i - 1].time) dedup.push(merged[i]);
      else dedup[dedup.length - 1] = merged[i];
    }
    bars1m.length = 0;
    bars1m.push(...dedup);
  }

  cache = {
    bars1m,
    preHistory1h,
    customDatasets: datasets,
    bundledBars: bundledBars || bars1m.length,
    bundledFrom: bundledFrom || (bars1m[0]?.time ?? 0),
    bundledTo: bundledTo || (bars1m[bars1m.length - 1]?.time ?? 0),
  };
  return cache;
}

export function getCachedData(): LoadedData | null {
  return cache;
}

/**
 * Imports a CSV/TXT historical file into the bars array and persists it into IndexedDB.
 */
export async function importCsvFile(
  file: File,
  onProgress?: (msg: string) => void
): Promise<{ dataset: StoredDataset; loaded: LoadedData }> {
  onProgress?.('Reading file…');
  const text = await file.text();
  onProgress?.('Parsing bars…');
  const bars = parseHistoricalCSV(text);
  if (bars.length === 0) {
    throw new Error(
      'No valid bars found. Expected columns like: datetime,open,high,low,close,volume (UTC or with timezone offset).'
    );
  }
  const dataset: StoredDataset = {
    id: `ds_${Date.now().toString(36)}`,
    name: file.name,
    importedAt: Date.now(),
    barCount: bars.length,
    firstTime: bars[0].time,
    lastTime: bars[bars.length - 1].time,
    bars,
  };
  onProgress?.('Saving to IndexedDB…');
  await saveDataset(dataset);
  onProgress?.('Merging into chart…');
  const loaded = await loadAllData(true);
  return { dataset, loaded };
}

export function formatBarCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}
