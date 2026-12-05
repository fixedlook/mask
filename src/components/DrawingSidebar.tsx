import React from 'react';
import { Magnet, Lock, Eye, Trash2, Ban } from 'lucide-react';
import { DrawingToolType } from '../types';

interface Props {
  activeTool: DrawingToolType;
  onTool: (t: DrawingToolType) => void;
  onClearAll: () => void;
  magnet: boolean;
  onToggleMagnet: () => void;
  locked: boolean;
  onToggleLock: () => void;
  hideAll: boolean;
  onToggleHideAll: () => void;
}

/** Thin, TradingView-style line glyphs (24px grid, 1.4px stroke). */
const Svg = ({ children, size = 20 }: { children: React.ReactNode; size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.4}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
);

const Dot = ({ cx, cy }: { cx: number; cy: number }) => <circle cx={cx} cy={cy} r={1.9} fill="currentColor" stroke="none" />;

export const ICONS: Record<string, React.ReactNode> = {
  cursor: (
    <Svg>
      <path d="M12 5v14M5 12h14" strokeOpacity={0.85} />
      <circle cx={12} cy={12} r={2.6} />
    </Svg>
  ),
  crosshair: (
    <Svg>
      <path d="M12 3v18M3 12h18" strokeOpacity={0.55} />
      <circle cx={12} cy={12} r={3.4} />
      <Dot cx={12} cy={12} />
    </Svg>
  ),
  trendline: (
    <Svg>
      <path d="M5.5 18.5 18.5 5.5" />
      <Dot cx={5.5} cy={18.5} />
      <Dot cx={18.5} cy={5.5} />
    </Svg>
  ),
  ray: (
    <Svg>
      <path d="M5 19 18 6" />
      <Dot cx={5} cy={19} />
      <path d="M14.5 6H18v3.5" />
    </Svg>
  ),
  hline: (
    <Svg>
      <path d="M4 12h16" />
      <Dot cx={5.5} cy={12} />
      <Dot cx={18.5} cy={12} />
    </Svg>
  ),
  hray: (
    <Svg>
      <path d="M5 12h13.5" />
      <Dot cx={5} cy={12} />
      <path d="M15.5 8.6 19 12l-3.5 3.4" />
    </Svg>
  ),
  vline: (
    <Svg>
      <path d="M12 4v16" />
      <Dot cx={12} cy={5.5} />
      <Dot cx={12} cy={18.5} />
    </Svg>
  ),
  rectangle: (
    <Svg>
      <rect x={4.5} y={6.5} width={15} height={11} rx={0.6} />
      <Dot cx={4.5} cy={6.5} />
      <Dot cx={19.5} cy={17.5} />
    </Svg>
  ),
  fib: (
    <Svg>
      <path d="M4 6h16M6.5 12h11M9 18h6" />
      <path d="M4 6v12" strokeOpacity={0.45} />
    </Svg>
  ),
  long_pos: (
    <Svg>
      <rect x={4.5} y={4.5} width={15} height={7} rx={0.6} strokeOpacity={0.9} />
      <rect x={4.5} y={12.5} width={15} height={7} rx={0.6} strokeDasharray="2.5 2" />
      <path d="M8 8 12 5.4 16 8" />
    </Svg>
  ),
  short_pos: (
    <Svg>
      <rect x={4.5} y={4.5} width={15} height={7} rx={0.6} strokeDasharray="2.5 2" />
      <rect x={4.5} y={12.5} width={15} height={7} rx={0.6} />
      <path d="M8 16 12 18.6 16 16" />
    </Svg>
  ),
  path: (
    <Svg>
      <path d="M4 17c3.6 0 3.2-9 6.6-9 3.5 0 2.9 8.4 9.4 6.4" />
      <Dot cx={4} cy={17} />
    </Svg>
  ),
  brush: (
    <Svg>
      <path d="M4.5 17.5c2-1 3.4-2.6 4.6-4.6 1.2-2 2.6-4.2 4.4-5.6 1.1-.9 2.6-.5 3 .8.5 1.6-1 3.4-2.6 4.8-2.4 2-5.6 3.4-9.4 4.6Z" />
    </Svg>
  ),
  text: (
    <Svg>
      <path d="M5.5 6.5h13M12 6.5V19" />
      <path d="M9.5 19h5" />
    </Svg>
  ),
  measure: (
    <Svg>
      <path d="M4.2 15.2 15.2 4.2l4.6 4.6L8.8 19.8z" />
      <path d="M8.4 13.2l1.8 1.8M11.2 10.4l1.8 1.8M14 7.6l1.8 1.8" />
    </Svg>
  ),
};

