import React, { useRef } from 'react';
import {
  CandlestickChart,
  ChevronDown,
  Crosshair,
  Database,
  Eye,
  BarChart2,
  LineChart,
  Activity,
  CalendarDays,
  TrendingUp,
  Layers,
  RotateCcw,
  Settings,
} from 'lucide-react';
import { ChartStyle, SessionSummaryLite, Timeframe, formatNQPrice } from '../types';
import { TIMEZONES } from '../engine/format';

const TIMEFRAMES: Timeframe[] = ['1m', '3m', '5m', '15m', '30m', '1h', '4h', '1D'];

interface Props {
  tf: Timeframe;
  onTf: (tf: Timeframe) => void;
  style: ChartStyle;
  onStyle: (s: ChartStyle) => void;
  timezone: string;
  onTimezone: (tz: string) => void;
  onOpenGoToDate: () => void;
  onOpenImport: () => void;
  onOpenSessions: () => void;
  onResetView: () => void;
  showVolume: boolean;
  onToggleVolume: () => void;
  onOpenSettings: () => void;
  sessions: SessionSummaryLite[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  lastPrice: number | null;
  barChange: number | null;
  importBusy: string | null;
  rangeSeconds: number;
  onRange: (seconds: number) => void;
}

const RANGES: { label: string; seconds: number }[] = [
  { label: '1D', seconds: 86400 },
  { label: '5D', seconds: 5 * 86400 },
  { label: '1M', seconds: 30 * 86400 },
  { label: '3M', seconds: 90 * 86400 },
  { label: '6M', seconds: 180 * 86400 },
  { label: '1Y', seconds: 365 * 86400 },
  { label: 'All', seconds: 0 },
];

const STYLE_ITEMS: { id: ChartStyle; label: string; icon: React.ReactNode }[] = [
  { id: 'candles', label: 'Candles', icon: <CandlestickChart size={14} /> },
  { id: 'hollow', label: 'Hollow candles', icon: <BarChart2 size={14} /> },
  { id: 'bars', label: 'Bars', icon: <BarChart2 size={14} /> },
  { id: 'line', label: 'Line', icon: <LineChart size={14} /> },
  { id: 'area', label: 'Area', icon: <Activity size={14} /> },
];

function TopToolbar({
  tf,
  onTf,
  style,
  onStyle,
  timezone,
  onTimezone,
  onOpenGoToDate,
  onOpenImport,
  onOpenSessions,
  onResetView,
  showVolume,
  onToggleVolume,
  onOpenSettings,
  sessions,
  activeSessionId,
  onSelectSession,
  lastPrice,
  barChange,
  importBusy,
  rangeSeconds,
  onRange,
}: Props) {
  const [styleOpen, setStyleOpen] = React.useState(false);
  const [tzOpen, setTzOpen] = React.useState(false);
  const seshRef = useRef<HTMLDivElement | null>(null);

  return (
    <div className="relative z-30 flex h-11 flex-none items-center gap-1 border-b border-tv-border bg-tv-panel px-2 text-[13px] text-[#d1d4dc]">
      {/* symbol badge */}
      <button
        className="flex items-center gap-2 rounded px-2 py-1.5 hover:bg-[#2a2e39]"
        onClick={onOpenSessions}
        title="Instrument & backtest sessions"
      >
        <span className="grid h-6 w-6 place-items-center rounded-full bg-[#2962ff] text-[11px] font-bold text-white">
          NQ
        </span>
        <span className="flex flex-col items-start leading-tight">
          <span className="font-bold">NQ1!</span>
          <span className="text-[10px] text-tv-muted">CME_MINI · E-mini Nasdaq-100</span>
        </span>
      </button>

      <div className="mx-1 h-5 w-px bg-tv-border" />

      {/* timeframes */}
      <div className="flex items-center gap-0.5">
        {TIMEFRAMES.map((t) => (
          <button
            key={t}
            onClick={() => onTf(t)}
            className={`rounded px-2 py-1.5 text-[12px] font-medium transition-colors ${
              tf === t ? 'bg-[#2a2e39] text-white' : 'text-[#b2b5be] hover:bg-[#2a2e39]/70'
            }`}
          >
            {t}
          </button>
        ))}
        <button className="rounded p-1.5 text-tv-muted hover:bg-[#2a2e39]/70" title="More intervals">
          <ChevronDown size={14} />
        </button>
      </div>

      <div className="mx-1 h-5 w-px bg-tv-border" />

      {/* chart style */}
      <div className="relative">
        <button
          onClick={() => {
            setStyleOpen((v) => !v);
            setTzOpen(false);
          }}
          className="flex items-center gap-1 rounded px-2 py-1.5 hover:bg-[#2a2e39]"
          title="Chart style"
        >
          <CandlestickChart size={15} />
          <ChevronDown size={12} />
        </button>
        {styleOpen && (
          <div className="absolute left-0 top-9 w-44 rounded-md border border-tv-border bg-[#1e222d] py-1 shadow-2xl">
            {STYLE_ITEMS.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  onStyle(s.id);
                  setStyleOpen(false);
                }}
                className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] hover:bg-[#2a2e39] ${
                  style === s.id ? 'text-white' : 'text-[#b2b5be]'
                }`}
              >
                {s.icon}
                {s.label}
              </button>
            ))}
            <div className="my-1 h-px bg-tv-border" />
            <button
              onClick={() => {
                onToggleVolume();
                setStyleOpen(false);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] text-[#b2b5be] hover:bg-[#2a2e39]"
            >
              <BarChart2 size={14} />
              Volume {showVolume ? '✓' : ''}
            </button>
            <button
              onClick={() => {
                onOpenSettings();
                setStyleOpen(false);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] text-[#b2b5be] hover:bg-[#2a2e39]"
            >
              <Settings size={14} />
              Chart settings…
            </button>
          </div>
        )}
      </div>

      <div className="mx-1 h-5 w-px bg-tv-border" />

      {/* visible time range */}
      <div className="flex items-center gap-0.5">
        {RANGES.map((r) => (
          <button
            key={r.label}
            onClick={() => onRange(r.seconds)}
            className={`rounded px-1.5 py-1 text-[11px] font-medium transition-colors ${
              rangeSeconds === r.seconds ? 'bg-[#2a2e39] text-white' : 'text-[#b2b5be] hover:bg-[#2a2e39]/70'
            }`}
            title={`Zoom to ${r.label}`}
          >
            {r.label}
          </button>
        ))}
      </div>

      <div className="mx-1 h-5 w-px bg-tv-border" />

      <button
        className="rounded p-1.5 hover:bg-[#2a2e39]"
        title="Indicators (price action only)"
        onClick={onResetView}
      >
        <TrendingUp size={15} />
      </button>
      <button className="rounded p-1.5 hover:bg-[#2a2e39]" title="Crosshair" onClick={onResetView}>
        <Crosshair size={15} />
      </button>
      <button
        className="rounded p-1.5 hover:bg-[#2a2e39]"
        title="Reset chart view"
        onClick={onResetView}
      >
        <RotateCcw size={15} />
      </button>

      <button
        className="rounded p-1.5 hover:bg-[#2a2e39]"
        title="Chart settings"
        onClick={onOpenSettings}
      >
        <Settings size={15} />
      </button>

      <div className="mx-1 h-5 w-px bg-tv-border" />

      {/* Go to date */}
      <button
        onClick={onOpenGoToDate}
        className="flex items-center gap-1.5 rounded px-2 py-1.5 text-[12px] hover:bg-[#2a2e39]"
        title="Jump to a date (Go to…)"
      >
        <CalendarDays size={15} />
        Go to
      </button>

      {/* Import CSV */}
      <button
        onClick={onOpenImport}
        className="flex items-center gap-1.5 rounded px-2 py-1.5 text-[12px] hover:bg-[#2a2e39]"
        title="Import historical CSV into IndexedDB"
      >
        <Database size={15} />
        {importBusy ? <span className="text-[#ff9800]">{importBusy}</span> : 'Data'}
      </button>

      <div className="flex-1" />

      {/* session selector */}
      <div className="relative" ref={seshRef}>
        <button
          onClick={onOpenSessions}
          className="flex items-center gap-1.5 rounded px-2 py-1.5 text-[12px] hover:bg-[#2a2e39]"
          title="Backtest sessions"
        >
          <Layers size={15} />
          {sessions.find((s) => s.id === activeSessionId)?.name ?? 'Session'}
          <ChevronDown size={12} />
        </button>
      </div>

      {/* price */}
      {lastPrice !== null && (
        <div className="mr-1 flex items-baseline gap-2 tabular-nums">
          <span className="text-[13px] font-semibold" style={{ color: (barChange ?? 0) >= 0 ? '#089981' : '#f23645' }}>
            {formatNQPrice(lastPrice)}
          </span>
          <span
            className="text-[11px]"
            style={{ color: (barChange ?? 0) >= 0 ? '#089981' : '#f23645' }}
          >
            {(barChange ?? 0) >= 0 ? '+' : ''}
            {(barChange ?? 0) >= 0 ? '+' : '-'}$${Math.abs(barChange ?? 0).toFixed(2)}
          </span>
        </div>
      )}

      {/* timezone */}
      <div className="relative">
        <button
          onClick={() => {
            setTzOpen((v) => !v);
            setStyleOpen(false);
          }}
          className="flex items-center gap-1 rounded px-2 py-1.5 text-[12px] hover:bg-[#2a2e39]"
          title="Timezone"
        >
          <Eye size={14} />
          {TIMEZONES.find((t) => t.id === timezone)?.short ?? 'UTC'}
          <ChevronDown size={12} />
        </button>
        {tzOpen && (
          <div className="absolute right-0 top-9 z-40 max-h-72 w-48 overflow-auto rounded-md border border-tv-border bg-[#1e222d] py-1 shadow-2xl">
            {TIMEZONES.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  onTimezone(t.id);
                  setTzOpen(false);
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
        )}
      </div>
    </div>
  );
}

export default React.memo(TopToolbar);
