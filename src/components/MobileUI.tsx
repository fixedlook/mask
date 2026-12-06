import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart2,
  CalendarDays,
  CandlestickChart,
  ChevronDown,
  ChevronUp,
  Database,
  Eye,
  LineChart,
  Lock,
  Magnet,
  MoreHorizontal,
  Pause,
  Pencil,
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
  /** the chart element, rendered full-bleed inside the rounded card */
  chart: React.ReactNode;
  toasts: { id: number; text: string; pnl?: number }[];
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

/* ------------------------------------------------------------- surfaces --- */

/** TradingView's "liquid glass": white at ~14% over the dark chrome, heavy blur, hairline white edge. */
const GLASS =
  'border border-white/[0.16] bg-white/[0.14] backdrop-blur-2xl shadow-[0_8px_22px_rgba(0,0,0,0.30)]';
const GLASS_BTN = `grid place-items-center rounded-full text-white transition-colors active:bg-white/[0.22] ${GLASS}`;
const CARD =
  'flex min-w-0 flex-col items-center justify-center gap-2 rounded-[14px] border border-white/[0.06] bg-white/[0.055] px-1.5 py-3.5 text-center text-[11px] leading-tight text-[#d7dae2] transition-colors active:bg-white/[0.12]';
const CARD_ON = 'border-[#2962ff]/70 bg-[#2962ff]/20';

/** TV's two-chevron "trade" glyph from the bottom toolbar. */
function TradeGlyph({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      <g transform="rotate(-45 12 12)">
        <polyline points="5.5,8 9.5,12 5.5,16" />
        <polyline points="11,8 15,12 11,16" />
      </g>
    </svg>
  );
}

/** Drag handle: 2 x 3 dots. */
function Dots() {
  // measured off TV mobile: six 2pt dots, 6pt column pitch, 5pt row pitch
  return (
    <svg width={8} height={12} viewBox="0 0 8 12" fill="currentColor">
      {[1, 6, 11].map((cy) => (
        <React.Fragment key={cy}>
          <circle cx={1} cy={cy} r={1} />
          <circle cx={7} cy={cy} r={1} />
        </React.Fragment>
      ))}
      <title>drag</title>
    </svg>
  );
}

/**
 * Price label that shrinks itself until it fits the pill, so a browser that boosts text size
 * (mobile Chrome/Android) can never turn it into "25,817…".
 */
function FitText({
  text,
  className,
  max = 16,
  min = 9,
}: {
  text: string;
  className?: string;
  max?: number;
  min?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    const apply = () => {
      const avail = box.clientWidth - 8;
      if (avail < 24) return;
      let size = max;
      el.style.fontSize = `${size}px`;
      let guard = 0;
      while (size > min && el.offsetWidth > avail && guard++ < 40) {
        size -= 0.5;
        el.style.fontSize = `${size}px`;
      }
    };
    apply();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(apply);
      ro.observe(box);
    }
    return () => ro?.disconnect();
  }, [text, max, min]);

  return (
    <span ref={ref} className={`inline-block whitespace-nowrap ${className || ''}`}>
      {text}
    </span>
  );
}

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
      <div className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" />
      <div
        className="sheet-in relative flex max-h-[88%] w-full flex-col overflow-hidden rounded-t-[22px] border-t border-white/[0.12] bg-[#181b22]/92 pb-[max(10px,env(safe-area-inset-bottom))] backdrop-blur-2xl shadow-[0_-20px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.10)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-none justify-center pt-2">
          <span className="h-[4px] w-9 rounded-full bg-white/25" />
        </div>
        <div className="relative flex flex-none items-center justify-center px-14 py-2.5">
          <span className="truncate text-[15.5px] font-semibold text-white">{title}</span>
          <button
            onClick={onClose}
            aria-label="Close"
            className={`absolute right-2.5 top-1 h-9 w-9 ${GLASS_BTN} !bg-white/[0.10]`}
          >
            <X size={17} strokeWidth={2} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pb-6 pt-1">{children}</div>
      </div>
    </div>
  );
}

const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <div className="mb-2 mt-4 px-1 text-[11.5px] text-[#8a8f9c] first:mt-0">{children}</div>
);

