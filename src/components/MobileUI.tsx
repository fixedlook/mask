import React, { useState } from 'react';
import {
  Activity,
  BarChart2,
  CalendarDays,
  CandlestickChart,
  ChevronDown,
  Database,
  Eye,
  LineChart,
  Lock,
  Magnet,
  MoreHorizontal,
  Pause,
  Pencil,
  Pipette,
  Play,
  RotateCcw,
  Settings,
  SkipBack,
  SkipForward,
  Timer,
  TrendingUp,
  Trash2,
  Undo2,
  X,
  Zap,
} from 'lucide-react';
import {
  ChartStyle,
  ClosedTrade,
  DrawingToolType,
  OpenPosition,
  OrderSide,
  Timeframe,
  WorkingOrder,
  formatNQPrice,
  formatUSD,
} from '../types';
import { ICONS } from './DrawingSidebar';

export interface MobileUIProps {
  objectCount: number;
  livePrice: number | null;
  qty: number;
  onQty: (q: number) => void;
  onMarket: (side: OrderSide) => void;

  position: OpenPosition | null;
  workingOrders: WorkingOrder[];
  closedTrades: ClosedTrade[];
  balance: number;
  equity: number;
  unrealized: number;
  onCancelOrder: (id: string) => void;
  onFlatten: () => void;

  tf: Timeframe;
  onTf: (tf: Timeframe) => void;
  style: ChartStyle;
  onStyle: (s: ChartStyle) => void;

  activeTool: DrawingToolType;
  onTool: (t: DrawingToolType) => void;
  magnet: boolean;
  onToggleMagnet: () => void;
  locked: boolean;
  onToggleLock: () => void;
  hideAll: boolean;
  onToggleHideAll: () => void;
  onClearDrawings: () => void;

  replayActive: boolean;
  playing: boolean;
  speed: number;
  onSpeed: (s: number) => void;
  countdown: number;
  onToggleReplay: () => void;
  onPlayPause: () => void;
  onStep: (n: number) => void;
  onRewind: (n: number) => void;
  onJumpToCut: () => void;
  onJumpToEnd: () => void;

  onOpenSettings: () => void;
  onOpenGoToDate: () => void;
  onOpenImport: () => void;
  onResetView: () => void;
}

const TIMEFRAMES: Timeframe[] = ['1m', '3m', '5m', '15m', '30m', '1h', '4h', '1D'];
const SPEEDS = [0.5, 1, 2, 5, 10];
const STYLES: { id: ChartStyle; label: string; icon: React.ReactNode }[] = [
  { id: 'candles', label: 'Candles', icon: <CandlestickChart size={20} /> },
  { id: 'hollow', label: 'Hollow', icon: <BarChart2 size={20} /> },
  { id: 'bars', label: 'Bars', icon: <BarChart2 size={20} /> },
  { id: 'line', label: 'Line', icon: <LineChart size={20} /> },
  { id: 'area', label: 'Area', icon: <Activity size={20} /> },
];
const QTY_STEPS = [1, 2, 3, 5, 10, 20, 50];

const CARD =
  'flex flex-col items-center justify-center gap-2 rounded-xl bg-[#2a2e39] px-2 py-3.5 text-[11.5px] leading-tight text-[#d1d4dc] active:bg-[#363a45] transition-colors';
const CARD_ON = 'ring-1 ring-[#2962ff] bg-[#2f3646]';

function price(p: number | null) {
  return p === null ? '—' : formatNQPrice(p);
}

function clock(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  return `00:${String(s).padStart(2, '0')}`;
}

/* ---------------------------------------------------------------- sheet --- */

function Sheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end" onClick={onClose}>
      <div className="absolute inset-0 bg-black/55" />
      <div
        className="sheet-in relative flex max-h-[90vh] flex-col overflow-hidden rounded-t-[18px] bg-[#1c1e24] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_40px_rgba(0,0,0,0.6)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2">
          <span className="h-[4px] w-9 rounded-full bg-[#3d414c]" />
        </div>
        <div className="relative flex items-center justify-center px-4 py-2.5">
          <span className="text-[16px] font-semibold text-white">{title}</span>
          <button
            onClick={onClose}
            aria-label="Close"
            className="absolute right-3 grid h-9 w-9 place-items-center rounded-full bg-[#2a2e39] text-[#d1d4dc] active:bg-[#363a45]"
          >
            <X size={18} strokeWidth={1.8} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-3 pb-7 pt-1">{children}</div>
      </div>
    </div>
  );
}

