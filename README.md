# NQ1! — TradingView-style Bar Replay & Backtester

A pixel-faithful, TradingView dark-theme workstation built **only** for backtesting the E-mini Nasdaq-100
continuous contract (`NQ1!`) — bar replay, fluid intra-bar price action, paper trading, on-chart risk/reward
tools and a persistent trade journal. Everything runs in the browser; there is no backend.

## Highlights

**Bar Replay, the way it should feel**
- Play / pause, 0.5×–64× speed, step one bar, back to the cut point.
- The forming candle is generated **tick-by-tick** from a deterministic 48-waypoint intra-bar path, and printed
  as discrete tape: eight jittered prints per bar, so the price holds, then snaps a few ticks, while wicks grow
  and the live price / PnL step with it — the rough, chunky motion of a real replay rather than a smooth glide.
- Every crossed tick price is fed to the execution engine, so limit orders, stop orders, TP and SL brackets fill
  at the exact price they were touched (and whichever of TP/SL is closer first wins inside a tick).
- Zero lookahead: the chart only ever sees bars up to the replay cursor, on every timeframe.

**Instrument**
- `NQ1!` only — tick size `0.25`, `$5.00`/tick, `$20.00`/point, manual contract sizing (1–500).

**Paper trading**
- TradingView-style trading panel: flat blue BUY / red SELL with bid/ask, order-type selector, contract
  quantity stepper, limit/stop price, TP/SL price fields with tick offsets, risk/reward preview and a
  bid/ask depth-of-market ladder.
- On-chart bracket lines: entry, TP and SL with `$` PnL pills, `✕` to remove a bracket or close the position
  from the chart, draggable TP/SL lines, live unrealised PnL badge.
- Scale in, partial close, reverse, flatten. Commission per side is applied to the balance.
- Positions table, working orders, closed trade log with editable notes + setup tags, account summary,
  equity curve, and session-journal statistics (win rate, profit factor, expectancy, avg R, max drawdown).

**Charting**
- HTML5 canvas engine: candles / hollow candles / bars / line / area, volume, free panning, TradingView-style
  navigation (wheel scrolls through time, Ctrl/⌘ + wheel zooms at the cursor, drag the price axis to stretch
  price, drag the time axis to stretch time, double-click the price axis to reset), crosshair with axis tags,
  live price line with axis tag, bar countdown and a TradingView-style clock + UTC offset in the time axis.
  Scales use TradingView's own 12 px UI font stack for crisp, native-looking numerals and share the chart
  background (no grey axis column, no separator line). Executions are marked exactly like TradingView: a stroked
  **blue up arrow for buys** below the fill and a **red down arrow for sells** above it, each with a
  `14 @ 27,008.8` label. Marks past the replay cursor are deleted for good when you rewind, so scrubbing
  back and forward never resurrects them.
- Orders and positions are drawn TradingView-style, 1:1 with the platform: working orders get a dashed
  **buy = blue / sell = red** line, a pointed-tab `14 | Sell limit` label and a matching outlined price tag on the
  scale; an open position shows a filled qty chip butted against an outlined P&L chip (`-1,737.40 USD`) on its
  solid entry line, with a filled price tag. Labels sit just left of the price scale, exactly like TradingView.
  Take-profit and stop-loss brackets keep their green / red identity.
- Click an order line (or its label) to select it: everything else dims, a ⊖ button cancels the order and the line
  can be dragged up/down — it re-prices on the tick grid, the scale tag follows live, and releasing commits the exact
  drop point and un-dims the rest of the chart. Clicking the qty number on an order label opens an inline editor so
  the order size can be changed on the spot.
- The trading panel and the bottom panel are freely resizable by dragging their splitters — anywhere from a
  sliver down to **completely collapsed** (0 px, panel disappears, chart takes the whole window) up to almost the
  full viewport. Sizes persist in localStorage and re-clamp on window resize.
  The default look is TradingView's black theme: `#000` background, monochrome `#d1d4dc` candles, thin vertical
  rules only on session / month boundaries (like TradingView) and no horizontal grid lines.
- TradingView-style left drawing rail: 44 px, flat hover states, thin line glyphs for every tool, with magnet,
  lock, hide-all and clear-all grouped at the bottom.
- Right-click anywhere on the chart for a TradingView-style context menu: place a **buy/sell limit order at the
  clicked price**, open candle colors or the full chart settings, reset the view, or remove a drawing. Double-
  clicking the candles jumps straight to the candle-colors tab of the settings dialog.
- Range buttons (`1D 5D 1M 3M 6M 1Y All`) zoom the visible window to the last day/week/month/… of data.
- Floating replay bar: compact, centred by default, draggable anywhere over the chart (drag the grip), position
  remembered across reloads. Playing, stepping or rewinding never repositions a chart you scrolled: the view only
  follows the live edge while you are parked on it — pan back in time or scroll ahead into empty space and your
  view stays exactly where you left it.
- Full **Chart settings** dialog (gear in the toolbar or "Chart settings…" in the chart-style menu):
  background and horizontal/vertical grid colors (toggled separately), candle body/wick/border colors with
  themes, what to show (grid, watermark, volume, status line, countdown, timezone label, price line/tag,
  crosshair style), price-label density and scale margins, and the mouse-wheel behaviour. Settings persist in
  localStorage. The preview swatch updates live and the palettes include the TradingView grey candle theme.
- Timeframes 1m · 3m · 5m · 15m · 30m · 1h · 4h · 1D, aggregated from the 1-minute base with no repainting.
- Timezone switcher in the toolbar plus the live clock/`UTC±n` offset at the right end of the time axis (UTC,
  New York, Chicago, Los Angeles, London, Berlin, Rome, Tokyo, Hong Kong, Singapore, Sydney, exchange time).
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

**Phone layout**
- Under 900px the resizable desktop panels are gone: the chart is full-bleed and every control is frosted
  "liquid glass" — a white gradient fill, heavy backdrop blur, a bright top edge and a soft shadow.
- Touch: one finger pans, **two fingers pinch to zoom** (and slide the window), tap the price column head to step
  the replay forward, the round arrow to step back.
- Buy / sell bar on top: draggable by its six-dot handle, red / blue pills showing the two levels 41.00 points
  apart, a taller size box in the middle (distance above, quantity below) and an outlined `…` that hides it.
  Under it: the object counter on the left and a chevron at the head of the price column that steps the replay
  forward. The round arrow bottom-left steps back (and enters replay if needed).
- Bottom bar: account chip, symbol, interval, then drawings / buy-sell toggle / menu. `Drawings` and the analysis hub open
  as sheets: tool cards, chart settings, chart type, interval, go-to-date, import, hide controls, replay controls
  (play, speed, jump) and paper trading (position + flatten, working orders + cancel, recent trades).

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

## Hosting

The app is a fully static bundle — no server, no database, everything (including the bundled NQ history and your
saved sessions in IndexedDB) lives in the browser.

```bash
npm run build          # -> dist/
npm run site           # serves dist/ on http://0.0.0.0:8080
```

`vite.config.ts` uses a relative `base`, so the same `dist/` works at the domain root, in the sandbox preview, and
under a sub-path such as `https://<user>.github.io/mask/`.

**.github/workflows/deploy.yml** builds and publishes `dist/` to GitHub Pages on every push to `main`:
**https://fixedlook.github.io/mask/**

The repository is public and Pages is enabled with Source = *GitHub Actions*. The `github-pages` environment only
allows deployments from `main` (Settings → Environments → github-pages → deployment branches), so land changes on
`main` to publish them.
