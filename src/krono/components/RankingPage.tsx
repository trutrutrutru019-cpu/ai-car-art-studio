// @ts-nocheck
import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { FaCrown, FaTrophy } from 'react-icons/fa6';
import { formatFakeBux, formatIceBux } from '../services/marketFeed';
import { playSoundFx } from '../utils/soundFx';
import type {
  ClosedBinaryTrade,
  TradingCurrency,
  UserProfile,
} from '../types/trading';

interface RankingEntry {
  id: string;
  username: string;
  initials: string;
  accentColor: string;
  netProfitIceBux: number;
  winRatePct: number;
  tradesCount: number;
  isCurrentUser?: boolean;
}

interface RankingPageProps {
  userProfile: UserProfile;
  history: ClosedBinaryTrade[];
  accountCurrency?: TradingCurrency;
}

const LEADERBOARD_SEED: RankingEntry[] = [
  {
    id: 'rank-1',
    username: 'KaitoVortex',
    initials: 'KV',
    accentColor: '#FBBF24',
    netProfitIceBux: 48_420,
    winRatePct: 79.4,
    tradesCount: 312,
  },
  {
    id: 'rank-2',
    username: 'BloxMestre',
    initials: 'BM',
    accentColor: '#38BDF8',
    netProfitIceBux: 37_850,
    winRatePct: 75.8,
    tradesCount: 284,
  },
  {
    id: 'rank-3',
    username: 'SatoshiRBX',
    initials: 'SR',
    accentColor: '#F59E0B',
    netProfitIceBux: 31_190,
    winRatePct: 73.1,
    tradesCount: 249,
  },
  {
    id: 'rank-4',
    username: 'LuanCapital',
    initials: 'LC',
    accentColor: '#22C55E',
    netProfitIceBux: 24_680,
    winRatePct: 70.5,
    tradesCount: 215,
  },
  {
    id: 'rank-5',
    username: 'NyxQuant',
    initials: 'NQ',
    accentColor: '#818CF8',
    netProfitIceBux: 19_410,
    winRatePct: 68.9,
    tradesCount: 198,
  },
  {
    id: 'rank-6',
    username: 'RafaScalper',
    initials: 'RS',
    accentColor: '#34D399',
    netProfitIceBux: 15_920,
    winRatePct: 67.2,
    tradesCount: 176,
  },
  {
    id: 'rank-7',
    username: 'ZeroSlipRBX',
    initials: 'ZS',
    accentColor: '#60A5FA',
    netProfitIceBux: 12_340,
    winRatePct: 65.4,
    tradesCount: 164,
  },
  {
    id: 'rank-8',
    username: 'ViniDelta',
    initials: 'VD',
    accentColor: '#F472B6',
    netProfitIceBux: 9_870,
    winRatePct: 63.8,
    tradesCount: 148,
  },
  {
    id: 'rank-9',
    username: 'TropaDoGain',
    initials: 'TG',
    accentColor: '#2DD4BF',
    netProfitIceBux: 7_540,
    winRatePct: 61.5,
    tradesCount: 131,
  },
  {
    id: 'rank-10',
    username: 'DuduApex',
    initials: 'DA',
    accentColor: '#FB7185',
    netProfitIceBux: 5_620,
    winRatePct: 59.7,
    tradesCount: 118,
  },
];

