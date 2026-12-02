// @ts-nocheck
export interface NormalizedCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface TickerInfo {
  price: number;
  change24h: number;
  high24h: number;
  low24h: number;
}

const ALL_BINANCE_SYMBOLS = [
  'BTCUSDT',
  'ETHUSDT',
  'SOLUSDT',
  'BNBUSDT',
  'XRPUSDT',
  'DOGEUSDT',
  'ADAUSDT',
  'AVAXUSDT',
  'LINKUSDT',
  'LTCUSDT',
];
export const VALID_SYMBOLS = new Set(ALL_BINANCE_SYMBOLS);
export const VALID_INTERVALS = new Set(['1s', '5s', '15s', '1m', '5m', '15m', '30m', '1h', '4h', '1d']);

const OKX_BAR_MAP: Record<string, string> = {
  '1s': '1m',
  '5s': '1m',
  '15s': '1m',
  '1m': '1m',
  '5m': '5m',
  '15m': '15m',
  '30m': '30m',
  '1h': '1H',
  '4h': '4H',
  '1d': '1D',
};

const BYBIT_INTERVAL_MAP: Record<string, string> = {
  '1s': '1',
  '5s': '1',
  '15s': '1',
  '1m': '1',
  '5m': '5',
  '15m': '15',
  '30m': '30',
  '1h': '60',
  '4h': '240',
  '1d': 'D',
};

const COINBASE_GRANULARITY_MAP: Record<string, number> = {
  '1s': 60,
  '5s': 60,
  '15s': 60,
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '30m': 900,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400,
};

function toOkxInstId(symbol: string): string {
  return `${symbol.replace('USDT', '')}-USDT`;
}

function toCoinbaseProduct(symbol: string): string {
  return `${symbol.replace('USDT', '')}-USD`;
}

export async function fetchJsonWithTimeout(url: string, timeoutMs = 4000): Promise<unknown> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

