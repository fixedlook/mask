import {
  ClosedTrade,
  NQ_SPEC,
  OpenPosition,
  OrderSide,
  WorkingOrder,
  snapToTick,
} from '../types';

export interface ExecutionState {
  balance: number;
  commissionPerSide: number;
  workingOrders: WorkingOrder[];
  openPosition: OpenPosition | null;
  closedTrades: ClosedTrade[];
  sessionId: string;
}

export interface ExecutionEvent {
  type: 'order_filled' | 'tp_hit' | 'sl_hit' | 'position_closed' | 'position_reversed';
  message: string;
  pnl?: number;
}

function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

/**
 * Execute an immediate Market Fill (from user clicking Buy/Sell Market OR a Limit/Stop order triggering).
 */
export function executeFill(
  state: ExecutionState,
  side: OrderSide,
  fillPriceRaw: number,
  qty: number,
  tp: number | null,
  sl: number | null,
  timestamp: number,
  events: ExecutionEvent[],
  reasonLabel = 'Market'
): ExecutionState {
  const fillPrice = snapToTick(fillPriceRaw);
  let { balance, openPosition, closedTrades, workingOrders } = state;
  closedTrades = [...closedTrades];
  const targetPosSide: 'long' | 'short' = side === 'buy' ? 'long' : 'short';

  // Case 1: Flat -> Open new position
  if (!openPosition) {
    const entryComm = qty * state.commissionPerSide;
    balance -= entryComm;
    openPosition = {
      id: uid(),
      side: targetPosSide,
      avgEntry: fillPrice,
      qty,
      tp: tp !== null ? snapToTick(tp) : null,
      sl: sl !== null ? snapToTick(sl) : null,
      openedAt: timestamp,
      realizedPartialPnl: -entryComm,
    };
    events.push({
      type: 'order_filled',
      message: `${side === 'buy' ? 'Bought' : 'Sold'} ${qty} NQ1! @ ${fillPrice.toFixed(2)} (${reasonLabel})`,
    });
    return { ...state, balance, openPosition, closedTrades, workingOrders };
  }

  // Case 2: Same direction -> Scale in (weighted average entry)
  if (openPosition.side === targetPosSide) {
    const totalQty = openPosition.qty + qty;
    const avgEntry = snapToTick(
      (openPosition.avgEntry * openPosition.qty + fillPrice * qty) / totalQty
    );
    const addComm = qty * state.commissionPerSide;
    balance -= addComm;
    openPosition = {
      ...openPosition,
      avgEntry,
      qty: totalQty,
      tp: tp !== null ? snapToTick(tp) : openPosition.tp,
      sl: sl !== null ? snapToTick(sl) : openPosition.sl,
      realizedPartialPnl: openPosition.realizedPartialPnl - addComm,
    };
    events.push({
      type: 'order_filled',
      message: `Added ${qty} NQ1! @ ${fillPrice.toFixed(2)} (Avg ${avgEntry.toFixed(2)})`,
    });
    return { ...state, balance, openPosition, closedTrades, workingOrders };
  }

  // Case 3: Opposite direction -> Reduce, Close, or Reverse!
  const closeQty = Math.min(openPosition.qty, qty);
  const remainNewQty = qty - closeQty;
  const dirMult = openPosition.side === 'long' ? 1 : -1;
  const points = (fillPrice - openPosition.avgEntry) * dirMult;
  const ticks = Math.round(points / NQ_SPEC.tickSize);
  const grossPnl = points * NQ_SPEC.pointValue * closeQty;
  const exitComm = closeQty * state.commissionPerSide;
  const entryCommShare = closeQty * state.commissionPerSide;
  const totalCommForClosedSlice = entryCommShare + exitComm;
  const netPnl = grossPnl - totalCommForClosedSlice;

  balance += grossPnl - exitComm;

  let rMultiple: number | null = null;
  if (openPosition.sl !== null && Math.abs(openPosition.avgEntry - openPosition.sl) > 0) {
    const riskPts = Math.abs(openPosition.avgEntry - openPosition.sl);
    rMultiple = +(points / riskPts).toFixed(2);
  }

  const closedRecord: ClosedTrade = {
    id: uid(),
    sessionId: state.sessionId,
    side: openPosition.side,
    qty: closeQty,
    entryPrice: openPosition.avgEntry,
    exitPrice: fillPrice,
    tpPrice: openPosition.tp,
    slPrice: openPosition.sl,
    entryTime: openPosition.openedAt,
    exitTime: timestamp,
    points: +points.toFixed(2),
    ticks,
    grossPnl: +grossPnl.toFixed(2),
    commission: +totalCommForClosedSlice.toFixed(2),
    netPnl: +netPnl.toFixed(2),
    rMultiple,
    exitReason: remainNewQty > 0 ? 'Reverse' : 'Manual',
    notes: '',
    setupTag: '',
  };
  closedTrades.unshift(closedRecord);

  if (closeQty < openPosition.qty) {
    // Partial close
    openPosition = {
      ...openPosition,
      qty: openPosition.qty - closeQty,
    };
    events.push({
      type: 'position_closed',
      message: `Closed ${closeQty} NQ1! @ ${fillPrice.toFixed(2)} (${netPnl >= 0 ? '+' : ''}$${netPnl.toFixed(2)})`,
      pnl: netPnl,
    });
  } else if (remainNewQty === 0) {
    // Full flat
    openPosition = null;
    events.push({
      type: 'position_closed',
      message: `Position Closed @ ${fillPrice.toFixed(2)} (${netPnl >= 0 ? '+' : ''}$${netPnl.toFixed(2)})`,
      pnl: netPnl,
    });
  } else {
    // Reversed into opposite direction
    const newEntryComm = remainNewQty * state.commissionPerSide;
    balance -= newEntryComm;
    openPosition = {
      id: uid(),
      side: targetPosSide,
      avgEntry: fillPrice,
      qty: remainNewQty,
      tp: tp !== null ? snapToTick(tp) : null,
      sl: sl !== null ? snapToTick(sl) : null,
      openedAt: timestamp,
      realizedPartialPnl: -newEntryComm,
    };
    events.push({
      type: 'position_reversed',
      message: `Reversed to ${targetPosSide.toUpperCase()} ${remainNewQty} NQ1! @ ${fillPrice.toFixed(2)}`,
      pnl: netPnl,
    });
  }

  return { ...state, balance, openPosition, closedTrades, workingOrders };
}