const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <div className="mb-2 mt-4 px-1 text-[12px] text-[#787b86] first:mt-0">{children}</div>
);

/* ----------------------------------------------------------------- main --- */

export default function MobileUI(props: MobileUIProps) {
  const [sheet, setSheet] = useState<null | 'hub' | 'drawings' | 'paper' | 'replay' | 'tf' | 'type'>(
    null
  );
  const [chrome, setChrome] = useState(true);
  const close = () => setSheet(null);

  const {
    objectCount,
    livePrice,
    qty,
    onQty,
    onMarket,
    position,
    onFlatten,
    workingOrders,
    closedTrades,
    balance,
    equity,
    unrealized,
    tf,
    onTf,
    style,
    onStyle,
    activeTool,
    onTool,
    magnet,
    onToggleMagnet,
    locked,
    onToggleLock,
    hideAll,
    onToggleHideAll,
    onClearDrawings,
    playing,
    speed,
    onSpeed,
    countdown,
    onPlayPause,
    onStep,
    onRewind,
    onJumpToCut,
    onJumpToEnd,
    replayActive,
    onToggleReplay,
  } = props;

  const cycleQty = () => {
    const i = QTY_STEPS.indexOf(qty);
    onQty(QTY_STEPS[(i + 1) % QTY_STEPS.length] ?? 1);
  };

  const roundBtn =
    'grid place-items-center rounded-full bg-[#1d2029]/95 text-[#d1d4dc] border border-[#2a2e39] backdrop-blur-sm active:bg-[#2a2e39]';

  return (
    <>
      {/* ---------- floating chart chrome ---------- */}
      {chrome && (
        <div className="pointer-events-none absolute inset-0 z-20">
          {/* paper-trading bar */}
          <div className="pointer-events-auto absolute inset-x-3 top-[max(8px,env(safe-area-inset-top))] flex h-[46px] items-center gap-1 rounded-full border border-[#2a2e39] bg-[#1d2029]/95 p-1 shadow-[0_4px_18px_rgba(0,0,0,0.55)] backdrop-blur-sm">
            <button
              onClick={() => onMarket('sell')}
              disabled={livePrice === null}
              className="h-[38px] flex-1 rounded-full bg-[#f23645] text-[15px] font-semibold tabular-nums text-white active:bg-[#d72b3a] disabled:opacity-50"
            >
              {livePrice === null ? 'SELL' : price(livePrice - 0.25)}
            </button>
            <button
              onClick={cycleQty}
              className="flex h-[38px] w-[62px] flex-col items-center justify-center rounded-full text-[#d1d4dc] active:bg-[#2a2e39]"
            >
              <span className="text-[15px] font-semibold leading-none tabular-nums">{qty}</span>
              <span className="mt-[3px] text-[8.5px] uppercase tracking-wider text-[#787b86]">qty</span>
            </button>
            <button
              onClick={() => onMarket('buy')}
              disabled={livePrice === null}
              className="h-[38px] flex-1 rounded-full bg-[#2962ff] text-[15px] font-semibold tabular-nums text-white active:bg-[#1e53e5] disabled:opacity-50"
            >
              {livePrice === null ? 'BUY' : price(livePrice + 0.25)}
            </button>
          </div>

          {/* object count / hub */}
          <button
            onClick={() => setSheet('hub')}
            className="pointer-events-auto absolute left-3 top-[64px] flex h-8 items-center gap-1 rounded-[6px] border border-[#2a2e39] bg-[#1d2029]/90 px-2 text-[12px] text-[#d1d4dc] backdrop-blur-sm active:bg-[#2a2e39]"
          >
            <ChevronDown size={14} strokeWidth={2} />
            <span className="tabular-nums">{objectCount}</span>
          </button>

          {/* hide chrome */}
          <button
            onClick={() => setChrome(false)}
            aria-label="Hide controls"
            className={`pointer-events-auto absolute right-3 top-[64px] h-8 w-8 ${roundBtn}`}
          >
            <ChevronDown size={16} strokeWidth={2} />
          </button>

          {/* replay strip */}
          <div className="absolute inset-x-3 bottom-[96px] flex items-center justify-between">
            <button
              onClick={() => onRewind(1)}
              aria-label="Step back"
              className={`pointer-events-auto h-11 w-11 ${roundBtn} shadow-[0_4px_14px_rgba(0,0,0,0.5)]`}
            >
              <Undo2 size={19} strokeWidth={1.7} />
            </button>

            <div className="pointer-events-auto flex h-11 items-center gap-0.5 rounded-full border border-[#2a2e39] bg-[#1d2029]/95 pl-0.5 pr-2.5 shadow-[0_4px_14px_rgba(0,0,0,0.5)] backdrop-blur-sm">
              <button
                onClick={onPlayPause}
                aria-label={playing ? 'Pause' : 'Play'}
                className="grid h-[38px] w-[38px] place-items-center rounded-full bg-[#7b61ff]/15 text-[#b39cff] active:bg-[#7b61ff]/30"
              >
                {playing ? (
                  <Pause size={17} fill="currentColor" strokeWidth={0} />
                ) : (
                  <Zap size={18} fill="currentColor" strokeWidth={0} />
                )}
              </button>
              <button
                onClick={() => setSheet('replay')}
                className="flex h-[38px] items-center gap-1.5 px-1.5 text-[12px] tabular-nums text-[#d1d4dc]"
              >
                <span className="font-semibold">{speed}×</span>
                <span className="text-[#787b86]">{clock(countdown)}</span>
              </button>
            </div>

            <button
              onClick={() => onStep(1)}
              aria-label="Step forward"
              className={`pointer-events-auto h-11 w-11 ${roundBtn} shadow-[0_4px_14px_rgba(0,0,0,0.5)]`}
            >
              <SkipForward size={18} strokeWidth={1.7} />
            </button>
          </div>

          {/* bottom bar */}
          <div
            className="pointer-events-auto absolute inset-x-0 bottom-0 flex items-center gap-2 bg-[#0b0d12]/95 px-2 pb-[max(6px,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-sm"
            style={{ borderTop: '1px solid #191c24' }}
          >
            <div className="flex h-[48px] flex-1 items-center gap-2 rounded-full border border-[#2a2e39] bg-[#1d2029] px-1.5">
              <button
                onClick={() => setSheet('paper')}
                className="flex items-center gap-2 rounded-full active:opacity-70"
              >
                <span className="grid h-[34px] w-[34px] place-items-center rounded-full bg-[#2962ff] text-[11px] font-bold text-white">
                  {Math.round(balance / 1000)}k
                </span>
                <span className="truncate text-[14px] font-semibold text-[#d1d4dc]">NQ1!</span>
              </button>
              <button
                onClick={() => setSheet('tf')}
                className="ml-auto mr-1 rounded-[6px] px-2 py-1 text-[13px] font-semibold uppercase text-[#b2b5be] active:bg-[#363a45]"
              >
                {tf}
              </button>
            </div>

            <div className="flex h-[48px] flex-none items-center gap-0.5 rounded-full border border-[#2a2e39] bg-[#1d2029] px-1">
              <button
                onClick={() => setSheet('drawings')}
                className="grid h-[35px] w-[35px] place-items-center rounded-full text-[#b2b5be] active:bg-[#363a45]"
                aria-label="Drawings"
              >
                <Pencil size={18} strokeWidth={1.6} />
              </button>
              <button
                onClick={onToggleMagnet}
                className={`grid h-[35px] w-[35px] place-items-center rounded-full active:bg-[#363a45] ${
                  magnet ? 'text-[#2962ff]' : 'text-[#b2b5be]'
                }`}
                aria-label="Magnet"
              >
                <Pipette size={18} strokeWidth={1.6} />
              </button>
              <button
                onClick={() => setSheet('hub')}
                className="grid h-[35px] w-[35px] place-items-center rounded-full text-[#b2b5be] active:bg-[#363a45]"
                aria-label="Menu"
              >
                <MoreHorizontal size={18} strokeWidth={1.8} />
              </button>
            </div>
          </div>
        </div>
      )}

      {!chrome && (
        <button
          onClick={() => setChrome(true)}
          className="absolute bottom-[max(18px,env(safe-area-inset-bottom))] right-3 z-20 grid h-10 w-10 place-items-center rounded-full border border-[#2a2e39] bg-[#1d2029]/90 text-[#d1d4dc]"
          aria-label="Show controls"
        >
          <ChevronDown size={18} className="rotate-180" strokeWidth={2} />
        </button>
      )}

      {/* ------------------------------- sheets ------------------------------- */}

      <Sheet open={sheet === 'drawings'} title="Drawings" onClose={close}>
        <SectionLabel>Trend tools</SectionLabel>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['hline', 'Horizontal'],
              ['trendline', 'Trend line'],
              ['vline', 'Vertical'],
              ['ray', 'Ray'],
              ['hray', 'H. ray'],
              ['crosshair', 'Cross'],
            ] as [DrawingToolType, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                onTool(activeTool === id ? 'cursor' : id);
                close();
              }}
              className={`${CARD} ${activeTool === id ? CARD_ON : ''}`}
            >
              <span className="text-[#d1d4dc]">{ICONS[id]}</span>
              {label}
            </button>
          ))}
        </div>

        <SectionLabel>Shapes &amp; forecast</SectionLabel>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['rectangle', 'Rectangle'],
              ['fib', 'Fib'],
              ['measure', 'Measure'],
              ['brush', 'Brush'],
              ['long_pos', 'Long pos.'],
              ['short_pos', 'Short pos.'],
              ['text', 'Text'],
              ['path', 'Path'],
            ] as [DrawingToolType, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                onTool(activeTool === id ? 'cursor' : id);
                close();
              }}
              className={`${CARD} ${activeTool === id ? CARD_ON : ''}`}
            >
              <span className="text-[#d1d4dc]">{ICONS[id]}</span>
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#2a2e39] px-3 py-2">
          {[
            { on: !hideAll, icon: <Eye size={18} strokeWidth={1.6} />, label: 'Show', fn: onToggleHideAll },
            { on: magnet, icon: <Magnet size={17} strokeWidth={1.6} />, label: 'Magnet', fn: onToggleMagnet },
            { on: locked, icon: <Lock size={17} strokeWidth={1.6} />, label: 'Lock', fn: onToggleLock },
          ].map((b) => (
            <button
              key={b.label}
              onClick={b.fn}
              className={`flex flex-1 flex-col items-center gap-1 rounded-lg py-2 text-[11px] ${
                b.on ? 'text-white' : 'text-[#787b86]'
              }`}
            >
              {b.icon}
              {b.label}
            </button>
          ))}
          <button
            onClick={onClearDrawings}
            className="flex flex-1 flex-col items-center gap-1 rounded-lg py-2 text-[11px] text-[#f23645]"
          >
            <Trash2 size={17} strokeWidth={1.6} />
            Clear
          </button>
        </div>
      </Sheet>

      <Sheet open={sheet === 'hub'} title="Analysis hub" onClose={close}>
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => {
              close();
              props.onOpenSettings();
            }}
            className={CARD}
          >
            <Settings size={20} strokeWidth={1.5} />
            Chart settings
          </button>
          <button onClick={() => setSheet('type')} className={CARD}>
            <CandlestickChart size={20} strokeWidth={1.5} />
            Chart type
          </button>
          <button onClick={() => setSheet('tf')} className={CARD}>
            <Timer size={20} strokeWidth={1.5} />
            {tf} interval
          </button>
        </div>

        <button
          onClick={() => setSheet('paper')}
          className="mt-3 flex w-full flex-col items-center gap-1.5 rounded-xl bg-[#2a2e39] px-3 py-4 active:bg-[#363a45]"
        >
          <span className="grid h-8 w-8 place-items-center rounded-md bg-[#0b0d12] text-[13px] font-bold text-white">
            TV
          </span>
          <span className="flex items-center gap-1.5 text-[13px] font-semibold text-white">
            <TrendingUp size={14} /> Paper Trading
          </span>
          <span className="text-[11px] text-[#787b86]">
            {position ? `${position.side} ${position.qty} @ ${price(position.avgEntry)}` : 'No open position'} ·{' '}
            {workingOrders.length} working
          </span>
        </button>

        <SectionLabel>Tools</SectionLabel>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setSheet('drawings')} className={CARD}>
            <Pencil size={20} strokeWidth={1.5} />
            Drawings
          </button>
          <button onClick={() => setSheet('replay')} className={CARD}>
            <RotateCcw size={20} strokeWidth={1.5} />
            Bar replay
          </button>
          <button
            onClick={() => {
              close();
              props.onOpenGoToDate();
            }}
            className={CARD}
          >
            <CalendarDays size={20} strokeWidth={1.5} />
            Go to date
          </button>
          <button
            onClick={() => {
              close();
              props.onOpenImport();
            }}
            className={CARD}
          >
            <Database size={20} strokeWidth={1.5} />
            Import data
          </button>
          <button
            onClick={() => {
              close();
              props.onResetView();
            }}
            className={CARD}
          >
            <Activity size={20} strokeWidth={1.5} />
            Reset view
          </button>
          <button
            onClick={() => {
              close();
              onToggleReplay();
            }}
            className={`${CARD} ${replayActive ? 'text-white' : ''}`}
          >
            <ChevronDown size={20} strokeWidth={1.5} className={replayActive ? 'text-[#7b61ff]' : ''} />
            Replay mode
          </button>
        </div>

        <SectionLabel>Account</SectionLabel>
        <div className="rounded-xl bg-[#2a2e39] px-3 py-2.5 text-[12px]">
          <Row label="Balance" value={formatUSD(balance)} />
          <Row label="Equity" value={formatUSD(equity)} />
          <Row
            label="Unrealized"
            value={formatUSD(unrealized, true)}
            tone={unrealized >= 0 ? 'up' : 'down'}
          />
        </div>
      </Sheet>

      <Sheet open={sheet === 'paper'} title="Paper Trading" onClose={close}>
        <div className="rounded-xl bg-[#2a2e39] px-3 py-2.5 text-[12px]">
          <Row label="Balance" value={formatUSD(balance)} />
          <Row label="Equity" value={formatUSD(equity)} />
          <Row label="Unrealized" value={formatUSD(unrealized, true)} tone={unrealized >= 0 ? 'up' : 'down'} />
          <Row label="Last price" value={price(livePrice)} />
        </div>

        <SectionLabel>Position</SectionLabel>
        {position ? (
          <div className="rounded-xl bg-[#2a2e39] p-3">
            <div className="flex items-center gap-2">
              <span
                className="rounded-[4px] px-1.5 py-0.5 text-[10px] font-bold uppercase text-white"
                style={{ background: position.side === 'long' ? '#2962ff' : '#f23645' }}
              >
                {position.side}
              </span>
              <span className="text-[13px] font-semibold text-white tabular-nums">
                {position.qty} @ {price(position.avgEntry)}
              </span>
              <span
                className="ml-auto text-[13px] font-semibold tabular-nums"
                style={{ color: unrealized >= 0 ? '#089981' : '#f23645' }}
              >
                {formatUSD(unrealized, true)}
              </span>
            </div>
            <div className="mt-1.5 flex gap-3 text-[11px] text-[#787b86] tabular-nums">
              <span>TP {price(position.tp)}</span>
              <span>SL {price(position.sl)}</span>
            </div>
            <button
              onClick={onFlatten}
              className="mt-2.5 w-full rounded-lg bg-[#f23645]/15 py-2 text-[12px] font-semibold text-[#f23645] active:bg-[#f23645]/25"
            >
              Close position
            </button>
          </div>
        ) : (
          <div className="rounded-xl bg-[#2a2e39]/60 px-3 py-3 text-[12px] text-[#787b86]">
            Flat — use the red / blue buttons on the chart to trade.
          </div>
        )}

        <SectionLabel>Working orders ({workingOrders.length})</SectionLabel>
        {workingOrders.length === 0 ? (
          <div className="rounded-xl bg-[#2a2e39]/60 px-3 py-3 text-[12px] text-[#787b86]">No working orders.</div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {workingOrders.map((o) => (
              <div key={o.id} className="flex items-center gap-2 rounded-xl bg-[#2a2e39] px-3 py-2.5">
                <span
                  className="rounded-[4px] px-1.5 py-0.5 text-[10px] font-bold uppercase text-white"
                  style={{ background: o.side === 'buy' ? '#2962ff' : '#f23645' }}
                >
                  {o.side}
                </span>
                <span className="text-[12px] text-[#b2b5be] tabular-nums">
                  {o.type} {price(o.price)} · {o.qty}
                </span>
                <button
                  onClick={() => props.onCancelOrder(o.id)}
                  className="ml-auto grid h-7 w-7 place-items-center rounded-full bg-[#363a45] text-[#d1d4dc] active:bg-[#43485a]"
                  aria-label="Cancel order"
                >
                  <X size={13} strokeWidth={2.4} />
                </button>
              </div>
            ))}
          </div>
        )}

        <SectionLabel>Recent trades</SectionLabel>
        {closedTrades.length === 0 ? (
          <div className="rounded-xl bg-[#2a2e39]/60 px-3 py-3 text-[12px] text-[#787b86]">No closed trades yet.</div>
        ) : (
          <div className="flex flex-col gap-1">
            {closedTrades.slice(-6).reverse().map((t) => (
              <div key={t.id} className="flex items-center gap-2 rounded-lg bg-[#23262f] px-3 py-2 text-[11.5px]">
                <span className="text-[#787b86]">{t.side}</span>
                <span className="tabular-nums text-[#b2b5be]">
                  {price(t.entryPrice)} → {price(t.exitPrice)}
                </span>
                <span className="ml-auto text-[#787b86]">{t.exitReason}</span>
                <span
                  className="w-[74px] text-right font-semibold tabular-nums"
                  style={{ color: t.netPnl >= 0 ? '#089981' : '#f23645' }}
                >
                  {formatUSD(t.netPnl, true)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Sheet>

      <Sheet open={sheet === 'replay'} title="Bar replay" onClose={close}>
        <div className="flex items-center justify-center gap-3 py-2">
          <button
            onClick={() => onRewind(1)}
            className="grid h-12 w-12 place-items-center rounded-full bg-[#2a2e39] text-white active:bg-[#363a45]"
          >
            <SkipBack size={20} />
          </button>
          <button
            onClick={onPlayPause}
            className="grid h-16 w-16 place-items-center rounded-full bg-[#7b61ff] text-white active:bg-[#6b4ff0]"
          >
            {playing ? <Pause size={24} fill="currentColor" strokeWidth={0} /> : <Play size={24} fill="currentColor" strokeWidth={0} />}
          </button>
          <button
            onClick={() => onStep(1)}
            className="grid h-12 w-12 place-items-center rounded-full bg-[#2a2e39] text-white active:bg-[#363a45]"
          >
            <SkipForward size={20} />
          </button>
        </div>

        <SectionLabel>Speed</SectionLabel>
        <div className="flex gap-1.5">
          {SPEEDS.map((s) => (
            <button
              key={s}
              onClick={() => onSpeed(s)}
              className={`flex-1 rounded-lg py-2 text-[12px] tabular-nums ${
                speed === s ? 'bg-[#2962ff] text-white' : 'bg-[#2a2e39] text-[#b2b5be]'
              }`}
            >
              {s}×
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={onJumpToCut} className={CARD}>
            Jump to start
          </button>
          <button onClick={onJumpToEnd} className={CARD}>
            Jump to now
          </button>
        </div>

        <div className="mt-3 rounded-xl bg-[#2a2e39] px-3 py-2.5 text-[12px]">
          <Row label="Replay mode" value={replayActive ? 'On' : 'Off'} tone={replayActive ? 'up' : undefined} />
          <Row label="Bar closes in" value={clock(countdown)} />
        </div>
        <button
          onClick={() => {
            onToggleReplay();
            close();
          }}
          className="mt-3 w-full rounded-xl bg-[#2a2e39] py-3 text-[13px] font-semibold text-[#d1d4dc] active:bg-[#363a45]"
        >
          {replayActive ? 'Exit replay' : 'Enter replay'}
        </button>
      </Sheet>

      <Sheet open={sheet === 'tf'} title="Interval" onClose={close}>
        <div className="grid grid-cols-4 gap-2">
          {TIMEFRAMES.map((t) => (
            <button
              key={t}
              onClick={() => {
                onTf(t);
                close();
              }}
              className={`rounded-xl py-3 text-[13px] font-semibold uppercase ${
                tf === t ? 'bg-[#2962ff] text-white' : 'bg-[#2a2e39] text-[#d1d4dc]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={sheet === 'type'} title="Chart type" onClose={close}>
        <div className="grid grid-cols-2 gap-2">
          {STYLES.map((s) => (
            <button
              key={s.id}
              onClick={() => {
                onStyle(s.id);
                close();
              }}
              className={`${CARD} ${style === s.id ? CARD_ON : ''}`}
            >
              {s.icon}
              {s.label}
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}

function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'up' | 'down';
}) {
  return (
    <div className="flex items-baseline justify-between py-[3px]">
      <span className="text-[#787b86]">{label}</span>
      <span
        className="font-semibold tabular-nums"
        style={{ color: tone === 'up' ? '#089981' : tone === 'down' ? '#f23645' : '#d1d4dc' }}
      >
        {value}
      </span>
    </div>
  );
}
