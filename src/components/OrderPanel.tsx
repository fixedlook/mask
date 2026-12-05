import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Shield, Target, X, Minus, Plus, Crosshair } from 'lucide-react';
import {
  NQ_SPEC,
  OpenPosition,
  OrderSide,
  OrderType,
  WorkingOrder,
  formatUSD,
  snapToTick,
} from '../types';

interface Props {
  lastPrice: number | null;
  position: OpenPosition | null;
  workingOrders: WorkingOrder[];
  balance: number;
  startingBalance: number;
  unrealized: number;
  dailyPnl: number;
  onPlaceOrder: (
    side: OrderSide,
    type: OrderType,
    qty: number,
    limitPrice: number | null,
    tpTicks: number | null,
    slTicks: number | null
  ) => void;
  onFlatten: () => void;
  onModifyPosition: (patch: Partial<OpenPosition>) => void;
  onCancelOrder: (id: string) => void;
  defaultQty: number;
  onQtyChange: (q: number) => void;
  disabled?: boolean;
}

const RISK_PRESETS = [10, 20, 40, 60];

function OrderPanel({
  lastPrice,
  position,
  workingOrders,
  balance,
  startingBalance,
  unrealized,
  dailyPnl,
  onPlaceOrder,
  onFlatten,
  onModifyPosition,
  onCancelOrder,
  defaultQty,
  onQtyChange,
  disabled,
}: Props) {
  const [tab, setTab] = useState<OrderType>('market');
  const [qty, setQty] = useState(defaultQty);
  const [limitOffset, setLimitOffset] = useState(0);
  const [tpTicks, setTpTicks] = useState<number | ''>(40);
  const [slTicks, setSlTicks] = useState<number | ''>(20);
  const [useTp, setUseTp] = useState(true);
  const [useSl, setUseSl] = useState(true);

  React.useEffect(() => setQty(defaultQty), [defaultQty]);

  const price = lastPrice ?? 0;
  const orderPrice =
    tab === 'market' ? price : tab === 'limit' ? snapToTick(price + limitOffset * 0.25 * (limitOffset > 0 ? 1 : 1)) : snapToTick(price + limitOffset * 0.25);

  const setQtySafe = (q: number) => {
    const v = Math.max(1, Math.min(500, Math.round(q)));
    setQty(v);
    onQtyChange(v);
  };

  const submit = (side: OrderSide) => {
    onPlaceOrder(
      side,
      tab,
      qty,
      tab === 'market' ? null : snapToTick(orderPrice),
      useTp && tpTicks !== '' ? Number(tpTicks) : null,
      useSl && slTicks !== '' ? Number(slTicks) : null
    );
  };

  // Synthetic DOM around the current price (deterministic sizes)
  const dom = useMemo(() => {
    if (!price) return [];
    const rows: { price: number; bid: number; ask: number }[] = [];
    const center = Math.round(price / 0.25) * 0.25;
    for (let i = 8; i >= -7; i--) {
      const p = center + i * 0.25;
      const seed = Math.abs(Math.sin(p * 12.9898) * 43758.5453);
      const size = Math.round(8 + (seed % 1) * 120);
      const seed2 = Math.abs(Math.sin(p * 78.233) * 12345.6789);
      const size2 = Math.round(8 + (seed2 % 1) * 120);
      rows.push({ price: p, bid: size, ask: size2 });
    }
    return rows;
  }, [price]);

  const upnlPct = position
    ? ((unrealized + position.realizedPartialPnl) / Math.max(1, Math.abs(position.avgEntry * NQ_SPEC.pointValue * position.qty))) * 100
    : 0;

  return (
    <div className="flex w-[268px] flex-none flex-col border-l border-tv-border bg-tv-panel text-[#d1d4dc]">
      <div className="flex items-center justify-between border-b border-tv-border px-3 py-2">
        <span className="text-[12px] font-semibold uppercase tracking-wide text-tv-muted">
          Order Ticket
        </span>
        <span className="rounded bg-[#2a2e39] px-1.5 py-0.5 text-[10px] font-bold">NQ1!</span>
      </div>

      {/* price strip */}
      <div className="flex items-center justify-between px-3 py-1.5 text-[11px]">
        <span className="text-[#f23645] tabular-nums">
          BID {price ? (snapToTick(price) - 0.25).toFixed(2) : '—'}
        </span>
        <span className="text-[13px] font-bold tabular-nums text-white">
          {price ? price.toFixed(2) : '—'}
        </span>
        <span className="text-[#089981] tabular-nums">
          ASK {price ? (snapToTick(price) + 0.25).toFixed(2) : '—'}
        </span>
      </div>

      {/* account mini */}
      <div className="mx-2 mb-2 grid grid-cols-3 gap-1 rounded-md bg-[#131722] px-2 py-1.5 text-center">
        <div>
          <div className="text-[9px] uppercase text-tv-muted">Equity</div>
          <div className="text-[11px] font-semibold tabular-nums">{formatUSD(balance + unrealized)}</div>
        </div>
        <div>
          <div className="text-[9px] uppercase text-tv-muted">Open P/L</div>
          <div
            className="text-[11px] font-semibold tabular-nums"
            style={{ color: unrealized >= 0 ? '#089981' : '#f23645' }}
          >
            {formatUSD(unrealized, true)}
          </div>
        </div>
        <div>
          <div className="text-[9px] uppercase text-tv-muted">Day P/L</div>
          <div
            className="text-[11px] font-semibold tabular-nums"
            style={{ color: dailyPnl >= 0 ? '#089981' : '#f23645' }}
          >
            {formatUSD(dailyPnl, true)}
          </div>
        </div>
      </div>

      {disabled && (
        <div className="mx-2 mb-2 rounded bg-[#2a2e39] px-2 py-1 text-[10px] text-[#ff9800]">
          Enable Bar Replay to place orders
        </div>
      )}

      {/* order type tabs */}
      <div className="mx-2 mb-2 flex rounded-md bg-[#131722] p-0.5">
        {(['market', 'limit', 'stop'] as OrderType[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 rounded py-1 text-[11px] font-semibold capitalize transition ${
              tab === t ? 'bg-[#2a2e39] text-white' : 'text-[#787b86] hover:text-white'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* quantity */}
      <div className="mx-2 mb-2">
        <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-wide text-tv-muted">
          <span>Quantity (contracts)</span>
          <span className="normal-case text-[10px] text-tv-muted">
            {qty * NQ_SPEC.tickValue * 4} $ / point
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            className="grid h-7 w-7 place-items-center rounded bg-[#131722] hover:bg-[#2a2e39]"
            onClick={() => setQtySafe(qty - 1)}
          >
            <Minus size={13} />
          </button>
          <input
            type="number"
            min={1}
            value={qty}
            onChange={(e) => setQtySafe(parseInt(e.target.value, 10) || 1)}
            className="h-7 w-full rounded bg-[#131722] px-2 text-center text-[12px] font-semibold tabular-nums outline-none ring-1 ring-transparent focus:ring-[#2962ff]"
          />
          <button
            className="grid h-7 w-7 place-items-center rounded bg-[#131722] hover:bg-[#2a2e39]"
            onClick={() => setQtySafe(qty + 1)}
          >
            <Plus size={13} />
          </button>
        </div>
        <div className="mt-1 flex gap-1">
          {[1, 2, 5, 10].map((q) => (
            <button
              key={q}
              onClick={() => setQtySafe(q)}
              className={`flex-1 rounded py-0.5 text-[10px] ${
                qty === q ? 'bg-[#2962ff] text-white' : 'bg-[#131722] text-[#b2b5be] hover:bg-[#2a2e39]'
              }`}
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* limit price */}
      {tab !== 'market' && (
        <div className="mx-2 mb-2">
          <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-wide text-tv-muted">
            <span>{tab === 'limit' ? 'Limit price' : 'Stop price'}</span>
            <button
              onClick={() => setLimitOffset(0)}
              className="normal-case text-[10px] text-[#2962ff] hover:underline"
            >
              Reset
            </button>
          </div>
          <div className="flex items-center gap-1">
            <button
              className="grid h-7 w-7 place-items-center rounded bg-[#131722] hover:bg-[#2a2e39]"
              onClick={() => setLimitOffset((o) => o - 1)}
            >
              <Minus size={13} />
            </button>
            <div className="flex h-7 flex-1 items-center justify-center rounded bg-[#131722] text-[12px] font-semibold tabular-nums">
              {orderPrice.toFixed(2)}
            </div>
            <button
              className="grid h-7 w-7 place-items-center rounded bg-[#131722] hover:bg-[#2a2e39]"
              onClick={() => setLimitOffset((o) => o + 1)}
            >
              <Plus size={13} />
            </button>
          </div>
          <div className="mt-1 text-right text-[10px] text-tv-muted tabular-nums">
            {limitOffset === 0 ? 'at market' : `${Math.abs(limitOffset)} ticks ${limitOffset > 0 ? 'above' : 'below'}`}
          </div>
        </div>
      )}

      {/* brackets */}
      <div className="mx-2 mb-2 space-y-1.5">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setUseTp((v) => !v)}
            className={`grid h-5 w-5 place-items-center rounded ${
              useTp ? 'bg-[#089981] text-white' : 'bg-[#131722] text-[#787b86]'
            }`}
            title="Take profit"
          >
            <Target size={12} />
          </button>
          <span className="w-9 text-[10px] text-tv-muted">TP</span>
          <input
            type="number"
            value={tpTicks}
            onChange={(e) => setTpTicks(e.target.value === '' ? '' : Math.max(1, parseInt(e.target.value, 10)))}
            className="h-6 w-14 rounded bg-[#131722] px-1.5 text-right text-[11px] tabular-nums outline-none focus:ring-1 focus:ring-[#089981]"
          />
          <span className="text-[10px] text-tv-muted">ticks</span>
          <span className="ml-auto text-[10px] tabular-nums text-[#089981]">
            {useTp && tpTicks !== '' ? `+$${(Number(tpTicks) * NQ_SPEC.tickValue * qty).toFixed(0)}` : '—'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setUseSl((v) => !v)}
            className={`grid h-5 w-5 place-items-center rounded ${
              useSl ? 'bg-[#f23645] text-white' : 'bg-[#131722] text-[#787b86]'
            }`}
            title="Stop loss"
          >
            <Shield size={12} />
          </button>
          <span className="w-9 text-[10px] text-tv-muted">SL</span>
          <input
            type="number"
            value={slTicks}
            onChange={(e) => setSlTicks(e.target.value === '' ? '' : Math.max(1, parseInt(e.target.value, 10)))}
            className="h-6 w-14 rounded bg-[#131722] px-1.5 text-right text-[11px] tabular-nums outline-none focus:ring-1 focus:ring-[#f23645]"
          />
          <span className="text-[10px] text-tv-muted">ticks</span>
          <span className="ml-auto text-[10px] tabular-nums text-[#f23645]">
            {useSl && slTicks !== '' ? `-$${(Number(slTicks) * NQ_SPEC.tickValue * qty).toFixed(0)}` : '—'}
          </span>
        </div>
        <div className="flex gap-1">
          {RISK_PRESETS.map((r) => (
            <button
              key={r}
              onClick={() => {
                setSlTicks(r);
                setTpTicks(r * 2);
                setUseSl(true);
                setUseTp(true);
              }}
              className="flex-1 rounded bg-[#131722] py-0.5 text-[9px] text-tv-muted hover:bg-[#2a2e39] hover:text-white"
            >
              1:{r === 20 ? '2' : r === 40 ? '1' : r === 10 ? '4' : '3'}
            </button>
          ))}
        </div>
      </div>

      {/* buy / sell */}
      <div className="mx-2 grid grid-cols-2 gap-1.5">
        <button
          disabled={disabled || !price}
          onClick={() => submit('sell')}
          className="flex flex-col items-center rounded bg-[#f23645] py-1.5 text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="flex items-center gap-1 text-[12px] font-bold">
            <ArrowDown size={13} /> SELL
          </span>
          <span className="text-[10px] opacity-90 tabular-nums">
            {price ? (snapToTick(price) - 0.25).toFixed(2) : '—'}
          </span>
        </button>
        <button
          disabled={disabled || !price}
          onClick={() => submit('buy')}
          className="flex flex-col items-center rounded bg-[#089981] py-1.5 text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="flex items-center gap-1 text-[12px] font-bold">
            <ArrowUp size={13} /> BUY
          </span>
          <span className="text-[10px] opacity-90 tabular-nums">
            {price ? (snapToTick(price) + 0.25).toFixed(2) : '—'}
          </span>
        </button>
      </div>

      {/* live position */}
      {position && (
        <div className="mx-2 mt-2 rounded-md border border-[#2a2e39] bg-[#131722] p-2">
          <div className="mb-1 flex items-center justify-between">
            <span
              className="flex items-center gap-1 text-[11px] font-bold"
              style={{ color: position.side === 'long' ? '#089981' : '#f23645' }}
            >
              {position.side === 'long' ? <ArrowUp size={12} /> : <ArrowDown size={12} />}
              {position.side.toUpperCase()} {position.qty} NQ
            </span>
            <span className="text-[10px] tabular-nums text-tv-muted">
              @ {position.avgEntry.toFixed(2)}
            </span>
          </div>
          <div className="mb-1.5 flex items-center justify-between text-[11px] tabular-nums">
            <span className="text-tv-muted">Open P/L</span>
            <span style={{ color: unrealized >= 0 ? '#089981' : '#f23645' }}>
              {formatUSD(unrealized, true)} ({upnlPct.toFixed(2)}%)
            </span>
          </div>
          <div className="mb-1 grid grid-cols-2 gap-1">
            <div>
              <div className="text-[9px] uppercase text-[#089981]">Take profit</div>
              <input
                type="number"
                step={0.25}
                value={position.tp ?? ''}
                onChange={(e) =>
                  onModifyPosition({ tp: e.target.value === '' ? null : snapToTick(parseFloat(e.target.value)) })
                }
                placeholder="—"
                className="h-6 w-full rounded bg-[#1e222d] px-1 text-[11px] tabular-nums outline-none focus:ring-1 focus:ring-[#089981]"
              />
            </div>
            <div>
              <div className="text-[9px] uppercase text-[#f23645]">Stop loss</div>
              <input
                type="number"
                step={0.25}
                value={position.sl ?? ''}
                onChange={(e) =>
                  onModifyPosition({ sl: e.target.value === '' ? null : snapToTick(parseFloat(e.target.value)) })
                }
                placeholder="—"
                className="h-6 w-full rounded bg-[#1e222d] px-1 text-[11px] tabular-nums outline-none focus:ring-1 focus:ring-[#f23645]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <button
              onClick={() => onModifyPosition({ qty: Math.max(1, position.qty - 1) })}
              className="rounded bg-[#2a2e39] py-1 text-[10px] hover:bg-[#363a45]"
            >
              −1 contract
            </button>
            <button
              onClick={onFlatten}
              className="flex items-center justify-center gap-1 rounded bg-[#f23645] py-1 text-[10px] font-semibold text-white hover:brightness-110"
            >
              <X size={11} /> Flatten
            </button>
          </div>
        </div>
      )}

      {/* working orders */}
      {workingOrders.length > 0 && (
        <div className="mx-2 mt-2 rounded-md border border-[#2a2e39] bg-[#131722] p-2">
          <div className="mb-1 text-[9px] uppercase tracking-wide text-tv-muted">Working orders</div>
          {workingOrders.map((o) => (
            <div key={o.id} className="flex items-center justify-between py-0.5 text-[10px] tabular-nums">
              <span style={{ color: o.side === 'buy' ? '#089981' : '#f23645' }}>
                {o.side.toUpperCase()} {o.qty} · {o.type === 'limit' ? 'LMT' : 'STP'} {o.price.toFixed(2)}
              </span>
              <button onClick={() => onCancelOrder(o.id)} className="text-tv-muted hover:text-[#f23645]">
                <X size={11} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* DOM ladder */}
      <div className="mt-2 flex min-h-0 flex-1 flex-col border-t border-tv-border">
        <div className="flex items-center justify-between px-3 py-1 text-[9px] uppercase tracking-wide text-tv-muted">
          <span className="flex items-center gap-1">
            <Crosshair size={10} /> Depth of market
          </span>
          <span>Bid / Ask</span>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden px-2 pb-2">
          {dom.map((row) => {
            const isAsk = row.price > price;
            return (
              <div
                key={row.price}
                className="group relative flex h-[17px] items-center text-[10px] tabular-nums"
              >
                <div
                  className="absolute inset-y-0 left-0 bg-[#089981]/12"
                  style={{ width: `${Math.min(100, row.bid / 1.6)}%` }}
                />
                <div
                  className="absolute inset-y-0 right-0 bg-[#f23645]/12"
                  style={{ width: `${Math.min(100, row.ask / 1.6)}%` }}
                />
                <span className="relative z-10 w-10 text-[#089981]">{row.bid}</span>
                <button
                  className={`relative z-10 flex-1 text-center font-medium ${
                    isAsk ? 'text-[#f23645]' : 'text-[#089981]'
                  } group-hover:underline`}
                  onClick={() => {
                    setTab('limit');
                    const offset = Math.round((row.price - price) / 0.25);
                    setLimitOffset(offset);
                  }}
                >
                  {row.price.toFixed(2)}
                </button>
                <span className="relative z-10 w-10 text-right text-[#f23645]">{row.ask}</span>
              </div>
            );
          })}
        </div>
        <div className="border-t border-tv-border px-3 py-1 text-[9px] text-tv-muted">
          Starting balance {formatUSD(startingBalance)}
        </div>
      </div>
    </div>
  );
}

export default React.memo(OrderPanel);
