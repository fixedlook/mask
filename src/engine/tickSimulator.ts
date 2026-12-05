import { Candle } from '../types';

export interface IntraBarSnapshot {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  elapsedSeconds: number;
}

// Fast deterministic PRNG seeded by bar timestamp
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function quantizeTick(price: number): number {
  return Math.round(price * 4) / 4;
}

const PATH_STEPS = 48; // 48 micro-steps per 1-minute candle used for order traversal / fills

// How many discrete price updates a forming 1m candle gets while replaying. Real tape arrives in
// clumps: the price sits still, then jumps a tick or three. Interpolating all 48 waypoints every
// frame produced a silky glide, which reads nothing like TradingView's replay.
const DISPLAY_STEPS = 8;

// Print times inside the bar (as a fraction of it), jittered so the tape doesn't tick like a
// metronome. Cached per bar.
const printTimeCache = new Map<number, Float64Array>();
function getPrintTimes(bar: Candle): Float64Array {
  const cached = printTimeCache.get(bar.time);
  if (cached) return cached;
  const rng = mulberry32(bar.time ^ 0x6d2b79f5);
  const times = new Float64Array(DISPLAY_STEPS);
  for (let k = 0; k < DISPLAY_STEPS; k++) {
    const t = (k + 0.18 + rng() * 0.64) / DISPLAY_STEPS;
    times[k] = k === 0 ? t : Math.max(t, times[k - 1] + 0.004);
  }
  if (printTimeCache.size >= MAX_CACHE) {
    const first = printTimeCache.keys().next().value;
    if (first !== undefined) printTimeCache.delete(first);
  }
  printTimeCache.set(bar.time, times);
  return times;
}

// Small LRU cache so scrubbing/replaying the active candle is zero-allocation
const pathCache = new Map<number, Float64Array>();
const MAX_CACHE = 512;

export function getIntraBarPath(bar: Candle): Float64Array {
  const cached = pathCache.get(bar.time);
  if (cached) return cached;

  const path = new Float64Array(PATH_STEPS + 1);
  const { open, high, low, close } = bar;
  const range = high - low;

  if (range < 0.25) {
    path.fill(open);
    path[PATH_STEPS] = close;
    cacheStore(bar.time, path);
    return path;
  }

  const rng = mulberry32(bar.time ^ Math.round(open * 4));
  const bullish = close >= open;

  // Decide whether Open explores Low first or High first.
  // Bullish bars classically dip to form bottom wick then rally to High then settle at Close (with natural variation).
  // Also factor proximity: if Open is very close to High on a bearish bar, touching High early is very natural.
  const distToLow = open - low;
  const distToHigh = high - open;
  let lowFirst: boolean;
  if (bullish) {
    lowFirst = rng() < 0.72 || distToLow < distToHigh * 0.35;
  } else {
    lowFirst = rng() < 0.28 && distToLow < distToHigh * 0.5;
  }

  const firstExtreme = lowFirst ? low : high;
  const secondExtreme = lowFirst ? high : low;

  // Choose realistic fractional indices for first extreme & second extreme
  // Step 0 = Open, Step k1 = firstExtreme, Step k2 = secondExtreme, Step 48 = Close
  const k1 = Math.max(4, Math.min(20, Math.round(6 + rng() * 13)));
  const k2 = Math.max(k1 + 8, Math.min(43, Math.round(27 + rng() * 14)));

  // Build Brownian bridge segments between (0, open) -> (k1, firstExtreme) -> (k2, secondExtreme) -> (48, close)
  // clamped strictly within [low, high] so High & Low are never violated!
  fillBridgeSegment(path, 0, open, k1, firstExtreme, low, high, range * 0.16, rng);
  fillBridgeSegment(path, k1, firstExtreme, k2, secondExtreme, low, high, range * 0.22, rng);
  fillBridgeSegment(path, k2, secondExtreme, PATH_STEPS, close, low, high, range * 0.15, rng);

  // Guarantee exact OHLC anchors
  path[0] = open;
  path[k1] = firstExtreme;
  path[k2] = secondExtreme;
  path[PATH_STEPS] = close;

  cacheStore(bar.time, path);
  return path;
}

