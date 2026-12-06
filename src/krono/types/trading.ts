// @ts-nocheck
export type AppTheme = 'dark' | 'light';

export type PairSymbol =
  | 'BTC/USDT'
  | 'ETH/USDT'
  | 'SOL/USDT'
  | 'BNB/USDT'
  | 'XRP/USDT'
  | 'DOGE/USDT'
  | 'ADA/USDT'
  | 'AVAX/USDT'
  | 'LINK/USDT'
  | 'LTC/USDT';

export type Timeframe = '1s' | '5s' | '15m';

export type OrderSide = 'CALL' | 'PUT';

export type ExpirationSeconds = 15 | 30 | 60 | 300 | 900;

export interface Candle {
  time: number; // Unix timestamp in ms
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

export interface PairConfig {
  symbol: PairSymbol;
  name: string;
  binanceSymbol: string;
  okxInstId: string;
  baseAsset: string;
  priceDecimals: number;
  circulatingSupply: number;
}

export type TradeOutcome = 'WIN' | 'LOSS';

export type TradingCurrency = 'ICEBUX' | 'FAKEBUX';

export type MarketRegimeMode =
  | 'normal'
  | 'bear_day'
  | 'bull_day'
  | 'liquidity_collect';

export interface BinaryTrade {
  id: string;
  symbol: PairSymbol;
  side: OrderSide;
  amount: number;
  payoutRate: number; // e.g. 0.88 for +88%
  entryPrice: number;
  durationSec: ExpirationSeconds;
  openedAt: number;
  expiresAt: number;
  predeterminedOutcome: TradeOutcome;
  targetOffsetPct: number;
  winProb?: number;
  bonusApplied?: boolean;
  penaltyApplied?: boolean;
  penaltyLevel?: 0 | 1 | 2;
  penaltyPct?: number;
  revengeLevel?: number;
  revengePenaltyPct?: number;
  regimeApplied?: MarketRegimeMode;
  currency?: TradingCurrency;
  entryCandleTime?: number;
  isAuto?: boolean;
}

export interface ClosedBinaryTrade {
  id: string;
  symbol: PairSymbol;
  side: OrderSide;
  amount: number;
  payoutRate: number;
  entryPrice: number;
  exitPrice: number;
  profit: number;
  status: 'GANHO' | 'PERDA' | 'EMPATE';
  durationSec: ExpirationSeconds;
  openedAt: number;
  closedAt: number;
  currency?: TradingCurrency;
}

export interface ChartSettlementEffect {
  id: number;
  symbol: PairSymbol;
  profit: number;
  status: 'GANHO' | 'PERDA' | 'EMPATE';
  price: number;
  candleTime: number;
}

export interface WithdrawalTierRule {
  id: string;
  minAmount: number;
  maxAmount: number;
  authorized: boolean;
}

export interface RobuxDepositAccount {
  id: string;
  username: string;
  dayLabel?: string;
  active: boolean;
}

export interface RobuxGamepass {
  id: string;
  accountId?: string;
  name: string;
  robuxAmount: number;
  gamepassUrl: string;
  active: boolean;
}

export type LiquidityTriggerMode = 'cycle' | 'chance';

export type SlotSymbolId =
  | 'ICE'
  | 'ROBUX'
  | 'BOLT'
  | 'DIAMOND'
  | 'SEVEN'
  | 'CROWN';

export type SlotOutcomeType = 'NOTHING' | 'PAIR' | 'TRIPLE';

export interface FreeMoneyRewardRule {
  id: string;
  label: string;
  outcomeType: SlotOutcomeType;
  symbol?: SlotSymbolId;
  prizeAmount: number;
  weightPct: number;
  active: boolean;
}

export interface FreeMoneySpinRecord {
  id: string;
  reels: [SlotSymbolId, SlotSymbolId, SlotSymbolId];
  ruleId: string;
  label: string;
  prizeAwarded: number;
  spunAt: number;
}

export interface FreeMoneyState {
  lostRobuxAccumulator: number;
  totalLostRobux: number;
  totalRafflesRun: number;
  totalRafflesWon: number;
  freeSpins: number;
  totalSpinsUsed: number;
  totalPrizeWon: number;
  spinHistory: FreeMoneySpinRecord[];
}

export interface AdminConfig {
  tierMicroWinPct: number; // 1 - 200 (separate tier)
  tierMicroMaxAmount: number; // Cutoff for micro tier (default 200)
  tierLowWinPct: number; // 201 - 500
  tierMidWinPct: number; // 501 - 1,000
  tierHighWinPct: number; // 1,001 - max
  analysisBonusPct: number; // +5%
  analysisBonusChancePct: number; // 55%
  noAnalysisPenaltyPct: number; // -10%
  obviousGuessExtraPenaltyPct: number; // extra -10% (total -20%)
  revengeBasePenaltyPct: number; // -6% base, doubles per escalation (-6%, -12%, -24%, -48%)
  payoutPct: number; // 88%
  maxOrderAmount: number; // 10,000
  marketRegime: MarketRegimeMode;
  bearDayPenaltyPct: number; // configurable % (default 16%)
  bearDayChancePct: number; // configurable % chance per trade (default 100%)
  bullDayBonusPct: number; // configurable % (default 18%)
  bullDayChancePct: number; // configurable % chance per trade (default 100%)
  liquidityMinAmount: number; // Target range min (default 1)
  liquidityMaxAmount: number; // Target range max (default 200)
  liquidityPenaltyPct: number; // Base win chance reduction % at 0% progress (default 30)
  liquidityAdaptiveMinPct: number; // Signed win chance adjustment % near target (-85 to +35, default -6)
  liquidityAdaptiveMaxPenaltyPct: number; // Max win chance reduction % under negative PnL deficit (0 to 85, default 45)
  liquidityAdaptEveryRounds: number; // Re-evaluate adaptive % every N rounds (default 5)
  liquidityRoundCounter: number; // Settled real trades counter in liquidity_collect mode
  liquidityLockedDeltaPct: number | null; // Current 5-round block locked adjustment %
  liquidityTriggerMode: LiquidityTriggerMode; // 'cycle' (X of Y) or 'chance' (%)
  liquidityTriggerChancePct: number; // Trigger chance % when mode is 'chance' (default 60)
  liquidityCycleHits: number; // Hits per cycle when mode is 'cycle' (default 3)
  liquidityCycleTotal: number; // Total trades in cycle when mode is 'cycle' (default 5)
  liquidityStopOnTarget: boolean; // Auto-stop collecting once target amount is reached
  liquidityTargetAmount: number; // Target liquidity to collect in liquidity_collect mode
  liquidityCollectedAmount: number; // Collected liquidity toward target
  liquidityCycleIndex: number; // Tracks cycle index on positions in target range
  houseCurrentLiquidity: number; // Legacy field kept for compatibility
  initialRobuxLiquidity: number; // Configurable initial Robux bankroll liquidity
  withdrawalTiers: WithdrawalTierRule[];
  robuxAccounts: RobuxDepositAccount[];
  activeRobuxAccountId: string | null;
  gamepasses: RobuxGamepass[];
  algorithmPresets: AlgorithmPreset[];
  freeMoneyLossThreshold: number; // Losses in R$/IceBux per spin raffle (default 1000)
  freeMoneySpinChancePct: number; // % chance to win 1 free spin per threshold (default 30)
  freeMoneyMaxPrize: number; // Hard cap on any slot reward (default 500)
  freeMoneyRewardRules: FreeMoneyRewardRule[];
}

export type AlgorithmPresetValues = Pick<
  AdminConfig,
  | 'tierMicroWinPct'
  | 'tierMicroMaxAmount'
  | 'tierLowWinPct'
  | 'tierMidWinPct'
  | 'tierHighWinPct'
  | 'analysisBonusPct'
  | 'analysisBonusChancePct'
  | 'noAnalysisPenaltyPct'
  | 'obviousGuessExtraPenaltyPct'
  | 'revengeBasePenaltyPct'
  | 'payoutPct'
  | 'maxOrderAmount'
  | 'marketRegime'
  | 'bearDayPenaltyPct'
  | 'bearDayChancePct'
  | 'bullDayBonusPct'
  | 'bullDayChancePct'
  | 'liquidityMinAmount'
  | 'liquidityMaxAmount'
  | 'liquidityPenaltyPct'
  | 'liquidityAdaptiveMinPct'
  | 'liquidityAdaptiveMaxPenaltyPct'
  | 'liquidityAdaptEveryRounds'
  | 'liquidityTriggerMode'
  | 'liquidityTriggerChancePct'
  | 'liquidityCycleHits'
  | 'liquidityCycleTotal'
  | 'liquidityTargetAmount'
  | 'liquidityStopOnTarget'
>;

export interface AlgorithmPreset {
  id: string;
  name: string;
  builtIn?: boolean;
  updatedAt: number;
  values: AlgorithmPresetValues;
}

export interface WalletTransaction {
  id: string;
  type: 'DEPOSIT' | 'WITHDRAW';
  amount: number;
  robuxUsername?: string;
  status: 'APROVADO' | 'BLOQUEADO';
  reason?: string;
  createdAt: number;
}

export interface UserProfile {
  username: string;
  robloxUsername: string;
  robloxVerified?: boolean;
  email?: string;
  bio: string;
  avatarColor: string;
  privateProfile?: boolean;
  incognitoMode?: boolean;
  discordConnected?: boolean;
  discordHandle?: string;
  twoFactorEnabled?: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  robloxUsername: string;
  createdAt: number;
}
