export interface Candle {
  time: number; // Unix seconds UTC
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type Timeframe = '1m' | '3m' | '5m' | '15m' | '30m' | '1h' | '4h' | '1D';

export const TIMEFRAME_SECONDS: Record<Timeframe, number> = {
  '1m': 60,
  '3m': 180,
  '5m': 300,
  '15m': 900,
  '30m': 1800,
  '1h': 3600,
  '4h': 14400,
  '1D': 86400,
};

export type ChartStyle = 'candles' | 'hollow' | 'bars' | 'line' | 'area';

export type DrawingToolType =
  | 'cursor'
  | 'crosshair'
  | 'trendline'
  | 'ray'
  | 'hline'
  | 'hray'
  | 'vline'
  | 'rectangle'
  | 'fib'
  | 'long_pos'
  | 'short_pos'
  | 'path'
  | 'text'
  | 'brush'
  | 'measure';

export interface ChartPoint {
  time: number; // Unix timestamp (seconds)
  price: number;
}

export interface DrawingObject {
  id: string;
  type: DrawingToolType;
  points: ChartPoint[]; // 1 point for hline/vline, 2 points for trendline/rect/fib, 3 points for long_pos/short_pos (entryStart/End + tp + sl)
  color: string;
  fillColor?: string;
  lineWidth: number;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  text?: string;
  extendRight?: boolean;
  locked?: boolean;
  visible?: boolean;
  // Specific to Long / Short Position R:R tool:
  entryPrice?: number;
  tpPrice?: number;
  slPrice?: number;
  endTime?: number;
  contracts?: number;
}

export type OrderSide = 'buy' | 'sell';
export type OrderType = 'market' | 'limit' | 'stop';
export type OrderStatus = 'working' | 'filled' | 'cancelled' | 'rejected';

export interface WorkingOrder {
  id: string;
  side: OrderSide;
  type: OrderType;
  price: number;
  qty: number; // NQ1! contracts
  tp: number | null;
  sl: number | null;
  createdAt: number; // replay timestamp
  status: OrderStatus;
  linkedDrawingId?: string;
}

export interface OpenPosition {
  id: string;
  side: 'long' | 'short';
  avgEntry: number;
  qty: number;
  tp: number | null;
  sl: number | null;
  openedAt: number; // replay timestamp
  realizedPartialPnl: number;
}

export interface ClosedTrade {
  id: string;
  sessionId: string;
  side: 'long' | 'short';
  qty: number;
  entryPrice: number;
  exitPrice: number;
  tpPrice: number | null;
  slPrice: number | null;
  entryTime: number;
  exitTime: number;
  points: number;
  ticks: number;
  grossPnl: number;
  commission: number;
  netPnl: number;
  rMultiple: number | null;
  exitReason: 'TP' | 'SL' | 'Manual' | 'Reverse' | 'Flatten';
  notes: string;
  setupTag: string;
}

export interface BacktestSession {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  startingBalance: number;
  balance: number;
  commissionPerSide: number; // e.g. $2.10 per contract per side on NQ, or 0
  replayActive: boolean;
  replayTimestamp: number; // Current simulated Unix time (seconds, float allowed for intra-bar!)
  replayBarIndex1m: number; // Index into 1m dataset
  replayIntraProgress: number; // 0.0 -> 1.0 within current 1m bar
  timeframe: Timeframe;
  timezone: string; // e.g., 'America/New_York', 'UTC', 'Europe/London', 'Europe/Rome'
  drawings: DrawingObject[];
  workingOrders: WorkingOrder[];
  openPosition: OpenPosition | null;
  closedTrades: ClosedTrade[];
}

export interface NQInstrumentSpec {
  symbol: string;
  fullName: string;
  exchange: string;
  tickSize: number;      // 0.25
  tickValue: number;     // $5.00
  pointValue: number;    // $20.00
  currency: string;      // USD
}

export const NQ_SPEC: NQInstrumentSpec = {
  symbol: 'NQ1!',
  fullName: 'E-mini Nasdaq-100 Continuous Contract',
  exchange: 'CME_MINI',
  tickSize: 0.25,
  tickValue: 5.0,
  pointValue: 20.0,
  currency: 'USD',
};

export function snapToTick(price: number, tickSize = 0.25): number {
  return Math.round(price / tickSize) * tickSize;
}

export function formatNQPrice(price: number): string {
  return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatUSD(amount: number, showSign = false): string {
  const abs = Math.abs(amount).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (amount < 0) return `-$${abs}`;
  if (showSign && amount > 0) return `+$${abs}`;
  return `$${abs}`;
}

export interface SessionSummaryLite {
  id: string;
  name: string;
}
