// @ts-nocheck
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineStyle,
  TickMarkType,
  createChart,
  type CandlestickData,
  type HistogramData,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import { normalizeCandleSeries, PAIR_CONFIGS, formatUsd } from '../services/marketFeed';
import type {
  AppTheme,
  BinaryTrade,
  Candle,
  ChartSettlementEffect,
  PairSymbol,
} from '../types/trading';

const CHART_THEMES: Record<
  AppTheme,
  {
    bg: string;
    text: string;
    grid: string;
    crosshairLine: string;
    crosshairLabelBg: string;
    border: string;
  }
> = {
  dark: {
    bg: '#0A0E17',
    text: '#94A3B8',
    grid: '#131C2E',
    crosshairLine: '#475569',
    crosshairLabelBg: '#172033',
    border: '#1B2740',
  },
  light: {
    bg: '#16191D',
    text: '#8D96A5',
    grid: '#1E232B',
    crosshairLine: '#525B6B',
    crosshairLabelBg: '#262C35',
    border: '#272D37',
  },
};

export interface ChartAnalysisTelemetry {
  focusedReads: number;
  pannedOrZoomed: boolean;
  panZoomStartedAt: number | null;
  calmHoverMs: number;
  isSweeping: boolean;
  isHoveringChart: boolean;
}

interface TradingChartProps {
  candles: Candle[];
  symbol: PairSymbol;
  activeTrades: BinaryTrade[];
  countdown: string;
  settlementEffect: ChartSettlementEffect | null;
  theme?: AppTheme;
  analysisEpoch?: number | string;
  onChartAnalyzeProgress?: (telemetry: ChartAnalysisTelemetry) => void;
}

