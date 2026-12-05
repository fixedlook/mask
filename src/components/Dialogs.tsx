import React, { useRef, useState } from 'react';
import { CalendarDays, Database, FileUp, Trash2, X, HardDrive, AlertTriangle } from 'lucide-react';
import { formatBarCount } from '../engine/dataLoader';
import { StoredDataset } from '../engine/db';
import { formatFullTime } from '../engine/format';

export function GoToDateModal({
  open,
  onClose,
  onJump,
  minTs,
  maxTs,
  currentTs,
  timezone,
  totalBars,
}: {
  open: boolean;
  onClose: () => void;
  onJump: (ts: number) => void;
  minTs: number;
  maxTs: number;
  currentTs: number;
  timezone: string;
  totalBars: number;
}) {
  const [date, setDate] = useState(() => new Date(currentTs * 1000).toISOString().slice(0, 10));
  const [time, setTime] = useState('13:30');
  const [err, setErr] = useState<string | null>(null);

  if (!open) return null;

  const jump = () => {
    const ts = Math.floor(new Date(`${date}T${time || '00:00'}:00Z`).getTime() / 1000);
    if (!Number.isFinite(ts)) {
      setErr('Invalid date/time');
      return;
    }
    if (ts < minTs || ts > maxTs) {
      setErr('Outside the loaded data range');
      return;
    }
    onJump(ts);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="w-[430px] rounded-lg border border-tv-border bg-[#1e222d] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-tv-border px-4 py-2.5">
          <span className="flex items-center gap-2 text-[13px] font-semibold text-white">
            <CalendarDays size={15} /> Go to date
          </span>
          <button onClick={onClose} className="text-tv-muted hover:text-white">
            <X size={16} />
          </button>
        </div>
        <div className="space-y-3 p-4">
          <p className="text-[11px] leading-relaxed text-tv-muted">
            Jump the replay cursor to any minute of the loaded NQ1! history. Everything after the cursor stays
            hidden until you play forward.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[10px] uppercase tracking-wide text-tv-muted">
              Date
              <input
                type="date"
                value={date}
                min={new Date(minTs * 1000).toISOString().slice(0, 10)}
                max={new Date(maxTs * 1000).toISOString().slice(0, 10)}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 h-8 w-full rounded bg-[#131722] px-2 text-[12px] text-white outline-none focus:ring-1 focus:ring-[#2962ff]"
              />
            </label>
            <label className="text-[10px] uppercase tracking-wide text-tv-muted">
              Time (UTC)
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="mt-1 h-8 w-full rounded bg-[#131722] px-2 text-[12px] text-white outline-none focus:ring-1 focus:ring-[#2962ff]"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-1">
            {[
              { label: 'NY open 09:30 ET', utc: '13:30' },
              { label: 'US open 09:30 CT', utc: '14:30' },
              { label: 'London 08:00', utc: '08:00' },
              { label: 'Midnight', utc: '00:00' },
            ].map((q) => (
              <button
                key={q.label}
                onClick={() => setTime(q.utc)}
                className="rounded bg-[#131722] px-2 py-1 text-[10px] text-[#b2b5be] hover:bg-[#2a2e39]"
              >
                {q.label}
              </button>
            ))}
          </div>
          <div className="rounded bg-[#131722] px-2 py-1.5 text-[10px] leading-relaxed text-tv-muted">
            <div>Data range: {formatFullTime(minTs, timezone)} → {formatFullTime(maxTs, timezone)}</div>
            <div>{totalBars.toLocaleString()} one-minute bars loaded · tick size 0.25</div>
            <div>Cursor now: {formatFullTime(currentTs, timezone, true)}</div>
          </div>
          {err && (
            <div className="flex items-center gap-1 rounded bg-[#f23645]/15 px-2 py-1 text-[11px] text-[#f23645]">
              <AlertTriangle size={12} /> {err}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <button
              onClick={onClose}
              className="rounded border border-tv-border px-3 py-1.5 text-[11px] text-[#b2b5be] hover:bg-[#2a2e39]"
            >
              Cancel
            </button>
            <button
              onClick={jump}
              className="rounded bg-[#2962ff] px-4 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1e53e5]"
            >
              Jump to date
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DataModal({
  open,
  onClose,
  datasets,
  onImport,
  onDeleteDataset,
  bundledBars,
  bundledFrom,
  bundledTo,
  busy,
  timezone,
}: {
  open: boolean;
  onClose: () => void;
  datasets: StoredDataset[];
  onImport: (file: File) => void;
  onDeleteDataset: (id: string) => void;
  bundledBars: number;
  bundledFrom: number;
  bundledTo: number;
  busy: string | null;
  timezone: string;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [drag, setDrag] = useState(false);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="w-[520px] rounded-lg border border-tv-border bg-[#1e222d] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-tv-border px-4 py-2.5">
          <span className="flex items-center gap-2 text-[13px] font-semibold text-white">
            <Database size={15} /> Historical data
          </span>
          <button onClick={onClose} className="text-tv-muted hover:text-white">
            <X size={16} />
          </button>
        </div>
        <div className="space-y-3 p-4">
          <div className="rounded border border-tv-border bg-[#131722] p-2 text-[11px]">
            <div className="flex items-center gap-1.5 font-semibold text-white">
              <HardDrive size={12} /> Bundled NQ1! 1-minute history
            </div>
            <div className="mt-1 text-tv-muted">
              {bundledBars.toLocaleString()} bars · {formatFullTime(bundledFrom, timezone)} →{' '}
              {formatFullTime(bundledTo, timezone)}
            </div>
            <div className="text-[10px] text-tv-muted">
              Plus 10 months of 1-hour structure for the 1h / 4h / 1D charts. Stored as compact binary, loaded
              instantly.
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              const f = e.dataTransfer.files?.[0];
              if (f) onImport(f);
            }}
            onClick={() => fileRef.current?.click()}
            className={`cursor-pointer rounded border-2 border-dashed px-4 py-5 text-center transition ${
              drag ? 'border-[#2962ff] bg-[#2962ff]/10' : 'border-[#2a2e39] hover:border-[#363a45]'
            }`}
          >
            <FileUp size={20} className="mx-auto mb-1 text-tv-muted" />
            <div className="text-[12px] text-[#d1d4dc]">
              {busy ?? 'Drop a CSV / TXT file, or click to browse'}
            </div>
            <div className="mt-1 text-[10px] text-tv-muted">
              datetime,open,high,low,close,volume — TradingView, NinjaTrader, Databento, MT4/5, TopstepX formats
              are all detected automatically
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImport(f);
                e.target.value = '';
              }}
            />
          </div>

          <div>
            <div className="mb-1 text-[10px] uppercase tracking-wide text-tv-muted">
              Imported datasets ({datasets.length}) — persisted in IndexedDB
            </div>
            {datasets.length === 0 ? (
              <div className="rounded bg-[#131722] px-2 py-2 text-[11px] text-tv-muted">
                Nothing imported yet. Bundled data covers Jan–Apr 2026; import older NQ history to backtest
                earlier periods.
              </div>
            ) : (
              <div className="max-h-40 overflow-auto rounded bg-[#131722]">
                {datasets.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between border-b border-[#232733] px-2 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[#d1d4dc]">{d.name}</div>
                      <div className="text-[10px] text-tv-muted">
                        {formatBarCount(d.barCount)} bars · {formatFullTime(d.firstTime, timezone)} →{' '}
                        {formatFullTime(d.lastTime, timezone)}
                      </div>
                    </div>
                    <button
                      onClick={() => onDeleteDataset(d.id)}
                      className="ml-2 text-tv-muted hover:text-[#f23645]"
                      title="Delete dataset"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="flex justify-end">
            <button
              onClick={onClose}
              className="rounded bg-[#2962ff] px-4 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1e53e5]"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
