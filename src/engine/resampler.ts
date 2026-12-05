import { Candle, Timeframe, TIMEFRAME_SECONDS } from '../types';
import { evaluateIntraBar } from './tickSimulator';

/**
 * Decodes our ultra-compact binary format (.bin):
 * uint32 count
 * repeated `count` times (18 bytes each):
 *   uint32 ts
 *   int32  open_ticks (price * 4)
 *   int16  high_diff_ticks
 *   int16  low_diff_ticks
 *   int16  close_diff_ticks
 *   uint32 volume
 */
export function decodeBinaryCandles(buffer: ArrayBuffer): Candle[] {
  const view = new DataView(buffer);
  const count = view.getUint32(0, true);
  const candles: Candle[] = new Array(count);
  let offset = 4;
  for (let i = 0; i < count; i++) {
    const time = view.getUint32(offset, true);
    const openTicks = view.getInt32(offset + 4, true);
    const highDiff = view.getInt16(offset + 8, true);
    const lowDiff = view.getInt16(offset + 10, true);
    const closeDiff = view.getInt16(offset + 12, true);
    const volume = view.getUint32(offset + 14, true);

    candles[i] = {
      time,
      open: openTicks * 0.25,
      high: (openTicks + highDiff) * 0.25,
      low: (openTicks + lowDiff) * 0.25,
      close: (openTicks + closeDiff) * 0.25,
      volume,
    };
    offset += 18;
  }
  return candles;
}

/**
 * Parses uploaded CSV/TXT historical NQ files.
 * Supports TradingView CSV, NinjaTrader semicolon/comma, Databento, MetaTrader, TopstepX, HistData.
 */
