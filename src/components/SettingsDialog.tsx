import React, { useEffect, useMemo, useState } from 'react';
import { X, Check as CheckIcon } from 'lucide-react';
import {
  BG_PRESETS,
  CANDLE_PRESETS,
  ChartSettings,
  DEFAULT_SETTINGS,
} from '../chartSettings';

type TabId = 'appearance' | 'candles' | 'scales' | 'volume' | 'mouse';

const TABS: { id: TabId; label: string }[] = [
  { id: 'appearance', label: 'Appearance' },
  { id: 'candles', label: 'Candles' },
  { id: 'scales', label: 'Scales and lines' },
  { id: 'volume', label: 'Volume' },
  { id: 'mouse', label: 'Mouse & keyboard' },
];

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[#1e222d] px-4 py-[7px]">
      <div className="min-w-0">
        <div className="text-[12px] text-[#d1d4dc]">{label}</div>
        {hint && <div className="text-[10px] leading-tight text-[#787b86]">{hint}</div>}
      </div>
      <div className="flex flex-none items-center gap-2">{children}</div>
    </div>
  );
}

function CheckBox({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className={`grid h-[17px] w-[17px] place-items-center rounded-[3px] border ${
        value ? 'border-[#2962ff] bg-[#2962ff]' : 'border-[#4c525e] bg-transparent'
      }`}
    >
      {value && <CheckIcon size={12} strokeWidth={3} className="text-white" />}
    </button>
  );
}

