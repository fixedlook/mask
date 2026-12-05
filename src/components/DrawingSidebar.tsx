import React from 'react';
import {
  MousePointer2,
  Minus,
  MoveUpRight,
  ArrowUpRight,
  Square,
  Type,
  Pencil,
  Ruler,
  TrendingUp,
  GitBranch,
  Ban,
  Trash2,
  Magnet,
  Lock,
  Eye,
} from 'lucide-react';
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

type ToolDef = {
  id: DrawingToolType;
  icon: React.ReactNode;
  title: string;
  divider?: boolean;
};

const TOOLS: ToolDef[] = [
  { id: 'cursor', icon: <MousePointer2 size={17} />, title: 'Cursor (Esc)' },
  { id: 'crosshair', icon: <MoveUpRight size={17} />, title: 'Cross (Alt+C)' },
  { id: 'trendline', icon: <TrendingUp size={17} />, title: 'Trend line', divider: true },
  { id: 'ray', icon: <ArrowUpRight size={17} />, title: 'Ray' },
  { id: 'hline', icon: <Minus size={17} />, title: 'Horizontal line' },
  { id: 'hray', icon: <GitBranch size={17} />, title: 'Horizontal ray' },
  { id: 'vline', icon: <Square size={17} />, title: 'Vertical line' },
  { id: 'rectangle', icon: <Square size={17} />, title: 'Rectangle / FVG box', divider: true },
  { id: 'fib', icon: <GitBranch size={17} />, title: 'Fib retracement' },
  { id: 'long_pos', icon: <span className="text-[13px] font-bold text-[#089981]">L</span>, title: 'Long position (risk/reward)' },
  { id: 'short_pos', icon: <span className="text-[13px] font-bold text-[#f23645]">S</span>, title: 'Short position (risk/reward)' },
  { id: 'path', icon: <Pencil size={17} />, title: 'Brush / path', divider: true },
  { id: 'text', icon: <Type size={17} />, title: 'Text' },
  { id: 'measure', icon: <Ruler size={17} />, title: 'Measure' },
];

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
    <div className="z-20 flex w-11 flex-none flex-col items-center gap-0.5 border-r border-tv-border bg-tv-panel py-1.5">
      {TOOLS.map((t) => (
        <React.Fragment key={t.id}>
          {t.divider && <div className="my-1 h-px w-6 bg-tv-border" />}
          <button
            onClick={() => onTool(activeTool === t.id ? 'cursor' : t.id)}
            title={t.title}
            className={`grid h-8 w-8 place-items-center rounded transition-colors ${
              activeTool === t.id
                ? 'bg-[#2962ff] text-white'
                : 'text-[#b2b5be] hover:bg-[#2a2e39] hover:text-white'
            }`}
          >
            {t.icon}
          </button>
        </React.Fragment>
      ))}

      <div className="my-1 h-px w-6 bg-tv-border" />
      <button
        onClick={onToggleMagnet}
        title="Magnet mode"
        className={`grid h-8 w-8 place-items-center rounded ${
          magnet ? 'bg-[#2a2e39] text-[#2962ff]' : 'text-[#b2b5be] hover:bg-[#2a2e39]'
        }`}
      >
        <Magnet size={16} />
      </button>
      <button
        onClick={onToggleLock}
        title="Lock all drawings"
        className={`grid h-8 w-8 place-items-center rounded ${
          locked ? 'bg-[#2a2e39] text-[#2962ff]' : 'text-[#b2b5be] hover:bg-[#2a2e39]'
        }`}
      >
        <Lock size={16} />
      </button>
      <button
        onClick={onToggleHideAll}
        title="Hide all drawings"
        className={`grid h-8 w-8 place-items-center rounded ${
          hideAll ? 'bg-[#2a2e39] text-[#2962ff]' : 'text-[#b2b5be] hover:bg-[#2a2e39]'
        }`}
      >
        <Eye size={16} />
      </button>
      <button
        onClick={onClearAll}
        title="Remove all drawings"
        className="mt-auto grid h-8 w-8 place-items-center rounded text-[#b2b5be] hover:bg-[#2a2e39] hover:text-[#f23645]"
      >
        <Trash2 size={16} />
      </button>
      <div className="grid h-8 w-8 place-items-center text-[#787b86]" title="Price action only">
        <Ban size={14} />
      </div>
    </div>
  );
}

export default React.memo(DrawingSidebar);
