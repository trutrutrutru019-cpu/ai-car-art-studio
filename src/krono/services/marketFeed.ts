// @ts-nocheck
import type {
  BinaryTrade,
  Candle,
  PairConfig,
  PairSymbol,
  TickerInfo,
  Timeframe,
  TradingCurrency,
} from '../types/trading';

export const PAIR_CONFIGS: Record<PairSymbol, PairConfig> = {
  'BTC/USDT': {
    symbol: 'BTC/USDT',
    name: 'Bitcoin',
    binanceSymbol: 'BTCUSDT',
    okxInstId: 'BTC-USDT',
    baseAsset: 'BTC',
    priceDecimals: 2,
    circulatingSupply: 19_850_000,
  },
  'ETH/USDT': {
    symbol: 'ETH/USDT',
    name: 'Ethereum',
    binanceSymbol: 'ETHUSDT',
    okxInstId: 'ETH-USDT',
    baseAsset: 'ETH',
    priceDecimals: 2,
    circulatingSupply: 120_700_000,
  },
  'SOL/USDT': {
    symbol: 'SOL/USDT',
    name: 'Solana',
    binanceSymbol: 'SOLUSDT',
    okxInstId: 'SOL-USDT',
    baseAsset: 'SOL',
    priceDecimals: 2,
    circulatingSupply: 515_000_000,
  },
  'BNB/USDT': {
    symbol: 'BNB/USDT',
    name: 'BNB',
    binanceSymbol: 'BNBUSDT',
    okxInstId: 'BNB-USDT',
    baseAsset: 'BNB',
    priceDecimals: 2,
    circulatingSupply: 142_500_000,
  },
  'XRP/USDT': {
    symbol: 'XRP/USDT',
    name: 'XRP',
    binanceSymbol: 'XRPUSDT',
    okxInstId: 'XRP-USDT',
    baseAsset: 'XRP',
    priceDecimals: 4,
    circulatingSupply: 58_300_000_000,
  },
  'DOGE/USDT': {
    symbol: 'DOGE/USDT',
    name: 'Dogecoin',
    binanceSymbol: 'DOGEUSDT',
    okxInstId: 'DOGE-USDT',
    baseAsset: 'DOGE',
    priceDecimals: 5,
    circulatingSupply: 148_800_000_000,
  },
  'ADA/USDT': {
    symbol: 'ADA/USDT',
    name: 'Cardano',
    binanceSymbol: 'ADAUSDT',
    okxInstId: 'ADA-USDT',
    baseAsset: 'ADA',
    priceDecimals: 4,
    circulatingSupply: 35_300_000_000,
  },
  'AVAX/USDT': {
    symbol: 'AVAX/USDT',
    name: 'Avalanche',
    binanceSymbol: 'AVAXUSDT',
    okxInstId: 'AVAX-USDT',
    baseAsset: 'AVAX',
    priceDecimals: 2,
    circulatingSupply: 415_000_000,
  },
  'LINK/USDT': {
    symbol: 'LINK/USDT',
    name: 'Chainlink',
    binanceSymbol: 'LINKUSDT',
    okxInstId: 'LINK-USDT',
    baseAsset: 'LINK',
    priceDecimals: 3,
    circulatingSupply: 657_000_000,
  },
  'LTC/USDT': {
    symbol: 'LTC/USDT',
    name: 'Litecoin',
    binanceSymbol: 'LTCUSDT',
    okxInstId: 'LTC-USDT',
    baseAsset: 'LTC',
    priceDecimals: 2,
    circulatingSupply: 75_700_000,
  },
};

export const ALL_PAIRS: PairSymbol[] = [
  'BTC/USDT',
  'ETH/USDT',
  'SOL/USDT',
  'BNB/USDT',
  'XRP/USDT',
  'DOGE/USDT',
  'ADA/USDT',
  'AVAX/USDT',
  'LINK/USDT',
  'LTC/USDT',
];

// Free CoinGecko image CDN catalog. Images are proxied by /api/icon.
export const COIN_LOGO_URLS: Record<string, string> = {
  BTC: 'https://assets.coingecko.com/coins/images/1/large/bitcoin.png',
  ETH: 'https://assets.coingecko.com/coins/images/279/large/ethereum.png',
  SOL: 'https://assets.coingecko.com/coins/images/4128/large/solana.png',
  BNB: 'https://assets.coingecko.com/coins/images/825/large/bnb-icon2_2x.png',
  XRP: 'https://assets.coingecko.com/coins/images/44/large/xrp-symbol-white-128.png',
  DOGE: 'https://assets.coingecko.com/coins/images/5/large/dogecoin.png',
  ADA: 'https://assets.coingecko.com/coins/images/975/large/cardano.png',
  AVAX: 'https://assets.coingecko.com/coins/images/12559/large/Avalanche_Circle_RedWhite_Trans.png',
  LINK: 'https://assets.coingecko.com/coins/images/877/large/chainlink-new-logo.png',
  LTC: 'https://assets.coingecko.com/coins/images/2/large/litecoin.png',
};

const FALLBACK_PRICES: Record<PairSymbol, number> = {
  'BTC/USDT': 90_000, 'ETH/USDT': 3_000, 'SOL/USDT': 140, 'BNB/USDT': 650,
  'XRP/USDT': 2, 'DOGE/USDT': 0.2, 'ADA/USDT': 0.7, 'AVAX/USDT': 25,
  'LINK/USDT': 15, 'LTC/USDT': 90,
};

