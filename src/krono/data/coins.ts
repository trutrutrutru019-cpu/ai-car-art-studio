// @ts-nocheck
export type CoinId = 'ROBUX' | 'ICEBUX';

export interface PlatformCoin {
  id: CoinId;
  symbol: string;
  name: string;
  /** How many units of this coin equal 1 Robux (R$) */
  perRobux: number;
  decimals: number;
  isPlatformMain?: boolean;
  isDepositSource?: boolean;
}

export const PLATFORM_COINS: PlatformCoin[] = [
  {
    id: 'ROBUX',
    symbol: 'R$',
    name: 'Robux',
    perRobux: 1,
    decimals: 2,
    isDepositSource: true,
  },
  {
    id: 'ICEBUX',
    symbol: '🧊',
    name: 'IceBux',
    perRobux: 1,
    decimals: 2,
    isPlatformMain: true,
  },
];

export const COIN_MAP: Record<CoinId, PlatformCoin> = {
  ROBUX: PLATFORM_COINS[0],
  ICEBUX: PLATFORM_COINS[1],
};

export interface GamecoinBalances {
  ROBUX: number;
}

export const DEFAULT_GAMECOIN_BALANCES: GamecoinBalances = {
  ROBUX: 0,
};

export function convertCoinAmount(
  amount: number,
  from: CoinId,
  to: CoinId
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (from === to) return amount;
  const fromCoin = COIN_MAP[from];
  const toCoin = COIN_MAP[to];
  const robuxEquivalent = amount / fromCoin.perRobux;
  const rawOut = robuxEquivalent * toCoin.perRobux;
  const factor = Math.pow(10, toCoin.decimals);
  return Math.floor(rawOut * factor + 1e-9) / factor;
}

export function getConversionRate(from: CoinId, to: CoinId): number {
  const fromCoin = COIN_MAP[from];
  const toCoin = COIN_MAP[to];
  return toCoin.perRobux / fromCoin.perRobux;
}

export function formatCoinAmount(amount: number, coinId: CoinId): string {
  const coin = COIN_MAP[coinId];
  const safe = Number.isFinite(amount) ? amount : 0;
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: coin.decimals,
    maximumFractionDigits: coin.decimals,
  });
}