export function parseHistoricalCSV(text: string): Candle[] {
  const lines = text.split(/\r?\n/);
  const result: Candle[] = [];
  if (lines.length < 2) return result;

  // Detect delimiter
  const sampleLine = lines.find((l, idx) => idx > 0 && l.trim().length > 5) || lines[0];
  const delim = sampleLine.includes(';') ? ';' : sampleLine.includes('\t') ? '\t' : ',';

  const headerParts = lines[0].toLowerCase().split(delim).map((s) => s.trim().replace(/"/g, ''));
  const hasHeader = headerParts.some((h) =>
    ['time', 'date', 'datetime', 'timestamp', 'open', 'close', '<date>', 'ts_event'].includes(h)
  );

  let idxTime = 0;
  let idxDate = -1;
  let idxClock = -1;
  let idxOpen = 1;
  let idxHigh = 2;
  let idxLow = 3;
  let idxClose = 4;
  let idxVol = 5;

  if (hasHeader) {
    headerParts.forEach((h, i) => {
      if (h === 'datetime' || h === 'timestamp' || h === 'ts_event' || h === 'time' && idxDate === -1) {
        if (h === 'time' && headerParts.includes('date')) {
          idxClock = i;
        } else {
          idxTime = i;
        }
      }
      if (h === 'date' || h === '<date>') idxDate = i;
      if (h === '<time>') idxClock = i;
      if (h === 'open' || h === '<open>') idxOpen = i;
      if (h === 'high' || h === '<high>') idxHigh = i;
      if (h === 'low' || h === '<low>') idxLow = i;
      if (h === 'close' || h === '<close>') idxClose = i;
      if (h === 'volume' || h === 'vol' || h === '<tickvol>' || h === '<vol>') idxVol = i;
    });
  } else {
    // Check NinjaTrader format: YYYYMMDD HHMMSS;open;high;low;close;volume
    const p0 = sampleLine.split(delim)[0]?.trim() || '';
    if (/^\d{8}\s+\d{6}/.test(p0)) {
      idxTime = 0;
      idxOpen = 1;
      idxHigh = 2;
      idxLow = 3;
      idxClose = 4;
      idxVol = 5;
    }
  }

  const startRow = hasHeader ? 1 : 0;
  for (let i = startRow; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw) continue;
    const cols = raw.split(delim).map((c) => c.trim().replace(/"/g, ''));
    if (cols.length < 5) continue;

    let ts = NaN;
    if (idxDate !== -1 && idxClock !== -1) {
      ts = parseFlexibleTimestamp(`${cols[idxDate]} ${cols[idxClock]}`);
    } else {
      ts = parseFlexibleTimestamp(cols[idxTime]);
    }
    if (!Number.isFinite(ts) || ts <= 0) continue;

    const open = parseFloat(cols[idxOpen]);
    const high = parseFloat(cols[idxHigh]);
    const low = parseFloat(cols[idxLow]);
    const close = parseFloat(cols[idxClose]);
    const volume = cols[idxVol] !== undefined ? parseFloat(cols[idxVol]) || 0 : 0;

    if (
      Number.isFinite(open) &&
      Number.isFinite(high) &&
      Number.isFinite(low) &&
      Number.isFinite(close) &&
      high >= low &&
      open > 0
    ) {
      result.push({
        time: Math.floor(ts),
        open: Math.round(open * 4) / 4,
        high: Math.round(high * 4) / 4,
        low: Math.round(low * 4) / 4,
        close: Math.round(close * 4) / 4,
        volume: Math.max(0, Math.round(volume)),
      });
    }
  }

  result.sort((a, b) => a.time - b.time);
  // Deduplicate timestamps
  const dedup: Candle[] = [];
  for (let i = 0; i < result.length; i++) {
    if (i === 0 || result[i].time !== result[i - 1].time) {
      dedup.push(result[i]);
    } else {
      dedup[dedup.length - 1] = result[i];
    }
  }
  return dedup;
}

function parseFlexibleTimestamp(str: string): number {
  if (!str) return NaN;
  // Unix seconds or milliseconds or nanoseconds
  if (/^\d+$/.test(str)) {
    const num = Number(str);
    if (str.length >= 18) return Math.floor(num / 1e9); // nanoseconds (Databento)
    if (str.length >= 13) return Math.floor(num / 1000); // ms
    return num; // seconds
  }
  // NinjaTrader: 20251105 143000
  const ntMatch = str.match(/^(\d{4})(\d{2})(\d{2})\s+(\d{2})(\d{2})(\d{2})/);
  if (ntMatch) {
    const [, y, m, d, hh, mm, ss] = ntMatch;
    return Date.UTC(+y, +m - 1, +d, +hh, +mm, +ss) / 1000;
  }
  // MetaTrader: 2025.11.05 14:30:00
  const normalized = str.replace(/^(\d{4})\.(\d{2})\.(\d{2})/, '$1-$2-$3');
  // If ISO without timezone Z or offset, treat as UTC
  const hasTz = /[Zz]|[+-]\d{2}:?\d{2}$/.test(normalized);
  const iso = normalized.includes('T')
    ? hasTz
      ? normalized
      : `${normalized}Z`
    : hasTz
    ? normalized.replace(' ', 'T')
    : `${normalized.replace(' ', 'T')}Z`;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? Math.floor(parsed / 1000) : NaN;
}

/**
 * Bucket timestamp for a given timeframe.
 * CME Futures Daily session aligns nicely on 22:00 UTC (5pm ET CME Globex open) or 00:00 UTC.
 * Standard UTC bucket alignment matches standard charting & clean 3m/5m/15m/30m/1h/4h boundaries!
 */
export function getTimeframeBucket(tsSeconds: number, tf: Timeframe): number {
  const sec = TIMEFRAME_SECONDS[tf];
  if (tf === '1D') {
    // Align CME trading day starting 22:00 UTC previous evening -> bucket by day
    return Math.floor(tsSeconds / 86400) * 86400;
  }
  return Math.floor(tsSeconds / sec) * sec;
}

/**
 * Builds timeframe-aggregated candles strictly up to (activeBarIndex1m, intraProgress)
 * with ZERO future lookahead!
 * Also seamlessly prepends `preHistory1h` when viewing 1h / 4h / 1D timeframes for deep macro context.
 */
export function buildReplayCandles(
  bars1m: Candle[],
  preHistory1h: Candle[],
  tf: Timeframe,
  replayActive: boolean,
  activeBarIndex1m: number,
  intraProgress: number
): Candle[] {
  if (bars1m.length === 0) return [];

  const maxIdx = replayActive
    ? Math.max(0, Math.min(bars1m.length - 1, activeBarIndex1m))
    : bars1m.length - 1;
  const effectiveProgress = replayActive ? intraProgress : 1.0;

  // Fast path: 1m timeframe without aggregation
  if (tf === '1m') {
    const slice = bars1m.slice(0, maxIdx);
    const currentRaw = bars1m[maxIdx];
    const snap = evaluateIntraBar(currentRaw, effectiveProgress);
    slice.push({
      time: currentRaw.time,
      open: snap.open,
      high: snap.high,
      low: snap.low,
      close: snap.close,
      volume: snap.volume,
    });
    return slice;
  }

  const out: Candle[] = [];

  // Include 10-month 1H pre-history if viewing 1h, 4h, or 1D
  if ((tf === '1h' || tf === '4h' || tf === '1D') && preHistory1h.length > 0) {
    const first1mTime = bars1m[0].time;
    let curBucket = -1;
    let curCandle: Candle | null = null;
    for (let i = 0; i < preHistory1h.length; i++) {
      const b = preHistory1h[i];
      if (b.time >= first1mTime) break;
      const bucket = getTimeframeBucket(b.time, tf);
      if (bucket !== curBucket) {
        if (curCandle) out.push(curCandle);
        curBucket = bucket;
        curCandle = {
          time: bucket,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
          volume: b.volume,
        };
      } else if (curCandle) {
        if (b.high > curCandle.high) curCandle.high = b.high;
        if (b.low < curCandle.low) curCandle.low = b.low;
        curCandle.close = b.close;
        curCandle.volume += b.volume;
      }
    }
    if (curCandle) out.push(curCandle);
  }

  let curBucket = out.length > 0 ? out[out.length - 1].time : -1;
  let curCandle: Candle | null = out.length > 0 ? out.pop()! : null;

  // Aggregate completed 1m bars up to maxIdx - 1
  for (let i = 0; i < maxIdx; i++) {
    const b = bars1m[i];
    const bucket = getTimeframeBucket(b.time, tf);
    if (bucket !== curBucket) {
      if (curCandle) out.push(curCandle);
      curBucket = bucket;
      curCandle = {
        time: bucket,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
        volume: b.volume,
      };
    } else if (curCandle) {
      if (b.high > curCandle.high) curCandle.high = b.high;
      if (b.low < curCandle.low) curCandle.low = b.low;
      curCandle.close = b.close;
      curCandle.volume += b.volume;
    }
  }

  // Merge the active forming 1m bar at `maxIdx` using its live intra-bar tick snapshot!
  const active1m = bars1m[maxIdx];
  const snap = evaluateIntraBar(active1m, effectiveProgress);
  const activeBucket = getTimeframeBucket(active1m.time, tf);

  if (activeBucket !== curBucket) {
    if (curCandle) out.push(curCandle);
    curCandle = {
      time: activeBucket,
      open: snap.open,
      high: snap.high,
      low: snap.low,
      close: snap.close,
      volume: snap.volume,
    };
  } else if (curCandle) {
    if (snap.high > curCandle.high) curCandle.high = snap.high;
    if (snap.low < curCandle.low) curCandle.low = snap.low;
    curCandle.close = snap.close;
    curCandle.volume += snap.volume;
  }

  if (curCandle) out.push(curCandle);
  return out;
}

/**
 * Binary search to find the 1m bar index at or immediately before targetTimestamp.
 */
export function findBarIndexAtOrBefore(bars: Candle[], targetTs: number): number {
  if (bars.length === 0) return 0;
  if (targetTs <= bars[0].time) return 0;
  if (targetTs >= bars[bars.length - 1].time) return bars.length - 1;

  let lo = 0;
  let hi = bars.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const t = bars[mid].time;
    if (t === targetTs) return mid;
    if (t < targetTs) lo = mid + 1;
    else hi = mid - 1;
  }
  return Math.max(0, hi);
}