export function createInitialPairMap<T>(value: T): Record<PairSymbol, T> {
  return {
    'BTC/USDT': value,
    'ETH/USDT': value,
    'SOL/USDT': value,
    'BNB/USDT': value,
    'XRP/USDT': value,
    'DOGE/USDT': value,
    'ADA/USDT': value,
    'AVAX/USDT': value,
    'LINK/USDT': value,
    'LTC/USDT': value,
  };
}

export const BINANCE_TO_PAIR: Record<string, PairSymbol> = {
  BTCUSDT: 'BTC/USDT',
  ETHUSDT: 'ETH/USDT',
  SOLUSDT: 'SOL/USDT',
  BNBUSDT: 'BNB/USDT',
  XRPUSDT: 'XRP/USDT',
  DOGEUSDT: 'DOGE/USDT',
  ADAUSDT: 'ADA/USDT',
  AVAXUSDT: 'AVAX/USDT',
  LINKUSDT: 'LINK/USDT',
  LTCUSDT: 'LTC/USDT',
};

export const TIMEFRAME_MS: Record<Timeframe, number> = {
  '1s': 1_000,
  '5s': 5_000,
  '15m': 900_000,
};

export const LIVE_TICK_MS = 500;

/** Visual-only fallback while market providers are unavailable. */
export function createFallbackCandles(
  symbol: PairSymbol,
  count = 90,
  anchorPrice?: number
): Candle[] {
  const safeCount = Math.max(24, Math.min(300, Math.floor(count)));
  const step = 15 * 60 * 1000;
  const end = Math.floor(Date.now() / step) * step;
  const seed = [...symbol].reduce((total, char) => total + char.charCodeAt(0), 0);
  let close = Number.isFinite(anchorPrice) && anchorPrice > 0
    ? anchorPrice
    : FALLBACK_PRICES[symbol];
  const output: Candle[] = [];
  for (let index = safeCount - 1; index >= 0; index -= 1) {
    const phase = (index + seed) % 13;
    const drift = ((phase - 6) / 6) * 0.0018;
    const open = close / (1 + drift);
    output.push({
      time: end - index * step,
      open,
      high: Math.max(open, close) * 1.0009,
      low: Math.min(open, close) * 0.9991,
      close,
      volume: Math.max(1, close * (0.4 + (phase % 5) / 10)),
    });
    close = open;
  }
  return output;
}

