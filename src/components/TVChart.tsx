import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Candle,
  ChartPoint,
  ChartStyle,
  ClosedTrade,
  DrawingObject,
  DrawingToolType,
  NQ_SPEC,
  OpenPosition,
  Timeframe,
  TIMEFRAME_SECONDS,
  WorkingOrder,
  formatNQPrice,
  snapToTick,
} from '../types';
import { buildReplayCandles, findBarIndexAtOrBefore } from '../engine/resampler';
import { evaluateIntraBar } from '../engine/tickSimulator';
import { ChartSettings, TV_DOWN, TV_UP } from '../chartSettings';
import {
  formatAxisLabel,
  formatFullTime,
  formatTimeHHMM,
  formatTimeHHMMSS,
  getDateParts,
  getUtcOffsetLabel,
  monthName,
} from '../engine/format';

const AXIS_W = 76;
const AXIS_H = 28;
const UP = '#089981';
const DOWN = '#f23645';
const GRID = '#1b1f2b';
const TEXT = '#b2b5be';
const MUTED = '#787b86';
const BORDER = '#2a2e39';
const BG = '#131722';
const BLUE = '#2962ff';

// TradingView's UI font stack — used for every canvas label so the scales look native
const FONT_STACK =
  '-apple-system, system-ui, BlinkMacSystemFont, "Segoe UI", Roboto, Ubuntu, "Helvetica Neue", Arial, sans-serif';
const AXIS_FONT = `12px ${FONT_STACK}`;
// TradingView order colours: buy orders/long positions are blue, sell orders/short are red
const ORDER_BUY = '#2962ff';
// gap between the right-hand overlays (order / position labels) and the price scale
const OVERLAY_GAP = 56;
const ORDER_SELL = '#f23645';
const SMALL_FONT = `11px ${FONT_STACK}`;

