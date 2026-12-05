import React, { useEffect, useRef } from 'react';
import { ClosedTrade } from '../types';

interface Props {
  trades: ClosedTrade[];
  startingBalance: number;
  height?: number;
}

export default function EquityCurve({ trades, startingBalance, height = 84 }: Props) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = wrap.clientWidth;
    const h = height;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = '#2a2e39';
    ctx.beginPath();
    ctx.moveTo(0, h - 1);
    ctx.lineTo(w, h - 1);
    ctx.stroke();

    if (trades.length === 0) {
      ctx.fillStyle = '#787b86';
      ctx.font =
        '11px -apple-system, system-ui, BlinkMacSystemFont, "Segoe UI", Roboto, Ubuntu, "Helvetica Neue", Arial, sans-serif';
      ctx.fillText('No closed trades yet', 8, h / 2);
      return;
    }

    const chrono = [...trades].reverse();
    let eq = startingBalance;
    const series: number[] = [eq];
    for (const t of chrono) {
      eq += t.netPnl;
      series.push(eq);
    }
    const min = Math.min(...series);
    const max = Math.max(...series);
    const pad = Math.max(1, (max - min) * 0.12);
    const lo = min - pad;
    const hi = max + pad;
    const xFor = (i: number) => (i / Math.max(1, series.length - 1)) * (w - 2) + 1;
    const yFor = (v: number) => h - 2 - ((v - lo) / Math.max(1e-9, hi - lo)) * (h - 6);

    // baseline
    const y0 = yFor(startingBalance);
    ctx.strokeStyle = '#363a45';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.lineTo(w, y0);
    ctx.stroke();
    ctx.setLineDash([]);

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    const isUp = series[series.length - 1] >= startingBalance;
    grad.addColorStop(0, isUp ? 'rgba(8,153,129,0.35)' : 'rgba(242,54,69,0.35)');
    grad.addColorStop(1, 'rgba(8,153,129,0.0)');
    ctx.beginPath();
    ctx.moveTo(xFor(0), yFor(series[0]));
    series.forEach((v, i) => ctx.lineTo(xFor(i), yFor(v)));
    ctx.lineTo(xFor(series.length - 1), h);
    ctx.lineTo(xFor(0), h);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    series.forEach((v, i) => {
      const x = xFor(i);
      const y = yFor(v);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = isUp ? '#089981' : '#f23645';
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }, [trades, startingBalance, height]);

  return (
    <div ref={wrapRef} className="w-full">
      <canvas ref={ref} />
    </div>
  );
}
