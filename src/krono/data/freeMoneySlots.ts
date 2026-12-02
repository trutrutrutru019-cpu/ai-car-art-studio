// @ts-nocheck
import type {
  FreeMoneyRewardRule,
  FreeMoneySpinRecord,
  FreeMoneyState,
  SlotSymbolId,
} from '../types/trading';

export interface SlotSymbolMeta {
  id: SlotSymbolId;
  name: string;
  shortLabel: string;
  accent: string;
  surfaceTint: string;
}

export const SLOT_SYMBOLS: SlotSymbolMeta[] = [
  {
    id: 'ICE',
    name: 'Cubo Ice',
    shortLabel: 'ICE',
    accent: '#38BDF8',
    surfaceTint: 'rgba(56, 189, 248, 0.10)',
  },
  {
    id: 'BOLT',
    name: 'Raio',
    shortLabel: 'RAIO',
    accent: '#F59E0B',
    surfaceTint: 'rgba(245, 158, 11, 0.10)',
  },
  {
    id: 'ROBUX',
    name: 'Robux',
    shortLabel: 'R$',
    accent: '#22C55E',
    surfaceTint: 'rgba(34, 197, 94, 0.10)',
  },
  {
    id: 'DIAMOND',
    name: 'Diamante',
    shortLabel: 'DIA',
    accent: '#E2E8F0',
    surfaceTint: 'rgba(226, 232, 240, 0.10)',
  },
  {
    id: 'SEVEN',
    name: 'Sete 7',
    shortLabel: '777',
    accent: '#F43F5E',
    surfaceTint: 'rgba(244, 63, 94, 0.10)',
  },
  {
    id: 'CROWN',
    name: 'Coroa',
    shortLabel: 'REI',
    accent: '#FBBF24',
    surfaceTint: 'rgba(251, 191, 36, 0.12)',
  },
];

export const SLOT_SYMBOL_MAP: Record<SlotSymbolId, SlotSymbolMeta> = {
  ICE: SLOT_SYMBOLS[0],
  BOLT: SLOT_SYMBOLS[1],
  ROBUX: SLOT_SYMBOLS[2],
  DIAMOND: SLOT_SYMBOLS[3],
  SEVEN: SLOT_SYMBOLS[4],
  CROWN: SLOT_SYMBOLS[5],
};

export const ALL_SLOT_SYMBOL_IDS: SlotSymbolId[] = SLOT_SYMBOLS.map((s) => s.id);

export const DEFAULT_FREE_MONEY_LOSS_THRESHOLD = 1000;
export const DEFAULT_FREE_MONEY_SPIN_CHANCE_PCT = 30;
export const DEFAULT_FREE_MONEY_MAX_PRIZE = 500;

export const DEFAULT_FREE_MONEY_RULES: FreeMoneyRewardRule[] = [
  {
    id: 'fm-nothing',
    label: 'Sem Prêmio (Nada)',
    outcomeType: 'NOTHING',
    prizeAmount: 0,
    weightPct: 45,
    active: true,
  },
  {
    id: 'fm-pair',
    label: 'Par Igual (2 símbolos)',
    outcomeType: 'PAIR',
    prizeAmount: 15,
    weightPct: 24,
    active: true,
  },
  {
    id: 'fm-triple-ice',
    label: '3x Cubo Ice',
    outcomeType: 'TRIPLE',
    symbol: 'ICE',
    prizeAmount: 35,
    weightPct: 12,
    active: true,
  },
  {
    id: 'fm-triple-bolt',
    label: '3x Raio',
    outcomeType: 'TRIPLE',
    symbol: 'BOLT',
    prizeAmount: 75,
    weightPct: 8,
    active: true,
  },
  {
    id: 'fm-triple-robux',
    label: '3x Robux',
    outcomeType: 'TRIPLE',
    symbol: 'ROBUX',
    prizeAmount: 150,
    weightPct: 5,
    active: true,
  },
  {
    id: 'fm-triple-diamond',
    label: '3x Diamante',
    outcomeType: 'TRIPLE',
    symbol: 'DIAMOND',
    prizeAmount: 250,
    weightPct: 3.5,
    active: true,
  },
  {
    id: 'fm-triple-seven',
    label: '3x Sete (777)',
    outcomeType: 'TRIPLE',
    symbol: 'SEVEN',
    prizeAmount: 350,
    weightPct: 1.5,
    active: true,
  },
  {
    id: 'fm-triple-crown',
    label: '3x Coroa (Jackpot)',
    outcomeType: 'TRIPLE',
    symbol: 'CROWN',
    prizeAmount: 500,
    weightPct: 1,
    active: true,
  },
];