export function formatPrice(price: number, symbol: PairSymbol): string {
  if (!Number.isFinite(price)) return '---';
  const decimals = PAIR_CONFIGS[symbol].priceDecimals;
  return price.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function getMarketCap(price: number, symbol: PairSymbol): number {
  if (!Number.isFinite(price) || price <= 0) return 0;
  return price * PAIR_CONFIGS[symbol].circulatingSupply;
}

function getMarketCapUnit(absMcap: number): { divisor: number; suffix: string; defaultDecimals: number } {
  if (absMcap >= 1e12) return { divisor: 1e12, suffix: 'T', defaultDecimals: 4 };
  if (absMcap >= 1e11) return { divisor: 1e9, suffix: 'B', defaultDecimals: 2 };
  if (absMcap >= 1e9) return { divisor: 1e9, suffix: 'B', defaultDecimals: 3 };
  if (absMcap >= 1e8) return { divisor: 1e6, suffix: 'M', defaultDecimals: 2 };
  if (absMcap >= 1e6) return { divisor: 1e6, suffix: 'M', defaultDecimals: 3 };
  if (absMcap >= 1e3) return { divisor: 1e3, suffix: 'K', defaultDecimals: 2 };
  return { divisor: 1, suffix: '', defaultDecimals: 2 };
}

export function formatMarketCapValue(mcap: number, decimalsOverride?: number): string {
  if (!Number.isFinite(mcap) || mcap <= 0) return '---';
  const abs = Math.abs(mcap);
  const { divisor, suffix, defaultDecimals } = getMarketCapUnit(abs);
  const decimals = decimalsOverride ?? defaultDecimals;
  const scaled = abs / divisor;
  return `$${scaled.toFixed(decimals)}${suffix}`;
}

export function formatMarketCap(
  price: number,
  symbol: PairSymbol,
  decimalsOverride?: number
): string {
  if (!Number.isFinite(price) || price <= 0) return '---';
  return formatMarketCapValue(getMarketCap(price, symbol), decimalsOverride);
}

export function formatMarketCapTickmarks(
  priceValues: number[],
  symbol: PairSymbol
): string[] {
  if (priceValues.length === 0) return [];
  const supply = PAIR_CONFIGS[symbol].circulatingSupply;
  const mcaps = priceValues.map((p) => (Number.isFinite(p) && p > 0 ? p * supply : 0));
  const sorted = mcaps
    .filter((v) => v > 0)
    .slice()
    .sort((a, b) => a - b);

  let minDiff = Infinity;
  for (let i = 1; i < sorted.length; i += 1) {
    const diff = sorted[i] - sorted[i - 1];
    if (diff > 0 && diff < minDiff) {
      minDiff = diff;
    }
  }

  return mcaps.map((mcap) => {
    if (mcap <= 0) return '$0';
    const { divisor, suffix } = getMarketCapUnit(mcap);
    let decimals = 2;
    if (Number.isFinite(minDiff) && minDiff > 0) {
      const stepInUnit = minDiff / divisor;
      if (stepInUnit > 0) {
        decimals = Math.max(1, Math.min(4, Math.ceil(-Math.log10(stepInUnit))));
      }
    }
    return `$${(mcap / divisor).toFixed(decimals)}${suffix}`;
  });
}

export function formatIceBux(value: number): string {
  if (!Number.isFinite(value)) return '🧊 0.00';
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return value < 0 ? `-🧊 ${formatted}` : `🧊 ${formatted}`;
}

export const formatUsd = formatIceBux;

export function formatFakeBux(value: number): string {
  if (!Number.isFinite(value)) return 'F$ 0.00';
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return value < 0 ? `-F$ ${formatted}` : `F$ ${formatted}`;
}

export function formatTradeCurrency(
  value: number,
  currency: TradingCurrency = 'ICEBUX'
): string {
  return currency === 'FAKEBUX' ? formatFakeBux(value) : formatIceBux(value);
}

export function formatCandleCountdown(timeframe: Timeframe = '5s', nowMs = Date.now()): string {
  const stepMs = TIMEFRAME_MS[timeframe];
  const remainingMs = Math.max(0, stepMs - (nowMs % stepMs));
  if (timeframe === '1s') {
    const tenths = Math.max(0.2, Math.ceil((remainingMs / 1000) * 5) / 5);
    return `${tenths.toFixed(1)}s`;
  }
  const totalSec = Math.ceil(remainingMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function isValidCandle(c: Candle | undefined | null): c is Candle {
  return Boolean(
    c &&
      Number.isFinite(c.time) &&
      Number.isFinite(c.open) &&
      Number.isFinite(c.high) &&
      Number.isFinite(c.low) &&
      Number.isFinite(c.close) &&
      c.time > 0 &&
      c.open > 0 &&
      c.high > 0 &&
      c.low > 0 &&
      c.close > 0
  );
}

/** Keep one coherent price regime before passing data to the chart. */
export function normalizeCandleSeries(
  input: Candle[] | undefined,
  symbol: PairSymbol,
  minimum = 24
): Candle[] {
  if (!Array.isArray(input)) return [];
  const byTime = new Map<number, Candle>();
  for (const raw of input) {
    if (!isValidCandle(raw)) continue;
    const time = Math.floor(raw.time / 1000) * 1000;
    byTime.set(time, {
      time,
      open: raw.open,
      high: Math.max(raw.high, raw.open, raw.close),
      low: Math.min(raw.low, raw.open, raw.close),
      close: raw.close,
      volume: Number.isFinite(raw.volume) && raw.volume >= 0 ? raw.volume : 0,
    });
  }

  const ordered = [...byTime.values()].sort((a, b) => a.time - b.time);
  if (ordered.length === 0) return [];
  const closes = ordered.map((c) => c.close).sort((a, b) => a - b);
  const median = closes[Math.floor(closes.length / 2)];
  const reference = Number.isFinite(median) && median > 0 ? median : FALLBACK_PRICES[symbol];
  const regimeSafe = ordered.filter(
    (c) => c.close >= reference / 4 && c.close <= reference * 4
  );

  const coherent: Candle[] = [];
  for (const candle of regimeSafe) {
    const previous = coherent.at(-1);
    // Isolated 2x spikes are provider/data errors, not a valid 15m move.
    if (previous && (candle.close < previous.close * 0.5 || candle.close > previous.close * 2)) {
      continue;
    }
    coherent.push(candle);
  }
  return coherent.length >= Math.min(minimum, ordered.length) ? coherent : [];
}

export async function fetchRealKlines(
  symbol: PairSymbol,
  timeframe: Timeframe = '15m',
  limit = 90
): Promise<{ candles: Candle[]; source: string }> {
  const cfg = PAIR_CONFIGS[symbol];
  const res = await fetch(
    `/api/klines?symbol=${cfg.binanceSymbol}&interval=${timeframe}&limit=${limit}`,
    { cache: 'no-store', signal: AbortSignal.timeout(6500) }
  );
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = (await res.json()) as { candles: Candle[]; source: string };
  if (!Array.isArray(data.candles)) {
    throw new Error('Empty candles response');
  }

  const sanitized = normalizeCandleSeries(data.candles, symbol, 1);

  if (sanitized.length === 0) {
    throw new Error('Empty candles response');
  }
  // Never concatenate fallback candles from another price regime.
  return { candles: sanitized, source: data.source };
}

export async function fetchRealTickers(): Promise<Partial<Record<PairSymbol, TickerInfo>>> {
  const res = await fetch('/api/tickers', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const payload = (await res.json()) as {
    tickers: Record<string, TickerInfo>;
  };

  const result: Partial<Record<PairSymbol, TickerInfo>> = {};
  for (const pair of ALL_PAIRS) {
    const binanceSym = PAIR_CONFIGS[pair].binanceSymbol;
    if (payload.tickers[binanceSym]) {
      result[pair] = payload.tickers[binanceSym];
    }
  }
  return result;
}

/**
 * Computes initial real market pressure from recent real candlesticks.
 */
export function computeCandleSentiment(candles: Candle[]): number {
  const recent = candles.slice(-24).filter(isValidCandle);
  if (recent.length === 0) return 50;
  let buyVol = 0;
  let sellVol = 0;
  for (const c of recent) {
    const vol = c.volume > 0 ? c.volume : Math.abs(c.close - c.open) + 0.01;
    if (c.close >= c.open) buyVol += vol;
    else sellVol += vol;
  }
  const sum = buyVol + sellVol;
  if (sum <= 0) return 50;
  return Math.max(15, Math.min(85, Math.round((buyVol / sum) * 100)));
}

type MicroRegime = 'chop' | 'wave_up' | 'wave_down' | 'quiet';

interface TradeBridgePlan {
  tradeId: string;
  startedAtMs: number;
  prices: number[];
  cursor: number;
}

interface SymbolMotionBaseline {
  tradeId: string | null;
  lastBucket: number;
  constantTickPct: number;
  baseBarVolume: number;
  regime: MicroRegime;
  regimeTicksLeft: number;
  streakDir: 1 | -1;
  streakCount: number;
  volScale: number;
  tradeBridge: TradeBridgePlan | null;
}

const createMotionEntry = (
  constantTickPct: number,
  baseBarVolume: number
): SymbolMotionBaseline => ({
  tradeId: null,
  lastBucket: -1,
  constantTickPct,
  baseBarVolume,
  regime: 'chop',
  regimeTicksLeft: 14,
  streakDir: 1,
  streakCount: 0,
  volScale: 1,
  tradeBridge: null,
});

interface CoinMotionProfile {
  tickMultiplier: number;
  minTickClamp: number;
  maxTickClamp: number;
  volMin: number;
  volMax: number;
  quietVol: number;
  chopVol: number;
  waveVol: number;
  quietWeight: number;
  waveWeight: number;
  waveTilt: number;
  meanReversionBias: number;
  burstChance: number;
  burstScale: number;
  wickChance: number;
  wickScale: number;
}

const COIN_MOTION_PROFILES: Record<PairSymbol, CoinMotionProfile> = {
  // Bitcoin: benchmark steady major-cap rhythm
  'BTC/USDT': {
    tickMultiplier: 1.0,
    minTickClamp: 0.0003,
    maxTickClamp: 0.00072,
    volMin: 0.58,
    volMax: 1.18,
    quietVol: 0.64,
    chopVol: 0.9,
    waveVol: 1.05,
    quietWeight: 0.2,
    waveWeight: 0.46,
    waveTilt: 0.06,
    meanReversionBias: 0.14,
    burstChance: 0.08,
    burstScale: 1.35,
    wickChance: 0.36,
    wickScale: 0.45,
  },
  // Ethereum: moves closely like Bitcoin
  'ETH/USDT': {
    tickMultiplier: 1.03,
    minTickClamp: 0.00032,
    maxTickClamp: 0.00075,
    volMin: 0.58,
    volMax: 1.2,
    quietVol: 0.64,
    chopVol: 0.9,
    waveVol: 1.06,
    quietWeight: 0.19,
    waveWeight: 0.47,
    waveTilt: 0.06,
    meanReversionBias: 0.14,
    burstChance: 0.09,
    burstScale: 1.38,
    wickChance: 0.36,
    wickScale: 0.46,
  },
  // Solana: lively volatility & momentum swings, noticeably below meme-coin chaos
  'SOL/USDT': {
    tickMultiplier: 1.38,
    minTickClamp: 0.00046,
    maxTickClamp: 0.00112,
    volMin: 0.65,
    volMax: 1.36,
    quietVol: 0.72,
    chopVol: 0.96,
    waveVol: 1.16,
    quietWeight: 0.12,
    waveWeight: 0.56,
    waveTilt: 0.08,
    meanReversionBias: 0.1,
    burstChance: 0.16,
    burstScale: 1.62,
    wickChance: 0.44,
    wickScale: 0.6,
  },
  // BNB: calm & controlled large-cap exchange token
  'BNB/USDT': {
    tickMultiplier: 0.82,
    minTickClamp: 0.00024,
    maxTickClamp: 0.00058,
    volMin: 0.55,
    volMax: 1.08,
    quietVol: 0.6,
    chopVol: 0.85,
    waveVol: 0.98,
    quietWeight: 0.26,
    waveWeight: 0.4,
    waveTilt: 0.05,
    meanReversionBias: 0.16,
    burstChance: 0.06,
    burstScale: 1.24,
    wickChance: 0.3,
    wickScale: 0.38,
  },
  // XRP: tight, small up/down variations and frequent micro mean-reversion
  'XRP/USDT': {
    tickMultiplier: 0.46,
    minTickClamp: 0.00014,
    maxTickClamp: 0.00032,
    volMin: 0.45,
    volMax: 0.92,
    quietVol: 0.52,
    chopVol: 0.74,
    waveVol: 0.86,
    quietWeight: 0.42,
    waveWeight: 0.24,
    waveTilt: 0.035,
    meanReversionBias: 0.22,
    burstChance: 0.03,
    burstScale: 1.12,
    wickChance: 0.22,
    wickScale: 0.24,
  },
  // Dogecoin: aggressive spikes, sharp bursts, and wide whipsaw candles
  'DOGE/USDT': {
    tickMultiplier: 1.88,
    minTickClamp: 0.00072,
    maxTickClamp: 0.00175,
    volMin: 0.78,
    volMax: 1.62,
    quietVol: 0.82,
    chopVol: 1.08,
    waveVol: 1.32,
    quietWeight: 0.06,
    waveWeight: 0.64,
    waveTilt: 0.1,
    meanReversionBias: 0.06,
    burstChance: 0.26,
    burstScale: 2.1,
    wickChance: 0.58,
    wickScale: 0.82,
  },
  'ADA/USDT': {
    tickMultiplier: 0.74,
    minTickClamp: 0.00022,
    maxTickClamp: 0.00054,
    volMin: 0.52,
    volMax: 1.04,
    quietVol: 0.58,
    chopVol: 0.82,
    waveVol: 0.96,
    quietWeight: 0.28,
    waveWeight: 0.38,
    waveTilt: 0.05,
    meanReversionBias: 0.17,
    burstChance: 0.06,
    burstScale: 1.22,
    wickChance: 0.28,
    wickScale: 0.35,
  },
  'AVAX/USDT': {
    tickMultiplier: 1.32,
    minTickClamp: 0.00044,
    maxTickClamp: 0.00105,
    volMin: 0.64,
    volMax: 1.32,
    quietVol: 0.7,
    chopVol: 0.94,
    waveVol: 1.14,
    quietWeight: 0.14,
    waveWeight: 0.54,
    waveTilt: 0.075,
    meanReversionBias: 0.11,
    burstChance: 0.15,
    burstScale: 1.56,
    wickChance: 0.42,
    wickScale: 0.56,
  },
  'LINK/USDT': {
    tickMultiplier: 1.05,
    minTickClamp: 0.00032,
    maxTickClamp: 0.00078,
    volMin: 0.58,
    volMax: 1.2,
    quietVol: 0.64,
    chopVol: 0.9,
    waveVol: 1.06,
    quietWeight: 0.2,
    waveWeight: 0.46,
    waveTilt: 0.06,
    meanReversionBias: 0.14,
    burstChance: 0.09,
    burstScale: 1.38,
    wickChance: 0.36,
    wickScale: 0.46,
  },
  'LTC/USDT': {
    tickMultiplier: 0.82,
    minTickClamp: 0.00024,
    maxTickClamp: 0.00058,
    volMin: 0.55,
    volMax: 1.08,
    quietVol: 0.6,
    chopVol: 0.85,
    waveVol: 0.98,
    quietWeight: 0.25,
    waveWeight: 0.4,
    waveTilt: 0.05,
    meanReversionBias: 0.16,
    burstChance: 0.06,
    burstScale: 1.25,
    wickChance: 0.3,
    wickScale: 0.38,
  },
};

const MOTION_BASELINE: Record<PairSymbol, SymbolMotionBaseline> = {
  'BTC/USDT': createMotionEntry(0.00042, 180),
  'ETH/USDT': createMotionEntry(0.00044, 1400),
  'SOL/USDT': createMotionEntry(0.00066, 12000),
  'BNB/USDT': createMotionEntry(0.00035, 950),
  'XRP/USDT': createMotionEntry(0.00021, 220000),
  'DOGE/USDT': createMotionEntry(0.00105, 1400000),
  'ADA/USDT': createMotionEntry(0.00034, 280000),
  'AVAX/USDT': createMotionEntry(0.00062, 9500),
  'LINK/USDT': createMotionEntry(0.00046, 14000),
  'LTC/USDT': createMotionEntry(0.00036, 2400),
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

export function initSymbolMarketBaseline(symbol: PairSymbol, candles: Candle[]): void {
  const recent = candles.slice(-30).filter(isValidCandle);
  const state = MOTION_BASELINE[symbol];
  const profile = COIN_MOTION_PROFILES[symbol];
  state.lastBucket = -1;
  state.tradeId = null;
  state.regime = 'chop';
  state.regimeTicksLeft = 10;
  state.streakCount = 0;
  state.volScale = 1;
  state.tradeBridge = null;

  if (recent.length === 0) return;

  const rangePcts = recent
    .map((c) => (c.high - c.low) / c.close)
    .filter((v) => Number.isFinite(v) && v > 0);
  const vols = recent
    .map((c) => c.volume)
    .filter((v) => Number.isFinite(v) && v > 0);

  const medRangePct = median(rangePcts);
  if (medRangePct > 0) {
    state.constantTickPct = clamp(
      medRangePct * 0.28 * profile.tickMultiplier,
      profile.minTickClamp,
      profile.maxTickClamp
    );
  }

  const medVol = median(vols);
  if (medVol > 0) {
    state.baseBarVolume = medVol;
  }
}

function pickNextRegime(
  current: MicroRegime,
  profile: CoinMotionProfile
): { regime: MicroRegime; ticks: number } {
  const r = Math.random();
  let next: MicroRegime;
  const halfWave = profile.waveWeight * 0.5;
  if (current === 'wave_up' || current === 'wave_down') {
    if (r < profile.quietWeight) {
      next = 'quiet';
    } else if (r < profile.quietWeight + halfWave) {
      next = current === 'wave_up' ? 'wave_down' : 'wave_up';
    } else {
      next = 'chop';
    }
  } else if (current === 'quiet') {
    if (r < halfWave) next = 'wave_up';
    else if (r < profile.waveWeight) next = 'wave_down';
    else next = 'chop';
  } else {
    if (r < halfWave) next = 'wave_up';
    else if (r < profile.waveWeight) next = 'wave_down';
    else if (r < profile.waveWeight + profile.quietWeight) next = 'quiet';
    else next = 'chop';
  }
  const ticks =
    next === 'quiet'
      ? 5 + Math.floor(Math.random() * 8)
      : 5 + Math.floor(Math.random() * 10);
  return { regime: next, ticks };
}

function sampleOrganicTick(
  baseTickPct: number,
  state: {
    regime: MicroRegime;
    regimeTicksLeft: number;
    streakDir: 1 | -1;
    streakCount: number;
    volScale: number;
  },
  profile: CoinMotionProfile,
  extraUpBias = 0
): number {
  state.regimeTicksLeft -= 1;
  if (state.regimeTicksLeft <= 0) {
    const picked = pickNextRegime(state.regime, profile);
    state.regime = picked.regime;
    state.regimeTicksLeft = picked.ticks;
  }

  const regimeBaseVol =
    state.regime === 'quiet'
      ? profile.quietVol
      : state.regime === 'chop'
      ? profile.chopVol
      : profile.waveVol;
  state.volScale = clamp(
    state.volScale * 0.72 + regimeBaseVol * (0.85 + Math.random() * 0.3) * 0.28,
    profile.volMin,
    profile.volMax
  );

  // Subtle regime directional tilt + natural anti-staircase pullback after 3+ consecutive ticks
  let pUp = 0.5 + extraUpBias;
  if (state.regime === 'wave_up') pUp += profile.waveTilt;
  else if (state.regime === 'wave_down') pUp -= profile.waveTilt;

  if (state.streakCount >= 3) {
    pUp +=
      state.streakDir === 1
        ? -profile.meanReversionBias
        : profile.meanReversionBias;
  }
  pUp = clamp(pUp, 0.28, 0.72);

  const dir: 1 | -1 = Math.random() < pUp ? 1 : -1;
  if (dir === state.streakDir) {
    state.streakCount += 1;
  } else {
    state.streakDir = dir;
    state.streakCount = 1;
  }

  const roll = Math.random();
  let magFactor: number;
  if (roll < profile.burstChance) {
    magFactor = profile.burstScale * (0.88 + Math.random() * 0.28);
  } else if (roll < profile.burstChance + 0.22) {
    magFactor = 0.32 + Math.random() * 0.26;
  } else {
    magFactor = 0.6 + Math.random() * 0.44;
  }

  return dir * baseTickPct * state.volScale * magFactor;
}

function buildTradeBridgePlan(
  trade: BinaryTrade,
  startPrice: number,
  baseline: SymbolMotionBaseline,
  profile: CoinMotionProfile,
  nowMs: number,
  minPriceStep: number
): TradeBridgePlan {
  const totalTicks = Math.max(6, Math.round((trade.expiresAt - nowMs) / LIVE_TICK_MS));
  const outcome = trade.predeterminedOutcome === 'WIN' ? 'WIN' : 'LOSS';
  const wantsAbove =
    (trade.side === 'CALL' && outcome === 'WIN') ||
    (trade.side === 'PUT' && outcome === 'LOSS');
  const sign: 1 | -1 = wantsAbove ? 1 : -1;

  const baseTick = baseline.constantTickPct;
  const rawOffsetPct =
    typeof trade.targetOffsetPct === 'number' &&
    Number.isFinite(trade.targetOffsetPct) &&
    trade.targetOffsetPct > 0
      ? trade.targetOffsetPct
      : baseTick * 5;

  // Varied, clearly settled distance past entryPrice proportional to coin candle size
  const ticksPer15s = Math.round(15_000 / LIVE_TICK_MS);
  const durationScale = clamp(Math.sqrt(totalTicks / ticksPer15s), 1, 2);
  const minFinalPct = Math.max(baseTick * 2.2, (minPriceStep * 3) / trade.entryPrice);
  const maxFinalPct = Math.max(minFinalPct * 1.5, baseTick * 7.5 * durationScale);
  const targetFinalPct = clamp(
    rawOffsetPct * profile.tickMultiplier * (1.15 + Math.random() * 1.35) * durationScale,
    minFinalPct,
    maxFinalPct
  );
  const targetPrice = trade.entryPrice * (1 + sign * targetFinalPct);

  // Sample 40 unconstrained multi-regime walks and bridge each cleanly from startPrice -> targetPrice.
  // Pick the bridge whose natural endpoint was already closest and whose 5s bars match the coin feel.
  let bestBridged: number[] | null = null;
  let bestScore = Infinity;
  const ticksPer5sBar = Math.max(2, Math.round(TIMEFRAME_MS['5s'] / LIVE_TICK_MS));
  const expectedBarSpan = startPrice * baseTick * 6.5 * Math.max(1, profile.burstScale * 0.72);

  for (let attempt = 0; attempt < 40; attempt += 1) {
    const simState = {
      regime: pickNextRegime(baseline.regime, profile).regime,
      regimeTicksLeft: 5 + Math.floor(Math.random() * 8),
      streakDir: (Math.random() < 0.5 ? 1 : -1) as 1 | -1,
      streakCount: 0,
      volScale: baseline.volScale,
    };

    const walk = new Array<number>(totalTicks + 1);
    walk[0] = startPrice;
    for (let k = 1; k <= totalTicks; k += 1) {
      const pct = sampleOrganicTick(baseTick, simState, profile, 0);
      walk[k] = walk[k - 1] * (1 + pct);
    }

    const totalCorrection = targetPrice - walk[totalTicks];
    const bridged = new Array<number>(totalTicks + 1);
    for (let k = 0; k <= totalTicks; k += 1) {
      bridged[k] = walk[k] + (k / totalTicks) * totalCorrection;
    }
    bridged[totalTicks] = targetPrice;

    // Score naturalness: small correction tilt + zero oversized 5s spikes
    let maxBarMove = 0;
    const barStep = Math.min(ticksPer5sBar, totalTicks);
    for (let k = barStep; k <= totalTicks; k += 2) {
      const move = Math.abs(bridged[k] - bridged[k - barStep]);
      if (move > maxBarMove) maxBarMove = move;
    }

    const correctionPenalty = Math.abs(totalCorrection) / (startPrice * baseTick);
    const spikePenalty =
      maxBarMove > expectedBarSpan
        ? ((maxBarMove - expectedBarSpan) / (startPrice * baseTick)) * 3.2
        : 0;
    const score = correctionPenalty + spikePenalty;

    if (score < bestScore) {
      bestScore = score;
      bestBridged = bridged;
    }
    if (score <= 2.2) {
      break;
    }
  }

  return {
    tradeId: trade.id,
    startedAtMs: nowMs,
    prices: bestBridged!,
    cursor: 0,
  };
}

/**
 * Advances the chart with 5-second candlesticks built from calm 500ms micro-ticks (10 ticks/bar).
 * Active trades pre-calculate a calm multi-regime Brownian Bridge at order placement so price
 * moves smoothly across the entry line with zero late-round spikes and lands on the outcome.
 */
export function stepRealAnchoredCandle(
  candles: Candle[],
  symbol: PairSymbol,
  realAnchorPrice: number,
  activeTradesOnSymbol: BinaryTrade[] = [],
  nowMs = Date.now()
): Candle[] {
  if (candles.length === 0) return candles;
  const last = candles[candles.length - 1];
  if (!isValidCandle(last)) return candles;

  const decimals = PAIR_CONFIGS[symbol].priceDecimals;
  const minPriceStep = Number((10 ** -decimals).toFixed(decimals));
  const chartStepMs = TIMEFRAME_MS['15m'];
  const currentBucket = Math.floor(nowMs / TIMEFRAME_MS['5s']);
  const current = last.close;
  const baseline = MOTION_BASELINE[symbol];
  const profile = COIN_MOTION_PROFILES[symbol];

  const validTrades = activeTradesOnSymbol.filter(
    (t) =>
      Number.isFinite(t.entryPrice) &&
      t.entryPrice > 0 &&
      Number.isFinite(t.expiresAt) &&
      Number.isFinite(t.openedAt) &&
      nowMs >= t.openedAt
  );
  const activeTrade =
    validTrades.length > 0
      ? validTrades.slice().sort((a, b) => a.expiresAt - b.expiresAt)[0]
      : null;

  let candidate: number;
  let approxStepPct = baseline.constantTickPct;
  let isFinalBridgeTick = false;
  let finalBridgeSign: 1 | -1 = 1;

  if (activeTrade) {
    baseline.tradeId = activeTrade.id;
    const outcome = activeTrade.predeterminedOutcome === 'WIN' ? 'WIN' : 'LOSS';
    finalBridgeSign =
      (activeTrade.side === 'CALL' && outcome === 'WIN') ||
      (activeTrade.side === 'PUT' && outcome === 'LOSS')
        ? 1
        : -1;

    if (!baseline.tradeBridge || baseline.tradeBridge.tradeId !== activeTrade.id) {
      baseline.tradeBridge = buildTradeBridgePlan(
        activeTrade,
        current,
        baseline,
        profile,
        nowMs,
        minPriceStep
      );
    }

    const bridge = baseline.tradeBridge;
    const maxIdx = bridge.prices.length - 1;
    const elapsedIdx = clamp(
      Math.round((nowMs - bridge.startedAtMs) / LIVE_TICK_MS),
      1,
      maxIdx
    );
    const idx =
      nowMs >= activeTrade.expiresAt - (LIVE_TICK_MS + 40)
        ? maxIdx
        : clamp(Math.max(bridge.cursor, elapsedIdx), 1, maxIdx);
    bridge.cursor = idx;
    isFinalBridgeTick = idx === maxIdx;
    candidate = bridge.prices[idx];
    approxStepPct = Math.max(
      baseline.constantTickPct * 0.4,
      Math.abs(candidate - current) / current
    );
  } else {
    baseline.tradeId = null;
    baseline.tradeBridge = null;

    const anchor =
      Number.isFinite(realAnchorPrice) && realAnchorPrice > 0
        ? realAnchorPrice
        : current;
    const anchorGapPct = (anchor - current) / current;
    const anchorBias = clamp(anchorGapPct * 4, -0.05, 0.05);
    const stepPct = sampleOrganicTick(
      baseline.constantTickPct,
      baseline,
      profile,
      anchorBias
    );
    candidate = current * (1 + stepPct);
    approxStepPct = Math.abs(stepPct);
  }

  let nextPrice = Number(Math.max(candidate, minPriceStep).toFixed(decimals));
  if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
    nextPrice = current;
  } else if (nextPrice === current && !isFinalBridgeTick) {
    const fallbackDir: 1 | -1 = candidate >= current ? 1 : -1;
    nextPrice = Number(
      Math.max(current + fallbackDir * minPriceStep, minPriceStep).toFixed(decimals)
    );
  }

  if (activeTrade && isFinalBridgeTick) {
    const onWrongSide =
      finalBridgeSign === 1
        ? nextPrice <= activeTrade.entryPrice
        : nextPrice >= activeTrade.entryPrice;
    if (onWrongSide) {
      nextPrice = Number(
        Math.max(
          activeTrade.entryPrice + finalBridgeSign * minPriceStep * 2,
          minPriceStep
        ).toFixed(decimals)
      );
    }
  }

  // Natural intra-tick shadow prints shaped by each coin's real-life volatility profile
  const wickUp =
    Math.random() < profile.wickChance
      ? nextPrice * (1 + approxStepPct * (0.18 + Math.random() * profile.wickScale))
      : nextPrice;
  const wickDown =
    Math.random() < profile.wickChance
      ? nextPrice * (1 - approxStepPct * (0.18 + Math.random() * profile.wickScale))
      : nextPrice;

  const tickHigh = Number(Math.max(current, nextPrice, wickUp).toFixed(decimals));
  const tickLow = Number(
    Math.max(minPriceStep, Math.min(current, nextPrice, wickDown)).toFixed(decimals)
  );

  const tickVol = Number(
    (baseline.baseBarVolume * (0.06 + Math.random() * 0.08)).toFixed(2)
  );
  const safeBaseVol = Number.isFinite(last.volume) && last.volume >= 0 ? last.volume : 0;

  if (baseline.lastBucket === -1 || currentBucket > baseline.lastBucket) {
    baseline.lastBucket = currentBucket;
    const newCandle: Candle = {
      time: last.time + chartStepMs,
      open: current,
      high: tickHigh,
      low: tickLow,
      close: nextPrice,
      volume: tickVol,
    };
    const trimmed = candles.length >= 160 ? candles.slice(1) : candles;
    return [...trimmed, newCandle];
  }

  const next = candles.slice();
  next[next.length - 1] = {
    ...last,
    high: Math.max(last.high, last.open, last.close, tickHigh),
    low: Math.min(last.low, last.open, last.close, tickLow),
    close: nextPrice,
    volume: Number((safeBaseVol + tickVol).toFixed(2)),
  };
  return next;
}

export type LiveMarketEvent =
  | {
      type: 'tick';
      pair: PairSymbol;
      price: number;
      qty: number;
      isBuyerMaker: boolean;
      ts: number;
      bullPct: number;
    }
  | {
      type: 'kline';
      pair: PairSymbol;
      candle: Candle;
      bullPct: number;
    };

export function subscribeMarketStream(
  onEvent: (event: LiveMarketEvent) => void
): () => void {
  const symbols = Object.keys(BINANCE_TO_PAIR);
  const query = symbols
    .flatMap((s) => [`${s.toLowerCase()}@aggTrade`, `${s.toLowerCase()}@kline_1s`])
    .join('/');
  const hosts = [
    `wss://data-stream.binance.vision/stream?streams=${query}`,
    `wss://stream.binance.com:9443/stream?streams=${query}`,
  ];
  const flow = new Map();
  const bullBySym = new Map();
  const lastEmit = new Map();
  let hostIdx = 0;
  let ws = null;
  let closed = false;
  let timer = null;

  const sentiment = (sym, quote, isBuyerMaker, now) => {
    let list = flow.get(sym);
    if (!list) { list = []; flow.set(sym, list); }
    const sec = Math.floor(now / 1000);
    const last = list[list.length - 1];
    if (last && last.ts === sec) {
      if (isBuyerMaker) last.sell += quote; else last.buy += quote;
    } else list.push({ ts: sec, buy: isBuyerMaker ? 0 : quote, sell: isBuyerMaker ? quote : 0 });
    while (list.length && list[0].ts < sec - 60) list.shift();
    let b = 0, s = 0;
    for (const x of list) { b += x.buy; s += x.sell; }
    if (b + s <= 0) return 50;
    return Math.max(12, Math.min(88, Math.round((b / (b + s)) * 100)));
  };

  const connect = () => {
    if (closed) return;
    ws = new WebSocket(hosts[hostIdx % hosts.length]);
    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data)?.data;
        if (!data) return;
        const sym = String(data.s || '').toUpperCase();
        const pair = BINANCE_TO_PAIR[sym];
        if (!pair) return;
        if (data.e === 'aggTrade') {
          const price = Number(data.p);
          const qty = Number(data.q);
          if (!Number.isFinite(price) || price <= 0) return;
          const ts = Number(data.T || data.E || Date.now());
          const bullPct = sentiment(sym, qty > 0 ? price * qty : price * 0.001, Boolean(data.m), ts);
          bullBySym.set(sym, bullPct);
          const now = Date.now();
          if (now - (lastEmit.get(sym) || 0) < 45) return;
          lastEmit.set(sym, now);
          onEvent({ type: 'tick', pair, price, qty: Number.isFinite(qty) ? qty : 0, isBuyerMaker: Boolean(data.m), ts, bullPct });
        } else if (data.e === 'kline' && data.k) {
          const k = data.k;
          const open = Number(k.o), close = Number(k.c);
          const candle = {
            time: Number(k.t), open,
            high: Math.max(Number(k.h), open, close),
            low: Math.min(Number(k.l), open, close),
            close, volume: Number(k.v) || 0,
          };
          if (!isValidCandle(candle)) return;
          onEvent({ type: 'kline', pair, candle, bullPct: bullBySym.get(sym) ?? 50 });
        }
      } catch {
        // Ignore malformed frame
      }
    };
    const retry = () => {
      if (closed || timer) return;
      hostIdx += 1;
      timer = setTimeout(() => { timer = null; connect(); }, 1500);
    };
    ws.onclose = retry;
    ws.onerror = () => ws?.close();
  };
  connect();

  return () => {
    closed = true;
    if (timer) clearTimeout(timer);
    ws?.close();
  };
}
