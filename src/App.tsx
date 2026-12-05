import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BacktestSession,
  Candle,
  ChartStyle,
  ClosedTrade,
  DrawingObject,
  DrawingToolType,
  NQ_SPEC,
  OpenPosition,
  OrderSide,
  OrderType,
  Timeframe,
  TIMEFRAME_SECONDS,
  WorkingOrder,
  formatUSD,
  snapToTick,
} from './types';
import TVChart from './components/TVChart';
import TopToolbar from './components/TopToolbar';
import DrawingSidebar from './components/DrawingSidebar';
import ReplayBar from './components/ReplayBar';
import Resizer from './components/Resizer';
import OrderPanel from './components/OrderPanel';
import BottomPanel from './components/BottomPanel';
import { DataModal, GoToDateModal } from './components/Dialogs';
import { evaluateIntraBar, getTraversedPricesInSlice } from './engine/tickSimulator';
import { findBarIndexAtOrBefore } from './engine/resampler';
import {
  closeEntirePosition,
  ExecutionEvent,
  ExecutionState,
  executeFill,
  processPriceSegment,
} from './engine/executionEngine';
import { getAllDatasets, getAllSessions, saveSession, deleteSession, deleteDataset, StoredDataset } from './engine/db';
import { importCsvFile, loadAllData } from './engine/dataLoader';
import { formatFullTime, TIMEZONES } from './engine/format';
import { ChartSettings, loadSettings, saveSettings } from './chartSettings';
import SettingsDialog, { SettingsTabId } from './components/SettingsDialog';
import MobileUI from './components/MobileUI';
import { useIsMobile } from './useIsMobile';

const DEFAULT_BALANCE = 100000;
const COMMISSION_PER_SIDE = 2.1;

interface Toast {
  id: number;
  text: string;
  pnl?: number;
}

