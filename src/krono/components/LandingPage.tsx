// @ts-nocheck
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  LineStyle,
  createChart,
  type CandlestickData,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useScroll,
  useSpring,
} from 'motion/react';
import {
  FaArrowRight,
  FaArrowTrendDown,
  FaArrowTrendUp,
  FaCheck,
  FaCoins,
  FaGift,
  FaRightToBracket,
  FaUsers,
} from 'react-icons/fa6';
import { KronoLogo } from './KronoLogo';
import heroBanner from '@/assets/art/hero-ice-bg.webp.asset.json';
import iconUp from '@/assets/art/icon-up.png.asset.json';
import iconDown from '@/assets/art/icon-down.png.asset.json';
import trophyArt from '@/assets/art/trophy.png.asset.json';
import type { AppTheme } from '../types/trading';
import { playSoundFx } from '../utils/soundFx';

interface LandingPageProps {
  theme?: AppTheme;
  isAuthenticated?: boolean;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onEnterPlatform?: () => void;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

interface ShowcasePair {
  pair: string;
  basePrice: number;
  step: number;
  decimals: number;
  direction: 'ALTA' | 'BAIXA';
  seeds: number[];
}

const SHOWCASE_PAIRS: ShowcasePair[] = [
  {
    pair: 'BTC/USDT',
    basePrice: 94280.5,
    step: 46,
    decimals: 2,
    direction: 'ALTA',
    seeds: [94110, 94162, 94134, 94195, 94178, 94238, 94214, 94262, 94246, 94280.5],
  },
  {
    pair: 'ETH/USDT',
    basePrice: 3412.8,
    step: 6.2,
    decimals: 2,
    direction: 'ALTA',
    seeds: [3388, 3394, 3391, 3401, 3397, 3406, 3403, 3410, 3408, 3412.8],
  },
  {
    pair: 'SOL/USDT',
    basePrice: 218.4,
    step: 0.85,
    decimals: 2,
    direction: 'BAIXA',
    seeds: [221.4, 220.6, 221.1, 220.1, 220.5, 219.6, 219.9, 219.1, 219.3, 218.4],
  },
];

const MARKET_MARQUEE_ITEMS = [
  { pair: 'BTC/USDT', price: 94280.5, decimals: 2, change: '+2.41%' },
  { pair: 'ETH/USDT', price: 3412.8, decimals: 2, change: '+1.85%' },
  { pair: 'SOL/USDT', price: 218.4, decimals: 2, change: '+3.62%' },
  { pair: 'BNB/USDT', price: 618.2, decimals: 2, change: '+0.94%' },
  { pair: 'XRP/USDT', price: 2.418, decimals: 4, change: '+1.18%' },
  { pair: 'DOGE/USDT', price: 0.3428, decimals: 4, change: '+4.85%' },
] as const;

const FLOW_PHASES = [
  {
    num: '01',
    title: 'Leia o ritmo',
    description:
      'Observe a força das velas ao vivo e decida se o próximo movimento vai subir ou cair.',
  },
  {
    num: '02',
    title: 'Escolha o tempo',
    description:
      'Rodadas rápidas de 15 segundos a 15 minutos com alvo marcado direto no gráfico.',
  },
  {
    num: '03',
    title: 'Receba na hora',
    description:
      'Fechou na sua direção, +88% do valor cai automaticamente no saldo da carteira.',
  },
] as const;

const COPY_LEADERS_PREVIEW = [
  { initials: 'LA', name: 'Lucas Andrade', win: '74%', roi: '+148.6%' },
  { initials: 'EV', name: 'Elena Vance', win: '71%', roi: '+119.4%' },
  { initials: 'RK', name: 'Rafael Kurosawa', win: '69%', roi: '+94.2%' },
] as const;

const CHART_PALETTE: Record<
  AppTheme,
  { text: string; grid: string }
> = {
  dark: {
    text: '#94A3B8',
    grid: 'rgba(148, 163, 184, 0.06)',
  },
  light: {
    text: '#8D96A5',
    grid: 'rgba(141, 150, 165, 0.08)',
  },
};

const HeroAutonomousChart = memo(function HeroAutonomousChart({
  theme,
}: {
  theme: AppTheme;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const priceLineRef = useRef<IPriceLine | null>(null);

  const [pairIdx, setPairIdx] = useState(0);
  const [phase, setPhase] = useState<'tracking' | 'settled'>('tracking');
  const [livePrice, setLivePrice] = useState<number>(SHOWCASE_PAIRS[0].basePrice);
  const [targetPrice, setTargetPrice] = useState<number>(SHOWCASE_PAIRS[0].basePrice);
  const [countdown, setCountdown] = useState<number>(8);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const palette = CHART_PALETTE[theme];
    const chart = createChart(el, {
      width: el.clientWidth || 520,
      height: 248,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: palette.text,
        fontFamily: '"JetBrains Mono", ui-monospace, monospace',
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: palette.grid },
        horzLines: { color: palette.grid },
      },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.14, bottom: 0.14 },
      },
      timeScale: {
        borderVisible: false,
        timeVisible: false,
        rightOffset: 2,
        barSpacing: 24,
      },
      crosshair: {
        vertLine: { visible: false },
        horzLine: { visible: false },
      },
      handleScroll: false,
      handleScale: false,
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor: '#22C55E',
      downColor: '#EF4444',
      borderVisible: false,
      wickUpColor: '#22C55E',
      wickDownColor: '#EF4444',
    });

    chartRef.current = chart;
    seriesRef.current = series;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          chart.applyOptions({ width: Math.floor(entry.contentRect.width) });
          chart.timeScale().fitContent();
        }
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      priceLineRef.current = null;
    };
  }, [theme]);

  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartRef.current;
    if (!series || !chart) return;

    const cfg = SHOWCASE_PAIRS[pairIdx];
    const isUp = cfg.direction === 'ALTA';
    const baseTimeSec = Math.floor(Date.now() / 60000) * 60;
    const candles: CandlestickData<UTCTimestamp>[] = cfg.seeds.map((close, idx) => {
      const prev =
        idx === 0
          ? close - (isUp ? cfg.step * 0.6 : -cfg.step * 0.6)
          : cfg.seeds[idx - 1];
      const open = Number(prev.toFixed(cfg.decimals));
      return {
        time: (baseTimeSec - (cfg.seeds.length - idx) * 60) as UTCTimestamp,
        open,
        high: Number(
          (Math.max(open, close) + cfg.step * (0.34 + (idx % 3) * 0.14)).toFixed(
            cfg.decimals
          )
        ),
        low: Number(
          (Math.min(open, close) - cfg.step * (0.28 + ((idx + 1) % 3) * 0.12)).toFixed(
            cfg.decimals
          )
        ),
        close: Number(close.toFixed(cfg.decimals)),
      };
    });

    const anchor = candles[candles.length - 1].close;
    setTargetPrice(anchor);
    setLivePrice(anchor);
    setPhase('tracking');
    setCountdown(8);

    let nextTimeSec = baseTimeSec + 60;
    let activeCandle: CandlestickData<UTCTimestamp> = {
      time: nextTimeSec as UTCTimestamp,
      open: anchor,
      high: anchor,
      low: anchor,
      close: anchor,
    };
    candles.push(activeCandle);
    series.setData(candles);
    chart.timeScale().fitContent();

    if (priceLineRef.current) {
      series.removePriceLine(priceLineRef.current);
      priceLineRef.current = null;
    }

    priceLineRef.current = series.createPriceLine({
      price: anchor,
      color: isUp ? '#22C55E' : '#EF4444',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: isUp ? 'Alta' : 'Baixa',
    });

    let tickCount = 0;
    const totalTicks = 28;

    const tickInterval = window.setInterval(() => {
      tickCount += 1;
      const dir = isUp ? 1 : -1;
      const progress = Math.min(1, tickCount / totalTicks);
      const wave = Math.sin(tickCount * 0.85) * cfg.step * 0.3;
      const drift = dir * cfg.step * (0.35 + progress * 1.4);
      const nextClose = Number((anchor + drift + wave).toFixed(cfg.decimals));

      activeCandle = {
        ...activeCandle,
        high: Number(Math.max(activeCandle.high, nextClose).toFixed(cfg.decimals)),
        low: Number(Math.min(activeCandle.low, nextClose).toFixed(cfg.decimals)),
        close: nextClose,
      };
      series.update(activeCandle);
      setLivePrice(nextClose);

      if (tickCount === 14) {
        candles[candles.length - 1] = activeCandle;
        nextTimeSec += 60;
        activeCandle = {
          time: nextTimeSec as UTCTimestamp,
          open: nextClose,
          high: nextClose,
          low: nextClose,
          close: nextClose,
        };
        candles.push(activeCandle);
        series.update(activeCandle);
      }

      const secsLeft = Math.max(0, Math.ceil(((totalTicks - tickCount) * 280) / 1000));
      setCountdown(secsLeft);

      if (tickCount >= totalTicks) {
        setPhase('settled');
        window.clearInterval(tickInterval);
      }
    }, 280);

    const switchTimeout = window.setTimeout(() => {
      setPairIdx((prev) => (prev + 1) % SHOWCASE_PAIRS.length);
    }, 10200);

    return () => {
      window.clearInterval(tickInterval);
      window.clearTimeout(switchTimeout);
    };
  }, [pairIdx, theme]);

  const activeCfg = SHOWCASE_PAIRS[pairIdx];
  const isUp = activeCfg.direction === 'ALTA';
  const deltaPct = targetPrice > 0 ? ((livePrice - targetPrice) / targetPrice) * 100 : 0;
  const isFavorable = isUp ? livePrice >= targetPrice : livePrice <= targetPrice;

  return (
    <div className="relative overflow-hidden rounded-3xl bg-[var(--k-surface)] p-5 sm:p-6 shadow-2xl">
      {/* Live Header Strip */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-2 w-2 rounded-full bg-[#22C55E] animate-pulse" />
          <AnimatePresence mode="wait">
            <motion.span
              key={activeCfg.pair}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="font-mono text-base font-bold text-white"
            >
              {activeCfg.pair}
            </motion.span>
          </AnimatePresence>

          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-mono text-xs font-semibold ${
              isUp
                ? 'bg-[#22C55E]/15 text-[#4ADE80]'
                : 'bg-[#EF4444]/15 text-[#F87171]'
            }`}
          >
            {isUp ? (
              <FaArrowTrendUp className="h-3 w-3" />
            ) : (
              <FaArrowTrendDown className="h-3 w-3" />
            )}
            <span>{isUp ? 'Alta' : 'Baixa'}</span>
          </span>
        </div>

        <div className="font-mono text-lg font-bold tabular-nums text-white">
          $
          {livePrice.toLocaleString('en-US', {
            minimumFractionDigits: activeCfg.decimals,
            maximumFractionDigits: activeCfg.decimals,
          })}
        </div>
      </div>

      {/* Live Candlestick Chart */}
      <div ref={containerRef} className="h-[248px] w-full" />

      {/* Sleek Live Variation & Settlement Bar */}
      <div className="mt-4 flex flex-col gap-2.5 rounded-2xl bg-[var(--k-recessed)] px-4 py-3">
        <div className="flex items-center justify-between gap-3 font-mono text-xs tabular-nums">
          <div className="flex items-center gap-2.5">
            <span className="text-[var(--k-text-sec)]">Variação</span>
            <span
              className={`font-semibold ${
                isFavorable ? 'text-[#4ADE80]' : 'text-[var(--k-text-soft)]'
              }`}
            >
              {deltaPct >= 0 ? '+' : ''}
              {deltaPct.toFixed(2)}%
            </span>
          </div>

          <AnimatePresence mode="wait">
            {phase === 'settled' ? (
              <motion.span
                key="settled"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24 }}
                className="inline-flex items-center gap-1.5 font-bold text-[#4ADE80]"
              >
                <FaCheck className="h-3 w-3" />
                <span>+88% · +🧊 88.00</span>
              </motion.span>
            ) : (
              <motion.span
                key="counting"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="font-semibold text-[var(--k-text-soft)]"
              >
                Fechamento em {countdown}s
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--k-progress-track)]">
          <motion.div
            key={`${pairIdx}-${phase}`}
            initial={{ scaleX: phase === 'settled' ? 1 : 0 }}
            animate={{ scaleX: 1 }}
            transition={{
              duration: phase === 'settled' ? 0.35 : 7.8,
              ease: 'linear',
            }}
            style={{ transformOrigin: 'left center' }}
            className={`h-full w-full rounded-full ${
              isUp || phase === 'settled' ? 'bg-[#22C55E]' : 'bg-[#EF4444]'
            }`}
          />
        </div>
      </div>
    </div>
  );
});

const AutonomousCopyPreview = memo(function AutonomousCopyPreview() {
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % COPY_LEADERS_PREVIEW.length);
    }, 2200);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-[var(--k-recessed)] p-3.5">
      {COPY_LEADERS_PREVIEW.map((leader, idx) => {
        const active = idx === activeIdx;
        return (
          <div
            key={leader.name}
            className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-colors duration-300 ${
              active ? 'bg-[var(--k-hover)]' : 'bg-[var(--k-surface)]/70'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--k-active)] font-mono text-[11px] font-bold text-white">
                {leader.initials}
              </span>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-white">
                  {leader.name}
                </div>
                <div className="font-mono text-[10px] text-[var(--k-text-muted)]">
                  {leader.win} acertos
                </div>
              </div>
            </div>
            <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-[#4ADE80]">
              {leader.roi}
            </span>
          </div>
        );
      })}
    </div>
  );
});

const AutonomousCoinsPreview = memo(function AutonomousCoinsPreview() {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setStep((prev) => (prev + 1) % 3);
    }, 2400);
    return () => window.clearInterval(id);
  }, []);

  const items = [
    { label: 'IceBux', value: '🧊 1,250.00', accent: 'text-[#38BDF8]' },
    { label: 'Robux', value: 'R$ 500', accent: 'text-[#4ADE80]' },
    { label: 'FakeBux diário', value: 'F$ 100 grátis', accent: 'text-[#FBBF24]' },
  ] as const;

  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-[var(--k-recessed)] p-3.5">
      {items.map((item, idx) => {
        const active = idx === step;
        return (
          <div
            key={item.label}
            className={`flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 transition-colors duration-300 ${
              active ? 'bg-[var(--k-hover)]' : 'bg-[var(--k-surface)]/70'
            }`}
          >
            <span className="text-xs font-semibold text-white">{item.label}</span>
            <span className={`font-mono text-xs font-bold tabular-nums ${item.accent}`}>
              {item.value}
            </span>
          </div>
        );
      })}
    </div>
  );
});

const AutonomousSlotReelPreview = memo(function AutonomousSlotReelPreview() {
  const symbols = useMemo(() => ['💎', '7', '+150', '🧊', '⚡', '💎', '7', '+150'], []);

  return (
    <div className="grid grid-cols-3 gap-2.5">
      {[0, 1, 2].map((colIdx) => (
        <div
          key={colIdx}
          className="relative h-14 overflow-hidden rounded-xl bg-[var(--k-recessed)]"
        >
          <motion.div
            animate={{
              y: ['0%', '-50%'],
            }}
            transition={{
              duration: 5.2 + colIdx * 0.7,
              ease: 'linear',
              repeat: Infinity,
            }}
            className="flex flex-col items-center"
          >
            {symbols.map((sym, idx) => (
              <div
                key={`${colIdx}-${idx}`}
                className="flex h-14 w-full items-center justify-center font-mono text-base font-bold text-white"
              >
                {sym}
              </div>
            ))}
          </motion.div>
        </div>
      ))}
    </div>
  );
});

const AutonomousMarqueeStrip = memo(function AutonomousMarqueeStrip() {
  const doubled = useMemo(
    () => [...MARKET_MARQUEE_ITEMS, ...MARKET_MARQUEE_ITEMS],
    []
  );

  return (
    <div className="relative w-full overflow-hidden rounded-2xl bg-[var(--k-surface)] py-3.5">
      <motion.div
        animate={{ x: ['0%', '-50%'] }}
        transition={{ duration: 28, ease: 'linear', repeat: Infinity }}
        className="flex w-max items-center gap-4 px-2"
      >
        {doubled.map((item, idx) => (
          <div
            key={`${item.pair}-${idx}`}
            className="flex shrink-0 items-center gap-4 rounded-xl bg-[var(--k-recessed)] px-4 py-2.5 font-mono tabular-nums"
          >
            <span className="text-sm font-bold text-white">{item.pair}</span>
            <span className="text-sm text-[var(--k-text-soft)]">
              $
              {item.price.toLocaleString('en-US', {
                minimumFractionDigits: item.decimals,
                maximumFractionDigits: item.decimals,
              })}
            </span>
            <span className="text-xs font-semibold text-[#4ADE80]">
              {item.change}
            </span>
          </div>
        ))}
      </motion.div>
    </div>
  );
});

export function LandingPage({
  theme = 'dark',
  isAuthenticated = false,
  onOpenLogin,
  onOpenRegister,
  onEnterPlatform,
}: LandingPageProps) {
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    mass: 0.4,
  });

  const [autoPhase, setAutoPhase] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setAutoPhase((prev) => (prev + 1) % FLOW_PHASES.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, []);

  const primaryAction = () => {
    playSoundFx('modal_open');
    if (isAuthenticated && onEnterPlatform) {
      onEnterPlatform();
    } else {
      onOpenRegister();
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="topo"
        className="relative flex min-h-screen w-full flex-col overflow-x-clip bg-[var(--k-bg)] text-[var(--k-text)]"
      >
        {/* Top Scroll Progress */}
        <motion.div
          aria-hidden="true"
          style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
          className="fixed top-0 left-0 right-0 z-50 h-[2px] bg-[#22C55E]"
        />

        {/* Clean 3-Zone Top Bar */}
        <header className="mx-auto flex w-full max-w-[1160px] items-center justify-between gap-6 px-6 py-5">
          <a
            href="#topo"
            onClick={() => playSoundFx('nav')}
            className="inline-flex shrink-0 items-center whitespace-nowrap"
          >
            <KronoLogo />
          </a>

          <nav
            aria-label="Navegação"
            className="hidden items-center gap-7 text-sm font-medium text-[var(--k-text-sec)] md:flex"
          >
            <a
              href="#dinamica"
              onClick={() => playSoundFx('nav')}
              className="transition-colors hover:text-white"
            >
              Como funciona
            </a>
            <a
              href="#ecossistema"
              onClick={() => playSoundFx('nav')}
              className="transition-colors hover:text-white"
            >
              Ecossistema
            </a>
            <a
              href="#mercados"
              onClick={() => playSoundFx('nav')}
              className="transition-colors hover:text-white"
            >
              Mercados
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            {isAuthenticated && onEnterPlatform ? (
              <button
                type="button"
                onClick={primaryAction}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--k-accent-blue)] px-4 text-sm font-semibold text-white transition-all hover:bg-[var(--k-accent-blue-hover)] active:scale-[0.98] whitespace-nowrap cursor-pointer"
              >
                <span>Ir para o gráfico</span>
                <FaArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    playSoundFx('nav');
                    onOpenLogin();
                  }}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--k-surface)] px-4 text-sm font-medium text-[var(--k-text-soft)] transition-all hover:bg-[var(--k-hover)] hover:text-white active:scale-[0.98] whitespace-nowrap cursor-pointer"
                >
                  <FaRightToBracket className="h-3.5 w-3.5" />
                  <span>Entrar</span>
                </button>
                <button
                  type="button"
                  onClick={primaryAction}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--k-accent-green)] px-4 text-sm font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:bg-[var(--k-accent-green-hover)] active:scale-[0.98] whitespace-nowrap cursor-pointer"
                >
                  <span>Criar conta</span>
                </button>
              </>
            )}
          </div>
        </header>

        <main className="flex-1">
          {/* SECTION 1: Hero */}
          <div className="relative isolate">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
            <img src={heroBanner.url} alt="" fetchPriority="high" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = '/brand/hero-ice-bg.svg'; }} className="h-full w-full object-cover object-right opacity-70" />
            <div className="absolute inset-0 bg-[linear-gradient(90deg,var(--k-bg)_15%,transparent_70%),linear-gradient(0deg,var(--k-bg)_0%,transparent_35%)]" />
          </div>
          <section className="mx-auto grid w-full max-w-[1160px] grid-cols-1 items-center gap-10 px-6 pt-8 pb-16 lg:grid-cols-12 lg:gap-12 lg:pt-12 lg:pb-20">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
              className="flex flex-col items-start gap-6 lg:col-span-5"
            >
              <h1
                style={{ fontSize: 'clamp(2.3rem, 4.4vw, 3.75rem)', textWrap: 'balance' }}
                className="font-bold leading-[1.06] tracking-tight text-white"
              >
                Acerte o próximo movimento do gráfico.
              </h1>

              <p className="max-w-md text-base leading-relaxed text-[var(--k-text-sec)] sm:text-lg">
                Marque alta ou baixa em rodadas rápidas de 15s a 15m e ganhe +88% direto no seu saldo a cada acerto.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={primaryAction}
                  className="inline-flex min-h-[48px] items-center gap-2.5 rounded-xl bg-[var(--k-accent-green)] px-6 py-3 text-sm font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:bg-[var(--k-accent-green-hover)] active:scale-[0.98] cursor-pointer"
                >
                  <span>Começar grátis</span>
                  <FaArrowRight className="h-3.5 w-3.5" />
                </button>

                {!isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => {
                      playSoundFx('nav');
                      onOpenLogin();
                    }}
                    className="inline-flex min-h-[48px] items-center rounded-xl bg-[var(--k-surface)] px-5 py-3 text-sm font-medium text-[var(--k-text-soft)] transition-all hover:bg-[var(--k-hover)] hover:text-white active:scale-[0.98] cursor-pointer"
                  >
                    Já tenho conta
                  </button>
                )}
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.52, delay: 0.08, ease: EASE_OUT }}
              className="lg:col-span-7"
            >
              <div className="relative">
                <img
                  src={iconUp.url}
                  onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = '/brand/icon-up.svg'; }}
                  alt=""
                  aria-hidden="true"
                  width={84}
                  height={84}
                  className="pointer-events-none absolute -top-8 -left-6 z-10 h-[84px] w-[84px] drop-shadow-[0_8px_24px_rgba(34,197,94,0.45)]"
                />
                <img
                  src={iconDown.url}
                  onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = '/brand/icon-down.svg'; }}
                  alt=""
                  aria-hidden="true"
                  width={68}
                  height={68}
                  className="pointer-events-none absolute -right-4 -bottom-6 z-10 h-[68px] w-[68px] drop-shadow-[0_8px_24px_rgba(239,68,68,0.4)]"
                />
                <HeroAutonomousChart theme={theme} />
              </div>
            </motion.div>
          </section>
          </div>

          {/* SECTION 2: Autonomous 3-Phase Flow */}
          <section
            id="dinamica"
            className="mx-auto w-full max-w-[1160px] px-6 py-12 lg:py-16"
          >
            <div className="grid grid-cols-1 items-center gap-8 rounded-3xl bg-[var(--k-surface)] p-6 sm:p-9 lg:grid-cols-12">
              <div className="flex flex-col gap-5 lg:col-span-6">
                <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  Três passos até o próximo acerto
                </h2>

                <div className="flex flex-col gap-3">
                  {FLOW_PHASES.map((item, idx) => {
                    const active = autoPhase === idx;
                    return (
                      <div
                        key={item.num}
                        className={`rounded-2xl p-4 transition-colors duration-300 ${
                          active ? 'bg-[var(--k-recessed)]' : 'bg-transparent opacity-65'
                        }`}
                      >
                        <div className="flex items-baseline gap-3">
                          <span className="font-mono text-sm font-bold text-[#4ADE80]">
                            {item.num}
                          </span>
                          <h3 className="text-base font-semibold text-white">
                            {item.title}
                          </h3>
                        </div>
                        <p className="mt-1.5 pl-8 text-sm leading-relaxed text-[var(--k-text-sec)]">
                          {item.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Autonomous Animated Cycle Visual */}
              <div className="flex flex-col justify-between gap-6 rounded-2xl bg-[var(--k-recessed)] p-6 lg:col-span-6">
                <div className="flex items-center justify-between font-mono text-sm">
                  <span className="font-semibold text-white">
                    Ritmo da rodada
                  </span>
                  <span className="font-bold text-[#4ADE80]">+88%</span>
                </div>

                <div className="relative h-36 w-full overflow-hidden rounded-xl bg-[var(--k-surface)] p-4">
                  <svg
                    viewBox="0 0 360 110"
                    className="h-full w-full overflow-visible"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="krono-flow-grad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#22C55E" stopOpacity="0.26" />
                        <stop offset="100%" stopColor="#22C55E" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M8 82 C 55 80, 82 54, 130 62 C 175 70, 210 38, 258 42 C 296 45, 326 20, 352 16 L 352 108 L 8 108 Z"
                      fill="url(#krono-flow-grad)"
                    />
                    <motion.path
                      d="M8 82 C 55 80, 82 54, 130 62 C 175 70, 210 38, 258 42 C 296 45, 326 20, 352 16"
                      fill="none"
                      stroke="#22C55E"
                      strokeWidth="3"
                      strokeLinecap="round"
                      initial={{ pathLength: 0.25 }}
                      animate={{ pathLength: [0.25, 1, 1] }}
                      transition={{
                        duration: 3.2,
                        ease: 'easeInOut',
                        repeat: Infinity,
                      }}
                    />
                  </svg>

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={autoPhase}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.22 }}
                      className="absolute left-4 bottom-3 font-mono text-sm font-semibold text-white"
                    >
                      {autoPhase === 0
                        ? 'Direção marcada · Alta'
                        : autoPhase === 1
                        ? 'Acompanhando fechamento...'
                        : 'Acerto confirmado · +🧊 88.00'}
                    </motion.div>
                  </AnimatePresence>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {FLOW_PHASES.map((item, idx) => (
                    <div
                      key={item.num}
                      className="h-1.5 overflow-hidden rounded-full bg-[var(--k-progress-track)]"
                    >
                      {idx < autoPhase ? (
                        <div className="h-full w-full bg-[#22C55E]" />
                      ) : idx === autoPhase ? (
                        <motion.div
                          key={`bar-${autoPhase}`}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: 3.15, ease: 'linear' }}
                          style={{ transformOrigin: 'left center' }}
                          className="h-full w-full bg-[#22C55E]"
                        />
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 3: Ecosystem Bento Grid (Pure Animated UI, Zero Unrequested Images) */}
          <section
            id="ecossistema"
            className="mx-auto w-full max-w-[1160px] px-6 py-10 lg:py-14"
          >
            <h2 className="mb-6 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Tudo em um só lugar
            </h2>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <motion.article
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, ease: EASE_OUT }}
                className="flex flex-col justify-between gap-5 overflow-hidden rounded-3xl bg-[var(--k-surface)] p-6 lg:col-span-6"
              >
                <AutonomousCopyPreview />

                <div>
                  <div className="flex items-center gap-2.5 text-lg font-bold text-white">
                    <FaUsers className="h-4 w-4 text-[#3B82F6]" />
                    <h3>Copy Trade ao vivo</h3>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--k-text-sec)]">
                    Espelhe quem já lidera o ranking automaticamente ou monte sua própria comunidade com sua galera.
                  </p>
                </div>
              </motion.article>

              <motion.article
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: 0.06, ease: EASE_OUT }}
                className="flex flex-col justify-between gap-5 overflow-hidden rounded-3xl bg-[var(--k-surface)] p-6 lg:col-span-6"
              >
                <AutonomousCoinsPreview />

                <div>
                  <div className="flex items-center gap-2.5 text-lg font-bold text-white">
                    <FaCoins className="h-4 w-4 text-[#38BDF8]" />
                    <h3>IceBux, Robux & FakeBux</h3>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--k-text-sec)]">
                    Deposite com Crypto ou Robux, saque direto na carteira e pratique grátis todos os dias no modo FakeBux.
                  </p>
                </div>
              </motion.article>

              <motion.article
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: 0.1, ease: EASE_OUT }}
                className="grid grid-cols-1 items-center gap-6 rounded-3xl bg-[var(--k-surface)] p-6 lg:col-span-12 lg:grid-cols-12"
              >
                <div className="lg:col-span-6">
                  <div className="flex items-center gap-2.5 text-lg font-bold text-white">
                    <FaGift className="h-4 w-4 text-[#22C55E]" />
                    <h3>Roleta grátis e Ranking semanal</h3>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--k-text-sec)]">
                    Gire grátis no Free Money Slot, dispute o pódio entre os maiores retornos e acompanhe o chat ao vivo.
                  </p>
                </div>

                <div className="lg:col-span-6">
                  <AutonomousSlotReelPreview />
                </div>
              </motion.article>
            </div>
          </section>

          {/* SECTION 4: Live Market Marquee */}
          <section
            id="mercados"
            className="mx-auto w-full max-w-[1160px] px-6 py-8 lg:py-12"
          >
            <AutonomousMarqueeStrip />
          </section>

          {/* SECTION 5: Clean Conversion CTA */}
          <section className="mx-auto w-full max-w-[1160px] px-6 py-10 lg:py-16">
            <div className="relative flex flex-col items-start justify-between gap-6 overflow-hidden rounded-3xl bg-[var(--k-surface)] p-7 sm:flex-row sm:items-center sm:p-10">
              <div aria-hidden="true" className="pointer-events-none absolute -top-24 -left-24 h-64 w-64 rounded-full bg-[#38BDF8]/15 blur-3xl" />
              <div className="relative flex items-center gap-5">
              <img src={trophyArt.url} onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = '/brand/trophy.svg'; }} alt="" loading="lazy" width={112} height={112} className="hidden h-28 w-28 shrink-0 drop-shadow-[0_10px_30px_rgba(56,189,248,0.35)] sm:block" />
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  Pronto para testar sua leitura?
                </h2>
                <p className="mt-2 text-sm text-[var(--k-text-sec)] sm:text-base">
                  Receba F$ 100 gratuitos todos os dias para treinar no gráfico ao vivo sem arriscar nada.
                </p>
              </div>
              </div>

              <button
                type="button"
                onClick={primaryAction}
                className="inline-flex min-h-[48px] shrink-0 items-center gap-2.5 rounded-xl bg-[var(--k-accent-green)] px-6 py-3 text-sm font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:bg-[var(--k-accent-green-hover)] active:scale-[0.98] whitespace-nowrap cursor-pointer"
              >
                <span>Começar grátis</span>
                <FaArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>
        </main>

        {/* Quiet Footer */}
        <footer className="mx-auto flex w-full max-w-[1160px] flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-[var(--k-text-muted)]">
          <div className="flex items-center gap-4">
            <KronoLogo />
            <span>Gráfico ao vivo · Retorno instantâneo</span>
          </div>

          <div className="flex items-center gap-6">
            <a
              href="#dinamica"
              onClick={() => playSoundFx('nav')}
              className="transition-colors hover:text-white"
            >
              Como funciona
            </a>
            <a
              href="#ecossistema"
              onClick={() => playSoundFx('nav')}
              className="transition-colors hover:text-white"
            >
              Ecossistema
            </a>
            <a
              href="#mercados"
              onClick={() => playSoundFx('nav')}
              className="transition-colors hover:text-white"
            >
              Mercados
            </a>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
