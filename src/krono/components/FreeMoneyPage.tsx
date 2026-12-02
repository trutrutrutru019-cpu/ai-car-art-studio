// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FaBolt,
  FaCheck,
  FaChevronDown,
  FaCrown,
  FaDice,
  FaFire,
  FaGem,
  FaGift,
  FaTicket,
} from 'react-icons/fa6';
import {
  ALL_SLOT_SYMBOL_IDS,
  SLOT_SYMBOL_MAP,
  clampPrizeWithMax,
  normalizeSlotRules,
} from '../data/freeMoneySlots';
import { formatUsd } from '../services/marketFeed';
import { playSoundFx } from '../utils/soundFx';
import type {
  FreeMoneyRewardRule,
  FreeMoneySpinRecord,
  FreeMoneyState,
  SlotSymbolId,
} from '../types/trading';

interface FreeMoneyPageProps {
  state: FreeMoneyState;
  lossThreshold: number;
  spinChancePct: number;
  maxPrize: number;
  rewardRules: FreeMoneyRewardRule[];
  soundEnabled: boolean;
  onStartSpin: () => FreeMoneySpinRecord | null;
  onFinishSpin: (record: FreeMoneySpinRecord) => void;
  onNotify: (message: string, tone: 'error' | 'success') => void;
}

const ROW_HEIGHT = 70;
const REEL_STOP_DURATIONS_MS = [1000, 1520, 2060] as const;
const REEL_STRIP_PREFIX_LEN = 18;

export function SlotSymbolGlyph({
  symbol,
  size = 28,
}: {
  symbol: SlotSymbolId;
  size?: number;
}) {
  if (symbol === 'ICE') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M14 3L24 8.5V19.5L14 25L4 19.5V8.5L14 3Z"
          fill="#38BDF8"
          fillOpacity="0.16"
          stroke="#38BDF8"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M14 14L24 8.5M14 14L4 8.5M14 14V25"
          stroke="#7DD3FC"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (symbol === 'ROBUX') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <polygon
          points="14,2.5 24,8.25 24,19.75 14,25.5 4,19.75 4,8.25"
          fill="#22C55E"
          fillOpacity="0.16"
          stroke="#22C55E"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <rect
          x="10.5"
          y="10.5"
          width="7"
          height="7"
          rx="1"
          fill="#4ADE80"
        />
      </svg>
    );
  }

  if (symbol === 'BOLT') {
    return <FaBolt size={size} className="shrink-0 text-[#F59E0B]" />;
  }

  if (symbol === 'DIAMOND') {
    return <FaGem size={size} className="shrink-0 text-[#E2E8F0]" />;
  }

  if (symbol === 'SEVEN') {
    return (
      <span
        aria-hidden="true"
        style={{ width: size, height: size }}
        className="inline-flex shrink-0 items-center justify-center font-mono text-xl font-bold tracking-tight text-[#F43F5E]"
      >
        7
      </span>
    );
  }

  return <FaCrown size={size} className="shrink-0 text-[#FBBF24]" />;
}

function buildStrip(
  prevCenter: SlotSymbolId,
  nextCenter: SlotSymbolId,
  reelIndex: number
): SlotSymbolId[] {
  const n = ALL_SLOT_SYMBOL_IDS.length;
  const aboveIdx = (ALL_SLOT_SYMBOL_IDS.indexOf(nextCenter) + n - 1) % n;
  const belowIdx = (ALL_SLOT_SYMBOL_IDS.indexOf(nextCenter) + 1) % n;
  const prevAboveIdx = (ALL_SLOT_SYMBOL_IDS.indexOf(prevCenter) + n - 1) % n;
  const prevBelowIdx = (ALL_SLOT_SYMBOL_IDS.indexOf(prevCenter) + 1) % n;

  const strip: SlotSymbolId[] = [
    ALL_SLOT_SYMBOL_IDS[prevAboveIdx],
    prevCenter,
    ALL_SLOT_SYMBOL_IDS[prevBelowIdx],
  ];

  const totalMiddle = REEL_STRIP_PREFIX_LEN + reelIndex * 4;
  for (let i = 0; i < totalMiddle; i += 1) {
    const sym = ALL_SLOT_SYMBOL_IDS[(i * 5 + reelIndex * 2) % n];
    strip.push(sym);
  }

  strip.push(
    ALL_SLOT_SYMBOL_IDS[aboveIdx],
    nextCenter,
    ALL_SLOT_SYMBOL_IDS[belowIdx]
  );

  return strip;
}

function formatRobux(amount: number): string {
  return `${amount.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} Robux`;
}