/**
 * Closes entire open position at `exitPrice` with a specific exitReason ('TP' | 'SL' | 'Flatten' | 'Manual').
 */
export function closeEntirePosition(
  state: ExecutionState,
  exitPriceRaw: number,
  timestamp: number,
  reason: 'TP' | 'SL' | 'Flatten' | 'Manual',
  events: ExecutionEvent[]
): ExecutionState {
  const pos = state.openPosition;
  if (!pos) return state;

  const exitPrice = snapToTick(exitPriceRaw);
  const dirMult = pos.side === 'long' ? 1 : -1;
  const points = (exitPrice - pos.avgEntry) * dirMult;
  const ticks = Math.round(points / NQ_SPEC.tickSize);
  const grossPnl = points * NQ_SPEC.pointValue * pos.qty;
  const exitComm = pos.qty * state.commissionPerSide;
  const totalComm = pos.qty * state.commissionPerSide * 2;
  const netPnl = grossPnl - totalComm;

  const balance = state.balance + grossPnl - exitComm;

  let rMultiple: number | null = null;
  if (pos.sl !== null && Math.abs(pos.avgEntry - pos.sl) > 0) {
    rMultiple = +(points / Math.abs(pos.avgEntry - pos.sl)).toFixed(2);
  }

  const trade: ClosedTrade = {
    id: uid(),
    sessionId: state.sessionId,
    side: pos.side,
    qty: pos.qty,
    entryPrice: pos.avgEntry,
    exitPrice,
    tpPrice: pos.tp,
    slPrice: pos.sl,
    entryTime: pos.openedAt,
    exitTime: timestamp,
    points: +points.toFixed(2),
    ticks,
    grossPnl: +grossPnl.toFixed(2),
    commission: +totalComm.toFixed(2),
    netPnl: +netPnl.toFixed(2),
    rMultiple,
    exitReason: reason,
    notes: '',
    setupTag: '',
  };

  events.push({
    type: reason === 'TP' ? 'tp_hit' : reason === 'SL' ? 'sl_hit' : 'position_closed',
    message: `${reason} Hit: Closed ${pos.qty} NQ1! @ ${exitPrice.toFixed(2)} (${netPnl >= 0 ? '+' : ''}$${netPnl.toFixed(2)})`,
    pnl: netPnl,
  });

  return {
    ...state,
    balance,
    openPosition: null,
    closedTrades: [trade, ...state.closedTrades],
  };
}

