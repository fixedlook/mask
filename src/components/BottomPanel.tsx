import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Pencil,
  Plus,
  Trash2,
  X,
  Check,
  Layers,
} from 'lucide-react';
import {
  BacktestSession,
  ClosedTrade,
  NQ_SPEC,
  OpenPosition,
  WorkingOrder,
  formatUSD,
} from '../types';
import EquityCurve from './EquityCurve';

type Tab = 'positions' | 'orders' | 'history' | 'account' | 'journal' | 'sessions';

interface Props {
  open: boolean;
  onToggle: () => void;
  position: OpenPosition | null;
  unrealized: number;
  livePrice: number | null;
  workingOrders: WorkingOrder[];
  onCancelOrder: (id: string) => void;
  closedTrades: ClosedTrade[];
  balance: number;
  startingBalance: number;
  commissionPerSide: number;
  onUpdateTrade: (id: string, patch: Partial<ClosedTrade>) => void;
  onFlatten: () => void;
  sessions: BacktestSession[];
  activeSessionId: string;
  onLoadSession: (id: string) => void;
  onNewSession: (name: string, startingBalance: number) => void;
  onDeleteSession: (id: string) => void;
  onRenameSession: (id: string, name: string) => void;
  onDuplicateSession: (id: string) => void;
  onExportTrades: () => void;
  onJumpToTrade: (t: ClosedTrade) => void;
  tabSignal?: number;
  height?: number;
}

const TABS: { id: Tab; label: string }[] = [
  { id: 'positions', label: 'Positions' },
  { id: 'orders', label: 'Working Orders' },
  { id: 'history', label: 'Trade History' },
  { id: 'journal', label: 'Journal' },
  { id: 'account', label: 'Account' },
  { id: 'sessions', label: 'Sessions' },
];

const TAGS = ['Breakout', 'Pullback', 'Reversal', 'FVG', 'Trend', 'Scalp', 'News', 'A+ setup'];

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="rounded bg-[#131722] px-2 py-1">
      <div className="text-[9px] uppercase tracking-wide text-tv-muted">{label}</div>
      <div className="text-[12px] font-semibold tabular-nums" style={{ color: color ?? '#d1d4dc' }}>
        {value}
      </div>
    </div>
  );
}