const SIMULATED_LEADERBOARD_SEED: RankingEntry[] = [
  {
    id: 'sim-1',
    username: 'LucasSim',
    initials: 'LS',
    accentColor: '#FBBF24',
    netProfitIceBux: 6_840,
    winRatePct: 76.2,
    tradesCount: 184,
  },
  {
    id: 'sim-2',
    username: 'BiaCandles',
    initials: 'BC',
    accentColor: '#38BDF8',
    netProfitIceBux: 5_490,
    winRatePct: 74.0,
    tradesCount: 162,
  },
  {
    id: 'sim-3',
    username: 'MatheusFX',
    initials: 'MF',
    accentColor: '#F59E0B',
    netProfitIceBux: 4_310,
    winRatePct: 71.5,
    tradesCount: 149,
  },
  {
    id: 'sim-4',
    username: 'GuiScalp',
    initials: 'GS',
    accentColor: '#22C55E',
    netProfitIceBux: 3_620,
    winRatePct: 69.1,
    tradesCount: 138,
  },
  {
    id: 'sim-5',
    username: 'KauaTrade',
    initials: 'KT',
    accentColor: '#818CF8',
    netProfitIceBux: 2_980,
    winRatePct: 67.4,
    tradesCount: 121,
  },
  {
    id: 'sim-6',
    username: 'VickQuant',
    initials: 'VQ',
    accentColor: '#34D399',
    netProfitIceBux: 2_410,
    winRatePct: 65.8,
    tradesCount: 109,
  },
  {
    id: 'sim-7',
    username: 'LeoBinary',
    initials: 'LB',
    accentColor: '#60A5FA',
    netProfitIceBux: 1_950,
    winRatePct: 64.0,
    tradesCount: 98,
  },
  {
    id: 'sim-8',
    username: 'PedroM5',
    initials: 'PM',
    accentColor: '#F472B6',
    netProfitIceBux: 1_540,
    winRatePct: 61.9,
    tradesCount: 86,
  },
  {
    id: 'sim-9',
    username: 'ThayVela',
    initials: 'TV',
    accentColor: '#2DD4BF',
    netProfitIceBux: 1_190,
    winRatePct: 60.2,
    tradesCount: 74,
  },
  {
    id: 'sim-10',
    username: 'DaniloRBX',
    initials: 'DR',
    accentColor: '#FB7185',
    netProfitIceBux: 860,
    winRatePct: 58.4,
    tradesCount: 65,
  },
];

function formatProfitSigned(val: number, mode: TradingCurrency): string {
  const prefix = val > 0 ? '+' : '';
  return `${prefix}${mode === 'FAKEBUX' ? formatFakeBux(val) : formatIceBux(val)}`;
}

