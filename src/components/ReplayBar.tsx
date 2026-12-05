import React from 'react';
import {
  Play,
  Pause,
  SkipForward,
  RotateCcw,
  FastForward,
  Gauge,
  CalendarClock,
  StepForward,
} from 'lucide-react';
import { formatFullTime, formatTimeHHMM } from '../engine/format';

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
  return (
    <div className="pointer-events-auto absolute bottom-3 left-1/2 z-30 -translate-x-1/2">
      <div className="flex items-center gap-1 rounded-lg border border-[#2a2e39] bg-[#1e222d]/97 px-2 py-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.55)] backdrop-blur">
        <button
          onClick={onPlayPause}
          className="grid h-8 w-8 place-items-center rounded-full bg-[#2962ff] text-white transition hover:bg-[#1e53e5]"
          title={playing ? 'Pause (Space)' : 'Play (Space)'}
        >
          {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" className="ml-0.5" />}
        </button>
        <button
          onClick={onStep}
          className="grid h-7 w-7 place-items-center rounded text-[#b2b5be] hover:bg-[#2a2e39] hover:text-white"
          title="Step forward one bar (→)"
        >
          <StepForward size={15} />
        </button>
        <button
          onClick={onJumpToEnd}
          className="grid h-7 w-7 place-items-center rounded text-[#b2b5be] hover:bg-[#2a2e39] hover:text-white"
          title="Jump forward 10 bars"
        >
          <SkipForward size={15} />
        </button>
        <button
          onClick={onJumpToCut}
          className="grid h-7 w-7 place-items-center rounded text-[#b2b5be] hover:bg-[#2a2e39] hover:text-white"
          title="Back to the replay cut point"
        >
          <RotateCcw size={14} />
        </button>

        <div className="mx-1 h-5 w-px bg-[#2a2e39]" />

        <div className="relative">
          <button
            onClick={() => setSpeedOpen((v) => !v)}
            className="flex items-center gap-1 rounded px-2 py-1 text-[12px] text-[#d1d4dc] hover:bg-[#2a2e39]"
            title="Replay speed"
          >
            <Gauge size={14} />
            {speed}×
          </button>
          {speedOpen && (
            <div className="absolute bottom-10 left-0 z-40 w-28 rounded-md border border-[#2a2e39] bg-[#1e222d] py-1 shadow-2xl">
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    onSpeed(s);
                    setSpeedOpen(false);
                  }}
                  className={`block w-full px-3 py-1 text-left text-[12px] hover:bg-[#2a2e39] ${
                    speed === s ? 'text-white' : 'text-[#b2b5be]'
                  }`}
                >
                  {s}× {s <= 1 ? '(1 bar/sec)' : `(${s} bars/sec)`}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mx-1 h-5 w-px bg-[#2a2e39]" />

        <div className="flex min-w-[172px] flex-col px-1 leading-tight">
          <span className="text-[11px] font-medium text-[#d1d4dc] tabular-nums">
            {formatFullTime(time, timezone)}
          </span>
          <span className="flex items-center gap-1 text-[10px] text-[#787b86] tabular-nums">
            <CalendarClock size={10} />
            {formatTimeHHMM(time, timezone)} · {Math.max(0, Math.ceil(countdown))}s left
          </span>
        </div>

        <div className="mx-1 h-5 w-px bg-[#2a2e39]" />

        <button
          onClick={onToggleActive}
          className={`rounded px-2 py-1 text-[11px] font-semibold ${
            active ? 'bg-[#2a2e39] text-[#ff9800]' : 'bg-[#2962ff] text-white'
          }`}
          title="Toggle Bar Replay mode"
        >
          {active ? 'Replay ON' : 'Bar Replay'}
        </button>

        <div className="ml-1 hidden items-center gap-1 text-[10px] text-[#787b86] sm:flex">
          <FastForward size={11} />
          {progressPct.toFixed(0)}%
        </div>
      </div>
    </div>
  );
}

export default React.memo(ReplayBar);