function BottomPanel(props: Props) {
  const {
    open,
    onToggle,
    position,
    unrealized,
    livePrice,
    workingOrders,
    onCancelOrder,
    closedTrades,
    balance,
    startingBalance,
    commissionPerSide,
    onUpdateTrade,
    onFlatten,
    sessions,
    activeSessionId,
    onLoadSession,
    onNewSession,
    onDeleteSession,
    onRenameSession,
    onDuplicateSession,
    onExportTrades,
    onJumpToTrade,
    tabSignal = 0,
  } = props;

  const [tab, setTab] = useState<Tab>('positions');
  React.useEffect(() => {
    if (tabSignal > 0) setTab('sessions');
  }, [tabSignal]);
  const [newName, setNewName] = useState('');
  const [newBal, setNewBal] = useState(100000);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [noteVal, setNoteVal] = useState('');

  const stats = useMemo(() => {
    const n = closedTrades.length;
    const wins = closedTrades.filter((t) => t.netPnl > 0);
    const losses = closedTrades.filter((t) => t.netPnl <= 0);
    const grossWin = wins.reduce((s, t) => s + t.netPnl, 0);
    const grossLoss = Math.abs(losses.reduce((s, t) => s + t.netPnl, 0));
    const net = closedTrades.reduce((s, t) => s + t.netPnl, 0);
    const winRate = n ? (wins.length / n) * 100 : 0;
    const avgWin = wins.length ? grossWin / wins.length : 0;
    const avgLoss = losses.length ? grossLoss / losses.length : 0;
    const pf = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0;
    const expectancy = n ? net / n : 0;
    const rs = closedTrades.filter((t) => t.rMultiple !== null).map((t) => t.rMultiple as number);
    const avgR = rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : 0;

    // max drawdown on equity curve
    let eq = startingBalance;
    let peak = startingBalance;
    let maxDd = 0;
    for (const t of [...closedTrades].reverse()) {
      eq += t.netPnl;
      peak = Math.max(peak, eq);
      maxDd = Math.max(maxDd, peak - eq);
    }
    return { n, wins: wins.length, losses: losses.length, winRate, avgWin, avgLoss, pf, expectancy, avgR, maxDd, net };
  }, [closedTrades, startingBalance]);

  const equity = balance + unrealized;

  return (
    <div
      className="z-20 flex flex-none flex-col border-t border-tv-border bg-tv-panel text-[#d1d4dc]"
      style={{ height: open ? Math.max(120, props.height ?? 236) : 30 }}
    >
      <div className="flex h-[30px] flex-none items-center gap-0.5 border-b border-tv-border px-2">
        {TABS.map((t) => {
          const count =
            t.id === 'positions' ? (position ? 1 : 0) : t.id === 'orders' ? workingOrders.length : t.id === 'history' ? closedTrades.length : 0;
          return (
            <button
              key={t.id}
              onClick={() => {
                setTab(t.id);
                if (!open) onToggle();
              }}
              className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium ${
                tab === t.id && open ? 'bg-[#2a2e39] text-white' : 'text-[#b2b5be] hover:bg-[#2a2e39]/60'
              }`}
            >
              {t.label}
              {count > 0 && (
                <span className="rounded bg-[#2962ff] px-1 text-[9px] font-bold text-white">{count}</span>
              )}
            </button>
          );
        })}
        <div className="flex-1" />
        <button
          onClick={onExportTrades}
          className="mr-1 flex items-center gap-1 rounded px-2 py-1 text-[10px] text-tv-muted hover:bg-[#2a2e39] hover:text-white"
        >
          <Download size={11} /> Export CSV
        </button>
        <button onClick={onToggle} className="rounded p-1 text-tv-muted hover:bg-[#2a2e39] hover:text-white">
          {open ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        </button>
      </div>

      {open && (
        <div className="min-h-0 flex-1 overflow-auto">
          {tab === 'positions' && (
            <table className="w-full text-[11px] tabular-nums">
              <thead className="sticky top-0 bg-[#1e222d] text-[10px] uppercase tracking-wide text-tv-muted">
                <tr className="border-b border-tv-border">
                  <th className="px-3 py-1 text-left font-medium">Symbol</th>
                  <th className="px-2 py-1 text-left font-medium">Side</th>
                  <th className="px-2 py-1 text-right font-medium">Qty</th>
                  <th className="px-2 py-1 text-right font-medium">Avg entry</th>
                  <th className="px-2 py-1 text-right font-medium">Last</th>
                  <th className="px-2 py-1 text-right font-medium">TP</th>
                  <th className="px-2 py-1 text-right font-medium">SL</th>
                  <th className="px-2 py-1 text-right font-medium">Open P/L</th>
                  <th className="px-2 py-1 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {!position && (
                  <tr>
                    <td colSpan={9} className="px-3 py-6 text-center text-tv-muted">
                      No open position
                    </td>
                  </tr>
                )}
                {position && (
                  <tr className="border-b border-[#232733] hover:bg-[#232733]">
                    <td className="px-3 py-1.5 font-semibold">NQ1!</td>
                    <td
                      className="px-2 py-1.5 font-semibold"
                      style={{ color: position.side === 'long' ? '#089981' : '#f23645' }}
                    >
                      {position.side === 'long' ? 'Long' : 'Short'}
                    </td>
                    <td className="px-2 py-1.5 text-right">{position.qty}</td>
                    <td className="px-2 py-1.5 text-right">{position.avgEntry.toFixed(2)}</td>
                    <td className="px-2 py-1.5 text-right">{(livePrice ?? position.avgEntry).toFixed(2)}</td>
                    <td className="px-2 py-1.5 text-right text-[#089981]">
                      {position.tp !== null ? position.tp.toFixed(2) : '—'}
                    </td>
                    <td className="px-2 py-1.5 text-right text-[#f23645]">
                      {position.sl !== null ? position.sl.toFixed(2) : '—'}
                    </td>
                    <td
                      className="px-2 py-1.5 text-right font-semibold"
                      style={{ color: unrealized >= 0 ? '#089981' : '#f23645' }}
                    >
                      {formatUSD(unrealized, true)}
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      <button
                        onClick={onFlatten}
                        className="rounded bg-[#f23645] px-2 py-0.5 text-[10px] font-semibold text-white hover:brightness-110"
                      >
                        Close
                      </button>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}

          {tab === 'orders' && (
            <table className="w-full text-[11px] tabular-nums">
              <thead className="sticky top-0 bg-[#1e222d] text-[10px] uppercase tracking-wide text-tv-muted">
                <tr className="border-b border-tv-border">
                  <th className="px-3 py-1 text-left font-medium">Symbol</th>
                  <th className="px-2 py-1 text-left font-medium">Type</th>
                  <th className="px-2 py-1 text-left font-medium">Side</th>
                  <th className="px-2 py-1 text-right font-medium">Qty</th>
                  <th className="px-2 py-1 text-right font-medium">Price</th>
                  <th className="px-2 py-1 text-right font-medium">TP</th>
                  <th className="px-2 py-1 text-right font-medium">SL</th>
                  <th className="px-2 py-1 text-right font-medium">Cancel</th>
                </tr>
              </thead>
              <tbody>
                {workingOrders.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-3 py-6 text-center text-tv-muted">
                      No working orders
                    </td>
                  </tr>
                )}
                {workingOrders.map((o) => (
                  <tr key={o.id} className="border-b border-[#232733] hover:bg-[#232733]">
                    <td className="px-3 py-1.5 font-semibold">NQ1!</td>
                    <td className="px-2 py-1.5 capitalize">{o.type}</td>
                    <td
                      className="px-2 py-1.5 font-semibold"
                      style={{ color: o.side === 'buy' ? '#089981' : '#f23645' }}
                    >
                      {o.side}
                    </td>
                    <td className="px-2 py-1.5 text-right">{o.qty}</td>
                    <td className="px-2 py-1.5 text-right">{o.price.toFixed(2)}</td>
                    <td className="px-2 py-1.5 text-right">{o.tp !== null ? o.tp.toFixed(2) : '—'}</td>
                    <td className="px-2 py-1.5 text-right">{o.sl !== null ? o.sl.toFixed(2) : '—'}</td>
                    <td className="px-2 py-1.5 text-right">
                      <button onClick={() => onCancelOrder(o.id)} className="text-tv-muted hover:text-[#f23645]">
                        <X size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'history' && (
            <table className="w-full text-[11px] tabular-nums">
              <thead className="sticky top-0 bg-[#1e222d] text-[10px] uppercase tracking-wide text-tv-muted">
                <tr className="border-b border-tv-border">
                  <th className="px-2 py-1 text-left font-medium">#</th>
                  <th className="px-2 py-1 text-left font-medium">Side</th>
                  <th className="px-2 py-1 text-right font-medium">Qty</th>
                  <th className="px-2 py-1 text-right font-medium">Entry</th>
                  <th className="px-2 py-1 text-right font-medium">Exit</th>
                  <th className="px-2 py-1 text-right font-medium">Points</th>
                  <th className="px-2 py-1 text-right font-medium">Ticks</th>
                  <th className="px-2 py-1 text-right font-medium">Net P/L</th>
                  <th className="px-2 py-1 text-right font-medium">R</th>
                  <th className="px-2 py-1 text-left font-medium">Exit</th>
                  <th className="px-2 py-1 text-left font-medium">Tag</th>
                  <th className="px-2 py-1 text-left font-medium">Notes</th>
                </tr>
              </thead>
              <tbody>
                {closedTrades.length === 0 && (
                  <tr>
                    <td colSpan={12} className="px-3 py-6 text-center text-tv-muted">
                      No closed trades yet — press Play and take a trade
                    </td>
                  </tr>
                )}
                {closedTrades.map((t, i) => (
                  <tr
                    key={t.id}
                    className="border-b border-[#232733] hover:bg-[#232733]"
                    onDoubleClick={() => onJumpToTrade(t)}
                    title="Double-click to jump the chart to this trade"
                  >
                    <td className="px-2 py-1.5 text-tv-muted">{closedTrades.length - i}</td>
                    <td
                      className="px-2 py-1.5 font-semibold"
                      style={{ color: t.side === 'long' ? '#089981' : '#f23645' }}
                    >
                      {t.side === 'long' ? 'Long' : 'Short'}
                    </td>
                    <td className="px-2 py-1.5 text-right">{t.qty}</td>
                    <td className="px-2 py-1.5 text-right">{t.entryPrice.toFixed(2)}</td>
                    <td className="px-2 py-1.5 text-right">{t.exitPrice.toFixed(2)}</td>
                    <td className="px-2 py-1.5 text-right">{t.points.toFixed(2)}</td>
                    <td className="px-2 py-1.5 text-right">{t.ticks}</td>
                    <td
                      className="px-2 py-1.5 text-right font-semibold"
                      style={{ color: t.netPnl >= 0 ? '#089981' : '#f23645' }}
                    >
                      {formatUSD(t.netPnl, true)}
                    </td>
                    <td className="px-2 py-1.5 text-right">{t.rMultiple !== null ? t.rMultiple.toFixed(2) : '—'}</td>
                    <td className="px-2 py-1.5">
                      <span
                        className="rounded px-1 py-0.5 text-[9px] font-semibold"
                        style={{
                          background:
                            t.exitReason === 'TP'
                              ? 'rgba(8,153,129,0.18)'
                              : t.exitReason === 'SL'
                              ? 'rgba(242,54,69,0.18)'
                              : 'rgba(120,123,134,0.18)',
                          color: t.exitReason === 'TP' ? '#089981' : t.exitReason === 'SL' ? '#f23645' : '#b2b5be',
                        }}
                      >
                        {t.exitReason}
                      </span>
                    </td>
                    <td className="px-2 py-1.5">
                      <select
                        value={t.setupTag}
                        onChange={(e) => onUpdateTrade(t.id, { setupTag: e.target.value })}
                        className="max-w-[86px] rounded bg-transparent text-[10px] text-[#b2b5be] outline-none hover:bg-[#2a2e39]"
                      >
                        <option value="">—</option>
                        {TAGS.map((tg) => (
                          <option key={tg} value={tg} className="bg-[#1e222d]">
                            {tg}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1.5">
                      {editingNote === t.id ? (
                        <div className="flex items-center gap-1">
                          <input
                            autoFocus
                            value={noteVal}
                            onChange={(e) => setNoteVal(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                onUpdateTrade(t.id, { notes: noteVal });
                                setEditingNote(null);
                              }
                            }}
                            className="w-32 rounded bg-[#131722] px-1 py-0.5 text-[10px] outline-none"
                          />
                          <button
                            onClick={() => {
                              onUpdateTrade(t.id, { notes: noteVal });
                              setEditingNote(null);
                            }}
                            className="text-[#089981]"
                          >
                            <Check size={11} />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setEditingNote(t.id);
                            setNoteVal(t.notes);
                          }}
                          className="flex items-center gap-1 text-left text-[10px] text-tv-muted hover:text-white"
                        >
                          <Pencil size={9} />
                          {t.notes ? t.notes.slice(0, 40) : 'Add note'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'journal' && (
            <div className="grid grid-cols-1 gap-2 p-2 lg:grid-cols-[1fr_1.2fr]">
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                <Stat label="Trades" value={String(stats.n)} />
                <Stat label="Win rate" value={`${stats.winRate.toFixed(1)}%`} color={stats.winRate >= 50 ? '#089981' : '#f23645'} />
                <Stat label="Profit factor" value={Number.isFinite(stats.pf) ? stats.pf.toFixed(2) : '∞'} color={stats.pf >= 1 ? '#089981' : '#f23645'} />
                <Stat label="Expectancy" value={formatUSD(stats.expectancy, true)} color={stats.expectancy >= 0 ? '#089981' : '#f23645'} />
                <Stat label="Avg win" value={formatUSD(stats.avgWin)} color="#089981" />
                <Stat label="Avg loss" value={formatUSD(-stats.avgLoss)} color="#f23645" />
                <Stat label="Avg R" value={stats.avgR.toFixed(2)} />
                <Stat label="Max DD" value={formatUSD(-stats.maxDd)} color="#f23645" />
              </div>
              <div className="rounded bg-[#131722] p-1">
                <div className="flex items-center justify-between px-1 pb-1 text-[9px] uppercase tracking-wide text-tv-muted">
                  <span>Equity curve</span>
                  <span className="tabular-nums">{formatUSD(equity)}</span>
                </div>
                <EquityCurve trades={closedTrades} startingBalance={startingBalance} height={112} />
              </div>
            </div>
          )}

          {tab === 'account' && (
            <div className="grid grid-cols-1 gap-2 p-2 lg:grid-cols-[1fr_1fr]">
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                <Stat label="Starting balance" value={formatUSD(startingBalance)} />
                <Stat label="Account balance" value={formatUSD(balance)} />
                <Stat label="Equity" value={formatUSD(equity)} color={equity >= startingBalance ? '#089981' : '#f23645'} />
                <Stat label="Realized P/L" value={formatUSD(stats.net, true)} color={stats.net >= 0 ? '#089981' : '#f23645'} />
                <Stat label="Unrealized P/L" value={formatUSD(unrealized, true)} color={unrealized >= 0 ? '#089981' : '#f23645'} />
                <Stat label="Return" value={`${(((equity - startingBalance) / startingBalance) * 100).toFixed(2)}%`} color={equity >= startingBalance ? '#089981' : '#f23645'} />
                <Stat label="Commission / side" value={formatUSD(commissionPerSide)} />
                <Stat label="Contracts traded" value={String(closedTrades.reduce((s, t) => s + t.qty, 0))} />
                <Stat label="Spec" value={`${NQ_SPEC.tickSize} tick · $${NQ_SPEC.tickValue}/tick`} />
              </div>
              <div className="rounded bg-[#131722] p-1">
                <div className="flex items-center justify-between px-1 pb-1 text-[9px] uppercase tracking-wide text-tv-muted">
                  <span>Equity curve</span>
                  <span className="tabular-nums">
                    {formatUSD(balance)} → {formatUSD(equity)}
                  </span>
                </div>
                <EquityCurve trades={closedTrades} startingBalance={startingBalance} height={128} />
              </div>
            </div>
          )}

          {tab === 'sessions' && (
            <div className="grid grid-cols-1 gap-2 p-2 lg:grid-cols-[1.4fr_1fr]">
              <div className="overflow-hidden rounded border border-[#2a2e39]">
                <table className="w-full text-[11px] tabular-nums">
                  <thead className="bg-[#1e222d] text-[10px] uppercase tracking-wide text-tv-muted">
                    <tr>
                      <th className="px-2 py-1 text-left font-medium">Session</th>
                      <th className="px-2 py-1 text-right font-medium">Balance</th>
                      <th className="px-2 py-1 text-right font-medium">Trades</th>
                      <th className="px-2 py-1 text-right font-medium">P/L</th>
                      <th className="px-2 py-1 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.map((s) => {
                      const pl = s.balance - s.startingBalance;
                      const active = s.id === activeSessionId;
                      return (
                        <tr
                          key={s.id}
                          className={`border-b border-[#232733] hover:bg-[#232733] ${active ? 'bg-[#2962ff]/10' : ''}`}
                        >
                          <td className="px-2 py-1.5">
                            {renaming === s.id ? (
                              <input
                                autoFocus
                                value={renameVal}
                                onChange={(e) => setRenameVal(e.target.value)}
                                onBlur={() => {
                                  if (renameVal.trim()) onRenameSession(s.id, renameVal.trim());
                                  setRenaming(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    if (renameVal.trim()) onRenameSession(s.id, renameVal.trim());
                                    setRenaming(null);
                                  }
                                }}
                                className="w-40 rounded bg-[#131722] px-1 py-0.5 outline-none"
                              />
                            ) : (
                              <span className="flex items-center gap-1">
                                {active && <Layers size={10} className="text-[#2962ff]" />}
                                <span className={active ? 'font-semibold text-white' : ''}>{s.name}</span>
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-1.5 text-right">{formatUSD(s.balance)}</td>
                          <td className="px-2 py-1.5 text-right">{s.closedTrades.length}</td>
                          <td
                            className="px-2 py-1.5 text-right"
                            style={{ color: pl >= 0 ? '#089981' : '#f23645' }}
                          >
                            {formatUSD(pl, true)}
                          </td>
                          <td className="px-2 py-1.5">
                            <div className="flex items-center justify-end gap-1 text-tv-muted">
                              <button
                                onClick={() => onLoadSession(s.id)}
                                className="rounded bg-[#2a2e39] px-1.5 py-0.5 text-[10px] text-white hover:bg-[#363a45]"
                                title="Load session"
                              >
                                {active ? 'Active' : 'Load'}
                              </button>
                              <button
                                onClick={() => {
                                  setRenaming(s.id);
                                  setRenameVal(s.name);
                                }}
                                title="Rename"
                                className="hover:text-white"
                              >
                                <Pencil size={11} />
                              </button>
                              <button onClick={() => onDuplicateSession(s.id)} title="Duplicate" className="hover:text-white">
                                <Copy size={11} />
                              </button>
                              <button
                                onClick={() => onDeleteSession(s.id)}
                                title="Delete"
                                className="hover:text-[#f23645]"
                                disabled={sessions.length === 1}
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="rounded border border-[#2a2e39] p-2">
                <div className="mb-1 text-[10px] uppercase tracking-wide text-tv-muted">New backtest session</div>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. NQ New York open scalp"
                  className="mb-1 h-7 w-full rounded bg-[#131722] px-2 text-[11px] outline-none focus:ring-1 focus:ring-[#2962ff]"
                />
                <label className="mb-2 block text-[10px] text-tv-muted">
                  Starting balance
                  <input
                    type="number"
                    value={newBal}
                    onChange={(e) => setNewBal(parseFloat(e.target.value) || 0)}
                    className="mt-0.5 h-7 w-full rounded bg-[#131722] px-2 text-[11px] tabular-nums outline-none focus:ring-1 focus:ring-[#2962ff]"
                  />
                </label>
                <button
                  onClick={() => {
                    onNewSession(newName.trim() || `Session ${sessions.length + 1}`, newBal);
                    setNewName('');
                  }}
                  className="flex w-full items-center justify-center gap-1 rounded bg-[#2962ff] py-1.5 text-[11px] font-semibold text-white hover:bg-[#1e53e5]"
                >
                  <Plus size={12} /> Create session
                </button>
                <p className="mt-2 text-[10px] leading-relaxed text-tv-muted">
                  Every session stores its own balance, replay position, open position, working orders, trade
                  history, notes, tags and chart drawings in IndexedDB.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default React.memo(BottomPanel);