function fillBridgeSegment(
  arr: Float64Array,
  iStart: number,
  vStart: number,
  iEnd: number,
  vEnd: number,
  minBound: number,
  maxBound: number,
  volatility: number,
  rng: () => number
) {
  arr[iStart] = vStart;
  arr[iEnd] = vEnd;
  const len = iEnd - iStart;
  if (len <= 1) return;

  // Recursive midpoint displacement (fractal price action!)
  function subdivide(l: number, r: number, scale: number) {
    if (r - l <= 1) return;
    const mid = (l + r) >> 1;
    const avg = 0.5 * (arr[l] + arr[r]);
    // Centered noise (-0.5 .. +0.5) * 2
    const noise = (rng() + rng() - 1.0) * scale;
    const raw = Math.max(minBound, Math.min(maxBound, avg + noise));
    arr[mid] = quantizeTick(raw);
    subdivide(l, mid, scale * 0.62);
    subdivide(mid, r, scale * 0.62);
  }

  subdivide(iStart, iEnd, volatility);
}

function cacheStore(key: number, val: Float64Array) {
  if (pathCache.size >= MAX_CACHE) {
    const firstKey = pathCache.keys().next().value;
    if (firstKey !== undefined) pathCache.delete(firstKey);
  }
  pathCache.set(key, val);
}

/**
 * Computes the exact partial candle state at progress p in [0, 1]
 * AND returns all tick prices traversed between prevProgress and nextProgress
 * so Limit/Stop/TP/SL orders fill at the exact tick price!
 */
export function evaluateIntraBar(
  bar: Candle,
  progress: number
): IntraBarSnapshot {
  if (progress <= 0) {
    return {
      open: bar.open,
      high: bar.open,
      low: bar.open,
      close: bar.open,
      volume: Math.max(1, Math.round(bar.volume * 0.01)),
      elapsedSeconds: 0,
    };
  }
  if (progress >= 1) {
    return {
      open: bar.open,
      high: bar.high,
      low: bar.low,
      close: bar.close,
      volume: bar.volume,
      elapsedSeconds: 60,
    };
  }

  const path = getIntraBarPath(bar);

  // Snap to discrete prints so the price steps instead of gliding: each 1m bar gets
  // DISPLAY_STEPS prints at jittered times, and between prints nothing moves.
  const times = getPrintTimes(bar);
  let stepIdx = 0;
  while (stepIdx < DISPLAY_STEPS && progress >= times[stepIdx]) stepIdx++;
  const waypoint = Math.min(PATH_STEPS, Math.round((stepIdx / DISPLAY_STEPS) * PATH_STEPS));

  let high = bar.open;
  let low = bar.open;
  for (let i = 0; i <= waypoint; i++) {
    const v = path[i];
    if (v > high) high = v;
    if (v < low) low = v;
  }

  // The print itself is a whole waypoint (already snapped to the NQ 0.25 tick)
  const currentClose = quantizeTick(path[waypoint]);
  if (currentClose > high) high = currentClose;
  if (currentClose < low) low = currentClose;

  return {
    open: bar.open,
    high,
    low,
    close: currentClose,
    volume: Math.max(1, Math.round((bar.volume * (stepIdx + 1)) / (DISPLAY_STEPS + 1))),
    elapsedSeconds: progress * 60,
  };
}

/**
 * Returns ordered sequence of price waypoints crossed between p0 and p1 inside `bar`
 * so execution engine triggers SL vs TP in true chronological order!
 */
export function getTraversedPricesInSlice(
  bar: Candle,
  p0: number,
  p1: number
): number[] {
  const path = getIntraBarPath(bar);
  const startSnap = evaluateIntraBar(bar, p0);
  const endSnap = evaluateIntraBar(bar, p1);
  const i0 = Math.ceil(Math.max(0, p0) * PATH_STEPS);
  const i1 = Math.floor(Math.min(1, p1) * PATH_STEPS);

  const prices: number[] = [startSnap.close];
  for (let i = i0; i <= i1; i++) {
    const p = path[i];
    if (prices[prices.length - 1] !== p) {
      prices.push(p);
    }
  }
  if (prices[prices.length - 1] !== endSnap.close) {
    prices.push(endSnap.close);
  }
  return prices;
}