function formatAxisTime(time: Time, tickMarkType: TickMarkType): string {
  const sec = typeof time === 'number' ? time : Number(time);
  if (!Number.isFinite(sec)) return '';
  const date = new Date(sec * 1000);

  if (
    tickMarkType === TickMarkType.DayOfMonth ||
    tickMarkType === TickMarkType.Month ||
    tickMarkType === TickMarkType.Year
  ) {
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  }

  return date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function TradingChart({
  candles,
  symbol,
  activeTrades,
  countdown,
  settlementEffect,
  theme = 'dark',
  analysisEpoch,
  onChartAnalyzeProgress,
}: TradingChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);
  const onAnalyzeRef = useRef(onChartAnalyzeProgress);
  onAnalyzeRef.current = onChartAnalyzeProgress;
  const themeRef = useRef<AppTheme>(theme);
  themeRef.current = theme;
  const symbolRef = useRef<PairSymbol>(symbol);
  symbolRef.current = symbol;

  // Genuine chart-analysis telemetry refs
  const focusedReadsRef = useRef<number>(0);
  const pannedOrZoomedRef = useRef<boolean>(false);
  const panZoomStartedAtRef = useRef<number | null>(null);
  const calmHoverMsRef = useRef<number>(0);
  const hoverEnterAtRef = useRef<number | null>(null);
  const countedTimesRef = useRef<Set<number>>(new Set());
  const dwellingTimeRef = useRef<number | null>(null);
  const dwellTimerRef = useRef<number | null>(null);
  const sweepTimestampsRef = useRef<number[]>([]);
  const sweepCooldownUntilRef = useRef<number>(0);
  const sweepResetTimerRef = useRef<number | null>(null);
  const hoverTickTimerRef = useRef<number | null>(null);
  const programmaticRangeUntilRef = useRef<number>(0);
  const baselineRangeRef = useRef<{ from: number; to: number } | null>(null);

  const prevSymbolRef = useRef<string>('');
  const prevLastTimeRef = useRef<number>(0);
  const prevLenRef = useRef<number>(0);
  const candleCountRef = useRef<number>(0);
  const autoExpectedSpanRef = useRef<number>(34);
  const isAutoModeRef = useRef<boolean>(true);

  const [isAutoMode, setIsAutoMode] = useState<boolean>(true);
  const [priceScaleWidth, setPriceScaleWidth] = useState<number>(66);

  // Reset per-round / per-symbol chart analysis telemetry
  useEffect(() => {
    focusedReadsRef.current = 0;
    pannedOrZoomedRef.current = false;
    panZoomStartedAtRef.current = null;
    calmHoverMsRef.current = 0;
    hoverEnterAtRef.current = null;
    countedTimesRef.current.clear();
    dwellingTimeRef.current = null;
    sweepTimestampsRef.current = [];
    sweepCooldownUntilRef.current = 0;
    baselineRangeRef.current = null;
    if (dwellTimerRef.current !== null) {
      window.clearTimeout(dwellTimerRef.current);
      dwellTimerRef.current = null;
    }
    if (sweepResetTimerRef.current !== null) {
      window.clearTimeout(sweepResetTimerRef.current);
      sweepResetTimerRef.current = null;
    }
  }, [analysisEpoch, symbol]);

  const [effectPos, setEffectPos] = useState<{
    id: number;
    x: number;
    y: number;
    placeLeft: boolean;
    profit: number;
    status: ChartSettlementEffect['status'];
  } | null>(null);

  const applyStandardAutoFit = useCallback(
    (chart: IChartApi, totalBars: number) => {
      const visibleCandles = 28;
      const rightOffset = 6;
      const safeCount = Math.max(1, totalBars);
      const from = Math.max(0, safeCount - visibleCandles);
      const to = safeCount + rightOffset;

      autoExpectedSpanRef.current = to - from;
      programmaticRangeUntilRef.current = Date.now() + 700;
      baselineRangeRef.current = { from, to };
      isAutoModeRef.current = true;
      setIsAutoMode(true);

      chart.priceScale('right').applyOptions({
        autoScale: true,
        scaleMargins: {
          top: 0.2,
          bottom: 0.24,
        },
      });
      chart.priceScale('right').setAutoScale(true);
      chart.timeScale().applyOptions({ rightOffset });
      chart.timeScale().setVisibleLogicalRange({ from, to });

      window.requestAnimationFrame(() => {
        if (chartRef.current !== chart) return;
        const refreshed = chart.timeScale().getVisibleLogicalRange();
        if (refreshed) {
          baselineRangeRef.current = { from: refreshed.from, to: refreshed.to };
          autoExpectedSpanRef.current = refreshed.to - refreshed.from;
        }
        const w = chart.priceScale('right').width();
        if (w > 0) setPriceScaleWidth(Math.round(w));
      });
    },
    []
  );

  const handleEnableAuto = useCallback(() => {
    const chart = chartRef.current;
    if (!chart) return;
    applyStandardAutoFit(chart, candleCountRef.current);
  }, [applyStandardAutoFit]);

  // Initialize TradingView Lightweight Charts instance once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const palette = CHART_THEMES[themeRef.current];
    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: palette.bg },
        textColor: palette.text,
        fontFamily: '"JetBrains Mono", ui-monospace, monospace',
        fontSize: 11,
        attributionLogo: true,
      },
      localization: {
        locale: 'pt-BR',
        timeFormatter: (time: Time) => {
          const sec = typeof time === 'number' ? time : Number(time);
          if (!Number.isFinite(sec)) return '';
          const d = new Date(sec * 1000);
          return d.toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          });
        },
      },
      grid: {
        vertLines: { color: palette.grid, style: LineStyle.Solid },
        horzLines: { color: palette.grid, style: LineStyle.Solid },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: palette.crosshairLine,
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: palette.crosshairLabelBg,
        },
        horzLine: {
          color: palette.crosshairLine,
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: palette.crosshairLabelBg,
        },
      },
      rightPriceScale: {
        borderColor: palette.border,
        scaleMargins: {
          top: 0.2,
          bottom: 0.24,
        },
      },
      timeScale: {
        borderColor: palette.border,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 6,
        barSpacing: 18,
        minBarSpacing: 3,
        tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) =>
          formatAxisTime(time, tickMarkType),
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    });

    const initialDecimals = PAIR_CONFIGS[symbolRef.current].priceDecimals;
    const initialMinMove = Number((10 ** -initialDecimals).toFixed(initialDecimals));
    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#22C55E',
      downColor: '#EF4444',
      borderVisible: false,
      wickUpColor: '#22C55E',
      wickDownColor: '#EF4444',
      priceLineColor: '#22C55E',
      priceLineWidth: 1,
      priceLineStyle: LineStyle.Dashed,
      lastValueVisible: true,
      priceFormat: { type: 'price', precision: initialDecimals, minMove: initialMinMove },
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
      lastValueVisible: false,
      priceLineVisible: false,
    });

    chart.priceScale('volume').applyOptions({
      scaleMargins: {
        top: 0.84,
        bottom: 0,
      },
    });

    const emitTelemetry = (isSweeping: boolean) => {
      onAnalyzeRef.current?.({
        focusedReads: focusedReadsRef.current,
        pannedOrZoomed: pannedOrZoomedRef.current,
        panZoomStartedAt: panZoomStartedAtRef.current,
        calmHoverMs: calmHoverMsRef.current,
        isSweeping,
        isHoveringChart: hoverEnterAtRef.current !== null,
      });
    };

    hoverTickTimerRef.current = window.setInterval(() => {
      const now = Date.now();
      if (hoverEnterAtRef.current === null) return;
      if (now < sweepCooldownUntilRef.current) return;

      const delta = Math.max(0, Math.min(600, now - hoverEnterAtRef.current));
      if (delta > 0) {
        calmHoverMsRef.current += delta;
        hoverEnterAtRef.current = now;
        emitTelemetry(false);
      }
    }, 250);

    const syncAutoStatusAfterManualInput = () => {
      window.requestAnimationFrame(() => {
        if (chartRef.current !== chart) return;
        if (Date.now() < programmaticRangeUntilRef.current) return;
        const autoScaleOn = chart.priceScale('right').options().autoScale;
        const scrollPos = chart.timeScale().scrollPosition();
        const visibleRange = chart.timeScale().getVisibleLogicalRange();
        const driftedFromLive =
          Number.isFinite(scrollPos) && Math.abs(scrollPos - 6) > 2;
        const zoomedManually =
          visibleRange !== null &&
          Math.abs(visibleRange.to - visibleRange.from - autoExpectedSpanRef.current) >
            3.5;
        if ((!autoScaleOn || driftedFromLive || zoomedManually) && isAutoModeRef.current) {
          isAutoModeRef.current = false;
          setIsAutoMode(false);
        }
      });
    };

    const handlePointerInteract = () => {
      const now = Date.now();
      if (hoverEnterAtRef.current === null && now >= sweepCooldownUntilRef.current) {
        hoverEnterAtRef.current = now;
      }
      if (!pannedOrZoomedRef.current) {
        calmHoverMsRef.current += 150;
      }
      emitTelemetry(now < sweepCooldownUntilRef.current);
    };
    container.addEventListener('pointerdown', handlePointerInteract, { passive: true });
    window.addEventListener('pointerup', syncAutoStatusAfterManualInput, {
      passive: true,
    });
    container.addEventListener('wheel', syncAutoStatusAfterManualInput, {
      passive: true,
    });

    chart.subscribeCrosshairMove((param) => {
      const now = Date.now();
      if (!param.time || !param.seriesData) {
        if (hoverEnterAtRef.current !== null && now >= sweepCooldownUntilRef.current) {
          calmHoverMsRef.current += Math.min(1_000, now - hoverEnterAtRef.current);
        }
        hoverEnterAtRef.current = null;
        dwellingTimeRef.current = null;
        if (dwellTimerRef.current !== null) {
          window.clearTimeout(dwellTimerRef.current);
          dwellTimerRef.current = null;
        }
        emitTelemetry(now < sweepCooldownUntilRef.current);
        return;
      }

      const candlePoint = param.seriesData.get(candleSeries) as
        | CandlestickData<UTCTimestamp>
        | undefined;
      if (candlePoint && typeof candlePoint.open === 'number') {

        if (hoverEnterAtRef.current === null) {
          hoverEnterAtRef.current = now;
          emitTelemetry(now < sweepCooldownUntilRef.current);
        }

        const timeSec =
          typeof param.time === 'number' ? param.time : Number(param.time);
        if (Number.isFinite(timeSec) && dwellingTimeRef.current !== timeSec) {
          sweepTimestampsRef.current = sweepTimestampsRef.current
            .filter((t) => now - t < 1_000)
            .concat(now);

          if (sweepTimestampsRef.current.length >= 15) {
            // Extreme frantic mouse whipping pauses progress briefly and auto-recovers
            sweepCooldownUntilRef.current = now + 1_200;
            hoverEnterAtRef.current = null;
            dwellingTimeRef.current = timeSec;
            if (dwellTimerRef.current !== null) {
              window.clearTimeout(dwellTimerRef.current);
              dwellTimerRef.current = null;
            }
            if (sweepResetTimerRef.current !== null) {
              window.clearTimeout(sweepResetTimerRef.current);
            }
            sweepResetTimerRef.current = window.setTimeout(() => {
              sweepResetTimerRef.current = null;
              sweepTimestampsRef.current = [];
              emitTelemetry(false);
            }, 1_250);
            emitTelemetry(true);
            return;
          }

          dwellingTimeRef.current = timeSec;
          if (dwellTimerRef.current !== null) {
            window.clearTimeout(dwellTimerRef.current);
          }

          dwellTimerRef.current = window.setTimeout(() => {
            dwellTimerRef.current = null;
            const settleNow = Date.now();
            if (
              dwellingTimeRef.current === timeSec &&
              settleNow >= sweepCooldownUntilRef.current
            ) {
              if (hoverEnterAtRef.current !== null) {
                calmHoverMsRef.current += Math.min(
                  1_000,
                  settleNow - hoverEnterAtRef.current
                );
                hoverEnterAtRef.current = settleNow;
              }
              if (!countedTimesRef.current.has(timeSec)) {
                countedTimesRef.current.add(timeSec);
                focusedReadsRef.current += 1;
              }
              emitTelemetry(false);
            }
          }, 400);
        }
      }
    });

    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      const now = Date.now();
      if (!range || now < programmaticRangeUntilRef.current) return;

      const scrollPos = chart.timeScale().scrollPosition();
      const autoScaleOn = chart.priceScale('right').options().autoScale;
      const curSpan = range.to - range.from;
      const zoomedManually = Math.abs(curSpan - autoExpectedSpanRef.current) > 3.5;
      if (
        isAutoModeRef.current &&
        (!autoScaleOn ||
          zoomedManually ||
          (Number.isFinite(scrollPos) && Math.abs(scrollPos - 6) > 2))
      ) {
        isAutoModeRef.current = false;
        setIsAutoMode(false);
      }

      if (!baselineRangeRef.current) {
        baselineRangeRef.current = { from: range.from, to: range.to };
        return;
      }
      const base = baselineRangeRef.current;
      const baseSpan = base.to - base.from;
      const movedEnough =
        Math.abs(range.from - base.from) >= 1.2 || Math.abs(curSpan - baseSpan) >= 1.2;
      if (movedEnough) {
        if (!pannedOrZoomedRef.current) {
          pannedOrZoomedRef.current = true;
          panZoomStartedAtRef.current = now;
        }
        emitTelemetry(now < sweepCooldownUntilRef.current);
      }
    });

    const resizeObs = new ResizeObserver(() => {
      if (chartRef.current !== chart) return;
      const w = chart.priceScale('right').width();
      if (w > 0) setPriceScaleWidth(Math.round(w));
    });
    resizeObs.observe(container);

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;

    return () => {
      resizeObs.disconnect();
      container.removeEventListener('pointerdown', handlePointerInteract);
      window.removeEventListener('pointerup', syncAutoStatusAfterManualInput);
      container.removeEventListener('wheel', syncAutoStatusAfterManualInput);
      if (dwellTimerRef.current !== null) {
        window.clearTimeout(dwellTimerRef.current);
        dwellTimerRef.current = null;
      }
      if (sweepResetTimerRef.current !== null) {
        window.clearTimeout(sweepResetTimerRef.current);
        sweepResetTimerRef.current = null;
      }
      if (hoverTickTimerRef.current !== null) {
        window.clearInterval(hoverTickTimerRef.current);
        hoverTickTimerRef.current = null;
      }
      priceLinesRef.current = [];
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
    };
  }, []);

  // Dynamically sync Lightweight Charts palette when theme switches
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const palette = CHART_THEMES[theme];
    chart.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: palette.bg },
        textColor: palette.text,
      },
      grid: {
        vertLines: { color: palette.grid },
        horzLines: { color: palette.grid },
      },
      crosshair: {
        vertLine: {
          color: palette.crosshairLine,
          labelBackgroundColor: palette.crosshairLabelBg,
        },
        horzLine: {
          color: palette.crosshairLine,
          labelBackgroundColor: palette.crosshairLabelBg,
        },
      },
      rightPriceScale: {
        borderColor: palette.border,
      },
      timeScale: {
        borderColor: palette.border,
      },
    });
  }, [theme]);

  // Update price precision & price scale width when symbol changes
  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    if (!chart || !candleSeries) return;

    const decimals = PAIR_CONFIGS[symbol].priceDecimals;
    const minMove = Number((10 ** -decimals).toFixed(decimals));

    candleSeries.applyOptions({
      priceFormat: { type: 'price', precision: decimals, minMove },
    });

    const rafId = window.requestAnimationFrame(() => {
      const w = chart.priceScale('right').width();
      if (w > 0) setPriceScaleWidth(Math.round(w));
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [symbol]);

  // Sync candle data (setData on pair switch, O(1) incremental update on live ticks)
  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    if (!chart || !candleSeries || !volumeSeries) return;

    if (candles.length === 0) {
      prevLenRef.current = 0;
      prevLastTimeRef.current = 0;
      return;
    }

    const safeCandles = normalizeCandleSeries(candles, symbol, 1);
    if (safeCandles.length === 0) {
      prevLenRef.current = 0;
      prevLastTimeRef.current = 0;
      return;
    }

    const last = safeCandles[safeCandles.length - 1];
    if (
      !last ||
      !Number.isFinite(last.time) ||
      last.time <= 0 ||
      !Number.isFinite(last.open) ||
      !Number.isFinite(last.high) ||
      !Number.isFinite(last.low) ||
      !Number.isFinite(last.close) ||
      last.open <= 0 ||
      last.high <= 0 ||
      last.low <= 0 ||
      last.close <= 0
    ) {
      return;
    }

    const lastTimeSec = Math.floor(last.time / 1000);
    const isNewDataset =
      prevSymbolRef.current !== symbol ||
      prevLenRef.current === 0 ||
      Math.abs(safeCandles.length - prevLenRef.current) > 2 ||
      lastTimeSec < prevLastTimeRef.current;

    if (isNewDataset) {
      const deduped = new Map<number, Candle>();
      for (const c of safeCandles) {
        if (
          !Number.isFinite(c.time) ||
          c.time <= 0 ||
          !Number.isFinite(c.open) ||
          !Number.isFinite(c.high) ||
          !Number.isFinite(c.low) ||
          !Number.isFinite(c.close) ||
          c.open <= 0 ||
          c.high <= 0 ||
          c.low <= 0 ||
          c.close <= 0
        ) {
          continue;
        }
        deduped.set(Math.floor(c.time / 1000), c);
      }
      const ordered = Array.from(deduped.entries()).sort((a, b) => a[0] - b[0]);
      if (ordered.length === 0) return;

      const candleData: CandlestickData<UTCTimestamp>[] = ordered.map(([sec, c]) => ({
        time: sec as UTCTimestamp,
        open: c.open,
        high: Math.max(c.high, c.open, c.close),
        low: Math.min(c.low, c.open, c.close),
        close: c.close,
      }));

      const volumeData: HistogramData<UTCTimestamp>[] = ordered.map(([sec, c]) => ({
        time: sec as UTCTimestamp,
        value: Number.isFinite(c.volume) && c.volume >= 0 ? c.volume : 0,
        color:
          c.close >= c.open
            ? 'rgba(34, 197, 94, 0.25)'
            : 'rgba(239, 68, 68, 0.25)',
      }));

      candleSeries.setData(candleData);
      volumeSeries.setData(volumeData);
      candleCountRef.current = candleData.length;

      applyStandardAutoFit(chart, candleData.length);

      prevSymbolRef.current = symbol;
      const latestOrdered = ordered[ordered.length - 1];
      prevLastTimeRef.current = latestOrdered ? latestOrdered[0] : lastTimeSec;
    } else {
      const timeSec = lastTimeSec as UTCTimestamp;
      const isBull = last.close >= last.open;
      const isNewBar = timeSec > prevLastTimeRef.current;

      candleSeries.update({
        time: timeSec,
        open: last.open,
        high: Math.max(last.high, last.open, last.close),
        low: Math.min(last.low, last.open, last.close),
        close: last.close,
      });

      volumeSeries.update({
        time: timeSec,
        value: Number.isFinite(last.volume) && last.volume >= 0 ? last.volume : 0,
        color: isBull ? 'rgba(34, 197, 94, 0.25)' : 'rgba(239, 68, 68, 0.25)',
      });

      if (isNewBar) {
        candleCountRef.current += 1;
        if (isAutoModeRef.current) {
          applyStandardAutoFit(chart, candleCountRef.current);
        }
      }

      prevLastTimeRef.current = lastTimeSec;
    }

    const isBullNow = last.close >= last.open;
    candleSeries.applyOptions({
      priceLineColor: isBullNow ? '#22C55E' : '#EF4444',
    });

    prevLenRef.current = safeCandles.length;
  }, [candles, symbol, applyStandardAutoFit]);

  // Draw active Entry price lines for open binary trades on this pair
  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    if (!candleSeries) return;

    for (const line of priceLinesRef.current) {
      candleSeries.removePriceLine(line);
    }
    priceLinesRef.current = [];

    const validCandles = candles.filter(
      (c) =>
        Number.isFinite(c.open) &&
        Number.isFinite(c.high) &&
        Number.isFinite(c.low) &&
        Number.isFinite(c.close) &&
        c.open > 0 &&
        c.high > 0 &&
        c.low > 0 &&
        c.close > 0
    );
    const recentCandles = validCandles.slice(-60);
    const candleLow = recentCandles.length
      ? Math.min(...recentCandles.map((c) => Math.min(c.low, c.open, c.close)))
      : 0;
    const candleHigh = recentCandles.length
      ? Math.max(...recentCandles.map((c) => Math.max(c.high, c.open, c.close)))
      : 0;

    const activeOnSymbol = activeTrades.filter(
      (t) =>
        t.symbol === symbol &&
        Number.isFinite(t.entryPrice) &&
        t.entryPrice > 0 &&
        // An entry older than the visible market regime must not become a
        // price-scale outlier (stale local state or a bad server payload).
        (!candleLow ||
          !candleHigh ||
          (t.entryPrice >= candleLow * 0.75 && t.entryPrice <= candleHigh * 1.25))
    );
    const created: IPriceLine[] = [];

    for (const trade of activeOnSymbol) {
      const sideColor = trade.side === 'CALL' ? '#22C55E' : '#EF4444';
      const label = trade.side === 'CALL' ? 'BUY' : 'SELL';
      const entryLine = candleSeries.createPriceLine({
        price: trade.entryPrice,
        color: sideColor,
        lineWidth: 1,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: `${label} ${formatUsd(trade.amount)}`,
      });
      created.push(entryLine);
    }

    priceLinesRef.current = created;
  }, [activeTrades, candles, symbol]);

  // Resolve pixel coordinate right next to the finished candle & closing price level
  useEffect(() => {
    if (!settlementEffect || settlementEffect.symbol !== symbol) {
      setEffectPos(null);
      return;
    }

    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    const container = containerRef.current;
    if (!chart || !candleSeries || !container) return;

    const rafId = window.requestAnimationFrame(() => {
      const width = container.clientWidth || 720;
      const height = container.clientHeight || 420;
      const scaleW = chart.priceScale('right').width() || priceScaleWidth || 66;

      const rawY = candleSeries.priceToCoordinate(settlementEffect.price);
      const rawX = chart
        .timeScale()
        .timeToCoordinate(
          Math.floor(settlementEffect.candleTime / 1000) as UTCTimestamp
        );

      const anchorX = rawX ?? width * 0.72;
      const anchorY = rawY ?? height * 0.48;

      const rightSpace = width - scaleW - anchorX;
      const placeLeft = rightSpace < 98;
      const x = placeLeft
        ? Math.max(16, anchorX - 12)
        : Math.min(width - scaleW - 92, anchorX + 12);
      const y = Math.max(40, Math.min(height - 46, anchorY));

      setEffectPos({
        id: settlementEffect.id,
        x,
        y,
        placeLeft,
        profit: settlementEffect.profit,
        status: settlementEffect.status,
      });
    });

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [settlementEffect, symbol, priceScaleWidth]);

  return (
    <div className="relative h-[420px] w-full sm:h-[460px] overflow-hidden">

      {countdown && (
        <div
          className="pointer-events-none absolute top-2 z-10 bg-[var(--k-ohlc-bg)] px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-[var(--k-text-muted)]"
          style={{ right: priceScaleWidth + 10 }}
        >
          <span className="text-[var(--k-text)]">{countdown}</span>
        </div>
      )}

      <button
        type="button"
        onClick={handleEnableAuto}
        aria-pressed={isAutoMode}
        title="Centralizar escala e acompanhar novas velas (Auto)"
        style={{ right: priceScaleWidth + 10 }}
        className={`absolute bottom-[34px] z-20 rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold tracking-tight transition-colors cursor-pointer ${
          isAutoMode
            ? 'bg-[var(--k-accent-blue)] text-white shadow-sm'
            : 'bg-[var(--k-recessed)] text-[var(--k-text-muted)] hover:bg-[var(--k-hover)] hover:text-white'
        }`}
      >
        Auto
      </button>

      {/* Floating +/- settlement effect emerging beside the finished candle */}
      <AnimatePresence>
        {effectPos && (
          <div
            key={effectPos.id}
            style={{ left: effectPos.x, top: effectPos.y }}
            className={`pointer-events-none absolute z-30 -translate-y-1/2 ${
              effectPos.placeLeft ? '-translate-x-full' : ''
            }`}
          >
            <motion.div
              initial={{
                opacity: 0,
                x: effectPos.placeLeft ? 6 : -6,
                y: 2,
                scale: 0.92,
              }}
              animate={{
                opacity: [0, 1, 1, 0],
                x: effectPos.placeLeft ? -4 : 4,
                y: -28,
                scale: [0.92, 1, 1, 0.97],
              }}
              exit={{ opacity: 0, transition: { duration: 0.25, ease: 'easeOut' } }}
              transition={{
                x: { duration: 0.6, ease: [0.22, 1, 0.36, 1] },
                y: { duration: 2.35, ease: [0.16, 1, 0.3, 1] },
                opacity: {
                  duration: 2.35,
                  times: [0, 0.14, 0.74, 1],
                  ease: 'easeInOut',
                },
                scale: {
                  duration: 2.35,
                  times: [0, 0.16, 0.76, 1],
                  ease: 'easeOut',
                },
              }}
              className={`will-change-transform rounded-lg px-2.5 py-1 font-mono text-xs font-semibold tabular-nums backdrop-blur-sm shadow-lg ${
                effectPos.status === 'GANHO'
                  ? 'bg-[#16A34A]/90 text-white'
                  : effectPos.status === 'PERDA'
                  ? 'bg-[#DC2626]/90 text-white'
                  : 'bg-[var(--k-overlay-strong)] text-[var(--k-text-sec)]'
              }`}
            >
              {effectPos.profit > 0
                ? `+${formatUsd(effectPos.profit)}`
                : formatUsd(effectPos.profit)}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label={`Gráfico de velas ${symbol}`}
      />
    </div>
  );
}
