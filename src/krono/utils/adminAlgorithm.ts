// @ts-nocheck
import type {
  AdminConfig,
  AlgorithmPreset,
  AlgorithmPresetValues,
  ClosedBinaryTrade,
} from '../types/trading';

export const FIXED_BEAR_DAY_PENALTY_PCT = 16;
export const FIXED_BULL_DAY_BONUS_PCT = 18;
export const LIQUIDITY_COLLECT_PENALTY_PCT = 30;
export const DEFAULT_REVENGE_BASE_PENALTY_PCT = 6;

// Classic 3-of-5 cycle pattern
const CLASSIC_3_OF_5_SLOTS = [true, true, false, true, false];

const REVENGE_MEMORY_MS = 30 * 60 * 1000;
const RAPID_REVENGE_GAP_MS = 25 * 1000;

export function clampPct(val: number, min = 5, max = 95): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function normalizeWinProbability(percent: number): number {
  return clampPct(percent, 5, 95) / 100;
}

export function isAmountInLiquidityRange(
  amount: number,
  cfg: Pick<AdminConfig, 'liquidityMinAmount' | 'liquidityMaxAmount'>
): boolean {
  const min = Math.max(1, Number(cfg.liquidityMinAmount) || 1);
  const max = Math.max(min, Number(cfg.liquidityMaxAmount) || min);
  return amount >= min && amount <= max;
}

export function isLargePositionForLiquidity(
  amount: number,
  cfg?: Pick<AdminConfig, 'liquidityMinAmount' | 'liquidityMaxAmount'>
): boolean {
  if (cfg) {
    return isAmountInLiquidityRange(amount, cfg);
  }
  return amount > 500;
}

export function isLiquidityCollectHit(
  cycleIndex: number,
  hits = 3,
  total = 5
): boolean {
  const safeTotal = Math.max(1, Math.min(20, Math.round(total)));
  const safeHits = Math.max(0, Math.min(safeTotal, Math.round(hits)));
  if (safeHits === 0) return false;
  if (safeHits >= safeTotal) return true;

  const slot = Math.abs(Math.floor(cycleIndex)) % safeTotal;
  if (safeHits === 3 && safeTotal === 5) {
    return CLASSIC_3_OF_5_SLOTS[slot];
  }

  // Evenly spread `safeHits` across `safeTotal` using Bresenham-style bucket check
  const prevBucket = Math.floor((slot * safeHits) / safeTotal);
  const nextBucket = Math.floor(((slot + 1) * safeHits) / safeTotal);
  return nextBucket > prevBucket;
}

export function getBaseTierWinPct(
  amount: number,
  cfg: Pick<
    AdminConfig,
    | 'tierMicroMaxAmount'
    | 'tierMicroWinPct'
    | 'tierLowWinPct'
    | 'tierMidWinPct'
    | 'tierHighWinPct'
  >
): number {
  const microCutoff = Math.max(10, Math.min(500, Number(cfg.tierMicroMaxAmount) || 200));
  if (amount <= microCutoff) return cfg.tierMicroWinPct;
  if (amount <= 500) return cfg.tierLowWinPct;
  if (amount <= 1000) return cfg.tierMidWinPct;
  return cfg.tierHighWinPct;
}

export interface AdaptiveLiquidityStatus {
  basePenaltyPct: number;
  maxPenaltyPct: number;
  minSignedPct: number;
  effectiveDeltaPct: number; // Signed delta currently applied (respects 5-round lock)
  situationalDeltaPct: number; // Freshly evaluated situational delta
  effectivePenaltyPct: number; // Positive magnitude when reducing, 0 when >= 0
  progressPct: number;
  remainingAmount: number;
  targetAmount: number;
  collectedAmount: number;
  targetReached: boolean;
  adaptEveryRounds: number;
  roundInBlock: number;
  roundsRemainingToAdapt: number;
  isLockedBlock: boolean;
  blockWins: number;
  blockLosses: number;
  phaseLabel: string;
}

