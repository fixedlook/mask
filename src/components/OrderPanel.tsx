import React, { useMemo, useState } from 'react';
import { ChevronDown, X, Minus, Plus } from 'lucide-react';
import {
  NQ_SPEC,
  OpenPosition,
  OrderSide,
  OrderType,
  WorkingOrder,
  formatNQPrice,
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
  width?: number;
}

const BUY = '#2962ff';
const SELL = '#f23645';

function Field({
  label,
  children,
  suffix,
}: {
  label: string;
  children: React.ReactNode;
  suffix?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 py-[3px]">
      <span className="text-[11px] text-[#787b86]">{label}</span>
      <div className="flex items-center gap-1">
        {children}
        {suffix && <span className="text-[10px] text-[#787b86]">{suffix}</span>}
      </div>
    </div>
  );
}

const inputCls =
  'h-[26px] w-[92px] rounded-[3px] border border-[#363a45] bg-[#131722] px-2 text-right text-[11px] tabular-nums text-[#d1d4dc] outline-none focus:border-[#2962ff]';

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
  width,
}: Props) {
  const [orderType, setOrderType] = useState<OrderType>('market');
  const [qty, setQty] = useState(defaultQty);
  const [limitOffset, setLimitOffset] = useState(0);
  const [useTp, setUseTp] = useState(false);
  const [useSl, setUseSl] = useState(false);
  const [tpTicks, setTpTicks] = useState<number>(40);
  const [slTicks, setSlTicks] = useState<number>(20);

  React.useEffect(() => setQty(defaultQty), [defaultQty]);

  const price = lastPrice ?? 0;
  const lastTick = price ? snapToTick(price) : 0;
  const bid = lastTick ? lastTick - 0.25 : 0;
  const ask = lastTick ? lastTick + 0.25 : 0;
  const limitPrice = lastTick ? snapToTick(lastTick + limitOffset * 0.25) : 0;

  const setQtySafe = (q: number) => {
    const v = Math.max(1, Math.min(500, Math.round(q)));
    setQty(v);
    onQtyChange(v);
  };

  const submit = (side: OrderSide) => {
    onPlaceOrder(
      side,
      orderType,
      qty,
      orderType === 'market' ? null : limitPrice,
      useTp ? Math.max(1, tpTicks) : null,
      useSl ? Math.max(1, slTicks) : null
    );
  };

  // Deterministic depth-of-market ladder around the last price
  const dom = useMemo(() => {
    if (!price) return [];
    const rows: { price: number; bid: number; ask: number }[] = [];
    const center = Math.round(price / 0.25) * 0.25;
    for (let i = 8; i >= -7; i--) {
      const p = center + i * 0.25;
      const s1 = Math.abs(Math.sin(p * 12.9898) * 43758.5453) % 1;
      const s2 = Math.abs(Math.sin(p * 78.233) * 12345.6789) % 1;
      rows.push({ price: p, bid: Math.round(4 + s1 * 130), ask: Math.round(4 + s2 * 130) });
    }
    return rows;
  }, [price]);

  const upnlPct = position
    ? (unrealized / Math.max(1, Math.abs(position.avgEntry * NQ_SPEC.pointValue * position.qty))) * 100
    : 0;

  return (
    <div
      className="flex min-w-0 flex-none flex-col border-l border-[#2a2e39] bg-[#1e222d] text-[#d1d4dc]"
      style={{ width: width ?? 262 }}
    >
      {/* symbol header */}
      <div className="flex h-9 flex-none items-center justify-between border-b border-[#2a2e39] px-3">
        <div className="flex items-baseline gap-1.5">
          <span className="text-[13px] font-bold text-white">NQ1!</span>
          <span className="text-[10px] text-[#787b86]">CME_MINI · NQ</span>
        </div>
        <span className="rounded-[2px] bg-[#2a2e39] px-1 text-[9px] tracking-wide text-[#b2b5be]">PAPER</span>
      </div>

      {/* buy / sell — TradingView trading panel buttons */}
      <div className="grid flex-none grid-cols-2 gap-[2px] px-2 pt-2">
        <button
          disabled={disabled || !price}
          onClick={() => submit('sell')}
          className="group flex h-[52px] flex-col items-center justify-center rounded-[3px] bg-[#f23645] text-white transition-colors hover:bg-[#d92b38] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="text-[13px] font-bold leading-none tracking-wide">SELL</span>
          <span className="mt-[3px] text-[11px] leading-none tabular-nums opacity-90">
            {price ? formatNQPrice(bid) : '—'}
          </span>
        </button>
        <button
          disabled={disabled || !price}
          onClick={() => submit('buy')}
          className="group flex h-[52px] flex-col items-center justify-center rounded-[3px] bg-[#2962ff] text-white transition-colors hover:bg-[#1e53e5] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="text-[13px] font-bold leading-none tracking-wide">BUY</span>
          <span className="mt-[3px] text-[11px] leading-none tabular-nums opacity-90">
            {price ? formatNQPrice(ask) : '—'}
          </span>
        </button>
      </div>

      {/* account line */}
      <div className="flex flex-none items-center justify-between px-3 py-1.5 text-[10px] text-[#787b86]">
        <span>
          Equity <span className="text-[#d1d4dc] tabular-nums">{formatUSD(balance + unrealized)}</span>
        </span>
        <span>
          Open{' '}
          <span
            className="tabular-nums"
            style={{ color: unrealized >= 0 ? '#089981' : '#f23645' }}
          >
            {formatUSD(unrealized, true)}
          </span>
        </span>
        <span>
          Day{' '}
          <span className="tabular-nums" style={{ color: dailyPnl >= 0 ? '#089981' : '#f23645' }}>
            {formatUSD(dailyPnl, true)}
          </span>
        </span>
      </div>

      {disabled && (
        <div className="mx-2 mb-1 rounded-[3px] bg-[#2a2e39] px-2 py-1 text-[10px] text-[#ff9800]">
          Bar Replay is off — no order entry
        </div>
      )}

      {/* ticket */}
      <div className="flex-none border-t border-[#2a2e39] px-2 py-1.5">
        <Field label="Order type">
          <div className="relative">
            <select
              value={orderType}
              onChange={(e) => setOrderType(e.target.value as OrderType)}
              className="h-[26px] w-[92px] appearance-none rounded-[3px] border border-[#363a45] bg-[#131722] pl-2 pr-6 text-[11px] capitalize text-[#d1d4dc] outline-none focus:border-[#2962ff]"
            >
              <option value="market">Market</option>
              <option value="limit">Limit</option>
              <option value="stop">Stop</option>
            </select>
            <ChevronDown size={11} className="pointer-events-none absolute right-1.5 top-[7px] text-[#787b86]" />
          </div>
        </Field>

        <Field label="Quantity" suffix="contracts">
          <div className="flex items-center">
            <button
              onClick={() => setQtySafe(qty - 1)}
              className="grid h-[26px] w-[22px] place-items-center rounded-l-[3px] border border-r-0 border-[#363a45] bg-[#131722] text-[#787b86] hover:text-white"
            >
              <Minus size={11} />
            </button>
            <input
              type="number"
              min={1}
              value={qty}
              onChange={(e) => setQtySafe(parseInt(e.target.value, 10) || 1)}
              className="h-[26px] w-[48px] border-y border-[#363a45] bg-[#131722] text-center text-[11px] font-semibold tabular-nums text-white outline-none focus:border-[#2962ff]"
            />
            <button
              onClick={() => setQtySafe(qty + 1)}
              className="grid h-[26px] w-[22px] place-items-center rounded-r-[3px] border border-l-0 border-[#363a45] bg-[#131722] text-[#787b86] hover:text-white"
            >
              <Plus size={11} />
            </button>
          </div>
        </Field>

        <Field label="Price">
          <div className="flex items-center">
            <button
              onClick={() => setLimitOffset((o) => o - 1)}
              className="grid h-[26px] w-[22px] place-items-center rounded-l-[3px] border border-r-0 border-[#363a45] bg-[#131722] text-[#787b86] hover:text-white"
            >
              <Minus size={11} />
            </button>
            <button
              onClick={() => setLimitOffset(0)}
              className="h-[26px] w-[70px] border-y border-[#363a45] bg-[#131722] text-center text-[11px] tabular-nums text-[#d1d4dc] hover:text-white"
              title="Reset to last price"
            >
              {orderType === 'market' ? 'Market' : formatNQPrice(limitPrice)}
            </button>
            <button
              onClick={() => setLimitOffset((o) => o + 1)}
              className="grid h-[26px] w-[22px] place-items-center rounded-r-[3px] border border-l-0 border-[#363a45] bg-[#131722] text-[#787b86] hover:text-white"
            >
              <Plus size={11} />
            </button>
          </div>
        </Field>

        {/* brackets */}
        <div className="mt-1 border-t border-[#2a2e39] pt-1">
          <div className="flex items-center gap-[3px]">
            <button
              onClick={() => setUseTp((v) => !v)}
              className={`grid h-[15px] w-[15px] flex-none place-items-center rounded-[2px] border ${
                useTp ? 'border-[#089981] bg-[#089981]' : 'border-[#4c525e]'
              }`}
            >
              {useTp && <span className="text-[9px] leading-none text-white">✓</span>}
            </button>
            <span className="w-[62px] text-[11px] text-[#787b86]">Take profit</span>
            <input
              type="number"
              min={1}
              disabled={!useTp}
              value={useTp ? tpTicks : ''}
              placeholder="—"
              onChange={(e) => setTpTicks(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className={`h-[26px] w-[44px] rounded-[3px] border border-[#363a45] bg-[#131722] px-1.5 text-right text-[11px] tabular-nums text-[#089981] outline-none focus:border-[#089981] disabled:opacity-40`}
            />
            <span className="text-[10px] text-[#787b86]">t</span>
            <span className="w-[58px] text-right text-[10px] tabular-nums text-[#b2b5be]">
              {useTp ? formatNQPrice(snapToTick(lastTick + tpTicks * 0.25)) : '—'}
            </span>
          </div>
          <div className="mt-[3px] flex items-center gap-[3px]">
            <button
              onClick={() => setUseSl((v) => !v)}
              className={`grid h-[15px] w-[15px] flex-none place-items-center rounded-[2px] border ${
                useSl ? 'border-[#f23645] bg-[#f23645]' : 'border-[#4c525e]'
              }`}
            >
              {useSl && <span className="text-[9px] leading-none text-white">✓</span>}
            </button>
            <span className="w-[62px] text-[11px] text-[#787b86]">Stop loss</span>
            <input
              type="number"
              min={1}
              disabled={!useSl}
              value={useSl ? slTicks : ''}
              placeholder="—"
              onChange={(e) => setSlTicks(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className={`h-[26px] w-[44px] rounded-[3px] border border-[#363a45] bg-[#131722] px-1.5 text-right text-[11px] tabular-nums text-[#f23645] outline-none focus:border-[#f23645] disabled:opacity-40`}
            />
            <span className="text-[10px] text-[#787b86]">t</span>
            <span className="w-[58px] text-right text-[10px] tabular-nums text-[#b2b5be]">
              {useSl ? formatNQPrice(snapToTick(lastTick - slTicks * 0.25)) : '—'}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1 text-[9px] text-[#787b86]">
            <span>Risk</span>
            <span className="tabular-nums text-[#f23645]">
              {useSl ? formatUSD(-slTicks * NQ_SPEC.tickValue * qty) : '—'}
            </span>
            <span>· Reward</span>
            <span className="tabular-nums text-[#089981]">
              {useTp ? formatUSD(tpTicks * NQ_SPEC.tickValue * qty) : '—'}
            </span>
          </div>
        </div>
      </div>

      {/* open position */}
      {position && (
        <div className="mx-2 mb-1 flex-none rounded-[3px] border border-[#2a2e39] bg-[#131722] px-2 py-1.5">
          <div className="flex items-center justify-between">
            <span
              className="text-[11px] font-bold tracking-wide"
              style={{ color: position.side === 'long' ? BUY : SELL }}
            >
              {position.side === 'long' ? 'LONG' : 'SHORT'} {position.qty} NQ1!
            </span>
            <span className="text-[10px] tabular-nums text-[#787b86]">@ {formatNQPrice(position.avgEntry)}</span>
          </div>
          <div className="mt-0.5 flex items-center justify-between text-[11px] tabular-nums">
            <span className="text-[#787b86]">Open P/L</span>
            <span style={{ color: unrealized >= 0 ? '#089981' : '#f23645' }}>
              {formatUSD(unrealized, true)} ({upnlPct.toFixed(2)}%)
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1 text-[10px]">
            <span className="text-[#787b86]">TP</span>
            <input
              type="number"
              step={0.25}
              value={position.tp ?? ''}
              placeholder="—"
              onChange={(e) =>
                onModifyPosition({ tp: e.target.value === '' ? null : snapToTick(parseFloat(e.target.value)) })
              }
              className="h-[22px] w-full rounded-[2px] border border-[#363a45] bg-[#1e222d] px-1.5 text-right tabular-nums text-[#089981] outline-none focus:border-[#089981]"
            />
            <span className="text-[#787b86]">SL</span>
            <input
              type="number"
              step={0.25}
              value={position.sl ?? ''}
              placeholder="—"
              onChange={(e) =>
                onModifyPosition({ sl: e.target.value === '' ? null : snapToTick(parseFloat(e.target.value)) })
              }
              className="h-[22px] w-full rounded-[2px] border border-[#363a45] bg-[#1e222d] px-1.5 text-right tabular-nums text-[#f23645] outline-none focus:border-[#f23645]"
            />
          </div>
          <div className="mt-1 grid grid-cols-2 gap-1">
            <button
              onClick={() => onModifyPosition({ qty: Math.max(1, position.qty - 1) })}
              className="h-[22px] rounded-[2px] border border-[#363a45] text-[10px] text-[#b2b5be] hover:bg-[#2a2e39]"
            >
              Close 1
            </button>
            <button
              onClick={onFlatten}
              className="flex h-[22px] items-center justify-center gap-1 rounded-[2px] text-[10px] font-semibold text-white hover:brightness-110"
              style={{ background: SELL }}
            >
              <X size={10} /> Close position
            </button>
          </div>
        </div>
      )}

      {workingOrders.length > 0 && (
        <div className="mx-2 mb-1 flex-none rounded-[3px] border border-[#2a2e39] bg-[#131722] px-2 py-1">
          <div className="mb-0.5 text-[9px] uppercase tracking-wide text-[#787b86]">Working</div>
          {workingOrders.map((o) => (
            <div key={o.id} className="flex items-center justify-between py-[1px] text-[10px] tabular-nums">
              <span style={{ color: o.side === 'buy' ? BUY : SELL }}>
                {o.side.toUpperCase()} {o.qty} {o.type === 'limit' ? 'LMT' : 'STP'} {formatNQPrice(o.price)}
              </span>
              <button onClick={() => onCancelOrder(o.id)} className="text-[#787b86] hover:text-[#f23645]">
                <X size={10} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* depth of market */}
      <div className="mt-1 flex min-h-0 flex-1 flex-col border-t border-[#2a2e39]">
        <div className="flex items-center justify-between px-2 py-1 text-[9px] uppercase tracking-wide text-[#787b86]">
          <span>Depth of market</span>
          <span>Bid / Ask</span>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden px-1.5 pb-1">
          {dom.map((row) => {
            const isAsk = row.price > price;
            const isLast = Math.abs(row.price - lastTick) < 0.001;
            return (
              <div
                key={row.price}
                className="group relative flex h-[17px] items-center text-[10px] tabular-nums"
              >
                <div
                  className="absolute inset-y-0 left-0"
                  style={{ width: `${Math.min(100, row.bid / 1.5)}%`, background: 'rgba(41,98,255,0.13)' }}
                />
                <div
                  className="absolute inset-y-0 right-0"
                  style={{ width: `${Math.min(100, row.ask / 1.5)}%`, background: 'rgba(242,54,69,0.13)' }}
                />
                <span className="relative z-10 w-9 pl-1" style={{ color: '#2962ff' }}>
                  {row.bid}
                </span>
                <button
                  className={`relative z-10 flex-1 rounded-[2px] text-center font-medium ${
                    isLast ? 'text-white' : isAsk ? 'text-[#f23645]' : 'text-[#2962ff]'
                  } ${isLast ? 'bg-[#363a45]' : 'group-hover:bg-[#2a2e39]'}`}
                  onClick={() => {
                    setOrderType('limit');
                    setLimitOffset(Math.round((row.price - lastTick) / 0.25));
                  }}
                  title="Click a price to prepare a limit order"
                >
                  {formatNQPrice(row.price)}
                </button>
                <span className="relative z-10 w-9 pr-1 text-right" style={{ color: '#f23645' }}>
                  {row.ask}
                </span>
              </div>
            );
          })}
        </div>
        <div className="border-t border-[#2a2e39] px-2 py-1 text-[9px] text-[#787b86]">
          Balance {formatUSD(balance)} · start {formatUSD(startingBalance)}
        </div>
      </div>
    </div>
  );
}

export default React.memo(OrderPanel);
