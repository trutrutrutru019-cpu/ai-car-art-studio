// @ts-nocheck
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { AnimatePresence, motion } from 'motion/react';
import {
  FaArrowTrendDown,
  FaArrowTrendUp,
  FaChartLine,
  FaCheck,
  FaChevronDown,
  FaCircleExclamation,
  FaCoins,
  FaFire,
  FaGear,
  FaGift,
  FaMoon,
  FaRightFromBracket,
  FaRobot,
  FaRotateRight,
  FaSliders,
  FaSun,
  FaTrash,
  FaTrophy,
  FaUsers,
  FaVolumeHigh,
  FaVolumeXmark,
  FaWallet,
  FaXmark,
} from 'react-icons/fa6';
import { AffiliateSolidIcon } from './components/KronoIcons';
import { AuthPage } from './components/AuthPage';
import { supabase } from '@/integrations/supabase/client';
import { toAuthUser } from './utils/authUser';
import { loadAccount, openRound, settleRound } from '@/lib/account.functions';
import {
  claimReferralRewards,
  loadPublicLeaderboard,
  loadReferralDashboard,
  saveReferralCode,
} from '@/lib/referral.functions';
import { adminSignIn } from '@/lib/admin.functions';
import {
  AutoTradePanel,
  DEFAULT_AUTO_TRADE_CONFIG,
  type AutoTradeConfig,
  type AutoTradeSessionState,
} from './components/AutoTradePanel';
import { BinaryLedger } from './components/BinaryLedger';
import { ChatSidebar } from './components/ChatSidebar';
import { CoinSelector } from './components/CoinSelector';
import { CoinsPage } from './components/CoinsPage';
import { CopyTradePage } from './components/CopyTradePage';
import { FreeMoneyPage } from './components/FreeMoneyPage';
import { KronoLogo } from './components/KronoLogo';
import { LandingPage } from './components/LandingPage';
import { MarginDragBar } from './components/MarginDragBar';
import { ProfilePage } from './components/ProfilePage';
import { RankingPage } from './components/RankingPage';
import { ReferralsPage } from './components/ReferralsPage';
const SecretAdminPage = lazy(() =>
  import('./components/SecretAdminPage').then((module) => ({
    default: module.SecretAdminPage,
  })),
);
import { SentimentBar } from './components/SentimentBar';
import { TradeCardModal } from './components/TradeCardModal';
import {
  TradingChart,
  type ChartAnalysisTelemetry,
} from './components/TradingChart';
import {
  MIN_DEPOSIT_ROBUX,
  MIN_WITHDRAWAL_ROBUX,
  WalletPage,
} from './components/WalletPage';
import {
  COIN_MAP,
  DEFAULT_GAMECOIN_BALANCES,
  convertCoinAmount,
  formatCoinAmount,
  type CoinId,
  type GamecoinBalances,
} from './data/coins';
import {
  COPY_TRADERS,
  type ActiveCopyPosition,
  type CopyTrader,
  type ReferralFriend,
} from './data/copyTraders';
import {
  DEFAULT_FREE_MONEY_LOSS_THRESHOLD,
  DEFAULT_FREE_MONEY_MAX_PRIZE,
  DEFAULT_FREE_MONEY_RULES,
  DEFAULT_FREE_MONEY_SPIN_CHANCE_PCT,
  DEFAULT_FREE_MONEY_STATE,
  normalizeSlotRules,
  processFreeMoneyLoss,
  rollFreeMoneySlotSpin,
} from './data/freeMoneySlots';
import {
  ALL_PAIRS,
  LIVE_TICK_MS,
  PAIR_CONFIGS,
  applyLivePriceTick,
  computeCandleSentiment,
  createInitialPairMap,
  fetchRealKlines,
  fetchRealTickers,
  formatCandleCountdown,
  formatFakeBux,
  formatPrice,
  formatTradeCurrency,
  formatUsd,
  initSymbolMarketBaseline,
  stepRealAnchoredCandle,
  subscribeMarketStream,
} from './services/marketFeed';
import {
  DEFAULT_REVENGE_BASE_PENALTY_PCT,
  FIXED_BEAR_DAY_PENALTY_PCT,
  FIXED_BULL_DAY_BONUS_PCT,
  LIQUIDITY_COLLECT_PENALTY_PCT,
  analyzeRevengeBehavior,
  applyMarketRegimeToPct,
  computeAdaptiveLiquidityStatus,
  getBaseTierWinPct,
  isAmountInLiquidityRange,
  isLiquidityTargetActive,
  normalizeWinProbability,
} from './utils/adminAlgorithm';
import { playSoundFx, setSoundEffectsEnabled } from './utils/soundFx';
import type {
  AdminConfig,
  AppTheme,
  AuthUser,
  BinaryTrade,
  Candle,
  ChartSettlementEffect,
  ClosedBinaryTrade,
  ExpirationSeconds,
  FreeMoneySpinRecord,
  FreeMoneyState,
  MarketRegimeMode,
  OrderSide,
  PairSymbol,
  TickerInfo,
  TradeOutcome,
  TradingCurrency,
  UserProfile,
  WalletTransaction,
} from './types/trading';
import { APP_ROUTE_PATHS, type AppRoute } from './routes';

const INITIAL_BALANCE = 0;
const MARKET_COOLDOWN_MS = 18_000; // 18s CLOSED window: candles move, nobody can trade
const MARKET_OPEN_IDLE_MS = 15_000; // 15s OPEN window: candles paused, users can open positions
const ADMIN_CONFIG_KEY = 'krono_admin_config_v1';
const WALLET_TX_KEY = 'krono_wallet_tx_v1';
const HOUSE_LEDGER_KEY = 'krono_house_ledger_v1';
const THEME_STORAGE_KEY = 'krono_theme_v1';
const COPY_TRADES_KEY = 'krono_copy_trades_v1';
const USER_COMMUNITIES_KEY = 'krono_user_communities_v1';
const USER_PROFILE_KEY = 'krono_user_profile_v1';
const COINS_WALLET_KEY = 'krono_coins_wallet_v1';
const FAKEBUX_STORAGE_KEY = 'krono_fakebux_v1';
const FREE_MONEY_STORAGE_KEY = 'krono_free_money_v1';
const AUTO_TRADE_CONFIG_KEY = 'krono_auto_trade_config_v1';
const DAILY_FAKEBUX_GRANT = 100;

type MainNavTab =
  | 'trading'
  | 'copy'
  | 'referrals'
  | 'coins'
  | 'free_money'
  | 'ranking'
  | 'profile';

const DEFAULT_USER_PROFILE: UserProfile = {
  username: 'KronoTrader',
  robloxUsername: '',
  bio: 'Trader de previsão rápida na IceOption',
  avatarColor: '#2563EB',
};

const CHAT_OPEN_KEY = 'krono_chat_open_v1';

function loadChatOpen(): boolean {
  try {
    const raw = localStorage.getItem(CHAT_OPEN_KEY);
    if (raw === '0') return false;
    if (raw === '1') return true;
    return typeof window !== 'undefined' ? window.innerWidth >= 1024 : true;
  } catch {
    return true;
  }
}

function loadUserProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(USER_PROFILE_KEY);
    if (!raw) return DEFAULT_USER_PROFILE;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return {
      username:
        typeof parsed.username === 'string' && parsed.username.trim().length > 0
          ? parsed.username.trim()
          : DEFAULT_USER_PROFILE.username,
      robloxUsername:
        typeof parsed.robloxUsername === 'string'
          ? parsed.robloxUsername
          : DEFAULT_USER_PROFILE.robloxUsername,
      email: typeof parsed.email === 'string' ? parsed.email : undefined,
      bio:
        typeof parsed.bio === 'string'
          ? parsed.bio
          : DEFAULT_USER_PROFILE.bio,
      avatarColor:
        typeof parsed.avatarColor === 'string' && parsed.avatarColor.startsWith('#')
          ? parsed.avatarColor
          : DEFAULT_USER_PROFILE.avatarColor,
      privateProfile: Boolean(parsed.privateProfile),
      incognitoMode: Boolean(parsed.incognitoMode),
      discordConnected: Boolean(parsed.discordConnected),
      discordHandle:
        typeof parsed.discordHandle === 'string'
          ? parsed.discordHandle
          : undefined,
      twoFactorEnabled: Boolean(parsed.twoFactorEnabled),
    };
  } catch {
    return DEFAULT_USER_PROFILE;
  }
}