export function computeAdaptiveLiquidityStatus(
  cfg: Pick<
    AdminConfig,
    | 'marketRegime'
    | 'liquidityPenaltyPct'
    | 'liquidityTargetAmount'
    | 'liquidityCollectedAmount'
    | 'liquidityStopOnTarget'
  > &
    Partial<
      Pick<
        AdminConfig,
        | 'liquidityAdaptiveMinPct'
        | 'liquidityAdaptiveMaxPenaltyPct'
        | 'liquidityAdaptEveryRounds'
        | 'liquidityRoundCounter'
        | 'liquidityLockedDeltaPct'
      >
    >,
  housePnL = 0,
  recentTrades: ClosedBinaryTrade[] = [],
  options?: { ignoreLocked?: boolean }
): AdaptiveLiquidityStatus {
  const basePenaltyPct = clampPct(
    cfg.liquidityPenaltyPct ?? LIQUIDITY_COLLECT_PENALTY_PCT,
    0,
    85
  );
  const maxPenaltyPct = Math.max(
    basePenaltyPct,
    clampPct(
      cfg.liquidityAdaptiveMaxPenaltyPct ?? Math.min(85, basePenaltyPct + 15),
      0,
      85
    )
  );
  const rawMinSigned =
    typeof cfg.liquidityAdaptiveMinPct === 'number' &&
    Number.isFinite(cfg.liquidityAdaptiveMinPct)
      ? cfg.liquidityAdaptiveMinPct
      : -Math.max(0, Math.round(basePenaltyPct * 0.2));
  const minSignedPct = clampPct(rawMinSigned, -85, 35);

  const adaptEveryRounds = Math.max(
    1,
    Math.min(20, Math.round(cfg.liquidityAdaptEveryRounds ?? 5))
  );
  const roundCounter = Math.max(0, Math.floor(cfg.liquidityRoundCounter ?? 0));
  const roundInBlock = (roundCounter % adaptEveryRounds) + 1;
  const roundsRemainingToAdapt =
    adaptEveryRounds - (roundCounter % adaptEveryRounds);

  // Inspect recent N rounds ("situação" das últimas rodadas)
  const blockSlice = recentTrades.slice(0, adaptEveryRounds);
  let blockHousePnL = 0;
  let blockWins = 0;
  let blockLosses = 0;
  for (const t of blockSlice) {
    blockHousePnL += -t.profit;
    if (t.status === 'GANHO') blockWins += 1;
    else if (t.status === 'PERDA') blockLosses += 1;
  }

  const targetAmount = Math.max(10, Number(cfg.liquidityTargetAmount) || 5000);
  const collectedAmount = Number(cfg.liquidityCollectedAmount) || 0;
  const targetReached =
    Boolean(cfg.liquidityStopOnTarget) && collectedAmount >= targetAmount;
  const remainingAmount = Math.max(
    0,
    Number((targetAmount - collectedAmount).toFixed(2))
  );
  const progressPct = Math.max(
    0,
    Math.min(100, (collectedAmount / targetAmount) * 100)
  );

  if (targetReached) {
    return {
      basePenaltyPct,
      maxPenaltyPct,
      minSignedPct,
      effectiveDeltaPct: 0,
      situationalDeltaPct: 0,
      effectivePenaltyPct: 0,
      progressPct: 100,
      remainingAmount: 0,
      targetAmount,
      collectedAmount,
      targetReached: true,
      adaptEveryRounds,
      roundInBlock,
      roundsRemainingToAdapt,
      isLockedBlock: false,
      blockWins,
      blockLosses,
      phaseLabel: 'Meta atingida · 0%',
    };
  }

  const safeHousePnL = Number.isFinite(housePnL) ? housePnL : 0;
  const deficitAmount = Math.max(
    collectedAmount < 0 ? Math.abs(collectedAmount) : 0,
    safeHousePnL < 0 ? Math.abs(safeHousePnL) : 0
  );

  let situationalDeltaPct: number;
  let phaseLabel: string;

  if (deficitAmount > 0 && collectedAmount <= 0) {
    const deficitRatio = Math.min(1, deficitAmount / targetAmount);
    const dynamicPenalty = Math.round(
      basePenaltyPct + (maxPenaltyPct - basePenaltyPct) * deficitRatio
    );
    situationalDeltaPct = -clampPct(dynamicPenalty, 0, 85);
    const extraVsBase = Math.abs(situationalDeltaPct) - basePenaltyPct;
    phaseLabel =
      extraVsBase > 0
        ? `PnL negativo · redução reforçada (-${extraVsBase}%)`
        : 'PnL negativo · redução base';
  } else if (!cfg.liquidityStopOnTarget && collectedAmount >= targetAmount) {
    situationalDeltaPct = minSignedPct;
    phaseLabel =
      situationalDeltaPct > 0
        ? `Pós-meta contínuo (+${situationalDeltaPct}% bônus)`
        : situationalDeltaPct === 0
        ? 'Pós-meta contínuo (0%)'
        : `Pós-meta contínuo (${situationalDeltaPct}%)`;
  } else {
    const progressRatio = Math.max(0, Math.min(1, collectedAmount / targetAmount));
    const startDelta = -basePenaltyPct;
    const endDelta = minSignedPct;
    let interpolated = Math.round(
      startDelta + (endDelta - startDelta) * progressRatio
    );

    if (safeHousePnL < 0) {
      const deficitPull = Math.round(
        (maxPenaltyPct - basePenaltyPct) *
          Math.min(1, Math.abs(safeHousePnL) / targetAmount)
      );
      interpolated -= deficitPull;
    }

    // Situational adjustment from last block of trades
    if (blockSlice.length >= Math.min(3, adaptEveryRounds)) {
      if (blockHousePnL < 0 || blockWins >= Math.ceil(blockSlice.length * 0.6)) {
        // Users won heavily in this block -> tighten toward -maxPenaltyPct
        const tightenStep = Math.max(
          3,
          Math.round((maxPenaltyPct - basePenaltyPct) * 0.45)
        );
        interpolated = Math.max(-maxPenaltyPct, interpolated - tightenStep);
      } else if (
        blockHousePnL > 0 &&
        blockWins <= Math.floor(blockSlice.length * 0.2) &&
        collectedAmount > 0
      ) {
        // House swept this block cleanly -> soften slightly toward minSignedPct
        interpolated = Math.min(minSignedPct, interpolated + 4);
      }
    }

    situationalDeltaPct = clampPct(interpolated, -85, 35);
    phaseLabel =
      situationalDeltaPct > 0
        ? `Perto da meta (${Math.round(progressPct)}%) · bônus +${situationalDeltaPct}%`
        : progressRatio < 0.25
        ? 'Início da coleta · pressão máxima'
        : progressRatio < 0.7
        ? `Adaptando ao PnL (${Math.round(progressPct)}% da meta)`
        : `Perto da meta (${Math.round(progressPct)}%) · suavizando`;
  }

  const hasLockedDelta =
    !options?.ignoreLocked &&
    adaptEveryRounds > 1 &&
    typeof cfg.liquidityLockedDeltaPct === 'number' &&
    Number.isFinite(cfg.liquidityLockedDeltaPct);

  const effectiveDeltaPct = hasLockedDelta
    ? clampPct(cfg.liquidityLockedDeltaPct as number, -85, 35)
    : situationalDeltaPct;

  return {
    basePenaltyPct,
    maxPenaltyPct,
    minSignedPct,
    effectiveDeltaPct,
    situationalDeltaPct,
    effectivePenaltyPct: Math.max(0, -effectiveDeltaPct),
    progressPct,
    remainingAmount,
    targetAmount,
    collectedAmount,
    targetReached: false,
    adaptEveryRounds,
    roundInBlock,
    roundsRemainingToAdapt,
    isLockedBlock: hasLockedDelta,
    blockWins,
    blockLosses,
    phaseLabel:
      adaptEveryRounds > 1
        ? `${phaseLabel} · bloco ${roundInBlock}/${adaptEveryRounds}`
        : phaseLabel,
  };
}

