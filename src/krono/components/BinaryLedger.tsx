// @ts-nocheck
import { useState } from 'react';
import { motion } from 'motion/react';
import { FaBolt, FaClockRotateLeft, FaIdCard } from 'react-icons/fa6';
import { formatPrice, formatTradeCurrency } from '../services/marketFeed';
import { playSoundFx } from '../utils/soundFx';
import type {
  BinaryTrade,
  ClosedBinaryTrade,
  PairSymbol,
} from '../types/trading';

interface BinaryLedgerProps {
  activeTrades: BinaryTrade[];
  history: ClosedBinaryTrade[];
  prices: Record<PairSymbol, number>;
  nowMs: number;
  onOpenTradeCard?: (trade: ClosedBinaryTrade) => void;
}

function formatRemaining(expiresAt: number, nowMs: number): string {
  const remSec = Math.max(0, Math.ceil((expiresAt - nowMs) / 1000));
  const mins = Math.floor(remSec / 60);
  const secs = remSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDurationLabel(sec: number): string {
  return sec >= 60 ? `${sec / 60}m` : `${sec}s`;
}

export function BinaryLedger({
  activeTrades,
  history,
  prices,
  nowMs,
  onOpenTradeCard,
}: BinaryLedgerProps) {
  const [activeTab, setActiveTab] = useState<'open' | 'history'>('open');
  const openCount = activeTrades.length;

  return (
    <section className="w-full pt-3">
      <div className="mb-3 inline-flex items-center gap-1 rounded-xl bg-[var(--k-surface)] p-1">
        <button
          type="button"
          onClick={() => {
            if (activeTab !== 'open') playSoundFx('select', { stepIndex: 0 });
            setActiveTab('open');
          }}
          className={`relative inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'open'
              ? 'text-white'
              : 'text-[var(--k-text-sec)] hover:text-white'
          }`}
        >
          {activeTab === 'open' && (
            <motion.span
              layoutId="ledger-tab-pill"
              transition={{ type: 'spring', stiffness: 460, damping: 34 }}
              className="absolute inset-0 rounded-lg bg-[var(--k-accent-blue)] shadow-sm"
            />
          )}
          <FaBolt className={`relative z-10 h-3.5 w-3.5 ${activeTab === 'open' ? 'text-white' : 'text-[var(--k-text-sec)]'}`} />
          <span className="relative z-10">Operações Ativas ({openCount})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (activeTab !== 'history') playSoundFx('select', { stepIndex: 1 });
            setActiveTab('history');
          }}
          className={`relative inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'history'
              ? 'text-white'
              : 'text-[var(--k-text-sec)] hover:text-white'
          }`}
        >
          {activeTab === 'history' && (
            <motion.span
              layoutId="ledger-tab-pill"
              transition={{ type: 'spring', stiffness: 460, damping: 34 }}
              className="absolute inset-0 rounded-lg bg-[var(--k-accent-blue)] shadow-sm"
            />
          )}
          <FaClockRotateLeft className={`relative z-10 h-3.5 w-3.5 ${activeTab === 'history' ? 'text-white' : 'text-[var(--k-text-sec)]'}`} />
          <span className="relative z-10">Histórico ({history.length})</span>
        </button>
      </div>

      {activeTab === 'open' ? (
        openCount === 0 ? (
          <div className="rounded-xl bg-[var(--k-surface)] px-4 py-7 text-center text-sm text-[var(--k-text-sec)]">
            Nenhuma operação ativa.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl bg-[var(--k-surface)]">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[var(--k-recessed)] text-[var(--k-text-muted)]">
                  <th className="px-3 py-2.5 font-medium">Par</th>
                  <th className="px-3 py-2.5 font-medium">Direção</th>
                  <th className="px-3 py-2.5 text-right font-medium">Valor</th>
                  <th className="px-3 py-2.5 text-right font-medium">Entrada</th>
                  <th className="px-3 py-2.5 text-right font-medium">Atual</th>
                  <th className="px-3 py-2.5 text-right font-medium">Tempo</th>
                  <th className="px-3 py-2.5 text-right font-medium">Previsto</th>
                  <th className="px-3 py-2.5 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {activeTrades.map((trade) => {
                  const isWaitingOpen = nowMs < trade.openedAt;
                  const mark = prices[trade.symbol] || trade.entryPrice;
                  const isWinning =
                    trade.side === 'CALL'
                      ? mark > trade.entryPrice
                      : mark < trade.entryPrice;
                  const isTie = isWaitingOpen || mark === trade.entryPrice;
                  const estProfit = isWaitingOpen
                    ? 0
                    : isWinning
                    ? trade.amount * trade.payoutRate
                    : isTie
                    ? 0
                    : -trade.amount;

                  return (
                    <tr key={trade.id} className="hover:bg-[var(--k-row-hover)]">
                      <td className="px-3 py-3 font-medium text-white whitespace-nowrap">
                        {trade.symbol}
                      </td>
                      <td
                        className={`px-3 py-3 font-mono font-semibold whitespace-nowrap ${
                          trade.side === 'CALL' ? 'text-[#22C55E]' : 'text-[#EF4444]'
                        }`}
                      >
                        {trade.side === 'CALL' ? 'BUY' : 'SELL'}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-white">
                        {formatTradeCurrency(trade.amount, trade.currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-[var(--k-text-soft)]">
                        ${formatPrice(trade.entryPrice, trade.symbol)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-white">
                        ${formatPrice(mark, trade.symbol)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-white">
                        {isWaitingOpen
                          ? `Começa ${formatRemaining(trade.openedAt, nowMs)}`
                          : formatRemaining(trade.expiresAt, nowMs)}
                      </td>
                      <td
                        className={`px-3 py-3 text-right font-mono font-medium tabular-nums whitespace-nowrap ${
                          isTie
                            ? 'text-[var(--k-text-sec)]'
                            : isWinning
                            ? 'text-[#22C55E]'
                            : 'text-[#EF4444]'
                        }`}
                      >
                        {estProfit > 0 ? '+' : ''}
                        {formatTradeCurrency(estProfit, trade.currency)}
                      </td>
                      <td
                        className={`px-3 py-3 text-right font-mono text-[11px] font-semibold whitespace-nowrap ${
                          isWaitingOpen
                            ? 'text-[var(--k-text-sec)]'
                            : isTie
                            ? 'text-[var(--k-text-sec)]'
                            : isWinning
                            ? 'text-[#22C55E]'
                            : 'text-[#EF4444]'
                        }`}
                      >
                        {isWaitingOpen
                          ? 'AGUARDANDO'
                          : isTie
                          ? 'EMPATE'
                          : isWinning
                          ? 'GANHO'
                          : 'PERDA'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : history.length === 0 ? (
        <div className="rounded-xl bg-[var(--k-surface)] px-4 py-7 text-center text-sm text-[var(--k-text-sec)]">
          Nenhuma operação encerrada.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-[var(--k-surface)]">
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead>
              <tr className="bg-[var(--k-recessed)] text-[var(--k-text-muted)]">
                <th className="px-3 py-2.5 font-medium">Par</th>
                <th className="px-3 py-2.5 font-medium">Direção</th>
                <th className="px-3 py-2.5 text-right font-medium">Prazo</th>
                <th className="px-3 py-2.5 text-right font-medium">Valor</th>
                <th className="px-3 py-2.5 text-right font-medium">Entrada</th>
                <th className="px-3 py-2.5 text-right font-medium">Saída</th>
                <th className="px-3 py-2.5 text-right font-medium">Resultado</th>
                <th className="px-3 py-2.5 text-right font-medium">Status</th>
                {onOpenTradeCard && (
                  <th className="px-3 py-2.5 text-right font-medium">Card</th>
                )}
              </tr>
            </thead>
            <tbody>
              {history.map((trade) => {
                const isWin = trade.status === 'GANHO';
                const isTie = trade.status === 'EMPATE';
                const pct = trade.amount > 0 ? (trade.profit / trade.amount) * 100 : 0;
                return (
                  <tr key={trade.id} className="hover:bg-[var(--k-row-hover)]">
                    <td className="px-3 py-3 font-medium text-white whitespace-nowrap">
                      {trade.symbol}
                    </td>
                    <td
                      className={`px-3 py-3 font-mono font-semibold whitespace-nowrap ${
                        trade.side === 'CALL' ? 'text-[#22C55E]' : 'text-[#EF4444]'
                      }`}
                    >
                      {trade.side === 'CALL' ? 'BUY' : 'SELL'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[var(--k-text-sec)]">
                      {formatDurationLabel(trade.durationSec)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-white">
                      {formatTradeCurrency(trade.amount, trade.currency)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[var(--k-text-soft)]">
                      ${formatPrice(trade.entryPrice, trade.symbol)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-white">
                      ${formatPrice(trade.exitPrice, trade.symbol)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono font-medium tabular-nums whitespace-nowrap ${
                        isTie
                          ? 'text-[var(--k-text-sec)]'
                          : isWin
                          ? 'text-[#22C55E]'
                          : 'text-[#EF4444]'
                      }`}
                    >
                      <span>
                        {trade.profit > 0 ? '+' : ''}
                        {formatTradeCurrency(trade.profit, trade.currency)}
                      </span>
                      <span className="ml-1.5 text-[11px] opacity-80">
                        ({pct > 0 ? '+' : ''}
                        {pct.toFixed(1)}%)
                      </span>
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono text-[11px] font-semibold ${
                        isTie
                          ? 'text-[var(--k-text-sec)]'
                          : isWin
                          ? 'text-[#22C55E]'
                          : 'text-[#EF4444]'
                      }`}
                    >
                      {trade.status}
                    </td>
                    {onOpenTradeCard && (
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenTradeCard(trade)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--k-recessed)] px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--k-text-soft)] transition-colors hover:bg-[var(--k-accent-blue)] hover:text-white cursor-pointer"
                        >
                          <FaIdCard className="h-3.5 w-3.5" />
                          <span>Card</span>
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