export function RankingPage({
  userProfile,
  history,
  accountCurrency = 'ICEBUX',
}: RankingPageProps) {
  const [rankingMode, setRankingMode] = useState<TradingCurrency>('ICEBUX');
  const isFakeOnlyMode = accountCurrency === 'FAKEBUX';
  const effectiveMode: TradingCurrency = isFakeOnlyMode
    ? 'FAKEBUX'
    : rankingMode;

  const { top10, currentUserRank, currentUserEntry } = useMemo(() => {
    const modeTrades = history.filter(
      (t) => (t.currency ?? 'ICEBUX') === effectiveMode
    );
    const netProfit = Number(
      modeTrades.reduce((acc, t) => acc + t.profit, 0).toFixed(2)
    );
    const winsCount = modeTrades.filter((t) => t.status === 'GANHO').length;
    const winRatePct =
      modeTrades.length > 0
        ? Number(((winsCount / modeTrades.length) * 100).toFixed(1))
        : 0;

    const cleanName = userProfile.username.trim() || 'Você';
    const initials =
      cleanName
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? '')
        .join('') || 'VC';

    const me: RankingEntry = {
      id: `current-user-${effectiveMode}`,
      username: cleanName,
      initials,
      accentColor: userProfile.avatarColor || '#2563EB',
      netProfitIceBux: netProfit,
      winRatePct,
      tradesCount: modeTrades.length,
      isCurrentUser: true,
    };

    const seed =
      effectiveMode === 'FAKEBUX'
        ? SIMULATED_LEADERBOARD_SEED
        : LEADERBOARD_SEED;

    const sorted = [...seed, me].sort((a, b) => {
      if (b.netProfitIceBux !== a.netProfitIceBux) {
        return b.netProfitIceBux - a.netProfitIceBux;
      }
      return b.winRatePct - a.winRatePct;
    });

    const myIndex = sorted.findIndex((item) => item.isCurrentUser);
    return {
      top10: sorted.slice(0, 10),
      currentUserRank: myIndex >= 0 ? myIndex + 1 : 11,
      currentUserEntry: me,
    };
  }, [history, effectiveMode, userProfile]);

  const first = top10[0];
  const second = top10[1];
  const third = top10[2];
  const restTop10 = top10.slice(3, 10);

  // Order podium visually on desktop as [2º, 1º, 3º]
  const podiumSlots = [
    second ? { rank: 2 as const, entry: second } : null,
    first ? { rank: 1 as const, entry: first } : null,
    third ? { rank: 3 as const, entry: third } : null,
  ].filter(Boolean) as Array<{ rank: 1 | 2 | 3; entry: RankingEntry }>;

  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-1 flex-col gap-5 px-4 pb-12 pt-4 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--k-surface)] text-[#FBBF24]">
            <FaTrophy className="h-4 w-4" />
          </span>
          <h1 className="text-lg font-semibold tracking-tight text-white">
            Ranking
          </h1>
        </div>

        {isFakeOnlyMode ? (
          <div className="rounded-lg bg-[var(--k-surface)] px-3.5 py-1.5 font-mono text-xs font-semibold text-[#FBBF24]">
            F$ Simulados
          </div>
        ) : (
          <div
            role="tablist"
            aria-label="Modalidade do ranking"
            className="flex items-center gap-1 rounded-xl bg-[var(--k-surface)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={effectiveMode === 'ICEBUX'}
              onClick={() => {
                if (effectiveMode !== 'ICEBUX') playSoundFx('select', { stepIndex: 0 });
                setRankingMode('ICEBUX');
              }}
              className={`relative rounded-lg px-3.5 py-1.5 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                effectiveMode === 'ICEBUX'
                  ? 'text-white'
                  : 'text-[var(--k-text-sec)] hover:text-white'
              }`}
            >
              {effectiveMode === 'ICEBUX' && (
                <motion.span
                  layoutId="ranking-mode-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 rounded-lg bg-[var(--k-accent-blue)] shadow-sm"
                />
              )}
              <span className="relative z-10">🧊 IceBux</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={effectiveMode === 'FAKEBUX'}
              onClick={() => {
                if (effectiveMode !== 'FAKEBUX') playSoundFx('select', { stepIndex: 1 });
                setRankingMode('FAKEBUX');
              }}
              className={`relative rounded-lg px-3.5 py-1.5 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                effectiveMode === 'FAKEBUX'
                  ? 'text-white'
                  : 'text-[var(--k-text-sec)] hover:text-white'
              }`}
            >
              {effectiveMode === 'FAKEBUX' && (
                <motion.span
                  layoutId="ranking-mode-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 rounded-lg bg-[var(--k-accent-blue)] shadow-sm"
                />
              )}
              <span className="relative z-10">
                <span
                  className={
                    effectiveMode === 'FAKEBUX'
                      ? 'text-[#FDE68A]'
                      : 'text-[#FBBF24]'
                  }
                >
                  F$
                </span>{' '}
                Simulados
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Top 3 Podium */}
      <section
        aria-label="Pódio Top 3"
        className="grid grid-cols-1 gap-3 md:grid-cols-3 md:items-end"
      >
        {podiumSlots.map(({ rank, entry }) => {
          const isFirst = rank === 1;
          const isSecond = rank === 2;
          const rankColorClass = isFirst
            ? 'bg-[#FBBF24]/15 text-[#FBBF24]'
            : isSecond
            ? 'bg-[#E2E8F0]/12 text-[#E2E8F0]'
            : 'bg-[#F59E0B]/15 text-[#F59E0B]';
          const orderClass = isFirst
            ? 'order-1 md:order-2 md:py-6 bg-[var(--k-active)]'
            : isSecond
            ? 'order-2 md:order-1 bg-[var(--k-surface)]'
            : 'order-3 md:order-3 bg-[var(--k-surface)]';

          return (
            <motion.div
              key={entry.id}
              initial={{ opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.22, delay: rank === 1 ? 0.04 : rank === 2 ? 0.08 : 0.12, ease: 'easeOut' }}
              className={`flex flex-col items-center gap-3 rounded-2xl px-4 py-5 text-center transition-colors ${orderClass}`}
            >
              <div className="flex w-full items-center justify-between text-xs">
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${rankColorClass}`}
                >
                  {isFirst && <FaCrown className="h-3 w-3" />}
                  <span>#{rank}</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[var(--k-text-muted)]">
                  {entry.winRatePct.toFixed(1)}% WR
                </span>
              </div>

              <span
                style={{ backgroundColor: entry.accentColor }}
                className={`flex shrink-0 items-center justify-center rounded-xl font-mono text-sm font-bold text-black ${
                  isFirst ? 'h-13 w-13' : 'h-11 w-11'
                }`}
              >
                {entry.initials}
              </span>

              <div className="w-full truncate text-sm font-semibold text-white">
                {entry.username}
                {entry.isCurrentUser && (
                  <span className="ml-1.5 font-mono text-[11px] font-semibold text-[#38BDF8]">
                    (Você)
                  </span>
                )}
              </div>

              <div
                className={`font-mono text-base font-bold tabular-nums ${
                  entry.netProfitIceBux >= 0
                    ? 'text-[#4ADE80]'
                    : 'text-[#EF4444]'
                }`}
              >
                {formatProfitSigned(entry.netProfitIceBux, effectiveMode)}
              </div>
            </motion.div>
          );
        })}
      </section>

      {/* Positions #4 to #10 */}
      <section aria-label="Posições 4 a 10" className="flex flex-col gap-1.5">
        <div className="grid grid-cols-[36px_1fr_46px_54px_96px] sm:grid-cols-[44px_1fr_64px_68px_124px] items-center gap-2 px-4 py-1.5 text-[11px] font-medium text-[var(--k-text-muted)]">
          <span>Pos.</span>
          <span>Trader</span>
          <span className="text-right">Ops</span>
          <span className="text-right">Win</span>
          <span className="text-right">Lucro</span>
        </div>

        <div className="flex flex-col gap-1.5">
          {restTop10.map((entry, idx) => {
            const rank = idx + 4;
            return (
              <div
                key={entry.id}
                className={`grid grid-cols-[36px_1fr_46px_54px_96px] sm:grid-cols-[44px_1fr_64px_68px_124px] items-center gap-2 rounded-xl px-4 py-3 text-xs transition-colors ${
                  entry.isCurrentUser
                    ? 'bg-[var(--k-active)]'
                    : 'bg-[var(--k-surface)] hover:bg-[var(--k-hover)]'
                }`}
              >
                <span className="font-mono font-semibold tabular-nums text-[var(--k-text-sec)]">
                  #{rank}
                </span>

                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    style={{ backgroundColor: entry.accentColor }}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-bold text-black"
                  >
                    {entry.initials}
                  </span>
                  <span className="truncate font-semibold text-white">
                    {entry.username}
                  </span>
                  {entry.isCurrentUser && (
                    <span className="rounded bg-[var(--k-accent-blue)]/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#60A5FA] shrink-0">
                      Você
                    </span>
                  )}
                </div>

                <span className="text-right font-mono tabular-nums text-[var(--k-text-sec)]">
                  {entry.tradesCount}
                </span>

                <span className="text-right font-mono tabular-nums text-white">
                  {entry.winRatePct.toFixed(1)}%
                </span>

                <span
                  className={`text-right font-mono font-semibold tabular-nums ${
                    entry.netProfitIceBux >= 0
                      ? 'text-[#4ADE80]'
                      : 'text-[#EF4444]'
                  }`}
                >
                  {formatProfitSigned(entry.netProfitIceBux, effectiveMode)}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {currentUserRank > 10 && (
        <section
          aria-label="Sua posição no ranking"
          className="grid grid-cols-[36px_1fr_46px_54px_96px] sm:grid-cols-[44px_1fr_64px_68px_124px] items-center gap-2 rounded-xl bg-[var(--k-active)] px-4 py-3 text-xs"
        >
          <span className="font-mono font-bold tabular-nums text-[#60A5FA]">
            #{currentUserRank}
          </span>

          <div className="flex items-center gap-2.5 min-w-0">
            <span
              style={{ backgroundColor: currentUserEntry.accentColor }}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-bold text-black"
            >
              {currentUserEntry.initials}
            </span>
            <span className="truncate font-semibold text-white">
              {currentUserEntry.username}
            </span>
            <span className="rounded bg-[var(--k-accent-blue)]/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#60A5FA] shrink-0">
              Você
            </span>
          </div>

          <span className="text-right font-mono tabular-nums text-[var(--k-text-sec)]">
            {currentUserEntry.tradesCount}
          </span>

          <span className="text-right font-mono tabular-nums text-white">
            {currentUserEntry.winRatePct.toFixed(1)}%
          </span>

          <span
            className={`text-right font-mono font-semibold tabular-nums ${
              currentUserEntry.netProfitIceBux >= 0
                ? 'text-[#4ADE80]'
                : 'text-[#EF4444]'
            }`}
          >
            {formatProfitSigned(
              currentUserEntry.netProfitIceBux,
              effectiveMode
            )}
          </span>
        </section>
      )}
    </div>
  );
}
