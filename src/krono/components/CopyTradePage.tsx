// @ts-nocheck
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  createChart,
  type CandlestickData,
  type IChartApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import {
  FaArrowLeft,
  FaCheck,
  FaCrown,
  FaMagnifyingGlass,
  FaPlus,
  FaUsers,
  FaXmark,
} from 'react-icons/fa6';
import type { ActiveCopyPosition, CopyTrader } from '../data/copyTraders';
import type { AppTheme, PairSymbol } from '../types/trading';
import { playSoundFx } from '../utils/soundFx';
import { MarginDragBar } from './MarginDragBar';

interface CopyTradePageProps {
  communities: CopyTrader[];
  balance: number;
  maxOrderAmount: number;
  activeCopies: ActiveCopyPosition[];
  theme?: AppTheme;
  onStartCopy: (community: CopyTrader, amount: number) => void;
  onStopCopy: (communityId: string) => void;
  onCreateCommunity: (input: {
    name: string;
    strategy: string;
    bio: string;
    minCopyAmount: number;
    preferredPairs: PairSymbol[];
  }) => void;
  onNotify: (message: string, tone: 'error' | 'success') => void;
}

type SortKey = 'pnl' | 'winrate' | 'copiers';

interface OhlcBar {
  day: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

const CANDLE_THEME: Record<
  AppTheme,
  { bg: string; text: string; grid: string; crosshair: string; labelBg: string }
> = {
  dark: {
    bg: '#111827',
    text: '#94A3B8',
    grid: '#1A2436',
    crosshair: '#475569',
    labelBg: '#1E293B',
  },
  light: {
    bg: '#1C2025',
    text: '#8D96A5',
    grid: '#252A32',
    crosshair: '#525B6B',
    labelBg: '#262C35',
  },
};

function IceBuxIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="inline-block shrink-0"
    >
      <path
        d="M12 2.5L20.5 7.25V16.75L12 21.5L3.5 16.75V7.25L12 2.5Z"
        fill="#38BDF8"
        fillOpacity="0.2"
        stroke="#38BDF8"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M12 12L20.5 7.25M12 12L3.5 7.25M12 12V21.5"
        stroke="#7DD3FC"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function formatNum(value: number): string {
  return Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getOwnerInitials(ownerName: string): string {
  const parts = ownerName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return ownerName.trim().slice(0, 2).toUpperCase() || 'TR';
}

function buildPnlCandles(series: number[], seedStr: string): OhlcBar[] {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) | 0;
  }

  const minVal = Math.min(0, ...series);
  const maxVal = Math.max(1, ...series);
  const totalSpan = Math.max(10, maxVal - minVal);
  const wickBase = totalSpan * 0.025;

  return series.map((val, idx) => {
    const prev = idx === 0 ? 0 : series[idx - 1];
    const pseudoA = Math.abs(Math.sin(hash * 0.17 + idx * 1.63));
    const pseudoB = Math.abs(Math.cos(hash * 0.29 + idx * 2.11));
    const bodySpan = Math.abs(val - prev);
    const wickUp = Math.max(
      wickBase * (0.5 + pseudoA),
      bodySpan * (0.25 + pseudoA * 0.45)
    );
    const wickDown = Math.max(
      wickBase * (0.5 + pseudoB),
      bodySpan * (0.25 + pseudoB * 0.45)
    );
    const open = Number(prev.toFixed(2));
    const close = Number(val.toFixed(2));
    const high = Number((Math.max(open, close) + wickUp).toFixed(2));
    const low = Number((Math.min(open, close) - wickDown).toFixed(2));

    return {
      day: idx + 1,
      open,
      high,
      low,
      close,
    };
  });
}