/**
 * Processes an ordered stream of price waypoints [p0, p1, p2, ...] crossed during a tick or bar step.
 * Checks SL/TP on openPosition AND triggers Working Limit / Stop orders in exact chronological sequence!
 */
export function processPriceSegment(
  initialState: ExecutionState,
  prices: number[],
  timestamp: number,
  events: ExecutionEvent[]
): ExecutionState {
  if (prices.length === 0) return initialState;
  let state = initialState;

  for (let i = 0; i < prices.length; i++) {
    const prevP = i === 0 ? prices[0] : prices[i - 1];
    const curP = prices[i];
    const segMin = Math.min(prevP, curP);
    const segMax = Math.max(prevP, curP);

    // 1. Check Open Position SL & TP first
    if (state.openPosition) {
      const pos = state.openPosition;
      const slHit =
        pos.sl !== null &&
        (pos.side === 'long' ? segMin <= pos.sl : segMax >= pos.sl);
      const tpHit =
        pos.tp !== null &&
        (pos.side === 'long' ? segMax >= pos.tp : segMin <= pos.tp);

      if (slHit && tpHit && pos.sl !== null && pos.tp !== null) {
        // Both within same micro-segment: whichever was closer to prevP triggered first
        const distSl = Math.abs(prevP - pos.sl);
        const distTp = Math.abs(prevP - pos.tp);
        if (distSl <= distTp) {
          state = closeEntirePosition(state, pos.sl, timestamp, 'SL', events);
        } else {
          state = closeEntirePosition(state, pos.tp, timestamp, 'TP', events);
        }
      } else if (slHit && pos.sl !== null) {
        state = closeEntirePosition(state, pos.sl, timestamp, 'SL', events);
      } else if (tpHit && pos.tp !== null) {
        state = closeEntirePosition(state, pos.tp, timestamp, 'TP', events);
      }
    }

    // 2. Check Working Limit & Stop Orders
    if (state.workingOrders.length > 0) {
      const remaining: WorkingOrder[] = [];
      for (const ord of state.workingOrders) {
        if (ord.status !== 'working') continue;
        let triggered = false;
        if (ord.type === 'limit') {
          if (ord.side === 'buy' && segMin <= ord.price) triggered = true;
          if (ord.side === 'sell' && segMax >= ord.price) triggered = true;
        } else if (ord.type === 'stop') {
          if (ord.side === 'buy' && segMax >= ord.price) triggered = true;
          if (ord.side === 'sell' && segMin <= ord.price) triggered = true;
        }

        if (triggered) {
          state = executeFill(
            state,
            ord.side,
            ord.price,
            ord.qty,
            ord.tp,
            ord.sl,
            timestamp,
            events,
            `${ord.side === 'buy' ? 'Buy' : 'Sell'} ${ord.type === 'limit' ? 'Limit' : 'Stop'}`
          );
        } else {
          remaining.push(ord);
        }
      }
      if (remaining.length !== state.workingOrders.length) {
        state = { ...state, workingOrders: remaining };
      }
    }
  }

  return state;
}