function isLight(hex: string): boolean {
  const m = hex.replace('#', '');
  if (m.length !== 6) return false;
  const r = parseInt(m.slice(0, 2), 16);
  const g = parseInt(m.slice(2, 4), 16);
  const b = parseInt(m.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.55;
}

function MenuItem({
  label,
  onClick,
  accent,
}: {
  label: string;
  onClick: () => void;
  accent?: string;
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-2 px-3 py-[5px] text-left hover:bg-[#2a2e39]"
      style={accent ? { color: accent } : undefined}
    >
      {label}
    </button>
  );
}

export interface TVChartProps {
  bars1m: Candle[];
  preHistory1h: Candle[];
  tf: Timeframe;
  style: ChartStyle;
  timezone: string;
  replayActive: boolean;
  activeBarIndex: number;
  progress: number;
  drawings: DrawingObject[];
  setDrawings: (updater: (prev: DrawingObject[]) => DrawingObject[]) => void;
  activeTool: DrawingToolType;
  onToolFinished: () => void;
  position: OpenPosition | null;
  workingOrders: WorkingOrder[];
  closedTrades: ClosedTrade[];
  onClosePosition: (price: number) => void;
  onModifyPosition: (patch: Partial<OpenPosition>) => void;
  onRemoveBracket: (which: 'tp' | 'sl') => void;
  onCancelOrder: (id: string) => void;
  onMoveOrder?: (id: string, price: number) => void;
  onSetOrderQty?: (id: string, qty: number) => void;
  onCreateOrderFromDrawing: (d: DrawingObject) => void;
  settings: ChartSettings;
  countdown: number;
  livePrice: number | null;
  viewNonce: number;
  magnet: boolean;
  locked: boolean;
  onTimezoneClick: () => void;
  followNonce: number;
  currentTs: number;
  rangeNonce: number;
  rangeSeconds: number;
  onOpenSettings: (tab?: 'appearance' | 'candles' | 'scales' | 'volume' | 'mouse') => void;
  onPlaceLimit: (side: 'buy' | 'sell', price: number) => void;
}

export type ChartContextMenu = {
  x: number;
  y: number;
  price: number;
  drawingId: string | null;
};

interface View {
  start: number;
  end: number;
}

type Hotspot = {
  x: number;
  y: number;
  w: number;
  h: number;
  action: string;
  payload?: string;
};

interface Draft {
  tool: DrawingToolType;
  points: ChartPoint[];
  cur: ChartPoint | null;
  dragging: boolean;
  startX: number;
  startY: number;
}

const MIN_BARS = 12;
const MAX_BARS = 3000;
const DEFAULT_BARS = 190;

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}

function niceStep(raw: number, steps: number[]): number {
  for (const s of steps) if (s >= raw) return s;
  return steps[steps.length - 1];
}

function distToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

const PALETTE = ['#2962ff', '#089981', '#f23645', '#ff9800', '#e040fb', '#787b86'];

export default function TVChart(props: TVChartProps) {
  const {
    bars1m,
    preHistory1h,
    tf,
    style,
    timezone,
    replayActive,
    activeBarIndex,
    progress,
    drawings,
    setDrawings,
    activeTool,
    onToolFinished,
    position,
    workingOrders,
    closedTrades,
    onClosePosition,
    onModifyPosition,
    onRemoveBracket,
    onCancelOrder,
    onMoveOrder,
    onSetOrderQty,
    onCreateOrderFromDrawing,
    settings,
    countdown,
    livePrice,
    viewNonce,
    magnet,
    locked,
    onTimezoneClick,
    followNonce,
    currentTs,
    rangeNonce,
    rangeSeconds,
    onOpenSettings,
    onPlaceLimit,
  } = props;

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ start: 0, end: DEFAULT_BARS });
  const viewRef = useRef(view);
  viewRef.current = view;

  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; price: number; drawingId: string | null } | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scaleShift, setScaleShift] = useState(0);
  const scaleShiftRef = useRef(0);
  scaleShiftRef.current = scaleShift;
  const [priceZoom, setPriceZoom] = useState(1);
  const priceZoomRef = useRef(1);
  priceZoomRef.current = priceZoom;
  const manualRangeRef = useRef<{ hi: number; lo: number } | null>(null);

  const draftRef = useRef<Draft | null>(null);
  // --- two-finger pinch zoom (phones/tablets) ---
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; midX: number; anchor: number; count: number } | null>(null);

  const dragRef = useRef<
    | null
    | {
        kind: 'pan' | 'scale' | 'handle' | 'move' | 'timeStretch' | 'posTp' | 'posSl' | 'order';
        id?: string;
        pointIndex?: number;
        edge?: 'tp' | 'sl' | 'entry' | 'right';
        startX: number;
        startY: number;
        origStart: number;
        origEnd: number;
        origPoints?: ChartPoint[];
        origEntry?: number;
        origTp?: number | null;
        origSl?: number | null;
        origEndTime?: number;
        origScaleShift?: number;
      }
  >(null);
  const hotspotsRef = useRef<Hotspot[]>([]);
  const followRef = useRef(true);
  const prevLenRef = useRef(0);
  const lastTfRef = useRef(tf);
  const [orderQtyEdit, setOrderQtyEdit] = useState<{
    id: string;
    x: number;
    y: number;
    w: number;
    value: string;
  } | null>(null);
  const orderQtyEditRef = useRef(orderQtyEdit);
  orderQtyEditRef.current = orderQtyEdit;
  // commit the edited order size (never call the parent from inside a state updater)
  const commitOrderQty = useCallback(() => {
    const cur = orderQtyEditRef.current;
    if (cur) {
      const n = Math.max(1, Math.round(Number(cur.value)));
      if (Number.isFinite(n) && n > 0) onSetOrderQty?.(cur.id, n);
    }
    setOrderQtyEdit(null);
  }, [onSetOrderQty]);
  // marks that were hidden because the replay cursor went back past them stay gone for good
  const retiredMarksRef = useRef<Set<string>>(new Set());
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const selectedOrderIdRef = useRef<string | null>(null);
  selectedOrderIdRef.current = selectedOrderId;
  const prevViewNonce = useRef(viewNonce);
  const prevFollowNonce = useRef(followNonce);

  // ---- Build candles (full build only when bar index / tf changes) ----
  const candles = useMemo(() => {
    return buildReplayCandles(
      bars1m,
      preHistory1h,
      tf,
      replayActive,
      activeBarIndex,
      replayActive ? 0 : 1
    );
  }, [bars1m, preHistory1h, tf, replayActive, activeBarIndex]);

  const sessionStarts = useMemo(() => {
    const days = new Set<number>();
    const months = new Set<number>();
    let lastDay = -1;
    for (let i = 0; i < bars1m.length; i++) {
      const t = bars1m[i].time;
      if (t % 3600 !== 0) continue;
      const dp = getDateParts(t, timezone);
      const key = dp.year * 10000 + dp.month * 100 + dp.day;
      if (key !== lastDay) {
        lastDay = key;
        days.add(t);
        if (dp.day === 1) months.add(t);
      }
    }
    return { days, months };
  }, [bars1m, timezone]);

  const baseLastRef = useRef<{
    time: number;
    open: number;
    high: number;
    low: number;
    volume: number;
  } | null>(null);

  useEffect(() => {
    const last = candles[candles.length - 1];
    baseLastRef.current = last
      ? { time: last.time, open: last.open, high: last.high, low: last.low, volume: last.volume }
      : null;
  }, [candles]);

  // A view counts as "following" only while it sits on the live edge (TradingView behaviour):
  // panning back in time OR scrolling ahead into empty space both stop the auto-follow.
  const atLiveEdge = useCallback(
    (end: number, len: number) => end >= len + 2 && end <= len + 12,
    []
  );

  const resetView = useCallback((len: number) => {
    const count = Math.min(DEFAULT_BARS, Math.max(MIN_BARS, len));
    setView({ start: Math.max(0, len - count), end: len + 6 });
    followRef.current = true;
    setScaleShift(0);
    setPriceZoom(1);
    manualRangeRef.current = null;
  }, []);

  // Resize observer
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight });
    });
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // View bootstrapping / following / reset on tf change
  useEffect(() => {
    const len = candles.length;
    if (len === 0) return;
    if (lastTfRef.current !== tf) {
      lastTfRef.current = tf;
      prevLenRef.current = len;
      resetView(len);
      return;
    }
    const prev = prevLenRef.current;
    if (prev === 0) {
      prevLenRef.current = len;
      resetView(len);
      return;
    }
    if (len !== prev) {
      if (followRef.current) {
        const d = len - prev;
        setView((v) => ({ start: Math.max(0, v.start + d), end: v.end + d }));
      }
      prevLenRef.current = len;
    }
  }, [candles.length, tf, resetView]);

  useEffect(() => {
    if (prevViewNonce.current !== viewNonce) {
      prevViewNonce.current = viewNonce;
      prevLenRef.current = candles.length;
      resetView(candles.length);
    }
  }, [viewNonce, candles.length, resetView]);

  // Follow the live edge when playback starts / steps — but only if the user has not panned
  // away. Pressing play must never yank a manually scrolled chart back into place.
  useEffect(() => {
    if (prevFollowNonce.current === followNonce) return;
    prevFollowNonce.current = followNonce;
    const len = candles.length;
    if (len === 0) return;
    if (!followRef.current) return;
    const v = viewRef.current;
    const count = Math.max(MIN_BARS, v.end - v.start);
    setView({ start: len + 6 - count, end: len + 6 });
  }, [followNonce, candles.length]);

  // Time-range zoom (1D / 5D / 1M … buttons in the toolbar)
  const prevRangeNonce = useRef(rangeNonce);
  useEffect(() => {
    if (prevRangeNonce.current === rangeNonce) return;
    prevRangeNonce.current = rangeNonce;
    const len = candles.length;
    if (len === 0 || rangeSeconds < 0) return;
    const endT = candles[len - 1].time;
    let idx = 0;
    if (rangeSeconds > 0) {
      for (let i = len - 1; i >= 0; i--) {
        if (candles[i].time <= endT - rangeSeconds) {
          idx = i;
          break;
        }
      }
    }
    const count = Math.max(MIN_BARS, len - idx);
    setView({ start: len + 6 - count, end: len + 6 });
    followRef.current = false;
  }, [rangeNonce, rangeSeconds, candles]);

  // Escape / delete keys
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'Escape') {
        draftRef.current = null;
        onToolFinished();
        setSelectedId(null);
        draw();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedId) {
          setDrawings((prev) => prev.filter((d) => d.id !== selectedId));
          setSelectedId(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ---- Geometry helpers ----
  const plot = useMemo(
    () => ({
      w: Math.max(10, size.w - AXIS_W),
      h: Math.max(10, size.h - AXIS_H),
    }),
    [size]
  );

  const geometryRef = useRef({
    plotW: 0,
    plotH: 0,
    start: 0,
    end: 1,
    barW: 6,
    topPrice: 0,
    bottomPrice: 1,
    pxPerPoint: 1,
  });

  const barW = plot.w / Math.max(1, view.end - view.start);

  const indexToX = useCallback(
    (i: number) => (i - viewRef.current.start + 0.5) * (plot.w / Math.max(1, viewRef.current.end - viewRef.current.start)),
    [plot.w]
  );

  const candleTimeAt = useCallback(
    (i: number): number => {
      if (candles.length === 0) return 0;
      if (i < 0) return candles[0].time - Math.ceil(-i) * TIMEFRAME_SECONDS[tf];
      if (i >= candles.length) {
        const extra = Math.ceil(i - candles.length + 1);
        return candles[candles.length - 1].time + extra * TIMEFRAME_SECONDS[tf];
      }
      return candles[i].time;
    },
    [candles, tf]
  );

  const xToIndexFloat = useCallback(
    (x: number) => {
      const v = viewRef.current;
      return v.start + (x / Math.max(1, plot.w)) * (v.end - v.start) - 0.5;
    },
    [plot.w]
  );

  const xToTime = useCallback(
    (x: number): number => {
      const i = xToIndexFloat(x);
      const i0 = Math.floor(i);
      const frac = i - i0;
      const t0 = candleTimeAt(i0);
      const t1 = candleTimeAt(i0 + 1);
      return Math.round(t0 + (t1 - t0) * frac);
    },
    [candleTimeAt, xToIndexFloat]
  );

  const timeToIndexFloat = useCallback(
    (t: number): number => {
      if (candles.length === 0) return 0;
      if (t <= candles[0].time) {
        return (t - candles[0].time) / TIMEFRAME_SECONDS[tf];
      }
      if (t >= candles[candles.length - 1].time) {
        return (
          candles.length -
          1 +
          (t - candles[candles.length - 1].time) / TIMEFRAME_SECONDS[tf]
        );
      }
      const idx = findBarIndexAtOrBefore(candles, t);
      const t0 = candles[idx].time;
      const t1 = idx + 1 < candles.length ? candles[idx + 1].time : t0 + TIMEFRAME_SECONDS[tf];
      return idx + (t1 > t0 ? (t - t0) / (t1 - t0) : 0);
    },
    [candles, tf]
  );

  const timeToX = useCallback(
    (t: number) => indexToX(timeToIndexFloat(t)),
    [indexToX, timeToIndexFloat]
  );

  const priceToY = useCallback(
    (p: number) => {
      const g = geometryRef.current;
      return ((g.topPrice - p) / Math.max(1e-9, g.topPrice - g.bottomPrice)) * plot.h;
    },
    [plot.h]
  );

  const yToPrice = useCallback(
    (y: number) => {
      const g = geometryRef.current;
      return g.topPrice - (y / Math.max(1, plot.h)) * (g.topPrice - g.bottomPrice);
    },
    [plot.h]
  );

  const pointAt = useCallback(
    (x: number, y: number): ChartPoint => {
      const rawPrice = yToPrice(y);
      const t = xToTime(x);
      if (!magnet || candles.length === 0) {
        return { time: t, price: snapToTick(rawPrice) };
      }
      const idx = clamp(Math.round(xToIndexFloat(x)), 0, candles.length - 1);
      const c = candles[idx];
      const candidates = [c.open, c.high, c.low, c.close];
      let best = candidates[0];
      for (const p of candidates) {
        if (Math.abs(p - rawPrice) < Math.abs(best - rawPrice)) best = p;
      }
      return { time: c.time, price: best };
    },
    [magnet, candles, xToTime, yToPrice, xToIndexFloat]
  );

  // ---- Drawing hit-testing ----
  const hitTestDrawing = useCallback(
    (x: number, y: number): { id: string; pointIndex: number } | null => {
      if (locked) return null;
      // Check point handles of the selected drawing first
      const sel = drawings.find((d) => d.id === selectedId);
      if (sel) {
        const pts = sel.points;
        for (let i = 0; i < pts.length; i++) {
          const hx = timeToX(pts[i].time);
          const hy = priceToY(pts[i].price);
          if (Math.hypot(hx - x, hy - y) < 9) return { id: sel.id, pointIndex: i };
        }
        if (sel.type === 'long_pos' || sel.type === 'short_pos') {
          const rx = timeToX(sel.endTime ?? sel.points[0].time);
          const entry = sel.entryPrice ?? sel.points[0].price;
          const tp = sel.tpPrice ?? entry;
          const sl = sel.slPrice ?? entry;
          for (const [edge, price] of [
            ['tp', tp],
            ['sl', sl],
            ['entry', entry],
          ] as const) {
            if (Math.hypot(rx - x, priceToY(price) - y) < 10) {
              return { id: sel.id, pointIndex: edge === 'tp' ? 1 : edge === 'sl' ? 2 : 9 };
            }
          }
        }
      }

      for (let di = drawings.length - 1; di >= 0; di--) {
        const d = drawings[di];
        const pts = d.points;
        if (!pts.length) continue;
        if (d.type === 'hline') {
          if (Math.abs(priceToY(pts[0].price) - y) < 5) return { id: d.id, pointIndex: -1 };
        } else if (d.type === 'vline') {
          if (Math.abs(timeToX(pts[0].time) - x) < 5) return { id: d.id, pointIndex: -1 };
        } else if (d.type === 'hray') {
          const x0 = timeToX(pts[0].time);
          if (x >= x0 - 4 && Math.abs(priceToY(pts[0].price) - y) < 5)
            return { id: d.id, pointIndex: -1 };
        } else if (d.type === 'text') {
          const x0 = timeToX(pts[0].time);
          const y0 = priceToY(pts[0].price);
          if (Math.abs(x - x0) < 60 && Math.abs(y - y0) < 12) return { id: d.id, pointIndex: -1 };
        } else if (d.type === 'rectangle') {
          const x1 = timeToX(pts[0].time);
          const y1 = priceToY(pts[0].price);
          const x2 = timeToX(pts[1].time);
          const y2 = priceToY(pts[1].price);
          const inside =
            x >= Math.min(x1, x2) && x <= Math.max(x1, x2) && y >= Math.min(y1, y2) && y <= Math.max(y1, y2);
          if (inside) return { id: d.id, pointIndex: -1 };
        } else if ((d.type === 'long_pos' || d.type === 'short_pos') && pts.length >= 1) {
          const x1 = timeToX(pts[0].time);
          const x2 = timeToX(d.endTime ?? pts[0].time);
          const entry = d.entryPrice ?? pts[0].price;
          const tp = d.tpPrice ?? entry;
          const sl = d.slPrice ?? entry;
          const yT = Math.min(priceToY(tp), priceToY(sl));
          const yB = Math.max(priceToY(tp), priceToY(sl));
          if (x >= Math.min(x1, x2) && x <= Math.max(x1, x2) && y >= yT && y <= yB)
            return { id: d.id, pointIndex: -1 };
        } else if (pts.length >= 2) {
          for (let i = 0; i < pts.length - 1; i++) {
            const x1 = timeToX(pts[i].time);
            const y1 = priceToY(pts[i].price);
            const x2 = timeToX(pts[i + 1].time);
            const y2 = priceToY(pts[i + 1].price);
            if (distToSegment(x, y, x1, y1, x2, y2) < 6) return { id: d.id, pointIndex: -1 };
          }
        }
      }
      return null;
    },
    [drawings, selectedId, priceToY, timeToX, locked]
  );

  // ---- Main draw ----
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const w = size.w;
    const h = size.h;
    const BG = settings.bg;
    const GRID = settings.gridColor;
    const UP = settings.upColor;
    const DOWN = settings.downColor;
    // P&L semantics must stay green / red even when the candles are monochrome
    const PROFIT = '#089981';
    const LOSS = '#f23645';
    const LIGHT = isLight(BG);
    const AXIS_TEXT = LIGHT ? '#131722' : '#b2b5be';
    const AXIS_MUTED = LIGHT ? '#5d606b' : '#787b86';
    const AXIS_LINE = LIGHT ? '#e0e3eb' : '#2a2e39';
    const TAG_BG = LIGHT ? '#e0e3eb' : '#363a45';
    const TAG_FG = LIGHT ? '#131722' : '#fff';
    const WATERMARK = LIGHT ? 'rgba(19,23,34,0.06)' : 'rgba(255,255,255,0.06)';
    if (w === 0 || h === 0) return;
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, w, h);

    const plotW = plot.w;
    const plotH = plot.h;
    // price-scale tags for orders / positions, flushed after the axis panel is painted
    const axisTags: { y: number; text: string; color: string; filled: boolean; dim?: boolean }[] = [];
    if (candles.length === 0) return;

    // Patch the live (in-progress) candle using the intra-bar tick path
    if (replayActive && bars1m.length > 0 && candles.length > 0) {
      const last = candles[candles.length - 1];
      const base = baseLastRef.current;
      const active = bars1m[Math.min(activeBarIndex, bars1m.length - 1)];
      if (base && active && last.time === base.time) {
        const snap = evaluateIntraBar(active, clamp(progress, 0, 1));
        last.high = Math.max(base.high, snap.high);
        last.low = Math.min(base.low, snap.low);
        last.close = snap.close;
        last.volume = base.volume + snap.volume;
      }
    }

    const vStart = Math.floor(view.start) - 1;
    const vEnd = Math.ceil(view.end) + 1;
    const from = clamp(vStart, 0, Math.max(0, candles.length - 1));
    const to = clamp(vEnd, 0, Math.max(0, candles.length - 1));
    const visible = candles.slice(from, to + 1);
    // Are we looking at a window that contains (or overlaps) real bars?
    const inData = candles.length > 0 && vEnd >= 0 && vStart <= candles.length - 1;

    let dataHi = -Infinity;
    let dataLo = Infinity;
    for (const c of visible) {
      if (c.high > dataHi) dataHi = c.high;
      if (c.low < dataLo) dataLo = c.low;
    }
    if (!Number.isFinite(dataHi) || !Number.isFinite(dataLo)) {
      dataHi = 100;
      dataLo = 0;
    }
    let span = Math.max(4, dataHi - dataLo);
    if (!inData && manualRangeRef.current) {
      // scrolled into empty space: keep the last scale instead of collapsing onto one bar
      dataHi = manualRangeRef.current.hi;
      dataLo = manualRangeRef.current.lo;
    } else if (settings.autoscale || !manualRangeRef.current) {
      dataHi += span * (settings.marginTopPct / 100);
      dataLo -= span * (settings.marginBottomPct / 100);
      manualRangeRef.current = { hi: dataHi, lo: dataLo };
    }
    let hi = manualRangeRef.current.hi;
    let lo = manualRangeRef.current.lo;
    if (!settings.autoscale) {
      // keep a stable manual scale and only expand if data runs outside it
      if (dataHi > hi || dataLo < lo) {
        const mid = (hi + lo) / 2;
        const need = Math.max(hi - lo, (dataHi - dataLo) * 1.15);
        hi = Math.max(dataHi, mid + need / 2);
        lo = Math.min(dataLo, mid - need / 2);
        manualRangeRef.current = { hi, lo };
      }
    }
    {
      const center = (hi + lo) / 2 + scaleShiftRef.current;
      const half = ((hi - lo) / 2) / Math.max(0.05, priceZoomRef.current);
      hi = center + half;
      lo = center - half;
    }

    const pxPerPoint = plotH / Math.max(1e-9, hi - lo);
    const topPrice = hi;
    const bottomPrice = lo;
    const barWpx = plotW / Math.max(1, view.end - view.start);

    geometryRef.current = {
      plotW,
      plotH,
      start: view.start,
      end: view.end,
      barW: barWpx,
      topPrice,
      bottomPrice,
      pxPerPoint,
    };

    const xFor = (i: number) => (i - view.start + 0.5) * barWpx;
    const yFor = (p: number) => (topPrice - p) * pxPerPoint;

    // ---------- grid ----------
    const priceSteps = [0.25, 0.5, 1, 2, 2.5, 5, 10, 12.5, 20, 25, 50, 100, 200, 250, 500, 1000];
    const priceStep = niceStep(settings.priceLabelSpacing / pxPerPoint, priceSteps);
    ctx.strokeStyle = GRID;
    ctx.lineWidth = 1;
    ctx.fillStyle = AXIS_TEXT;
    ctx.font = AXIS_FONT;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const firstP = Math.ceil(bottomPrice / priceStep) * priceStep;
    for (let p = firstP; p <= topPrice; p += priceStep) {
      const y = Math.round(yFor(p)) + 0.5;
      if (settings.showHorizontalGrid) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(plotW, y);
        ctx.stroke();
      }
      ctx.fillStyle = AXIS_TEXT;
      ctx.fillText(formatNQPrice(p), plotW + AXIS_W - 8, Math.round(y));
    }

    // ---------- time grid + axis labels (aligned to round clock times, TradingView style) ----------
    const tfSec = TIMEFRAME_SECONDS[tf];
    const intervals = [60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 14400, 21600, 43200];
    const timeTicks: { x: number; label: string }[] = [];
    if (tf === '1D') {
      const daySteps = [1, 2, 3, 5, 7, 14, 21, 30, 60, 90, 180];
      const stepBars2 = niceStep(84 / Math.max(1, barWpx), daySteps);
      for (
        let i = Math.max(0, Math.ceil(view.start / stepBars2) * stepBars2);
        i <= Math.min(candles.length - 1, view.end);
        i += stepBars2
      ) {
        if (i < 0 || i >= candles.length) continue;
        timeTicks.push({ x: xFor(i), label: formatAxisLabel(candles[i].time, timezone, tf, barWpx) });
      }
    } else {
      let interval = intervals[intervals.length - 1];
      for (const c of intervals) {
        if ((c / tfSec) * barWpx >= 84) {
          interval = c;
          break;
        }
      }
      let lastX = -1e9;
      const lastIdx = Math.min(to, candles.length - 1);
      for (let i = from; i <= lastIdx; i++) {
        const t = candles[i].time;
        if (t % interval !== 0) continue;
        const x = xFor(i);
        if (x < 24 || x > plotW - 58 || x - lastX < 52) continue;
        lastX = x;
        const dp = getDateParts(t, timezone);
        const isMidnight = dp.hour === 0 && dp.minute === 0;
        timeTicks.push({
          x,
          label: isMidnight
            ? `${dp.day} ${monthName(String(dp.month).padStart(2, '0'))}`
            : formatTimeHHMM(t, timezone),
        });
      }
    }
    // Session separators (TradingView only rules session / month boundaries, not every label)
    if (settings.showVerticalGrid) {
      const starts = tf === '1D' ? sessionStarts.months : sessionStarts.days;
      ctx.strokeStyle = GRID;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = from; i <= Math.min(to, candles.length - 1); i++) {
        if (!starts.has(candles[i].time)) continue;
        const x = Math.round(xFor(i) - barWpx * 0.5) + 0.5;
        if (x < 0 || x > plotW) continue;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, plotH);
      }
      ctx.stroke();
    }

    // ---------- volume ----------
    if (settings.showVolume) {
      let maxVol = 0;
      for (const c of visible) if (c.volume > maxVol) maxVol = c.volume;
      if (maxVol > 0) {
        const volH = plotH * 0.16;
        for (let i = from; i <= Math.min(to, candles.length - 1); i++) {
          const c = candles[i];
          const x = xFor(i);
          const bh = (c.volume / maxVol) * volH;
          ctx.fillStyle = c.close >= c.open ? settings.volumeUp : settings.volumeDown;
          const bw = Math.max(1, barWpx * 0.66);
          ctx.fillRect(x - bw / 2, plotH - bh, bw, bh);
        }
      }
    }

    // ---------- price series ----------
    if (style === 'line' || style === 'area') {
      ctx.save();
      ctx.beginPath();
      for (let i = from; i <= Math.min(to, candles.length - 1); i++) {
        const x = xFor(i);
        const y = yFor(candles[i].close);
        if (i === from) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      if (style === 'area') {
        const lastIdx = to;
        const grad = ctx.createLinearGradient(0, 0, 0, plotH);
        grad.addColorStop(0, 'rgba(41,98,255,0.28)');
        grad.addColorStop(1, 'rgba(41,98,255,0.01)');
        ctx.lineTo(xFor(lastIdx), plotH);
        ctx.lineTo(xFor(from), plotH);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.beginPath();
        for (let i = from; i <= Math.min(to, candles.length - 1); i++) {
          const x = xFor(i);
          const y = yFor(candles[i].close);
          if (i === from) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      }
      ctx.strokeStyle = settings.upColor === '#089981' ? BLUE : settings.upColor;
      ctx.lineWidth = 1.8;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    } else {
      const bodyW = Math.max(1, Math.min(28, barWpx * 0.72));
      for (let i = from; i <= Math.min(to, candles.length - 1); i++) {
        const c = candles[i];
        const x = xFor(i);
        const isUp = c.close >= c.open;
        const color = isUp ? UP : DOWN;
        const wickColor = isUp ? settings.upWickColor : settings.downWickColor;
        const borderColor = isUp ? settings.upBorderColor : settings.downBorderColor;
        const yHigh = yFor(c.high);
        const yLow = yFor(c.low);

        if (style === 'bars') {
          ctx.strokeStyle = color;
          ctx.lineWidth = Math.max(1, Math.min(2, barWpx * 0.16));
          ctx.beginPath();
          ctx.moveTo(Math.round(x) + 0.5, yHigh);
          ctx.lineTo(Math.round(x) + 0.5, yLow);
          ctx.moveTo(Math.round(x - bodyW / 2) + 0.5, yFor(c.open));
          ctx.lineTo(Math.round(x) + 0.5, yFor(c.open));
          ctx.moveTo(Math.round(x) + 0.5, yFor(c.close));
          ctx.lineTo(Math.round(x + bodyW / 2) + 0.5, yFor(c.close));
          ctx.stroke();
          continue;
        }

        if (settings.showWicks) {
          ctx.strokeStyle = wickColor;
          ctx.lineWidth = Math.max(1, Math.min(1.6, barWpx * 0.12));
          ctx.beginPath();
          ctx.moveTo(Math.round(x) + 0.5, Math.round(yHigh));
          ctx.lineTo(Math.round(x) + 0.5, Math.round(yLow));
          ctx.stroke();
        }

        const yOpen = yFor(c.open);
        const yClose = yFor(c.close);
        const top = Math.min(yOpen, yClose);
        const bh = Math.max(1, Math.abs(yClose - yOpen));
        const hollow = (style === 'hollow' || settings.hollowUp) && isUp;
        if (settings.showBody) {
          if (hollow) {
            ctx.strokeStyle = borderColor;
            ctx.lineWidth = 1;
            ctx.strokeRect(Math.round(x - bodyW / 2) + 0.5, Math.round(top) + 0.5, Math.round(bodyW) - 1, Math.round(bh) - 1);
          } else {
            ctx.fillStyle = color;
            ctx.fillRect(x - bodyW / 2, top, bodyW, bh);
            if (settings.showBorders) {
              ctx.strokeStyle = borderColor;
              ctx.lineWidth = 1;
              ctx.strokeRect(Math.round(x - bodyW / 2) + 0.5, Math.round(top) + 0.5, Math.round(bodyW) - 1, Math.round(bh) - 1);
            }
          }
        }
      }
    }

    // ---------- watermark ----------
    if (settings.showWatermark) {
      ctx.save();
      ctx.fillStyle = WATERMARK;
      ctx.font = `700 40px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('NQ1!', plotW * 0.5, plotH * 0.5);
      ctx.restore();
    }

    // ---------- drawings ----------
    hotspotsRef.current = [];
    for (const d of drawings) {
      if (d.visible === false) continue;
      drawDrawing(ctx, d, {
        timeToX,
        priceToY,
        plotW,
        plotH,
        isSelected: d.id === selectedId,
        timezone,
      });
    }

    // ---------- draft preview ----------
    const draft = draftRef.current;
    if (draft) {
      const preview = draftToObject(draft, tf);
      if (preview) {
        drawDrawing(ctx, preview, {
          timeToX,
          priceToY,
          plotW,
          plotH,
          isSelected: true,
          timezone,
          draft: true,
        });
      }
      if ((draft.tool === 'measure' || draft.tool === 'long_pos' || draft.tool === 'short_pos') && draft.cur && draft.points[0]) {
        const p0 = draft.points[0];
        const p1 = draft.cur;
        const diff = p1.price - p0.price;
        const ticks = Math.round(diff / NQ_SPEC.tickSize);
        const dollars = diff * NQ_SPEC.pointValue;
        const bars = Math.round(timeToIndexFloat(p1.time) - timeToIndexFloat(p0.time));
        const msg =
          draft.tool === 'measure'
            ? `${diff >= 0 ? '+' : ''}${diff.toFixed(2)}  (${ticks >= 0 ? '+' : ''}${ticks} ticks)  ${bars} bars`
            : `${formatNQPrice(p0.price)} → ${formatNQPrice(p1.price)}  ·  ${Math.abs(ticks)} ticks  ·  $${Math.abs(dollars).toFixed(0)}`;
        const x = timeToX(p1.time);
        const y = priceToY(p1.price);
        ctx.font = SMALL_FONT;
        const wpx = ctx.measureText(msg).width + 14;
        ctx.fillStyle = 'rgba(30,34,45,0.96)';
        roundRect(ctx, clamp(x + 12, 4, plotW - wpx - 4), clamp(y - 30, 4, plotH - 26), wpx, 22, 4);
        ctx.fill();
        ctx.fillStyle = diff >= 0 ? UP : DOWN;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(msg, clamp(x + 12, 4, plotW - wpx - 4) + 7, clamp(y - 30, 4, plotH - 26) + 11);
      }
    }

    // ---------- last price line ----------
    const lastCandle = candles[candles.length - 1];
    let lastTag: { y: number; price: number; isUp: boolean } | null = null;
    if (lastCandle) {
      const lp = livePrice ?? lastCandle.close;
      const y = yFor(lp);
      if (y >= -10 && y <= plotH + 10) {
        const isUp = lastCandle.close >= lastCandle.open;
        if (settings.showPriceTag) lastTag = { y, price: lp, isUp };
        if (settings.showLastPriceLine) {
          ctx.save();
          ctx.strokeStyle = isUp ? UP : DOWN;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, Math.round(y) + 0.5);
          ctx.lineTo(plotW, Math.round(y) + 0.5);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // ---------- working orders: TradingView-style dashed lines + tabbed labels ----------
    const selectedOrdId = selectedOrderIdRef.current;
    for (const ord of workingOrders) {
      if (ord.status !== 'working') continue;
      const y = yFor(ord.price);
      if (y < -20 || y > plotH + 20) continue;
      const isBuy = ord.side === 'buy';
      const color = isBuy ? ORDER_BUY : ORDER_SELL;
      const isSel = selectedOrdId === ord.id;
      const dimmed = selectedOrdId !== null && !isSel;
      const yy = Math.round(y) + 0.5;
      ctx.save();
      if (dimmed) ctx.globalAlpha = 0.35;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, yy);
      ctx.lineTo(plotW, yy);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      if (dimmed) ctx.globalAlpha = 0.35;
      const name = `${isBuy ? 'Buy' : 'Sell'} ${ord.type === 'limit' ? 'limit' : 'stop'}`;
      // TradingView pins the labels just left of the price scale
      const box = tvOrderLabel(ctx, plotW - OVERLAY_GAP, y, String(ord.qty), name, color, BG, 'right');
      // the qty cell is clickable: edit the order size in place
      ctx.font = AXIS_FONT;
      const qtyW = ctx.measureText(String(ord.qty)).width;
      hotspotsRef.current.push({
        x: box.x0,
        y: y - 10,
        w: qtyW + 14,
        h: 20,
        action: 'editOrderQty',
        payload: ord.id,
      });
      hotspotsRef.current.push({
        x: box.x0,
        y: y - 10,
        w: box.w,
        h: 20,
        action: 'selectOrder',
        payload: ord.id,
      });
      if (isSel) {
        // drag handle at the right end of the line + the cancel (-) button on the left
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(plotW - 30, y, 4, 0, Math.PI * 2);
        ctx.fill();
        const cx = box.x0 - 18;
        ctx.beginPath();
        ctx.arc(cx, y, 9, 0, Math.PI * 2);
        ctx.fillStyle = BG;
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(Math.round(cx) - 4, Math.round(y) + 0.5);
        ctx.lineTo(Math.round(cx) + 4, Math.round(y) + 0.5);
        ctx.stroke();
        hotspotsRef.current.push({
          x: cx - 10,
          y: y - 10,
          w: 20,
          h: 20,
          action: 'cancelOrder',
          payload: ord.id,
        });
      }
      ctx.restore();
      axisTags.push({ y, text: formatNQPrice(ord.price), color, filled: false, dim: dimmed });
    }

    // ---------- positions: entry / TP / SL ----------
    if (position) {
      const dimOverlays = selectedOrdId !== null;
      ctx.save();
      if (dimOverlays) ctx.globalAlpha = 0.35;
      const dirLong = position.side === 'long';
      const sideColor = dirLong ? ORDER_BUY : ORDER_SELL;
      const unreal = (livePrice ?? position.avgEntry) - position.avgEntry;
      const upnl =
        (dirLong ? unreal : -unreal) * NQ_SPEC.pointValue * position.qty +
        position.realizedPartialPnl;

      const yEntry = yFor(position.avgEntry);
      ctx.save();
      ctx.strokeStyle = sideColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, Math.round(yEntry) + 0.5);
      ctx.lineTo(plotW, Math.round(yEntry) + 0.5);
      ctx.stroke();
      ctx.restore();

      // TradingView position badge: filled qty chip + outlined P&L chip, sitting next to the scale
      const pnlText = `${upnl >= 0 ? '+' : '-'}${Math.abs(upnl).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} USD`;
      ctx.font = AXIS_FONT;
      const pnlW = Math.round(ctx.measureText(pnlText).width + 20);
      const qtyW = Math.round(ctx.measureText(`${position.qty}`).width + 22);
      const badgeRight = plotW - OVERLAY_GAP;
      const pnlBox = tvPnlChip(
        ctx,
        badgeRight - pnlW,
        yEntry,
        pnlText,
        sideColor,
        upnl >= 0 ? PROFIT : LOSS,
        BG
      );
      const qtyBox = tvQtyChip(ctx, pnlBox.x0 - qtyW, yEntry, `${position.qty}`, sideColor);
      hotspotsRef.current.push({
        x: qtyBox.x0,
        y: yEntry - 11,
        w: pnlBox.x0 + pnlBox.w - qtyBox.x0,
        h: 22,
        action: 'closePosition',
      });
      axisTags.push({
        y: yEntry,
        text: formatNQPrice(position.avgEntry),
        color: sideColor,
        filled: true,
        dim: selectedOrdId !== null,
      });

      if (position.tp !== null) {
        const yTp = yFor(position.tp);
        const tpPts = (position.tp - position.avgEntry) * (dirLong ? 1 : -1);
        const tpUsd = tpPts * NQ_SPEC.pointValue * position.qty;
        ctx.save();
        ctx.strokeStyle = PROFIT;
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(0, Math.round(yTp) + 0.5);
        ctx.lineTo(plotW, Math.round(yTp) + 0.5);
        ctx.stroke();
        ctx.restore();
        const tpLabel = `${tpUsd >= 0 ? '+' : ''}$${Math.abs(tpUsd).toFixed(0)} · ${formatNQPrice(position.tp)}`;
        drawPill(ctx, plotW, yTp, tpLabel, PROFIT, '#fff', 'right', true);
        const tw = ctx.measureText(tpLabel).width;
        hotspotsRef.current.push({
          x: plotW - tw - 20,
          y: yTp - 9,
          w: tw + 26,
          h: 18,
          action: 'closeX',
          payload: 'tp',
        });
        axisTags.push({
          y: yTp,
          text: formatNQPrice(position.tp),
          color: PROFIT,
          filled: false,
          dim: selectedOrdId !== null,
        });
      }

      if (position.sl !== null) {
        const ySl = yFor(position.sl);
        const slPts = (position.sl - position.avgEntry) * (dirLong ? 1 : -1);
        const slUsd = slPts * NQ_SPEC.pointValue * position.qty;
        ctx.save();
        ctx.strokeStyle = LOSS;
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(0, Math.round(ySl) + 0.5);
        ctx.lineTo(plotW, Math.round(ySl) + 0.5);
        ctx.stroke();
        ctx.restore();
        const slLabel = `${slUsd >= 0 ? '+' : '-'}$${Math.abs(slUsd).toFixed(0)} · ${formatNQPrice(position.sl)}`;
        drawPill(ctx, plotW, ySl, slLabel, LOSS, '#fff', 'right', true);
        const tw = ctx.measureText(slLabel).width;
        hotspotsRef.current.push({
          x: plotW - tw - 20,
          y: ySl - 9,
          w: tw + 26,
          h: 18,
          action: 'closeX',
          payload: 'sl',
        });
        axisTags.push({
          y: ySl,
          text: formatNQPrice(position.sl),
          color: LOSS,
          filled: false,
          dim: selectedOrdId !== null,
        });
      }
      ctx.restore();
    }

    // ---------- execution marks: TradingView's stroked arrows + `qty @ price` labels ----------
    const drawExecMark = (ts: number, price: number, buy: boolean, qty: number) => {
      if (!candles.length) return;
      // snap to the candle that actually contains the fill (never the not-yet-formed next one)
      const idx = Math.max(0, Math.min(candles.length - 1, Math.floor(timeToIndexFloat(ts))));
      const bar = candles[idx];
      const xRaw = xFor(idx);
      const priceY = priceToY(price);
      // clear the whole candle — body *and* wick — before the arrow starts
      const anchorY = buy ? Math.max(priceY, yFor(bar.low)) : Math.min(priceY, yFor(bar.high));
      if (!Number.isFinite(xRaw) || !Number.isFinite(anchorY)) return;
      if (xRaw < -40 || xRaw > plotW + 40 || anchorY < -40 || anchorY > plotH + 40) return;
      const x = Math.round(xRaw) + 0.5;
      const color = buy ? ORDER_BUY : ORDER_SELL;
      const py = Math.round(anchorY);
      const shaft = 15;
      const head = 6;
      // breathing room measured from the wick tip, not just the fill price
      const gap = 11;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (buy) {
        const tip = py + gap;
        ctx.moveTo(x, tip + shaft);
        ctx.lineTo(x, tip);
        ctx.moveTo(x - head, tip + head);
        ctx.lineTo(x, tip);
        ctx.lineTo(x + head, tip + head);
      } else {
        const tip = py - gap;
        ctx.moveTo(x, tip - shaft);
        ctx.lineTo(x, tip);
        ctx.moveTo(x - head, tip - head);
        ctx.lineTo(x, tip);
        ctx.lineTo(x + head, tip - head);
      }
      ctx.stroke();
      ctx.restore();

      // `14 @ 27008.8` under / over the arrow, white with a dark halo so it reads over candles
      const label = `${qty} @ ${formatNQPrice(price)}`;
      ctx.save();
      ctx.font = AXIS_FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const ty = buy ? py + gap + shaft + 13 : py - gap - shaft - 13;
      if (ty < 6 || ty > plotH - 6) {
        ctx.restore();
        return;
      }
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.strokeText(label, x, ty);
      ctx.fillStyle = '#d1d4dc';
      ctx.fillText(label, x, ty);
      ctx.restore();
    };

    // Marks ahead of the replay cursor are hidden — and retired for good, so scrubbing back and
    // forward never brings them back.
    const cursorTs = currentTs || candles[candles.length - 1]?.time || Infinity;
    const markReaches = (key: string, time: number) => {
      if (retiredMarksRef.current.has(key)) return false;
      if (time > cursorTs) {
        if (time > cursorTs + 61) retiredMarksRef.current.add(key);
        return false;
      }
      return true;
    };
    for (const t of closedTrades.slice(0, 120)) {
      const long = t.side === 'long';
      if (markReaches(`${t.id}:in`, t.entryTime)) {
        drawExecMark(t.entryTime, t.entryPrice, long, t.qty);
      }
      if (markReaches(`${t.id}:out`, t.exitTime)) {
        drawExecMark(t.exitTime, t.exitPrice, !long, t.qty);
      }
    }
    if (position && markReaches(`pos:${position.id}:in`, position.openedAt)) {
      drawExecMark(position.openedAt, position.avgEntry, position.side === 'long', position.qty);
    }

    // ---------- axes chrome ----------
    // The price scale shares the chart background — no grey column and no separator line
    // between the candles and the numbers (TradingView's black theme has neither).
    ctx.fillStyle = BG;
    ctx.fillRect(plotW, 0, AXIS_W, h);
    ctx.fillRect(0, plotH, w, AXIS_H);
    ctx.strokeStyle = AXIS_LINE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, plotH + 0.5);
    ctx.lineTo(w, plotH + 0.5);
    ctx.stroke();

    // re-draw axis labels over the panels
    ctx.font = AXIS_FONT;
    ctx.fillStyle = AXIS_TEXT;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let p = firstP; p <= topPrice; p += priceStep) {
      const y = yFor(p);
      if (y < 0 || y > plotH) continue;
      if (lastTag && Math.abs(y - lastTag.y) < 12) continue;
      ctx.fillText(formatNQPrice(p), plotW + AXIS_W - 8, Math.round(y));
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const clockFont = SMALL_FONT;
    const clockTs = currentTs || candles[candles.length - 1]?.time || Math.floor(Date.now() / 1000);
    const clockText = `${formatTimeHHMMSS(clockTs, timezone)} ${getUtcOffsetLabel(clockTs, timezone)}`;
    ctx.font = clockFont;
    const clockW = settings.showTimezone ? ctx.measureText(clockText).width : 0;
    const clockLeft = settings.showTimezone ? w - 8 - clockW - 12 : plotW;
    for (const tk of timeTicks) {
      const x = Math.round(tk.x) + 0.5;
      if (x < 24 || x > plotW - 50) continue;
      ctx.font = AXIS_FONT;
      if (x + ctx.measureText(tk.label).width / 2 > clockLeft - 4) continue;
      ctx.fillStyle = AXIS_TEXT;
      ctx.fillText(tk.label, x, plotH + 6);
    }

    // order / position tags on the price axis
    for (const t of axisTags) {
      if (t.y < 9 || t.y > plotH - 9) continue;
      if (lastTag && Math.abs(t.y - lastTag.y) < 12) continue;
      ctx.save();
      if (t.dim) ctx.globalAlpha = 0.35;
      tvAxisTag(ctx, plotW, t.y, t.text, t.color, t.filled, BG);
      ctx.restore();
    }

    // last price tag on the price axis (drawn after the axis panel so it stays visible)
    if (lastTag) {
      ctx.fillStyle = lastTag.isUp ? UP : DOWN;
      roundRect(ctx, plotW + 1, lastTag.y - 9, AXIS_W - 2, 19, 2);
      ctx.fill();
      ctx.fillStyle = isLight(lastTag.isUp ? UP : DOWN) ? '#131722' : '#fff';
      ctx.font = AXIS_FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatNQPrice(lastTag.price), plotW + AXIS_W / 2, Math.round(lastTag.y));
    }

    // clock + UTC offset at the right end of the time axis (TradingView style)
    if (settings.showTimezone) {
      ctx.font = clockFont;
      ctx.fillStyle = AXIS_TEXT;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(clockText, w - 12, plotH + AXIS_H / 2);
      ctx.strokeStyle = AXIS_LINE;
      ctx.beginPath();
      ctx.moveTo(Math.round(clockLeft - 1) + 0.5, plotH + 6);
      ctx.lineTo(Math.round(clockLeft - 1) + 0.5, h - 6);
      ctx.stroke();
    }

    // bar countdown on the time axis (TradingView style, right end)
    if (replayActive && settings.showCountdown) {
      const cd = `${String(Math.floor(countdown / 60)).padStart(2, '0')}:${String(
        Math.max(0, Math.floor(countdown % 60))
      ).padStart(2, '0')}`;
      ctx.fillStyle = TAG_BG;
      roundRect(ctx, clockLeft - 50, plotH + 4, 44, 19, 3);
      ctx.fill();
      ctx.fillStyle = TAG_FG;
      ctx.font = SMALL_FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cd, clockLeft - 28, plotH + 13.5);
    }

    // ---------- crosshair ----------
    const hov = hover;
    if (hov && hov.x < plotW && hov.y < plotH && settings.crosshair !== 'none') {
      ctx.save();
      ctx.strokeStyle = 'rgba(178,181,190,0.45)';
      ctx.lineWidth = 1;
      if (settings.crosshair === 'dot') {
        ctx.setLineDash([1, 3]);
      } else {
        ctx.setLineDash([4, 3]);
      }
      ctx.beginPath();
      if (settings.crosshair === 'cross') {
        ctx.moveTo(Math.round(hov.x) + 0.5, 0);
        ctx.lineTo(Math.round(hov.x) + 0.5, plotH);
      }
      ctx.moveTo(0, Math.round(hov.y) + 0.5);
      ctx.lineTo(plotW, Math.round(hov.y) + 0.5);
      ctx.stroke();
      if (settings.crosshair === 'dot') {
        ctx.beginPath();
        ctx.fillStyle = 'rgba(178,181,190,0.9)';
        ctx.arc(hov.x, hov.y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // price tag
      const pAt = yToPrice(hov.y);
      ctx.fillStyle = '#363a45';
      roundRect(ctx, plotW + 1, hov.y - 9, AXIS_W - 2, 19, 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = SMALL_FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatNQPrice(pAt), plotW + 8, hov.y + 0.5);

      // time tag
      const tAt = xToTime(hov.x);
      const label = formatTimeHHMMSS(tAt, timezone);
      ctx.font = SMALL_FONT;
      const tw = ctx.measureText(label).width + 16;
      const tx = clamp(hov.x - tw / 2, 0, plotW - tw);
      ctx.fillStyle = '#363a45';
      roundRect(ctx, tx, plotH + 1, tw, 19, 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, tx + tw / 2, plotH + 10.5);
    }

    // selected drawing overlay handles
    const sel = drawings.find((d) => d.id === selectedId);
    if (sel) {
      for (const pt of sel.points) {
        const x = timeToX(pt.time);
        const y = priceToY(pt.price);
        ctx.beginPath();
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = BLUE;
        ctx.lineWidth = 1.5;
        ctx.arc(x, y, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      if (sel.type === 'long_pos' || sel.type === 'short_pos') {
        const rx = timeToX(sel.endTime ?? sel.points[0].time);
        const entry = sel.entryPrice ?? sel.points[0].price;
        for (const price of [sel.tpPrice ?? entry, entry, sel.slPrice ?? entry]) {
          ctx.beginPath();
          ctx.fillStyle = '#fff';
          ctx.strokeStyle = BLUE;
          ctx.arc(rx, priceToY(price), 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }
  }, [
    size,
    plot,
    candles,
    view,
    drawings,
    selectedId,
    hover,
    position,
    workingOrders,
    livePrice,
    replayActive,
    bars1m,
    activeBarIndex,
    progress,
    settings,
    style,
    timezone,
    tf,
    countdown,
    timeToX,
    priceToY,
    yToPrice,
    xToTime,
    timeToIndexFloat,
    closedTrades,
    onTimezoneClick,
    sessionStarts,
  ]);

  useEffect(() => {
    draw();
  });

  // smooth redraw while idle so the pulsing dot animates
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (hover || replayActive) draw();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [draw, hover, replayActive]);

  // ---- Wheel: scroll through time (TradingView default), Ctrl/⌘ + wheel zooms at the cursor ----
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const x = clamp(e.clientX - rect.left, 0, plot.w);
      const y = e.clientY - rect.top;
      const v = viewRef.current;
      const count = v.end - v.start;
      const barWpx = plot.w / Math.max(1, count);
      const overPriceAxis = x > plot.w;
      const zoom = e.ctrlKey || e.metaKey || settings.wheelMode === 'zoom';

      if (overPriceAxis || (settings.autoscale === false && e.altKey)) {
        // stretch the price scale
        const f = Math.exp(-e.deltaY * 0.0016);
        setPriceZoom((z) => clamp(z * f, 0.15, 12));
        return;
      }

      if (zoom && y < plot.h) {
        const factor = Math.exp(e.deltaY * 0.0018);
        const newCount = clamp(count * factor, MIN_BARS, MAX_BARS);
        const frac = x / Math.max(1, plot.w);
        const anchor = v.start + frac * count;
        const newStart = anchor - frac * newCount;
        setView({ start: newStart, end: newStart + newCount });
        followRef.current = atLiveEdge(newStart + newCount, candles.length);
        return;
      }

      // free horizontal scroll through the whole series
      const invert = settings.invertWheel ? -1 : 1;
      const raw = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * invert;
      const bars = (raw * 0.55) / Math.max(0.5, barWpx);
      const newStart = v.start + bars;
      const newEnd = v.end + bars;
      setView({ start: newStart, end: newEnd });
      followRef.current = atLiveEdge(newEnd, candles.length);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [plot.w, plot.h, candles.length, settings.wheelMode, settings.invertWheel, settings.autoscale, atLiveEdge]);

  // ---- Pointer handlers ----
  const localPoint = ( e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = localPoint(e);
    try {
      (e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId);
    } catch {
      /* pointer capture unsupported */
    }

    // Two fingers = pinch to zoom around the midpoint (and slide the window with it)
    pointersRef.current.set(e.pointerId, { x, y });
    if (pointersRef.current.size === 2) {
      const [a, b] = Array.from(pointersRef.current.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const midX = (a.x + b.x) / 2;
      const v = viewRef.current;
      const count = v.end - v.start;
      const frac = clamp(midX, 0, plot.w) / Math.max(1, plot.w);
      pinchRef.current = { dist, midX, anchor: v.start + frac * count, count };
      dragRef.current = null;
      draftRef.current = null;
      return;
    }

    if (y > plot.h && x > size.w - 150) {
      onTimezoneClick();
      return;
    }

    // price axis drag = stretch / compress the price scale, time axis drag = zoom time
    if (x > plot.w && y < plot.h) {
      dragRef.current = {
        kind: 'scale',
        startX: x,
        startY: y,
        origStart: viewRef.current.start,
        origEnd: viewRef.current.end,
        origScaleShift: scaleShiftRef.current,
        origEntry: priceZoomRef.current,
      };
      return;
    }
    if (y > plot.h && x < plot.w) {
      dragRef.current = {
        kind: 'timeStretch',
        startX: x,
        startY: y,
        origStart: viewRef.current.start,
        origEnd: viewRef.current.end,
        origScaleShift: scaleShiftRef.current,
      };
      return;
    }

    // hotspots (pills / X buttons)
    for (const hs of hotspotsRef.current) {
      if (x >= hs.x && x <= hs.x + hs.w && y >= hs.y && y <= hs.y + hs.h) {
        if (hs.action === 'closeX') onRemoveBracket(hs.payload as 'tp' | 'sl');
        else if (hs.action === 'closePosition') onClosePosition(yToPrice(y));
        else if (hs.action === 'cancelOrder' && hs.payload) {
          onCancelOrder(hs.payload);
          setSelectedOrderId((cur) => (cur === hs.payload ? null : cur));
        } else if (hs.action === 'editOrderQty' && hs.payload) {
          const ord = workingOrders.find((o) => o.id === hs.payload);
          setOrderQtyEdit({
            id: hs.payload,
            x: hs.x,
            y: hs.y,
            w: hs.w,
            value: String(ord?.qty ?? 1),
          });
        } else if (hs.action === 'selectOrder' && hs.payload) {
          setSelectedOrderId(hs.payload);
          dragRef.current = {
            kind: 'order',
            id: hs.payload,
            startX: x,
            startY: y,
            origStart: viewRef.current.start,
            origEnd: viewRef.current.end,
          };
        }
        return;
      }
    }

    // click an order line to select it and start dragging its price
    if (x <= plot.w && workingOrders.length) {
      const hit = workingOrders.find(
        (o) => o.status === 'working' && Math.abs(priceToY(o.price) - y) <= 6
      );
      if (hit) {
        setSelectedOrderId(hit.id);
        dragRef.current = {
          kind: 'order',
          id: hit.id,
          startX: x,
          startY: y,
          origStart: viewRef.current.start,
          origEnd: viewRef.current.end,
        };
        return;
      }
    }

    // dragging the live position TP / SL bracket lines
    if (position && x <= plot.w) {
      const near = (price: number | null) =>
        price !== null && Math.abs(priceToY(price) - y) <= 4;
      const withinX = x > 90;
      if (withinX && near(position.tp)) {
        dragRef.current = {
          kind: 'posTp',
          startX: x,
          startY: y,
          origStart: viewRef.current.start,
          origEnd: viewRef.current.end,
          origTp: position.tp,
        };
        return;
      }
      if (withinX && near(position.sl)) {
        dragRef.current = {
          kind: 'posSl',
          startX: x,
          startY: y,
          origStart: viewRef.current.start,
          origEnd: viewRef.current.end,
          origSl: position.sl,
        };
        return;
      }
    }

    // dragging selected drawing handles
    const hit = hitTestDrawing(x, y);
    if (hit) {
      const d = drawings.find((dd) => dd.id === hit.id)!;
      setSelectedId(hit.id);
      if (hit.pointIndex === 9) {
        dragRef.current = {
          kind: 'handle',
          id: d.id,
          pointIndex: 9,
          edge: 'entry',
          startX: x,
          startY: y,
          origStart: viewRef.current.start,
          origEnd: viewRef.current.end,
          origEntry: d.entryPrice ?? d.points[0].price,
        };
        return;
      }
      if (hit.pointIndex === 1 || hit.pointIndex === 2) {
        dragRef.current = {
          kind: 'handle',
          id: d.id,
          pointIndex: hit.pointIndex,
          edge: hit.pointIndex === 1 ? 'tp' : 'sl',
          startX: x,
          startY: y,
          origStart: viewRef.current.start,
          origEnd: viewRef.current.end,
          origTp: d.tpPrice ?? null,
          origSl: d.slPrice ?? null,
        };
        return;
      }
      dragRef.current = {
        kind: hit.pointIndex >= 0 ? 'handle' : 'move',
        id: d.id,
        pointIndex: hit.pointIndex >= 0 ? hit.pointIndex : undefined,
        startX: x,
        startY: y,
        origStart: viewRef.current.start,
        origEnd: viewRef.current.end,
        origPoints: d.points.map((p) => ({ ...p })),
        origEntry: d.entryPrice,
        origTp: d.tpPrice ?? null,
        origSl: d.slPrice ?? null,
        origEndTime: d.endTime,
      };
      return;
    }

    // Creating drawings
    if (activeTool !== 'cursor' && activeTool !== 'crosshair') {
      const pt = pointAt(x, y);
      const existing = draftRef.current;
      const twoClick: DrawingToolType[] = ['trendline', 'ray', 'rectangle', 'fib', 'measure'];
      if (existing && twoClick.includes(activeTool) && existing.points.length === 1) {
        existing.points.push(pt);
        finalizeDraft();
        return;
      }
      if (!twoClick.includes(activeTool)) {
        draftRef.current = {
          tool: activeTool,
          points: [pt],
          cur: pt,
          dragging: true,
          startX: x,
          startY: y,
        };
        return;
      }
      draftRef.current = {
        tool: activeTool,
        points: [pt],
        cur: pt,
        dragging: true,
        startX: x,
        startY: y,
      };
      return;
    }

    // pan
    setSelectedId(null);
    dragRef.current = {
      kind: 'pan',
      startX: x,
      startY: y,
      origStart: viewRef.current.start,
      origEnd: viewRef.current.end,
      origScaleShift: scaleShiftRef.current,
    };
  };

  const finalizeDraft = () => {
    const draft = draftRef.current;
    if (!draft) return;
    if (draft.tool === 'measure') {
      draftRef.current = null;
      onToolFinished();
      return;
    }
    const obj = draftToObject(draft, tf);
    draftRef.current = null;
    if (obj) {
      setDrawings((prev) => [...prev, obj]);
      setSelectedId(obj.id);
    }
    onToolFinished();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = localPoint(e);
    if (pointersRef.current.has(e.pointerId)) pointersRef.current.set(e.pointerId, { x, y });

    const pinch = pinchRef.current;
    if (pinch && pointersRef.current.size >= 2) {
      const [a, b] = Array.from(pointersRef.current.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const midX = (a.x + b.x) / 2;
      const newCount = clamp(pinch.count * (pinch.dist / dist), MIN_BARS, MAX_BARS);
      const frac = clamp(midX, 0, plot.w) / Math.max(1, plot.w);
      const newStart = pinch.anchor - frac * newCount;
      setView({ start: newStart, end: newStart + newCount });
      followRef.current = atLiveEdge(newStart + newCount, candles.length);
      return;
    }

    setHover({ x, y });
    setPointerPos({ x, y });

    const drag = dragRef.current;
    const canvas = e.currentTarget;

    if (!drag && !draftRef.current) {
      let cur = activeTool !== 'cursor' ? 'crosshair' : 'crosshair';
      if (y > plot.h) cur = 'ew-resize';
      else if (x > plot.w) cur = 'ns-resize';
      if (hitTestDrawing(x, y)) cur = 'move';
      else if (
        workingOrders.some((o) => o.status === 'working' && Math.abs(priceToY(o.price) - y) <= 6)
      )
        cur = 'ns-resize';
      else if (
        position &&
        x <= plot.w &&
        ((position.tp !== null && Math.abs(priceToY(position.tp) - y) <= 4) ||
          (position.sl !== null && Math.abs(priceToY(position.sl) - y) <= 4))
      )
        cur = 'ns-resize';
      canvas.style.cursor = cur;
    }

    if (drag) {
      if (drag.kind === 'pan') {
        const dx = x - drag.startX;
        const count = drag.origEnd - drag.origStart;
        const shift = (dx / plot.w) * count;
        const newStart = drag.origStart - shift;
        const newEnd = drag.origEnd - shift;
        setView({ start: newStart, end: newEnd });
        followRef.current = atLiveEdge(newEnd, candles.length);
        setSelectedOrderId(null);
        // Vertical drag is always live (and unlimited) — dragging up/down slides the price
        // scale freely even with autoscale on, exactly like TradingView.
        {
          const g = geometryRef.current;
          setScaleShift((drag.origScaleShift ?? 0) + (y - drag.startY) / Math.max(0.0001, g.pxPerPoint));
        }
      } else if (drag.kind === 'order' && drag.id) {
        const price = snapToTick(yToPrice(y));
        onMoveOrder?.(drag.id, price);
      } else if (drag.kind === 'scale') {
        const f = Math.exp(-(y - drag.startY) / 220);
        setPriceZoom(clamp((drag.origEntry ?? 1) * f, 0.15, 12));
      } else if (drag.kind === 'timeStretch') {
        const count = drag.origEnd - drag.origStart;
        const center = (drag.origStart + drag.origEnd) / 2;
        const newCount = clamp(count * Math.exp(-(x - drag.startX) / 300), MIN_BARS, MAX_BARS);
        setView({ start: center - newCount / 2, end: center + newCount / 2 });
        followRef.current = false;
      } else if (drag.kind === 'handle' && drag.id) {
        const price = snapToTick(yToPrice(y));
        const time = xToTime(x);
        setDrawings((prev) =>
          prev.map((d) => {
            if (d.id !== drag.id) return d;
            const next = { ...d, points: d.points.map((p) => ({ ...p })) };
            if (drag.pointIndex === 9) {
              next.entryPrice = price;
              if (next.points[0]) next.points[0] = { ...next.points[0], price };
            } else if (drag.edge === 'tp') {
              next.tpPrice = price;
            } else if (drag.edge === 'sl') {
              next.slPrice = price;
            } else if (drag.pointIndex !== undefined && drag.pointIndex >= 0) {
              next.points[drag.pointIndex] = { time, price };
              if (next.points.length === 1) next.points[0] = { time, price };
              if (next.type === 'hline' || next.type === 'hray' || next.type === 'vline') {
                next.points[0] = { time, price };
              }
            }
            return next;
          })
        );
      } else if (drag.kind === 'posTp') {
        const price = snapToTick(yToPrice(y));
        onModifyPosition({ tp: price });
      } else if (drag.kind === 'posSl') {
        const price = snapToTick(yToPrice(y));
        onModifyPosition({ sl: price });
      } else if (drag.kind === 'move' && drag.id && drag.origPoints) {
        const dx = (x - drag.startX) / plot.w * (drag.origEnd - drag.origStart);
        const dPrice = yToPrice(y) - yToPrice(drag.startY);
        setDrawings((prev) =>
          prev.map((d) => {
            if (d.id !== drag.id) return d;
            const n: DrawingObject = { ...d };
            n.points = drag.origPoints!.map((p) => ({
              time: p.time + dx * TIMEFRAME_SECONDS[tf],
              price: snapToTick(p.price + dPrice),
            }));
            if (n.entryPrice !== undefined) n.entryPrice = snapToTick(n.entryPrice + dPrice);
            if (n.tpPrice !== undefined) n.tpPrice = snapToTick(n.tpPrice + dPrice);
            if (n.slPrice !== undefined) n.slPrice = snapToTick(n.slPrice + dPrice);
            return n;
          })
        );
      }
      return;
    }

    const draft = draftRef.current;
    if (draft) {
      const pt = pointAt(x, y);
      draft.cur = pt;
      if (!['trendline', 'ray', 'rectangle', 'fib', 'measure'].includes(draft.tool)) {
        if (draft.tool === 'path' || draft.tool === 'brush') {
          const last = draft.points[draft.points.length - 1];
          if (!last || Math.hypot(x - timeToX(last.time), y - priceToY(last.price)) > 4) {
            draft.points.push(pt);
          }
        } else if (draft.tool === 'text' || draft.tool === 'hline' || draft.tool === 'vline' || draft.tool === 'hray') {
          draft.points[0] = pt;
        }
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    const { x, y } = localPoint(e);
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag) {
      if (drag.kind === 'order' && drag.id) {
        const moved = Math.hypot(x - drag.startX, y - drag.startY) > 3;
        if (moved) {
          // commit the exact drop point and release the selection so nothing stays dimmed
          onMoveOrder?.(drag.id, snapToTick(yToPrice(y)));
          setSelectedOrderId(null);
        }
      }
      return;
    }
    if (activeTool === 'crosshair') return;

    const draft = draftRef.current;
    if (!draft) {
      // clicking blank canvas while cursor tool: nothing
      return;
    }
    const twoClick: DrawingToolType[] = ['trendline', 'ray', 'rectangle', 'fib', 'measure'];
    if (twoClick.includes(draft.tool)) {
      const moved =
        Math.hypot(x - draft.startX, y - draft.startY) > 6;
      // Second interaction after first click completes the drawing
      if (draft.points.length >= 2) {
        finalizeDraft();
        return;
      }
      if (moved) {
        // first click + drag completes it directly
        draft.points.push(pointAt(x, y));
        finalizeDraft();
      }
      return;
    }
    // single point tools & drag tools
    if (draft.tool === 'path' || draft.tool === 'brush') {
      if (draft.points.length === 0) {
        draft.points.push(pointAt(x, y));
      }
    } else if (draft.tool === 'long_pos' || draft.tool === 'short_pos') {
      draft.cur = pointAt(x, y);
    } else {
      draft.points[0] = pointAt(x, y);
    }
    finalizeDraft();
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (x > plot.w) {
      // double-click the price scale resets the vertical scale (TradingView)
      setPriceZoom(1);
      setScaleShift(0);
      manualRangeRef.current = null;
      return;
    }
    if (y > plot.h) {
      resetView(candles.length);
      return;
    }
    // double-click on the candles opens the candle appearance settings
    onOpenSettings('candles');
  };

  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (x > plot.w || y > plot.h) return;
    const hit = hitTestDrawing(x, y);
    if (hit) setSelectedId(hit.id);
    const price = snapToTick(yToPrice(y));
    setMenu({ x, y, price, drawingId: hit ? hit.id : null });
  };

  // Close the context menu on any outside interaction
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  // Hovered candle for the legend (falls back to the live, in-progress candle)
  const hoveredCandle = useMemo(() => {
    if (candles.length === 0) return null;
    if (hover && hover.x < plot.w) {
      const idx = Math.round(xToIndexFloat(hover.x));
      return candles[clamp(idx, 0, candles.length - 1)] ?? null;
    }
    const last = candles[candles.length - 1];
    const active = bars1m[Math.min(activeBarIndex, Math.max(0, bars1m.length - 1))];
    if (replayActive && active && last) {
      const snap = evaluateIntraBar(active, clamp(progress, 0, 1));
      return {
        time: last.time,
        open: last.open,
        high: Math.max(snap.high, last.open),
        low: Math.min(snap.low, last.open),
        close: snap.close,
        volume: last.volume,
      };
    }
    return last ?? null;
  }, [hover, candles, xToIndexFloat, plot.w, replayActive, bars1m, activeBarIndex, progress]);

  const selDrawing = drawings.find((d) => d.id === selectedId) ?? null;

  const setSel = (patch: Partial<DrawingObject>) => {
    if (!selectedId) return;
    setDrawings((prev) => prev.map((d) => (d.id === selectedId ? { ...d, ...patch } : d)));
  };

  const legendCandle =
    hover && hover.x < plot.w && hoveredCandle ? hoveredCandle : candles[candles.length - 1];

  return (
    <div ref={wrapRef} className="relative flex-1 min-h-0 w-full select-none">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full"
        style={{ touchAction: 'none' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => {
          setHover(null);
          dragRef.current = null;
          pointersRef.current.clear();
          pinchRef.current = null;
        }}
        onPointerCancel={() => {
          pointersRef.current.clear();
          pinchRef.current = null;
          dragRef.current = null;
        }}
        onDoubleClick={onDoubleClick}
        onContextMenu={onContextMenu}
      />
      {/* inline order-size editor (click the qty chip on an order label) */}
      {orderQtyEdit && (
        <input
          autoFocus
          value={orderQtyEdit.value}
          inputMode="numeric"
          onChange={(e) =>
            setOrderQtyEdit((cur) =>
              cur ? { ...cur, value: e.target.value.replace(/[^0-9]/g, '').slice(0, 5) } : cur
            )
          }
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') commitOrderQty();
            else if (e.key === 'Escape') setOrderQtyEdit(null);
          }}
          onBlur={commitOrderQty}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute z-30 rounded-[3px] border border-[#2962ff] bg-[#0c0e15] text-center text-[12px] text-white outline-none"
          style={{
            left: orderQtyEdit.x,
            top: orderQtyEdit.y,
            width: Math.max(26, orderQtyEdit.w),
            height: 20,
            padding: 0,
          }}
        />
      )}
      {/* status line / OHLC legend */}
      {settings.showLegend && (
        <div className="pointer-events-none absolute left-3 top-2 flex flex-col gap-0.5 text-[12px] leading-[18px]">
          <div className="flex items-center gap-1.5">
            <span className="text-[13px] font-bold text-[#d1d4dc]">NQ1!</span>
            <span className="text-[#787b86]">·</span>
            <span className="font-semibold text-[#d1d4dc]">{tf}</span>
            <span className="text-[#787b86]">·</span>
            <span className="text-[#787b86]">CME_MINI</span>
          </div>
          {legendCandle && (
            <div className="flex items-center gap-1.5 tabular-nums">
              {(['open', 'high', 'low', 'close'] as const).map((k) => (
                <React.Fragment key={k}>
                  <span className="text-[#787b86]">{k[0].toUpperCase()}</span>
                  <span style={{ color: legendCandle.close >= legendCandle.open ? settings.upColor : settings.downColor }}>
                    {formatNQPrice(legendCandle[k])}
                  </span>
                </React.Fragment>
              ))}
              <span style={{ color: legendCandle.close >= legendCandle.open ? TV_UP : TV_DOWN }}>
                {legendCandle.close >= legendCandle.open ? '+' : ''}
                {(legendCandle.close - legendCandle.open).toFixed(2)} (
                {(((legendCandle.close - legendCandle.open) / legendCandle.open) * 100 || 0).toFixed(2)}%)
              </span>
            </div>
          )}
          {hover && hoveredCandle && hover.x < plot.w && (
            <div className="text-[11px] text-[#787b86] tabular-nums">
              {formatFullTime(hoveredCandle.time, timezone)}
            </div>
          )}
        </div>
      )}

      {/* TradingView-style context menu */}
      {menu && (
        <div
          className="absolute z-40 w-[248px] overflow-hidden rounded-[3px] border border-[#363a45] bg-[#1e222d] py-1 text-[12px] text-[#d1d4dc] shadow-[0_8px_28px_rgba(0,0,0,0.65)]"
          style={{
            left: Math.min(menu.x, Math.max(0, size.w - 258)),
            top: Math.min(menu.y, Math.max(0, size.h - 240)),
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-1 text-[10px] uppercase tracking-wide text-[#787b86] tabular-nums">
            {formatNQPrice(menu.price)}
          </div>
          <MenuItem
            accent="#2962ff"
            label={`Buy limit @ ${formatNQPrice(menu.price)}`}
            onClick={() => {
              onPlaceLimit('buy', menu.price);
              setMenu(null);
            }}
          />
          <MenuItem
            accent="#f23645"
            label={`Sell limit @ ${formatNQPrice(menu.price)}`}
            onClick={() => {
              onPlaceLimit('sell', menu.price);
              setMenu(null);
            }}
          />
          <div className="my-1 h-px bg-[#2a2e39]" />
          <MenuItem
            label="Candle colors…"
            onClick={() => {
              onOpenSettings('candles');
              setMenu(null);
            }}
          />
          <MenuItem
            label="Chart settings…"
            onClick={() => {
              onOpenSettings('appearance');
              setMenu(null);
            }}
          />
          <MenuItem
            label="Reset chart view"
            onClick={() => {
              resetView(candles.length);
              setMenu(null);
            }}
          />
          {menu.drawingId && (
            <>
              <div className="my-1 h-px bg-[#2a2e39]" />
              <MenuItem
                label="Remove drawing"
                accent="#f23645"
                onClick={() => {
                  const id = menu.drawingId;
                  setDrawings((prev) => prev.filter((d) => d.id !== id));
                  setSelectedId(null);
                  setMenu(null);
                }}
              />
            </>
          )}
        </div>
      )}

      {/* Floating actions for selected drawing */}
      {selDrawing && (
        <div className="absolute left-1/2 top-2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-md border border-tv-border bg-[#1e222d]/95 px-1.5 py-1 shadow-lg backdrop-blur">
          {PALETTE.map((c) => (
            <button
              key={c}
              onClick={() => setSel({ color: c })}
              className="h-4 w-4 rounded-sm ring-1 ring-black/40"
              style={{ background: c }}
              title={c}
            />
          ))}
          <div className="mx-1 h-4 w-px bg-tv-border" />
          {['solid', 'dashed', 'dotted'].map((ls) => (
            <button
              key={ls}
              onClick={() => setSel({ lineStyle: ls as never })}
              className={`px-1 text-[10px] ${
                selDrawing.lineStyle === ls ? 'text-white' : 'text-tv-muted hover:text-white'
              }`}
              title={ls}
            >
              {ls === 'solid' ? '—' : ls === 'dashed' ? '- -' : '···'}
            </button>
          ))}
          <div className="mx-1 h-4 w-px bg-tv-border" />
          {selDrawing.type === 'text' && (
            <input
              className="w-24 rounded bg-[#131722] px-1 py-0.5 text-[11px] text-white outline-none"
              value={selDrawing.text ?? ''}
              onChange={(e) => setSel({ text: e.target.value })}
              placeholder="Text"
            />
          )}
          {(selDrawing.type === 'long_pos' || selDrawing.type === 'short_pos') && (
            <span className="px-1 text-[11px] text-tv-muted">
              R:R{' '}
              {(() => {
                const e0 = selDrawing.entryPrice ?? 0;
                const risk = Math.abs(e0 - (selDrawing.slPrice ?? e0));
                const reward = Math.abs((selDrawing.tpPrice ?? e0) - e0);
                return risk > 0 ? (reward / risk).toFixed(2) : '—';
              })()}
            </span>
          )}
          {(selDrawing.type === 'long_pos' || selDrawing.type === 'short_pos') && (
            <button
              onClick={() => onCreateOrderFromDrawing(selDrawing)}
              className="rounded bg-[#2962ff] px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[#1e53e5]"
              title="Send this position's entry / TP / SL to the order ticket"
            >
              Create order
            </button>
          )}
          <button
            onClick={() => {
              setDrawings((prev) => prev.filter((d) => d.id !== selectedId));
              setSelectedId(null);
            }}
            className="px-1 text-[11px] text-tv-muted hover:text-[#f23645]"
            title="Delete"
          >
            ✕
          </button>
        </div>
      )}

      {activeTool !== 'cursor' && (
        <div className="pointer-events-none absolute bottom-9 left-1/2 -translate-x-1/2 rounded bg-[#1e222d]/95 px-2 py-1 text-[11px] text-tv-muted">
          {toolHint(activeTool)}
        </div>
      )}
    </div>
  );
}

function toolHint(tool: DrawingToolType): string {
  switch (tool) {
    case 'trendline':
      return 'Trendline: click two points';
    case 'ray':
      return 'Ray: click start, then a point';
    case 'hray':
      return 'Horizontal ray: click a price';
    case 'hline':
      return 'Horizontal line: click a price';
    case 'vline':
      return 'Vertical line: click a time';
    case 'rectangle':
      return 'Rectangle: click two corners';
    case 'fib':
      return 'Fib retracement: click swing high & low';
    case 'long_pos':
    case 'short_pos':
      return 'Drag from entry to target — stop is mirrored automatically';
    case 'path':
    case 'brush':
      return 'Hold and drag to draw freely';
    case 'text':
      return 'Click to place a text label';
    case 'measure':
      return 'Measure: click two points';
    default:
      return '';
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** TradingView order label: square-ish left edge, pointed tab on the right, `14 | Sell limit`. */
function tvOrderLabel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  qty: string,
  name: string,
  color: string,
  bg: string,
  align: 'left' | 'right' = 'left'
): { x0: number; w: number; h: number } {
  ctx.font = AXIS_FONT;
  const qw = ctx.measureText(qty).width;
  const nw = ctx.measureText(name).width;
  const padX = 7;
  const gap = 6;
  const tip = 8;
  const r = 3;
  const h = 19;
  const w = Math.round(padX * 2 + qw + gap * 2 + 1 + nw + tip);
  const x0 = Math.round(align === 'right' ? x - w : x);
  const y0 = Math.round(y - h / 2);
  const x1 = x0 + w;
  const bodyRight = x1 - tip;

  ctx.beginPath();
  ctx.moveTo(x0 + r, y0);
  ctx.lineTo(bodyRight, y0);
  ctx.lineTo(x1 - 1.5, y0 + h / 2 - 1.5);
  ctx.quadraticCurveTo(x1 + 1, y0 + h / 2, x1 - 1.5, y0 + h / 2 + 1.5);
  ctx.lineTo(bodyRight, y0 + h);
  ctx.lineTo(x0 + r, y0 + h);
  ctx.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
  ctx.lineTo(x0, y0 + r);
  ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
  ctx.closePath();
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 4;
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const ty = y0 + h / 2 + 0.5;
  ctx.fillText(qty, x0 + padX, ty);
  const divX = Math.round(x0 + padX + qw + gap) + 0.5;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(divX, y0 + 4.5);
  ctx.lineTo(divX, y0 + h - 4.5);
  ctx.stroke();
  ctx.fillText(name, x0 + padX + qw + gap * 2 + 1, ty);
  return { x0, w, h };
}

/** Filled qty chip of the position badge — rounded on the left, flat where it meets the P&L chip. */
function tvQtyChip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  qty: string,
  color: string
): { x0: number; w: number; h: number } {
  ctx.font = AXIS_FONT;
  const tw = ctx.measureText(qty).width;
  const padX = 11;
  const h = 19;
  const r = 4;
  const w = Math.round(tw + padX * 2);
  const x0 = Math.round(x);
  const y0 = Math.round(y - h / 2);
  ctx.beginPath();
  ctx.moveTo(x0 + r, y0);
  ctx.lineTo(x0 + w, y0);
  ctx.lineTo(x0 + w, y0 + h);
  ctx.lineTo(x0 + r, y0 + h);
  ctx.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
  ctx.lineTo(x0, y0 + r);
  ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(qty, x0 + w / 2, y0 + h / 2 + 0.5);
  return { x0, w, h };
}

/** Outlined P&L chip — flat on the left (tucked under the qty chip), rounded on the right. */
function tvPnlChip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  border: string,
  textColor: string,
  bg: string
): { x0: number; w: number; h: number } {
  ctx.font = AXIS_FONT;
  const tw = ctx.measureText(text).width;
  const padX = 10;
  const h = 19;
  const r = 4;
  const w = Math.round(tw + padX * 2);
  const x0 = Math.round(x);
  const y0 = Math.round(y - h / 2);
  // flat left edge (tucked against the qty chip), rounded right edge
  const path = (px: number, py: number, pw: number, ph: number) => {
    const rr = Math.min(r, ph / 2);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + pw - rr, py);
    ctx.quadraticCurveTo(px + pw, py, px + pw, py + rr);
    ctx.lineTo(px + pw, py + ph - rr);
    ctx.quadraticCurveTo(px + pw, py + ph, px + pw - rr, py + ph);
    ctx.lineTo(px, py + ph);
    ctx.closePath();
  };
  path(x0, y0, w, h);
  ctx.fillStyle = bg;
  ctx.fill();
  // stroke inset by half a pixel so the outer box measures exactly h tall
  path(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x0 + w / 2, y0 + h / 2 + 0.5);
  return { x0, w, h };
}

/** Price-axis tag for an order (outlined) or a position (filled) — square corners, full scale width. */
function tvAxisTag(
  ctx: CanvasRenderingContext2D,
  plotW: number,
  y: number,
  text: string,
  color: string,
  filled: boolean,
  bg: string
) {
  const w = AXIS_W - 2;
  const h = 19;
  const x0 = plotW + 1;
  const y0 = Math.round(y - h / 2);
  ctx.beginPath();
  ctx.rect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
  ctx.closePath();
  ctx.fillStyle = filled ? color : bg;
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = filled ? '#ffffff' : color;
  ctx.font = AXIS_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x0 + w / 2, y0 + h / 2 + 0.5);
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bg: string,
  fg: string,
  align: 'left' | 'right' = 'right',
  withX = false
) {
  ctx.font = SMALL_FONT;
  const tw = ctx.measureText(text).width;
  const padding = 8;
  const w = tw + padding * 2 + (withX ? 16 : 0);
  const h = 18;
  const x0 = align === 'right' ? x - w - 4 : x + 4;
  ctx.fillStyle = bg;
  roundRect(ctx, x0, y - h / 2, w, h, 3);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x0 + padding, y);
  if (withX) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.4;
    const cx = x0 + w - 10;
    ctx.beginPath();
    ctx.moveTo(cx - 3.5, y - 3.5);
    ctx.lineTo(cx + 3.5, y + 3.5);
    ctx.moveTo(cx + 3.5, y - 3.5);
    ctx.lineTo(cx - 3.5, y + 3.5);
    ctx.stroke();
  }
}

interface DrawCtx {
  timeToX: (t: number) => number;
  priceToY: (p: number) => number;
  plotW: number;
  plotH: number;
  isSelected: boolean;
  timezone: string;
  draft?: boolean;
}

function applyLineStyle(ctx: CanvasRenderingContext2D, style: DrawingObject['lineStyle'], width: number) {
  ctx.lineWidth = width;
  if (style === 'dashed') ctx.setLineDash([6, 4]);
  else if (style === 'dotted') ctx.setLineDash([2, 3]);
  else ctx.setLineDash([]);
}

function drawDrawing(ctx: CanvasRenderingContext2D, d: DrawingObject, c: DrawCtx) {
  const { timeToX, priceToY, plotW, plotH } = c;
  const pts = d.points;
  if (!pts.length) return;
  ctx.save();
  applyLineStyle(ctx, d.lineStyle, d.lineWidth);

  if (d.type === 'hline' || d.type === 'hray') {
    const y = priceToY(pts[0].price);
    const x0 = d.type === 'hray' ? timeToX(pts[0].time) : 0;
    ctx.strokeStyle = d.color;
    ctx.beginPath();
    ctx.moveTo(clamp(x0, 0, plotW), y);
    ctx.lineTo(plotW, y);
    ctx.stroke();
    tag(ctx, clamp(x0, 0, plotW) + 4, y - 12, formatNQPrice(pts[0].price), d.color);
  } else if (d.type === 'vline') {
    const x = timeToX(pts[0].time);
    ctx.strokeStyle = d.color;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, plotH);
    ctx.stroke();
    tag(ctx, x + 3, 4, formatTimeHHMM(pts[0].time, c.timezone), d.color);
  } else if (d.type === 'text') {
    const x = timeToX(pts[0].time);
    const y = priceToY(pts[0].price);
    ctx.font = `12px ${FONT_STACK}`;
    ctx.fillStyle = d.color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(d.text || 'Text', x, y);
  } else if (d.type === 'rectangle' && pts.length >= 2) {
    const x1 = timeToX(pts[0].time);
    const y1 = priceToY(pts[0].price);
    const x2 = timeToX(pts[1].time);
    const y2 = priceToY(pts[1].price);
    const fill = d.fillColor ?? hexA(d.color, 0.16);
    ctx.fillStyle = fill;
    ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    ctx.strokeStyle = d.color;
    ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
  } else if (d.type === 'fib' && pts.length >= 2) {
    const levels = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
    const p0 = pts[0].price;
    const p1 = pts[1].price;
    const x1 = timeToX(pts[0].time);
    const x2 = timeToX(pts[1].time);
    const left = Math.min(x1, x2);
    const right = Math.max(x1, x2);
    levels.forEach((lv, idx) => {
      const price = p0 + (p1 - p0) * lv;
      const y = priceToY(price);
      ctx.strokeStyle = hexA(d.color, 0.75);
      ctx.lineWidth = 1;
      ctx.setLineDash(lv === 0 || lv === 1 ? [] : [3, 3]);
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(Math.max(right, left + 120), y);
      ctx.stroke();
      ctx.font = `10px ${FONT_STACK}`;
      ctx.fillStyle = hexA(d.color, 0.95);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${lv.toFixed(3)}  ${formatNQPrice(price)}`, left + 4, y - 2);
    });
    // shaded body
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = d.color;
    ctx.fillRect(left, Math.min(priceToY(p0), priceToY(p1)), Math.max(right, left + 120) - left, Math.abs(priceToY(p0) - priceToY(p1)));
    ctx.globalAlpha = 1;
  } else if (d.type === 'long_pos' || d.type === 'short_pos') {
    const entry = d.entryPrice ?? pts[0].price;
    const tp = d.tpPrice ?? entry;
    const sl = d.slPrice ?? entry;
    const x1 = timeToX(pts[0].time);
    const x2 = timeToX(d.endTime ?? pts[0].time);
    const left = Math.min(x1, x2);
    const right = Math.max(x1, x2);
    const yE = priceToY(entry);
    const yTp = priceToY(tp);
    const ySl = priceToY(sl);

    // profit zone
    ctx.fillStyle = 'rgba(8,153,129,0.16)';
    ctx.fillRect(left, Math.min(yE, yTp), right - left, Math.abs(yTp - yE));
    // loss zone
    ctx.fillStyle = 'rgba(242,54,69,0.16)';
    ctx.fillRect(left, Math.min(yE, ySl), right - left, Math.abs(ySl - yE));

    ctx.strokeStyle = 'rgba(8,153,129,0.9)';
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    ctx.strokeRect(left, Math.min(yE, yTp), right - left, Math.abs(yTp - yE));
    ctx.strokeStyle = 'rgba(242,54,69,0.9)';
    ctx.strokeRect(left, Math.min(yE, ySl), right - left, Math.abs(ySl - yE));

    // entry dashed line
    ctx.strokeStyle = '#d1d4dc';
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(left, yE);
    ctx.lineTo(right, yE);
    ctx.stroke();

    // labels
    const risk = Math.abs(entry - sl);
    const reward = Math.abs(tp - entry);
    const rr = risk > 0 ? reward / risk : 0;
    const qty = d.contracts ?? 1;
    const rewardTicks = Math.round(reward / NQ_SPEC.tickSize);
    const riskTicks = Math.round(risk / NQ_SPEC.tickSize);

    ctx.setLineDash([]);
    ctx.fillStyle = '#089981';
    roundRect(ctx, right + 4, yTp - 9, 118, 18, 3);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = SMALL_FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`+${rewardTicks}t  $${(reward * NQ_SPEC.pointValue * qty).toFixed(0)}`, right + 11, yTp);

    ctx.fillStyle = '#f23645';
    roundRect(ctx, right + 4, ySl - 9, 118, 18, 3);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(`-${riskTicks}t  $${(risk * NQ_SPEC.pointValue * qty).toFixed(0)}`, right + 11, ySl);

    // R:R badge near top right of the position box
    const badgeY = Math.min(yTp, ySl) - 26;
    ctx.font = SMALL_FONT;
    const badgeText = `Risk/Reward  ${rr.toFixed(2)}`;
    const bw = ctx.measureText(badgeText).width + 16;
    ctx.fillStyle = 'rgba(30,34,45,0.95)';
    roundRect(ctx, right - bw, badgeY, bw, 20, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    roundRect(ctx, right - bw, badgeY, bw, 20, 3);
    ctx.stroke();
    ctx.fillStyle = '#d1d4dc';
    ctx.textAlign = 'center';
    ctx.fillText(badgeText, right - bw / 2, badgeY + 10);
  } else if (pts.length >= 2) {
    let p1 = pts[0];
    let p2 = pts[1];
    if (d.type === 'ray') {
      const x1 = timeToX(p1.time);
      const y1 = priceToY(p1.price);
      const x2 = timeToX(p2.time);
      const y2 = priceToY(p2.price);
      const dx = x2 - x1;
      const dy = y2 - y1;
      const k = dx !== 0 ? (plotW - x1) / dx : 0;
      p2 = { time: p1.time + (p2.time - p1.time) * Math.max(1, k), price: p1.price + (p2.price - p1.price) * Math.max(1, k) };
    }
    ctx.strokeStyle = d.color;
    ctx.beginPath();
    const x1 = timeToX(p1.time);
    const y1 = priceToY(p1.price);
    const x2 = timeToX(p2.time);
    const y2 = priceToY(p2.price);
    ctx.moveTo(x1, y1);
    for (let i = 1; i < pts.length; i++) {
      const xa = timeToX(pts[i].time);
      const ya = priceToY(pts[i].price);
      ctx.lineTo(xa, ya);
    }
    if (d.type === 'ray') ctx.lineTo(x2, y2);
    ctx.stroke();

    if (d.type === 'trendline' || d.type === 'ray' || d.type === 'path' || d.type === 'brush') {
      // endpoints dots when selected handled outside
    }
  }

  if (c.isSelected) {
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(41,98,255,0.75)';
    ctx.lineWidth = 1;
    if (pts.length >= 2 && (d.type === 'trendline' || d.type === 'ray' || d.type === 'rectangle')) {
      ctx.beginPath();
      ctx.moveTo(timeToX(pts[0].time), priceToY(pts[0].price));
      ctx.lineTo(timeToX(pts[1].time), priceToY(pts[1].price));
      ctx.stroke();
    }
  }
  ctx.restore();
}