const SmoothEquitySparkline = memo(function SmoothEquitySparkline({
  series,
  id,
  height = 50,
}: {
  series: number[];
  id: string;
  height?: number;
}) {
  const width = 220;
  const padX = 2;
  const padY = 6;

  const { linePath, areaPath, lastX, lastY, hasMovement } = useMemo(() => {
    const valid = series.some((v) => v !== 0);
    if (!valid || series.length < 2) {
      return {
        linePath: '',
        areaPath: '',
        lastX: width - padX,
        lastY: height / 2,
        hasMovement: false,
      };
    }

    const points = series.map((val, idx) => {
      const prev = idx === 0 ? 0 : series[idx - 1];
      const delta = val - prev;
      return val + delta * 1.8;
    });

    const minV = Math.min(...points);
    const maxV = Math.max(...points);
    const span = Math.max(1, maxV - minV);
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;

    const coords = points.map((v, i) => ({
      x: padX + (i / (points.length - 1)) * innerW,
      y: padY + ((maxV - v) / span) * innerH,
    }));

    let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i += 1) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const midX = ((prev.x + curr.x) / 2).toFixed(1);
      d += ` Q ${prev.x.toFixed(1)} ${prev.y.toFixed(1)}, ${midX} ${(
        (prev.y + curr.y) /
        2
      ).toFixed(1)}`;
    }
    const last = coords[coords.length - 1];
    d += ` T ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;

    const area = `${d} L ${last.x.toFixed(1)} ${height} L ${coords[0].x.toFixed(
      1
    )} ${height} Z`;

    return {
      linePath: d,
      areaPath: area,
      lastX: last.x,
      lastY: last.y,
      hasMovement: true,
    };
  }, [series, height]);

  const gradId = `ct-grad-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  if (!hasMovement) {
    return (
      <div
        className="flex w-full items-center justify-center text-xs text-[var(--k-text-dim)]"
        style={{ height }}
      >
        Sem histórico
      </div>
    );
  }

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full overflow-visible"
      style={{ height }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#22C55E" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#22C55E" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke="#22C55E"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={lastX} cy={lastY} r="3.2" fill="#4ADE80" />
    </svg>
  );
});

function Interactive30DayChart({
  community,
  theme,
}: {
  community: CopyTrader;
  theme: AppTheme;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const candles = useMemo(
    () => buildPnlCandles(community.pnl30dSeries, community.id),
    [community.pnl30dSeries, community.id]
  );
  const hasMovement = useMemo(
    () => community.pnl30dSeries.some((v) => v !== 0),
    [community.pnl30dSeries]
  );

  const [hoverDay, setHoverDay] = useState<OhlcBar | null>(null);
  const latestBar = candles[candles.length - 1] ?? {
    day: 30,
    open: 0,
    high: 0,
    low: 0,
    close: 0,
  };
  const activeBar = hoverDay ?? latestBar;
  const activeUp = activeBar.close >= activeBar.open;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !hasMovement) return;

    const palette = CANDLE_THEME[theme];
    const chart: IChartApi = createChart(el, {
      width: el.clientWidth || 520,
      height: 255,
      layout: {
        background: { type: ColorType.Solid, color: palette.bg },
        textColor: palette.text,
        fontFamily: '"JetBrains Mono", ui-monospace, monospace',
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: palette.grid },
        horzLines: { color: palette.grid },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: palette.crosshair,
          width: 1,
          style: 2,
          labelBackgroundColor: palette.labelBg,
        },
        horzLine: {
          color: palette.crosshair,
          width: 1,
          style: 2,
          labelBackgroundColor: palette.labelBg,
        },
      },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.12, bottom: 0.1 },
      },
      timeScale: {
        borderVisible: false,
        timeVisible: false,
        rightOffset: 2,
        barSpacing: 14,
      },
      handleScroll: false,
      handleScale: false,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#22C55E',
      downColor: '#EF4444',
      borderVisible: false,
      wickUpColor: '#22C55E',
      wickDownColor: '#EF4444',
      priceFormat: {
        type: 'custom',
        minMove: 0.01,
        formatter: (price: number) =>
          `${price >= 0 ? '+' : ''}${Math.round(price).toLocaleString('en-US')}`,
      },
    });

    const baseDaySec =
      Math.floor(Date.now() / 86400000) * 86400 - candles.length * 86400;
    const data: CandlestickData<UTCTimestamp>[] = candles.map((c, idx) => ({
      time: (baseDaySec + idx * 86400) as UTCTimestamp,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));

    const timeToBar = new Map<number, OhlcBar>();
    data.forEach((d, idx) => {
      timeToBar.set(Number(d.time), candles[idx]);
    });

    candleSeries.setData(data);
    chart.timeScale().fitContent();

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHoverDay(null);
        return;
      }
      const matched = timeToBar.get(Number(param.time));
      setHoverDay(matched ?? null);
    });

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          chart.applyOptions({ width: Math.floor(entry.contentRect.width) });
          chart.timeScale().fitContent();
        }
      }
    });
    resizeObserver.observe(el);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
    };
  }, [candles, hasMovement, theme]);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--k-text-sec)]">
          30 dias
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums">
          <span className="text-[var(--k-text-muted)]">Dia {activeBar.day}</span>
          <IceBuxIcon size={13} />
          <span
            className={`font-semibold ${
              activeBar.close >= 0 && activeUp
                ? 'text-[#4ADE80]'
                : activeBar.close < 0
                ? 'text-[#EF4444]'
                : 'text-[#4ADE80]'
            }`}
          >
            {activeBar.close >= 0 ? '+' : '-'}
            {formatNum(activeBar.close)}
          </span>
        </span>
      </div>

      {hasMovement ? (
        <div
          ref={containerRef}
          className="h-[255px] w-full overflow-hidden rounded-xl"
        />
      ) : (
        <div className="flex h-[255px] items-center justify-center rounded-xl bg-[var(--k-recessed)] text-xs text-[var(--k-text-muted)]">
          Sem histórico de velas ainda.
        </div>
      )}
    </div>
  );
}