export const DEFAULT_FREE_MONEY_STATE: FreeMoneyState = {
  lostRobuxAccumulator: 0,
  totalLostRobux: 0,
  totalRafflesRun: 0,
  totalRafflesWon: 0,
  freeSpins: 0,
  totalSpinsUsed: 0,
  totalPrizeWon: 0,
  spinHistory: [],
};

export function clampPrizeWithMax(
  rawPrize: number,
  maxPrize: number,
  outcomeType: FreeMoneyRewardRule['outcomeType']
): number {
  if (outcomeType === 'NOTHING') return 0;
  const safeMax = Math.max(0, Number.isFinite(maxPrize) ? maxPrize : 0);
  const safePrize = Math.max(0, Number.isFinite(rawPrize) ? rawPrize : 0);
  return Number(Math.min(safeMax, safePrize).toFixed(2));
}

export function normalizeSlotRules(
  rules: FreeMoneyRewardRule[] | undefined | null
): FreeMoneyRewardRule[] {
  if (!Array.isArray(rules) || rules.length === 0) {
    return DEFAULT_FREE_MONEY_RULES.map((r) => ({ ...r }));
  }
  const validIds = new Set<SlotSymbolId>(ALL_SLOT_SYMBOL_IDS);
  const cleaned: FreeMoneyRewardRule[] = [];
  for (const item of rules) {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string') {
      continue;
    }
    const outcomeType: FreeMoneyRewardRule['outcomeType'] =
      item.outcomeType === 'TRIPLE' || item.outcomeType === 'PAIR'
        ? item.outcomeType
        : 'NOTHING';
    const symbol: SlotSymbolId | undefined =
      outcomeType === 'TRIPLE'
        ? item.symbol && validIds.has(item.symbol)
          ? item.symbol
          : 'ICE'
        : undefined;
    cleaned.push({
      id: item.id,
      label:
        typeof item.label === 'string' && item.label.trim().length > 0
          ? item.label.trim()
          : outcomeType === 'NOTHING'
          ? 'Sem Prêmio (Nada)'
          : outcomeType === 'PAIR'
          ? 'Par Igual'
          : `3x ${SLOT_SYMBOL_MAP[symbol ?? 'ICE'].name}`,
      outcomeType,
      ...(symbol ? { symbol } : {}),
      prizeAmount:
        outcomeType === 'NOTHING'
          ? 0
          : Math.max(
              0,
              Number(
                (Number.isFinite(Number(item.prizeAmount))
                  ? Number(item.prizeAmount)
                  : 0
                ).toFixed(2)
              )
            ),
      weightPct: Math.max(
        0,
        Number(
          (Number.isFinite(Number(item.weightPct))
            ? Number(item.weightPct)
            : 0
          ).toFixed(2)
        )
      ),
      active: typeof item.active === 'boolean' ? item.active : true,
    });
  }
  return cleaned.length > 0
    ? cleaned
    : DEFAULT_FREE_MONEY_RULES.map((r) => ({ ...r }));
}