function loadUserCommunities(): CopyTrader[] {
  try {
    const raw = localStorage.getItem(USER_COMMUNITIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadActiveCopies(): ActiveCopyPosition[] {
  try {
    const raw = localStorage.getItem(COPY_TRADES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadTheme(): AppTheme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'light' || saved === 'blue' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function loadGamecoinBalances(): GamecoinBalances {
  try {
    const raw = localStorage.getItem(COINS_WALLET_KEY);
    if (!raw) return { ...DEFAULT_GAMECOIN_BALANCES };
    const parsed = JSON.parse(raw) as Partial<GamecoinBalances>;
    return {
      ROBUX:
        typeof parsed.ROBUX === 'number' &&
        Number.isFinite(parsed.ROBUX) &&
        parsed.ROBUX >= 0
          ? parsed.ROBUX
          : 0,
    };
  } catch {
    return { ...DEFAULT_GAMECOIN_BALANCES };
  }
}

function getLocalDayKey(ms = Date.now()): string {
  const d = new Date(ms);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function loadFakeBuxState(): {
  balance: number;
  lastDailyClaimDay: string;
  activeCurrency: TradingCurrency;
} {
  const today = getLocalDayKey();
  try {
    const raw = localStorage.getItem(FAKEBUX_STORAGE_KEY);
    if (!raw) {
      return {
        balance: DAILY_FAKEBUX_GRANT,
        lastDailyClaimDay: today,
        activeCurrency: 'ICEBUX',
      };
    }
    const parsed = JSON.parse(raw) as {
      balance?: number;
      lastDailyClaimDay?: string;
      activeCurrency?: TradingCurrency;
    };
    const prevBal =
      typeof parsed.balance === 'number' &&
      Number.isFinite(parsed.balance) &&
      parsed.balance >= 0
        ? parsed.balance
        : 0;
    const claimedToday = parsed.lastDailyClaimDay === today;
    const nextBal = claimedToday
      ? prevBal
      : Number((prevBal + DAILY_FAKEBUX_GRANT).toFixed(2));
    return {
      balance: nextBal,
      lastDailyClaimDay: today,
      activeCurrency:
        parsed.activeCurrency === 'FAKEBUX' ? 'FAKEBUX' : 'ICEBUX',
    };
  } catch {
    return {
      balance: DAILY_FAKEBUX_GRANT,
      lastDailyClaimDay: today,
      activeCurrency: 'ICEBUX',
    };
  }
}

function loadFreeMoneyState(): FreeMoneyState {
  try {
    const raw = localStorage.getItem(FREE_MONEY_STORAGE_KEY);
    if (!raw) return DEFAULT_FREE_MONEY_STATE;
    const parsed = JSON.parse(raw) as Partial<FreeMoneyState>;
    const num = (v: unknown, fallback = 0) =>
      typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback;
    return {
      lostRobuxAccumulator: num(parsed.lostRobuxAccumulator),
      totalLostRobux: num(parsed.totalLostRobux),
      totalRafflesRun: Math.floor(num(parsed.totalRafflesRun)),
      totalRafflesWon: Math.floor(num(parsed.totalRafflesWon)),
      freeSpins: Math.floor(num(parsed.freeSpins)),
      totalSpinsUsed: Math.floor(num(parsed.totalSpinsUsed)),
      totalPrizeWon: num(parsed.totalPrizeWon),
      spinHistory: Array.isArray(parsed.spinHistory)
        ? parsed.spinHistory.slice(0, 40)
        : [],
    };
  } catch {
    return DEFAULT_FREE_MONEY_STATE;
  }
}

function loadAutoTradeConfig(): AutoTradeConfig {
  try {
    const raw = localStorage.getItem(AUTO_TRADE_CONFIG_KEY);
    if (!raw) return DEFAULT_AUTO_TRADE_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AutoTradeConfig>;
    return {
      ...DEFAULT_AUTO_TRADE_CONFIG,
      ...parsed,
      baseAmount:
        typeof parsed.baseAmount === 'number' &&
        Number.isFinite(parsed.baseAmount) &&
        parsed.baseAmount >= 1
          ? parsed.baseAmount
          : DEFAULT_AUTO_TRADE_CONFIG.baseAmount,
      maxRounds:
        typeof parsed.maxRounds === 'number' &&
        Number.isFinite(parsed.maxRounds) &&
        parsed.maxRounds >= 1
          ? Math.round(parsed.maxRounds)
          : DEFAULT_AUTO_TRADE_CONFIG.maxRounds,
      delayBetweenRoundsSec:
        typeof parsed.delayBetweenRoundsSec === 'number' &&
        Number.isFinite(parsed.delayBetweenRoundsSec) &&
        parsed.delayBetweenRoundsSec >= 1
          ? parsed.delayBetweenRoundsSec
          : DEFAULT_AUTO_TRADE_CONFIG.delayBetweenRoundsSec,
    };
  } catch {
    return DEFAULT_AUTO_TRADE_CONFIG;
  }
}

const DEFAULT_ADMIN_CONFIG: AdminConfig = {
  tierMicroWinPct: 52,
  tierMicroMaxAmount: 200,
  tierLowWinPct: 48,
  tierMidWinPct: 42,
  tierHighWinPct: 38,
  analysisBonusPct: 5,
  analysisBonusChancePct: 55,
  noAnalysisPenaltyPct: 10,
  obviousGuessExtraPenaltyPct: 10,
  revengeBasePenaltyPct: DEFAULT_REVENGE_BASE_PENALTY_PCT,
  payoutPct: 88,
  maxOrderAmount: 10_000,
  marketRegime: 'normal',
  bearDayPenaltyPct: FIXED_BEAR_DAY_PENALTY_PCT,
  bearDayChancePct: 100,
  bullDayBonusPct: FIXED_BULL_DAY_BONUS_PCT,
  bullDayChancePct: 100,
  liquidityMinAmount: 1,
  liquidityMaxAmount: 200,
  liquidityPenaltyPct: LIQUIDITY_COLLECT_PENALTY_PCT,
  liquidityAdaptiveMinPct: -6,
  liquidityAdaptiveMaxPenaltyPct: 45,
  liquidityAdaptEveryRounds: 5,
  liquidityRoundCounter: 0,
  liquidityLockedDeltaPct: null,
  liquidityTriggerMode: 'cycle',
  liquidityTriggerChancePct: 60,
  liquidityCycleHits: 3,
  liquidityCycleTotal: 5,
  liquidityStopOnTarget: true,
  liquidityTargetAmount: 5_000,
  liquidityCollectedAmount: 0,
  liquidityCycleIndex: 0,
  houseCurrentLiquidity: 10_000,
  initialRobuxLiquidity: 0,
  withdrawalTiers: [
    { id: 'tier-1', minAmount: MIN_WITHDRAWAL_ROBUX, maxAmount: 500, authorized: true },
    { id: 'tier-2', minAmount: 501, maxAmount: 1000, authorized: true },
    { id: 'tier-3', minAmount: 1001, maxAmount: 10000, authorized: false },
  ],
  gamepasses: [],
  robuxAccounts: [],
  activeRobuxAccountId: null,
  algorithmPresets: [],
  freeMoneyLossThreshold: DEFAULT_FREE_MONEY_LOSS_THRESHOLD,
  freeMoneySpinChancePct: DEFAULT_FREE_MONEY_SPIN_CHANCE_PCT,
  freeMoneyMaxPrize: DEFAULT_FREE_MONEY_MAX_PRIZE,
  freeMoneyRewardRules: DEFAULT_FREE_MONEY_RULES.map((r) => ({ ...r })),
};

const EXPIRATIONS: Array<{ value: ExpirationSeconds; label: string }> = [
  { value: 15, label: '15s' },
  { value: 30, label: '30s' },
  { value: 60, label: '1m' },
  { value: 300, label: '5m' },
  { value: 900, label: '15m' },
];
const STORAGE_KEY = 'krono_binary_state_v2';

function AdminAccessGate({ children, onBack }: { children: React.ReactNode; onBack: () => void }) {
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (token) return <>{children}</>;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await adminSignIn({ data: { password, pin } });
      if (!result.ok || !result.token) {
        setError('Credenciais administrativas inválidas.');
        return;
      }
      setToken(result.token);
      setPassword('');
      setPin('');
    } catch {
      setError('Painel administrativo indisponível.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[var(--k-bg)] text-[var(--k-text)] flex items-center justify-center p-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-[var(--k-surface)] p-6 shadow-2xl">
        <div>
          <h1 className="text-lg font-semibold">Acesso administrativo</h1>
          <p className="mt-1 text-xs text-[var(--k-text-muted)]">As credenciais são verificadas exclusivamente no servidor.</p>
        </div>
        <input aria-label="Senha administrativa" required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Senha" className="w-full rounded-lg bg-black/20 px-3 py-2 text-sm" />
        <input aria-label="PIN administrativo" required inputMode="numeric" type="password" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="PIN" className="w-full rounded-lg bg-black/20 px-3 py-2 text-sm" />
        {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onBack} className="flex-1 rounded-lg border border-white/10 px-3 py-2 text-sm">Voltar</button>
          <button type="submit" disabled={busy} className="flex-1 rounded-lg bg-white/10 px-3 py-2 text-sm disabled:opacity-50">{busy ? 'Verificando…' : 'Entrar'}</button>
        </div>
      </form>
    </div>
  );
}

interface StoredState {
  balance: number;
  activeTrades: BinaryTrade[];
  marketClosedUntil: number | null;
  history: ClosedBinaryTrade[];
  soundEnabled: boolean;
}

function isValidBinaryTrade(t: unknown): t is BinaryTrade {
  if (!t || typeof t !== 'object') return false;
  const x = t as Partial<BinaryTrade>;
  return (
    typeof x.id === 'string' &&
    typeof x.symbol === 'string' &&
    x.symbol in PAIR_CONFIGS &&
    (x.side === 'CALL' || x.side === 'PUT') &&
    typeof x.amount === 'number' &&
    Number.isFinite(x.amount) &&
    x.amount > 0 &&
    typeof x.payoutRate === 'number' &&
    Number.isFinite(x.payoutRate) &&
    typeof x.entryPrice === 'number' &&
    Number.isFinite(x.entryPrice) &&
    x.entryPrice > 0 &&
    typeof x.durationSec === 'number' &&
    Number.isFinite(x.durationSec) &&
    typeof x.openedAt === 'number' &&
    Number.isFinite(x.openedAt) &&
    typeof x.expiresAt === 'number' &&
    Number.isFinite(x.expiresAt)
  );
}

function normalizeBinaryTrade(t: BinaryTrade): BinaryTrade {
  const outcome: TradeOutcome =
    t.predeterminedOutcome === 'WIN' || t.predeterminedOutcome === 'LOSS'
      ? t.predeterminedOutcome
      : Math.random() < 0.48
      ? 'WIN'
      : 'LOSS';
  const targetOffsetPct =
    typeof t.targetOffsetPct === 'number' &&
    Number.isFinite(t.targetOffsetPct) &&
    t.targetOffsetPct > 0
      ? t.targetOffsetPct
      : 0.00075;
  const fallbackBase =
    t.amount <= 500 ? 0.48 : t.amount <= 1000 ? 0.42 : 0.38;
  const winProb =
    typeof t.winProb === 'number' && Number.isFinite(t.winProb)
      ? t.winProb
      : fallbackBase;
  const bonusApplied =
    typeof t.bonusApplied === 'boolean' ? t.bonusApplied : false;
  const penaltyApplied =
    typeof t.penaltyApplied === 'boolean' ? t.penaltyApplied : false;
  const penaltyLevel: 0 | 1 | 2 =
    t.penaltyLevel === 2 || t.penaltyLevel === 1
      ? t.penaltyLevel
      : penaltyApplied
      ? 1
      : 0;
  const penaltyPct =
    typeof t.penaltyPct === 'number' && Number.isFinite(t.penaltyPct)
      ? t.penaltyPct
      : penaltyLevel === 2
      ? 20
      : penaltyLevel === 1
      ? 10
      : 0;
  return {
    ...t,
    predeterminedOutcome: outcome,
    targetOffsetPct,
    winProb,
    bonusApplied,
    penaltyApplied,
    penaltyLevel,
    penaltyPct,
  };
}

function loadAdminConfig(): AdminConfig {
  try {
    const raw = localStorage.getItem(ADMIN_CONFIG_KEY);
    if (!raw) return DEFAULT_ADMIN_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AdminConfig>;
    const validRegimes: MarketRegimeMode[] = [
      'normal',
      'bear_day',
      'bull_day',
      'liquidity_collect',
    ];
    return {
      tierMicroWinPct:
        typeof parsed.tierMicroWinPct === 'number'
          ? parsed.tierMicroWinPct
          : DEFAULT_ADMIN_CONFIG.tierMicroWinPct,
      tierMicroMaxAmount:
        typeof parsed.tierMicroMaxAmount === 'number' &&
        Number.isFinite(parsed.tierMicroMaxAmount)
          ? parsed.tierMicroMaxAmount
          : DEFAULT_ADMIN_CONFIG.tierMicroMaxAmount,
      tierLowWinPct:
        typeof parsed.tierLowWinPct === 'number'
          ? parsed.tierLowWinPct
          : DEFAULT_ADMIN_CONFIG.tierLowWinPct,
      tierMidWinPct:
        typeof parsed.tierMidWinPct === 'number'
          ? parsed.tierMidWinPct
          : DEFAULT_ADMIN_CONFIG.tierMidWinPct,
      tierHighWinPct:
        typeof parsed.tierHighWinPct === 'number'
          ? parsed.tierHighWinPct
          : DEFAULT_ADMIN_CONFIG.tierHighWinPct,
      analysisBonusPct:
        typeof parsed.analysisBonusPct === 'number'
          ? parsed.analysisBonusPct
          : DEFAULT_ADMIN_CONFIG.analysisBonusPct,
      analysisBonusChancePct:
        typeof parsed.analysisBonusChancePct === 'number'
          ? parsed.analysisBonusChancePct
          : DEFAULT_ADMIN_CONFIG.analysisBonusChancePct,
      noAnalysisPenaltyPct:
        typeof parsed.noAnalysisPenaltyPct === 'number'
          ? parsed.noAnalysisPenaltyPct
          : DEFAULT_ADMIN_CONFIG.noAnalysisPenaltyPct,
      obviousGuessExtraPenaltyPct:
        typeof parsed.obviousGuessExtraPenaltyPct === 'number'
          ? parsed.obviousGuessExtraPenaltyPct
          : DEFAULT_ADMIN_CONFIG.obviousGuessExtraPenaltyPct,
      revengeBasePenaltyPct:
        typeof parsed.revengeBasePenaltyPct === 'number'
          ? parsed.revengeBasePenaltyPct
          : DEFAULT_ADMIN_CONFIG.revengeBasePenaltyPct,
      payoutPct:
        typeof parsed.payoutPct === 'number'
          ? parsed.payoutPct
          : DEFAULT_ADMIN_CONFIG.payoutPct,
      maxOrderAmount:
        typeof parsed.maxOrderAmount === 'number'
          ? parsed.maxOrderAmount
          : DEFAULT_ADMIN_CONFIG.maxOrderAmount,
      marketRegime:
        parsed.marketRegime && validRegimes.includes(parsed.marketRegime)
          ? parsed.marketRegime
          : DEFAULT_ADMIN_CONFIG.marketRegime,
      bearDayPenaltyPct:
        typeof parsed.bearDayPenaltyPct === 'number'
          ? parsed.bearDayPenaltyPct
          : DEFAULT_ADMIN_CONFIG.bearDayPenaltyPct,
      bearDayChancePct:
        typeof parsed.bearDayChancePct === 'number'
          ? parsed.bearDayChancePct
          : DEFAULT_ADMIN_CONFIG.bearDayChancePct,
      bullDayBonusPct:
        typeof parsed.bullDayBonusPct === 'number'
          ? parsed.bullDayBonusPct
          : DEFAULT_ADMIN_CONFIG.bullDayBonusPct,
      bullDayChancePct:
        typeof parsed.bullDayChancePct === 'number'
          ? parsed.bullDayChancePct
          : DEFAULT_ADMIN_CONFIG.bullDayChancePct,
      liquidityMinAmount:
        typeof parsed.liquidityMinAmount === 'number'
          ? parsed.liquidityMinAmount
          : DEFAULT_ADMIN_CONFIG.liquidityMinAmount,
      liquidityMaxAmount:
        typeof parsed.liquidityMaxAmount === 'number'
          ? parsed.liquidityMaxAmount
          : DEFAULT_ADMIN_CONFIG.liquidityMaxAmount,
      liquidityPenaltyPct:
        typeof parsed.liquidityPenaltyPct === 'number'
          ? parsed.liquidityPenaltyPct
          : DEFAULT_ADMIN_CONFIG.liquidityPenaltyPct,
      liquidityAdaptiveMinPct:
        typeof parsed.liquidityAdaptiveMinPct === 'number' &&
        Number.isFinite(parsed.liquidityAdaptiveMinPct)
          ? parsed.liquidityAdaptiveMinPct
          : DEFAULT_ADMIN_CONFIG.liquidityAdaptiveMinPct,
      liquidityAdaptiveMaxPenaltyPct:
        typeof parsed.liquidityAdaptiveMaxPenaltyPct === 'number' &&
        Number.isFinite(parsed.liquidityAdaptiveMaxPenaltyPct)
          ? parsed.liquidityAdaptiveMaxPenaltyPct
          : DEFAULT_ADMIN_CONFIG.liquidityAdaptiveMaxPenaltyPct,
      liquidityAdaptEveryRounds:
        typeof parsed.liquidityAdaptEveryRounds === 'number' &&
        Number.isFinite(parsed.liquidityAdaptEveryRounds)
          ? Math.max(1, Math.min(20, Math.round(parsed.liquidityAdaptEveryRounds)))
          : DEFAULT_ADMIN_CONFIG.liquidityAdaptEveryRounds,
      liquidityRoundCounter:
        typeof parsed.liquidityRoundCounter === 'number' &&
        Number.isFinite(parsed.liquidityRoundCounter)
          ? Math.max(0, Math.floor(parsed.liquidityRoundCounter))
          : DEFAULT_ADMIN_CONFIG.liquidityRoundCounter,
      liquidityLockedDeltaPct:
        typeof parsed.liquidityLockedDeltaPct === 'number' &&
        Number.isFinite(parsed.liquidityLockedDeltaPct)
          ? parsed.liquidityLockedDeltaPct
          : null,
      liquidityTriggerMode:
        parsed.liquidityTriggerMode === 'chance' ||
        parsed.liquidityTriggerMode === 'cycle'
          ? parsed.liquidityTriggerMode
          : DEFAULT_ADMIN_CONFIG.liquidityTriggerMode,
      liquidityTriggerChancePct:
        typeof parsed.liquidityTriggerChancePct === 'number'
          ? parsed.liquidityTriggerChancePct
          : DEFAULT_ADMIN_CONFIG.liquidityTriggerChancePct,
      liquidityCycleHits:
        typeof parsed.liquidityCycleHits === 'number'
          ? parsed.liquidityCycleHits
          : DEFAULT_ADMIN_CONFIG.liquidityCycleHits,
      liquidityCycleTotal:
        typeof parsed.liquidityCycleTotal === 'number'
          ? parsed.liquidityCycleTotal
          : DEFAULT_ADMIN_CONFIG.liquidityCycleTotal,
      liquidityStopOnTarget:
        typeof parsed.liquidityStopOnTarget === 'boolean'
          ? parsed.liquidityStopOnTarget
          : DEFAULT_ADMIN_CONFIG.liquidityStopOnTarget,
      liquidityTargetAmount:
        typeof parsed.liquidityTargetAmount === 'number'
          ? parsed.liquidityTargetAmount
          : DEFAULT_ADMIN_CONFIG.liquidityTargetAmount,
      liquidityCollectedAmount:
        typeof parsed.liquidityCollectedAmount === 'number'
          ? parsed.liquidityCollectedAmount
          : DEFAULT_ADMIN_CONFIG.liquidityCollectedAmount,
      liquidityCycleIndex:
        typeof parsed.liquidityCycleIndex === 'number'
          ? parsed.liquidityCycleIndex
          : DEFAULT_ADMIN_CONFIG.liquidityCycleIndex,
      houseCurrentLiquidity:
        typeof parsed.houseCurrentLiquidity === 'number'
          ? parsed.houseCurrentLiquidity
          : DEFAULT_ADMIN_CONFIG.houseCurrentLiquidity,
      initialRobuxLiquidity:
        typeof parsed.initialRobuxLiquidity === 'number' &&
        Number.isFinite(parsed.initialRobuxLiquidity) &&
        parsed.initialRobuxLiquidity >= 0
          ? parsed.initialRobuxLiquidity
          : DEFAULT_ADMIN_CONFIG.initialRobuxLiquidity,
      withdrawalTiers: Array.isArray(parsed.withdrawalTiers)
        ? parsed.withdrawalTiers
        : DEFAULT_ADMIN_CONFIG.withdrawalTiers,
      gamepasses: Array.isArray(parsed.gamepasses)
        ? parsed.gamepasses
        : DEFAULT_ADMIN_CONFIG.gamepasses,
      robuxAccounts: Array.isArray(parsed.robuxAccounts)
        ? parsed.robuxAccounts.filter(
            (acc): acc is NonNullable<AdminConfig['robuxAccounts']>[number] =>
              Boolean(
                acc &&
                  typeof acc.id === 'string' &&
                  typeof acc.username === 'string'
              )
          )
        : DEFAULT_ADMIN_CONFIG.robuxAccounts,
      activeRobuxAccountId:
        typeof parsed.activeRobuxAccountId === 'string'
          ? parsed.activeRobuxAccountId
          : null,
      algorithmPresets: Array.isArray(parsed.algorithmPresets)
        ? parsed.algorithmPresets
        : DEFAULT_ADMIN_CONFIG.algorithmPresets,
      freeMoneyLossThreshold:
        typeof parsed.freeMoneyLossThreshold === 'number' &&
        Number.isFinite(parsed.freeMoneyLossThreshold) &&
        parsed.freeMoneyLossThreshold >= 10
          ? Math.round(parsed.freeMoneyLossThreshold)
          : DEFAULT_ADMIN_CONFIG.freeMoneyLossThreshold,
      freeMoneySpinChancePct:
        typeof parsed.freeMoneySpinChancePct === 'number' &&
        Number.isFinite(parsed.freeMoneySpinChancePct)
          ? Math.max(0, Math.min(100, parsed.freeMoneySpinChancePct))
          : DEFAULT_ADMIN_CONFIG.freeMoneySpinChancePct,
      freeMoneyMaxPrize:
        typeof parsed.freeMoneyMaxPrize === 'number' &&
        Number.isFinite(parsed.freeMoneyMaxPrize) &&
        parsed.freeMoneyMaxPrize >= 1
          ? Number(parsed.freeMoneyMaxPrize.toFixed(2))
          : DEFAULT_ADMIN_CONFIG.freeMoneyMaxPrize,
      freeMoneyRewardRules: normalizeSlotRules(parsed.freeMoneyRewardRules),
    };
  } catch {
    return DEFAULT_ADMIN_CONFIG;
  }
}

function loadWalletTransactions(): WalletTransaction[] {
  try {
    const raw = localStorage.getItem(WALLET_TX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadHouseLedger(fallbackHistory: ClosedBinaryTrade[]): ClosedBinaryTrade[] {
  try {
    const raw = localStorage.getItem(HOUSE_LEDGER_KEY);
    if (!raw) return fallbackHistory;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallbackHistory;
  } catch {
    return fallbackHistory;
  }
}

interface ButtonClickSample {
  side: OrderSide;
  ts: number;
}

const ANALYSIS_MIN_MS = 1_800;
const ANALYSIS_TARGET_EFFECTIVE_MS = 3_600;

type AnalysisPhase = 'observing' | 'reading' | 'sweeping' | 'ready';

function computeChartAnalysisState(
  observedMs: number,
  telemetry: ChartAnalysisTelemetry
): {
  qualified: boolean;
  progressPct: number;
  phase: AnalysisPhase;
} {
  if (telemetry.isSweeping) {
    return {
      qualified: false,
      progressPct: Math.min(85, Math.max(10, Math.round((observedMs / ANALYSIS_TARGET_EFFECTIVE_MS) * 100))),
      phase: 'sweeping',
    };
  }

  const interactionBoostMs =
    (telemetry.pannedOrZoomed ? 900 : 0) +
    Math.min(1_200, telemetry.calmHoverMs * 0.65) +
    Math.min(800, telemetry.focusedReads * 400);

  const effectiveMs = observedMs + interactionBoostMs;
  const qualified =
    observedMs >= ANALYSIS_MIN_MS && effectiveMs >= ANALYSIS_TARGET_EFFECTIVE_MS;

  if (qualified) {
    return { qualified: true, progressPct: 100, phase: 'ready' };
  }

  const rawPct = Math.round((effectiveMs / ANALYSIS_TARGET_EFFECTIVE_MS) * 100);
  const progressPct = Math.max(
    0,
    Math.min(observedMs < ANALYSIS_MIN_MS ? 92 : 99, rawPct)
  );
  const isActivelyReading =
    telemetry.isHoveringChart ||
    telemetry.pannedOrZoomed ||
    telemetry.focusedReads >= 1 ||
    telemetry.calmHoverMs >= 300;

  return {
    qualified: false,
    progressPct,
    phase: isActivelyReading ? 'reading' : 'observing',
  };
}

function hasQualifiedChartAnalysis(
  observedMs: number,
  telemetry: ChartAnalysisTelemetry
): boolean {
  return computeChartAnalysisState(observedMs, telemetry).qualified;
}

function detectButtonSpam(clicks: ButtonClickSample[], now: number): boolean {
  const recent = clicks.filter((c) => now - c.ts <= 15_000);
  if (recent.length >= 4) {
    return true;
  }

  let alternations = 0;
  let rapidPairs = 0;
  for (let i = 1; i < recent.length; i += 1) {
    if (recent[i].side !== recent[i - 1].side) {
      alternations += 1;
    }
    if (recent[i].ts - recent[i - 1].ts <= 1_200) {
      rapidPairs += 1;
    }
  }

  return alternations >= 2 || rapidPairs >= 2;
}

function calculateTradeWinChance(
  amount: number,
  balance: number,
  history: ClosedBinaryTrade[],
  observedMs: number,
  telemetry: ChartAnalysisTelemetry,
  alreadyAnalyzed: boolean,
  lastGotBonus: boolean,
  consecutiveUnanalyzed: number,
  buttonClicks: ButtonClickSample[],
  now: number,
  cfg: AdminConfig,
  housePnL = 0,
  isAuto = false
): {
  winProb: number;
  bonusApplied: boolean;
  penaltyApplied: boolean;
  penaltyLevel: 0 | 1 | 2;
  penaltyPct: number;
  revengeLevel: number;
  revengePenaltyPct: number;
  analyzedChart: boolean;
  regimeApplied: MarketRegimeMode;
} {
  const basePct = getBaseTierWinPct(amount, cfg);

  const revenge = analyzeRevengeBehavior(
    amount,
    balance,
    history,
    now,
    cfg.revengeBasePenaltyPct
  );

  // Automático opera sem análise humana e aplica imediatamente penalidade de chute
  const analyzedChart = isAuto
    ? false
    : alreadyAnalyzed || hasQualifiedChartAnalysis(observedMs, telemetry);
  const isButtonSpam = isAuto ? false : detectButtonSpam(buttonClicks, now);

  // Obvious / very fast blind guess (or Automático): base penalty + extra penalty (-20% default)
  const isObviousFastGuess =
    isAuto ||
    (!analyzedChart &&
      observedMs < 1_800 &&
      telemetry.focusedReads === 0 &&
      !telemetry.pannedOrZoomed &&
      telemetry.calmHoverMs < 500) ||
    (isButtonSpam && observedMs < 3_500) ||
    telemetry.isSweeping ||
    (!analyzedChart && consecutiveUnanalyzed >= 3 && observedMs < 3_200);

  if (isObviousFastGuess) {
    const totalPenaltyPct =
      cfg.noAnalysisPenaltyPct + cfg.obviousGuessExtraPenaltyPct;
    const adjustedPct = applyMarketRegimeToPct(
      basePct - totalPenaltyPct - revenge.penaltyPct,
      amount,
      cfg,
      { housePnL, recentTrades: history }
    );
    return {
      winProb: normalizeWinProbability(adjustedPct),
      bonusApplied: false,
      penaltyApplied: true,
      penaltyLevel: 2,
      penaltyPct: totalPenaltyPct,
      revengeLevel: revenge.revengeLevel,
      revengePenaltyPct: revenge.penaltyPct,
      analyzedChart: false,
      regimeApplied: cfg.marketRegime,
    };
  }

  // Standard random / unanalyzed repeat guess: -10% default
  const isStandardRandomGuess =
    isButtonSpam ||
    (!analyzedChart && consecutiveUnanalyzed >= 2) ||
    (!analyzedChart &&
      consecutiveUnanalyzed >= 1 &&
      observedMs < 2_500 &&
      telemetry.focusedReads === 0 &&
      !telemetry.pannedOrZoomed);

  if (isStandardRandomGuess) {
    const adjustedPct = applyMarketRegimeToPct(
      basePct - cfg.noAnalysisPenaltyPct - revenge.penaltyPct,
      amount,
      cfg,
      { housePnL, recentTrades: history }
    );
    return {
      winProb: normalizeWinProbability(adjustedPct),
      bonusApplied: false,
      penaltyApplied: true,
      penaltyLevel: 1,
      penaltyPct: cfg.noAnalysisPenaltyPct,
      revengeLevel: revenge.revengeLevel,
      revengePenaltyPct: revenge.penaltyPct,
      analyzedChart: false,
      regimeApplied: cfg.marketRegime,
    };
  }

  // Compulsive revenge/martingale users never get the random analysis bonus
  const bonusApplied =
    revenge.revengeLevel === 0 &&
    analyzedChart &&
    !lastGotBonus &&
    Math.random() < cfg.analysisBonusChancePct / 100;

  const preRegimePct =
    (bonusApplied ? basePct + cfg.analysisBonusPct : basePct) -
    revenge.penaltyPct;
  const finalPct = applyMarketRegimeToPct(preRegimePct, amount, cfg, {
    housePnL,
    recentTrades: history,
  });
  const winProb = normalizeWinProbability(finalPct);

  return {
    winProb,
    bonusApplied,
    penaltyApplied: revenge.revengeLevel > 0,
    penaltyLevel: 0,
    penaltyPct: 0,
    revengeLevel: revenge.revengeLevel,
    revengePenaltyPct: revenge.penaltyPct,
    analyzedChart,
    regimeApplied: cfg.marketRegime,
  };
}

function pickTargetOffsetPct(durationSec: ExpirationSeconds): number {
  if (durationSec <= 15) return 0.00028 + Math.random() * 0.00032;
  if (durationSec <= 30) return 0.00034 + Math.random() * 0.00038;
  if (durationSec <= 60) return 0.00042 + Math.random() * 0.00045;
  return 0.00055 + Math.random() * 0.00055;
}

function isValidClosedTrade(t: unknown): t is ClosedBinaryTrade {
  if (!t || typeof t !== 'object') return false;
  const x = t as Partial<ClosedBinaryTrade>;
  return (
    typeof x.id === 'string' &&
    typeof x.symbol === 'string' &&
    x.symbol in PAIR_CONFIGS &&
    (x.side === 'CALL' || x.side === 'PUT') &&
    typeof x.amount === 'number' &&
    Number.isFinite(x.amount) &&
    typeof x.entryPrice === 'number' &&
    Number.isFinite(x.entryPrice) &&
    typeof x.exitPrice === 'number' &&
    Number.isFinite(x.exitPrice) &&
    typeof x.profit === 'number' &&
    Number.isFinite(x.profit)
  );
}

function loadStoredState(): StoredState {
  const now = Date.now();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        balance: INITIAL_BALANCE,
        activeTrades: [],
        marketClosedUntil: null,
        history: [],
        soundEnabled: true,
      };
    }
    const parsed = JSON.parse(raw) as Partial<StoredState>;
    const trades = Array.isArray(parsed.activeTrades)
      ? parsed.activeTrades.filter(isValidBinaryTrade).map(normalizeBinaryTrade)
      : [];
    // Expired local rounds are no longer active. Keeping them here after a
    // reload used to permanently disable the entry buttons in simulation.
    const runningTrades = trades.filter(
      (t) => now >= t.openedAt && t.expiresAt > now
    );
    const maxRunningExp =
      runningTrades.length > 0
        ? Math.max(...runningTrades.map((t) => t.expiresAt))
        : 0;
    const closedUntil =
      runningTrades.length > 0
        ? maxRunningExp > now
          ? maxRunningExp
          : null
        : trades.length > 0
        ? null
        : typeof parsed.marketClosedUntil === 'number' &&
          Number.isFinite(parsed.marketClosedUntil) &&
          parsed.marketClosedUntil > now
        ? parsed.marketClosedUntil
        : null;
    return {
      balance:
        typeof parsed.balance === 'number' && Number.isFinite(parsed.balance)
          ? parsed.balance
          : INITIAL_BALANCE,
      activeTrades: runningTrades,
      marketClosedUntil: closedUntil,
      history: Array.isArray(parsed.history)
        ? parsed.history.filter(isValidClosedTrade)
        : [],
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
    };
  } catch {
    return {
      balance: INITIAL_BALANCE,
      activeTrades: [],
      marketClosedUntil: null,
      history: [],
      soundEnabled: true,
    };
  }
}

function PerimeterTimerBorder({
  progressPct,
  isActive,
}: {
  progressPct: number;
  isActive: boolean;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  useEffect(() => {
    const parent = hostRef.current?.parentElement;
    if (!parent) return;

    const update = () => {
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(parent);
    return () => ro.disconnect();
  }, []);

  const { w, h } = size;
  const clampedPct = Math.max(0, Math.min(100, progressPct));
  const strokeColor = clampedPct <= 30 ? '#EF4444' : '#22C55E';

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
    >
      {w > 4 && h > 4 && (
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="block">
          <rect
            x={1}
            y={1}
            width={w - 2}
            height={h - 2}
            rx={15}
            ry={15}
            fill="none"
            stroke="var(--k-progress-track)"
            strokeWidth={2}
          />
          {isActive && (
            <rect
              x={1}
              y={1}
              width={w - 2}
              height={h - 2}
              rx={15}
              ry={15}
              pathLength={100}
              fill="none"
              stroke={strokeColor}
              strokeWidth={2}
              strokeLinecap="round"
              strokeDasharray="100 100"
              strokeDashoffset={100 - clampedPct}
              style={{
                transition: 'stroke-dashoffset 0.45s linear, stroke 0.35s ease',
              }}
            />
          )}
        </svg>
      )}
    </div>
  );
}

export default function App({ initialRoute = 'landing' }: { initialRoute?: AppRoute }) {
  const navigate = useNavigate();
  const navigateTo = useCallback(
    (route: AppRoute) => {
      void navigate({ to: APP_ROUTE_PATHS[route] });
    },
    [navigate]
  );
  const navigateToTab = useCallback(
    (tab: MainNavTab) => {
      if (tab === 'trading' || tab === 'copy' || tab === 'referrals' || tab === 'coins' || tab === 'free_money' || tab === 'ranking' || tab === 'profile') {
        navigateTo(tab === 'free_money' ? 'free-money' : tab);
      }
    },
    [navigateTo]
  );
  const initialStored = useMemo(() => loadStoredState(), []);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [unauthView, setUnauthView] = useState<'landing' | 'auth'>(
    initialRoute === 'landing' ? 'landing' : 'auth'
  );
  const [authInitialMode, setAuthInitialMode] = useState<'register' | 'login'>(
    initialRoute === 'register' ? 'register' : 'login'
  );

  const [symbol, setSymbol] = useState<PairSymbol>('BTC/USDT');

  const [candles, setCandles] = useState<Candle[]>([]);
  const [isLoadingChart, setIsLoadingChart] = useState(true);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [priceTickDir, setPriceTickDir] = useState<'up' | 'down'>('up');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [countdown, setCountdown] = useState<string>(() =>
    formatCandleCountdown('5s')
  );

  // Real-time ticker stats from Binance
  const [tickers, setTickers] = useState<Partial<Record<PairSymbol, TickerInfo>>>({});
  const [realPrices, setRealPrices] = useState<Record<PairSymbol, number>>(() =>
    createInitialPairMap(0)
  );
  const [prices, setPrices] = useState<Record<PairSymbol, number>>(() =>
    createInitialPairMap(0)
  );

  // Account & binary trading state
  const [balance, setBalance] = useState<number>(initialStored.balance);
  const [activeTrades, setActiveTrades] = useState<BinaryTrade[]>(
    initialStored.activeTrades
  );
  const [marketClosedUntil, setMarketClosedUntil] = useState<number | null>(
    initialStored.marketClosedUntil
  );
  const [history, setHistory] = useState<ClosedBinaryTrade[]>(initialStored.history);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(
    initialStored.soundEnabled
  );

  const [amountInput, setAmountInput] = useState<string>('100');
  const [activePct, setActivePct] = useState<number | null>(null);
  const [expirationSec, setExpirationSec] = useState<ExpirationSeconds>(30);
  const [cornerToast, setCornerToast] = useState<{
    id: number;
    message: string;
    tone: 'error' | 'success';
  } | null>(null);
  const [winEffect, setWinEffect] = useState<{ id: number; amount: number } | null>(
    null
  );
  const [chartSettlementEffect, setChartSettlementEffect] =
    useState<ChartSettlementEffect | null>(null);

  const [sentimentBullPct, setSentimentBullPct] = useState<number>(50);

  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [theme, setTheme] = useState<AppTheme>(() => loadTheme());
  const settingsRef = useRef<HTMLDivElement | null>(null);

  const [adminConfig, setAdminConfig] = useState<AdminConfig>(() =>
    loadAdminConfig()
  );
  const [walletTransactions, setWalletTransactions] = useState<
    WalletTransaction[]
  >(() => loadWalletTransactions());
  const [houseLedger, setHouseLedger] = useState<ClosedBinaryTrade[]>(() =>
    loadHouseLedger(initialStored.history)
  );
  const housePnL = useMemo(
    () =>
      houseLedger.reduce(
        (acc, t) => Number((acc - t.profit).toFixed(2)),
        0
      ),
    [houseLedger]
  );
  const [isSecretPageOpen, setIsSecretPageOpen] = useState<boolean>(() =>
    initialRoute === 'admin'
  );
  const [activeNavTab, setActiveNavTab] = useState<MainNavTab>(() =>
    initialRoute === 'free-money' ? 'free_money' :
    initialRoute === 'copy' || initialRoute === 'referrals' || initialRoute === 'coins' || initialRoute === 'ranking' || initialRoute === 'profile' || initialRoute === 'trading'
      ? initialRoute
      : 'trading'
  );
  const [activeCopies, setActiveCopies] = useState<ActiveCopyPosition[]>(() =>
    loadActiveCopies()
  );
  const [referralState, setReferralState] = useState<{
    claimable: number;
    claimedTotal: number;
  }>({ claimable: 0, claimedTotal: 0 });
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [referralFriends, setReferralFriends] = useState<ReferralFriend[]>([]);
  const [isReferralLoading, setIsReferralLoading] = useState(false);
  const [isSavingReferralCode, setIsSavingReferralCode] = useState(false);
  const [leaderboardEntries, setLeaderboardEntries] = useState({
    ICEBUX: [],
    FAKEBUX: [],
  });
  const [isLeaderboardLoading, setIsLeaderboardLoading] = useState(false);
  const [userCommunities, setUserCommunities] = useState<CopyTrader[]>(() =>
    loadUserCommunities()
  );
  const [userProfile, setUserProfile] = useState<UserProfile>(() =>
    loadUserProfile()
  );
  const [gamecoinBalances, setGamecoinBalances] = useState<GamecoinBalances>(
    () => loadGamecoinBalances()
  );
  const initialFakeBux = useMemo(() => loadFakeBuxState(), []);
  const [fakeBuxBalance, setFakeBuxBalance] = useState<number>(
    initialFakeBux.balance
  );
  const [fakeBuxLastDay, setFakeBuxLastDay] = useState<string>(
    initialFakeBux.lastDailyClaimDay
  );
  const [activeTradingCurrency, setActiveTradingCurrency] =
    useState<TradingCurrency>(initialFakeBux.activeCurrency);
  const [isChatOpen, setIsChatOpen] = useState<boolean>(() => loadChatOpen());
  const balanceRef = useRef<number>(balance);
  balanceRef.current = balance;
  const activeCurrencyRef = useRef<TradingCurrency>(activeTradingCurrency);
  activeCurrencyRef.current = activeTradingCurrency;
  const [freeMoneyState, setFreeMoneyState] = useState<FreeMoneyState>(() =>
    loadFreeMoneyState()
  );
  const freeMoneyStateRef = useRef<FreeMoneyState>(freeMoneyState);
  freeMoneyStateRef.current = freeMoneyState;
  const [isCurrencyMenuOpen, setIsCurrencyMenuOpen] = useState<boolean>(false);
  const currencyMenuRef = useRef<HTMLDivElement | null>(null);
  const [isAutoModalOpen, setIsAutoModalOpen] = useState<boolean>(false);
  const [walletModalTab, setWalletModalTab] = useState<
    'deposit' | 'withdraw' | null
  >(null);
  const [autoTradeConfig, setAutoTradeConfig] = useState<AutoTradeConfig>(() =>
    loadAutoTradeConfig()
  );
  const [autoSession, setAutoSession] = useState<AutoTradeSessionState>(() => ({
    running: false,
    roundsCompleted: 0,
    wins: 0,
    losses: 0,
    ties: 0,
    sessionProfit: 0,
    nextStake: loadAutoTradeConfig().baseAmount,
    consecutiveWins: 0,
    consecutiveLosses: 0,
    nextDirection: 'CALL',
    stopReason: null,
  }));
  const autoTradeConfigRef = useRef<AutoTradeConfig>(autoTradeConfig);
  autoTradeConfigRef.current = autoTradeConfig;
  const autoSessionRef = useRef<AutoTradeSessionState>(autoSession);
  autoSessionRef.current = autoSession;
  const autoActiveTradeIdRef = useRef<string | null>(null);
  const autoNextReadyAtRef = useRef<number>(0);
  const autoCurrencyLockRef = useRef<TradingCurrency>('ICEBUX');
  const [selectedCardTrade, setSelectedCardTrade] =
    useState<ClosedBinaryTrade | null>(null);

  const showCornerToast = useCallback(
    (message: string, tone: 'error' | 'success' = 'error') => {
      setCornerToast({ id: Date.now() + Math.random(), message, tone });
    },
    []
  );

  const prevActivePriceRef = useRef<number>(0);
  const symbolRef = useRef<PairSymbol>(symbol);
  symbolRef.current = symbol;
  const candlesRef = useRef<Candle[]>(candles);
  candlesRef.current = candles;
  const activeTradesRef = useRef<BinaryTrade[]>(activeTrades);
  const secureOpeningRef = useRef(false);
  const settlingIdsRef = useRef<Set<string>>(new Set());
  const settlementRetryAtRef = useRef<Map<string, number>>(new Map());
  const settlementRetryDelayRef = useRef<Map<string, number>>(new Map());
  activeTradesRef.current = activeTrades;
  const marketClosedUntilRef = useRef<number | null>(marketClosedUntil);
  marketClosedUntilRef.current = marketClosedUntil;
  const realPricesRef = useRef<Record<PairSymbol, number>>(realPrices);
  realPricesRef.current = realPrices;

  const [marketOpenUntil, setMarketOpenUntil] = useState<number | null>(() => {
    if (initialStored.marketClosedUntil !== null) return null;
    const waitingTrade = initialStored.activeTrades.find(
      (t) => t.openedAt > Date.now()
    );
    return waitingTrade ? waitingTrade.openedAt : Date.now() + MARKET_OPEN_IDLE_MS;
  });
  const marketOpenUntilRef = useRef<number | null>(marketOpenUntil);
  marketOpenUntilRef.current = marketOpenUntil;

  const [isChartAnalyzed, setIsChartAnalyzed] = useState<boolean>(false);
  const [analysisEpoch, setAnalysisEpoch] = useState<number>(1);
  const isChartAnalyzedRef = useRef<boolean>(false);
  isChartAnalyzedRef.current = isChartAnalyzed;

  // Chart observation tracking for +5% analysis bonus and -10% random-click penalty
  const observationStartRef = useRef<number>(Date.now());
  const chartTelemetryRef = useRef<ChartAnalysisTelemetry>({
    focusedReads: 0,
    pannedOrZoomed: false,
    panZoomStartedAt: null,
    calmHoverMs: 0,
    isSweeping: false,
    isHoveringChart: false,
  });
  const buttonClickHistoryRef = useRef<ButtonClickSample[]>([]);
  const lastGotBonusRef = useRef<boolean>(false);
  const consecutiveUnanalyzedRef = useRef<number>(0);

  const resetObservationCycle = useCallback((now: number) => {
    observationStartRef.current = now;
    chartTelemetryRef.current = {
      focusedReads: 0,
      pannedOrZoomed: false,
      panZoomStartedAt: null,
      calmHoverMs: 0,
      isSweeping: false,
      isHoveringChart: false,
    };
    isChartAnalyzedRef.current = false;
    setIsChartAnalyzed(false);
    setAnalysisEpoch((prev) => prev + 1);
  }, []);

  const evaluateAnalysisProgress = useCallback(() => {
    if (isChartAnalyzedRef.current) return;
    const now = Date.now();
    const observedMs = Math.max(0, now - observationStartRef.current);
    const next = computeChartAnalysisState(observedMs, chartTelemetryRef.current);

    if (next.qualified) {
      isChartAnalyzedRef.current = true;
      setIsChartAnalyzed(true);
    }
  }, []);

  const handleChartAnalyzeProgress = useCallback(
    (telemetry: ChartAnalysisTelemetry) => {
      chartTelemetryRef.current = telemetry;
      evaluateAnalysisProgress();
    },
    [evaluateAnalysisProgress]
  );

  // Silent background check so analysis state still settles smoothly
  useEffect(() => {
    if (isChartAnalyzed || activeTrades.length > 0 || isLoadingChart) return;
    evaluateAnalysisProgress();
    const timer = window.setInterval(() => {
      evaluateAnalysisProgress();
    }, 250);
    return () => window.clearInterval(timer);
  }, [isChartAnalyzed, activeTrades.length, isLoadingChart, evaluateAnalysisProgress]);

  useEffect(() => {
    resetObservationCycle(Date.now());
  }, [symbol, resetObservationCycle]);

  // Close currency switcher popover on outside click / Escape
  useEffect(() => {
    if (!isCurrencyMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        currencyMenuRef.current &&
        !currencyMenuRef.current.contains(e.target as Node)
      ) {
        setIsCurrencyMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCurrencyMenuOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isCurrencyMenuOpen]);

  // Close settings popover on outside click / Escape
  useEffect(() => {
    if (!isSettingsOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setIsSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsSettingsOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isSettingsOpen]);

  // Auto-hide WIN payout effect next to balance
  useEffect(() => {
    if (!winEffect) return;
    const timer = window.setTimeout(() => {
      setWinEffect(null);
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [winEffect]);

  // Auto-hide bottom-left corner notification after a few seconds
  useEffect(() => {
    if (!cornerToast) return;
    const timer = window.setTimeout(() => {
      setCornerToast(null);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [cornerToast]);

  // Auto-hide on-chart +/- settlement effect
  useEffect(() => {
    if (!chartSettlementEffect) return;
    const timer = window.setTimeout(() => {
      setChartSettlementEffect(null);
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [chartSettlementEffect]);

  // Persist admin config & wallet transaction logs
  useEffect(() => {
    try {
      localStorage.setItem(ADMIN_CONFIG_KEY, JSON.stringify(adminConfig));
    } catch {
      // Ignore storage quota errors
    }
  }, [adminConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(WALLET_TX_KEY, JSON.stringify(walletTransactions));
    } catch {
      // Ignore storage quota errors
    }
  }, [walletTransactions]);

  useEffect(() => {
    try {
      localStorage.setItem(HOUSE_LEDGER_KEY, JSON.stringify(houseLedger));
    } catch {
      // Ignore storage quota errors
    }
  }, [houseLedger]);

  useEffect(() => {
    try {
      localStorage.setItem(COPY_TRADES_KEY, JSON.stringify(activeCopies));
    } catch {
      // Ignore storage quota errors
    }
  }, [activeCopies]);

  useEffect(() => {
    try {
      localStorage.setItem(USER_COMMUNITIES_KEY, JSON.stringify(userCommunities));
    } catch {
      // Ignore storage quota errors
    }
  }, [userCommunities]);

  useEffect(() => {
    try {
      localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(userProfile));
    } catch {
      // Ignore storage quota errors
    }
  }, [userProfile]);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_OPEN_KEY, isChatOpen ? '1' : '0');
    } catch {
      // Ignore storage quota errors
    }
  }, [isChatOpen]);

  useEffect(() => {
    if (!isAutoModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsAutoModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAutoModalOpen]);

  useEffect(() => {
    setSoundEffectsEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    if (!walletModalTab) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playSoundFx('modal_close');
        setWalletModalTab(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [walletModalTab]);

  useEffect(() => {
    try {
      localStorage.setItem(COINS_WALLET_KEY, JSON.stringify(gamecoinBalances));
    } catch {
      // Ignore storage quota errors
    }
  }, [gamecoinBalances]);

  useEffect(() => {
    try {
      localStorage.setItem(
        FAKEBUX_STORAGE_KEY,
        JSON.stringify({
          balance: fakeBuxBalance,
          lastDailyClaimDay: fakeBuxLastDay,
          activeCurrency: activeTradingCurrency,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [fakeBuxBalance, fakeBuxLastDay, activeTradingCurrency]);

  useEffect(() => {
    try {
      localStorage.setItem(
        FREE_MONEY_STORAGE_KEY,
        JSON.stringify(freeMoneyState)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [freeMoneyState]);

  useEffect(() => {
    if (
      activeTradingCurrency === 'FAKEBUX' &&
      (activeNavTab === 'copy' ||
        activeNavTab === 'coins' ||
        activeNavTab === 'free_money')
    ) {
      setActiveNavTab('trading');
    }
  }, [activeTradingCurrency, activeNavTab]);

  useEffect(() => {
    try {
      localStorage.setItem(
        AUTO_TRADE_CONFIG_KEY,
        JSON.stringify(autoTradeConfig)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [autoTradeConfig]);

  // Automatically grant +100 FakeBux on each new calendar day
  useEffect(() => {
    if (authUser) return;
    const today = getLocalDayKey(nowMs);
    if (today !== fakeBuxLastDay) {
      setFakeBuxLastDay(today);
      setFakeBuxBalance((prev) =>
        Number((prev + DAILY_FAKEBUX_GRANT).toFixed(2))
      );
      showCornerToast(
        `+${DAILY_FAKEBUX_GRANT} FakeBux diários adicionados para treino!`,
        'success'
      );
    }
  }, [nowMs, fakeBuxLastDay, showCornerToast]);

  useEffect(() => {
    const activeTheme: AppTheme =
      isSecretPageOpen || authUser !== null ? theme : 'dark';
    document.documentElement.setAttribute('data-theme', activeTheme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors
    }
  }, [theme, authUser, isSecretPageOpen]);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession()
      .then(({ data: sess }) => {
        const u = sess.session?.user;
        if (u) setAuthToken(sess.session.access_token);
        return u ? { user: toAuthUser(u) } : null;
      })
      .then((data) => {
        if (!active || !data?.user) return;
        const user = data.user;
        setAuthUser(user);
        setUserProfile((prev) => ({
          ...prev,
          email: user.email,
          robloxUsername: user.robloxUsername,
          username:
            prev.username === DEFAULT_USER_PROFILE.username
              ? user.robloxUsername
              : prev.username,
        }));
      })
      .catch(() => {
        // Ignore unauthenticated startup error
      })
      .finally(() => {
        if (active) setIsCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!authUser) return;
    let active = true;
    loadAccount({ data: {} }).then((snapshot) => {
      if (!active) return;
      setBalance(snapshot.icebux);
      setFakeBuxBalance(snapshot.fakebux);
      setHistory(snapshot.trades.filter((t) => t.status !== 'OPEN').map((t) => ({
        id: t.id, symbol: t.symbol, side: t.side, amount: t.amount,
        payoutRate: snapshot.payoutRate, entryPrice: t.entryPrice,
        exitPrice: t.exitPrice ?? t.entryPrice, profit: t.profit,
        status: t.status === 'GANHO' ? 'GANHO' : t.status === 'PERDA' ? 'PERDA' : 'EMPATE',
        durationSec: Math.max(1, Math.round((new Date(t.expiresAt).getTime() - new Date(t.openedAt).getTime()) / 1000)),
        openedAt: new Date(t.openedAt).getTime(), closedAt: t.closedAt ? new Date(t.closedAt).getTime() : Date.now(),
        currency: t.currency as TradingCurrency,
      })));
      setActiveTrades(snapshot.trades.filter((t) => t.status === 'OPEN').map((t) => ({
        id: t.id, symbol: t.symbol, side: t.side, amount: t.amount,
        payoutRate: snapshot.payoutRate, entryPrice: t.entryPrice,
        durationSec: Math.max(1, Math.round((new Date(t.expiresAt).getTime() - new Date(t.openedAt).getTime()) / 1000)),
        openedAt: new Date(t.openedAt).getTime(), expiresAt: new Date(t.expiresAt).getTime(),
        predeterminedOutcome: 'WIN', targetOffsetPct: 0, winProb: 0.5,
        bonusApplied: false, penaltyApplied: false, penaltyLevel: 0, penaltyPct: 0,
        revengeLevel: 0, revengePenaltyPct: 0, regimeApplied: false,
        currency: t.currency as TradingCurrency, entryCandleTime: Date.now(), isAuto: false,
      })));
    }).catch(() => showCornerToast('Não foi possível carregar sua conta no servidor.'));
    return () => { active = false; };
  }, [authUser, showCornerToast]);

  const refreshReferralDashboard = useCallback(async () => {
    if (!authUser) return;
    setIsReferralLoading(true);
    try {
      const snapshot = await loadReferralDashboard({ data: {} });
      setReferralCode(snapshot.referralCode);
      setReferralFriends(snapshot.friends.map((friend) => ({
        id: friend.id,
        username: friend.username,
        joinedAt: friend.joinedAt,
        volumeUsd: friend.volume,
        commissionEarned: friend.commission,
        status: friend.status,
      })));
      setReferralState({
        claimable: snapshot.claimable,
        claimedTotal: snapshot.claimedTotal,
      });
    } finally {
      setIsReferralLoading(false);
    }
  }, [authUser]);

  useEffect(() => {
    if (!authUser || activeNavTab !== 'referrals') return;
    let active = true;
    const refresh = async () => {
      try {
        const snapshot = await loadReferralDashboard({ data: {} });
        if (!active) return;
        setReferralCode(snapshot.referralCode);
        setReferralFriends(snapshot.friends.map((friend) => ({
          id: friend.id,
          username: friend.username,
          joinedAt: friend.joinedAt,
          volumeUsd: friend.volume,
          commissionEarned: friend.commission,
          status: friend.status,
        })));
        setReferralState({ claimable: snapshot.claimable, claimedTotal: snapshot.claimedTotal });
      } catch {
        if (active) showCornerToast('Não foi possível carregar seus referrals.');
      }
    };
    setIsReferralLoading(true);
    void refresh().finally(() => { if (active) setIsReferralLoading(false); });
    const timer = window.setInterval(() => { void refresh(); }, 20_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [authUser, activeNavTab, showCornerToast]);

  useEffect(() => {
    if (!authUser || activeNavTab !== 'ranking') return;
    let active = true;
    setIsLeaderboardLoading(true);
    Promise.all([
      loadPublicLeaderboard({ data: { currency: 'ICEBUX' } }),
      loadPublicLeaderboard({ data: { currency: 'FAKEBUX' } }),
    ]).then(([icebux, fakebux]) => {
      if (active) setLeaderboardEntries({ ICEBUX: icebux, FAKEBUX: fakebux });
    }).catch(() => {
      if (active) showCornerToast('Não foi possível carregar o ranking.');
    }).finally(() => {
      if (active) setIsLeaderboardLoading(false);
    });
    return () => { active = false; };
  }, [authUser, activeNavTab, showCornerToast]);

  const handleSaveReferralCode = useCallback(async (code: string) => {
    setIsSavingReferralCode(true);
    try {
      const result = await saveReferralCode({ data: { code } });
      if (!result.ok) {
        showCornerToast(result.error, 'error');
        return;
      }
      setReferralCode(result.code);
      playSoundFx('coin');
      showCornerToast('Seu código de referral foi criado.', 'success');
      await refreshReferralDashboard();
    } catch {
      showCornerToast('Não foi possível salvar o código de referral.', 'error');
    } finally {
      setIsSavingReferralCode(false);
    }
  }, [refreshReferralDashboard, showCornerToast]);

  const handleAuthenticated = useCallback((user: AuthUser, token: string) => {
    setAuthUser(user);
    setAuthToken(token);
    setUserProfile((prev) => ({
      ...prev,
      email: user.email,
      robloxUsername: user.robloxUsername,
      username:
        prev.username === DEFAULT_USER_PROFILE.username
          ? user.robloxUsername
          : prev.username,
    }));
    setActiveNavTab('trading');
    navigateTo('trading');
  }, [navigateTo]);

  const handleLogout = useCallback(async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      // Clear local session state regardless of network
    }
    setAuthUser(null);
    setAuthToken(null);
    setUnauthView('landing');
    setIsSettingsOpen(false);
    navigateTo('landing');
  }, [authToken, navigateTo]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Persist account state
  useEffect(() => {
    try {
      const state: StoredState = {
        balance,
        activeTrades,
        marketClosedUntil,
        history,
        soundEnabled,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [balance, activeTrades, marketClosedUntil, history, soundEnabled]);

  // Real-time Binance stream updates prices and the authenticated chart continuously.
  useEffect(() => {
    const unsubscribe = subscribeMarketStream((event) => {
      const livePrice = event.type === 'tick' ? event.price : event.candle.close;
      setRealPrices((prev) =>
        prev[event.pair] === livePrice ? prev : { ...prev, [event.pair]: livePrice }
      );
      setPrices((prev) =>
        event.pair !== symbolRef.current || prev[event.pair] === 0
          ? prev[event.pair] === livePrice
            ? prev
            : { ...prev, [event.pair]: livePrice }
          : prev
      );

      if (event.pair === symbolRef.current) {
        setSentimentBullPct(event.bullPct);
        if (authUser && event.type === 'tick') {
          setCandles((prev) =>
            applyLivePriceTick(prev, event.price, event.ts, event.qty)
          );
        }
      }
    });

    return unsubscribe;
  }, [authUser]);

  // Poll 24h exchange ticker stats (change24h, high24h, low24h) and fallback price sync
  useEffect(() => {
    let cancelled = false;

    const syncTickers = async () => {
      try {
        const nextTickers = await fetchRealTickers();
        if (cancelled) return;
        setTickers(nextTickers);
        setRealPrices((prev) => {
          const updated = { ...prev };
          ALL_PAIRS.forEach((pair) => {
            const real = nextTickers[pair]?.price;
            if (typeof real === 'number' && Number.isFinite(real) && real > 0) {
              updated[pair] = real;
            }
          });
          return updated;
        });
        setPrices((prev) => {
          const updated = { ...prev };
          ALL_PAIRS.forEach((pair) => {
            if (prev[pair] === 0) {
              const real = nextTickers[pair]?.price;
              if (typeof real === 'number' && Number.isFinite(real) && real > 0) {
                updated[pair] = real;
              }
            }
          });
          return updated;
        });
      } catch {
        // Keep live stream prices
      }
    };

    syncTickers();
    const id = window.setInterval(syncTickers, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  // Independent clock for market cycle, round timers, and live 5s candle countdown
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      if (
        activeTradesRef.current.length > 0 ||
        marketClosedUntilRef.current !== null ||
        marketOpenUntilRef.current !== null
      ) {
        setNowMs(now);
      }
      const closedUntil = marketClosedUntilRef.current;
      const isClosedNow = closedUntil !== null && now < closedUntil;
      const nextLabel = isClosedNow ? formatCandleCountdown('5s', now) : '';
      setCountdown((prev) => (prev === nextLabel ? prev : nextLabel));
    }, 200);
    return () => window.clearInterval(id);
  }, []);

  // Sync active pair price and tick direction whenever candles update
  useEffect(() => {
    const latestClose = candles[candles.length - 1]?.close;
    if (typeof latestClose === 'number' && Number.isFinite(latestClose) && latestClose > 0) {
      if (prevActivePriceRef.current > 0 && latestClose !== prevActivePriceRef.current) {
        setPriceTickDir(latestClose > prevActivePriceRef.current ? 'up' : 'down');
      }
      prevActivePriceRef.current = latestClose;
      setPrices((prev) =>
        prev[symbol] === latestClose ? prev : { ...prev, [symbol]: latestClose }
      );
    }
  }, [candles, symbol]);

  // Load real 15m history; guest/demo candles continue moving during open and closed windows.
  useEffect(() => {
    let cancelled = false;
    let tickTimer: number | null = null;

    setIsLoadingChart(true);
    setMarketError(null);
    // Never draw synthetic market data. A failed request must be visible.
    setCandles([]);
    prevActivePriceRef.current = 0;

    fetchRealKlines(symbol, '15m', 90)
      .then(({ candles: initial }) => {
        if (cancelled) return;

        initSymbolMarketBaseline(symbol, initial);
        setCandles(initial);
        setSentimentBullPct(computeCandleSentiment(initial));
        setIsLoadingChart(false);

        const latestClose = initial[initial.length - 1]?.close;
        if (typeof latestClose === 'number' && Number.isFinite(latestClose) && latestClose > 0) {
          setRealPrices((prev) => ({
            ...prev,
            [symbol]: prev[symbol] > 0 ? prev[symbol] : latestClose,
          }));
          setPrices((prev) => ({
            ...prev,
            [symbol]: prev[symbol] > 0 ? prev[symbol] : latestClose,
          }));
        }

        if (!authUser) {
          tickTimer = window.setInterval(() => {
            if (cancelled) return;
            const now = Date.now();
            const anchor = realPricesRef.current[symbol];
            const tradesOnSymbol = activeTradesRef.current.filter(
              (t) => t.symbol === symbol && now >= t.openedAt
            );
            setCandles((prev) =>
              stepRealAnchoredCandle(prev, symbol, anchor, tradesOnSymbol, now)
            );
          }, LIVE_TICK_MS);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('[market] chart load failed', err);
        setIsLoadingChart(false);
        setCandles([]);
        setMarketError('Falha ao carregar candles reais. Nenhum dado sintético foi exibido.');
        setSentimentBullPct(50);
      });

    return () => {
      cancelled = true;
      if (tickTimer !== null) {
        window.clearInterval(tickTimer);
      }
    };
  }, [symbol, authUser]);

  // Settle expired binary options strictly against the live chart price
  useEffect(() => {
    if (activeTrades.length === 0) return;

    const expired = activeTrades.filter((t) => nowMs >= t.expiresAt);
    if (expired.length === 0) return;

    if (authUser) {
      void Promise.all(expired.filter((trade) =>
        !settlingIdsRef.current.has(trade.id) &&
        (settlementRetryAtRef.current.get(trade.id) ?? 0) <= nowMs
      ).map(async (trade) => {
        settlingIdsRef.current.add(trade.id);
        try {
          const result = await settleRound({ data: { tradeId: trade.id } });
          if (!result.ok) {
            if (result.retry) {
              const delay = Math.min(
                10_000,
                (settlementRetryDelayRef.current.get(trade.id) ?? 250) * 2
              );
              settlementRetryDelayRef.current.set(trade.id, delay);
              settlementRetryAtRef.current.set(trade.id, Date.now() + delay);
            } else {
              settlementRetryAtRef.current.delete(trade.id);
              settlementRetryDelayRef.current.delete(trade.id);
              setActiveTrades((prev) => prev.filter((item) => item.id !== trade.id));
              showCornerToast(`A rodada não pôde ser confirmada: ${result.error}`, 'error');
              void loadAccount({ data: {} }).then((snapshot) => {
                setBalance(snapshot.icebux);
                setFakeBuxBalance(snapshot.fakebux);
                const recovered = snapshot.trades.find(
                  (item) => item.id === trade.id && item.status !== 'OPEN'
                );
                if (recovered) {
                  const closed: ClosedBinaryTrade = {
                    id: trade.id,
                    symbol: trade.symbol,
                    side: trade.side,
                    amount: trade.amount,
                    payoutRate: snapshot.payoutRate,
                    entryPrice: recovered.entryPrice,
                    exitPrice: recovered.exitPrice ?? recovered.entryPrice,
                    profit: recovered.profit,
                    status: recovered.status === 'GANHO' ? 'GANHO' : recovered.status === 'PERDA' ? 'PERDA' : 'EMPATE',
                    durationSec: trade.durationSec,
                    openedAt: trade.openedAt,
                    closedAt: recovered.closedAt ? new Date(recovered.closedAt).getTime() : Date.now(),
                    currency: trade.currency,
                  };
                  setHistory((prev) => [closed, ...prev.filter((item) => item.id !== closed.id)]);
                }
              }).catch(() => undefined);
            }
            return;
          }
          settlementRetryAtRef.current.delete(trade.id);
          settlementRetryDelayRef.current.delete(trade.id);
          const closed: ClosedBinaryTrade = {
            id: trade.id, symbol: trade.symbol, side: trade.side, amount: trade.amount,
            payoutRate: trade.payoutRate, entryPrice: trade.entryPrice, exitPrice: result.exitPrice,
            profit: result.profit, status: result.status, durationSec: trade.durationSec,
            openedAt: trade.openedAt, closedAt: Date.now(), currency: trade.currency,
          };
          setBalance(result.icebux); setFakeBuxBalance(result.fakebux);
          setActiveTrades((prev) => prev.filter((item) => item.id !== trade.id));
          setHistory((prev) => [closed, ...prev]);
          setChartSettlementEffect({ id: Date.now(), symbol: closed.symbol, profit: closed.profit,
            status: closed.status, price: closed.exitPrice, candleTime: candlesRef.current.at(-1)?.time ?? Date.now() });
          if (closed.profit > 0) setWinEffect({ id: Date.now(), amount: closed.profit });
        } catch {
          const delay = Math.min(
            10_000,
            (settlementRetryDelayRef.current.get(trade.id) ?? 250) * 2
          );
          settlementRetryDelayRef.current.set(trade.id, delay);
          settlementRetryAtRef.current.set(trade.id, Date.now() + delay);
        }
        finally { settlingIdsRef.current.delete(trade.id); }
      }));
      return;
    }

    const expiredIds = new Set(expired.map((t) => t.id));
    let icebuxCreditTotal = 0;
    let fakeBuxCreditTotal = 0;
    let icebuxWonProfit = 0;
    let fakeBuxWonProfit = 0;
    let anyWin = false;

    const settled: ClosedBinaryTrade[] = expired.map((trade) => {
      const decimals = PAIR_CONFIGS[trade.symbol].priceDecimals;
      const minStep = Number((10 ** -decimals).toFixed(decimals));
      const rawExit =
        prices[trade.symbol] || realPrices[trade.symbol] || trade.entryPrice;

      const isWin = trade.predeterminedOutcome === 'WIN';
      const wantsAbove =
        (trade.side === 'CALL' && isWin) || (trade.side === 'PUT' && !isWin);

      let exitPrice = rawExit;
      const fallbackNudgePct = Math.min(0.00012, trade.targetOffsetPct * 0.2);
      if (wantsAbove && exitPrice <= trade.entryPrice) {
        const nudge = Math.max(minStep, trade.entryPrice * fallbackNudgePct);
        exitPrice = Number((trade.entryPrice + nudge).toFixed(decimals));
      } else if (!wantsAbove && exitPrice >= trade.entryPrice) {
        const nudge = Math.max(minStep, trade.entryPrice * fallbackNudgePct);
        exitPrice = Number(
          Math.max(minStep, trade.entryPrice - nudge).toFixed(decimals)
        );
      }

      let status: ClosedBinaryTrade['status'] = 'PERDA';
      let profit = -trade.amount;
      const tradeCurrency: TradingCurrency = trade.currency ?? 'ICEBUX';

      if (isWin) {
        profit = Number((trade.amount * trade.payoutRate).toFixed(2));
        if (tradeCurrency === 'FAKEBUX') {
          fakeBuxCreditTotal += trade.amount + profit;
          fakeBuxWonProfit += profit;
        } else {
          icebuxCreditTotal += trade.amount + profit;
          icebuxWonProfit += profit;
        }
        status = 'GANHO';
        anyWin = true;
      }

      return {
        id: trade.id,
        symbol: trade.symbol,
        side: trade.side,
        amount: trade.amount,
        payoutRate: trade.payoutRate,
        entryPrice: trade.entryPrice,
        exitPrice,
        profit,
        status,
        durationSec: trade.durationSec,
        openedAt: trade.openedAt,
        closedAt: nowMs,
        currency: tradeCurrency,
      };
    });

    if (icebuxCreditTotal > 0) {
      setBalance((prev) => Number((prev + icebuxCreditTotal).toFixed(2)));
    }
    if (fakeBuxCreditTotal > 0) {
      setFakeBuxBalance((prev) =>
        Number((prev + fakeBuxCreditTotal).toFixed(2))
      );
    }
    const wonEffectAmount =
      activeTradingCurrency === 'FAKEBUX' ? fakeBuxWonProfit : icebuxWonProfit;
    if (wonEffectAmount > 0) {
      setWinEffect({
        id: nowMs,
        amount: Number(wonEffectAmount.toFixed(2)),
      });
    }

    const activeSettled = settled.find((s) => s.symbol === symbolRef.current);
    if (activeSettled && candlesRef.current.length > 0) {
      const currentLast = candlesRef.current[candlesRef.current.length - 1];
      if (currentLast && currentLast.close !== activeSettled.exitPrice) {
        setCandles((prev) => {
          if (prev.length === 0) return prev;
          const next = prev.slice();
          const tail = next[next.length - 1];
          next[next.length - 1] = {
            ...tail,
            high: Math.max(tail.high, activeSettled.exitPrice),
            low: Math.min(tail.low, activeSettled.exitPrice),
            close: activeSettled.exitPrice,
          };
          return next;
        });
      }
    }

    const latestBarTime =
      candlesRef.current[candlesRef.current.length - 1]?.time ?? nowMs;
    const primarySettled = activeSettled ?? settled[0];
    if (primarySettled) {
      setChartSettlementEffect({
        id: nowMs,
        symbol: primarySettled.symbol,
        profit: primarySettled.profit,
        status: primarySettled.status,
        price: primarySettled.exitPrice,
        candleTime: latestBarTime,
      });
    }

    const realSettled = settled.filter(
      (s) => (s.currency ?? 'ICEBUX') === 'ICEBUX'
    );
    const houseBatchDelta = realSettled.reduce((acc, s) => acc - s.profit, 0);
    const remainingTrades = activeTrades.filter((t) => !expiredIds.has(t.id));
    setActiveTrades(remainingTrades);
    setHistory((prev) => [...settled, ...prev]);
    if (realSettled.length > 0) {
      const nextLedger = [...realSettled, ...houseLedger];
      const nextHousePnL = Number((housePnL + houseBatchDelta).toFixed(2));
      setHouseLedger(nextLedger);
      setAdminConfig((prev) => {
        const nextCollected =
          prev.marketRegime === 'liquidity_collect'
            ? Number((prev.liquidityCollectedAmount + houseBatchDelta).toFixed(2))
            : prev.liquidityCollectedAmount;
        const adaptEvery = Math.max(
          1,
          Math.min(20, Math.round(prev.liquidityAdaptEveryRounds ?? 5))
        );
        const prevCounter = Math.max(0, Math.floor(prev.liquidityRoundCounter ?? 0));
        const nextCounter =
          prev.marketRegime === 'liquidity_collect'
            ? prevCounter + realSettled.length
            : prevCounter;
        const crossedCheckpoint =
          prev.marketRegime === 'liquidity_collect' &&
          (prev.liquidityLockedDeltaPct === null ||
            Math.floor(nextCounter / adaptEvery) >
              Math.floor(prevCounter / adaptEvery));

        const nextDraft: AdminConfig = {
          ...prev,
          houseCurrentLiquidity: Number(
            (prev.houseCurrentLiquidity + houseBatchDelta).toFixed(2)
          ),
          liquidityCollectedAmount: nextCollected,
          liquidityRoundCounter: nextCounter,
        };

        if (crossedCheckpoint) {
          const fresh = computeAdaptiveLiquidityStatus(
            nextDraft,
            nextHousePnL,
            nextLedger,
            { ignoreLocked: true }
          );
          nextDraft.liquidityLockedDeltaPct = fresh.situationalDeltaPct;
        }

        return nextDraft;
      });

      const realLossTotal = realSettled.reduce(
        (acc, s) => (s.status === 'PERDA' ? acc + s.amount : acc),
        0
      );
      if (realLossTotal > 0) {
        const lossOutcome = processFreeMoneyLoss(
          freeMoneyStateRef.current,
          realLossTotal,
          adminConfig.freeMoneyLossThreshold,
          adminConfig.freeMoneySpinChancePct
        );
        freeMoneyStateRef.current = lossOutcome.nextState;
        setFreeMoneyState(lossOutcome.nextState);
        if (lossOutcome.spinsAwarded > 0) {
          showCornerToast(
            `Free Money: você ganhou +${lossOutcome.spinsAwarded} ${
              lossOutcome.spinsAwarded === 1 ? 'giro grátis' : 'giros grátis'
            } no slot!`,
            'success'
          );
        } else if (lossOutcome.rafflesTriggered > 0) {
          showCornerToast(
            `Meta de ${adminConfig.freeMoneyLossThreshold.toLocaleString(
              'en-US'
            )} Robux perdidos atingida — sorteio de ${
              adminConfig.freeMoneySpinChancePct
            }% não premiado desta vez.`,
            'error'
          );
        }
      }
    }
    if (remainingTrades.length === 0) {
      setMarketClosedUntil(null);
      setMarketOpenUntil(nowMs + MARKET_OPEN_IDLE_MS);
    }

    const autoTradeId = autoActiveTradeIdRef.current;
    if (autoTradeId) {
      const autoSettled = settled.find((s) => s.id === autoTradeId);
      if (autoSettled) {
        autoActiveTradeIdRef.current = null;
        const cfg = autoTradeConfigRef.current;
        const prevSession = autoSessionRef.current;
        const nextRounds = prevSession.roundsCompleted + 1;
        const nextWins =
          prevSession.wins + (autoSettled.status === 'GANHO' ? 1 : 0);
        const nextLosses =
          prevSession.losses + (autoSettled.status === 'PERDA' ? 1 : 0);
        const nextTies =
          prevSession.ties + (autoSettled.status === 'EMPATE' ? 1 : 0);
        const nextProfit = Number(
          (prevSession.sessionProfit + autoSettled.profit).toFixed(2)
        );

        let nextConsecWins = prevSession.consecutiveWins;
        let nextConsecLosses = prevSession.consecutiveLosses;
        let nextStake = cfg.baseAmount;

        if (autoSettled.status === 'GANHO') {
          nextConsecWins += 1;
          nextConsecLosses = 0;
          if (cfg.onWinAction === 'soros') {
            if (nextConsecWins <= cfg.sorosMaxLevels) {
              nextStake = Number(
                (autoSettled.amount + autoSettled.profit).toFixed(2)
              );
            } else {
              nextConsecWins = 0;
              nextStake = cfg.baseAmount;
            }
          } else if (cfg.onWinAction === 'keep') {
            nextStake = autoSettled.amount;
          } else {
            nextStake = cfg.baseAmount;
          }
        } else if (autoSettled.status === 'PERDA') {
          nextConsecWins = 0;
          nextConsecLosses += 1;
          if (cfg.onLossAction === 'martingale') {
            if (nextConsecLosses <= cfg.martingaleMaxSteps) {
              nextStake = Number(
                (autoSettled.amount * cfg.martingaleMultiplier).toFixed(2)
              );
            } else {
              nextConsecLosses = 0;
              nextStake = cfg.baseAmount;
            }
          } else if (cfg.onLossAction === 'halve') {
            nextStake = Math.max(
              1,
              Number((autoSettled.amount * 0.5).toFixed(2))
            );
          } else {
            nextStake = cfg.baseAmount;
          }
        } else {
          nextStake = autoSettled.amount;
        }

        nextStake = Math.min(
          adminConfig.maxOrderAmount,
          Math.max(1, Number(nextStake.toFixed(2)))
        );

        let shouldStop = false;
        let stopReason: string | null = prevSession.stopReason;
        let stopTone: 'success' | 'error' = 'success';

        if (!cfg.unlimitedRounds && nextRounds >= cfg.maxRounds) {
          shouldStop = true;
          stopReason = `Ciclo de ${cfg.maxRounds} rodadas concluído.`;
          stopTone = 'success';
        } else if (cfg.stopGainEnabled && nextProfit >= cfg.stopGainAmount) {
          shouldStop = true;
          stopReason = `Stop Gain atingido (+${formatTradeCurrency(
            nextProfit,
            autoSettled.currency ?? 'ICEBUX'
          )}).`;
          stopTone = 'success';
        } else if (cfg.stopLossEnabled && nextProfit <= -cfg.stopLossAmount) {
          shouldStop = true;
          stopReason = `Stop Loss atingido (${formatTradeCurrency(
            nextProfit,
            autoSettled.currency ?? 'ICEBUX'
          )}).`;
          stopTone = 'error';
        }

        autoNextReadyAtRef.current =
          nowMs + Math.max(1, cfg.delayBetweenRoundsSec) * 1000;

        setAutoSession((prev) => ({
          ...prev,
          running: shouldStop ? false : prev.running,
          roundsCompleted: nextRounds,
          wins: nextWins,
          losses: nextLosses,
          ties: nextTies,
          sessionProfit: nextProfit,
          nextStake,
          consecutiveWins: nextConsecWins,
          consecutiveLosses: nextConsecLosses,
          stopReason: shouldStop ? stopReason : null,
        }));

        if (shouldStop && stopReason) {
          showCornerToast(stopReason, stopTone);
        }
      }
    }

    if (soundEnabled) {
      playSoundFx(anyWin ? 'win' : 'loss');
    }
  }, [
    nowMs,
    activeTrades,
    authUser,
    prices,
    realPrices,
    soundEnabled,
    activeTradingCurrency,
    adminConfig.maxOrderAmount,
    adminConfig.freeMoneyLossThreshold,
    adminConfig.freeMoneySpinChancePct,
    showCornerToast,
    loadAccount,
  ]);

  // Cycle between OPEN (15s entry window, candles paused) and CLOSED (candles moving, trading locked)
  useEffect(() => {
    if (
      marketClosedUntil === null &&
      marketOpenUntil !== null &&
      nowMs >= marketOpenUntil
    ) {
      setMarketOpenUntil(null);
      if (activeTrades.length > 0) {
        const maxExpiresAt = Math.max(...activeTrades.map((t) => t.expiresAt));
        setMarketClosedUntil(maxExpiresAt);
      } else {
        setMarketClosedUntil(nowMs + MARKET_COOLDOWN_MS);
      }
      return;
    }

    if (
      marketClosedUntil !== null &&
      nowMs >= marketClosedUntil &&
      activeTrades.length === 0
    ) {
      setMarketClosedUntil(null);
      setMarketOpenUntil(nowMs + MARKET_OPEN_IDLE_MS);
    }
  }, [nowMs, marketClosedUntil, marketOpenUntil, activeTrades]);

  const activePrice = prices[symbol];
  const activeTicker = tickers[symbol];

  const numericAmount = useMemo(() => {
    const parsed = Number(amountInput);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [amountInput]);

  const handleOpenBinaryTrade = useCallback(
    async (
      side: OrderSide,
      overrides?: {
        amountOverride?: number;
        expirationOverride?: ExpirationSeconds;
        isAuto?: boolean;
      }
    ): Promise<string | null> => {
      const now = Date.now();
      if (!overrides?.isAuto) {
        buttonClickHistoryRef.current = buttonClickHistoryRef.current
          .filter((c) => now - c.ts <= 15_000)
          .concat({ side, ts: now });
      }

      setCornerToast(null);

      if (authUser) {
        if (secureOpeningRef.current || activeTradesRef.current.length > 0) return null;
        const secureAmount = Number((overrides?.amountOverride ?? numericAmount).toFixed(2));
        const secureExpiration = overrides?.expirationOverride ?? expirationSec;
        if (secureAmount < 1) { showCornerToast('Valor mínimo para operar.'); return null; }
        secureOpeningRef.current = true;
        try {
          const result = await openRound({ data: {
            symbol, side, amount: secureAmount, currency: activeTradingCurrency,
            durationSec: secureExpiration,
          }});
          if (!result.ok) {
            if (typeof result.icebux === 'number') setBalance(result.icebux);
            if (typeof result.fakebux === 'number') setFakeBuxBalance(result.fakebux);
            showCornerToast(result.error);
            return null;
          }
          setBalance(result.icebux);
          setFakeBuxBalance(result.fakebux);
          const openedAt = Date.now();
          const trade: BinaryTrade = {
            id: result.tradeId, symbol, side, amount: secureAmount,
            payoutRate: result.payoutRate, entryPrice: result.entryPrice,
            durationSec: secureExpiration, openedAt, expiresAt: result.expiresAt,
            predeterminedOutcome: 'WIN', targetOffsetPct: 0, winProb: 0.5,
            bonusApplied: false, penaltyApplied: false, penaltyLevel: 0, penaltyPct: 0,
            revengeLevel: 0, revengePenaltyPct: 0, regimeApplied: false,
            currency: activeTradingCurrency, entryCandleTime: candlesRef.current.at(-1)?.time ?? openedAt,
            isAuto: Boolean(overrides?.isAuto),
          };
          setActiveTrades((prev) => [trade, ...prev]);
          setMarketOpenUntil(result.expiresAt);
          resetObservationCycle(openedAt);
          playSoundFx(side === 'CALL' ? 'trade_buy' : 'trade_sell');
          return result.tradeId;
        } catch { showCornerToast('Erro ao abrir a rodada no servidor.'); return null; }
        finally { secureOpeningRef.current = false; }
      }

      if (activeTradesRef.current.length > 0) {
        if (!overrides?.isAuto) {
          showCornerToast(
            'Já existe uma operação em andamento. Aguarde o encerramento.'
          );
        }
        return null;
      }

      const closedUntil = marketClosedUntilRef.current;
      if (closedUntil !== null && now < closedUntil) {
        if (!overrides?.isAuto) {
          showCornerToast(
            'Mercado fechado. Aguarde a abertura para abrir uma posição.'
          );
        }
        return null;
      }

      if (activePrice <= 0) {
        if (!overrides?.isAuto) {
          showCornerToast('Aguardando preço real de mercado.');
        }
        return null;
      }

      const effAmount = overrides?.amountOverride ?? numericAmount;
      const effExpiration = overrides?.expirationOverride ?? expirationSec;
      const currentWalletBalance =
        activeTradingCurrency === 'FAKEBUX' ? fakeBuxBalance : balance;

      if (effAmount < 1) {
        showCornerToast(
          activeTradingCurrency === 'FAKEBUX'
            ? 'Valor mínimo de F$ 1.00 para operar.'
            : 'Valor mínimo de 🧊 1.00 para operar.'
        );
        return null;
      }

      if (effAmount > adminConfig.maxOrderAmount) {
        showCornerToast(
          `Valor máximo por operação é de ${formatTradeCurrency(
            adminConfig.maxOrderAmount,
            activeTradingCurrency
          )}.`
        );
        return null;
      }

      if (effAmount > currentWalletBalance) {
        showCornerToast('Saldo insuficiente para este valor.');
        return null;
      }

      const safeAmount = Number(effAmount.toFixed(2));
      const observedMs = Math.max(0, now - observationStartRef.current);
      const isAutoOrder = Boolean(overrides?.isAuto);
      const {
        winProb,
        bonusApplied,
        penaltyApplied,
        penaltyLevel,
        penaltyPct,
        revengeLevel,
        revengePenaltyPct,
        analyzedChart,
        regimeApplied,
      } = calculateTradeWinChance(
        safeAmount,
        currentWalletBalance,
        history,
        observedMs,
        chartTelemetryRef.current,
        isChartAnalyzedRef.current,
        lastGotBonusRef.current,
        consecutiveUnanalyzedRef.current,
        buttonClickHistoryRef.current,
        now,
        adminConfig,
        housePnL,
        isAutoOrder
      );
      lastGotBonusRef.current = bonusApplied;
      consecutiveUnanalyzedRef.current = analyzedChart
        ? 0
        : consecutiveUnanalyzedRef.current + 1;
      if (analyzedChart) {
        buttonClickHistoryRef.current = [];
      }

      if (
        activeTradingCurrency === 'ICEBUX' &&
        isLiquidityTargetActive(adminConfig) &&
        isAmountInLiquidityRange(safeAmount, adminConfig) &&
        adminConfig.liquidityTriggerMode === 'cycle'
      ) {
        setAdminConfig((prev) => ({
          ...prev,
          liquidityCycleIndex:
            (prev.liquidityCycleIndex + 1) %
            Math.max(1, prev.liquidityCycleTotal),
        }));
      }

      const predeterminedOutcome: TradeOutcome =
        Math.random() < winProb ? 'WIN' : 'LOSS';
      const targetOffsetPct = pickTargetOffsetPct(effExpiration);
      const id = `${now}-${Math.random().toString(36).slice(2, 7)}`;
      const payoutRate = adminConfig.payoutPct / 100;

      const startAt =
        marketOpenUntilRef.current !== null && marketOpenUntilRef.current > now
          ? marketOpenUntilRef.current
          : now + MARKET_OPEN_IDLE_MS;

      setNowMs(now);
      if (activeTradingCurrency === 'FAKEBUX') {
        setFakeBuxBalance((prev) =>
          Math.max(0, Number((prev - safeAmount).toFixed(2)))
        );
      } else {
        setBalance((prev) => Math.max(0, Number((prev - safeAmount).toFixed(2))));
      }
      if (marketOpenUntilRef.current === null || marketOpenUntilRef.current <= now) {
        setMarketOpenUntil(startAt);
      }

      const entryCandleTime =
        candlesRef.current[candlesRef.current.length - 1]?.time ?? now;

      const newTrade: BinaryTrade = {
        id,
        symbol,
        side,
        amount: safeAmount,
        payoutRate,
        entryPrice: activePrice,
        durationSec: effExpiration,
        openedAt: startAt,
        expiresAt: startAt + effExpiration * 1000,
        predeterminedOutcome,
        targetOffsetPct,
        winProb,
        bonusApplied,
        penaltyApplied,
        penaltyLevel,
        penaltyPct,
        revengeLevel,
        revengePenaltyPct,
        regimeApplied,
        currency: activeTradingCurrency,
        entryCandleTime,
        isAuto: isAutoOrder,
      };
      setActiveTrades((prev) => [newTrade, ...prev]);
      resetObservationCycle(now);
      playSoundFx(side === 'CALL' ? 'trade_buy' : 'trade_sell');
      return id;
    },
    [
      activePrice,
      activeTradingCurrency,
      numericAmount,
      balance,
      fakeBuxBalance,
      history,
      symbol,
      expirationSec,
      adminConfig,
      housePnL,
      resetObservationCycle,
      showCornerToast,
      authUser,
    ]
  );

  const handleStopAutoTrade = useCallback(
    (reason?: string) => {
      autoActiveTradeIdRef.current = null;
      setAutoSession((prev) => ({
        ...prev,
        running: false,
        stopReason: reason ?? prev.stopReason,
      }));
      if (reason) {
        showCornerToast(reason, 'error');
      }
    },
    [showCornerToast]
  );

  const handleStartAutoTrade = useCallback(() => {
    const walletBal =
      activeTradingCurrency === 'FAKEBUX' ? fakeBuxBalance : balance;
    if (autoTradeConfig.baseAmount < 1) {
      showCornerToast('Defina um valor base mínimo de 1.00 para o automático.');
      return;
    }
    if (walletBal < autoTradeConfig.baseAmount) {
      showCornerToast('Saldo insuficiente para iniciar com esse valor base.');
      return;
    }
    autoCurrencyLockRef.current = activeTradingCurrency;
    autoNextReadyAtRef.current = Date.now();
    setAutoSession({
      running: true,
      roundsCompleted: 0,
      wins: 0,
      losses: 0,
      ties: 0,
      sessionProfit: 0,
      nextStake: autoTradeConfig.baseAmount,
      consecutiveWins: 0,
      consecutiveLosses: 0,
      nextDirection: 'CALL',
      stopReason: null,
    });
    setIsAutoModalOpen(false);
    showCornerToast('Operação automática iniciada.', 'success');
  }, [
    activeTradingCurrency,
    autoTradeConfig.baseAmount,
    balance,
    fakeBuxBalance,
    showCornerToast,
  ]);

  const handleResetAutoSession = useCallback(() => {
    autoActiveTradeIdRef.current = null;
    setAutoSession({
      running: false,
      roundsCompleted: 0,
      wins: 0,
      losses: 0,
      ties: 0,
      sessionProfit: 0,
      nextStake: autoTradeConfig.baseAmount,
      consecutiveWins: 0,
      consecutiveLosses: 0,
      nextDirection: 'CALL',
      stopReason: null,
    });
  }, [autoTradeConfig.baseAmount]);

  const handleResetPlatformAll = useCallback(
    (opts: { initialRobuxLiquidity: number; resetUserBalances: boolean }) => {
      const cleanLiquidity = Math.max(
        0,
        Number((Number(opts.initialRobuxLiquidity) || 0).toFixed(2))
      );
      setHouseLedger([]);
      setHistory([]);
      setActiveTrades([]);
      setMarketClosedUntil(null);
      setMarketOpenUntil(null);
      setWalletTransactions([]);
      setActiveCopies([]);
      setReferralState({ claimable: 0, claimedTotal: 0 });
      setChartSettlementEffect(null);
      setWinEffect(null);
      setFreeMoneyState(DEFAULT_FREE_MONEY_STATE);
      handleResetAutoSession();
      if (opts.resetUserBalances) {
        setBalance(0);
        setGamecoinBalances({ ROBUX: 0 });
      }
      setAdminConfig((prev) => ({
        ...prev,
        initialRobuxLiquidity: cleanLiquidity,
        liquidityCollectedAmount: 0,
        liquidityCycleIndex: 0,
        liquidityRoundCounter: 0,
        liquidityLockedDeltaPct: null,
      }));
      showCornerToast(
        `Plataforma zerada! Liquidez inicial em R$ ${cleanLiquidity.toLocaleString('en-US')}.`,
        'success'
      );
    },
    [handleResetAutoSession, showCornerToast]
  );

  // Execute next auto-trade round whenever market is OPEN and delay has elapsed
  useEffect(() => {
    if (!autoSession.running) return;
    if (activeTrades.length > 0) return;
    if (autoActiveTradeIdRef.current !== null) return;
    if (marketClosedUntil !== null && nowMs < marketClosedUntil) return;
    if (activePrice <= 0) return;
    if (nowMs < autoNextReadyAtRef.current) return;

    if (activeTradingCurrency !== autoCurrencyLockRef.current) {
      handleStopAutoTrade('Automático pausado ao trocar a moeda.');
      return;
    }

    const walletBal =
      activeTradingCurrency === 'FAKEBUX' ? fakeBuxBalance : balance;
    let stake = Math.min(adminConfig.maxOrderAmount, autoSession.nextStake);
    if (stake > walletBal) {
      if (autoTradeConfig.stopOnInsufficientBalance || walletBal < 1) {
        handleStopAutoTrade('Saldo insuficiente para a próxima entrada.');
        return;
      }
      stake = Math.floor(walletBal * 100) / 100;
    }

    const side: OrderSide =
      autoTradeConfig.directionMode === 'CALL'
        ? 'CALL'
        : autoTradeConfig.directionMode === 'PUT'
        ? 'PUT'
        : autoTradeConfig.directionMode === 'trend'
        ? sentimentBullPct >= 50
          ? 'CALL'
          : 'PUT'
        : autoTradeConfig.directionMode === 'random'
        ? Math.random() < 0.5
          ? 'CALL'
          : 'PUT'
        : autoSession.nextDirection;

    void handleOpenBinaryTrade(side, {
      amountOverride: stake,
      expirationOverride: autoTradeConfig.expirationSec,
      isAuto: true,
    }).then((createdId) => {
      if (createdId) {
        autoActiveTradeIdRef.current = createdId;
        if (autoTradeConfig.directionMode === 'alternate') {
          setAutoSession((prev) => ({
            ...prev,
            nextDirection: side === 'CALL' ? 'PUT' : 'CALL',
          }));
        }
      }
    });
  }, [
    autoSession.running,
    autoSession.nextStake,
    autoSession.nextDirection,
    autoTradeConfig,
    activeTrades.length,
    marketClosedUntil,
    nowMs,
    activePrice,
    activeTradingCurrency,
    balance,
    fakeBuxBalance,
    adminConfig.maxOrderAmount,
    sentimentBullPct,
    handleOpenBinaryTrade,
    handleStopAutoTrade,
  ]);

  const handleResetAccount = () => {
    const now = Date.now();
    setBalance(INITIAL_BALANCE);
    setActiveTrades([]);
    setMarketClosedUntil(null);
    setMarketOpenUntil(now + MARKET_OPEN_IDLE_MS);
    setHistory([]);
    setAmountInput('100');
    setActivePct(null);
    setCornerToast(null);
    setIsSettingsOpen(false);
    buttonClickHistoryRef.current = [];
    lastGotBonusRef.current = false;
    consecutiveUnanalyzedRef.current = 0;
    resetObservationCycle(now);
  };

  const handleClearHistory = () => {
    setHistory([]);
    setIsSettingsOpen(false);
  };

  const activeWalletBalance =
    activeTradingCurrency === 'FAKEBUX' ? fakeBuxBalance : balance;
  const maxAllocatable = Math.min(
    adminConfig.maxOrderAmount,
    Math.max(0, activeWalletBalance)
  );
  const currentMarginPct =
    activePct !== null
      ? activePct
      : maxAllocatable > 0
      ? Math.max(
          0,
          Math.min(100, Math.round((numericAmount / maxAllocatable) * 100))
        )
      : 0;

  const applyPercentage = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    setCornerToast(null);
    setActivePct(clamped);
    const amount = Math.max(
      0,
      Math.floor(maxAllocatable * (clamped / 100) * 100) / 100
    );
    setAmountInput(String(amount));
  };

  const handleScaleAmount = (factor: 0.5 | 2) => {
    setCornerToast(null);
    setActivePct(null);
    const base =
      numericAmount > 0 ? numericAmount : maxAllocatable >= 1 ? 1 : maxAllocatable;
    if (base <= 0) {
      setAmountInput('0');
      return;
    }
    const minAllowed = maxAllocatable >= 1 ? 1 : 0.01;
    const rawNext = Number((base * factor).toFixed(2));
    const capped =
      maxAllocatable > 0
        ? Math.min(maxAllocatable, Math.max(minAllowed, rawNext))
        : Math.max(1, rawNext);
    setAmountInput(String(Number(capped.toFixed(2))));
    playSoundFx('select', { stepIndex: factor === 2 ? 2 : 0 });
  };

  const handleDepositFunds = (
    amount: number,
    robuxUsername?: string,
    cryptoAsset?: string
  ) => {
    if (!cryptoAsset && amount < MIN_DEPOSIT_ROBUX) return;
    if (cryptoAsset) {
      setBalance((prev) => Number((prev + amount).toFixed(2)));
    } else {
      setGamecoinBalances((prev) => ({
        ...prev,
        ROBUX: Number((prev.ROBUX + amount).toFixed(2)),
      }));
    }
    const tx: WalletTransaction = {
      id: `dep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'DEPOSIT',
      amount,
      ...(robuxUsername ? { robuxUsername } : {}),
      ...(cryptoAsset ? { reason: `Crypto · ${cryptoAsset}` } : {}),
      status: 'APROVADO',
      createdAt: Date.now(),
    };
    setWalletTransactions((prev) => [tx, ...prev].slice(0, 100));
  };

  const handleConvertCoin = (
    from: CoinId,
    to: CoinId,
    amount: number
  ): { ok: boolean; message: string } => {
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, message: 'Informe um valor maior que zero.' };
    }
    if (from === to) {
      return { ok: false, message: 'Escolha moedas diferentes para converter.' };
    }
    const available =
      from === 'ICEBUX' ? balance : gamecoinBalances.ROBUX;
    if (amount > available + 1e-9) {
      return {
        ok: false,
        message: `Saldo insuficiente em ${COIN_MAP[from].name}.`,
      };
    }

    const converted = convertCoinAmount(amount, from, to);
    if (converted <= 0) {
      return {
        ok: false,
        message: 'Valor muito pequeno para conversão nesta moeda.',
      };
    }

    if (from === 'ICEBUX') {
      setBalance((prev) =>
        Math.max(0, Number((prev - amount).toFixed(2)))
      );
      setGamecoinBalances((prev) => ({
        ...prev,
        ROBUX: Number((prev.ROBUX + converted).toFixed(2)),
      }));
    } else {
      setGamecoinBalances((prev) => ({
        ...prev,
        ROBUX: Math.max(0, Number((prev.ROBUX - amount).toFixed(2))),
      }));
      setBalance((prev) => Number((prev + converted).toFixed(2)));
    }

    return {
      ok: true,
      message: `Convertido ${formatCoinAmount(amount, from)} ${COIN_MAP[from].symbol} em ${formatCoinAmount(converted, to)} ${COIN_MAP[to].symbol}.`,
    };
  };

  const handleWithdrawRobux = (
    amount: number,
    robuxUsername: string
  ): { ok: boolean; message: string } => {
    if (amount < MIN_WITHDRAWAL_ROBUX) {
      return {
        ok: false,
        message: `O saque mínimo é de ${MIN_WITHDRAWAL_ROBUX} R$ (🧊 ${MIN_WITHDRAWAL_ROBUX}).`,
      };
    }

    const totalWithdrawable = Number(
      (gamecoinBalances.ROBUX + balance).toFixed(2)
    );
    if (amount > totalWithdrawable) {
      return {
        ok: false,
        message: 'Saldo insuficiente para realizar este saque.',
      };
    }

    const matchedAuthorizedTier = adminConfig.withdrawalTiers.find(
      (tier) =>
        tier.authorized && amount >= tier.minAmount && amount <= tier.maxAmount
    );

    if (!matchedAuthorizedTier) {
      const blockedTx: WalletTransaction = {
        id: `wd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'WITHDRAW',
        amount,
        robuxUsername,
        status: 'BLOQUEADO',
        reason: 'Faixa de valor não autorizada para saque',
        createdAt: Date.now(),
      };
      setWalletTransactions((prev) => [blockedTx, ...prev].slice(0, 100));
      return {
        ok: false,
        message:
          'Saque não autorizado para esta faixa de valor no momento.',
      };
    }

    const fromRobux = Math.min(gamecoinBalances.ROBUX, amount);
    const fromIcebux = Number((amount - fromRobux).toFixed(2));
    if (fromRobux > 0) {
      setGamecoinBalances((prev) => ({
        ...prev,
        ROBUX: Math.max(0, Number((prev.ROBUX - fromRobux).toFixed(2))),
      }));
    }
    if (fromIcebux > 0) {
      setBalance((prev) =>
        Math.max(0, Number((prev - fromIcebux).toFixed(2)))
      );
    }

    const okTx: WalletTransaction = {
      id: `wd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'WITHDRAW',
      amount,
      robuxUsername,
      status: 'APROVADO',
      createdAt: Date.now(),
    };
    setWalletTransactions((prev) => [okTx, ...prev].slice(0, 100));
    return {
      ok: true,
      message: `Saque de R$ ${amount.toLocaleString('en-US')} solicitado para ${robuxUsername}.`,
    };
  };

  const handleWithdrawCrypto = (
    amount: number,
    asset: string,
    address: string
  ): { ok: boolean; message: string } => {
    if (amount < 10) {
      return {
        ok: false,
        message: 'O saque mínimo em crypto é de $10.',
      };
    }
    if (amount > balance) {
      return {
        ok: false,
        message: 'Saldo insuficiente em IceBux.',
      };
    }
    setBalance((prev) => Math.max(0, Number((prev - amount).toFixed(2))));
    const okTx: WalletTransaction = {
      id: `wd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'WITHDRAW',
      amount,
      status: 'APROVADO',
      reason: `${asset} · ${address.slice(0, 10)}...`,
      createdAt: Date.now(),
    };
    setWalletTransactions((prev) => [okTx, ...prev].slice(0, 100));
    return {
      ok: true,
      message: `Saque de $${amount.toLocaleString('en-US')} via ${asset} enviado.`,
    };
  };

  const handleStartCopy = (trader: CopyTrader, amount: number) => {
    setBalance((prev) => Number((prev - amount).toFixed(2)));
    setActiveCopies((prev) => {
      const existing = prev.find((c) => c.traderId === trader.id);
      if (existing) {
        return prev.map((c) =>
          c.traderId === trader.id
            ? {
                ...c,
                allocatedAmount: Number((c.allocatedAmount + amount).toFixed(2)),
              }
            : c
        );
      }
      const initialSimulatedGain = Number((amount * 0.042).toFixed(2));
      return [
        {
          traderId: trader.id,
          allocatedAmount: amount,
          startedAt: Date.now(),
          copyPnl: initialSimulatedGain,
        },
        ...prev,
      ];
    });
    playSoundFx('coin');
    showCornerToast(
      `Você entrou para copiar ${trader.ownerName} (${formatUsd(amount)}).`,
      'success'
    );
  };

  const handleStopCopy = (traderId: string) => {
    const pos = activeCopies.find((c) => c.traderId === traderId);
    if (!pos) return;
    const totalReturn = Number((pos.allocatedAmount + pos.copyPnl).toFixed(2));
    setBalance((prev) => Number((prev + totalReturn).toFixed(2)));
    setActiveCopies((prev) => prev.filter((c) => c.traderId !== traderId));
    playSoundFx('coin');
    showCornerToast(
      `Saída da comunidade · ${formatUsd(totalReturn)} devolvido ao saldo.`,
      'success'
    );
  };

  const handleClaimReferralRewards = async () => {
    if (referralState.claimable <= 0) return;
    const result = await claimReferralRewards({ data: {} });
    if (!result.ok) {
      showCornerToast(result.error, 'error');
      return;
    }
    if (result.amount <= 0) {
      showCornerToast('Nenhuma recompensa pendente para resgate.', 'error');
      await refreshReferralDashboard();
      return;
    }
    const snapshot = await loadAccount({ data: {} });
    setFakeBuxBalance(snapshot.fakebux);
    await refreshReferralDashboard();
    playSoundFx('coin');
    showCornerToast(
      `Recompensa de ${formatFakeBux(result.amount)} resgatada para o saldo FakeBux!`,
      'success'
    );
  };

  const handleStartFreeMoneySpin = useCallback((): FreeMoneySpinRecord | null => {
    const current = freeMoneyStateRef.current;
    if (current.freeSpins <= 0) return null;

    const record = rollFreeMoneySlotSpin(
      adminConfig.freeMoneyRewardRules,
      adminConfig.freeMoneyMaxPrize
    );
    const nextState: FreeMoneyState = {
      ...current,
      freeSpins: Math.max(0, current.freeSpins - 1),
      totalSpinsUsed: current.totalSpinsUsed + 1,
    };
    freeMoneyStateRef.current = nextState;
    setFreeMoneyState(nextState);
    return record;
  }, [adminConfig.freeMoneyMaxPrize, adminConfig.freeMoneyRewardRules]);

  const handleFinishFreeMoneySpin = useCallback(
    (record: FreeMoneySpinRecord) => {
      const current = freeMoneyStateRef.current;
      const nextState: FreeMoneyState = {
        ...current,
        totalPrizeWon: Number(
          (current.totalPrizeWon + record.prizeAwarded).toFixed(2)
        ),
        spinHistory: [record, ...current.spinHistory].slice(0, 40),
      };
      freeMoneyStateRef.current = nextState;
      setFreeMoneyState(nextState);

      if (record.prizeAwarded > 0) {
        setBalance((prev) =>
          Number((prev + record.prizeAwarded).toFixed(2))
        );
        setWinEffect({
          id: Date.now(),
          amount: record.prizeAwarded,
        });
        showCornerToast(
          `Free Money Slot: ${record.label} (+${formatUsd(record.prizeAwarded)})!`,
          'success'
        );
      }
    },
    [showCornerToast]
  );

  const handleGrantFreeSpins = useCallback(
    (count: number) => {
      const safeCount = Math.max(1, Math.round(count));
      setFreeMoneyState((prev) => {
        const next = { ...prev, freeSpins: prev.freeSpins + safeCount };
        freeMoneyStateRef.current = next;
        return next;
      });
      showCornerToast(
        `+${safeCount} ${
          safeCount === 1 ? 'giro grátis adicionado' : 'giros grátis adicionados'
        } para teste.`,
        'success'
      );
    },
    [showCornerToast]
  );

  const handleResetFreeMoney = useCallback(() => {
    freeMoneyStateRef.current = DEFAULT_FREE_MONEY_STATE;
    setFreeMoneyState(DEFAULT_FREE_MONEY_STATE);
    showCornerToast('Progresso do Free Money zerado.', 'success');
  }, [showCornerToast]);

  const handleToggleChatOpen = useCallback(() => {
    setIsChatOpen((prev) => !prev);
  }, []);

  const handleContributeRain = useCallback(
    (amount: number): boolean => {
      if (activeCurrencyRef.current !== 'ICEBUX') {
        showCornerToast(
          'Alterne para IceBux para contribuir na Rain Pool.',
          'error'
        );
        return false;
      }
      if (amount <= 0 || balanceRef.current < amount) {
        showCornerToast(
          'Saldo insuficiente de IceBux para contribuir.',
          'error'
        );
        return false;
      }
      setBalance((prev) =>
        Math.max(0, Number((prev - amount).toFixed(2)))
      );
      showCornerToast(
        `Você adicionou 🧊 ${amount} na Rain Pool!`,
        'success'
      );
      return true;
    },
    [showCornerToast]
  );

  const handleSwitchProfileCurrency = useCallback((next: TradingCurrency) => {
    setActiveTradingCurrency(next);
    setActivePct(null);
    if (next === 'FAKEBUX') {
      setWalletModalTab(null);
      setActiveNavTab((curr) =>
        curr === 'copy' || curr === 'coins' || curr === 'free_money'
          ? 'trading'
          : curr
      );
    }
  }, []);

  const allCommunities = useMemo(
    () => [...COPY_TRADERS, ...userCommunities],
    [userCommunities]
  );

  const handleCreateCommunity = (input: {
    name: string;
    strategy: string;
    bio: string;
    minCopyAmount: number;
    preferredPairs: PairSymbol[];
  }) => {
    const words = input.name.trim().split(/\s+/);
    const initials =
      words.length >= 2
        ? `${words[0][0]}${words[1][0]}`.toUpperCase()
        : input.name.slice(0, 2).toUpperCase();
    const created: CopyTrader = {
      id: `comm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      rank: allCommunities.length + 1,
      name: input.name,
      ownerName: input.name,
      handle: '@dono.krono',
      initials,
      accentHex: '#38BDF8',
      strategy: input.strategy,
      bio: input.bio,
      pnl30dUsd: 0,
      roi30dPct: 0,
      winRatePct: 0,
      copiers: 1,
      maxDrawdownPct: 0,
      trades30d: 0,
      avgDuration: '1m',
      minCopyAmount: input.minCopyAmount,
      preferredPairs: input.preferredPairs,
      pnl30dSeries: Array.from({ length: 30 }, () => 0),
      recentOps: [],
      isUserCreated: true,
    };
    setUserCommunities((prev) => [created, ...prev]);
    showCornerToast(`Comunidade "${input.name}" criada!`, 'success');
  };

  const payoutRate = adminConfig.payoutPct / 100;
  const estReturn = numericAmount * (1 + payoutRate);
  const hasActiveRound = activeTrades.length > 0;
  const activeRound = activeTrades[0] ?? null;
  const isMarketClosed = marketClosedUntil !== null && nowMs < marketClosedUntil;
  const marketClosedRemMs =
    isMarketClosed && marketClosedUntil !== null
      ? Math.max(0, marketClosedUntil - nowMs)
      : 0;
  const marketClosedRemSec = Math.ceil(marketClosedRemMs / 1000);
  const marketOpenRemMs =
    !isMarketClosed && marketOpenUntil !== null
      ? Math.max(0, marketOpenUntil - nowMs)
      : 0;
  const marketOpenRemSec = Math.ceil(marketOpenRemMs / 1000);
  const isQueuedRound = Boolean(activeRound && nowMs < activeRound.openedAt);
  const activeRoundRemSec = activeRound
    ? isQueuedRound
      ? marketClosedRemSec
      : Math.max(0, Math.ceil((activeRound.expiresAt - nowMs) / 1000))
    : 0;

  const activeRoundMetrics = useMemo(() => {
    if (isMarketClosed) {
      if (activeRound && !isQueuedRound) {
        const mark = prices[activeRound.symbol] || activeRound.entryPrice;
        const isWinning =
          activeRound.side === 'CALL'
            ? mark > activeRound.entryPrice
            : mark < activeRound.entryPrice;
        const isTie = mark === activeRound.entryPrice;
        const pnl = isWinning
          ? Number((activeRound.amount * activeRound.payoutRate).toFixed(2))
          : isTie
          ? 0
          : -activeRound.amount;
        const pnlState = isTie
          ? ('tie' as const)
          : isWinning
          ? ('win' as const)
          : ('loss' as const);
        const totalMs = Math.max(1000, activeRound.durationSec * 1000);
        const remMs = Math.max(0, activeRound.expiresAt - nowMs);
        const progressPct = Math.max(0, Math.min(100, (remMs / totalMs) * 100));

        return {
          mode: 'active' as const,
          isActive: true as const,
          hasOrder: true as const,
          showTimer: true as const,
          timerLabel: 'Segundos restantes' as const,
          marketStatus: 'Fechado' as const,
          marketSubLabel: `${activeRoundRemSec}s`,
          secondsLeft: activeRoundRemSec,
          progressPct,
          pnl,
          pnlState,
          amount: activeRound.amount,
          predictedProfit: Number((activeRound.amount * activeRound.payoutRate).toFixed(2)),
          predictedReturn: Number(
            (activeRound.amount * (1 + activeRound.payoutRate)).toFixed(2)
          ),
          side: activeRound.side,
          entryPrice: activeRound.entryPrice,
          symbol: activeRound.symbol,
        };
      }

      return {
        mode: 'closed' as const,
        isActive: false as const,
        hasOrder: false as const,
        showTimer: true as const,
        timerLabel: 'Mercado abre em' as const,
        marketStatus: 'Fechado' as const,
        marketSubLabel: `${marketClosedRemSec}s`,
        secondsLeft: marketClosedRemSec,
        progressPct: Math.max(
          0,
          Math.min(100, (marketClosedRemMs / MARKET_COOLDOWN_MS) * 100)
        ),
        pnl: 0,
        pnlState: 'idle' as const,
        amount: numericAmount,
        predictedProfit: Number((numericAmount * payoutRate).toFixed(2)),
        predictedReturn: Number(estReturn.toFixed(2)),
        side: null as OrderSide | null,
        entryPrice: 0,
        symbol,
      };
    }

    if (activeRound && isQueuedRound) {
      const waitRemMs = Math.max(0, activeRound.openedAt - nowMs);
      const waitRemSec = Math.ceil(waitRemMs / 1000);
      return {
        mode: 'waiting_start' as const,
        isActive: false as const,
        hasOrder: true as const,
        showTimer: true as const,
        timerLabel: 'Começa em' as const,
        marketStatus: 'Aberto' as const,
        marketSubLabel: `${waitRemSec}s`,
        secondsLeft: waitRemSec,
        progressPct: Math.max(
          0,
          Math.min(100, (waitRemMs / MARKET_OPEN_IDLE_MS) * 100)
        ),
        pnl: 0,
        pnlState: 'idle' as const,
        amount: activeRound.amount,
        predictedProfit: Number((activeRound.amount * activeRound.payoutRate).toFixed(2)),
        predictedReturn: Number(
          (activeRound.amount * (1 + activeRound.payoutRate)).toFixed(2)
        ),
        side: activeRound.side,
        entryPrice: activeRound.entryPrice,
        symbol: activeRound.symbol,
      };
    }

    const hasOpenTimer = marketOpenUntil !== null;
    return {
      mode: 'open_idle' as const,
      isActive: false as const,
      hasOrder: false as const,
      showTimer: hasOpenTimer,
      timerLabel: 'Mercado fecha em' as const,
      marketStatus: 'Aberto' as const,
      marketSubLabel: hasOpenTimer ? `${marketOpenRemSec}s` : 'Aberto',
      secondsLeft: marketOpenRemSec,
      progressPct: hasOpenTimer
        ? Math.max(0, Math.min(100, (marketOpenRemMs / MARKET_OPEN_IDLE_MS) * 100))
        : 100,
      pnl: 0,
      pnlState: 'idle' as const,
      amount: numericAmount,
      predictedProfit: Number((numericAmount * payoutRate).toFixed(2)),
      predictedReturn: Number(estReturn.toFixed(2)),
      side: null as OrderSide | null,
      entryPrice: 0,
      symbol,
    };
  }, [
    activeRound,
    activeRoundRemSec,
    estReturn,
    isMarketClosed,
    isQueuedRound,
    marketClosedRemMs,
    marketClosedRemSec,
    marketOpenRemMs,
    marketOpenRemSec,
    marketOpenUntil,
    nowMs,
    numericAmount,
    payoutRate,
    prices,
    symbol,
  ]);

  const winStreak = useMemo(() => {
    let streak = 0;
    for (const trade of history) {
      if ((trade.currency ?? 'ICEBUX') !== activeTradingCurrency) continue;
      if (trade.status === 'GANHO') streak += 1;
      else break;
    }
    return streak;
  }, [history, activeTradingCurrency]);

  const cornerNotification = (
    <AnimatePresence>
      {cornerToast && (
        <motion.div
          key={cornerToast.id}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, x: 16, y: 8 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          exit={{ opacity: 0, x: 16, y: 8 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className={`fixed bottom-5 left-5 z-50 w-[min(340px,calc(100vw-2.5rem))] overflow-hidden rounded-xl bg-[var(--k-surface)] shadow-2xl ring-1 ${
            cornerToast.tone === 'success'
              ? 'ring-[#22C55E]/40'
              : 'ring-[#EF4444]/40'
          }`}
        >
          <div className="flex items-start gap-2.5 px-3.5 py-3">
            {cornerToast.tone === 'success' ? (
              <FaCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#22C55E]" />
            ) : (
              <FaCircleExclamation className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#EF4444]" />
            )}
            <span className="flex-1 text-xs leading-relaxed text-white">
              {cornerToast.message}
            </span>
            <button
              type="button"
              onClick={() => setCornerToast(null)}
              aria-label="Fechar notificação"
              className="shrink-0 text-[var(--k-text-muted)] transition-colors hover:text-white cursor-pointer"
            >
              <FaXmark className="h-3.5 w-3.5" />
            </button>
          </div>
          <motion.div
            initial={{ scaleX: 1 }}
            animate={{ scaleX: 0 }}
            transition={{ duration: 3.5, ease: 'linear' }}
            style={{ transformOrigin: 'left' }}
            className={`h-[2px] w-full ${
              cornerToast.tone === 'success' ? 'bg-[#22C55E]' : 'bg-[#EF4444]'
            }`}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (isSecretPageOpen) {
    return (
      <>
        <AdminAccessGate
          onBack={() => {
            setIsSecretPageOpen(false);
            if (window.location.hash) {
              window.history.replaceState(
                null,
                '',
                window.location.pathname + window.location.search
              );
            }
          }}
        >
          <Suspense
            fallback={
              <div className="min-h-screen w-full bg-[var(--k-bg)]" aria-busy="true" />
            }
          >
            <SecretAdminPage
              config={adminConfig}
              transactions={walletTransactions}
              houseLedger={houseLedger}
              activeTradesCount={activeTrades.length}
              freeMoneyState={freeMoneyState}
              theme={theme}
              onToggleTheme={toggleTheme}
              onChangeConfig={setAdminConfig}
              onGrantFreeSpins={handleGrantFreeSpins}
              onResetFreeMoney={handleResetFreeMoney}
              onResetConfig={() =>
                setAdminConfig((prev) => ({
                  ...DEFAULT_ADMIN_CONFIG,
                  algorithmPresets: prev.algorithmPresets,
                  gamepasses: prev.gamepasses,
                  robloxAccounts: prev.robloxAccounts,
                  activeRobloxAccountId: prev.activeRobloxAccountId,
                }))
              }
              onResetLiquidityCollected={() =>
                setAdminConfig((prev) => ({
                  ...prev,
                  liquidityCollectedAmount: 0,
                  liquidityCycleIndex: 0,
                  liquidityRoundCounter: 0,
                  liquidityLockedDeltaPct: null,
                }))
              }
              onResetHouseLedger={() => setHouseLedger([])}
              onClearTransactions={() => setWalletTransactions([])}
              onResetPlatformAll={handleResetPlatformAll}
              onBack={() => {
                setIsSecretPageOpen(false);
                if (window.location.hash) {
                  window.history.replaceState(
                    null,
                    '',
                    window.location.pathname + window.location.search
                  );
                }
              }}
            />
          </Suspense>
        </AdminAccessGate>
        {cornerNotification}
      </>
    );
  }

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen w-full bg-[var(--k-bg)] text-[var(--k-text)] flex items-center justify-center">
        <span className="font-mono text-xs text-[var(--k-text-muted)]">
          Carregando...
        </span>
      </div>
    );
  }

  if (!authUser) {
    return (
      <>
        {unauthView === 'landing' ? (
          <LandingPage
            onOpenLogin={() => {
              setAuthInitialMode('login');
              setUnauthView('auth');
              navigateTo('login');
            }}
            onOpenRegister={() => {
              setAuthInitialMode('register');
              setUnauthView('auth');
              navigateTo('register');
            }}
          />
        ) : (
          <AuthPage
            key={authInitialMode}
            initialMode={authInitialMode}
            onBack={() => {
              setUnauthView('landing');
              navigateTo('landing');
            }}
            onAuthenticated={handleAuthenticated}
          />
        )}
        {cornerNotification}
      </>
    );
  }

  const profileInitials =
    userProfile.username
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'KR';

  return (
    <div className="min-h-screen w-full bg-[var(--k-bg)] text-[var(--k-text)] flex">
      <div className="flex min-w-0 flex-1 flex-col items-center">
      {/* Top Bar: Logo + Navigation Tabs (Left) | Test Indicator | Deposit + Balance + Profile + Settings (Right) */}
      <header className="flex w-full flex-wrap items-center justify-between gap-3 px-5 pt-3.5 pb-1">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setActiveNavTab('trading');
              navigateToTab('trading');
            }}
            aria-label="IceOption Início"
            className="inline-flex items-center transition-opacity hover:opacity-85 cursor-pointer"
          >
            <KronoLogo />
          </button>

          <nav
            aria-label="Navegação principal"
            className="flex flex-wrap items-center gap-0.5 rounded-xl bg-[var(--k-surface)] p-1"
          >
            {(
              [
                {
                  id: 'trading',
                  label: 'Trading',
                  icon: (cls: string) => <FaChartLine className={cls} />,
                },
                ...(activeTradingCurrency === 'ICEBUX'
                  ? [
                      {
                        id: 'copy' as const,
                        label:
                          activeCopies.length > 0
                            ? `Copy Trade (${activeCopies.length})`
                            : 'Copy Trade',
                        icon: (cls: string) => <FaUsers className={cls} />,
                      },
                    ]
                  : []),
                {
                  id: 'referrals',
                  label: 'Referrals',
                  icon: (cls: string) => <AffiliateSolidIcon className={cls} />,
                },
                ...(activeTradingCurrency === 'ICEBUX'
                  ? [
                      {
                        id: 'coins' as const,
                        label:
                          gamecoinBalances.ROBUX > 0
                            ? `Coins (R$ ${gamecoinBalances.ROBUX.toLocaleString('en-US')})`
                            : 'Coins',
                        icon: (cls: string) => <FaCoins className={cls} />,
                      },
                      {
                        id: 'free_money' as const,
                        label: 'Free Money',
                        badge: freeMoneyState.freeSpins > 0 ? freeMoneyState.freeSpins : undefined,
                        icon: (cls: string) => <FaGift className={cls} />,
                      },
                    ]
                  : []),
                {
                  id: 'ranking',
                  label: 'Ranking',
                  icon: (cls: string) => <FaTrophy className={cls} />,
                },
              ] satisfies Array<{
                id: MainNavTab;
                label: string;
                badge?: number;
                icon: (cls: string) => React.ReactNode;
              }>
            ).map((tab) => {
              const active = activeNavTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (activeNavTab !== tab.id) {
                      playSoundFx('nav');
                    }
                    setActiveNavTab(tab.id);
                    navigateToTab(tab.id);
                  }}
                  className={`group relative inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'text-white font-semibold'
                      : 'text-[var(--k-text-sec)] hover:bg-[var(--k-hover)] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="header-nav-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-[var(--k-accent-blue)] shadow-sm"
                    />
                  )}
                  {tab.icon(
                    `relative z-10 h-3.5 w-3.5 shrink-0 transition-colors ${
                      active
                        ? 'text-white'
                        : 'text-[var(--k-text-muted)] group-hover:text-white'
                    }`
                  )}
                  <span className="relative z-10">{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span className="relative z-10 rounded-md bg-[#16A34A] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white tabular-nums">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {chartSettlementEffect && (
          <div
            aria-label="Resultado da rodada"
            className="rounded-lg bg-[var(--k-surface)] px-3 py-1 font-mono text-[11px] font-semibold tabular-nums"
          >
            {chartSettlementEffect && (
              <span
                className={
                  chartSettlementEffect.status === 'GANHO'
                    ? 'text-[#22C55E]'
                    : chartSettlementEffect.status === 'PERDA'
                    ? 'text-[#EF4444]'
                    : 'text-[var(--k-text-sec)]'
                }
              >
                FINALIZADO:{' '}
                {chartSettlementEffect.status === 'GANHO'
                  ? 'WIN'
                  : chartSettlementEffect.status === 'PERDA'
                  ? 'LOSS'
                  : 'EMPATE'}
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-2.5">
          {activeTradingCurrency === 'ICEBUX' && (
            <button
              type="button"
              onClick={() => {
                playSoundFx('modal_open');
                setWalletModalTab('deposit');
              }}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold text-white transition-all active:scale-[0.97] cursor-pointer ${
                walletModalTab !== null
                  ? 'bg-[var(--k-accent-green-hover)] shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)]'
                  : 'bg-[var(--k-accent-green)] shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] hover:bg-[var(--k-accent-green-hover)]'
              }`}
            >
              <FaWallet className="h-3.5 w-3.5 shrink-0" />
              <span>Depositar</span>
            </button>
          )}

          <div ref={currencyMenuRef} className="relative flex items-center gap-2">
            <AnimatePresence>
              {winEffect && (
                <motion.span
                  key={winEffect.id}
                  initial={{ opacity: 0, y: 6, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.95 }}
                  transition={{ duration: 0.28, ease: 'easeOut' }}
                  className="font-mono text-sm font-semibold tabular-nums text-[#22C55E]"
                >
                  +{formatTradeCurrency(winEffect.amount, activeTradingCurrency)}
                </motion.span>
              )}
            </AnimatePresence>

            <div className="flex items-center rounded-lg bg-[var(--k-surface)] transition-colors hover:bg-[var(--k-hover)]">
              <button
                type="button"
                onClick={() => {
                  setIsCurrencyMenuOpen((v) => {
                    const next = !v;
                    if (next) playSoundFx('dropdown');
                    return next;
                  });
                }}
                aria-label="Selecionar moeda da conta"
                aria-expanded={isCurrencyMenuOpen}
                className={`flex h-8 items-center gap-2 px-3 font-mono text-sm font-semibold tabular-nums select-none transition-colors duration-200 cursor-pointer ${
                  winEffect
                    ? 'text-[#22C55E]'
                    : activeTradingCurrency === 'FAKEBUX'
                    ? 'text-[#FBBF24]'
                    : 'text-white'
                }`}
              >
                <span>
                  {formatTradeCurrency(
                    activeWalletBalance,
                    activeTradingCurrency
                  )}
                </span>
                <FaChevronDown
                  className={`h-3 w-3 text-[var(--k-text-muted)] transition-transform duration-150 ${
                    isCurrencyMenuOpen ? 'rotate-180 text-white' : ''
                  }`}
                />
              </button>
            </div>

            <AnimatePresence>
              {isCurrencyMenuOpen && (
                <motion.div
                  role="dialog"
                  aria-label="Escolher modo da conta"
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.14, ease: 'easeOut' }}
                  style={{ transformOrigin: 'top right' }}
                  className="absolute right-0 top-full z-40 mt-1.5 w-68 rounded-xl bg-[var(--k-surface)] p-2 shadow-2xl ring-1 ring-[var(--k-border)]"
                >
                  <div className="px-2 pb-1.5 text-[11px] font-medium text-[var(--k-text-muted)]">
                    Modo da conta
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (activeTradingCurrency !== 'ICEBUX') {
                        playSoundFx('pair_switch');
                      }
                      setActiveTradingCurrency('ICEBUX');
                      setActivePct(null);
                      setIsCurrencyMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      activeTradingCurrency === 'ICEBUX'
                        ? 'bg-[var(--k-accent-blue)] text-white'
                        : 'hover:bg-[var(--k-hover)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                        <span>🧊</span>
                        <span>IceBux</span>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold tabular-nums text-white shrink-0">
                      {formatUsd(balance)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (activeTradingCurrency !== 'FAKEBUX') {
                        playSoundFx('pair_switch');
                      }
                      setActiveTradingCurrency('FAKEBUX');
                      setActivePct(null);
                      setWalletModalTab(null);
                      if (
                        activeNavTab === 'copy' ||
                        activeNavTab === 'coins' ||
                        activeNavTab === 'free_money'
                      ) {
                        setActiveNavTab('trading');
                        navigateToTab('trading');
                      }
                      setIsCurrencyMenuOpen(false);
                    }}
                    className={`mt-1.5 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      activeTradingCurrency === 'FAKEBUX'
                        ? 'bg-[#F59E0B]/20 ring-1 ring-[#FBBF24]/50'
                        : 'hover:bg-[var(--k-hover)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FBBF24]">
                        <span className="font-mono text-[11px] font-bold">F$</span>
                        <span>FakeBux</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-[var(--k-text-muted)]">
                        +{DAILY_FAKEBUX_GRANT}/dia grátis
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#FBBF24] shrink-0">
                      {formatFakeBux(fakeBuxBalance)}
                    </span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={() => {
              if (activeNavTab !== 'profile') playSoundFx('nav');
              setActiveNavTab('profile');
              navigateToTab('profile');
            }}
            aria-label="Meu Perfil"
            className={`flex h-8 items-center gap-2 rounded-lg px-2.5 transition-all active:scale-[0.98] cursor-pointer ${
              activeNavTab === 'profile'
                ? 'bg-[var(--k-accent-blue)] text-white'
                : 'bg-[var(--k-surface)] text-[var(--k-text-soft)] hover:bg-[var(--k-hover)] hover:text-white'
            }`}
          >
            <span className="max-w-[110px] truncate text-xs font-medium">
              {userProfile.username}
            </span>
            <span
              style={{ backgroundColor: userProfile.avatarColor }}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-bold text-white"
            >
              {profileInitials}
            </span>
          </button>

          <div ref={settingsRef} className="relative">
            <button
              type="button"
              onClick={() =>
                setIsSettingsOpen((v) => {
                  const next = !v;
                  if (next) playSoundFx('dropdown');
                  return next;
                })
              }
              aria-label="Configurações"
              aria-expanded={isSettingsOpen}
              title="Configurações"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--k-surface)] text-[var(--k-text-sec)] transition-all hover:bg-[var(--k-hover)] hover:text-white active:scale-95 cursor-pointer"
            >
              <FaGear className="h-3.5 w-3.5" />
            </button>

            <AnimatePresence>
              {isSettingsOpen && (
                <motion.div
                  role="dialog"
                  aria-label="Configurações da plataforma"
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.14, ease: 'easeOut' }}
                  style={{ transformOrigin: 'top right' }}
                  className="absolute right-0 top-full z-40 mt-1.5 w-60 rounded-xl bg-[var(--k-surface)] p-2 shadow-2xl ring-1 ring-[var(--k-border)]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      playSoundFx(theme === 'dark' ? 'toggle_on' : 'toggle_off');
                      toggleTheme();
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs text-[var(--k-text-soft)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      {theme === 'dark' ? (
                        <FaMoon className="h-3.5 w-3.5 text-white" />
                      ) : (
                        <FaSun className="h-3.5 w-3.5 text-white" />
                      )}
                      <span>Tema</span>
                    </span>
                    <span className="font-mono text-[11px] text-[var(--k-text-muted)]">
                      {theme === 'dark' ? 'Escuro' : 'Claro'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next = !soundEnabled;
                      setSoundEnabled(next);
                      playSoundFx(next ? 'toggle_on' : 'toggle_off', {
                        force: true,
                      });
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs text-[var(--k-text-soft)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      {soundEnabled ? (
                        <FaVolumeHigh className="h-3.5 w-3.5 text-white" />
                      ) : (
                        <FaVolumeXmark className="h-3.5 w-3.5 text-[var(--k-text-muted)]" />
                      )}
                      <span>Som</span>
                    </span>
                    <span className="font-mono text-[11px] text-[var(--k-text-muted)]">
                      {soundEnabled ? 'Ativo' : 'Mudo'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playSoundFx('filter');
                      handleClearHistory();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[var(--k-text-soft)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
                  >
                    <FaTrash className="h-3.5 w-3.5 text-[var(--k-text-muted)]" />
                    <span>Limpar histórico</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playSoundFx('coin');
                      handleResetAccount();
                    }}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg bg-[var(--k-recessed)] px-2.5 py-2 text-xs text-[var(--k-text-soft)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
                  >
                    <FaRotateRight className="h-3.5 w-3.5 text-[var(--k-text-muted)]" />
                    <span>Resetar saldo (🧊 10,000)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playSoundFx('modal_close');
                      handleLogout();
                    }}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[#EF4444] transition-colors hover:bg-[#DC2626]/15 cursor-pointer"
                  >
                    <FaRightFromBracket className="h-3.5 w-3.5" />
                    <span>Sair da conta</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeNavTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.14, ease: 'easeOut' }}
          className="flex w-full flex-1 flex-col"
        >
      {activeNavTab === 'copy' && activeTradingCurrency === 'ICEBUX' ? (
        <CopyTradePage
          communities={allCommunities}
          balance={balance}
          maxOrderAmount={adminConfig.maxOrderAmount}
          activeCopies={activeCopies}
          theme={theme}
          onStartCopy={handleStartCopy}
          onStopCopy={handleStopCopy}
          onCreateCommunity={handleCreateCommunity}
          onNotify={showCornerToast}
        />
      ) : activeNavTab === 'referrals' ? (
        <ReferralsPage
          referralCode={referralCode}
          friends={referralFriends}
          claimableAmount={referralState.claimable}
          totalClaimedAmount={referralState.claimedTotal}
          isLoading={isReferralLoading}
          isSavingCode={isSavingReferralCode}
          onSaveReferralCode={handleSaveReferralCode}
          onClaimRewards={handleClaimReferralRewards}
          onNotify={showCornerToast}
        />
      ) : activeNavTab === 'coins' && activeTradingCurrency === 'ICEBUX' ? (
        <CoinsPage
          icebuxBalance={balance}
          gamecoinBalances={gamecoinBalances}
          onConvert={handleConvertCoin}
          onOpenDeposit={() => {
            playSoundFx('modal_open');
            setWalletModalTab('deposit');
          }}
          onNotify={showCornerToast}
        />
      ) : activeNavTab === 'free_money' && activeTradingCurrency === 'ICEBUX' ? (
        <FreeMoneyPage
          state={freeMoneyState}
          lossThreshold={adminConfig.freeMoneyLossThreshold}
          spinChancePct={adminConfig.freeMoneySpinChancePct}
          maxPrize={adminConfig.freeMoneyMaxPrize}
          rewardRules={adminConfig.freeMoneyRewardRules}
          soundEnabled={soundEnabled}
          onStartSpin={handleStartFreeMoneySpin}
          onFinishSpin={handleFinishFreeMoneySpin}
          onNotify={showCornerToast}
        />
      ) : activeNavTab === 'ranking' ? (
        <RankingPage
          entries={leaderboardEntries[activeTradingCurrency]}
          currentUserId={authUser.id}
          isLoading={isLeaderboardLoading}
          accountCurrency={activeTradingCurrency}
        />
      ) : activeNavTab === 'profile' ? (
        <ProfilePage
          profile={userProfile}
          balance={balance}
          activeCurrency={activeTradingCurrency}
          history={history}
          transactions={walletTransactions}
          rewardsClaimed={Number(
            (freeMoneyState.totalPrizeWon + referralState.claimedTotal).toFixed(2)
          )}
          activeCopiesCount={activeCopies.length}
          onSaveProfile={setUserProfile}
          onSwitchCurrency={handleSwitchProfileCurrency}
          onOpenWallet={() => {
            playSoundFx('modal_open');
            setWalletModalTab('deposit');
          }}
          onBackToTrading={() => {
            setActiveNavTab('trading');
            navigateToTab('trading');
          }}
          onLogout={handleLogout}
          onNotify={showCornerToast}
        />
      ) : (
      <main className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col gap-4 px-4 pb-8 pt-2 sm:px-6">
        {/* 1. Centered Chart Frame + External Sentiment Bar + Side Round Cards */}
        <div className="mx-auto flex w-full items-start justify-center gap-3.5">
          {/* Left Side Column: PnL (only when active) + Previsto box */}
          <div className="hidden xl:flex xl:w-[180px] xl:shrink-0 xl:flex-col xl:gap-3">
            <aside
              aria-label="PnL atual e previsto na rodada"
              className="flex flex-col gap-3 rounded-2xl bg-[var(--k-surface)] p-4"
            >
              {activeRoundMetrics.isActive && (
                <div className="rounded-xl bg-[var(--k-recessed)] p-3">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[var(--k-text-muted)]">
                    <span>PnL atual</span>
                    {activeRoundMetrics.amount > 0 && (
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          activeRoundMetrics.pnlState === 'win'
                            ? 'text-[#22C55E]'
                            : activeRoundMetrics.pnlState === 'loss'
                            ? 'text-[#EF4444]'
                            : 'text-[var(--k-text-sec)]'
                        }`}
                      >
                        {activeRoundMetrics.pnl > 0 ? '+' : ''}
                        {((activeRoundMetrics.pnl / activeRoundMetrics.amount) * 100).toFixed(1)}%
                      </span>
                    )}
                  </div>
                  <div
                    className={`mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums ${
                      activeRoundMetrics.pnlState === 'win'
                        ? 'text-[#22C55E]'
                        : activeRoundMetrics.pnlState === 'loss'
                        ? 'text-[#EF4444]'
                        : 'text-[var(--k-text-soft)]'
                    }`}
                  >
                    {`${activeRoundMetrics.pnl > 0 ? '+' : ''}${formatTradeCurrency(
                      activeRoundMetrics.pnl,
                      activeRound?.currency ?? activeTradingCurrency
                    )}`}
                  </div>
                </div>
              )}

              <div className="px-1">
                <div className="text-[11px] font-medium text-[var(--k-text-muted)]">
                  Previsto
                </div>
                <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#22C55E]">
                  +
                  {formatTradeCurrency(
                    activeRoundMetrics.predictedProfit,
                    activeRound?.currency ?? activeTradingCurrency
                  )}
                </div>
              </div>
            </aside>
          </div>

          <div className="flex min-w-0 flex-1 max-w-[880px] items-stretch gap-3">
            <SentimentBar bullPct={sentimentBullPct} />

            <section className="min-w-0 flex-1 overflow-hidden rounded-2xl bg-transparent">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-transparent px-1 py-2 sm:px-2">
              <div className="flex items-center gap-3">
                <CoinSelector
                  symbol={symbol}
                  prices={prices}
                  tickers={tickers}
                  onSelect={setSymbol}
                />

                <span
                  className={`font-mono text-lg font-semibold tabular-nums ${
                    activePrice <= 0
                      ? 'text-[var(--k-text-muted)]'
                      : priceTickDir === 'up'
                      ? 'text-[#22C55E]'
                      : 'text-[#EF4444]'
                  }`}
                >
                  {activePrice > 0 ? `$${formatPrice(activePrice, symbol)}` : '---'}
                </span>

                {activeTicker && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      activeTicker.change24h >= 0
                        ? 'text-[#22C55E]'
                        : 'text-[#EF4444]'
                    }`}
                  >
                    {activeTicker.change24h >= 0 ? '+' : ''}
                    {activeTicker.change24h.toFixed(2)}%
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {winStreak >= 2 && (
                  <span
                    title={`Sequência ${winStreak}x`}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#16A34A]/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#4ADE80] tabular-nums"
                  >
                    <FaFire className="h-3.5 w-3.5 text-[#22C55E]" />
                    <span>{winStreak}x</span>
                  </span>
                )}
                <span className="font-mono text-[11px] text-[var(--k-text-muted)]">
                  15m · 5s
                </span>
              </div>
            </div>

            <div className="relative bg-transparent">
              {isLoadingChart && candles.length === 0 && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--k-overlay)] text-xs text-[var(--k-text-sec)]">
                  Carregando gráfico da moeda...
                </div>
              )}
              {marketError && candles.length === 0 && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--k-overlay-strong)] px-4 text-center text-xs text-[#EF4444]">
                  {marketError}
                </div>
              )}
              <TradingChart
                candles={candles}
                symbol={symbol}
                activeTrades={activeTrades}
                countdown={countdown}
                settlementEffect={chartSettlementEffect}
                theme={theme}
                analysisEpoch={analysisEpoch}
                onChartAnalyzeProgress={handleChartAnalyzeProgress}
              />
            </div>
          </section>
          </div>

          {/* Right Side Card (next to chart): Always populated horizontal status/timer + Price / Entry */}
          <aside
            aria-label="Tempo e preço da operação"
            className="hidden xl:flex xl:w-[192px] xl:shrink-0 xl:items-center xl:justify-between xl:gap-3 relative rounded-2xl bg-[var(--k-surface)] px-4 py-3 whitespace-nowrap"
          >
            <PerimeterTimerBorder
              progressPct={activeRoundMetrics.progressPct}
              isActive={activeRoundMetrics.showTimer}
            />

            {activeRoundMetrics.showTimer ? (
              <span
                className={`relative z-10 font-mono text-2xl font-semibold tracking-tight tabular-nums ${
                  activeRoundMetrics.progressPct <= 30
                    ? 'text-[#EF4444]'
                    : 'text-[#22C55E]'
                }`}
              >
                {activeRoundMetrics.secondsLeft}s
              </span>
            ) : (
              <span className="relative z-10 inline-flex items-center gap-1.5 text-xs font-semibold text-[#22C55E]">
                <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
                <span>{activeRoundMetrics.marketStatus}</span>
              </span>
            )}

            <div className="relative z-10 text-right font-mono tabular-nums">
              <div className="font-sans text-[10px] font-medium text-[var(--k-text-muted)]">
                {activeRoundMetrics.hasOrder && activeRoundMetrics.entryPrice > 0
                  ? 'Entrada'
                  : 'Preço'}
              </div>
              <div className="text-xs font-semibold text-white">
                {activeRoundMetrics.hasOrder && activeRoundMetrics.entryPrice > 0
                  ? `$${formatPrice(activeRoundMetrics.entryPrice, activeRoundMetrics.symbol)}`
                  : activePrice > 0
                  ? `$${formatPrice(activePrice, symbol)}`
                  : '---'}
              </div>
            </div>
          </aside>
        </div>

        {/* Compact Responsive Round Strip (< 1280px screens) */}
        <div
          aria-label="Resumo da rodada"
          className={`mx-auto grid w-full max-w-[880px] gap-2 rounded-2xl bg-[var(--k-surface)] p-2 xl:hidden ${
            activeRoundMetrics.isActive ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          <div className="relative rounded-xl bg-[var(--k-recessed)] px-3 py-2">
            <PerimeterTimerBorder
              progressPct={activeRoundMetrics.progressPct}
              isActive={activeRoundMetrics.showTimer}
            />
            <div className="relative z-10 flex items-center justify-between gap-1 text-[11px] text-[var(--k-text-muted)]">
              <span>{activeRoundMetrics.timerLabel}</span>
              {activeRoundMetrics.hasOrder && activeRoundMetrics.entryPrice > 0 && (
                <span className="font-mono text-[10px] font-medium text-[var(--k-text-soft)] tabular-nums">
                  ${formatPrice(activeRoundMetrics.entryPrice, activeRoundMetrics.symbol)}
                </span>
              )}
            </div>
            <div
              className={`relative z-10 mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                activeRoundMetrics.progressPct <= 30
                  ? 'text-[#EF4444]'
                  : 'text-[#22C55E]'
              }`}
            >
              {activeRoundMetrics.showTimer
                ? `${activeRoundMetrics.secondsLeft}s`
                : 'Aberto'}
            </div>
          </div>

          {activeRoundMetrics.isActive && (
            <div className="rounded-xl bg-[var(--k-recessed)] px-3 py-2">
              <div className="flex items-center justify-between text-[11px] text-[var(--k-text-muted)]">
                <span>PnL atual</span>
                {activeRoundMetrics.amount > 0 && (
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      activeRoundMetrics.pnlState === 'win'
                        ? 'text-[#22C55E]'
                        : activeRoundMetrics.pnlState === 'loss'
                        ? 'text-[#EF4444]'
                        : 'text-[var(--k-text-soft)]'
                    }`}
                  >
                    {activeRoundMetrics.pnl > 0 ? '+' : ''}
                    {((activeRoundMetrics.pnl / activeRoundMetrics.amount) * 100).toFixed(1)}%
                  </span>
                )}
              </div>
              <div
                className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                  activeRoundMetrics.pnlState === 'win'
                    ? 'text-[#22C55E]'
                    : activeRoundMetrics.pnlState === 'loss'
                    ? 'text-[#EF4444]'
                    : 'text-[var(--k-text-soft)]'
                }`}
              >
                {`${activeRoundMetrics.pnl > 0 ? '+' : ''}${formatTradeCurrency(
                  activeRoundMetrics.pnl,
                  activeRound?.currency ?? activeTradingCurrency
                )}`}
              </div>
            </div>
          )}

          <div className="rounded-xl bg-[var(--k-recessed)] px-3 py-2">
            <div className="text-[11px] text-[var(--k-text-muted)]">Previsto</div>
            <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#22C55E]">
              +
              {formatTradeCurrency(
                activeRoundMetrics.predictedProfit,
                activeRound?.currency ?? activeTradingCurrency
              )}
            </div>
          </div>
        </div>

        {/* 2. Centered Binary Execution Controls Directly Below Chart */}
        <section
          aria-label="Previsão direcional"
          className="mx-auto flex w-full max-w-[560px] flex-col gap-2.5"
        >
          <div className="flex justify-end">
            <div
              role="group"
              aria-label="Modo de operação"
              className="inline-flex items-center gap-0.5 rounded-xl bg-[var(--k-surface)] p-1"
            >
              <button
                type="button"
                aria-pressed={!isAutoModalOpen}
                onClick={() => setIsAutoModalOpen(false)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  !isAutoModalOpen
                    ? 'bg-[var(--k-accent-blue)] text-white font-semibold'
                    : 'text-[var(--k-text-sec)] hover:bg-[var(--k-hover)] hover:text-white'
                }`}
              >
                <FaSliders className="h-3 w-3 shrink-0" />
                <span>Manual</span>
              </button>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={isAutoModalOpen}
                onClick={() => {
                  playSoundFx('modal_open');
                  setIsAutoModalOpen(true);
                }}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  isAutoModalOpen
                    ? 'bg-[var(--k-accent-blue)] text-white font-semibold'
                    : autoSession.running
                    ? 'bg-[#16A34A]/20 text-[#4ADE80] font-semibold hover:bg-[#16A34A]/30'
                    : 'text-[var(--k-text-sec)] hover:bg-[var(--k-hover)] hover:text-white'
                }`}
              >
                <FaRobot className="h-3.5 w-3.5 shrink-0" />
                <span>Automático</span>
                {autoSession.running && (
                  <span className="font-mono text-[11px] tabular-nums text-[#4ADE80]">
                    · {autoSession.roundsCompleted}
                    {autoTradeConfig.unlimitedRounds
                      ? ''
                      : `/${autoTradeConfig.maxRounds}`}
                  </span>
                )}
              </button>
            </div>
          </div>

          <>
            {/* Valor da Operação + Expiração */}
              <div className="rounded-2xl bg-[var(--k-surface)] p-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-center">
                  <div className="sm:col-span-6">
                    <div className="flex items-center rounded-xl bg-[var(--k-recessed)] focus-within:ring-1 focus-within:ring-[var(--k-accent-blue)] transition-shadow">
                      <span
                        className={`pl-3 text-sm select-none ${
                          activeTradingCurrency === 'FAKEBUX'
                            ? 'font-mono font-bold text-[#FBBF24]'
                            : ''
                        }`}
                      >
                        {activeTradingCurrency === 'FAKEBUX' ? 'F$' : '🧊'}
                      </span>
                      <input
                        id="amount-input"
                        type="number"
                        min={0}
                        max={adminConfig.maxOrderAmount}
                        step="any"
                        value={amountInput}
                        onChange={(e) => {
                          setCornerToast(null);
                          setActivePct(null);
                          setAmountInput(e.target.value);
                        }}
                        placeholder="0.00"
                        aria-label={
                          activeTradingCurrency === 'FAKEBUX'
                            ? 'Valor da operação em FakeBux'
                            : 'Valor da operação em IceBux'
                        }
                        className="min-w-0 flex-1 bg-transparent px-2 py-2.5 font-mono text-base font-medium tabular-nums text-white outline-none placeholder:text-[var(--k-text-dim)]"
                      />
                      <div className="flex shrink-0 items-center gap-1 pr-1.5">
                        <button
                          type="button"
                          onClick={() => handleScaleAmount(0.5)}
                          title="Dividir valor pela metade (1/2)"
                          className="rounded-md bg-[var(--k-surface)] px-2 py-1 font-mono text-[11px] font-semibold text-[var(--k-text-sec)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
                        >
                          1/2
                        </button>
                        <button
                          type="button"
                          onClick={() => handleScaleAmount(2)}
                          title="Dobrar valor (2x)"
                          className="rounded-md bg-[var(--k-surface)] px-2 py-1 font-mono text-[11px] font-semibold text-[var(--k-text-sec)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
                        >
                          2x
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="sm:col-span-6">
                    <div
                      role="group"
                      aria-label="Tempo de expiração"
                      className="grid grid-cols-5 gap-1 rounded-xl bg-[var(--k-recessed)] p-1"
                    >
                      {EXPIRATIONS.map((exp, expIdx) => {
                        const selected = exp.value === expirationSec;
                        return (
                          <button
                            key={exp.value}
                            type="button"
                            onClick={() => {
                              if (exp.value !== expirationSec) {
                                playSoundFx('select', { stepIndex: expIdx });
                              }
                              setExpirationSec(exp.value);
                            }}
                            className={`min-h-[36px] rounded-lg font-mono text-xs tabular-nums transition-all active:scale-[0.96] cursor-pointer ${
                              selected
                                ? 'bg-[var(--k-accent-blue)] text-white font-semibold shadow-sm'
                                : 'text-[var(--k-text-sec)] hover:bg-[var(--k-hover)] hover:text-white'
                            }`}
                          >
                            {exp.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <MarginDragBar
                  percent={currentMarginPct}
                  maxAllocatable={maxAllocatable}
                  onChangePercent={applyPercentage}
                />

                {autoSession.running && (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[var(--k-recessed)] px-3 py-2 font-mono text-xs tabular-nums">
                    <span className="text-[#4ADE80]">
                      Automático em execução · {autoSession.roundsCompleted}
                      {autoTradeConfig.unlimitedRounds
                        ? ''
                        : `/${autoTradeConfig.maxRounds}`}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleStopAutoTrade('Automático pausado pelo usuário.')
                      }
                      className="rounded-lg bg-[#DC2626]/20 px-2.5 py-1 text-[11px] font-semibold text-[#EF4444] transition-colors hover:bg-[#DC2626] hover:text-white cursor-pointer"
                    >
                      Parar
                    </button>
                  </div>
                )}
              </div>

              {/* BUY (Call) & SELL (Put) Buttons — enabled ONLY while market is OPEN */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  aria-disabled={activePrice <= 0 || hasActiveRound || isMarketClosed}
                  onClick={() => handleOpenBinaryTrade('CALL')}
                  className={`flex min-h-[52px] items-center justify-center gap-2.5 rounded-xl bg-[var(--k-accent-green)] px-5 py-3 text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] ${
                    activePrice <= 0 || hasActiveRound || isMarketClosed
                      ? 'cursor-not-allowed opacity-40'
                      : 'cursor-pointer hover:bg-[var(--k-accent-green-hover)] hover:brightness-105 active:scale-[0.98]'
                  }`}
                >
                  <FaArrowTrendUp className="h-4 w-4 shrink-0" />
                  <span className="text-sm font-semibold tracking-wider whitespace-nowrap">
                    BUY
                  </span>
                </button>

                <button
                  type="button"
                  aria-disabled={activePrice <= 0 || hasActiveRound || isMarketClosed}
                  onClick={() => handleOpenBinaryTrade('PUT')}
                  className={`flex min-h-[52px] items-center justify-center gap-2.5 rounded-xl bg-[#DC2626] px-5 py-3 text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444] ${
                    activePrice <= 0 || hasActiveRound || isMarketClosed
                      ? 'cursor-not-allowed opacity-40'
                      : 'cursor-pointer hover:bg-[#EF4444] hover:brightness-105 active:scale-[0.98]'
                  }`}
                >
                  <FaArrowTrendDown className="h-4 w-4 shrink-0" />
                  <span className="text-sm font-semibold tracking-wider whitespace-nowrap">
                    SELL
                  </span>
                </button>
              </div>
          </>
        </section>

        {/* 3. Active Binary Trades & History */}
        <div className="mx-auto w-full max-w-[880px]">
          <BinaryLedger
            activeTrades={activeTrades}
            history={history}
            prices={prices}
            nowMs={nowMs}
            onOpenTradeCard={setSelectedCardTrade}
          />
        </div>
      </main>
      )}
        </motion.div>
      </AnimatePresence>

      <TradeCardModal
        trade={selectedCardTrade}
        profile={userProfile}
        theme={theme}
        onClose={() => setSelectedCardTrade(null)}
        onNotify={showCornerToast}
      />

      <AnimatePresence>
        {isAutoModalOpen && (
          <motion.div
            key="auto-trade-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Configuração da operação automática"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setIsAutoModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--k-backdrop)] p-4 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[560px] max-h-[90vh] overflow-y-auto rounded-2xl bg-[var(--k-surface)] p-5 shadow-2xl"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--k-accent-blue)]/15 text-[var(--k-accent-blue)]">
                    <FaRobot className="h-4 w-4" />
                  </span>
                  <h2 className="text-sm font-semibold text-white">
                    Operação Automática
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => setIsAutoModalOpen(false)}
                  aria-label="Fechar popup automático"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--k-recessed)] text-[var(--k-text-sec)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
                >
                  <FaXmark className="h-4 w-4" />
                </button>
              </div>

              <AutoTradePanel
                config={autoTradeConfig}
                session={autoSession}
                currency={activeTradingCurrency}
                walletBalance={activeWalletBalance}
                maxOrderAmount={adminConfig.maxOrderAmount}
                sentimentBullPct={sentimentBullPct}
                onChangeConfig={setAutoTradeConfig}
                onStart={handleStartAutoTrade}
                onStop={handleStopAutoTrade}
                onResetSession={handleResetAutoSession}
                embedded
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {walletModalTab && (
          <motion.div
            key="wallet-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Carteira"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              playSoundFx('modal_close');
              setWalletModalTab(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--k-backdrop)] p-4 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[520px] max-h-[90vh] overflow-y-auto rounded-2xl bg-[var(--k-surface)] p-5 shadow-2xl sm:p-6"
            >
              <WalletPage
                initialTab={walletModalTab}
                balance={Number((balance + gamecoinBalances.ROBUX).toFixed(2))}
                robuxBalance={gamecoinBalances.ROBUX}
                icebuxBalance={balance}
                withdrawalTiers={adminConfig.withdrawalTiers}
                gamepasses={adminConfig.gamepasses}
                robuxAccounts={adminConfig.robuxAccounts}
                activeRobuxAccountId={adminConfig.activeRobuxAccountId}
                defaultRobuxUser={userProfile.robloxUsername}
                onTabChange={(next) => setWalletModalTab(next)}
                onClose={() => {
                  playSoundFx('modal_close');
                  setWalletModalTab(null);
                }}
                onDeposit={handleDepositFunds}
                onWithdraw={handleWithdrawRobux}
                onCryptoWithdraw={handleWithdrawCrypto}
                onNotify={showCornerToast}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {cornerNotification}
      </div>

      <ChatSidebar
        isOpen={isChatOpen}
        onToggleOpen={handleToggleChatOpen}
        profile={userProfile}
        history={history}
        activeCurrency={activeTradingCurrency}
        onContributeRain={handleContributeRain}
        onNotify={showCornerToast}
      />
    </div>
  );
}
