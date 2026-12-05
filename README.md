# NQ1! — TradingView-style Bar Replay & Backtester

A pixel-faithful, TradingView dark-theme workstation built **only** for backtesting the E-mini Nasdaq-100
continuous contract (`NQ1!`) — bar replay, fluid intra-bar price action, paper trading, on-chart risk/reward
tools and a persistent trade journal. Everything runs in the browser; there is no backend.

## Highlights

**Bar Replay, the way it should feel**
- Play / pause, 0.5×–64× speed, step one bar, back to the cut point.
- The forming candle is generated **tick-by-tick** from a deterministic 48-waypoint intra-bar path, so price
  slides smoothly, wicks grow, and the live price / PnL tick up and down — like ATAS X or MotiveWave — instead
  of whole bars popping in.
- Every crossed tick price is fed to the execution engine, so limit orders, stop orders, TP and SL brackets fill
  at the exact price they were touched (and whichever of TP/SL is closer first wins inside a tick).
- Zero lookahead: the chart only ever sees bars up to the replay cursor, on every timeframe.

**Instrument**
- `NQ1!` only — tick size `0.25`, `$5.00`/tick, `$20.00`/point, manual contract sizing (1–500).

**Paper trading**
- Market / Limit / Stop tickets, TP/SL in ticks, one-click risk presets, synthetic depth-of-market ladder.
- On-chart bracket lines: entry, TP and SL with `$` PnL pills, `✕` to remove a bracket or close the position
  from the chart, draggable TP/SL lines, live unrealised PnL badge.
- Scale in, partial close, reverse, flatten. Commission per side is applied to the balance.
- Positions table, working orders, closed trade log with editable notes + setup tags, account summary,
  equity curve, and session-journal statistics (win rate, profit factor, expectancy, avg R, max drawdown).

**Charting**
- HTML5 canvas engine: candles / hollow candles / bars / line / area, volume, pan, wheel zoom at the cursor,
  price-axis drag, crosshair with axis tags, live price line with pulsing tick dot and bar countdown.
- Timeframes 1m · 3m · 5m · 15m · 30m · 1h · 4h · 1D, aggregated from the 1-minute base with no repainting.
- Timezone switcher in the bottom-right corner of the time axis (UTC, New York, Chicago, Los Angeles, London,
  Berlin, Rome, Tokyo, Hong Kong, Singapore, Sydney, exchange time).
- Drawings: trendline, ray, horizontal line / ray, vertical line, rectangle (FVG box), Fibonacci retracement,
  brush/path, text, measure — plus the TradingView-style **Long / Short Position** risk-reward tool with shaded
  profit/loss zones, risk-reward badge, ticks/points/dollar readout, draggable handles and **Create order**.

**Sessions & data**
- Multiple named backtest sessions stored in IndexedDB, each with its own balance, replay cursor, open position,
  working orders, trade history, drawings, timeframe and timezone.
- Bundled real CME `NQ` history: 83,919 one-minute bars (20 Jan – 15 Apr 2026) plus 4,871 one-hour bars of prior
  structure (Mar 2025 – Jan 2026) so the 1h/4h/1D charts have context.
- **Go to date** jumps the replay cursor to any minute; CSV/TXT import (TradingView, NinjaTrader, Databento,
  MetaTrader, TopstepX layouts auto-detected) is parsed, persisted in IndexedDB and merged into the chart.
- Export the trade log to CSV.

## Usage

```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # production build
```

Press **Play** in the replay bar at the bottom centre. `Space` toggles play/pause, `→` steps one bar, `Esc`
cancels the active drawing tool, `Delete` removes the selected drawing, right-click removes a drawing under the
cursor, double-click the chart resets the view.

## Architecture

```
src/
  engine/
    tickSimulator.ts   deterministic per-bar price path + intra-bar snapshot evaluation
    resampler.ts       binary decoding, CSV parsing, zero-lookahead multi-timeframe aggregation
    executionEngine.ts fills, partial closes, reversals, bracket + working-order triggering
    db.ts              IndexedDB stores (sessions, imported datasets)
    dataLoader.ts      bundled history + CSV import merge
    format.ts          timezone-aware formatting helpers
  components/
    TVChart.tsx        canvas chart, drawings, positions, replay overlays
    TopToolbar.tsx     symbol, timeframes, chart style, go-to, data, sessions, price, timezone
    DrawingSidebar.tsx left drawing rail
    ReplayBar.tsx      floating replay controller
    OrderPanel.tsx     order ticket, brackets, DOM ladder, position card
    BottomPanel.tsx    positions / orders / history / journal / account / sessions
    EquityCurve.tsx    canvas equity curve
    Dialogs.tsx        go-to-date and historical-data dialogs
  App.tsx              replay clock (rAF), execution wiring, session persistence
  types.ts             shared types, NQ contract spec
public/data/           bundled binary NQ history
```