function sanitizeCandles(raw: NormalizedCandle[]): NormalizedCandle[] {
  const byTime = new Map<number, NormalizedCandle>();
  for (const c of raw) {
    if (
      !Number.isFinite(c.time) ||
      !Number.isFinite(c.open) ||
      !Number.isFinite(c.high) ||
      !Number.isFinite(c.low) ||
      !Number.isFinite(c.close) ||
      c.time <= 0 ||
      c.open <= 0 ||
      c.high <= 0 ||
      c.low <= 0 ||
      c.close <= 0
    ) {
      continue;
    }
    const vol = Number.isFinite(c.volume) && c.volume >= 0 ? c.volume : 0;
    byTime.set(c.time, {
      time: c.time,
      open: c.open,
      high: Math.max(c.high, c.open, c.close),
      low: Math.min(c.low, c.open, c.close),
      close: c.close,
      volume: vol,
    });
  }
  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

function aggregate1sToBucket(
  oneSec: NormalizedCandle[],
  bucketMs: number
): NormalizedCandle[] {
  const buckets = new Map<number, NormalizedCandle>();
  for (const c of oneSec) {
    const bucket = Math.floor(c.time / bucketMs) * bucketMs;
    const existing = buckets.get(bucket);
    if (!existing) {
      buckets.set(bucket, {
        time: bucket,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
      });
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low = Math.min(existing.low, c.low);
      existing.close = c.close;
      existing.volume = Number((existing.volume + c.volume).toFixed(4));
    }
  }
  return sanitizeCandles(Array.from(buckets.values()));
}

function subdivide1mToInterval(
  oneMin: NormalizedCandle[],
  stepMs: number,
  limit: number
): NormalizedCandle[] {
  const parts = Math.max(1, Math.round(60_000 / stepMs));
  const out: NormalizedCandle[] = [];
  for (const c of oneMin) {
    const bull = c.close >= c.open;
    const range = Math.max(c.high - c.low, c.open * 0.0001);
    let prevPrice = c.open;

    for (let i = 0; i < parts; i++) {
      const t = (i + 1) / parts;
      const baseTarget = c.open + (c.close - c.open) * t;
      const wave =
        i === parts - 1
          ? 0
          : Math.sin(t * Math.PI * 2) * range * (bull ? -0.18 : 0.18);
      const nextPrice = i === parts - 1 ? c.close : baseTarget + wave;
      const wickUp = Math.min(c.high, Math.max(prevPrice, nextPrice) + range * 0.12);
      const wickDown = Math.max(c.low, Math.min(prevPrice, nextPrice) - range * 0.12);

      out.push({
        time: c.time + i * stepMs,
        open: prevPrice,
        high: i === Math.floor(parts * 0.65) && bull ? c.high : wickUp,
        low: i === Math.floor(parts * 0.35) && !bull ? c.low : wickDown,
        close: nextPrice,
        volume: Number((c.volume / parts).toFixed(4)),
      });
      prevPrice = nextPrice;
    }
  }
  return sanitizeCandles(out).slice(-limit);
}

export async function fetchKlinesFromExchanges(
  symbol: string,
  interval: string,
  limit: number
): Promise<{ candles: NormalizedCandle[]; source: string }> {
  // Special handling for native 1s klines from Binance Vision / Binance Spot
  if (interval === '1s') {
    for (const host of ['https://data-api.binance.vision', 'https://api.binance.com']) {
      try {
        const url = `${host}/api/v3/klines?symbol=${symbol}&interval=1s&limit=${limit}`;
        const raw = (await fetchJsonWithTimeout(url, 4500)) as Array<Array<string | number>>;
        if (Array.isArray(raw) && raw.length > 0) {
          const candles = sanitizeCandles(
            raw.map((r) => ({
              time: Number(r[0]),
              open: Number(r[1]),
              high: Number(r[2]),
              low: Number(r[3]),
              close: Number(r[4]),
              volume: Number(r[5]),
            }))
          );
          if (candles.length > 0) {
            return { candles, source: 'binance' };
          }
        }
      } catch {
        // Try fallback host
      }
    }

    const fallback = await fetchKlinesFromExchanges(
      symbol,
      '1m',
      Math.ceil(limit / 60) + 2
    );
    return {
      candles: subdivide1mToInterval(fallback.candles, 1_000, limit),
      source: fallback.source,
    };
  }

  // Special handling for 5s and 15s: aggregate real Binance 1s klines
  if (interval === '5s' || interval === '15s') {
    const stepMs = interval === '5s' ? 5_000 : 15_000;
    const barsPer1k = Math.floor(1000 / (stepMs / 1000));
    try {
      const url1 = `https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=1s&limit=1000`;
      const raw1 = (await fetchJsonWithTimeout(url1, 4500)) as Array<Array<string | number>>;
      let combined: NormalizedCandle[] = [];
      if (Array.isArray(raw1) && raw1.length > 0) {
        const mapped1 = sanitizeCandles(
          raw1.map((r) => ({
            time: Number(r[0]),
            open: Number(r[1]),
            high: Number(r[2]),
            low: Number(r[3]),
            close: Number(r[4]),
            volume: Number(r[5]),
          }))
        );
        const oldest = mapped1[0]?.time;
        if (oldest && limit > barsPer1k) {
          try {
            const url0 = `https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=1s&endTime=${oldest - 1}&limit=1000`;
            const raw0 = (await fetchJsonWithTimeout(url0, 4000)) as Array<Array<string | number>>;
            if (Array.isArray(raw0) && raw0.length > 0) {
              const mapped0 = sanitizeCandles(
                raw0.map((r) => ({
                  time: Number(r[0]),
                  open: Number(r[1]),
                  high: Number(r[2]),
                  low: Number(r[3]),
                  close: Number(r[4]),
                  volume: Number(r[5]),
                }))
              );
              combined = [...mapped0, ...mapped1];
            } else {
              combined = mapped1;
            }
          } catch {
            combined = mapped1;
          }
        } else {
          combined = mapped1;
        }
      }
      const aggregated = aggregate1sToBucket(combined, stepMs).slice(-limit);
      if (aggregated.length > 0) {
        return { candles: aggregated, source: 'binance' };
      }
    } catch {
      // Fallback to 1m subdivision from other exchanges
    }

    const partsPerMin = Math.round(60_000 / stepMs);
    const fallback = await fetchKlinesFromExchanges(
      symbol,
      '1m',
      Math.ceil(limit / partsPerMin) + 2
    );
    return {
      candles: subdivide1mToInterval(fallback.candles, stepMs, limit),
      source: fallback.source,
    };
  }

  // 1. Binance Vision public market data API
  try {
    const url = `https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;
    const raw = (await fetchJsonWithTimeout(url)) as Array<Array<string | number>>;
    if (Array.isArray(raw) && raw.length > 0) {
      const candles = sanitizeCandles(
        raw.map((r) => ({
          time: Number(r[0]),
          open: Number(r[1]),
          high: Number(r[2]),
          low: Number(r[3]),
          close: Number(r[4]),
          volume: Number(r[5]),
        }))
      );
      if (candles.length > 0) {
        return { candles, source: 'binance' };
      }
    }
  } catch {
    // Try next exchange
  }

  // 2. OKX public market candles API
  try {
    const instId = toOkxInstId(symbol);
    const bar = OKX_BAR_MAP[interval] || '5m';
    const okxLimit = Math.min(limit, 300);
    const url = `https://www.okx.com/api/v5/market/candles?instId=${instId}&bar=${bar}&limit=${okxLimit}`;
    const payload = (await fetchJsonWithTimeout(url)) as {
      code?: string;
      data?: string[][];
    };
    if (payload.code === '0' && Array.isArray(payload.data) && payload.data.length > 0) {
      const candles = sanitizeCandles(
        payload.data.map((r) => ({
          time: Number(r[0]),
          open: Number(r[1]),
          high: Number(r[2]),
          low: Number(r[3]),
          close: Number(r[4]),
          volume: Number(r[5]),
        }))
      );
      if (candles.length > 0) {
        return { candles, source: 'okx' };
      }
    }
  } catch {
    // Try next exchange
  }

  // 3. Bybit public spot klines API
  try {
    const bybitInt = BYBIT_INTERVAL_MAP[interval] || '5';
    const url = `https://api.bybit.com/v5/market/kline?category=spot&symbol=${symbol}&interval=${bybitInt}&limit=${limit}`;
    const payload = (await fetchJsonWithTimeout(url)) as {
      retCode?: number;
      result?: { list?: string[][] };
    };
    const list = payload.result?.list;
    if (payload.retCode === 0 && Array.isArray(list) && list.length > 0) {
      const candles = sanitizeCandles(
        list.map((r) => ({
          time: Number(r[0]),
          open: Number(r[1]),
          high: Number(r[2]),
          low: Number(r[3]),
          close: Number(r[4]),
          volume: Number(r[5]),
        }))
      );
      if (candles.length > 0) {
        return { candles, source: 'bybit' };
      }
    }
  } catch {
    // Try next exchange
  }

  // 4. Coinbase Exchange public candles API
  const product = toCoinbaseProduct(symbol);
  const granularity = COINBASE_GRANULARITY_MAP[interval] || 300;
  const url = `https://api.exchange.coinbase.com/products/${product}/candles?granularity=${granularity}`;
  const raw = (await fetchJsonWithTimeout(url)) as number[][];
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('No market data available');
  }

  const candles = sanitizeCandles(
    raw.map((r) => ({
      time: Number(r[0]) * 1000,
      low: Number(r[1]),
      high: Number(r[2]),
      open: Number(r[3]),
      close: Number(r[4]),
      volume: Number(r[5]),
    }))
  ).slice(-limit);

  if (candles.length === 0) {
    throw new Error('No valid market data available');
  }

  return { candles, source: 'coinbase' };
}