export function isLiquidityTargetActive(cfg: AdminConfig): boolean {
  if (cfg.marketRegime !== 'liquidity_collect') return false;
  if (!cfg.liquidityStopOnTarget) return true;
  return (
    cfg.liquidityTargetAmount > 0 &&
    cfg.liquidityCollectedAmount < cfg.liquidityTargetAmount
  );
}

export function applyMarketRegimeToPct(
  pct: number,
  amount: number,
  cfg: AdminConfig,
  options?: {
    forceCollectHit?: boolean;
    forceRegimeTrigger?: boolean;
    housePnL?: number;
    recentTrades?: ClosedBinaryTrade[];
  }
): number {
  if (cfg.marketRegime === 'bear_day') {
    const chance = clampPct(cfg.bearDayChancePct ?? 100, 0, 100);
    const shouldTrigger =
      options?.forceRegimeTrigger ||
      chance >= 100 ||
      (chance > 0 && Math.random() < chance / 100);
    if (!shouldTrigger) return clampPct(pct, 5, 95);
    const penalty = clampPct(cfg.bearDayPenaltyPct ?? FIXED_BEAR_DAY_PENALTY_PCT, 0, 80);
    return clampPct(pct - penalty, 5, 95);
  }

  if (cfg.marketRegime === 'bull_day') {
    const chance = clampPct(cfg.bullDayChancePct ?? 100, 0, 100);
    const shouldTrigger =
      options?.forceRegimeTrigger ||
      chance >= 100 ||
      (chance > 0 && Math.random() < chance / 100);
    if (!shouldTrigger) return clampPct(pct, 5, 95);
    const bonus = clampPct(cfg.bullDayBonusPct ?? FIXED_BULL_DAY_BONUS_PCT, 0, 80);
    return clampPct(pct + bonus, 5, 95);
  }

  if (
    isLiquidityTargetActive(cfg) &&
    isAmountInLiquidityRange(amount, cfg)
  ) {
    let hit = false;
    if (options?.forceCollectHit !== undefined) {
      hit = options.forceCollectHit;
    } else if (cfg.liquidityTriggerMode === 'chance') {
      const chance = clampPct(cfg.liquidityTriggerChancePct ?? 60, 0, 100);
      hit = chance >= 100 || (chance > 0 && Math.random() < chance / 100);
    } else {
      hit = isLiquidityCollectHit(
        cfg.liquidityCycleIndex,
        cfg.liquidityCycleHits,
        cfg.liquidityCycleTotal
      );
    }

    if (hit) {
      const adaptive = computeAdaptiveLiquidityStatus(
        cfg,
        options?.housePnL ?? 0,
        options?.recentTrades ?? []
      );
      return clampPct(pct + adaptive.effectiveDeltaPct, 5, 95);
    }
  }

  return clampPct(pct, 5, 95);
}

