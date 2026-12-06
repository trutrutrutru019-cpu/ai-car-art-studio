import { describe, expect, it } from "vitest";
import {
  applyLivePriceTick,
  initSymbolMarketBaseline,
  stepRealAnchoredCandle,
  TIMEFRAME_MS,
} from "../krono/services/marketFeed";
import { normalizeWinProbability } from "../krono/utils/adminAlgorithm";
import type { Candle } from "../krono/types/trading";

const referenceTime = 1_700_000_000_000;
const fifteenMinuteBucket = Math.floor(referenceTime / TIMEFRAME_MS["15m"]) * TIMEFRAME_MS["15m"];

function makeCandle(time = fifteenMinuteBucket): Candle {
  return {
    time,
    open: 100,
    high: 101,
    low: 99,
    close: 100,
    volume: 10,
  };
}

describe("live chart data", () => {
  it("updates the current real 15-minute candle without changing its opening price", () => {
    const result = applyLivePriceTick([makeCandle()], 102, fifteenMinuteBucket + 1_000, 2);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      time: fifteenMinuteBucket,
      open: 100,
      high: 102,
      low: 99,
      close: 102,
      volume: 12,
    });
  });

  it("opens a new candle on the next 15-minute bucket and ignores stale ticks", () => {
    const candles = [makeCandle()];
    const nextBucket = fifteenMinuteBucket + TIMEFRAME_MS["15m"];
    const next = applyLivePriceTick(candles, 103, nextBucket + 500, 1);
    expect(next).toHaveLength(2);
    expect(next[1]).toMatchObject({ time: nextBucket, open: 103, close: 103, volume: 1 });
    expect(applyLivePriceTick(next, 98, nextBucket - 1, 1)).toBe(next);
  });

  it("advances simulated chart bars by five seconds instead of fifteen minutes", () => {
    const start = fifteenMinuteBucket + 30_000;
    const history = [makeCandle(fifteenMinuteBucket)];
    initSymbolMarketBaseline("BTC/USDT", history);
    const first = stepRealAnchoredCandle(history, "BTC/USDT", 100, [], start);
    const second = stepRealAnchoredCandle(first, "BTC/USDT", 100, [], start + TIMEFRAME_MS["5s"]);
    expect(second.at(-1)!.time - first.at(-1)!.time).toBe(TIMEFRAME_MS["5s"]);
  });
});

describe("win chance normalization", () => {
  it("keeps effective probabilities between five and ninety-five percent", () => {
    expect(normalizeWinProbability(-100)).toBe(0.05);
    expect(normalizeWinProbability(5)).toBe(0.05);
    expect(normalizeWinProbability(50)).toBe(0.5);
    expect(normalizeWinProbability(95)).toBe(0.95);
    expect(normalizeWinProbability(250)).toBe(0.95);
  });
});
