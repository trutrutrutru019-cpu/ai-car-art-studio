// @ts-nocheck
import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { FaCrown, FaTrophy } from 'react-icons/fa6';
import { formatFakeBux, formatIceBux } from '../services/marketFeed';
import { playSoundFx } from '../utils/soundFx';
import type { TradingCurrency } from '../types/trading';

interface RankingEntry {
  id: string;
  username: string;
  initials: string;
  accentColor: string;
  netProfit: number;
  winRatePct: number;
  tradesCount: number;
  isCurrentUser: boolean;
}

interface RankingPageProps {
  entries: Array<{
    id: string;
    username: string;
    accentColor: string;
    netProfit: number;
    winRatePct: number;
    tradesCount: number;
  }>;
  currentUserId?: string;
  isLoading: boolean;
  accountCurrency?: TradingCurrency;
}

function formatProfitSigned(value: number, mode: TradingCurrency): string {
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${mode === 'FAKEBUX' ? formatFakeBux(value) : formatIceBux(value)}`;
}

export function RankingPage({
  entries,
  currentUserId,
  isLoading,
  accountCurrency = 'ICEBUX',
}: RankingPageProps) {
  const [rankingMode, setRankingMode] = useState<TradingCurrency>('ICEBUX');
  const isFakeOnlyMode = accountCurrency === 'FAKEBUX';
  const effectiveMode: TradingCurrency = isFakeOnlyMode ? 'FAKEBUX' : rankingMode;
  const rankedEntries = useMemo(() => entries
    .map((entry) => {
      const username = entry.username.trim() || 'Usuário';
      const initials = username.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'US';
      return { ...entry, username, initials, isCurrentUser: entry.id === currentUserId };
    })
    .sort((a, b) => b.netProfit - a.netProfit || b.winRatePct - a.winRatePct),
  [entries, currentUserId]);
  const top10 = rankedEntries.slice(0, 10);
  const currentUserRank = rankedEntries.findIndex((entry) => entry.isCurrentUser) + 1;
  const currentUserEntry = currentUserRank > 0 ? rankedEntries[currentUserRank - 1] : null;
  const podiumSlots = [
    top10[1] ? { rank: 2, entry: top10[1] } : null,
    top10[0] ? { rank: 1, entry: top10[0] } : null,
    top10[2] ? { rank: 3, entry: top10[2] } : null,
  ].filter(Boolean);

  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-1 flex-col gap-5 px-4 pb-12 pt-4 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--k-surface)] text-[#FBBF24]"><FaTrophy className="h-4 w-4" /></span>
          <h1 className="text-lg font-semibold tracking-tight text-white">Ranking</h1>
        </div>
        {isFakeOnlyMode ? (
          <div className="rounded-lg bg-[var(--k-surface)] px-3.5 py-1.5 font-mono text-xs font-semibold text-[#FBBF24]">F$ Simulados · usuários reais</div>
        ) : (
          <div role="tablist" aria-label="Modalidade do ranking" className="flex items-center gap-1 rounded-xl bg-[var(--k-surface)] p-1">
            {(['ICEBUX', 'FAKEBUX'] as const).map((mode, index) => (
              <button key={mode} type="button" role="tab" aria-selected={effectiveMode === mode} onClick={() => {
                if (effectiveMode !== mode) playSoundFx('select', { stepIndex: index });
                setRankingMode(mode);
              }} className={`rounded-lg px-3.5 py-1.5 font-mono text-xs font-semibold transition-colors ${effectiveMode === mode ? 'bg-[var(--k-accent-blue)] text-white' : 'text-[var(--k-text-sec)] hover:text-white'}`}>
                {mode === 'ICEBUX' ? '🧊 IceBux' : 'F$ Simulados · reais'}
              </button>
            ))}
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="rounded-2xl bg-[var(--k-surface)] px-5 py-12 text-center text-sm text-[var(--k-text-muted)]">Carregando ranking de usuários da plataforma...</div>
      ) : top10.length === 0 ? (
        <div className="rounded-2xl bg-[var(--k-surface)] px-5 py-12 text-center">
          <FaTrophy className="mx-auto h-6 w-6 text-[var(--k-text-muted)]" />
          <p className="mt-3 text-sm font-semibold text-white">Ainda não há posições neste ranking</p>
          <p className="mt-1 text-xs text-[var(--k-text-muted)]">O ranking mostra somente contas reais da plataforma com operações encerradas nesta modalidade.</p>
        </div>
      ) : (
        <>
          <section aria-label="Pódio Top 3" className="grid grid-cols-1 gap-3 md:grid-cols-3 md:items-end">
            {podiumSlots.map(({ rank, entry }) => {
              const isFirst = rank === 1;
              const isSecond = rank === 2;
              const rankColorClass = isFirst ? 'bg-[#FBBF24]/15 text-[#FBBF24]' : isSecond ? 'bg-[#E2E8F0]/12 text-[#E2E8F0]' : 'bg-[#F59E0B]/15 text-[#F59E0B]';
              const orderClass = isFirst ? 'order-1 md:order-2 md:py-6 bg-[var(--k-active)]' : isSecond ? 'order-2 md:order-1 bg-[var(--k-surface)]' : 'order-3 md:order-3 bg-[var(--k-surface)]';
              return (
                <motion.div key={entry.id} initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.22, delay: rank * 0.04, ease: 'easeOut' }} className={`flex flex-col items-center gap-3 rounded-2xl px-4 py-5 text-center transition-colors ${orderClass}`}>
                  <div className="flex w-full items-center justify-between text-xs"><span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${rankColorClass}`}>{isFirst && <FaCrown className="h-3 w-3" />}<span>#{rank}</span></span><span className="font-mono text-[11px] tabular-nums text-[var(--k-text-muted)]">{entry.winRatePct.toFixed(1)}% WR</span></div>
                  <span style={{ backgroundColor: entry.accentColor }} className={`flex shrink-0 items-center justify-center rounded-xl font-mono text-sm font-bold text-black ${isFirst ? 'h-13 w-13' : 'h-11 w-11'}`}>{entry.initials}</span>
                  <div className="w-full truncate text-sm font-semibold text-white">{entry.username}{entry.isCurrentUser && <span className="ml-1.5 font-mono text-[11px] font-semibold text-[#38BDF8]">(Você)</span>}</div>
                  <div className={`font-mono text-base font-bold tabular-nums ${entry.netProfit >= 0 ? 'text-[#4ADE80]' : 'text-[#EF4444]'}`}>{formatProfitSigned(entry.netProfit, effectiveMode)}</div>
                </motion.div>
              );
            })}
          </section>

          {top10.length > 3 && (
            <section aria-label="Posições 4 a 10" className="flex flex-col gap-1.5">
              <div className="grid grid-cols-[36px_1fr_46px_54px_96px] items-center gap-2 px-4 py-1.5 text-[11px] font-medium text-[var(--k-text-muted)] sm:grid-cols-[44px_1fr_64px_68px_124px]"><span>Pos.</span><span>Trader</span><span className="text-right">Ops</span><span className="text-right">Win</span><span className="text-right">Lucro</span></div>
              <div className="flex flex-col gap-1.5">{top10.slice(3).map((entry, idx) => {
                const rank = idx + 4;
                return <div key={entry.id} className={`grid grid-cols-[36px_1fr_46px_54px_96px] items-center gap-2 rounded-xl px-4 py-3 text-xs transition-colors sm:grid-cols-[44px_1fr_64px_68px_124px] ${entry.isCurrentUser ? 'bg-[var(--k-active)]' : 'bg-[var(--k-surface)] hover:bg-[var(--k-hover)]'}`}>
                  <span className="font-mono font-semibold tabular-nums text-[var(--k-text-sec)]">#{rank}</span>
                  <div className="flex min-w-0 items-center gap-2.5"><span style={{ backgroundColor: entry.accentColor }} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-bold text-black">{entry.initials}</span><span className="truncate font-semibold text-white">{entry.username}</span>{entry.isCurrentUser && <span className="shrink-0 rounded bg-[var(--k-accent-blue)]/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#60A5FA]">Você</span>}</div>
                  <span className="text-right font-mono tabular-nums text-[var(--k-text-sec)]">{entry.tradesCount}</span><span className="text-right font-mono tabular-nums text-white">{entry.winRatePct.toFixed(1)}%</span><span className={`text-right font-mono font-semibold tabular-nums ${entry.netProfit >= 0 ? 'text-[#4ADE80]' : 'text-[#EF4444]'}`}>{formatProfitSigned(entry.netProfit, effectiveMode)}</span>
                </div>;
              })}</div>
            </section>
          )}

          {currentUserEntry && currentUserRank > 10 && (
            <section aria-label="Sua posição no ranking" className="grid grid-cols-[36px_1fr_46px_54px_96px] items-center gap-2 rounded-xl bg-[var(--k-active)] px-4 py-3 text-xs sm:grid-cols-[44px_1fr_64px_68px_124px]">
              <span className="font-mono font-bold tabular-nums text-[#60A5FA]">#{currentUserRank}</span>
              <div className="flex min-w-0 items-center gap-2.5"><span style={{ backgroundColor: currentUserEntry.accentColor }} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-bold text-black">{currentUserEntry.initials}</span><span className="truncate font-semibold text-white">{currentUserEntry.username}</span><span className="shrink-0 rounded bg-[var(--k-accent-blue)]/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#60A5FA]">Você</span></div>
              <span className="text-right font-mono tabular-nums text-[var(--k-text-sec)]">{currentUserEntry.tradesCount}</span><span className="text-right font-mono tabular-nums text-white">{currentUserEntry.winRatePct.toFixed(1)}%</span><span className={`text-right font-mono font-semibold tabular-nums ${currentUserEntry.netProfit >= 0 ? 'text-[#4ADE80]' : 'text-[#EF4444]'}`}>{formatProfitSigned(currentUserEntry.netProfit, effectiveMode)}</span>
            </section>
          )}
        </>
      )}
    </div>
  );
}