export function extractPresetValues(cfg: AdminConfig): AlgorithmPresetValues {
  return {
    tierMicroWinPct: cfg.tierMicroWinPct,
    tierMicroMaxAmount: cfg.tierMicroMaxAmount,
    tierLowWinPct: cfg.tierLowWinPct,
    tierMidWinPct: cfg.tierMidWinPct,
    tierHighWinPct: cfg.tierHighWinPct,
    analysisBonusPct: cfg.analysisBonusPct,
    analysisBonusChancePct: cfg.analysisBonusChancePct,
    noAnalysisPenaltyPct: cfg.noAnalysisPenaltyPct,
    obviousGuessExtraPenaltyPct: cfg.obviousGuessExtraPenaltyPct,
    revengeBasePenaltyPct: cfg.revengeBasePenaltyPct,
    payoutPct: cfg.payoutPct,
    maxOrderAmount: cfg.maxOrderAmount,
    marketRegime: cfg.marketRegime,
    bearDayPenaltyPct: cfg.bearDayPenaltyPct,
    bearDayChancePct: cfg.bearDayChancePct,
    bullDayBonusPct: cfg.bullDayBonusPct,
    bullDayChancePct: cfg.bullDayChancePct,
    liquidityMinAmount: cfg.liquidityMinAmount,
    liquidityMaxAmount: cfg.liquidityMaxAmount,
    liquidityPenaltyPct: cfg.liquidityPenaltyPct,
    liquidityAdaptiveMinPct: cfg.liquidityAdaptiveMinPct,
    liquidityAdaptiveMaxPenaltyPct: cfg.liquidityAdaptiveMaxPenaltyPct,
    liquidityAdaptEveryRounds: cfg.liquidityAdaptEveryRounds,
    liquidityTriggerMode: cfg.liquidityTriggerMode,
    liquidityTriggerChancePct: cfg.liquidityTriggerChancePct,
    liquidityCycleHits: cfg.liquidityCycleHits,
    liquidityCycleTotal: cfg.liquidityCycleTotal,
    liquidityTargetAmount: cfg.liquidityTargetAmount,
    liquidityStopOnTarget: cfg.liquidityStopOnTarget,
  };
}