function tag(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, bg: string) {
  ctx.font = `10px ${FONT_STACK}`;
  const w = ctx.measureText(text).width + 8;
  ctx.fillStyle = bg;
  roundRect(ctx, x, y - 7, w, 15, 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 4, y);
}

function hexA(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((x) => x + x).join('') : h;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function draftToObject(draft: Draft, tf: Timeframe): DrawingObject | null {
  const color = '#2962ff';
  const twoClickTools: DrawingToolType[] = ['trendline', 'ray', 'rectangle', 'fib', 'measure'];
  const previewPoints = draft.points.map((p) => ({ ...p }));
  if (
    twoClickTools.includes(draft.tool) &&
    previewPoints.length === 1 &&
    draft.cur &&
    (draft.cur.time !== previewPoints[0].time || draft.cur.price !== previewPoints[0].price)
  ) {
    previewPoints.push({ ...draft.cur });
  }
  const base: DrawingObject = {
    id: uid(),
    type: draft.tool === 'brush' ? 'path' : draft.tool,
    points: previewPoints,
    color,
    lineWidth: draft.tool === 'brush' ? 2 : 1.5,
    lineStyle: 'solid',
  };
  if (draft.tool === 'long_pos' || draft.tool === 'short_pos') {
    const start = draft.points[0];
    const cur = draft.cur ?? start;
    if (!start || !cur) return null;
    const isLong = draft.tool === 'long_pos';
    const entry = start.price;
    const dist = Math.abs(cur.price - entry);
    const tp = isLong ? entry + dist : entry - dist;
    const sl = isLong ? entry - Math.max(dist / 2, 0.25) : entry + Math.max(dist / 2, 0.25);
    const endTime = Math.max(cur.time, start.time + TIMEFRAME_SECONDS[tf]);
    return {
      ...base,
      type: draft.tool,
      points: [start],
      entryPrice: snapToTick(entry),
      tpPrice: snapToTick(tp),
      slPrice: snapToTick(sl),
      endTime,
      text: '',
    };
  }
  if (draft.tool === 'measure') {
    if (base.points.length < 2) return null;
  }
  if (draft.tool === 'text') {
    return { ...base, text: 'Text', color: '#d1d4dc' };
  }
  if (draft.tool === 'path' || draft.tool === 'brush') {
    if (base.points.length < 2) return null;
  }
  return base;
}

export { DEFAULT_BARS, getDateParts };
