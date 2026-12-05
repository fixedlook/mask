import React from 'react';
import {
  Play,
  Pause,
  SkipForward,
  RotateCcw,
  Gauge,
  StepForward,
  GripVertical,
  FastForward,
} from 'lucide-react';
import { formatFullTime } from '../engine/format';

interface Props {
  playing: boolean;
  onPlayPause: () => void;
  onStep: () => void;
  onJumpToCut: () => void;
  onJumpToEnd: () => void;
  speed: number;
  onSpeed: (s: number) => void;
  time: number;
  timezone: string;
  countdown: number;
  active: boolean;
  onToggleActive: () => void;
  progressPct: number;
}

export const SPEEDS = [0.5, 1, 2, 4, 8, 16, 32, 64];
const POS_KEY = 'nq-replaybar-pos';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function ReplayBar({
  playing,
  onPlayPause,
  onStep,
  onJumpToCut,
  onJumpToEnd,
  speed,
  onSpeed,
  time,
  timezone,
  countdown,
  active,
  onToggleActive,
  progressPct,
}: Props) {
  const [speedOpen, setSpeedOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const dragRef = React.useRef<{ dx: number; dy: number; w: number; h: number } | null>(null);
  const [pos, setPos] = React.useState<{ x: number; y: number } | null>(() => {
    try {
      const raw = localStorage.getItem(POS_KEY);
      return raw ? (JSON.parse(raw) as { x: number; y: number }) : null;
    } catch {
      return null;
    }
  });
  const [dragging, setDragging] = React.useState(false);

  React.useEffect(() => {
    try {
      if (pos) localStorage.setItem(POS_KEY, JSON.stringify(pos));
    } catch {
      /* ignore */
    }
  }, [pos]);

  // Keep the bar inside the chart when the window is resized
  React.useEffect(() => {
    const onResize = () =>
      setPos((p) => {
        if (!p) return p;
        const root = rootRef.current;
        const pr = parentRect();
        if (!root || !pr) return p;
        const r = root.getBoundingClientRect();
        return {
          x: clamp(p.x, 0, Math.max(0, pr.width - r.width)),
          y: clamp(p.y, 0, Math.max(0, pr.height - r.height)),
        };
      });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const parentRect = () => {
    const parent = rootRef.current?.parentElement as HTMLElement | null;
    return parent ? parent.getBoundingClientRect() : null;
  };

  const startDrag = (e: React.PointerEvent) => {
    const root = rootRef.current;
    const pr = parentRect();
    if (!root || !pr) return;
    e.preventDefault();
    const r = root.getBoundingClientRect();
    dragRef.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height };
    setDragging(true);
    setPos({ x: r.left - pr.left, y: r.top - pr.top });
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const moveDrag = (e: React.PointerEvent) => {
    const d = dragRef.current;
    const pr = parentRect();
    if (!d || !pr) return;
    setPos({
      x: clamp(e.clientX - pr.left - d.dx, 0, Math.max(0, pr.width - d.w)),
      y: clamp(e.clientY - pr.top - d.dy, 0, Math.max(0, pr.height - d.h)),
    });
  };

  const endDrag = () => {
    dragRef.current = null;
    setDragging(false);
  };

  return (
    <div
      ref={rootRef}
      className="pointer-events-auto absolute z-30"
      style={
        pos
          ? { left: pos.x, top: pos.y }
          : { left: '50%', bottom: 10, transform: 'translateX(-50%)' }
      }
    >
      <div
        className={`flex items-center gap-0.5 rounded-[4px] border border-[#2a2e39] bg-[#1e222d]/95 px-1 py-1 shadow-[0_4px_18px_rgba(0,0,0,0.5)] backdrop-blur ${
          dragging ? 'ring-1 ring-[#2962ff]' : ''
        }`}
      >
        <button
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          title="Drag to move the replay bar"
          className="grid h-7 w-4 cursor-grab place-items-center rounded text-[#5d606b] hover:text-[#b2b5be] active:cursor-grabbing"
        >
          <GripVertical size={12} />
        </button>

        <button
          onClick={onPlayPause}
          className="grid h-7 w-7 place-items-center rounded-full bg-[#2962ff] text-white transition hover:bg-[#1e53e5]"
          title={playing ? 'Pause (Space)' : 'Play (Space)'}
        >
          {playing ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" className="ml-[1px]" />}
        </button>
        <button
          onClick={onStep}
          className="grid h-7 w-7 place-items-center rounded text-[#b2b5be] hover:bg-[#2a2e39] hover:text-white"
          title="Step forward one bar (→)"
        >
          <StepForward size={14} />
        </button>
        <button
          onClick={onJumpToEnd}
          className="grid h-7 w-7 place-items-center rounded text-[#b2b5be] hover:bg-[#2a2e39] hover:text-white"
          title="Jump forward 10 bars"
        >
          <SkipForward size={14} />
        </button>
        <button
          onClick={onJumpToCut}
          className="grid h-7 w-7 place-items-center rounded text-[#b2b5be] hover:bg-[#2a2e39] hover:text-white"
          title="Back to the replay cut point"
        >
          <RotateCcw size={13} />
        </button>

        <div className="mx-0.5 h-4 w-px bg-[#2a2e39]" />

        <div className="relative">
          <button
            onClick={() => setSpeedOpen((v) => !v)}
            className="flex h-7 items-center gap-1 rounded px-1.5 text-[11px] text-[#d1d4dc] tabular-nums hover:bg-[#2a2e39]"
            title="Replay speed"
          >
            <Gauge size={13} />
            {speed}×
          </button>
          {speedOpen && (
            <div className="absolute bottom-9 left-0 z-40 w-32 rounded-[4px] border border-[#2a2e39] bg-[#1e222d] py-1 text-[11px] shadow-2xl">
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    onSpeed(s);
                    setSpeedOpen(false);
                  }}
                  className={`block w-full px-3 py-[3px] text-left hover:bg-[#2a2e39] ${
                    speed === s ? 'text-white' : 'text-[#b2b5be]'
                  }`}
                >
                  {s}× {s <= 1 ? '/ sec' : 'bars / sec'}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mx-0.5 h-4 w-px bg-[#2a2e39]" />

        <div className="flex items-baseline gap-1.5 px-1 text-[11px] tabular-nums">
          <span className="text-[#d1d4dc]">{formatFullTime(time, timezone)}</span>
          <span className="text-[#787b86]">{Math.max(0, Math.ceil(countdown))}s</span>
        </div>

        <div className="mx-0.5 h-4 w-px bg-[#2a2e39]" />

        <button
          onClick={onToggleActive}
          className={`h-7 rounded px-1.5 text-[10px] font-semibold tracking-wide ${
            active ? 'bg-[#2a2e39] text-[#ff9800]' : 'bg-[#2962ff] text-white'
          }`}
          title="Toggle Bar Replay mode"
        >
          {active ? 'REPLAY' : 'REPLAY OFF'}
        </button>

        <span className="ml-1 mr-1 flex items-center gap-0.5 text-[10px] text-[#787b86] tabular-nums">
          <FastForward size={10} />
          {progressPct.toFixed(0)}%
        </span>
      </div>
    </div>
  );
}

export default React.memo(ReplayBar);