function pickRandomDistinctSymbols(count: number): SlotSymbolId[] {
  const pool = [...ALL_SLOT_SYMBOL_IDS];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

export function buildReelsForRule(
  rule: FreeMoneyRewardRule
): [SlotSymbolId, SlotSymbolId, SlotSymbolId] {
  if (rule.outcomeType === 'TRIPLE') {
    const sym = rule.symbol ?? 'CROWN';
    return [sym, sym, sym];
  }

  if (rule.outcomeType === 'PAIR') {
    const pairCandidates: SlotSymbolId[] = [
      'ICE',
      'BOLT',
      'ROBUX',
      'DIAMOND',
      'SEVEN',
      'CROWN',
    ];
    const picked = rule.symbol ?? pairCandidates[Math.floor(Math.random() * pairCandidates.length)];
    const others = ALL_SLOT_SYMBOL_IDS.filter((s) => s !== picked);
    const odd = others[Math.floor(Math.random() * others.length)] ?? 'ICE';
    const layout = Math.floor(Math.random() * 3);
    if (layout === 0) return [picked, picked, odd];
    if (layout === 1) return [odd, picked, picked];
    return [picked, odd, picked];
  }

  const [a, b, c] = pickRandomDistinctSymbols(3);
  return [a, b, c];
}

export function rollFreeMoneySlotSpin(
  rulesInput: FreeMoneyRewardRule[],
  maxPrize: number
): FreeMoneySpinRecord {
  const rules = normalizeSlotRules(rulesInput);
  const eligible = rules.filter((r) => r.active && r.weightPct > 0);
  const totalWeight = eligible.reduce((acc, r) => acc + r.weightPct, 0);

  let chosen: FreeMoneyRewardRule | null = null;
  if (eligible.length > 0 && totalWeight > 0) {
    let cursor = Math.random() * totalWeight;
    for (const rule of eligible) {
      cursor -= rule.weightPct;
      if (cursor <= 0) {
        chosen = rule;
        break;
      }
    }
    if (!chosen) {
      chosen = eligible[eligible.length - 1];
    }
  }

  if (!chosen) {
    chosen = {
      id: 'fm-fallback-nothing',
      label: 'Sem Prêmio (Nada)',
      outcomeType: 'NOTHING',
      prizeAmount: 0,
      weightPct: 100,
      active: true,
    };
  }

  const reels = buildReelsForRule(chosen);
  const prizeAwarded = clampPrizeWithMax(
    chosen.prizeAmount,
    maxPrize,
    chosen.outcomeType
  );

  return {
    id: `spin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    reels,
    ruleId: chosen.id,
    label: chosen.label,
    prizeAwarded,
    spunAt: Date.now(),
  };
}

export function processFreeMoneyLoss(
  prev: FreeMoneyState,
  lossAmountRobux: number,
  thresholdInput: number,
  spinChancePctInput: number
): {
  nextState: FreeMoneyState;
  rafflesTriggered: number;
  spinsAwarded: number;
} {
  const loss = Math.max(0, Number.isFinite(lossAmountRobux) ? lossAmountRobux : 0);
  if (loss <= 0) {
    return { nextState: prev, rafflesTriggered: 0, spinsAwarded: 0 };
  }

  const threshold = Math.max(
    10,
    Math.round(
      Number.isFinite(thresholdInput)
        ? thresholdInput
        : DEFAULT_FREE_MONEY_LOSS_THRESHOLD
    )
  );
  const spinChancePct = Math.max(
    0,
    Math.min(
      100,
      Number.isFinite(spinChancePctInput)
        ? spinChancePctInput
        : DEFAULT_FREE_MONEY_SPIN_CHANCE_PCT
    )
  );

  let acc = Number((prev.lostRobuxAccumulator + loss).toFixed(2));
  let rafflesTriggered = 0;
  let spinsAwarded = 0;

  while (acc >= threshold) {
    acc = Number((acc - threshold).toFixed(2));
    rafflesTriggered += 1;
    if (spinChancePct > 0 && Math.random() * 100 < spinChancePct) {
      spinsAwarded += 1;
    }
  }

  return {
    nextState: {
      ...prev,
      lostRobuxAccumulator: acc,
      totalLostRobux: Number((prev.totalLostRobux + loss).toFixed(2)),
      totalRafflesRun: prev.totalRafflesRun + rafflesTriggered,
      totalRafflesWon: prev.totalRafflesWon + spinsAwarded,
      freeSpins: prev.freeSpins + spinsAwarded,
    },
    rafflesTriggered,
    spinsAwarded,
  };
}