export function FreeMoneyPage({
  state,
  lossThreshold,
  spinChancePct: _spinChancePct,
  maxPrize,
  rewardRules,
  soundEnabled,
  onStartSpin,
  onFinishSpin,
  onNotify,
}: FreeMoneyPageProps) {
  const [displayedReels, setDisplayedReels] = useState<
    [SlotSymbolId, SlotSymbolId, SlotSymbolId]
  >(() => state.spinHistory[0]?.reels ?? ['CROWN', 'ROBUX', 'ICE']);
  const [reelStrips, setReelStrips] = useState<
    [SlotSymbolId[], SlotSymbolId[], SlotSymbolId[]]
  >(() => [
    buildStrip('CROWN', 'CROWN', 0).slice(0, 3),
    buildStrip('ROBUX', 'ROBUX', 1).slice(0, 3),
    buildStrip('ICE', 'ICE', 2).slice(0, 3),
  ]);
  const [reelTranslates, setReelTranslates] = useState<[number, number, number]>([
    0, 0, 0,
  ]);
  const [reelAnimating, setReelAnimating] = useState<[boolean, boolean, boolean]>([
    false,
    false,
    false,
  ]);
  const [isSpinning, setIsSpinning] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<FreeMoneySpinRecord | null>(
    null
  );
  const [isPaytableOpen, setIsPaytableOpen] = useState(false);

  const pendingSpinRef = useRef<FreeMoneySpinRecord | null>(null);
  const timersRef = useRef<number[]>([]);
  const onFinishSpinRef = useRef(onFinishSpin);
  onFinishSpinRef.current = onFinishSpin;

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
      if (pendingSpinRef.current) {
        const pending = pendingSpinRef.current;
        pendingSpinRef.current = null;
        onFinishSpinRef.current(pending);
      }
    };
  }, []);

  const normalizedRules = useMemo(
    () => normalizeSlotRules(rewardRules),
    [rewardRules]
  );

  const paytableRows = useMemo(() => {
    return normalizedRules
      .filter((r) => r.active)
      .map((rule) => {
        const cappedPrize = clampPrizeWithMax(
          rule.prizeAmount,
          maxPrize,
          rule.outcomeType
        );
        return {
          ...rule,
          cappedPrize,
        };
      });
  }, [normalizedRules, maxPrize]);

  const safeThreshold = Math.max(10, Math.round(lossThreshold || 1000));
  const progressPct = Math.max(
    0,
    Math.min(100, (state.lostRobuxAccumulator / safeThreshold) * 100)
  );

  const handleSpin = () => {
    if (isSpinning) return;
    if (state.freeSpins <= 0) {
      onNotify(
        `Você ainda não tem giros grátis. Acumule ${formatRobux(
          safeThreshold
        )} para concorrer.`,
        'error'
      );
      return;
    }

    const record = onStartSpin();
    if (!record) return;

    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    pendingSpinRef.current = record;
    setIsSpinning(true);
    setLastOutcome(null);

    if (soundEnabled) {
      playSoundFx('slot_spin');
    }

    const strips: [SlotSymbolId[], SlotSymbolId[], SlotSymbolId[]] = [
      buildStrip(displayedReels[0], record.reels[0], 0),
      buildStrip(displayedReels[1], record.reels[1], 1),
      buildStrip(displayedReels[2], record.reels[2], 2),
    ];

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setDisplayedReels(record.reels);
      setReelStrips([
        buildStrip(record.reels[0], record.reels[0], 0).slice(0, 3),
        buildStrip(record.reels[1], record.reels[1], 1).slice(0, 3),
        buildStrip(record.reels[2], record.reels[2], 2).slice(0, 3),
      ]);
      setReelTranslates([0, 0, 0]);
      setReelAnimating([false, false, false]);
      pendingSpinRef.current = null;
      setIsSpinning(false);
      setLastOutcome(record);
      onFinishSpin(record);
      if (soundEnabled) {
        playSoundFx(record.prizeAwarded > 0 ? 'slot_win' : 'slot_nothing');
      }
      return;
    }

    setReelAnimating([false, false, false]);
    setReelStrips(strips);
    setReelTranslates([0, 0, 0]);

    const targets: [number, number, number] = [
      -(strips[0].length - 3) * ROW_HEIGHT,
      -(strips[1].length - 3) * ROW_HEIGHT,
      -(strips[2].length - 3) * ROW_HEIGHT,
    ];

    const rafId = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setReelAnimating([true, true, true]);
        setReelTranslates(targets);
      });
    });
    timersRef.current.push(rafId as unknown as number);

    REEL_STOP_DURATIONS_MS.forEach((ms, idx) => {
      const stopTimer = window.setTimeout(() => {
        if (soundEnabled && idx < 2) {
          playSoundFx('slot_stop', { stepIndex: idx });
        }
        if (idx === 2) {
          setDisplayedReels(record.reels);
          setReelAnimating([false, false, false]);
          setReelStrips([
            buildStrip(record.reels[0], record.reels[0], 0).slice(0, 3),
            buildStrip(record.reels[1], record.reels[1], 1).slice(0, 3),
            buildStrip(record.reels[2], record.reels[2], 2).slice(0, 3),
          ]);
          setReelTranslates([0, 0, 0]);
          setIsSpinning(false);
          setLastOutcome(record);
          if (pendingSpinRef.current?.id === record.id) {
            pendingSpinRef.current = null;
            onFinishSpin(record);
          }
          if (soundEnabled) {
            playSoundFx(record.prizeAwarded > 0 ? 'slot_win' : 'slot_nothing');
          }
        }
      }, ms + 40);
      timersRef.current.push(stopTimer);
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-[780px] flex-1 flex-col gap-4 px-4 pb-10 pt-3 sm:px-6">
      {/* Clean Top Header with Compact Free Spins in Corner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <FaGift className="h-4 w-4 text-[#22C55E]" />
          <h1 className="text-lg font-semibold tracking-tight text-white">
            Free Money
          </h1>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
          <div className="inline-flex items-center gap-2 rounded-xl bg-[var(--k-surface)] px-3 py-1.5">
            <FaTicket className="h-3.5 w-3.5 text-[#4ADE80]" />
            <span className="font-sans text-[var(--k-text-sec)]">
              Giros grátis
            </span>
            <span
              className={`font-semibold ${
                state.freeSpins > 0 ? 'text-[#4ADE80]' : 'text-white'
              }`}
            >
              {state.freeSpins}
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--k-surface)] px-3 py-1.5 text-[var(--k-text-sec)]">
            <span className="font-semibold text-[#4ADE80]">
              +{formatUsd(state.totalPrizeWon)}
            </span>
          </div>
        </div>
      </div>

      {/* Sleek Robux Goal Progress Bar */}
      <section
        aria-label="Progresso do sorteio"
        className="rounded-2xl bg-[var(--k-surface)] px-5 py-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <FaFire className="h-3.5 w-3.5 text-[#F59E0B]" />
            <span>Próximo sorteio</span>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
            <SlotSymbolGlyph symbol="ROBUX" size={15} />
            <span className="font-semibold text-white">
              {formatRobux(state.lostRobuxAccumulator)}
            </span>
            <span className="text-[var(--k-text-muted)]">
              / {formatRobux(safeThreshold)}
            </span>
          </div>
        </div>

        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--k-recessed)]">
          <div
            className="h-full rounded-full bg-[#22C55E] transition-[width] duration-300 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </section>

      {/* Main Roulette Card */}
      <section
        aria-label="Slots Free Money"
        className="rounded-2xl bg-[var(--k-surface)] p-5 sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <FaDice className="h-4 w-4 text-[#FBBF24]" />
            <span>Roleta</span>
          </div>

          <div className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums text-[var(--k-text-sec)]">
            <FaTicket className="h-3 w-3 text-[#4ADE80]" />
            <span>{state.freeSpins}</span>
          </div>
        </div>

        {/* 3-Reel Window */}
        <div className="relative mx-auto mt-5 max-w-[520px] rounded-2xl bg-[var(--k-recessed)] p-3 sm:p-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 top-1/2 -translate-y-1/2 rounded-xl bg-white/[0.04] sm:inset-x-4"
            style={{ height: ROW_HEIGHT }}
          />

          <div className="relative grid grid-cols-3 gap-2.5 sm:gap-3">
            {[0, 1, 2].map((reelIdx) => {
              const strip = reelStrips[reelIdx];
              const translateY = reelTranslates[reelIdx];
              const animating = reelAnimating[reelIdx];
              const durationMs = REEL_STOP_DURATIONS_MS[reelIdx];

              return (
                <div
                  key={reelIdx}
                  className="relative overflow-hidden rounded-xl bg-[var(--k-surface)]"
                  style={{ height: ROW_HEIGHT * 3 }}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 z-10 h-12 bg-gradient-to-b from-[var(--k-surface)] to-transparent opacity-90"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-12 bg-gradient-to-t from-[var(--k-surface)] to-transparent opacity-90"
                  />

                  <div
                    style={{
                      transform: `translate3d(0, ${translateY}px, 0)`,
                      transition: animating
                        ? `transform ${durationMs}ms cubic-bezier(0.12, 0.86, 0.2, 1)`
                        : 'none',
                      willChange: animating ? 'transform' : 'auto',
                    }}
                  >
                    {strip.map((sym, cellIdx) => {
                      const meta = SLOT_SYMBOL_MAP[sym];
                      const isCenterSettled = !animating && cellIdx === 1;
                      return (
                        <div
                          key={`${reelIdx}-${cellIdx}-${sym}`}
                          style={{ height: ROW_HEIGHT }}
                          className="flex items-center justify-center select-none"
                        >
                          <div
                            style={{
                              backgroundColor: isCenterSettled
                                ? meta.surfaceTint
                                : 'transparent',
                            }}
                            className="flex h-12 w-12 items-center justify-center rounded-xl transition-colors duration-200"
                          >
                            <SlotSymbolGlyph symbol={sym} size={26} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Result (only when spinning or settled) & Spin Button */}
        <div className="mx-auto mt-5 flex max-w-[520px] flex-col items-center gap-3.5">
          {(isSpinning || lastOutcome) && (
            <div className="text-center">
              {isSpinning ? (
                <span className="font-mono text-xs text-[var(--k-text-sec)]">
                  Girando...
                </span>
              ) : lastOutcome && lastOutcome.prizeAwarded > 0 ? (
                <div className="inline-flex items-center gap-2 font-mono text-sm font-semibold text-[#4ADE80]">
                  <FaCheck className="h-3.5 w-3.5" />
                  <span>
                    {lastOutcome.label} · +{formatUsd(lastOutcome.prizeAwarded)}
                  </span>
                </div>
              ) : (
                <span className="text-xs text-[var(--k-text-muted)]">
                  Sem prêmio desta vez
                </span>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={isSpinning || state.freeSpins <= 0}
            onClick={handleSpin}
            className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-7 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 sm:w-auto sm:min-w-[260px] ${
              isSpinning || state.freeSpins <= 0
                ? 'bg-[var(--k-recessed)] text-[var(--k-text-muted)] cursor-not-allowed'
                : 'bg-[var(--k-accent-green)] text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] hover:bg-[var(--k-accent-green-hover)] cursor-pointer'
            }`}
          >
            <FaDice className="h-4 w-4 shrink-0" />
            <span>
              {isSpinning
                ? 'Girando...'
                : state.freeSpins > 0
                ? `Girar Roleta (${state.freeSpins})`
                : 'Sem Giros Disponíveis'}
            </span>
          </button>
        </div>
      </section>

      {/* Collapsible Paytable / RTP (Minimized by default) */}
      <section className="rounded-2xl bg-[var(--k-surface)]">
        <button
          type="button"
          onClick={() => setIsPaytableOpen((prev) => !prev)}
          aria-expanded={isPaytableOpen}
          className="flex w-full items-center justify-between gap-3 rounded-2xl px-5 py-3.5 text-left transition-colors hover:bg-[var(--k-hover)] cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <FaGift className="h-3.5 w-3.5 text-[var(--k-text-muted)]" />
            <span className="text-sm font-semibold text-white">
              Combinações &amp; Prêmios
            </span>
          </div>

          <FaChevronDown
            className={`h-3.5 w-3.5 text-[var(--k-text-sec)] transition-transform duration-200 ${
              isPaytableOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {isPaytableOpen && (
          <div className="flex flex-col gap-1.5 px-5 pb-5 pt-1">
            {paytableRows.map((row) => (
              <div
                key={row.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-[var(--k-recessed)] px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex shrink-0 items-center gap-1">
                    {row.outcomeType === 'TRIPLE' && row.symbol ? (
                      <>
                        <SlotSymbolGlyph symbol={row.symbol} size={18} />
                        <SlotSymbolGlyph symbol={row.symbol} size={18} />
                        <SlotSymbolGlyph symbol={row.symbol} size={18} />
                      </>
                    ) : row.outcomeType === 'PAIR' ? (
                      <>
                        <SlotSymbolGlyph symbol="ICE" size={18} />
                        <SlotSymbolGlyph symbol="ICE" size={18} />
                        <span className="font-mono text-xs text-[var(--k-text-muted)]">
                          ·
                        </span>
                      </>
                    ) : (
                      <span className="inline-flex h-[18px] w-[58px] items-center justify-start font-mono text-[11px] text-[var(--k-text-muted)]">
                        × × ×
                      </span>
                    )}
                  </div>
                  <span className="truncate text-xs font-medium text-white">
                    {row.label}
                  </span>
                </div>

                <div className="flex shrink-0 items-center font-mono text-xs tabular-nums">
                  <span
                    className={`min-w-[78px] text-right font-semibold ${
                      row.cappedPrize > 0
                        ? 'text-[#4ADE80]'
                        : 'text-[var(--k-text-muted)]'
                    }`}
                  >
                    {row.cappedPrize > 0 ? `+${formatUsd(row.cappedPrize)}` : 'Nada'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