export function CopyTradePage({
  communities,
  balance,
  maxOrderAmount,
  activeCopies,
  theme = 'dark',
  onStartCopy,
  onStopCopy,
  onCreateCommunity,
  onNotify,
}: CopyTradePageProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState<string>('');
  const [onlyCopying, setOnlyCopying] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<SortKey>('pnl');
  const [copyAmountInput, setCopyAmountInput] = useState<string>('250');
  const [copyPct, setCopyPct] = useState<number | null>(null);

  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>('');
  const [newMinAmount, setNewMinAmount] = useState<string>('25');

  const activeCopyMap = useMemo(() => {
    const map = new Map<string, ActiveCopyPosition>();
    for (const pos of activeCopies) {
      map.set(pos.traderId, pos);
    }
    return map;
  }, [activeCopies]);

  const topRecommended = useMemo(() => {
    return [...communities]
      .filter((c) => !c.isUserCreated)
      .sort((a, b) => b.pnl30dUsd - a.pnl30dUsd)
      .slice(0, 3);
  }, [communities]);

  const topIds = useMemo(
    () => new Set(topRecommended.map((c) => c.id)),
    [topRecommended]
  );

  const isDefaultDirectoryView =
    !onlyCopying && query.trim().length === 0 && sortBy === 'pnl';

  const tableList = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = communities.filter((c) => {
      if (isDefaultDirectoryView && topIds.has(c.id)) {
        return false;
      }
      if (onlyCopying && !activeCopyMap.has(c.id)) {
        return false;
      }
      if (!q) return true;
      return c.ownerName.toLowerCase().includes(q);
    });

    return [...list].sort((a, b) => {
      if (a.isUserCreated && !b.isUserCreated) return -1;
      if (!a.isUserCreated && b.isUserCreated) return 1;
      if (sortBy === 'winrate') return b.winRatePct - a.winRatePct;
      if (sortBy === 'copiers') return b.copiers - a.copiers;
      return b.pnl30dUsd - a.pnl30dUsd;
    });
  }, [
    communities,
    isDefaultDirectoryView,
    topIds,
    query,
    onlyCopying,
    sortBy,
    activeCopyMap,
  ]);

  const selectedCommunity = useMemo(
    () => communities.find((c) => c.id === selectedId) ?? null,
    [communities, selectedId]
  );

  const openDetail = (community: CopyTrader) => {
    playSoundFx('nav');
    setSelectedId(community.id);
    const defaultAmt = Math.max(
      community.minCopyAmount,
      Math.min(250, Math.floor(balance))
    );
    setCopyAmountInput(
      String(defaultAmt > 0 ? defaultAmt : community.minCopyAmount)
    );
    setCopyPct(null);
  };

  const maxAllocatable = Math.min(maxOrderAmount, Math.max(0, balance));
  const numericCopyAmount = useMemo(() => {
    const n = Number(copyAmountInput);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [copyAmountInput]);

  const currentCopyPct =
    copyPct !== null
      ? copyPct
      : maxAllocatable > 0
      ? Math.max(
          0,
          Math.min(100, Math.round((numericCopyAmount / maxAllocatable) * 100))
        )
      : 0;

  const handleCopyPctChange = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    setCopyPct(clamped);
    const amount = Math.max(
      0,
      Math.floor(maxAllocatable * (clamped / 100) * 100) / 100
    );
    setCopyAmountInput(String(amount));
  };

  const handleScaleCopyAmount = (factor: 0.5 | 2) => {
    setCopyPct(null);
    const base =
      numericCopyAmount > 0
        ? numericCopyAmount
        : maxAllocatable >= 1
        ? 1
        : maxAllocatable;
    if (base <= 0) {
      setCopyAmountInput('0');
      return;
    }
    const minAllowed = maxAllocatable >= 1 ? 1 : 0.01;
    const rawNext = Number((base * factor).toFixed(2));
    const capped =
      maxAllocatable > 0
        ? Math.min(maxAllocatable, Math.max(minAllowed, rawNext))
        : Math.max(1, rawNext);
    setCopyAmountInput(String(Number(capped.toFixed(2))));
    playSoundFx('select', { stepIndex: factor === 2 ? 2 : 0 });
  };

  const handleConfirmCopy = (community: CopyTrader) => {
    if (numericCopyAmount < community.minCopyAmount) {
      playSoundFx('error');
      onNotify(
        `Mínimo de ${formatNum(community.minCopyAmount)} IceBux.`,
        'error'
      );
      return;
    }
    if (numericCopyAmount > maxOrderAmount) {
      playSoundFx('error');
      onNotify(
        `Máximo de ${formatNum(maxOrderAmount)} IceBux por cópia.`,
        'error'
      );
      return;
    }
    if (numericCopyAmount > balance) {
      playSoundFx('error');
      onNotify('Saldo insuficiente.', 'error');
      return;
    }
    onStartCopy(community, Number(numericCopyAmount.toFixed(2)));
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    const minAmt = Math.max(5, Math.min(1000, Number(newMinAmount) || 25));

    if (trimmedName.length < 3) {
      playSoundFx('error');
      onNotify('Digite pelo menos 3 caracteres.', 'error');
      return;
    }

    playSoundFx('coin');
    onCreateCommunity({
      name: trimmedName,
      strategy: '',
      bio: '',
      minCopyAmount: minAmt,
      preferredPairs: ['BTC/USDT', 'ETH/USDT'],
    });
    setNewName('');
    setNewMinAmount('25');
    setIsCreating(false);
  };

  return (
    <AnimatePresence mode="wait">
      {selectedCommunity ? (
        <motion.div
          key={`detail-${selectedCommunity.id}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="mx-auto flex w-full max-w-[960px] flex-1 flex-col gap-5 px-4 pb-12 pt-4 sm:px-6"
        >
          {/* Minimal Back Bar */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                playSoundFx('nav');
                setSelectedId(null);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--k-surface)] px-4 py-2 text-xs font-semibold text-[var(--k-text-soft)] transition-all hover:bg-[var(--k-hover)] hover:text-white active:scale-[0.98] cursor-pointer"
            >
              <FaArrowLeft className="h-3.5 w-3.5" />
              <span>Voltar</span>
            </button>

            <span className="font-mono text-xs font-semibold text-[var(--k-text-muted)]">
              #{selectedCommunity.rank}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
            {/* Left: Clean Trader Card + Chart Only */}
            <section className="rounded-2xl bg-[var(--k-surface)] p-5 sm:p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--k-recessed)] font-mono text-sm font-bold text-white"
                    style={{
                      boxShadow: `inset 0 0 0 1.5px ${selectedCommunity.accentHex}66`,
                    }}
                  >
                    {getOwnerInitials(selectedCommunity.ownerName)}
                  </div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-lg font-semibold text-white">
                      {selectedCommunity.ownerName}
                    </h1>
                    {selectedCommunity.rank <= 3 &&
                      !selectedCommunity.isUserCreated && (
                        <FaCrown className="h-3.5 w-3.5 text-[#F59E0B]" />
                      )}
                  </div>
                </div>

                <div className="text-left sm:text-right font-mono tabular-nums">
                  <div className="inline-flex items-center gap-1.5 text-xl font-bold text-[#4ADE80]">
                    <IceBuxIcon size={16} />
                    <span>+{formatNum(selectedCommunity.pnl30dUsd)}</span>
                  </div>
                  <div className="text-xs font-semibold text-[#22C55E]">
                    +{selectedCommunity.roi30dPct.toFixed(1)}%
                  </div>
                </div>
              </div>

              {/* Clean 3-Stat Row */}
              <div className="mt-5 grid grid-cols-3 gap-3 font-mono tabular-nums">
                <div className="rounded-xl bg-[var(--k-recessed)] px-3.5 py-2.5">
                  <div className="font-sans text-[11px] text-[var(--k-text-muted)]">
                    Win Rate
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-white">
                    {selectedCommunity.winRatePct}%
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--k-recessed)] px-3.5 py-2.5">
                  <div className="font-sans text-[11px] text-[var(--k-text-muted)]">
                    Membros
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-white">
                    {selectedCommunity.copiers}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--k-recessed)] px-3.5 py-2.5">
                  <div className="font-sans text-[11px] text-[var(--k-text-muted)]">
                    Operações
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-white">
                    {selectedCommunity.trades30d}
                  </div>
                </div>
              </div>

              <div className="mt-6">
                <Interactive30DayChart
                  community={selectedCommunity}
                  theme={theme}
                />
              </div>
            </section>

            {/* Right: Clean Allocation Panel */}
            <section className="rounded-2xl bg-[var(--k-surface)] p-5 sm:p-6 lg:sticky lg:top-4 lg:col-span-5">
              {(() => {
                const existingPos = activeCopyMap.get(selectedCommunity.id);
                return (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-semibold text-white">
                        {selectedCommunity.isUserCreated
                          ? 'Sua sala'
                          : existingPos
                          ? 'Gerenciar cópia'
                          : 'Copiar'}
                      </h2>
                      <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--k-text-muted)]">
                        Mín. <IceBuxIcon size={12} />{' '}
                        {formatNum(selectedCommunity.minCopyAmount)}
                      </span>
                    </div>

                    {selectedCommunity.isUserCreated ? (
                      <div className="mt-4 rounded-xl bg-[var(--k-recessed)] p-4 text-xs text-[var(--k-text-sec)]">
                        Entradas na aba Trading são replicadas aqui.
                      </div>
                    ) : (
                      <div className="mt-4 flex flex-col gap-4">
                        {existingPos && (
                          <div className="rounded-xl bg-[var(--k-recessed)] p-4">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-[var(--k-text-muted)]">
                                Alocado
                              </span>
                              <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums text-white">
                                <IceBuxIcon size={12} />
                                {formatNum(existingPos.allocatedAmount)}
                              </span>
                            </div>
                            <div className="mt-2 flex items-center justify-between text-xs">
                              <span className="text-[var(--k-text-muted)]">
                                Retorno
                              </span>
                              <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums text-[#4ADE80]">
                                <IceBuxIcon size={12} />
                                +{formatNum(existingPos.copyPnl)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onStopCopy(selectedCommunity.id)}
                              className="mt-3.5 w-full rounded-xl bg-[#DC2626]/15 py-2 text-xs font-semibold text-[#EF4444] transition-all hover:bg-[#DC2626] hover:text-white active:scale-[0.98] cursor-pointer"
                            >
                              Encerrar cópia
                            </button>
                          </div>
                        )}

                        <div>
                          <div className="mb-1.5 flex items-center justify-between text-xs">
                            <label
                              htmlFor="copy-amount-input"
                              className="text-[var(--k-text-sec)]"
                            >
                              {existingPos ? 'Adicionar capital' : 'Valor'}
                            </label>
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-[var(--k-text-muted)]">
                              <IceBuxIcon size={12} />
                              {formatNum(balance)}
                            </span>
                          </div>

                          <div className="flex items-center rounded-xl bg-[var(--k-recessed)] focus-within:ring-2 focus-within:ring-[var(--k-accent-blue)] transition-shadow">
                            <span className="pl-3 select-none">
                              <IceBuxIcon size={16} />
                            </span>
                            <input
                              id="copy-amount-input"
                              type="number"
                              min={0}
                              max={maxOrderAmount}
                              step="any"
                              value={copyAmountInput}
                              onChange={(e) => {
                                setCopyPct(null);
                                setCopyAmountInput(e.target.value);
                              }}
                              className="min-w-0 flex-1 bg-transparent px-2.5 py-2.5 font-mono text-base font-semibold tabular-nums text-white outline-none"
                            />
                            <div className="flex shrink-0 items-center gap-1 pr-1.5">
                              <button
                                type="button"
                                onClick={() => handleScaleCopyAmount(0.5)}
                                className="rounded-lg bg-[var(--k-surface)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--k-text-sec)] transition-all hover:bg-[var(--k-hover)] hover:text-white active:scale-95 cursor-pointer"
                              >
                                1/2
                              </button>
                              <button
                                type="button"
                                onClick={() => handleScaleCopyAmount(2)}
                                className="rounded-lg bg-[var(--k-surface)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--k-text-sec)] transition-all hover:bg-[var(--k-hover)] hover:text-white active:scale-95 cursor-pointer"
                              >
                                2x
                              </button>
                            </div>
                          </div>
                        </div>

                        <MarginDragBar
                          percent={currentCopyPct}
                          maxAllocatable={maxAllocatable}
                          onChangePercent={handleCopyPctChange}
                        />

                        <button
                          type="button"
                          onClick={() => handleConfirmCopy(selectedCommunity)}
                          className="min-h-[46px] rounded-xl bg-[var(--k-accent-green)] px-5 py-3 text-sm font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:bg-[var(--k-accent-green-hover)] active:scale-[0.98] cursor-pointer"
                        >
                          {existingPos ? 'Adicionar capital' : 'Entrar e copiar'}
                        </button>
                      </div>
                    )}
                  </>
                );
              })()}
            </section>
          </div>
        </motion.div>
      ) : (
        <motion.div
          key="directory"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="mx-auto flex w-full max-w-[960px] flex-1 flex-col gap-5 px-4 pb-12 pt-4 sm:px-6"
        >
          {/* Minimal Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FaUsers className="h-4 w-4 text-[var(--k-text-muted)]" />
              <h1 className="text-xl font-semibold tracking-tight text-white">
                Copy Trade
              </h1>
            </div>

            <button
              type="button"
              onClick={() =>
                setIsCreating((v) => {
                  const next = !v;
                  playSoundFx(next ? 'modal_open' : 'modal_close');
                  return next;
                })
              }
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--k-surface)] px-3.5 py-2 text-xs font-semibold text-white transition-all hover:bg-[var(--k-hover)] active:scale-[0.98] cursor-pointer whitespace-nowrap"
            >
              {isCreating ? (
                <>
                  <FaXmark className="h-3.5 w-3.5" />
                  <span>Fechar</span>
                </>
              ) : (
                <>
                  <FaPlus className="h-3.5 w-3.5 text-[var(--k-accent-blue)]" />
                  <span>Criar sala</span>
                </>
              )}
            </button>
          </div>

          {/* Minimal Expandable Create Form */}
          <AnimatePresence initial={false}>
            {isCreating && (
              <motion.form
                initial={{ opacity: 0, y: -8, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.99 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                onSubmit={handleCreateSubmit}
                className="flex flex-wrap items-center gap-3 rounded-2xl bg-[var(--k-surface)] p-4"
              >
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nome da sala"
                  maxLength={32}
                  className="min-w-[180px] flex-1 rounded-xl bg-[var(--k-recessed)] px-3.5 py-2.5 text-xs text-white outline-none focus:ring-2 focus:ring-[var(--k-accent-blue)] placeholder:text-[var(--k-text-dim)]"
                />
                <div className="flex w-36 items-center gap-2 rounded-xl bg-[var(--k-recessed)] px-3 focus-within:ring-2 focus-within:ring-[var(--k-accent-blue)]">
                  <span className="text-[11px] text-[var(--k-text-muted)]">
                    Mín.
                  </span>
                  <IceBuxIcon size={13} />
                  <input
                    type="number"
                    min={5}
                    max={1000}
                    value={newMinAmount}
                    onChange={(e) => setNewMinAmount(e.target.value)}
                    className="w-full bg-transparent py-2.5 font-mono text-xs text-white outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-[var(--k-accent-green)] px-5 py-2.5 text-xs font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:bg-[var(--k-accent-green-hover)] active:scale-[0.98] cursor-pointer"
                >
                  Publicar
                </button>
              </motion.form>
            )}
          </AnimatePresence>

          {/* Active Copied Strip */}
          {activeCopies.length > 0 && (
            <section
              aria-label="Copiando agora"
              className="flex flex-wrap items-center gap-2"
            >
              {activeCopies.map((pos) => {
                const community = communities.find(
                  (c) => c.id === pos.traderId
                );
                if (!community) return null;
                return (
                  <div
                    key={pos.traderId}
                    onClick={() => openDetail(community)}
                    className="flex items-center gap-3 rounded-xl bg-[var(--k-surface)] px-3.5 py-2 transition-colors hover:bg-[var(--k-hover)] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                      <FaCheck className="h-3 w-3 text-[#22C55E]" />
                      <span>{community.ownerName}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums text-[#4ADE80]">
                      <IceBuxIcon size={12} />+{formatNum(pos.copyPnl)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onStopCopy(pos.traderId);
                      }}
                      className="rounded-lg bg-[var(--k-recessed)] px-2 py-0.5 text-[11px] text-[var(--k-text-sec)] hover:bg-[#DC2626] hover:text-white cursor-pointer"
                    >
                      Encerrar
                    </button>
                  </div>
                );
              })}
            </section>
          )}

          {/* Top 3 Spotlight Cards: Ultra Clean Focal Hierarchy */}
          <section
            aria-label="Destaques"
            className="grid grid-cols-1 gap-4 md:grid-cols-3"
          >
            {topRecommended.map((community, idx) => {
              const isCopying = activeCopyMap.has(community.id);
              const crownColor =
                idx === 0 ? '#FBBF24' : idx === 1 ? '#CBD5E1' : '#F59E0B';

              return (
                <article
                  key={community.id}
                  onClick={() => openDetail(community)}
                  className="flex flex-col justify-between gap-4 rounded-2xl bg-[var(--k-surface)] p-5 transition-all hover:bg-[var(--k-hover)] active:scale-[0.99] cursor-pointer"
                >
                  {/* Clean Header: Avatar + Name + Crown */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--k-recessed)] font-mono text-xs font-bold text-white"
                        style={{
                          boxShadow: `inset 0 0 0 1px ${community.accentHex}55`,
                        }}
                      >
                        {getOwnerInitials(community.ownerName)}
                      </div>
                      <h2 className="truncate text-sm font-semibold text-white">
                        {community.ownerName}
                      </h2>
                    </div>

                    <FaCrown
                      className="h-4 w-4 shrink-0"
                      style={{ color: crownColor }}
                    />
                  </div>

                  {/* Smooth Curve */}
                  <SmoothEquitySparkline
                    series={community.pnl30dSeries}
                    id={`spot-${community.id}`}
                    height={50}
                  />

                  {/* Focal Profit + Copy Button */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-mono tabular-nums">
                      <div className="inline-flex items-center gap-1.5 text-lg font-bold text-[#4ADE80]">
                        <IceBuxIcon size={15} />
                        <span>+{formatNum(community.pnl30dUsd)}</span>
                      </div>
                      <div className="text-xs font-medium text-[var(--k-text-sec)]">
                        {community.winRatePct}% Win · +{community.roi30dPct.toFixed(0)}%
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDetail(community);
                      }}
                      className={`shrink-0 rounded-xl px-4 py-2 text-xs font-semibold transition-all active:scale-95 cursor-pointer ${
                        isCopying
                          ? 'bg-[#22C55E]/15 text-[#4ADE80]'
                          : 'bg-[var(--k-accent-blue)] text-white hover:bg-[var(--k-accent-blue-hover)]'
                      }`}
                    >
                      {isCopying ? 'Copiando' : 'Copiar'}
                    </button>
                  </div>
                </article>
              );
            })}
          </section>

          {/* Compact Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 rounded-xl bg-[var(--k-surface)] px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--k-accent-blue)]">
                <FaMagnifyingGlass className="h-3.5 w-3.5 text-[var(--k-text-muted)]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar trader..."
                  aria-label="Buscar trader"
                  className="w-36 bg-transparent text-xs text-white outline-none placeholder:text-[var(--k-text-dim)] sm:w-48"
                />
              </div>

              {activeCopies.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    playSoundFx('filter');
                    setOnlyCopying((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                    onlyCopying
                      ? 'bg-[#22C55E]/15 text-[#4ADE80]'
                      : 'bg-[var(--k-surface)] text-[var(--k-text-sec)] hover:text-white'
                  }`}
                >
                  <FaCheck className="h-3 w-3" />
                  <span>Copiando</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-0.5 rounded-xl bg-[var(--k-surface)] p-1 text-xs">
              {(
                [
                  { id: 'pnl', label: 'Lucro' },
                  { id: 'winrate', label: 'Win Rate' },
                  { id: 'copiers', label: 'Membros' },
                ] as const
              ).map((opt) => {
                const active = sortBy === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      if (sortBy !== opt.id) playSoundFx('filter');
                      setSortBy(opt.id);
                    }}
                    className={`relative rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                      active
                        ? 'text-white font-semibold'
                        : 'text-[var(--k-text-sec)] hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="copy-sort-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 450,
                          damping: 34,
                        }}
                        className="absolute inset-0 rounded-lg bg-[var(--k-recessed)]"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ultra-Clean 5-Column List */}
          <section
            aria-label="Lista de traders"
            className="overflow-x-auto rounded-2xl bg-[var(--k-surface)]"
          >
            {tableList.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-[var(--k-text-muted)]">
                Nenhum trader encontrado.
              </div>
            ) : (
              <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[var(--k-recessed)] text-[var(--k-text-muted)]">
                    <th className="w-14 px-4 py-3 font-medium">#</th>
                    <th className="px-4 py-3 font-medium">Trader</th>
                    <th className="px-4 py-3 text-right font-medium">Win Rate</th>
                    <th className="px-4 py-3 text-right font-medium">Lucro 30d</th>
                    <th className="w-28 px-4 py-3 text-right font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {tableList.map((community) => {
                    const isCopying = activeCopyMap.has(community.id);
                    return (
                      <tr
                        key={community.id}
                        onClick={() => openDetail(community)}
                        className="transition-colors hover:bg-[var(--k-row-hover)] cursor-pointer"
                      >
                        <td className="px-4 py-3.5 font-mono font-semibold tabular-nums text-[var(--k-text-sec)]">
                          #{community.rank}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--k-recessed)] font-mono text-[10px] font-bold text-white"
                              style={{
                                boxShadow: `inset 0 0 0 1px ${community.accentHex}55`,
                              }}
                            >
                              {getOwnerInitials(community.ownerName)}
                            </div>
                            <span className="truncate font-semibold text-white">
                              {community.ownerName}
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-white">
                          {community.winRatePct}%
                        </td>

                        <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-[#4ADE80]">
                          <span className="inline-flex items-center justify-end gap-1.5">
                            <IceBuxIcon size={13} />
                            <span>+{formatNum(community.pnl30dUsd)}</span>
                          </span>
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openDetail(community);
                            }}
                            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all active:scale-95 cursor-pointer ${
                              isCopying
                                ? 'bg-[#22C55E]/15 text-[#4ADE80]'
                                : 'bg-[var(--k-recessed)] text-white hover:bg-[var(--k-accent-blue)]'
                            }`}
                          >
                            {isCopying ? 'Copiando' : 'Copiar'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