export async function fetchTickersFromExchanges(): Promise<Record<string, TickerInfo>> {
  const symbols = ALL_BINANCE_SYMBOLS;

  // 1. Binance Vision 24hr tickers
  try {
    const encoded = encodeURIComponent(JSON.stringify(symbols));
    const url = `https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${encoded}`;
    const raw = (await fetchJsonWithTimeout(url, 3500)) as Array<{
      symbol: string;
      lastPrice: string;
      priceChangePercent: string;
      highPrice: string;
      lowPrice: string;
    }>;
    if (Array.isArray(raw) && raw.length > 0) {
      const out: Record<string, TickerInfo> = {};
      for (const row of raw) {
        const price = Number(row.lastPrice);
        if (!Number.isFinite(price) || price <= 0) continue;
        const change24h = Number(row.priceChangePercent);
        const high24h = Number(row.highPrice);
        const low24h = Number(row.lowPrice);
        out[row.symbol] = {
          price,
          change24h: Number.isFinite(change24h) ? change24h : 0,
          high24h: Number.isFinite(high24h) ? high24h : price,
          low24h: Number.isFinite(low24h) ? low24h : price,
        };
      }
      if (Object.keys(out).length >= 3) {
        return out;
      }
    }
  } catch {
    // Try next exchange
  }

  // 2. OKX tickers
  try {
    const url = 'https://www.okx.com/api/v5/market/tickers?instType=SPOT';
    const payload = (await fetchJsonWithTimeout(url, 3500)) as {
      code?: string;
      data?: Array<{
        instId: string;
        last: string;
        open24h: string;
        high24h: string;
        low24h: string;
      }>;
    };
    if (payload.code === '0' && Array.isArray(payload.data)) {
      const out: Record<string, TickerInfo> = {};
      for (const sym of symbols) {
        const instId = toOkxInstId(sym);
        const match = payload.data.find((d) => d.instId === instId);
        if (match) {
          const last = Number(match.last);
          if (!Number.isFinite(last) || last <= 0) continue;
          const open24h = Number(match.open24h);
          const change24h =
            Number.isFinite(open24h) && open24h > 0
              ? ((last - open24h) / open24h) * 100
              : 0;
          const high24h = Number(match.high24h);
          const low24h = Number(match.low24h);
          out[sym] = {
            price: last,
            change24h,
            high24h: Number.isFinite(high24h) ? high24h : last,
            low24h: Number.isFinite(low24h) ? low24h : last,
          };
        }
      }
      if (Object.keys(out).length === symbols.length) {
        return out;
      }
    }
  } catch {
    // Try next exchange
  }

  // 3. Bybit tickers
  const url = 'https://api.bybit.com/v5/market/tickers?category=spot';
  const payload = (await fetchJsonWithTimeout(url, 3500)) as {
    retCode?: number;
    result?: {
      list?: Array<{
        symbol: string;
        lastPrice: string;
        price24hPcnt: string;
        highPrice24h: string;
        lowPrice24h: string;
      }>;
    };
  };
  const out: Record<string, TickerInfo> = {};
  const list = payload.result?.list || [];
  for (const sym of symbols) {
    const match = list.find((d) => d.symbol === sym);
    if (match) {
      const price = Number(match.lastPrice);
      if (!Number.isFinite(price) || price <= 0) continue;
      const pct = Number(match.price24hPcnt) * 100;
      const high24h = Number(match.highPrice24h);
      const low24h = Number(match.lowPrice24h);
      out[sym] = {
        price,
        change24h: Number.isFinite(pct) ? pct : 0,
        high24h: Number.isFinite(high24h) ? high24h : price,
        low24h: Number.isFinite(low24h) ? low24h : price,
      };
    }
  }
  return out;
}
export const FALLBACK_BINANCE_LOGOS: Record<string, string> = {
  BTC: 'https://bin.bnbstatic.com/static/assets/logos/BTC.png',
  ETH: 'https://bin.bnbstatic.com/static/assets/logos/ETH.png',
  SOL: 'https://bin.bnbstatic.com/static/assets/logos/SOL.png',
  BNB: 'https://bin.bnbstatic.com/static/assets/logos/BNB.png',
  XRP: 'https://bin.bnbstatic.com/static/assets/logos/XRP.png',
  DOGE: 'https://bin.bnbstatic.com/static/assets/logos/DOGE.png',
  ADA: 'https://bin.bnbstatic.com/static/assets/logos/ADA.png',
  AVAX: 'https://bin.bnbstatic.com/static/assets/logos/AVAX.png',
  LINK: 'https://bin.bnbstatic.com/static/assets/logos/LINK.png',
  LTC: 'https://bin.bnbstatic.com/static/assets/logos/LTC.png',
};

const iconUrlCache = new Map<string, string>();
const iconBytesCache = new Map<string, { contentType: string; data: Buffer }>();
let assetsFetchedAt = 0;

export async function resolveBinanceLogoUrl(asset: string): Promise<string> {
  const now = Date.now();
  if (iconUrlCache.size === 0 || now - assetsFetchedAt > 3_600_000) {
    try {
      const payload = (await fetchJsonWithTimeout(
        'https://www.binance.com/bapi/asset/v2/public/asset/asset/get-all-asset',
        4500
      )) as { data?: Array<{ assetCode?: string; logoUrl?: string }> };
      if (Array.isArray(payload.data)) {
        assetsFetchedAt = now;
        for (const item of payload.data) {
          if (item.assetCode && item.logoUrl) {
            iconUrlCache.set(item.assetCode.toUpperCase(), item.logoUrl);
          }
        }
      }
    } catch {
      // Fallback to static Binance logo URL below
    }
  }
  return iconUrlCache.get(asset) || FALLBACK_BINANCE_LOGOS[asset];
}