function ColorField({
  value,
  onChange,
  presets,
}: {
  value: string;
  onChange: (v: string) => void;
  presets?: string[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded border border-[#363a45] bg-[#1e222d] py-[3px] pl-[3px] pr-2 text-[11px] text-[#b2b5be] hover:border-[#4c525e]"
      >
        <span className="h-[18px] w-[18px] rounded-[2px] border border-black/30" style={{ background: value }} />
        {value.toUpperCase()}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-8 z-50 w-[190px] rounded border border-[#363a45] bg-[#1e222d] p-2 shadow-2xl">
            <div className="mb-1 text-[10px] uppercase tracking-wide text-[#787b86]">Swatches</div>
            <div className="mb-2 grid grid-cols-8 gap-1">
              {(presets ?? BG_PRESETS).map((c) => (
                <button
                  key={c}
                  onClick={() => {
                    onChange(c);
                    setOpen(false);
                  }}
                  className="h-4 w-4 rounded-[2px] border border-black/40"
                  style={{ background: c }}
                  title={c}
                />
              ))}
            </div>
            <label className="flex items-center justify-between text-[11px] text-[#b2b5be]">
              Pick a color
              <input
                type="color"
                value={value.startsWith('#') ? value : '#131722'}
                onChange={(e) => onChange(e.target.value)}
                className="h-6 w-8 cursor-pointer rounded border border-[#363a45] bg-transparent p-0"
              />
            </label>
          </div>
        </>
      )}
    </div>
  );
}

function NumberField({
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
}) {
  return (
    <div className="flex items-center gap-1">
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-[26px] w-[64px] rounded border border-[#363a45] bg-[#1e222d] px-2 text-right text-[11px] tabular-nums text-white outline-none focus:border-[#2962ff]"
      />
      {suffix && <span className="text-[10px] text-[#787b86]">{suffix}</span>}
    </div>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex overflow-hidden rounded border border-[#363a45]">
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          className={`px-2.5 py-[3px] text-[11px] ${
            value === o.id ? 'bg-[#2962ff] text-white' : 'bg-[#1e222d] text-[#b2b5be] hover:bg-[#2a2e39]'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export type SettingsTabId = TabId;

export default function SettingsDialog({
  open,
  settings,
  onClose,
  onApply,
  initialTab,
  tabSignal,
}: {
  open: boolean;
  settings: ChartSettings;
  onClose: () => void;
  onApply: (s: ChartSettings) => void;
  initialTab?: TabId;
  tabSignal?: number;
}) {
  const [tab, setTab] = useState<TabId>(initialTab ?? 'appearance');
  const [draft, setDraft] = useState<ChartSettings>(settings);

  useEffect(() => {
    if (open) setDraft(settings);
  }, [open, settings]);

  useEffect(() => {
    if (open && initialTab) setTab(initialTab);
  }, [open, initialTab, tabSignal]);

  const set = <K extends keyof ChartSettings>(key: K, value: ChartSettings[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const preview = useMemo(() => draft, [draft]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="flex h-[540px] w-[720px] flex-col overflow-hidden rounded-lg border border-[#2a2e39] bg-[#1e222d] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#2a2e39] px-4 py-2.5">
          <span className="text-[13px] font-semibold text-white">Chart settings</span>
          <button onClick={onClose} className="text-[#787b86] hover:text-white">
            <X size={16} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1">
          <div className="w-[164px] flex-none border-r border-[#2a2e39] py-2">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`block w-full border-l-2 px-3 py-1.5 text-left text-[12px] ${
                  tab === t.id
                    ? 'border-[#2962ff] bg-[#2a2e39] text-white'
                    : 'border-transparent text-[#b2b5be] hover:bg-[#2a2e39]/60'
                }`}
              >
                {t.label}
              </button>
            ))}
            <div className="mt-3 px-3">
              <button
                onClick={() => setDraft({ ...DEFAULT_SETTINGS })}
                className="text-[10px] text-[#787b86] underline hover:text-white"
              >
                Reset to defaults
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-auto">
            {tab === 'appearance' && (
              <>
                <Row label="Background" hint="Chart and axis background">
                  <ColorField value={draft.bg} onChange={(v) => set('bg', v)} presets={BG_PRESETS} />
                </Row>
                <Row label="Horizontal grid">
                  <CheckBox
                    value={draft.showHorizontalGrid}
                    onChange={(v) => set('showHorizontalGrid', v)}
                  />
                </Row>
                <Row label="Vertical grid">
                  <CheckBox value={draft.showVerticalGrid} onChange={(v) => set('showVerticalGrid', v)} />
                </Row>
                <Row label="Grid color">
                  <ColorField value={draft.gridColor} onChange={(v) => set('gridColor', v)} />
                </Row>
                <Row label="Watermark" hint="Faint NQ1! symbol behind the candles">
                  <CheckBox value={draft.showWatermark} onChange={(v) => set('showWatermark', v)} />
                </Row>
                <Row label="Crosshair">
                  <Segmented
                    value={draft.crosshair}
                    onChange={(v) => set('crosshair', v)}
                    options={[
                      { id: 'cross', label: 'Cross' },
                      { id: 'dot', label: 'Dot' },
                      { id: 'none', label: 'Hidden' },
                    ]}
                  />
                </Row>
                <Row label="Status line" hint="Symbol / OHLC legend in the top-left corner">
                  <CheckBox value={draft.showLegend} onChange={(v) => set('showLegend', v)} />
                </Row>
                <Row label="Bar countdown" hint="Seconds left on the forming candle">
                  <CheckBox value={draft.showCountdown} onChange={(v) => set('showCountdown', v)} />
                </Row>
                <Row label="Timezone label" hint="Bottom-right corner of the time axis">
                  <CheckBox value={draft.showTimezone} onChange={(v) => set('showTimezone', v)} />
                </Row>
              </>
            )}

            {tab === 'candles' && (
              <>
                <div className="border-b border-[#1e222d] px-4 py-2">
                  <div className="mb-1 text-[10px] uppercase tracking-wide text-[#787b86]">Color themes</div>
                  <div className="flex flex-wrap gap-1.5">
                    {CANDLE_PRESETS.map((p, i) => (
                      <button
                        key={i}
                        onClick={() => {
                          set('upColor', p.up);
                          set('downColor', p.down);
                          set('upWickColor', p.up);
                          set('downWickColor', p.down);
                          set('upBorderColor', p.up);
                          set('downBorderColor', p.down);
                        }}
                        className="flex overflow-hidden rounded border border-[#363a45]"
                        title="Apply theme"
                      >
                        <span className="h-5 w-5" style={{ background: p.up }} />
                        <span className="h-5 w-5" style={{ background: p.down }} />
                      </button>
                    ))}
                  </div>
                </div>
                <Row label="Up body">
                  <ColorField value={draft.upColor} onChange={(v) => set('upColor', v)} />
                </Row>
                <Row label="Down body">
                  <ColorField value={draft.downColor} onChange={(v) => set('downColor', v)} />
                </Row>
                <Row label="Up wick">
                  <ColorField value={draft.upWickColor} onChange={(v) => set('upWickColor', v)} />
                </Row>
                <Row label="Down wick">
                  <ColorField value={draft.downWickColor} onChange={(v) => set('downWickColor', v)} />
                </Row>
                <Row label="Up border">
                  <ColorField value={draft.upBorderColor} onChange={(v) => set('upBorderColor', v)} />
                </Row>
                <Row label="Down border">
                  <ColorField value={draft.downBorderColor} onChange={(v) => set('downBorderColor', v)} />
                </Row>
                <Row label="Body">
                  <CheckBox value={draft.showBody} onChange={(v) => set('showBody', v)} />
                </Row>
                <Row label="Wicks">
                  <CheckBox value={draft.showWicks} onChange={(v) => set('showWicks', v)} />
                </Row>
                <Row label="Borders">
                  <CheckBox value={draft.showBorders} onChange={(v) => set('showBorders', v)} />
                </Row>
                <Row label="Hollow up candles">
                  <CheckBox value={draft.hollowUp} onChange={(v) => set('hollowUp', v)} />
                </Row>
              </>
            )}

            {tab === 'scales' && (
              <>
                <Row label="Auto scale" hint="Fit the visible price range automatically">
                  <CheckBox value={draft.autoscale} onChange={(v) => set('autoscale', v)} />
                </Row>
                <Row label="Price label density" hint="Pixels between price axis labels">
                  <NumberField
                    value={draft.priceLabelSpacing}
                    onChange={(v) => set('priceLabelSpacing', Math.min(160, Math.max(18, v)))}
                    min={18}
                    max={160}
                    suffix="px"
                  />
                </Row>
                <Row label="Top margin">
                  <NumberField value={draft.marginTopPct} onChange={(v) => set('marginTopPct', Math.min(50, Math.max(0, v)))} suffix="%" />
                </Row>
                <Row label="Bottom margin">
                  <NumberField value={draft.marginBottomPct} onChange={(v) => set('marginBottomPct', Math.min(50, Math.max(0, v)))} suffix="%" />
                </Row>
                <Row label="Last price line">
                  <CheckBox value={draft.showLastPriceLine} onChange={(v) => set('showLastPriceLine', v)} />
                </Row>
                <Row label="Last price label" hint="Price tag on the right axis">
                  <CheckBox value={draft.showPriceTag} onChange={(v) => set('showPriceTag', v)} />
                </Row>
                <Row label="Volume">
                  <CheckBox value={draft.showVolume} onChange={(v) => set('showVolume', v)} />
                </Row>
              </>
            )}

            {tab === 'volume' && (
              <>
                <Row label="Show volume">
                  <CheckBox value={draft.showVolume} onChange={(v) => set('showVolume', v)} />
                </Row>
                <Row label="Up volume color">
                  <ColorField value={draft.volumeUp} onChange={(v) => set('volumeUp', v)} />
                </Row>
                <Row label="Down volume color">
                  <ColorField value={draft.volumeDown} onChange={(v) => set('volumeDown', v)} />
                </Row>
                <div className="px-4 py-3 text-[11px] leading-relaxed text-[#787b86]">
                  Volume is drawn as a histogram over the bottom 16% of the chart. Colors accept any CSS color,
                  including rgba() for transparency.
                </div>
              </>
            )}

            {tab === 'mouse' && (
              <>
                <Row label="Mouse wheel" hint="TradingView scrolls by default; Ctrl + wheel zooms">
                  <Segmented
                    value={draft.wheelMode}
                    onChange={(v) => set('wheelMode', v)}
                    options={[
                      { id: 'scroll', label: 'Scroll' },
                      { id: 'zoom', label: 'Zoom' },
                    ]}
                  />
                </Row>
                <Row label="Invert wheel">
                  <CheckBox value={draft.invertWheel} onChange={(v) => set('invertWheel', v)} />
                </Row>
                <div className="space-y-1.5 px-4 py-3 text-[11px] leading-relaxed text-[#787b86]">
                  <div>• <span className="text-[#b2b5be]">Drag</span> anywhere on the chart to pan freely.</div>
                  <div>• <span className="text-[#b2b5be]">Wheel</span> scrolls through time, <span className="text-[#b2b5be]">Ctrl/⌘ + wheel</span> zooms at the cursor.</div>
                  <div>• <span className="text-[#b2b5be]">Drag the price axis</span> to stretch the price scale, <span className="text-[#b2b5be]">drag the time axis</span> to stretch time.</div>
                  <div>• <span className="text-[#b2b5be]">Double-click the price axis</span> to reset the scale.</div>
                </div>
              </>
            )}
          </div>

          {/* mini preview strip */}
          <div className="w-[150px] flex-none border-l border-[#2a2e39] p-3">
            <div className="mb-2 text-[10px] uppercase tracking-wide text-[#787b86]">Preview</div>
            <div
              className="relative h-[92px] w-full overflow-hidden rounded border border-[#363a45]"
              style={{ background: preview.bg }}
            >
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={`g${i}`}
                  className="absolute left-0 right-0"
                  style={{
                    top: 10 + i * 14,
                    height: 1,
                    background: preview.showHorizontalGrid ? preview.gridColor : 'transparent',
                  }}
                />
              ))}
              <div className="absolute inset-x-3 top-3 flex items-end gap-[3px]">
                {[0.45, 0.7, 0.4, 0.85, 0.6, 0.95, 0.55, 0.75, 0.35].map((h, i) => {
                  const up = i % 3 !== 1;
                  return (
                    <div
                      key={i}
                      style={{
                        height: 12 + h * 46,
                        width: 5,
                        background: up ? preview.upColor : preview.downColor,
                        alignSelf: 'flex-end',
                        opacity: preview.showBody ? 1 : 0.35,
                      }}
                    />
                  );
                })}
              </div>
              {preview.showWatermark && (
                <div className="pointer-events-none absolute inset-0 grid place-items-center text-[13px] font-bold text-white/10">
                  NQ1!
                </div>
              )}
            </div>
            <div className="mt-2 text-[10px] leading-relaxed text-[#787b86]">
              Changes apply when you press Ok.
            </div>
          </div>
        </div>

        <div className="flex flex-none items-center justify-end gap-2 border-t border-[#2a2e39] px-4 py-2">
          <button
            onClick={onClose}
            className="rounded border border-[#363a45] px-4 py-1.5 text-[11px] text-[#b2b5be] hover:bg-[#2a2e39]"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              onApply(draft);
              onClose();
            }}
            className="rounded bg-[#2962ff] px-5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1e53e5]"
          >
            Ok
          </button>
        </div>
      </div>
    </div>
  );
}