type ToolDef = { id: DrawingToolType; title: string; divider?: boolean };

const TOOLS: ToolDef[] = [
  { id: 'cursor', title: 'Cursor (Esc)' },
  { id: 'crosshair', title: 'Cross (Alt + C)', divider: true },
  { id: 'trendline', title: 'Trend line (Alt + T)' },
  { id: 'ray', title: 'Ray' },
  { id: 'hline', title: 'Horizontal line (Alt + H)' },
  { id: 'hray', title: 'Horizontal ray' },
  { id: 'vline', title: 'Vertical line (Alt + V)' },
  { id: 'rectangle', title: 'Rectangle / FVG box', divider: true },
  { id: 'fib', title: 'Fib retracement' },
  { id: 'long_pos', title: 'Long position (risk/reward)' },
  { id: 'short_pos', title: 'Short position (risk/reward)', divider: true },
  { id: 'path', title: 'Brush / path' },
  { id: 'text', title: 'Text' },
  { id: 'measure', title: 'Measure' },
];

const BTN =
  'grid h-[34px] w-[34px] place-items-center rounded-[3px] transition-colors text-[#b2b5be] hover:bg-[#2a2e39] hover:text-[#d1d4dc]';

function DrawingSidebar({
  activeTool,
  onTool,
  onClearAll,
  magnet,
  onToggleMagnet,
  locked,
  onToggleLock,
  hideAll,
  onToggleHideAll,
}: Props) {
  return (
    <div className="relative z-20 flex w-11 flex-none flex-col items-center bg-[#131722] py-1">
      <div className="pointer-events-none absolute inset-y-0 right-0 w-px bg-[#2a2e39]" />
      {TOOLS.map((t) => (
        <React.Fragment key={t.id}>
          {t.divider && <div className="my-1 h-px w-[28px] bg-[#2a2e39]" />}
          <button
            onClick={() => onTool(activeTool === t.id ? 'cursor' : t.id)}
            title={t.title}
            className={`${BTN} ${activeTool === t.id ? 'bg-[#2a2e39] !text-white' : ''}`}
          >
            {ICONS[t.id]}
          </button>
        </React.Fragment>
      ))}

      <div className="my-1 h-px w-[28px] bg-[#2a2e39]" />

      <button
        onClick={onToggleMagnet}
        title={magnet ? 'Magnet mode (on)' : 'Magnet mode (off)'}
        className={`${BTN} ${magnet ? '!text-[#2962ff]' : ''}`}
      >
        <Magnet size={17} strokeWidth={1.5} />
      </button>
      <button
        onClick={onToggleLock}
        title={locked ? 'Drawings locked' : 'Lock all drawings'}
        className={`${BTN} ${locked ? '!text-[#2962ff]' : ''}`}
      >
        <Lock size={16} strokeWidth={1.5} />
      </button>
      <button
        onClick={onToggleHideAll}
        title={hideAll ? 'Show all drawings' : 'Hide all drawings'}
        className={`${BTN} ${hideAll ? '!text-[#2962ff]' : ''}`}
      >
        <Eye size={17} strokeWidth={1.5} />
      </button>

      <div className="mt-auto flex flex-col items-center">
        <div className="mb-1 h-px w-[28px] bg-[#2a2e39]" />
        <button
          onClick={onClearAll}
          title="Remove all drawings"
          className={`${BTN} hover:!text-[#f23645]`}
        >
          <Trash2 size={16} strokeWidth={1.5} />
        </button>
        <div
          className="grid h-[34px] w-[34px] place-items-center text-[#4c525e]"
          title="Price action only — no indicators"
        >
          <Ban size={14} strokeWidth={1.5} />
        </div>
      </div>
    </div>
  );
}

export default React.memo(DrawingSidebar);