export const BUILT_IN_ALGORITHM_PRESETS: AlgorithmPreset[] = [
  {
    id: 'preset-krono-default',
    name: 'Padrão IceOption',
    builtIn: true,
    updatedAt: 0,
    values: {
      tierMicroWinPct: 52,
      tierMicroMaxAmount: 200,
      tierLowWinPct: 48,
      tierMidWinPct: 42,
      tierHighWinPct: 38,
      analysisBonusPct: 5,
      analysisBonusChancePct: 55,
      noAnalysisPenaltyPct: 10,
      obviousGuessExtraPenaltyPct: 10,
      revengeBasePenaltyPct: 6,
      payoutPct: 88,
      maxOrderAmount: 10_000,
      marketRegime: 'normal',
      bearDayPenaltyPct: 16,
      bearDayChancePct: 100,
      bullDayBonusPct: 18,
      bullDayChancePct: 100,
      liquidityMinAmount: 1,
      liquidityMaxAmount: 200,
      liquidityPenaltyPct: 30,
      liquidityAdaptiveMinPct: -6,
      liquidityAdaptiveMaxPenaltyPct: 45,
      liquidityAdaptEveryRounds: 5,
      liquidityTriggerMode: 'cycle',
      liquidityTriggerChancePct: 60,
      liquidityCycleHits: 3,
      liquidityCycleTotal: 5,
      liquidityTargetAmount: 5_000,
      liquidityStopOnTarget: true,
    },
  },
  {
    id: 'preset-high-retention',
    name: 'Coleta Agressiva',
    builtIn: true,
    updatedAt: 0,
    values: {
      tierMicroWinPct: 48,
      tierMicroMaxAmount: 200,
      tierLowWinPct: 44,
      tierMidWinPct: 36,
      tierHighWinPct: 30,
      analysisBonusPct: 4,
      analysisBonusChancePct: 40,
      noAnalysisPenaltyPct: 14,
      obviousGuessExtraPenaltyPct: 14,
      revengeBasePenaltyPct: 8,
      payoutPct: 85,
      maxOrderAmount: 10_000,
      marketRegime: 'liquidity_collect',
      bearDayPenaltyPct: 20,
      bearDayChancePct: 100,
      bullDayBonusPct: 15,
      bullDayChancePct: 100,
      liquidityMinAmount: 1,
      liquidityMaxAmount: 200,
      liquidityPenaltyPct: 35,
      liquidityAdaptiveMinPct: -10,
      liquidityAdaptiveMaxPenaltyPct: 55,
      liquidityAdaptEveryRounds: 5,
      liquidityTriggerMode: 'chance',
      liquidityTriggerChancePct: 75,
      liquidityCycleHits: 4,
      liquidityCycleTotal: 5,
      liquidityTargetAmount: 10_000,
      liquidityStopOnTarget: false,
    },
  },
  {
    id: 'preset-bull-event',
    name: 'Evento Bull (+18%)',
    builtIn: true,
    updatedAt: 0,
    values: {
      tierMicroWinPct: 55,
      tierMicroMaxAmount: 200,
      tierLowWinPct: 50,
      tierMidWinPct: 45,
      tierHighWinPct: 40,
      analysisBonusPct: 6,
      analysisBonusChancePct: 65,
      noAnalysisPenaltyPct: 8,
      obviousGuessExtraPenaltyPct: 8,
      revengeBasePenaltyPct: 6,
      payoutPct: 90,
      maxOrderAmount: 10_000,
      marketRegime: 'bull_day',
      bearDayPenaltyPct: 16,
      bearDayChancePct: 100,
      bullDayBonusPct: 18,
      bullDayChancePct: 100,
      liquidityMinAmount: 1,
      liquidityMaxAmount: 200,
      liquidityPenaltyPct: 25,
      liquidityAdaptiveMinPct: 5,
      liquidityAdaptiveMaxPenaltyPct: 40,
      liquidityAdaptEveryRounds: 5,
      liquidityTriggerMode: 'cycle',
      liquidityTriggerChancePct: 50,
      liquidityCycleHits: 2,
      liquidityCycleTotal: 5,
      liquidityTargetAmount: 5_000,
      liquidityStopOnTarget: true,
    },
  },
];

export interface RevengeDetectionResult {
  revengeLevel: number; // 0 = none, 1 = -6%, 2 = -12%, 3 = -24%, 4 = -48%...
  penaltyPct: number;
  consecutiveLosses: number;
  isDoublingChain: boolean;
  reason: 'martingale_double' | 'post_loss_all_in' | 'compulsive_tilt' | null;
}