/* ----------------------------------------------------------------- main --- */

export default function MobileUI(props: MobileUIProps) {
  const [sheet, setSheet] = useState<null | 'hub' | 'drawings' | 'paper' | 'replay' | 'tf' | 'type'>(
    null
  );
  const [chrome, setChrome] = useState(true);
  const [trade, setTrade] = useState(true);
  const [tradePos, setTradePos] = useState<{ x: number; y: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);
  const close = () => setSheet(null);

  const startTradeDrag = (e: React.PointerEvent) => {
    const card = cardRef.current;
    const bar = (e.currentTarget as HTMLElement).parentElement;
    if (!card || !bar) return;
    const cr = card.getBoundingClientRect();
    const br = bar.getBoundingClientRect();
    dragRef.current = { dx: e.clientX - br.left, dy: e.clientY - br.top };
    setTradePos({ x: br.left - cr.left, y: br.top - cr.top });
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const moveTradeDrag = (e: React.PointerEvent) => {
    const d = dragRef.current;
    const card = cardRef.current;
    if (!d || !card) return;
    const cr = card.getBoundingClientRect();
    const maxX = 52;
    const maxY = Math.max(0, cr.height - 60);
    setTradePos({
      x: Math.min(Math.max(0, e.clientX - cr.left - d.dx), maxX),
      y: Math.min(Math.max(0, e.clientY - cr.top - d.dy), maxY),
    });
  };
  const endTradeDrag = () => {
    dragRef.current = null;
  };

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

  /** Left arrow: back one bar, entering replay first if it isn't running. */
  const back = () => {
    if (!replayActive) onToggleReplay();
    onRewind(1);
  };

  return (
    <div className="flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden bg-[#1f1f1f]">
      {/* black chart card with rounded bottom corners, exactly like TV mobile */}
      <div ref={cardRef} className="relative flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-b-[14px] bg-black">
        {props.chart}

        {/* ---------- floating chart chrome ---------- */}
        {chrome && (
          <div className="pointer-events-none absolute inset-0 z-20">
            {/* buy / sell bar — measured 1:1 off TV mobile: 44pt tall, 32pt side margins */}
            {trade ? (
              <div
                className="pointer-events-auto absolute flex h-[44px] items-center gap-[4px] rounded-full"
                style={{
                  left: tradePos ? tradePos.x : 23,
                  top: tradePos ? tradePos.y : 'max(8px,env(safe-area-inset-top))',
                  width: 'calc(100% - 48px)',
                  background: 'rgba(255,255,255,0.12)',
                  border: '1px solid rgba(255,255,255,0.16)',
                  WebkitBackdropFilter: 'blur(20px) saturate(160%)',
                  backdropFilter: 'blur(20px) saturate(160%)',
                  boxShadow: '0 12px 28px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.12)',
                }}
              >
                {/* six-dot drag handle */}
                <button
                  onPointerDown={startTradeDrag}
                  onPointerMove={moveTradeDrag}
                  onPointerUp={endTradeDrag}
                  onPointerCancel={endTradeDrag}
                  className="grid h-full w-[20px] flex-none touch-none place-items-center pl-1 text-white/35 active:text-white/70"
                  aria-label="Drag trade bar"
                >
                  <Dots />
                </button>

                <button
                  onClick={() => onMarket('sell')}
                  disabled={livePrice === null}
                  className="flex h-[32px] min-w-0 flex-1 items-center justify-center overflow-hidden rounded-full bg-[#f23645] font-semibold text-white active:bg-[#d72b3a] disabled:opacity-50"
                >
                  <FitText text={livePrice === null ? 'SELL' : price(livePrice - 20.5)} className="tabular-nums" />
                </button>

                <button
                  onClick={cycleQty}
                  aria-label="Edit size"
                  className="flex h-[29px] w-[62px] flex-none flex-col items-center justify-between text-white"
                >
                  <span
                    className="font-semibold leading-none tabular-nums"
                    style={{ fontSize: 'clamp(9px, 2.8vw, 10.5px)', color: 'rgba(255,255,255,0.86)' }}
                  >
                    {livePrice === null ? '—' : '41.00'}
                  </span>
                  <span
                    className="flex w-[62px] items-center justify-center rounded-[9.5px] font-semibold leading-none tabular-nums active:bg-white/30"
                    style={{ height: 19, background: 'rgba(255,255,255,0.19)', fontSize: 'clamp(11px, 3.8vw, 15px)' }}
                  >
                    {qty}
                  </span>
                </button>

                <button
                  onClick={() => onMarket('buy')}
                  disabled={livePrice === null}
                  className="flex h-[32px] min-w-0 flex-1 items-center justify-center overflow-hidden rounded-full bg-[#2962ff] font-semibold text-white active:bg-[#1e53e5] disabled:opacity-50"
                >
                  <FitText text={livePrice === null ? 'BUY' : price(livePrice + 20.5)} className="tabular-nums" />
                </button>

                <button
                  onClick={() => setTrade(false)}
                  aria-label="Hide buy and sell"
                  className="grid h-full w-[44px] flex-none place-items-center text-white active:opacity-60"
                >
                  <svg width="22" height="6" viewBox="0 0 22 6" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <circle cx="3" cy="3" r="2.2" />
                    <circle cx="11.1" cy="3" r="2.2" />
                    <circle cx="19.2" cy="3" r="2.2" />
                  </svg>
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  setTradePos(null);
                  setTrade(true);
                }}
                aria-label="Show buy and sell"
                className={`pointer-events-auto absolute right-3 top-[max(8px,env(safe-area-inset-top))] h-[38px] w-[38px] ${GLASS_BTN}`}
              >
                <TradeGlyph size={19} />
              </button>
            )}

            {/* object counter */}
            <button
              onClick={() => setSheet('hub')}
              className="pointer-events-auto absolute left-2.5 top-[60px] flex h-[26px] items-center gap-1 rounded-[7px] border border-white/[0.18] bg-white/[0.05] px-1.5 text-[13.5px] text-white"
            >
              <ChevronDown size={13} strokeWidth={2.2} />
              <span className="tabular-nums">{objectCount}</span>
            </button>

            {/* forward: chevron at the head of the price column */}
            <button
              onClick={() => onStep(1)}
              aria-label="Step forward"
              className={`pointer-events-auto absolute right-2.5 top-[56px] h-[40px] w-[40px] ${GLASS_BTN}`}
            >
              <ChevronUp size={18} strokeWidth={2.2} />
            </button>

            {/* back: round arrow, bottom-left */}
            <button
              onClick={back}
              aria-label="Step back"
              className={`pointer-events-auto absolute bottom-[92px] left-2.5 h-[46px] w-[46px] ${GLASS_BTN}`}
            >
              <Undo2 size={21} strokeWidth={2} />
            </button>
          </div>
        )}

        {!chrome && (
          <button
            onClick={() => setChrome(true)}
            aria-label="Show controls"
            className={`absolute right-2.5 top-[12px] z-20 h-[38px] w-[38px] ${GLASS_BTN}`}
          >
            <ChevronDown size={18} strokeWidth={2.2} />
          </button>
        )}

        {/* toasts */}
        <div className="pointer-events-none absolute left-1/2 top-[104px] z-30 flex w-[86%] -translate-x-1/2 flex-col gap-1">
          {props.toasts.map((t) => (
            <div
              key={t.id}
              className="flex items-center gap-2 rounded-[12px] border border-white/[0.14] bg-white/[0.12] px-2.5 py-2 text-[11px] text-white shadow-lg backdrop-blur-2xl"
            >
              <span
                className="h-1.5 w-1.5 flex-none rounded-full"
                style={{ background: t.pnl === undefined ? '#2962ff' : t.pnl >= 0 ? '#089981' : '#f23645' }}
              />
              <span className="min-w-0 flex-1 truncate">{t.text}</span>
            </div>
          ))}
        </div>
      </div>

      {/* bottom chrome band (grey, glass pills) */}
      <div className="flex flex-none items-center gap-3 px-[26px] pb-[max(16px,env(safe-area-inset-bottom))] pt-2">
        <div className={`flex h-[48px] min-w-0 flex-1 items-center ${GLASS_BTN.replace('grid place-items-center', 'flex')}`}
             style={{ borderRadius: 999 }}>
          <button
            onClick={() => setSheet('paper')}
            className="flex min-w-0 items-center gap-2.5 rounded-full active:opacity-70"
          >
            <span className="grid h-[48px] w-[48px] flex-none place-items-center rounded-full bg-[#0091ba] text-[13px] font-semibold text-white">
              {Math.round(balance / 1000)}
            </span>
            <span className="truncate text-[17px] font-semibold text-white">NQ1!</span>
          </button>
          <button
            onClick={() => setSheet('tf')}
            className="ml-auto flex-none rounded-full px-2 py-1.5 text-[17px] font-semibold uppercase text-[#dadada] active:bg-white/10"
          >
            {tf}
          </button>
        </div>

        <div className={`flex h-[48px] flex-none items-center px-1.5 ${GLASS_BTN.replace('grid place-items-center', 'flex')}`}
             style={{ borderRadius: 999 }}>
          <button
            onClick={() => setSheet('drawings')}
            className="grid h-[42px] w-[40px] place-items-center rounded-full text-white/85 active:bg-white/10"
            aria-label="Drawings"
          >
            <Pencil size={21} strokeWidth={1.5} />
          </button>
          <button
            onClick={() => {
              setTradePos(null);
              setTrade((v) => !v);
            }}
            className={`grid h-[42px] w-[40px] place-items-center rounded-full active:bg-white/10 ${
              trade ? 'text-white' : 'text-white/45'
            }`}
            aria-label="Buy and sell tools"
          >
            <TradeGlyph size={21} />
          </button>
          <button
            onClick={() => setSheet('hub')}
            className="grid h-[42px] w-[40px] place-items-center rounded-full text-white/85 active:bg-white/10"
            aria-label="Menu"
          >
            <MoreHorizontal size={21} strokeWidth={2} />
          </button>
        </div>
      </div>

      {/* ------------------------------- sheets ------------------------------- */}

      <Sheet open={sheet === 'drawings'} title="Drawings" onClose={close}>
        <SectionLabel>Trend tools</SectionLabel>
        <div className="grid grid-cols-3 gap-1.5">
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
              <span className="text-[#dfe2e9]">{ICONS[id]}</span>
              <span className="w-full truncate">{label}</span>
            </button>
          ))}
        </div>

        <SectionLabel>Shapes &amp; forecast</SectionLabel>
        <div className="grid grid-cols-3 gap-1.5">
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
              <span className="text-[#dfe2e9]">{ICONS[id]}</span>
              <span className="w-full truncate">{label}</span>
            </button>
          ))}
        </div>

        <div className={`mt-4 flex items-center gap-1 rounded-[16px] px-1 py-1 ${GLASS}`}>
          {[
            { on: !hideAll, icon: <Eye size={18} strokeWidth={1.6} />, label: 'Show', fn: onToggleHideAll },
            { on: magnet, icon: <Magnet size={17} strokeWidth={1.6} />, label: 'Magnet', fn: onToggleMagnet },
            { on: locked, icon: <Lock size={17} strokeWidth={1.6} />, label: 'Lock', fn: onToggleLock },
          ].map((b) => (
            <button
              key={b.label}
              onClick={b.fn}
              className={`flex min-w-0 flex-1 flex-col items-center gap-1 rounded-[12px] py-2 text-[10.5px] ${
                b.on ? 'text-white' : 'text-white/40'
              }`}
            >
              {b.icon}
              {b.label}
            </button>
          ))}
          <button
            onClick={onClearDrawings}
            className="flex min-w-0 flex-1 flex-col items-center gap-1 rounded-[12px] py-2 text-[10.5px] text-[#f23645]"
          >
            <Trash2 size={17} strokeWidth={1.6} />
            Clear
          </button>
        </div>
      </Sheet>

      <Sheet open={sheet === 'hub'} title="Analysis hub" onClose={close}>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            onClick={() => {
              close();
              props.onOpenSettings();
            }}
            className={CARD}
          >
            <Settings size={20} strokeWidth={1.5} />
            <span className="w-full break-words">Chart settings</span>
          </button>
          <button onClick={() => setSheet('type')} className={CARD}>
            <CandlestickChart size={20} strokeWidth={1.5} />
            <span className="w-full break-words">Chart type</span>
          </button>
          <button onClick={() => setSheet('tf')} className={CARD}>
            <Timer size={20} strokeWidth={1.5} />
            <span className="w-full break-words">{tf} interval</span>
          </button>
        </div>

        <button
          onClick={() => setSheet('paper')}
          className="mt-2 flex w-full flex-col items-center gap-1.5 rounded-[16px] border border-white/[0.06] bg-white/[0.055] px-3 py-4 active:bg-white/[0.12]"
        >
          <span className="grid h-8 w-8 place-items-center rounded-[8px] bg-[#0b0d12] text-[12px] font-bold text-white">
            TV
          </span>
          <span className="flex items-center gap-1.5 text-[13px] font-semibold text-white">
            <TrendingUp size={14} /> Paper Trading
          </span>
          <span className="max-w-full truncate text-[11px] text-white/45">
            {position ? `${position.side} ${position.qty} @ ${price(position.avgEntry)}` : 'No open position'} ·{' '}
            {workingOrders.length} working
          </span>
        </button>

        <SectionLabel>Tools</SectionLabel>
        <div className="grid grid-cols-2 gap-1.5">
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
              setChrome(false);
            }}
            className={CARD}
          >
            <ChevronDown size={20} strokeWidth={1.5} />
            Hide controls
          </button>
        </div>

        <SectionLabel>Account</SectionLabel>
        <div className="rounded-[16px] border border-white/[0.06] bg-white/[0.055] px-3 py-2.5 text-[12px]">
          <Row label="Balance" value={formatUSD(balance)} />
          <Row label="Equity" value={formatUSD(equity)} />
          <Row label="Unrealized" value={formatUSD(unrealized, true)} tone={unrealized >= 0 ? 'up' : 'down'} />
        </div>
      </Sheet>

      <Sheet open={sheet === 'paper'} title="Paper Trading" onClose={close}>
        <div className="rounded-[16px] border border-white/[0.06] bg-white/[0.055] px-3 py-2.5 text-[12px]">
          <Row label="Balance" value={formatUSD(balance)} />
          <Row label="Equity" value={formatUSD(equity)} />
          <Row label="Unrealized" value={formatUSD(unrealized, true)} tone={unrealized >= 0 ? 'up' : 'down'} />
          <Row label="Last price" value={price(livePrice)} />
        </div>

        <SectionLabel>Position</SectionLabel>
        {position ? (
          <div className="rounded-[16px] border border-white/[0.06] bg-white/[0.055] p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="rounded-[5px] px-1.5 py-0.5 text-[10px] font-bold uppercase text-white"
                style={{ background: position.side === 'long' ? '#2962ff' : '#f23645' }}
              >
                {position.side}
              </span>
              <span className="text-[12.5px] font-semibold text-white tabular-nums">
                {position.qty} @ {price(position.avgEntry)}
              </span>
              <span
                className="ml-auto text-[12.5px] font-semibold tabular-nums"
                style={{ color: unrealized >= 0 ? '#089981' : '#f23645' }}
              >
                {formatUSD(unrealized, true)}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/45 tabular-nums">
              <span>TP {price(position.tp)}</span>
              <span>SL {price(position.sl)}</span>
            </div>
            <button
              onClick={onFlatten}
              className="mt-2.5 w-full rounded-[12px] bg-[#f23645]/15 py-2 text-[12px] font-semibold text-[#f23645] active:bg-[#f23645]/25"
            >
              Close position
            </button>
          </div>
        ) : (
          <div className="rounded-[16px] bg-white/[0.035] px-3 py-3 text-[12px] text-white/40">
            Flat — use the red / blue buttons on the chart to trade.
          </div>
        )}

        <SectionLabel>Working orders ({workingOrders.length})</SectionLabel>
        {workingOrders.length === 0 ? (
          <div className="rounded-[16px] bg-white/[0.035] px-3 py-3 text-[12px] text-white/40">No working orders.</div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {workingOrders.map((o) => (
              <div
                key={o.id}
                className="flex items-center gap-2 rounded-[14px] border border-white/[0.06] bg-white/[0.055] px-2.5 py-2"
              >
                <span
                  className="flex-none rounded-[5px] px-1.5 py-0.5 text-[10px] font-bold uppercase text-white"
                  style={{ background: o.side === 'buy' ? '#2962ff' : '#f23645' }}
                >
                  {o.side}
                </span>
                <span className="min-w-0 truncate text-[11.5px] text-white/70 tabular-nums">
                  {o.type} {price(o.price)} · {o.qty}
                </span>
                <button
                  onClick={() => props.onCancelOrder(o.id)}
                  className="ml-auto grid h-7 w-7 flex-none place-items-center rounded-full bg-white/10 text-white active:bg-white/20"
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
          <div className="rounded-[16px] bg-white/[0.035] px-3 py-3 text-[12px] text-white/40">
            No closed trades yet.
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            {closedTrades.slice(-6).reverse().map((t) => (
              <div
                key={t.id}
                className="flex items-center gap-2 rounded-[12px] bg-white/[0.045] px-2.5 py-2 text-[11px]"
              >
                <span className="flex-none text-white/40">{t.side}</span>
                <span className="min-w-0 truncate tabular-nums text-white/70">
                  {price(t.entryPrice)} → {price(t.exitPrice)}
                </span>
                <span
                  className="ml-auto flex-none font-semibold tabular-nums"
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
            className={`h-12 w-12 ${GLASS_BTN} !bg-white/[0.08]`}
            aria-label="Step back"
          >
            <SkipBack size={20} />
          </button>
          <button
            onClick={onPlayPause}
            className="grid h-16 w-16 place-items-center rounded-full bg-[#7b61ff] text-white shadow-[0_8px_28px_rgba(123,97,255,0.45)] active:bg-[#6b4ff0]"
            aria-label={playing ? 'Pause' : 'Play'}
          >
            {playing ? (
              <Pause size={24} fill="currentColor" strokeWidth={0} />
            ) : (
              <Play size={24} fill="currentColor" strokeWidth={0} />
            )}
          </button>
          <button
            onClick={() => onStep(1)}
            className={`h-12 w-12 ${GLASS_BTN} !bg-white/[0.08]`}
            aria-label="Step forward"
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
              className={`flex-1 rounded-[12px] py-2 text-[12px] tabular-nums transition-colors ${
                speed === s ? 'bg-[#2962ff] text-white' : 'bg-white/[0.06] text-white/70'
              }`}
            >
              {s}×
            </button>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-1.5">
          <button onClick={onJumpToCut} className={CARD}>
            Jump to start
          </button>
          <button onClick={onJumpToEnd} className={CARD}>
            Jump to now
          </button>
        </div>

        <div className="mt-3 rounded-[16px] border border-white/[0.06] bg-white/[0.055] px-3 py-2.5 text-[12px]">
          <Row label="Replay mode" value={replayActive ? 'On' : 'Off'} tone={replayActive ? 'up' : undefined} />
          <Row label="Bar closes in" value={clock(countdown)} />
        </div>
        <button
          onClick={() => {
            onToggleReplay();
            close();
          }}
          className="mt-3 w-full rounded-[16px] bg-white/[0.08] py-3 text-[13px] font-semibold text-white active:bg-white/[0.16]"
        >
          {replayActive ? 'Exit replay' : 'Enter replay'}
        </button>
      </Sheet>

      <Sheet open={sheet === 'tf'} title="Interval" onClose={close}>
        <div className="grid grid-cols-4 gap-1.5">
          {TIMEFRAMES.map((t) => (
            <button
              key={t}
              onClick={() => {
                onTf(t);
                close();
              }}
              className={`rounded-[14px] py-3 text-[13px] font-semibold uppercase transition-colors ${
                tf === t ? 'bg-[#2962ff] text-white' : 'bg-white/[0.06] text-white/75'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={sheet === 'type'} title="Chart type" onClose={close}>
        <div className="grid grid-cols-2 gap-1.5">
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
    </div>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: 'up' | 'down' }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-[3px]">
      <span className="flex-none text-white/45">{label}</span>
      <span
        className="min-w-0 truncate font-semibold tabular-nums"
        style={{ color: tone === 'up' ? '#089981' : tone === 'down' ? '#f23645' : '#dfe2e9' }}
      >
        {value}
      </span>
    </div>
  );
}