function uid(prefix = 's') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export default function App() {
  // ---------- data ----------
  const [bars1m, setBars1m] = useState<Candle[]>([]);
  const [preHistory1h, setPreHistory1h] = useState<Candle[]>([]);
  const [datasets, setDatasets] = useState<StoredDataset[]>([]);
  const [bundled, setBundled] = useState({ bars: 0, from: 0, to: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // ---------- chart prefs ----------
  const [tf, setTf] = useState<Timeframe>('1m');
  const [style, setStyle] = useState<ChartStyle>('candles');
  const [timezone, setTimezone] = useState('America/New_York');
  const [chartSettings, setChartSettings] = useState<ChartSettings>(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTabId>('appearance');
  const [settingsTabSignal, setSettingsTabSignal] = useState(0);

  // Panels can be resized from 0 (fully collapsed) up to almost the whole window.
  const orderPanelMax = () => Math.max(160, window.innerWidth - 200);
  const bottomPanelMax = () => Math.max(80, window.innerHeight - 160);
  const [orderPanelW, setOrderPanelW] = useState<number>(() => {
    const v = Number(localStorage.getItem('nq-order-panel-w'));
    return Number.isFinite(v) && localStorage.getItem('nq-order-panel-w') !== null
      ? Math.max(0, Math.min(orderPanelMax(), v))
      : 268;
  });
  const [bottomPanelH, setBottomPanelH] = useState<number>(() => {
    const v = Number(localStorage.getItem('nq-bottom-panel-h'));
    return Number.isFinite(v) && localStorage.getItem('nq-bottom-panel-h') !== null
      ? Math.max(0, Math.min(bottomPanelMax(), v))
      : 236;
  });
  // Keep the stored sizes sane when the window shrinks.
  useEffect(() => {
    const onResize = () => {
      setOrderPanelW((w) => Math.min(w, orderPanelMax()));
      setBottomPanelH((h) => Math.min(h, bottomPanelMax()));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('nq-order-panel-w', String(Math.round(orderPanelW)));
    } catch {
      /* ignore */
    }
  }, [orderPanelW]);
  useEffect(() => {
    try {
      localStorage.setItem('nq-bottom-panel-h', String(Math.round(bottomPanelH)));
    } catch {
      /* ignore */
    }
  }, [bottomPanelH]);

  const openSettings = useCallback((tab: SettingsTabId = 'appearance') => {
    setSettingsTab(tab);
    setSettingsTabSignal((v) => v + 1);
    setSettingsOpen(true);
  }, []);
  useEffect(() => {
    saveSettings(chartSettings);
  }, [chartSettings]);
  const [activeTool, setActiveTool] = useState<DrawingToolType>('cursor');
  const [magnet, setMagnet] = useState(false);
  const [locked, setLocked] = useState(false);
  const [hideAll, setHideAll] = useState(false);

  // ---------- replay ----------
  const [replayActive, setReplayActive] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1); // bars per second
  const [replay, setReplay] = useState({ barIndex: 0, progress: 0 });
  const replayRef = useRef(replay);
  replayRef.current = replay;
  const [viewNonce, setViewNonce] = useState(0);
  const [followNonce, setFollowNonce] = useState(0);
  const [rangeNonce, setRangeNonce] = useState(0);
  const [rangeSeconds, setRangeSeconds] = useState(-1);

  // ---------- paper trading ----------
  const [balance, setBalance] = useState(DEFAULT_BALANCE);
  const [startingBalance, setStartingBalance] = useState(DEFAULT_BALANCE);
  const [openPosition, setOpenPosition] = useState<OpenPosition | null>(null);
  const [workingOrders, setWorkingOrders] = useState<WorkingOrder[]>([]);
  const [closedTrades, setClosedTrades] = useState<ClosedTrade[]>([]);
  const [drawings, setDrawingsState] = useState<DrawingObject[]>([]);
  const [orderQty, setOrderQty] = useState(1);
  const mobile = useIsMobile();

  // ---------- sessions ----------
  const [sessionId, setSessionId] = useState('');
  const [sessionName, setSessionName] = useState('NQ Backtest');
  const [sessions, setSessions] = useState<BacktestSession[]>([]);
  const [sessionCreatedAt, setSessionCreatedAt] = useState(Date.now());
  const cutBarRef = useRef(0);

  // ---------- ui ----------
  const [goToOpen, setGoToOpen] = useState(false);
  const [dataOpen, setDataOpen] = useState(false);
  const [importBusy, setImportBusy] = useState<string | null>(null);
  const [bottomOpen, setBottomOpen] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [bottomTabHint, setBottomTabHint] = useState(0);
  const [tzMenuOpen, setTzMenuOpen] = useState(false);

  const toastId = useRef(0);
  const pushToasts = useCallback((events: ExecutionEvent[]) => {
    if (!events.length) return;
    const newOnes: Toast[] = events.map((e) => ({
      id: ++toastId.current,
      text: e.message,
      pnl: e.pnl,
    }));
    setToasts((t) => [...newOnes, ...t].slice(0, 4));
    window.setTimeout(() => {
      setToasts((t) => t.filter((x) => !newOnes.some((n) => n.id === x.id)));
    }, 4200);
  }, []);

  // ---------- execution ref ----------
  const execRef = useRef<ExecutionState>({
    balance: DEFAULT_BALANCE,
    commissionPerSide: COMMISSION_PER_SIDE,
    workingOrders: [],
    openPosition: null,
    closedTrades: [],
    sessionId: '',
  });

  const commitExec = useCallback((next: ExecutionState, events: ExecutionEvent[] = []) => {
    execRef.current = next;
    setBalance(next.balance);
    setOpenPosition(next.openPosition);
    setWorkingOrders(next.workingOrders);
    setClosedTrades(next.closedTrades);
    if (events.length) pushToasts(events);
  }, [pushToasts]);

  const setDrawings = useCallback((updater: (prev: DrawingObject[]) => DrawingObject[]) => {
    setDrawingsState((prev) => updater(prev));
  }, []);

  // ---------- initial load ----------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [loaded, stored] = await Promise.all([loadAllData(), getAllSessions()]);
        if (cancelled) return;
        setBars1m(loaded.bars1m);
        setPreHistory1h(loaded.preHistory1h);
        setDatasets(loaded.customDatasets);
        setBundled({ bars: loaded.bundledBars, from: loaded.bundledFrom, to: loaded.bundledTo });

        const bars = loaded.bars1m;
        const defaultCut = bars.length
          ? findBarIndexAtOrBefore(bars, bars[0].time + 86400 * 6)
          : 0;

        if (stored.length > 0) {
          const s = stored[0];
          applySession(s, bars, defaultCut, false);
          setSessions(stored);
        } else {
          const id = uid();
          const cut = Math.max(60, defaultCut);
          const fresh: BacktestSession = {
            id,
            name: 'NQ Backtest 1',
            createdAt: Date.now(),
            updatedAt: Date.now(),
            startingBalance: DEFAULT_BALANCE,
            balance: DEFAULT_BALANCE,
            commissionPerSide: COMMISSION_PER_SIDE,
            replayActive: true,
            replayTimestamp: bars[cut]?.time ?? 0,
            replayBarIndex1m: cut,
            replayIntraProgress: 0,
            timeframe: '1m',
            timezone: 'America/New_York',
            drawings: [],
            workingOrders: [],
            openPosition: null,
            closedTrades: [],
          };
          applySession(fresh, bars, cut, false);
          setSessions([fresh]);
          await saveSession(fresh);
        }
        setLoading(false);
      } catch (err) {
        console.error(err);
        setLoadError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applySession = useCallback(
    (s: BacktestSession, bars: Candle[], fallbackCut: number, bumpView = true) => {
      const idx = Math.min(Math.max(0, s.replayBarIndex1m ?? fallbackCut), Math.max(0, bars.length - 1));
      setSessionId(s.id);
      setSessionName(s.name);
      setSessionCreatedAt(s.createdAt);
      setStartingBalance(s.startingBalance);
      setTf(s.timeframe ?? '1m');
      setTimezone(s.timezone ?? 'America/New_York');
      setReplayActive(s.replayActive ?? true);
      setPlaying(false);
      setReplay({ barIndex: idx, progress: Math.min(1, Math.max(0, s.replayIntraProgress ?? 0)) });
      cutBarRef.current = idx;
      execRef.current = {
        balance: s.balance,
        commissionPerSide: s.commissionPerSide ?? COMMISSION_PER_SIDE,
        workingOrders: s.workingOrders ?? [],
        openPosition: s.openPosition ?? null,
        closedTrades: s.closedTrades ?? [],
        sessionId: s.id,
      };
      setBalance(s.balance);
      setOpenPosition(s.openPosition ?? null);
      setWorkingOrders(s.workingOrders ?? []);
      setClosedTrades(s.closedTrades ?? []);
      setDrawingsState(s.drawings ?? []);
      if (bumpView) setViewNonce((v) => v + 1);
    },
    []
  );

  // ---------- derived ----------
  const livePrice = useMemo(() => {
    if (bars1m.length === 0) return null;
    const idx = Math.min(replay.barIndex, bars1m.length - 1);
    if (!replayActive) return bars1m[bars1m.length - 1].close;
    return evaluateIntraBar(bars1m[idx], Math.max(0, Math.min(1, replay.progress))).close;
  }, [bars1m, replay, replayActive]);

  const barChange = useMemo(() => {
    if (!livePrice || bars1m.length === 0) return null;
    const idx = Math.min(replay.barIndex, bars1m.length - 1);
    return livePrice - bars1m[idx].open;
  }, [livePrice, bars1m, replay.barIndex]);

  const currentTs = useMemo(() => {
    if (bars1m.length === 0) return 0;
    const idx = Math.min(replay.barIndex, bars1m.length - 1);
    return Math.floor(bars1m[idx].time + replay.progress * 60);
  }, [bars1m, replay]);

  const countdown = useMemo(() => 60 * (1 - Math.min(1, Math.max(0, replay.progress))), [replay.progress]);

  const unrealized = useMemo(() => {
    if (!openPosition || livePrice === null) return 0;
    const diff = livePrice - openPosition.avgEntry;
    const pts = openPosition.side === 'long' ? diff : -diff;
    return pts * NQ_SPEC.pointValue * openPosition.qty;
  }, [openPosition, livePrice]);

  const dailyPnl = useMemo(() => {
    if (bars1m.length === 0) return unrealized;
    const idx = Math.min(replay.barIndex, bars1m.length - 1);
    const dayStart = Math.floor(bars1m[idx].time / 86400) * 86400;
    const realized = closedTrades
      .filter((t) => t.exitTime >= dayStart)
      .reduce((s, t) => s + t.netPnl, 0);
    return realized + unrealized;
  }, [closedTrades, unrealized, bars1m, replay.barIndex]);

  const equity = balance + unrealized;

  // Panels only need a few updates per second; the canvas chart stays at 60fps.
  const liveRef = useRef({ price: livePrice, unrealized, daily: dailyPnl, change: barChange });
  liveRef.current = { price: livePrice, unrealized, daily: dailyPnl, change: barChange };
  const [panel, setPanel] = useState({
    price: null as number | null,
    unrealized: 0,
    daily: 0,
    change: null as number | null,
  });
  useEffect(() => {
    const id = window.setInterval(() => {
      const v = liveRef.current;
      setPanel((prev) =>
        prev.price === v.price &&
        prev.unrealized === v.unrealized &&
        prev.daily === v.daily &&
        prev.change === v.change
          ? prev
          : { price: v.price, unrealized: v.unrealized, daily: v.daily, change: v.change }
      );
    }, 180);
    return () => window.clearInterval(id);
  }, []);

  // ---------- replay engine ----------
  const advanceTo = useCallback(
    (targetCursor: number) => {
      if (bars1m.length === 0) return;
      let cursor = replayRef.current.barIndex + replayRef.current.progress;
      const target = Math.min(bars1m.length, targetCursor);
      if (target <= cursor + 1e-9) return;

      const events: ExecutionEvent[] = [];
      let exec = execRef.current;
      let changed = false;

      let guard = 0;
      while (cursor < target - 1e-9 && guard++ < 20000) {
        const idx = Math.floor(cursor);
        if (idx >= bars1m.length) break;
        const p0 = Math.max(0, cursor - idx);
        const p1 = Math.min(1, target - idx);
        const bar = bars1m[idx];
        const prices = getTraversedPricesInSlice(bar, p0, p1);
        const ts = Math.floor(bar.time + p1 * 60);
        const before = exec;
        exec = processPriceSegment(exec, prices, ts, events);
        if (exec !== before) changed = true;
        cursor = idx + p1;
      }

      if (changed) {
        execRef.current = exec;
        setBalance(exec.balance);
        setOpenPosition(exec.openPosition);
        setWorkingOrders(exec.workingOrders);
        setClosedTrades(exec.closedTrades);
      }
      if (events.length) pushToasts(events);

      const barIndex = Math.min(bars1m.length - 1, Math.floor(cursor));
      const progress = cursor >= bars1m.length ? 1 : Math.max(0, Math.min(1, cursor - barIndex));
      replayRef.current = { barIndex, progress };
      setReplay({ barIndex, progress });
      if (cursor >= bars1m.length) setPlaying(false);
    },
    [bars1m, pushToasts]
  );

  useEffect(() => {
    if (!playing || !replayActive || bars1m.length === 0) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      acc += dt * speed;
      if (acc > 0) {
        const delta = acc;
        acc = 0;
        const cur = replayRef.current.barIndex + replayRef.current.progress;
        advanceTo(cur + delta);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, replayActive, speed, bars1m.length, advanceTo]);

  const stepBars = useCallback(
    (n: number) => {
      const cur = replayRef.current.barIndex + replayRef.current.progress;
      // Land just short of the next bar boundary so each step reveals exactly one completed bar
      const next = Math.floor(cur + 0.02) + n - 0.001;
      advanceTo(next);
    },
    [advanceTo]
  );


  const stepForward = useCallback(
    (n: number) => {
      setFollowNonce((v) => v + 1);
      stepBars(n);
    },
    [stepBars]
  );

  /** Move the replay cursor backwards (bar-accurate) without touching "Go to date". */
  const rewindBars = useCallback(
    (n: number) => {
      if (bars1m.length === 0) return;
      const cur = replayRef.current.barIndex + replayRef.current.progress;
      const target = Math.max(0, Math.floor(cur) - n);
      const progress = target <= 0 ? 0 : 0.999;
      setPlaying(false);
      setReplay({ barIndex: target, progress });
      replayRef.current = { barIndex: target, progress };
      setFollowNonce((v) => v + 1);
    },
    [bars1m.length]
  );

  const jumpToTs = useCallback(
    (ts: number, reveal = true) => {
      if (bars1m.length === 0) return;
      const idx = findBarIndexAtOrBefore(bars1m, ts);
      setPlaying(false);
      setReplay({ barIndex: idx, progress: 0 });
      replayRef.current = { barIndex: idx, progress: 0 };
      if (!reveal) return;
      setViewNonce((v) => v + 1);
    },
    [bars1m]
  );

  // ---------- orders ----------
  const placeOrder = useCallback(
    (
      side: OrderSide,
      type: OrderType,
      qty: number,
      limitPrice: number | null,
      tpTicks: number | null,
      slTicks: number | null
    ) => {
      if (livePrice === null) return;
      const dir = side === 'buy' ? 1 : -1;
      const events: ExecutionEvent[] = [];

      if (type === 'market') {
        const fill = snapToTick(livePrice + dir * NQ_SPEC.tickSize);
        const tp = tpTicks ? snapToTick(fill + dir * tpTicks * NQ_SPEC.tickSize) : null;
        const sl = slTicks ? snapToTick(fill - dir * slTicks * NQ_SPEC.tickSize) : null;
        const next = executeFill(execRef.current, side, fill, qty, tp, sl, currentTs, events, 'Market');
        commitExec(next, events);
      } else {
        const price = limitPrice ?? snapToTick(livePrice);
        const tp = tpTicks ? snapToTick(price + dir * tpTicks * NQ_SPEC.tickSize) : null;
        const sl = slTicks ? snapToTick(price - dir * slTicks * NQ_SPEC.tickSize) : null;
        const ord: WorkingOrder = {
          id: uid('o'),
          side,
          type,
          price,
          qty,
          tp,
          sl,
          createdAt: currentTs,
          status: 'working',
        };
        commitExec({ ...execRef.current, workingOrders: [...execRef.current.workingOrders, ord] });
        pushToasts([
          {
            type: 'order_filled',
            message: `${side === 'buy' ? 'Buy' : 'Sell'} ${type === 'limit' ? 'limit' : 'stop'} ${qty} @ ${price.toFixed(2)} placed`,
          },
        ]);
      }
    },
    [livePrice, currentTs, commitExec, pushToasts]
  );

  const flatten = useCallback(() => {
    if (!execRef.current.openPosition) return;
    const events: ExecutionEvent[] = [];
    const price =
      livePrice !== null
        ? livePrice + (execRef.current.openPosition.side === 'long' ? -NQ_SPEC.tickSize : NQ_SPEC.tickSize)
        : execRef.current.openPosition.avgEntry;
    const next = closeEntirePosition(execRef.current, price, currentTs, 'Manual', events);
    commitExec(next, events);
  }, [livePrice, currentTs, commitExec]);

  const modifyPosition = useCallback(
    (patch: Partial<OpenPosition>) => {
      const pos = execRef.current.openPosition;
      if (!pos) return;
      if (patch.qty !== undefined && patch.qty < pos.qty) {
        const closeQty = pos.qty - Math.max(0, patch.qty);
        const side: OrderSide = pos.side === 'long' ? 'sell' : 'buy';
        const px =
          livePrice !== null
            ? livePrice + (side === 'sell' ? -NQ_SPEC.tickSize : NQ_SPEC.tickSize)
            : pos.avgEntry;
        const events: ExecutionEvent[] = [];
        const next = executeFill(execRef.current, side, px, closeQty, null, null, currentTs, events, 'Partial close');
        commitExec(next, events);
        return;
      }
      const next = { ...pos, ...patch };
      execRef.current = { ...execRef.current, openPosition: next };
      setOpenPosition(next);
    },
    [livePrice, currentTs, commitExec]
  );

  const removeBracket = useCallback((which: 'tp' | 'sl') => {
    const pos = execRef.current.openPosition;
    if (!pos) return;
    const next = { ...pos, [which]: null } as OpenPosition;
    execRef.current = { ...execRef.current, openPosition: next };
    setOpenPosition(next);
  }, []);

  const cancelOrder = useCallback((id: string) => {
    const next = {
      ...execRef.current,
      workingOrders: execRef.current.workingOrders.filter((o) => o.id !== id),
    };
    execRef.current = next;
    setWorkingOrders(next.workingOrders);
  }, []);

  /** Click the qty chip on an order label: resize the working order in place. */
  const setOrderQtyById = useCallback((id: string, qty: number) => {
    const q = Math.max(1, Math.round(qty));
    const next = {
      ...execRef.current,
      workingOrders: execRef.current.workingOrders.map((o) => (o.id === id ? { ...o, qty: q } : o)),
    };
    execRef.current = next;
    setWorkingOrders(next.workingOrders);
  }, []);

  /** Drag an order line on the chart: re-price a working order in place. */
  const moveOrder = useCallback((id: string, price: number) => {
    const next = {
      ...execRef.current,
      workingOrders: execRef.current.workingOrders.map((o) => (o.id === id ? { ...o, price } : o)),
    };
    execRef.current = next;
    setWorkingOrders(next.workingOrders);
  }, []);

  const updateTrade = useCallback((id: string, patch: Partial<ClosedTrade>) => {
    const next = {
      ...execRef.current,
      closedTrades: execRef.current.closedTrades.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    };
    execRef.current = next;
    setClosedTrades(next.closedTrades);
  }, []);

  // ---------- session persistence ----------
  const buildSession = useCallback((): BacktestSession => {
    const idx = replayRef.current.barIndex;
    return {
      id: sessionId,
      name: sessionName,
      createdAt: sessionCreatedAt,
      updatedAt: Date.now(),
      startingBalance,
      balance: execRef.current.balance,
      commissionPerSide: COMMISSION_PER_SIDE,
      replayActive,
      replayTimestamp: bars1m[idx]?.time ?? 0,
      replayBarIndex1m: idx,
      replayIntraProgress: replayRef.current.progress,
      timeframe: tf,
      timezone,
      drawings,
      workingOrders: execRef.current.workingOrders,
      openPosition: execRef.current.openPosition,
      closedTrades: execRef.current.closedTrades,
    };
  }, [sessionId, sessionName, sessionCreatedAt, startingBalance, replayActive, tf, timezone, drawings, bars1m]);

  useEffect(() => {
    if (!sessionId || loading) return;
    const timer = window.setTimeout(() => {
      const s = buildSession();
      saveSession(s);
      setSessions((prev) => [s, ...prev.filter((p) => p.id !== s.id)].sort((a, b) => b.updatedAt - a.updatedAt));
    }, 700);
    return () => window.clearTimeout(timer);
  }, [
    sessionId,
    loading,
    buildSession,
    balance,
    openPosition,
    workingOrders,
    closedTrades,
    drawings,
    replay,
    tf,
    timezone,
    startingBalance,
    sessionName,
  ]);

  // keep exec sessionId aligned
  useEffect(() => {
    execRef.current.sessionId = sessionId;
  }, [sessionId]);

  const loadSessionById = useCallback(
    async (id: string) => {
      const s = sessions.find((x) => x.id === id);
      if (!s) return;
      applySession(s, bars1m, 0, true);
      pushToasts([{ type: 'order_filled', message: `Loaded session “${s.name}”` }]);
    },
    [sessions, bars1m, applySession, pushToasts]
  );

  const createSession = useCallback(
    async (name: string, startBal: number) => {
      const id = uid();
      const cut = Math.max(50, Math.min(bars1m.length - 1, cutBarRef.current || 50));
      const s: BacktestSession = {
        id,
        name,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        startingBalance: startBal,
        balance: startBal,
        commissionPerSide: COMMISSION_PER_SIDE,
        replayActive: true,
        replayTimestamp: bars1m[cut]?.time ?? 0,
        replayBarIndex1m: cut,
        replayIntraProgress: 0,
        timeframe: tf,
        timezone,
        drawings: [],
        workingOrders: [],
        openPosition: null,
        closedTrades: [],
      };
      await saveSession(s);
      setSessions((prev) => [s, ...prev]);
      applySession(s, bars1m, cut, true);
      setBottomOpen(true);
      pushToasts([{ type: 'order_filled', message: `Created session “${name}”` }]);
    },
    [bars1m, tf, timezone, applySession, pushToasts]
  );

  const removeSession = useCallback(
    async (id: string) => {
      if (sessions.length <= 1) return;
      await deleteSession(id);
      const rest = sessions.filter((s) => s.id !== id);
      setSessions(rest);
      if (id === sessionId) {
        applySession(rest[0], bars1m, 0, true);
      }
    },
    [sessions, sessionId, bars1m, applySession]
  );

  const renameSession = useCallback(
    (id: string, name: string) => {
      setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, name, updatedAt: Date.now() } : s)));
      if (id === sessionId) setSessionName(name);
    },
    [sessionId]
  );

  const duplicateSession = useCallback(
    async (id: string) => {
      const src = sessions.find((s) => s.id === id);
      if (!src) return;
      const copy: BacktestSession = {
        ...structuredClone(src),
        id: uid(),
        name: `${src.name} (copy)`,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await saveSession(copy);
      setSessions((prev) => [copy, ...prev]);
      pushToasts([{ type: 'order_filled', message: `Duplicated session` }]);
    },
    [sessions, pushToasts]
  );

  // ---------- data import ----------
  const handleImport = useCallback(
    async (file: File) => {
      try {
        const keepTs = currentTs;
        setImportBusy(`Importing ${file.name}…`);
        const { dataset, loaded } = await importCsvFile(file, (m) => setImportBusy(m));
        setBars1m(loaded.bars1m);
        setDatasets(loaded.customDatasets);
        setImportBusy(null);
        // Keep the replay cursor on the same moment in time after the merge shifted bar indices
        if (keepTs > 0) {
          const idx = findBarIndexAtOrBefore(loaded.bars1m, keepTs);
          replayRef.current = { barIndex: idx, progress: 0 };
          setReplay({ barIndex: idx, progress: 0 });
          cutBarRef.current = idx;
        }
        pushToasts([
          {
            type: 'order_filled',
            message: `Imported ${dataset.barCount.toLocaleString()} bars from ${file.name}`,
          },
        ]);
        setViewNonce((v) => v + 1);
      } catch (err) {
        setImportBusy(null);
        pushToasts([
          {
            type: 'order_filled',
            message: err instanceof Error ? err.message : 'Import failed',
          },
        ]);
      }
    },
    [pushToasts, currentTs]
  );

  const removeDataset = useCallback(async (id: string) => {
    const keepTs = currentTs;
    await deleteDataset(id);
    const loaded = await loadAllData(true);
    setBars1m(loaded.bars1m);
    setDatasets(loaded.customDatasets);
    if (keepTs > 0) {
      const idx = findBarIndexAtOrBefore(loaded.bars1m, keepTs);
      replayRef.current = { barIndex: idx, progress: 0 };
      setReplay({ barIndex: idx, progress: 0 });
      cutBarRef.current = idx;
    }
    setViewNonce((v) => v + 1);
  }, [currentTs]);

  // ---------- export ----------
  const exportTrades = useCallback(() => {
    const headers = [
      'id',
      'side',
      'qty',
      'entry_price',
      'exit_price',
      'tp',
      'sl',
      'entry_time_utc',
      'exit_time_utc',
      'points',
      'ticks',
      'gross_pnl',
      'commission',
      'net_pnl',
      'r_multiple',
      'exit_reason',
      'tag',
      'notes',
    ];
    const rows = closedTrades.map((t) =>
      [
        t.id,
        t.side,
        t.qty,
        t.entryPrice,
        t.exitPrice,
        t.tpPrice ?? '',
        t.slPrice ?? '',
        new Date(t.entryTime * 1000).toISOString(),
        new Date(t.exitTime * 1000).toISOString(),
        t.points,
        t.ticks,
        t.grossPnl,
        t.commission,
        t.netPnl,
        t.rMultiple ?? '',
        t.exitReason,
        t.setupTag,
        `"${(t.notes || '').replace(/"/g, '""')}"`,
      ].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${sessionName.replace(/\s+/g, '_')}_trades.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }, [closedTrades, sessionName]);

  // ---------- keyboard ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setReplayActive(true);
        setFollowNonce((v) => v + 1);
        setPlaying((p) => !p);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepForward(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        rewindBars(e.shiftKey ? 10 : 1);
      }
      // eslint-disable-next-line
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stepForward, rewindBars]);

  const startPlaying = useCallback(() => {
    if (replayRef.current.barIndex >= bars1m.length - 1 && replayRef.current.progress >= 1) {
      // rewind to cut for a fresh run
      setReplay({ barIndex: cutBarRef.current, progress: 0 });
      replayRef.current = { barIndex: cutBarRef.current, progress: 0 };
    }
    setReplayActive(true);
    setFollowNonce((v) => v + 1);
    setPlaying((p) => !p);
  }, [bars1m.length]);


  const progressPct = bars1m.length ? ((replay.barIndex + replay.progress) / bars1m.length) * 100 : 0;

  // single chart element, shared by the desktop layout and the phone shell
  const chartEl = (
      <TVChart
        bars1m={bars1m}
        preHistory1h={preHistory1h}
        tf={tf}
        style={style}
        timezone={timezone}
        replayActive={replayActive}
        activeBarIndex={replay.barIndex}
        progress={replay.progress}
        drawings={hideAll ? [] : drawings}
        setDrawings={setDrawings}
        activeTool={activeTool}
        onToolFinished={() => setActiveTool('cursor')}
        position={openPosition}
        workingOrders={workingOrders}
        closedTrades={closedTrades}
        onClosePosition={() => flatten()}
        onModifyPosition={modifyPosition}
        onRemoveBracket={removeBracket}
        onCancelOrder={cancelOrder}
        onMoveOrder={moveOrder}
        onSetOrderQty={setOrderQtyById}
        settings={mobile ? { ...chartSettings, showLegend: false } : chartSettings}
        countdown={countdown}
        livePrice={livePrice}
        viewNonce={viewNonce}
        followNonce={followNonce}
        currentTs={currentTs}
        rangeNonce={rangeNonce}
        rangeSeconds={rangeSeconds}
        magnet={magnet}
        locked={locked}
        onTimezoneClick={() => setTzMenuOpen((v) => !v)}
        onOpenSettings={openSettings}
        onPlaceLimit={(side, price) => placeOrder(side, 'limit', orderQty, snapToTick(price), null, null)}
        onCreateOrderFromDrawing={(d) => {
          const entry = d.entryPrice ?? d.points[0]?.price ?? livePrice ?? 0;
          const qty = orderQty;
          const isLong = (d.tpPrice ?? entry) > entry;
          const sd = isLong ? 'buy' : 'sell';
          if (d.tpPrice !== null && d.tpPrice !== undefined && d.slPrice !== null && d.slPrice !== undefined) {
            const tpTicks = Math.round(Math.abs(d.tpPrice - entry) / NQ_SPEC.tickSize);
            const slTicks = Math.round(Math.abs(entry - d.slPrice) / NQ_SPEC.tickSize);
            placeOrder(
              sd as OrderSide,
              'limit',
              qty,
              snapToTick(entry),
              tpTicks || null,
              slTicks || null
            );
          }
        }}
      />
  );

  if (loading) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-tv-bg text-[#d1d4dc]">
        <div className="grid h-12 w-12 place-items-center rounded-full bg-[#2962ff] text-[14px] font-black text-white">
          NQ
        </div>
        <div className="text-[13px]">Loading NQ1! history…</div>
        <div className="text-[11px] text-tv-muted">Decoding intraday 1-minute bars · IndexedDB</div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-2 bg-tv-bg p-6 text-center text-[#d1d4dc]">
        <div className="text-[14px] font-semibold text-[#f23645]">Could not load market data</div>
        <div className="max-w-md text-[12px] text-tv-muted">{loadError}</div>
      </div>
    );
  }

  if (mobile) {
    return (
      <div
        className="relative flex w-full flex-col overflow-hidden overscroll-none bg-[#000000] font-sans text-[#d1d4dc]"
        style={{ height: '100dvh', maxHeight: '100dvh' }}
      >
        <div className="relative flex min-h-0 w-full flex-1 flex-col overflow-hidden pb-[calc(64px+env(safe-area-inset-bottom))]">
          {chartEl}

          {/* toasts */}
          <div className="pointer-events-none absolute left-1/2 top-[104px] z-30 flex w-[88%] -translate-x-1/2 flex-col gap-1">
            {toasts.map((t) => (
              <div
                key={t.id}
                className="flex items-center gap-2 rounded-lg border border-[#2a2e39] bg-[#1e222d]/97 px-2.5 py-2 text-[11px] shadow-xl"
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    background: t.pnl === undefined ? '#2962ff' : t.pnl >= 0 ? '#089981' : '#f23645',
                  }}
                />
                <span className="flex-1 text-[#d1d4dc]">{t.text}</span>
              </div>
            ))}
          </div>
        </div>

        <MobileUI
          objectCount={drawings.length + workingOrders.length + (openPosition ? 1 : 0)}
          livePrice={livePrice}
          qty={orderQty}
          onQty={setOrderQty}
          onMarket={(side) => placeOrder(side, 'market', orderQty, null, null, null)}
          position={openPosition}
          workingOrders={workingOrders}
          closedTrades={closedTrades}
          balance={balance}
          equity={equity}
          unrealized={panel.unrealized}
          onCancelOrder={cancelOrder}
          onFlatten={flatten}
          tf={tf}
          onTf={setTf}
          style={style}
          onStyle={setStyle}
          activeTool={activeTool}
          onTool={setActiveTool}
          magnet={magnet}
          onToggleMagnet={() => setMagnet((v) => !v)}
          locked={locked}
          onToggleLock={() => setLocked((v) => !v)}
          hideAll={hideAll}
          onToggleHideAll={() => setHideAll((v) => !v)}
          onClearDrawings={() => setDrawingsState([])}
          replayActive={replayActive}
          playing={playing}
          speed={speed}
          onSpeed={setSpeed}
          countdown={countdown}
          onToggleReplay={() => {
            setPlaying(false);
            setReplayActive((v) => !v);
          }}
          onPlayPause={startPlaying}
          onStep={(n) => stepForward(n)}
          onRewind={(n) => rewindBars(n)}
          onJumpToCut={() => {
            setPlaying(false);
            setReplay({ barIndex: cutBarRef.current, progress: 0 });
            replayRef.current = { barIndex: cutBarRef.current, progress: 0 };
            setViewNonce((v) => v + 1);
          }}
          onJumpToEnd={() => {
            setPlaying(false);
            stepForward(10);
          }}
          onOpenSettings={() => openSettings('appearance')}
          onOpenGoToDate={() => setGoToOpen(true)}
          onOpenImport={() => setDataOpen(true)}
          onResetView={() => setViewNonce((v) => v + 1)}
        />

        <GoToDateModal
          open={goToOpen}
          onClose={() => setGoToOpen(false)}
          onJump={(ts) => jumpToTs(ts, true)}
          minTs={bars1m[0]?.time ?? 0}
          maxTs={bars1m[bars1m.length - 1]?.time ?? 0}
          currentTs={currentTs}
          timezone={timezone}
          totalBars={bars1m.length}
        />

        <SettingsDialog
          open={settingsOpen}
          settings={chartSettings}
          initialTab={settingsTab}
          tabSignal={settingsTabSignal}
          onClose={() => setSettingsOpen(false)}
          onApply={(next) => setChartSettings(next)}
        />

        <DataModal
          open={dataOpen}
          onClose={() => setDataOpen(false)}
          datasets={datasets}
          onImport={handleImport}
          onDeleteDataset={removeDataset}
          bundledBars={bundled.bars}
          bundledFrom={bundled.from}
          bundledTo={bundled.to}
          busy={importBusy}
          timezone={timezone}
        />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-tv-bg font-sans text-[#d1d4dc]">
      <TopToolbar
        tf={tf}
        onTf={setTf}
        style={style}
        onStyle={setStyle}
        timezone={timezone}
        onTimezone={setTimezone}
        onOpenGoToDate={() => setGoToOpen(true)}
        onOpenImport={() => setDataOpen(true)}
        onOpenSessions={() => {
          setBottomOpen(true);
          setBottomTabHint((v) => v + 1);
        }}
        onResetView={() => setViewNonce((v) => v + 1)}
        showVolume={chartSettings.showVolume}
        onToggleVolume={() =>
          setChartSettings((s) => ({ ...s, showVolume: !s.showVolume }))
        }
        onOpenSettings={() => openSettings('appearance')}
        sessions={sessions}
        activeSessionId={sessionId}
        onSelectSession={loadSessionById}
        lastPrice={panel.price}
        barChange={panel.change}
        importBusy={importBusy}
        rangeSeconds={rangeSeconds}
        onRange={(sec) => {
          setRangeSeconds(sec);
          setRangeNonce((v) => v + 1);
        }}
      />

      <div className="flex min-h-0 flex-1">
        <DrawingSidebar
          activeTool={activeTool}
          onTool={setActiveTool}
          onClearAll={() => setDrawingsState([])}
          magnet={magnet}
          onToggleMagnet={() => setMagnet((v) => !v)}
          locked={locked}
          onToggleLock={() => setLocked((v) => !v)}
          hideAll={hideAll}
          onToggleHideAll={() => setHideAll((v) => !v)}
        />

        <div className="relative flex min-w-0 flex-1 flex-col">
          {chartEl}


          {/* timezone picker (bottom-right, TradingView style) */}
          {tzMenuOpen && (
            <>
              <div className="absolute inset-0 z-20" onClick={() => setTzMenuOpen(false)} />
              <div className="absolute bottom-9 right-[80px] z-30 max-h-72 w-52 overflow-auto rounded-md border border-tv-border bg-[#1e222d] py-1 shadow-2xl">
                <div className="px-3 py-1 text-[9px] uppercase tracking-wide text-tv-muted">Timezone</div>
                {TIMEZONES.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      setTimezone(t.id);
                      setTzMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-[12px] hover:bg-[#2a2e39] ${
                      timezone === t.id ? 'text-white' : 'text-[#b2b5be]'
                    }`}
                  >
                    {t.label}
                    <span className="text-[10px] text-tv-muted">{t.short}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {/* toasts */}
          <div className="pointer-events-none absolute left-1/2 top-14 z-30 flex w-[380px] -translate-x-1/2 flex-col gap-1">
            {toasts.map((t) => (
              <div
                key={t.id}
                className="flex items-center gap-2 rounded border border-[#2a2e39] bg-[#1e222d]/97 px-2.5 py-1.5 text-[11px] shadow-xl"
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    background: t.pnl === undefined ? '#2962ff' : t.pnl >= 0 ? '#089981' : '#f23645',
                  }}
                />
                <span className="flex-1 text-[#d1d4dc]">{t.text}</span>
              </div>
            ))}
          </div>
        </div>

        <Resizer
          axis="x"
          title="Drag to resize the trading panel"
          onMove={(clientX) =>
            setOrderPanelW(Math.max(0, Math.min(orderPanelMax(), window.innerWidth - clientX)))
          }
        />
        {orderPanelW > 0 && (
        <OrderPanel
          width={orderPanelW}
          lastPrice={panel.price ?? livePrice}
          position={openPosition}
          workingOrders={workingOrders}
          balance={balance}
          startingBalance={startingBalance}
          unrealized={panel.unrealized}
          dailyPnl={panel.daily}
          onPlaceOrder={placeOrder}
          onFlatten={flatten}
          onModifyPosition={modifyPosition}
          onCancelOrder={cancelOrder}
          defaultQty={orderQty}
          onQtyChange={setOrderQty}
          disabled={!replayActive}
        />
        )}
      </div>

      <Resizer
        axis="y"
        title="Drag to resize the bottom panel"
        onMove={(clientY) =>
          setBottomPanelH(Math.max(0, Math.min(bottomPanelMax(), window.innerHeight - clientY)))
        }
      />
      {bottomPanelH > 0 && (
      <BottomPanel
        height={bottomPanelH}
        open={bottomOpen}
        onToggle={() => setBottomOpen((v) => !v)}
        position={openPosition}
        unrealized={panel.unrealized}
        livePrice={panel.price}
        workingOrders={workingOrders}
        onCancelOrder={cancelOrder}
        closedTrades={closedTrades}
        balance={balance}
        startingBalance={startingBalance}
        commissionPerSide={COMMISSION_PER_SIDE}
        onUpdateTrade={updateTrade}
        onFlatten={flatten}
        sessions={sessions}
        activeSessionId={sessionId}
        onLoadSession={loadSessionById}
        onNewSession={createSession}
        onDeleteSession={removeSession}
        onRenameSession={renameSession}
        onDuplicateSession={duplicateSession}
        onExportTrades={exportTrades}
        onJumpToTrade={(t) => jumpToTs(t.exitTime, true)}
        tabSignal={bottomTabHint}
      />
      )}
          <ReplayBar
            playing={playing}
            onPlayPause={startPlaying}
            onStep={() => stepForward(1)}
            onRewind={rewindBars}
            onJumpToCut={() => {
              setPlaying(false);
              setReplay({ barIndex: cutBarRef.current, progress: 0 });
              replayRef.current = { barIndex: cutBarRef.current, progress: 0 };
              setViewNonce((v) => v + 1);
            }}
            onJumpToEnd={() => {
              setPlaying(false);
              stepForward(10);
            }}
            speed={speed}
            onSpeed={setSpeed}
            time={currentTs}
            timezone={timezone}
            countdown={countdown}
            active={replayActive}
            onToggleActive={() => {
              setPlaying(false);
              setReplayActive((v) => !v);
            }}
            progressPct={progressPct}
            defaultBottom={bottomPanelH + 14}
          />


      <GoToDateModal
        open={goToOpen}
        onClose={() => setGoToOpen(false)}
        onJump={(ts) => jumpToTs(ts, true)}
       	minTs={bars1m[0]?.time ?? 0}
        maxTs={bars1m[bars1m.length - 1]?.time ?? 0}
        currentTs={currentTs}
        timezone={timezone}
        totalBars={bars1m.length}
      />

      <SettingsDialog
        open={settingsOpen}
        settings={chartSettings}
        initialTab={settingsTab}
        tabSignal={settingsTabSignal}
        onClose={() => setSettingsOpen(false)}
        onApply={(next) => setChartSettings(next)}
      />

      <DataModal
        open={dataOpen}
        onClose={() => setDataOpen(false)}
        datasets={datasets}
        onImport={handleImport}
        onDeleteDataset={removeDataset}
        bundledBars={bundled.bars}
        bundledFrom={bundled.from}
        bundledTo={bundled.to}
        busy={importBusy}
        timezone={timezone}
      />
    </div>
  );
}