/**
 * Detects compulsive post-loss revenge trading and martingale bankroll doubling.
 * Starts at basePct (default 6%) on the first detected revenge/doubling entry after a loss,
 * and doubles the penalty (6% -> 12% -> 24% -> 48%) on each subsequent doubling step.
 */
export function analyzeRevengeBehavior(
  amount: number,
  balance: number,
  history: ClosedBinaryTrade[],
  now: number,
  basePenaltyPct = DEFAULT_REVENGE_BASE_PENALTY_PCT
): RevengeDetectionResult {
  const cleanBase = Math.max(0, Math.min(40, Math.round(basePenaltyPct)));
  if (cleanBase === 0 || history.length === 0 || amount <= 0) {
    return {
      revengeLevel: 0,
      penaltyPct: 0,
      consecutiveLosses: 0,
      isDoublingChain: false,
      reason: null,
    };
  }

  // Collect consecutive losses from most recent closed trade backwards (ignoring ties)
  const recentLosses: ClosedBinaryTrade[] = [];
  for (const trade of history) {
    if (trade.status === 'EMPATE') {
      continue;
    }
    if (trade.status === 'PERDA') {
      if (now - trade.closedAt > REVENGE_MEMORY_MS) {
        break;
      }
      recentLosses.push(trade);
      if (recentLosses.length >= 6) break;
    } else {
      // Stop as soon as we hit a win
      break;
    }
  }

  if (recentLosses.length === 0) {
    return {
      revengeLevel: 0,
      penaltyPct: 0,
      consecutiveLosses: 0,
      isDoublingChain: false,
      reason: null,
    };
  }

  const lastLoss = recentLosses[0];
  const msSinceLastLoss = Math.max(0, now - lastLoss.closedAt);
  const ratioVsLastLoss = lastLoss.amount > 0 ? amount / lastLoss.amount : 1;
  const bankrollUsageRatio = balance > 0 ? amount / balance : 0;

  const isDirectDouble = ratioVsLastLoss >= 1.75;
  const isPostLossAllIn =
    bankrollUsageRatio >= 0.82 && amount > lastLoss.amount * 1.1;
  const isRapidTiltAfterLoss =
    msSinceLastLoss <= RAPID_REVENGE_GAP_MS &&
    ((recentLosses.length >= 1 && ratioVsLastLoss >= 1.35) ||
      (recentLosses.length >= 2 && ratioVsLastLoss >= 1.0));

  if (!isDirectDouble && !isPostLossAllIn && !isRapidTiltAfterLoss) {
    return {
      revengeLevel: 0,
      penaltyPct: 0,
      consecutiveLosses: recentLosses.length,
      isDoublingChain: false,
      reason: null,
    };
  }

  // Count how many doubling/escalation steps are in this loss streak
  let escalationSteps = 1;
  for (let i = 0; i < recentLosses.length - 1; i += 1) {
    const newer = recentLosses[i];
    const older = recentLosses[i + 1];
    const stepGapMs = Math.max(0, newer.openedAt - older.closedAt);
    const stepRatio = older.amount > 0 ? newer.amount / older.amount : 1;
    const escalated =
      stepRatio >= 1.65 ||
      (stepGapMs <= RAPID_REVENGE_GAP_MS && stepRatio >= 1.25);

    if (escalated && stepGapMs <= 15 * 60 * 1000) {
      escalationSteps += 1;
    } else {
      break;
    }
  }

  // If user suffered >= 3 rapid consecutive losses and is still escalating, reinforce level
  if (
    escalationSteps === 1 &&
    recentLosses.length >= 3 &&
    msSinceLastLoss <= 2 * 60 * 1000 &&
    ratioVsLastLoss >= 1.3
  ) {
    escalationSteps = 2;
  }

  const revengeLevel = Math.min(5, escalationSteps);
  const penaltyPct = Math.min(90, cleanBase * Math.pow(2, revengeLevel - 1));
  const reason: RevengeDetectionResult['reason'] = isDirectDouble
    ? 'martingale_double'
    : isPostLossAllIn
    ? 'post_loss_all_in'
    : 'compulsive_tilt';

  return {
    revengeLevel,
    penaltyPct,
    consecutiveLosses: recentLosses.length,
    isDoublingChain: isDirectDouble || isPostLossAllIn,
    reason,
  };
}

export function sanitizeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
