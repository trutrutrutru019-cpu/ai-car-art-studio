// @ts-nocheck
import { useEffect, useMemo, useState } from 'react';
import {
  FaArrowDown,
  FaArrowLeft,
  FaArrowUp,
  FaArrowUpRightFromSquare,
  FaBookmark,
  FaChartColumn,
  FaChartLine,
  FaCheck,
  FaGamepad,
  FaMoon,
  FaPlus,
  FaRotateRight,
  FaSliders,
  FaSun,
  FaTicket,
  FaTrash,
  FaWallet,
} from 'react-icons/fa6';
import { SlotSymbolGlyph } from './FreeMoneyPage';
import {
  DEFAULT_FREE_MONEY_RULES,
  SLOT_SYMBOLS,
  clampPrizeWithMax,
  normalizeSlotRules,
} from '../data/freeMoneySlots';
import { formatUsd } from '../services/marketFeed';
import {
  BUILT_IN_ALGORITHM_PRESETS,
  applyMarketRegimeToPct,
  computeAdaptiveLiquidityStatus,
  extractPresetValues,
  isAmountInLiquidityRange,
  isLiquidityCollectHit,
  isLiquidityTargetActive,
  sanitizeHttpUrl,
} from '../utils/adminAlgorithm';
import type {
  AdminConfig,
  AlgorithmPreset,
  AppTheme,
  ClosedBinaryTrade,
  FreeMoneyRewardRule,
  FreeMoneyState,
  MarketRegimeMode,
  RobuxDepositAccount,
  RobuxGamepass,
  SlotOutcomeType,
  SlotSymbolId,
  WalletTransaction,
  WithdrawalTierRule,
} from '../types/trading';

interface SecretAdminPageProps {
  config: AdminConfig;
  transactions: WalletTransaction[];
  houseLedger: ClosedBinaryTrade[];
  activeTradesCount: number;
  freeMoneyState: FreeMoneyState;
  theme: AppTheme;
  onToggleTheme: () => void;
  onChangeConfig: (next: AdminConfig) => void;
  onGrantFreeSpins: (count: number) => void;
  onResetFreeMoney: () => void;
  onResetConfig: () => void;
  onResetLiquidityCollected: () => void;
  onResetHouseLedger: () => void;
  onClearTransactions: () => void;
  onResetPlatformAll: (opts: {
    initialRobuxLiquidity: number;
    resetUserBalances: boolean;
  }) => void;
  onBack: () => void;
}

type AdminSectionPage =
  | 'regimes'
  | 'pnl'
  | 'withdrawals'
  | 'gamepasses'
  | 'freemoney'
  | 'algorithm';
type ChartViewMode = 'candles' | 'bars';

function clampNum(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function formatRobux(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  const sign = safe < 0 ? '-' : '';
  return `${sign}R$ ${Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatSignedPct(val: number): string {
  const safe = Number.isFinite(val) ? Math.round(val) : 0;
  if (safe > 0) return `+${safe}%`;
  return `${safe}%`;
}

function EditableNumberInput({
  id,
  value,
  min,
  max,
  allowDecimal = false,
  allowNegative = false,
  className,
  ariaLabel,
  onCommit,
}: {
  id?: string;
  value: number;
  min: number;
  max: number;
  allowDecimal?: boolean;
  allowNegative?: boolean;
  className?: string;
  ariaLabel?: string;
  onCommit: (next: number) => void;
}) {
  const [draft, setDraft] = useState<string>(() => String(value));
  const [isFocused, setIsFocused] = useState<boolean>(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(String(value));
    }
  }, [value, isFocused]);

  const commitDraft = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.') {
      setDraft(String(value));
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const normalized = allowDecimal
      ? Number(clampNum(parsed, min, max).toFixed(2))
      : Math.round(clampNum(parsed, min, max));
    setDraft(String(normalized));
    onCommit(normalized);
  };

  return (
    <input
      id={id}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'text'}
      aria-label={ariaLabel}
      value={draft}
      onFocus={() => {
        setIsFocused(true);
        setDraft(String(value));
      }}
      onChange={(e) => {
        const nextRaw = e.target.value.replace(',', '.');
        const pattern = allowNegative
          ? allowDecimal
            ? /^-?\d*(\.\d*)?$/
            : /^-?\d*$/
          : allowDecimal
          ? /^\d*(\.\d*)?$/
          : /^\d*$/;
        if (!pattern.test(nextRaw)) return;
        setDraft(nextRaw);
        if (
          nextRaw !== '' &&
          nextRaw !== '.' &&
          nextRaw !== '-' &&
          nextRaw !== '-.'
        ) {
          const parsed = Number(nextRaw);
          if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
            onCommit(allowDecimal ? parsed : Math.round(parsed));
          }
        }
      }}
      onBlur={() => {
        setIsFocused(false);
        commitDraft(draft);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        }
      }}
      className={className}
    />
  );
}

interface HousePoint {
  index: number;
  label: string;
  symbol: string;
  houseDelta: number;
  cumulativePnL: number;
  userStatus: 'INICIAL' | 'GANHO' | 'PERDA' | 'EMPATE';
  stake: number;
  closedAt: number;
}

export function SecretAdminPage({
  config,
  transactions,
  houseLedger,
  activeTradesCount,
  freeMoneyState,
  theme,
  onToggleTheme,
  onChangeConfig,
  onGrantFreeSpins,
  onResetFreeMoney,
  onResetConfig,
  onResetLiquidityCollected,
  onResetHouseLedger,
  onClearTransactions,
  onResetPlatformAll,
  onBack,
}: SecretAdminPageProps) {
  const [activePage, setActivePage] = useState<AdminSectionPage>('regimes');
  const [chartView, setChartView] = useState<ChartViewMode>('candles');
  const [hoveredPointIdx, setHoveredPointIdx] = useState<number | null>(null);
  const [newMin, setNewMin] = useState<string>('200');
  const [newMax, setNewMax] = useState<string>('500');
  const [tierError, setTierError] = useState<string | null>(null);
  const [newGpName, setNewGpName] = useState<string>('');
  const [newGpRobux, setNewGpRobux] = useState<string>('100');
  const [newGpUrl, setNewGpUrl] = useState<string>('');
  const [gamepassError, setGamepassError] = useState<string | null>(null);
  const [newAccUsername, setNewAccUsername] = useState<string>('');
  const [newAccDayLabel, setNewAccDayLabel] = useState<string>('');
  const [accountError, setAccountError] = useState<string | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    () => config.activeRobuxAccountId || config.robuxAccounts?.[0]?.id || null
  );
  const [newRuleLabel, setNewRuleLabel] = useState<string>('');
  const [newRuleType, setNewRuleType] = useState<SlotOutcomeType>('TRIPLE');
  const [newRuleSymbol, setNewRuleSymbol] = useState<SlotSymbolId>('ICE');
  const [newRulePrize, setNewRulePrize] = useState<string>('100');
  const [newRuleWeight, setNewRuleWeight] = useState<string>('5');
  const [presetName, setPresetName] = useState<string>('');
  const [presetNotice, setPresetNotice] = useState<string | null>(null);
  const [isResetPanelOpen, setIsResetPanelOpen] = useState<boolean>(false);
  const [initialLiquidityDraft, setInitialLiquidityDraft] = useState<string>(
    () => String(config.initialRobuxLiquidity ?? 0)
  );
  const [resetUserBalances, setResetUserBalances] = useState<boolean>(true);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  useEffect(() => {
    setInitialLiquidityDraft(String(config.initialRobuxLiquidity ?? 0));
  }, [config.initialRobuxLiquidity]);

  const updateField = <K extends keyof AdminConfig>(
    key: K,
    value: AdminConfig[K]
  ) => {
    onChangeConfig({ ...config, [key]: value });
  };

  const allPresets: AlgorithmPreset[] = useMemo(
    () => [...BUILT_IN_ALGORITHM_PRESETS, ...(config.algorithmPresets || [])],
    [config.algorithmPresets]
  );

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const customList = config.algorithmPresets || [];
    const label =
      presetName.trim() || `Predefinição #${customList.length + 1}`;
    const created: AlgorithmPreset = {
      id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: label,
      builtIn: false,
      updatedAt: Date.now(),
      values: extractPresetValues(config),
    };
    updateField('algorithmPresets', [created, ...customList]);
    setPresetName('');
    setPresetNotice(`Predefinição "${label}" salva.`);
  };

  const handleApplyPreset = (preset: AlgorithmPreset) => {
    onChangeConfig({
      ...config,
      ...preset.values,
    });
    setPresetNotice(`Predefinição "${preset.name}" aplicada.`);
  };

  const handleOverwritePreset = (id: string) => {
    const customList = config.algorithmPresets || [];
    const target = customList.find((p) => p.id === id);
    if (!target) return;
    updateField(
      'algorithmPresets',
      customList.map((p) =>
        p.id === id
          ? { ...p, values: extractPresetValues(config), updatedAt: Date.now() }
          : p
      )
    );
    setPresetNotice(`Predefinição "${target.name}" atualizada.`);
  };

  const handleDeletePreset = (id: string) => {
    const customList = config.algorithmPresets || [];
    updateField(
      'algorithmPresets',
      customList.filter((p) => p.id !== id)
    );
  };

  const toggleTierAuthorized = (id: string) => {
    const nextTiers = config.withdrawalTiers.map((t) =>
      t.id === id ? { ...t, authorized: !t.authorized } : t
    );
    updateField('withdrawalTiers', nextTiers);
  };

  const updateTierBound = (
    id: string,
    field: 'minAmount' | 'maxAmount',
    num: number
  ) => {
    const nextTiers = config.withdrawalTiers.map((t) =>
      t.id === id ? { ...t, [field]: Math.max(1, Math.round(num)) } : t
    );
    updateField('withdrawalTiers', nextTiers);
  };

  const removeTier = (id: string) => {
    const nextTiers = config.withdrawalTiers.filter((t) => t.id !== id);
    updateField('withdrawalTiers', nextTiers);
  };

  const handleAddTier = (e: React.FormEvent) => {
    e.preventDefault();
    setTierError(null);
    const minVal = Math.floor(Number(newMin));
    const maxVal = Math.floor(Number(newMax));
    if (
      !Number.isFinite(minVal) ||
      !Number.isFinite(maxVal) ||
      minVal < 1 ||
      maxVal < minVal
    ) {
      setTierError(
        'Informe um intervalo válido (mínimo >= 1 e máximo >= mínimo).'
      );
      return;
    }
    const created: WithdrawalTierRule = {
      id: `tier-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      minAmount: minVal,
      maxAmount: maxVal,
      authorized: true,
    };
    updateField('withdrawalTiers', [...config.withdrawalTiers, created]);
    setNewMin('');
    setNewMax('');
  };

  const setAllTiers = (authorized: boolean) => {
    updateField(
      'withdrawalTiers',
      config.withdrawalTiers.map((t) => ({ ...t, authorized }))
    );
  };

  const robuxAccounts = useMemo(
    () => config.robuxAccounts ?? [],
    [config.robuxAccounts]
  );

  const effectiveSelectedAccountId = useMemo(() => {
    if (
      selectedAccountId &&
      robuxAccounts.some((a) => a.id === selectedAccountId)
    ) {
      return selectedAccountId;
    }
    if (
      config.activeRobuxAccountId &&
      robuxAccounts.some((a) => a.id === config.activeRobuxAccountId)
    ) {
      return config.activeRobuxAccountId;
    }
    return robuxAccounts[0]?.id ?? null;
  }, [selectedAccountId, robuxAccounts, config.activeRobuxAccountId]);

  const handleAddRobuxAccount = (e: React.FormEvent) => {
    e.preventDefault();
    setAccountError(null);
    const cleanUser = newAccUsername.trim().replace(/^@/, '');
    if (cleanUser.length < 2) {
      setAccountError('Informe o usuário Roblox da conta.');
      return;
    }
    const created: RobuxDepositAccount = {
      id: `acc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      username: cleanUser,
      dayLabel: newAccDayLabel.trim() || undefined,
      active: true,
    };
    const nextAccounts = [...robuxAccounts, created];
    onChangeConfig({
      ...config,
      robuxAccounts: nextAccounts,
      activeRobuxAccountId: config.activeRobuxAccountId ?? created.id,
    });
    setSelectedAccountId(created.id);
    setNewAccUsername('');
    setNewAccDayLabel('');
  };

  const handleSetDayAccount = (id: string) => {
    onChangeConfig({
      ...config,
      activeRobuxAccountId: id,
      robuxAccounts: robuxAccounts.map((a) =>
        a.id === id ? { ...a, active: true } : a
      ),
    });
    setSelectedAccountId(id);
  };

  const toggleRobuxAccountActive = (id: string) => {
    const nextAccounts = robuxAccounts.map((a) =>
      a.id === id ? { ...a, active: !a.active } : a
    );
    const target = nextAccounts.find((a) => a.id === id);
    let nextActiveDayId = config.activeRobuxAccountId;
    if (nextActiveDayId === id && target && !target.active) {
      nextActiveDayId = nextAccounts.find((a) => a.active)?.id ?? null;
    }
    onChangeConfig({
      ...config,
      robuxAccounts: nextAccounts,
      activeRobuxAccountId: nextActiveDayId,
    });
  };

  const updateRobuxAccountField = <K extends keyof RobuxDepositAccount>(
    id: string,
    field: K,
    val: RobuxDepositAccount[K]
  ) => {
    updateField(
      'robuxAccounts',
      robuxAccounts.map((a) => (a.id === id ? { ...a, [field]: val } : a))
    );
  };

  const removeRobuxAccount = (id: string) => {
    const nextAccounts = robuxAccounts.filter((a) => a.id !== id);
    const nextActiveDay =
      config.activeRobuxAccountId === id
        ? nextAccounts.find((a) => a.active)?.id ?? nextAccounts[0]?.id ?? null
        : config.activeRobuxAccountId;
    onChangeConfig({
      ...config,
      robuxAccounts: nextAccounts,
      activeRobuxAccountId: nextActiveDay,
      gamepasses: config.gamepasses.map((g) =>
        g.accountId === id ? { ...g, accountId: undefined } : g
      ),
    });
    if (selectedAccountId === id) {
      setSelectedAccountId(nextAccounts[0]?.id ?? null);
    }
  };

  const handleAddGamepass = (e: React.FormEvent) => {
    e.preventDefault();
    setGamepassError(null);
    const robuxVal = Math.floor(Number(newGpRobux));
    if (!Number.isFinite(robuxVal) || robuxVal < 1) {
      setGamepassError('Informe um valor válido em Robux (mínimo 1).');
      return;
    }
    const cleanUrl = sanitizeHttpUrl(newGpUrl);
    if (!cleanUrl) {
      setGamepassError(
        'Informe o link completo do Gamepass começando com https://'
      );
      return;
    }
    const created: RobuxGamepass = {
      id: `gp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: newGpName.trim() || `Gamepass ${robuxVal} Robux`,
      robuxAmount: robuxVal,
      gamepassUrl: cleanUrl,
      active: true,
      ...(effectiveSelectedAccountId
        ? { accountId: effectiveSelectedAccountId }
        : {}),
    };
    updateField('gamepasses', [...config.gamepasses, created]);
    setNewGpName('');
    setNewGpRobux('');
    setNewGpUrl('');
  };

  const toggleGamepassActive = (id: string) => {
    updateField(
      'gamepasses',
      config.gamepasses.map((g) =>
        g.id === id ? { ...g, active: !g.active } : g
      )
    );
  };

  const updateGamepassField = <K extends keyof RobuxGamepass>(
    id: string,
    field: K,
    val: RobuxGamepass[K]
  ) => {
    updateField(
      'gamepasses',
      config.gamepasses.map((g) => (g.id === id ? { ...g, [field]: val } : g))
    );
  };

  const moveFilteredGamepass = (
    gpId: string,
    direction: -1 | 1,
    scopedIds: string[]
  ) => {
    const posInScope = scopedIds.indexOf(gpId);
    const targetPos = posInScope + direction;
    if (posInScope < 0 || targetPos < 0 || targetPos >= scopedIds.length) return;
    const swapId = scopedIds[targetPos];
    const idxA = config.gamepasses.findIndex((g) => g.id === gpId);
    const idxB = config.gamepasses.findIndex((g) => g.id === swapId);
    if (idxA < 0 || idxB < 0) return;
    const next = [...config.gamepasses];
    [next[idxA], next[idxB]] = [next[idxB], next[idxA]];
    updateField('gamepasses', next);
  };

  const removeGamepass = (id: string) => {
    updateField(
      'gamepasses',
      config.gamepasses.filter((g) => g.id !== id)
    );
  };

  // House PnL & User Wins/Losses Analytics
  const analytics = useMemo(() => {
    const chronological = [...houseLedger].reverse();
    let cumulativePnL = 0;
    let userLossesTotal = 0;
    let userLossesCount = 0;
    let userWinsTotal = 0;
    let userWinsCount = 0;
    let totalVolume = 0;

    const points: HousePoint[] = [
      {
        index: 0,
        label: 'Início',
        symbol: 'BASE',
        houseDelta: 0,
        cumulativePnL: 0,
        userStatus: 'INICIAL',
        stake: 0,
        closedAt: 0,
      },
    ];

    chronological.forEach((trade, i) => {
      const houseDelta = Number((-trade.profit).toFixed(2));
      cumulativePnL = Number((cumulativePnL + houseDelta).toFixed(2));
      totalVolume = Number((totalVolume + trade.amount).toFixed(2));

      if (trade.status === 'PERDA') {
        userLossesTotal = Number((userLossesTotal + trade.amount).toFixed(2));
        userLossesCount += 1;
      } else if (trade.status === 'GANHO') {
        userWinsTotal = Number((userWinsTotal + trade.profit).toFixed(2));
        userWinsCount += 1;
      }

      points.push({
        index: i + 1,
        label: `#${i + 1}`,
        symbol: trade.symbol,
        houseDelta,
        cumulativePnL,
        userStatus: trade.status,
        stake: trade.amount,
        closedAt: trade.closedAt,
      });
    });

    const totalTrades = chronological.length;
    const houseWinRatePct =
      totalTrades > 0 ? Math.round((userLossesCount / totalTrades) * 100) : 0;

    let totalDeposited = 0;
    let totalWithdrawn = 0;
    for (const tx of transactions) {
      if (tx.status !== 'APROVADO') continue;
      if (tx.type === 'DEPOSIT') totalDeposited += tx.amount;
      if (tx.type === 'WITHDRAW') totalWithdrawn += tx.amount;
    }

    const initialRobux = Math.max(0, Number(config.initialRobuxLiquidity) || 0);
    const robuxBankroll = Number(
      (initialRobux + totalDeposited - totalWithdrawn).toFixed(2)
    );

    return {
      chronological,
      points,
      housePnL: cumulativePnL,
      userLossesTotal,
      userLossesCount,
      userWinsTotal,
      userWinsCount,
      totalVolume,
      totalTrades,
      houseWinRatePct,
      totalDeposited,
      totalWithdrawn,
      initialRobux,
      robuxBankroll,
    };
  }, [houseLedger, transactions, config.initialRobuxLiquidity]);

  const adaptiveLiquidity = useMemo(
    () => computeAdaptiveLiquidityStatus(config, analytics.housePnL, houseLedger),
    [config, analytics.housePnL, houseLedger]
  );

  const totalObviousPenalty =
    config.noAnalysisPenaltyPct + config.obviousGuessExtraPenaltyPct;

  const adaptiveDeltaText = formatSignedPct(adaptiveLiquidity.effectiveDeltaPct);

  const regimeBadgeText =
    config.marketRegime === 'bear_day'
      ? `Bear Day (-${config.bearDayPenaltyPct}%)`
      : config.marketRegime === 'bull_day'
      ? `Bull Day (+${config.bullDayBonusPct}%)`
      : config.marketRegime === 'liquidity_collect'
      ? adaptiveLiquidity.targetReached
        ? 'Coletar Liquidez (Meta OK · 0%)'
        : `Coletar Liquidez (${adaptiveDeltaText})`
      : 'Normal (0%)';

  const microCutoff = Math.max(
    10,
    Math.min(500, config.tierMicroMaxAmount || 200)
  );

  const previewRows = [
    {
      label: `🧊 1 – ${microCutoff}`,
      sampleAmount: Math.max(1, Math.min(microCutoff, Math.round(microCutoff * 0.5))),
      base: config.tierMicroWinPct,
    },
    {
      label: `🧊 ${microCutoff + 1} – 500`,
      sampleAmount: Math.min(500, microCutoff + Math.max(10, Math.round((500 - microCutoff) * 0.5))),
      base: config.tierLowWinPct,
    },
    { label: `🧊 501 – 1,000`, sampleAmount: 750, base: config.tierMidWinPct },
    {
      label: `🧊 1,001 – ${formatUsd(config.maxOrderAmount)}`,
      sampleAmount: Math.min(config.maxOrderAmount, 2500),
      base: config.tierHighWinPct,
    },
  ];

  const liquidityProgressPct = adaptiveLiquidity.progressPct;

  const targetActive = isLiquidityTargetActive(config);
  const safeCycleTotal = Math.max(1, Math.min(20, config.liquidityCycleTotal));
  const safeCycleHits = Math.max(0, Math.min(safeCycleTotal, config.liquidityCycleHits));
  const currentCycleSlot =
    Math.abs(Math.floor(config.liquidityCycleIndex)) % safeCycleTotal;

  const liquiditySummaryBadge =
    config.liquidityTriggerMode === 'chance'
      ? `${adaptiveDeltaText} (${config.liquidityTriggerChancePct}%)`
      : `${adaptiveDeltaText} (${safeCycleHits}/${safeCycleTotal})`;

  const regimeOptions: Array<{
    id: MarketRegimeMode;
    title: string;
    badge: string;
    desc: string;
    accent: 'neutral' | 'red' | 'green' | 'white';
  }> = [
    {
      id: 'normal',
      title: 'Modo Normal',
      badge: '0%',
      desc: 'Usa apenas as chances base configuradas e os modificadores de análise do usuário.',
      accent: 'neutral',
    },
    {
      id: 'bear_day',
      title: 'Bear Day',
      badge: `-${config.bearDayPenaltyPct}% (${config.bearDayChancePct}%)`,
      desc: `Dia negativo configurável: reduz em ${config.bearDayPenaltyPct}% a chance de ganho (${config.bearDayChancePct}% de frequência).`,
      accent: 'red',
    },
    {
      id: 'bull_day',
      title: 'Bull Day (Touro)',
      badge: `+${config.bullDayBonusPct}% (${config.bullDayChancePct}%)`,
      desc: `Dia positivo configurável: acrescenta ${config.bullDayBonusPct}% de chance extra (${config.bullDayChancePct}% de frequência).`,
      accent: 'green',
    },
    {
      id: 'liquidity_collect',
      title: 'Coletar Liquidez',
      badge: liquiditySummaryBadge,
      desc: `Faixa 🧊 ${config.liquidityMinAmount.toLocaleString('en-US')}–${config.liquidityMaxAmount.toLocaleString('en-US')}: ajuste ${adaptiveDeltaText} agora (de -${adaptiveLiquidity.maxPenaltyPct}% até ${formatSignedPct(adaptiveLiquidity.minSignedPct)}), reavaliado a cada ${adaptiveLiquidity.adaptEveryRounds} rodadas conforme a situação.`,
      accent: 'white',
    },
  ];

  // Chart SVG Geometry
  const chartW = 820;
  const chartH = 260;
  const padX = 54;
  const padY = 24;
  const plotW = chartW - padX * 2;
  const plotH = chartH - padY * 2;

  const chartSeries = useMemo(() => {
    const pts = analytics.points;
    if (chartView === 'bars') {
      const tradePts = pts.slice(1);
      const maxAbs = Math.max(
        100,
        ...tradePts.map((p) => Math.abs(p.houseDelta))
      );
      const zeroY = padY + plotH / 2;
      const barSlot = tradePts.length > 0 ? plotW / tradePts.length : plotW;
      const barW = Math.max(6, Math.min(34, barSlot * 0.62));
      return {
        type: 'bars' as const,
        zeroY,
        minVal: -maxAbs,
        maxVal: maxAbs,
        bars: tradePts.map((p, idx) => {
          const cx = padX + barSlot * idx + barSlot / 2;
          const h = (Math.abs(p.houseDelta) / maxAbs) * (plotH / 2 - 6);
          const y = p.houseDelta >= 0 ? zeroY - h : zeroY;
          return {
            point: p,
            x: cx - barW / 2,
            cx,
            y,
            w: barW,
            h: Math.max(2, h),
          };
        }),
      };
    }

    const tradePts = pts.slice(1);
    const candles = tradePts.map((p, idx) => {
      const prevCum = idx === 0 ? 0 : tradePts[idx - 1].cumulativePnL;
      const open = prevCum;
      const close = p.cumulativePnL;
      const body = Math.abs(close - open);
      const wickPad = Math.max(8, body * 0.28);
      const high = Math.max(open, close) + wickPad;
      const low = Math.min(open, close) - wickPad;
      return {
        point: p,
        open,
        close,
        high,
        low,
      };
    });

    const rawMin = Math.min(0, ...candles.map((c) => c.low));
    const rawMax = Math.max(0, ...candles.map((c) => c.high));
    const span = Math.max(100, rawMax - rawMin);
    const paddedMin = rawMin - span * 0.08;
    const paddedMax = rawMax + span * 0.08;
    const totalSpan = Math.max(1, paddedMax - paddedMin);

    const toY = (val: number) =>
      padY + ((paddedMax - val) / totalSpan) * plotH;

    const slotW = candles.length > 0 ? plotW / candles.length : plotW;
    const candleW = Math.max(8, Math.min(28, slotW * 0.56));
    const zeroY = toY(0);

    const candleItems = candles.map((c, idx) => {
      const cx = padX + slotW * idx + slotW / 2;
      const bodyTop = toY(Math.max(c.open, c.close));
      const bodyBot = toY(Math.min(c.open, c.close));
      return {
        point: c.point,
        cx,
        x: cx - candleW / 2,
        w: candleW,
        wickTopY: toY(c.high),
        wickBotY: toY(c.low),
        bodyY: bodyTop,
        bodyH: Math.max(3, bodyBot - bodyTop),
        isUp: c.close >= c.open,
      };
    });

    return {
      type: 'candles' as const,
      zeroY,
      minVal: rawMin,
      maxVal: rawMax,
      candleItems,
    };
  }, [analytics.points, chartView, plotH, plotW]);

  const activeHoverPoint =
    hoveredPointIdx !== null
      ? analytics.points[hoveredPointIdx] ?? null
      : analytics.points[analytics.points.length - 1] ?? null;

  const navItems: Array<{
    id: AdminSectionPage;
    label: string;
    meta: string;
    metaTone?: 'green' | 'red' | 'neutral';
    icon: typeof FaChartLine;
  }> = [
    {
      id: 'regimes',
      label: 'Modos & Liquidez',
      meta: regimeBadgeText,
      metaTone:
        config.marketRegime === 'bull_day'
          ? 'green'
          : config.marketRegime === 'bear_day'
          ? 'red'
          : 'neutral',
      icon: FaChartLine,
    },
    {
      id: 'pnl',
      label: 'Nosso PnL & Gráfico',
      meta: `${analytics.housePnL > 0 ? '+' : ''}${formatUsd(
        analytics.housePnL
      )}`,
      metaTone:
        analytics.housePnL > 0
          ? 'green'
          : analytics.housePnL < 0
          ? 'red'
          : 'neutral',
      icon: FaChartColumn,
    },
    {
      id: 'withdrawals',
      label: 'Saques IceBux',
      meta: `${config.withdrawalTiers.filter((t) => t.authorized).length} ativas`,
      metaTone: 'neutral',
      icon: FaWallet,
    },
    {
      id: 'gamepasses',
      label: 'Gamepasses Robux',
      meta: `${config.gamepasses.filter((g) => g.active).length} ativos`,
      metaTone: 'neutral',
      icon: FaGamepad,
    },
    {
      id: 'freemoney',
      label: 'Free Money & Slots',
      meta: `Máx 🧊 ${Math.round(config.freeMoneyMaxPrize ?? 500)}`,
      metaTone: 'neutral',
      icon: FaTicket,
    },
    {
      id: 'algorithm',
      label: 'Algoritmo & Limites',
      meta: `Payout ${config.payoutPct}%`,
      metaTone: 'neutral',
      icon: FaSliders,
    },
  ];

  return (
    <div className="min-h-screen w-full bg-[var(--k-bg)] text-[var(--k-text)]">
      <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-5 px-5 py-6">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-lg font-semibold tracking-tight text-white">
            Painel de Controle
          </h1>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--k-surface)] px-3.5 py-2 text-xs text-[var(--k-text-soft)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <FaMoon className="h-3.5 w-3.5" />
                  <span>Escuro</span>
                </>
              ) : (
                <>
                  <FaSun className="h-3.5 w-3.5" />
                  <span>Claro</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setResetNotice(null);
                setIsResetPanelOpen((prev) => !prev);
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs transition-colors cursor-pointer ${
                isResetPanelOpen
                  ? 'bg-[#DC2626]/20 text-[#EF4444] font-semibold ring-1 ring-[#EF4444]/40'
                  : 'bg-[var(--k-surface)] text-[#EF4444] hover:bg-[var(--k-hover)]'
              }`}
            >
              <FaTrash className="h-3.5 w-3.5" />
              <span>Zerar Tudo & Liquidez</span>
            </button>

            <button
              type="button"
              onClick={onResetConfig}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--k-surface)] px-3.5 py-2 text-xs text-[var(--k-text-soft)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
            >
              <FaRotateRight className="h-3.5 w-3.5" />
              <span>Restaurar padrões</span>
            </button>

            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--k-accent-blue)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--k-accent-blue-hover)] cursor-pointer"
            >
              <FaArrowLeft className="h-3.5 w-3.5" />
              <span>Voltar à plataforma</span>
            </button>
          </div>
        </header>

        {resetNotice && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[#15803D]/20 px-4 py-2.5 font-mono text-xs text-[#22C55E]">
            <span>{resetNotice}</span>
            <button
              type="button"
              onClick={() => setResetNotice(null)}
              className="text-[11px] text-[var(--k-text-soft)] hover:text-white cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )}

        {isResetPanelOpen && (
          <section className="rounded-2xl bg-[var(--k-surface)] p-5 ring-1 ring-[#EF4444]/40">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-white">
                Zerar Plataforma & Liquidez Inicial
              </h2>
              <button
                type="button"
                onClick={() => setIsResetPanelOpen(false)}
                className="text-xs text-[var(--k-text-muted)] hover:text-white cursor-pointer"
              >
                Fechar
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
              <div className="md:col-span-5 rounded-xl bg-[var(--k-recessed)] p-3.5">
                <label
                  htmlFor="cfg-initial-robux-liq"
                  className="block text-xs text-[var(--k-text-sec)]"
                >
                  Liquidez Inicial (Robux R$)
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[#22C55E]">
                    R$
                  </span>
                  <input
                    id="cfg-initial-robux-liq"
                    type="text"
                    inputMode="decimal"
                    value={initialLiquidityDraft}
                    onChange={(e) => {
                      const nextRaw = e.target.value.replace(',', '.');
                      if (/^\d*(\.\d*)?$/.test(nextRaw)) {
                        setInitialLiquidityDraft(nextRaw);
                      }
                    }}
                    placeholder="0"
                    className="w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                  />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[11px]">
                  {[0, 500, 1000, 5000, 10000].map((presetVal) => (
                    <button
                      key={presetVal}
                      type="button"
                      onClick={() => setInitialLiquidityDraft(String(presetVal))}
                      className="rounded-lg bg-[var(--k-surface)] px-2.5 py-1 text-[var(--k-text-sec)] hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
                    >
                      R$ {presetVal.toLocaleString('en-US')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-7 flex flex-col gap-3">
                <label className="flex items-center gap-2.5 rounded-xl bg-[var(--k-recessed)] px-3.5 py-2.5 text-xs text-[var(--k-text-soft)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={resetUserBalances}
                    onChange={(e) => setResetUserBalances(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#EF4444]"
                  />
                  <span>Zerar também os saldos da carteira (IceBux e Robux)</span>
                </label>

                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const clean = Math.max(
                        0,
                        Number((Number(initialLiquidityDraft) || 0).toFixed(2))
                      );
                      updateField('initialRobuxLiquidity', clean);
                      setInitialLiquidityDraft(String(clean));
                      setResetNotice(
                        `Liquidez inicial atualizada para ${formatRobux(clean)}.`
                      );
                      setIsResetPanelOpen(false);
                    }}
                    className="rounded-xl bg-[var(--k-recessed)] px-3.5 py-2 font-mono text-xs text-white transition-colors hover:bg-[var(--k-hover)] cursor-pointer"
                  >
                    Salvar Liquidez
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const clean = Math.max(
                        0,
                        Number((Number(initialLiquidityDraft) || 0).toFixed(2))
                      );
                      onResetPlatformAll({
                        initialRobuxLiquidity: clean,
                        resetUserBalances,
                      });
                      setInitialLiquidityDraft(String(clean));
                      setResetNotice(
                        `Plataforma zerada · Liquidez inicial em ${formatRobux(clean)}.`
                      );
                      setIsResetPanelOpen(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC2626] px-4 py-2 font-mono text-xs font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[#EF4444] cursor-pointer"
                  >
                    <FaTrash className="h-3.5 w-3.5" />
                    <span>Confirmar e Zerar Tudo</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Main Workspace: Vertical Left Navigation + Dedicated Page Content */}
        <div className="flex flex-col gap-6 md:flex-row md:items-start">
          {/* Vertical Sidebar Menu */}
          <aside
            aria-label="Menu do painel secreto"
            className="w-full shrink-0 md:w-[248px]"
          >
            <nav className="flex flex-col gap-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isSelected = activePage === item.id;
                const metaColor = isSelected
                  ? 'text-white/90'
                  : item.metaTone === 'green'
                  ? 'text-[#22C55E]'
                  : item.metaTone === 'red'
                  ? 'text-[#EF4444]'
                  : 'text-[var(--k-text-muted)]';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActivePage(item.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--k-accent-blue)] text-white'
                        : 'bg-[var(--k-surface)] text-[var(--k-text-sec)] hover:bg-[var(--k-hover)] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="text-xs font-semibold">
                        {item.label}
                      </span>
                    </span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${metaColor}`}
                    >
                      {item.meta}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Quick Live Snapshot under Vertical Nav */}
            <div className="mt-4 flex flex-col gap-2.5 rounded-2xl bg-[var(--k-surface)] p-4 font-mono text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--k-text-muted)]">Banca Robux</span>
                <span
                  className={`font-semibold tabular-nums ${
                    analytics.robuxBankroll > 0
                      ? 'text-[#22C55E]'
                      : analytics.robuxBankroll < 0
                      ? 'text-[#EF4444]'
                      : 'text-white'
                  }`}
                >
                  {formatRobux(analytics.robuxBankroll)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--k-text-muted)]">Nosso PnL</span>
                <span
                  className={`font-semibold tabular-nums ${
                    analytics.housePnL > 0
                      ? 'text-[#22C55E]'
                      : analytics.housePnL < 0
                      ? 'text-[#EF4444]'
                      : 'text-[var(--k-text-soft)]'
                  }`}
                >
                  {analytics.housePnL > 0 ? '+' : ''}
                  {formatUsd(analytics.housePnL)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--k-text-muted)]">Ops Abertas</span>
                <span className="tabular-nums text-[var(--k-text-soft)]">
                  {activeTradesCount}
                </span>
              </div>
            </div>
          </aside>

          {/* Dedicated Page Area */}
          <div className="min-w-0 flex-1 flex flex-col gap-5">
            {activePage === 'regimes' && (
              <>
                <section className="rounded-2xl bg-[var(--k-surface)] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold text-white">
                      Modo do Dia & Coleta de Liquidez
                    </h2>

                    <span className="rounded-lg bg-[var(--k-recessed)] px-3 py-1.5 font-mono text-xs text-[var(--k-text)]">
                      {regimeBadgeText}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {regimeOptions.map((opt) => {
                      const selected = config.marketRegime === opt.id;
                      const badgeColor = selected
                        ? 'text-white'
                        : opt.accent === 'red'
                        ? 'text-[#EF4444]'
                        : opt.accent === 'green'
                        ? 'text-[#22C55E]'
                        : opt.accent === 'white'
                        ? 'text-white'
                        : 'text-[var(--k-text-sec)]';

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateField('marketRegime', opt.id)}
                          className={`flex flex-col justify-between rounded-xl p-4 text-left transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[var(--k-accent-blue)] text-white'
                              : 'bg-[var(--k-recessed)] hover:bg-[var(--k-hover)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-white">
                              {opt.title}
                            </span>
                            <span
                              className={`font-mono text-xs font-semibold tabular-nums ${badgeColor}`}
                            >
                              {opt.badge}
                            </span>
                          </div>
                          <div
                            className={`mt-2.5 font-mono text-[11px] ${
                              selected ? 'text-white/85' : 'text-[var(--k-text-muted)]'
                            }`}
                          >
                            {selected ? 'Ativo agora' : 'Selecionar'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Configurable Bear Day & Bull Day Controls */}
                <section className="rounded-2xl bg-[var(--k-surface)] p-5">
                  <h3 className="text-sm font-semibold text-white">
                    Bear Day & Bull Day
                  </h3>

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-3 rounded-xl bg-[var(--k-recessed)] p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#EF4444]">
                          Bear Day
                        </span>
                        <span className="font-mono text-[11px] text-[var(--k-text-muted)]">
                          -{config.bearDayPenaltyPct}% · {config.bearDayChancePct}%
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="cfg-bear-pct"
                            className="block text-[11px] text-[var(--k-text-sec)]"
                          >
                            Redução (-%)
                          </label>
                          <EditableNumberInput
                            id="cfg-bear-pct"
                            min={0}
                            max={80}
                            value={config.bearDayPenaltyPct}
                            onCommit={(val) =>
                              updateField('bearDayPenaltyPct', val)
                            }
                            className="mt-1.5 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-[#EF4444] outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="cfg-bear-chance"
                            className="block text-[11px] text-[var(--k-text-sec)]"
                          >
                            Chance (%)
                          </label>
                          <EditableNumberInput
                            id="cfg-bear-chance"
                            min={0}
                            max={100}
                            value={config.bearDayChancePct}
                            onCommit={(val) =>
                              updateField('bearDayChancePct', val)
                            }
                            className="mt-1.5 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3 rounded-xl bg-[var(--k-recessed)] p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#22C55E]">
                          Bull Day (Touro)
                        </span>
                        <span className="font-mono text-[11px] text-[var(--k-text-muted)]">
                          +{config.bullDayBonusPct}% · {config.bullDayChancePct}%
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="cfg-bull-pct"
                            className="block text-[11px] text-[var(--k-text-sec)]"
                          >
                            Bônus (+%)
                          </label>
                          <EditableNumberInput
                            id="cfg-bull-pct"
                            min={0}
                            max={80}
                            value={config.bullDayBonusPct}
                            onCommit={(val) =>
                              updateField('bullDayBonusPct', val)
                            }
                            className="mt-1.5 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-[#22C55E] outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="cfg-bull-chance"
                            className="block text-[11px] text-[var(--k-text-sec)]"
                          >
                            Chance (%)
                          </label>
                          <EditableNumberInput
                            id="cfg-bull-chance"
                            min={0}
                            max={100}
                            value={config.bullDayChancePct}
                            onCommit={(val) =>
                              updateField('bullDayChancePct', val)
                            }
                            className="mt-1.5 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Complete Liquidity Collection Configuration */}
                <section className="rounded-2xl bg-[var(--k-surface)] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-white">
                      Coleta de Liquidez
                    </h3>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateField(
                            'liquidityStopOnTarget',
                            !config.liquidityStopOnTarget
                          )
                        }
                        className={`rounded-lg px-3 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                          config.liquidityStopOnTarget
                            ? 'bg-[#15803D]/25 text-[#22C55E]'
                            : 'bg-[var(--k-recessed)] text-white'
                        }`}
                      >
                        {config.liquidityStopOnTarget
                          ? 'Parar na meta'
                          : 'Contínuo'}
                      </button>

                      <button
                        type="button"
                        onClick={onResetLiquidityCollected}
                        className="rounded-lg bg-[var(--k-recessed)] px-3 py-1.5 font-mono text-xs text-[var(--k-text-soft)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
                      >
                        Zerar coleta
                      </button>
                    </div>
                  </div>

                  {/* Quick Range Shortcuts */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--k-recessed)] px-3.5 py-2.5">
                    <span className="text-xs text-[var(--k-text-sec)]">
                      Atalhos de Faixa Alvo (🧊)
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
                      {[
                        { label: '1 – 200', min: 1, max: 200 },
                        { label: '201 – 500', min: 201, max: 500 },
                        { label: '501 – 10,000', min: 501, max: 10000 },
                        { label: '1 – 10,000', min: 1, max: 10000 },
                      ].map((presetRange) => {
                        const isRangeActive =
                          config.liquidityMinAmount === presetRange.min &&
                          config.liquidityMaxAmount === presetRange.max;
                        return (
                          <button
                            key={presetRange.label}
                            type="button"
                            onClick={() =>
                              onChangeConfig({
                                ...config,
                                liquidityMinAmount: presetRange.min,
                                liquidityMaxAmount: presetRange.max,
                              })
                            }
                            className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                              isRangeActive
                                ? 'bg-[var(--k-accent-blue)] font-semibold text-white'
                                : 'bg-[var(--k-surface)] text-[var(--k-text-sec)] hover:bg-[var(--k-hover)] hover:text-white'
                            }`}
                          >
                            {presetRange.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Range Min, Range Max, Penalty % */}
                  <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                      <label
                        htmlFor="cfg-liq-min"
                        className="block text-xs text-[var(--k-text-sec)]"
                      >
                        Faixa Mínima Alvo (🧊)
                      </label>
                      <EditableNumberInput
                        id="cfg-liq-min"
                        min={1}
                        max={1_000_000}
                        value={config.liquidityMinAmount}
                        onCommit={(val) => {
                          const nextMax = Math.max(val, config.liquidityMaxAmount);
                          onChangeConfig({
                            ...config,
                            liquidityMinAmount: val,
                            liquidityMaxAmount: nextMax,
                          });
                        }}
                        className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                      />
                    </div>

                    <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                      <label
                        htmlFor="cfg-liq-max"
                        className="block text-xs text-[var(--k-text-sec)]"
                      >
                        Faixa Máxima Alvo (🧊)
                      </label>
                      <EditableNumberInput
                        id="cfg-liq-max"
                        min={1}
                        max={1_000_000}
                        value={config.liquidityMaxAmount}
                        onCommit={(val) => {
                          const clamped = Math.max(config.liquidityMinAmount, val);
                          updateField('liquidityMaxAmount', clamped);
                        }}
                        className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                      />
                    </div>

                    <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                      <label
                        htmlFor="cfg-liq-penalty"
                        className="block text-xs text-[var(--k-text-sec)]"
                      >
                        Redução Base (-%)
                      </label>
                      <div className="mt-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onChangeConfig({
                              ...config,
                              liquidityPenaltyPct: Math.max(
                                0,
                                config.liquidityPenaltyPct - 5
                              ),
                              liquidityLockedDeltaPct: null,
                            })
                          }
                          className="rounded-lg bg-[var(--k-surface)] px-2.5 py-2 font-mono text-xs text-[var(--k-text-sec)] hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
                        >
                          -5
                        </button>
                        <EditableNumberInput
                          id="cfg-liq-penalty"
                          min={0}
                          max={85}
                          value={config.liquidityPenaltyPct}
                          onCommit={(val) =>
                            onChangeConfig({
                              ...config,
                              liquidityPenaltyPct: val,
                              liquidityAdaptiveMaxPenaltyPct: Math.max(
                                val,
                                config.liquidityAdaptiveMaxPenaltyPct ?? val
                              ),
                              liquidityLockedDeltaPct: null,
                            })
                          }
                          className="w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-[#EF4444] outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = Math.min(85, config.liquidityPenaltyPct + 5);
                            onChangeConfig({
                              ...config,
                              liquidityPenaltyPct: next,
                              liquidityAdaptiveMaxPenaltyPct: Math.max(
                                next,
                                config.liquidityAdaptiveMaxPenaltyPct ?? next
                              ),
                              liquidityLockedDeltaPct: null,
                            });
                          }}
                          className="rounded-lg bg-[var(--k-surface)] px-2.5 py-2 font-mono text-xs text-[var(--k-text-sec)] hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
                        >
                          +5
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Adaptive Percentage Bounds (-Max Deficit to +/- Near Target) */}
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                      <label
                        htmlFor="cfg-liq-max-penalty"
                        className="block text-xs text-[var(--k-text-sec)]"
                      >
                        Redução Máx. em Déficit (-%)
                      </label>
                      <div className="mt-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onChangeConfig({
                              ...config,
                              liquidityAdaptiveMaxPenaltyPct: Math.max(
                                config.liquidityPenaltyPct,
                                (config.liquidityAdaptiveMaxPenaltyPct ??
                                  config.liquidityPenaltyPct) - 5
                              ),
                              liquidityLockedDeltaPct: null,
                            })
                          }
                          className="rounded-lg bg-[var(--k-surface)] px-2.5 py-2 font-mono text-xs text-[var(--k-text-sec)] hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
                        >
                          -5
                        </button>
                        <EditableNumberInput
                          id="cfg-liq-max-penalty"
                          min={0}
                          max={85}
                          value={
                            config.liquidityAdaptiveMaxPenaltyPct ??
                            Math.min(85, config.liquidityPenaltyPct + 15)
                          }
                          onCommit={(val) =>
                            onChangeConfig({
                              ...config,
                              liquidityAdaptiveMaxPenaltyPct: Math.max(
                                config.liquidityPenaltyPct,
                                val
                              ),
                              liquidityLockedDeltaPct: null,
                            })
                          }
                          className="w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-[#EF4444] outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onChangeConfig({
                              ...config,
                              liquidityAdaptiveMaxPenaltyPct: Math.min(
                                85,
                                (config.liquidityAdaptiveMaxPenaltyPct ??
                                  config.liquidityPenaltyPct) + 5
                              ),
                              liquidityLockedDeltaPct: null,
                            })
                          }
                          className="rounded-lg bg-[var(--k-surface)] px-2.5 py-2 font-mono text-xs text-[var(--k-text-sec)] hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
                        >
                          +5
                        </button>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                      <label
                        htmlFor="cfg-liq-min-signed"
                        className="block text-xs text-[var(--k-text-sec)]"
                      >
                        Ajuste Perto da Meta (-% ou +%)
                      </label>
                      <div className="mt-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onChangeConfig({
                              ...config,
                              liquidityAdaptiveMinPct: Math.max(
                                -85,
                                (config.liquidityAdaptiveMinPct ?? -6) - 5
                              ),
                              liquidityLockedDeltaPct: null,
                            })
                          }
                          className="rounded-lg bg-[var(--k-surface)] px-2.5 py-2 font-mono text-xs text-[#EF4444] hover:bg-[var(--k-hover)] cursor-pointer"
                        >
                          -5
                        </button>
                        <EditableNumberInput
                          id="cfg-liq-min-signed"
                          min={-85}
                          max={35}
                          allowNegative
                          value={config.liquidityAdaptiveMinPct ?? -6}
                          onCommit={(val) =>
                            onChangeConfig({
                              ...config,
                              liquidityAdaptiveMinPct: val,
                              liquidityLockedDeltaPct: null,
                            })
                          }
                          className={`w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)] ${
                            (config.liquidityAdaptiveMinPct ?? -6) > 0
                              ? 'text-[#22C55E]'
                              : (config.liquidityAdaptiveMinPct ?? -6) < 0
                              ? 'text-[#EF4444]'
                              : 'text-white'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onChangeConfig({
                              ...config,
                              liquidityAdaptiveMinPct: Math.min(
                                35,
                                (config.liquidityAdaptiveMinPct ?? -6) + 5
                              ),
                              liquidityLockedDeltaPct: null,
                            })
                          }
                          className="rounded-lg bg-[var(--k-surface)] px-2.5 py-2 font-mono text-xs text-[#22C55E] hover:bg-[var(--k-hover)] cursor-pointer"
                        >
                          +5
                        </button>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[var(--k-recessed)] p-3.5 flex flex-col justify-between gap-2">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs text-[var(--k-text-sec)]">
                            Ajuste Adaptativo Atual
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const fresh = computeAdaptiveLiquidityStatus(
                                config,
                                analytics.housePnL,
                                houseLedger,
                                { ignoreLocked: true }
                              );
                              updateField(
                                'liquidityLockedDeltaPct',
                                fresh.situationalDeltaPct
                              );
                            }}
                            className="rounded-md bg-[var(--k-surface)] px-2 py-1 font-mono text-[10px] text-[var(--k-text-soft)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
                          >
                            Reavaliar
                          </button>
                        </div>
                        <div
                          className={`mt-1.5 font-mono text-lg font-semibold tabular-nums ${
                            adaptiveLiquidity.targetReached ||
                            adaptiveLiquidity.effectiveDeltaPct > 0
                              ? 'text-[#22C55E]'
                              : adaptiveLiquidity.effectiveDeltaPct < 0
                              ? 'text-[#EF4444]'
                              : 'text-white'
                          }`}
                        >
                          {adaptiveDeltaText}
                        </div>
                      </div>
                      <div className="font-mono text-[10px] leading-relaxed text-[var(--k-text-muted)]">
                        <div>{adaptiveLiquidity.phaseLabel}</div>
                        <div>
                          Bloco {adaptiveLiquidity.roundInBlock}/
                          {adaptiveLiquidity.adaptEveryRounds} ·{' '}
                          {adaptiveLiquidity.blockWins}G /{' '}
                          {adaptiveLiquidity.blockLosses}P
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Trigger Mode (Chance % vs Cycle X of Y) */}
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                      <div className="text-xs text-[var(--k-text-sec)]">
                        Acionamento na Faixa
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-lg bg-[var(--k-surface)] p-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateField('liquidityTriggerMode', 'chance')
                          }
                          className={`rounded-md py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                            config.liquidityTriggerMode === 'chance'
                              ? 'bg-[var(--k-accent-blue)] font-semibold text-white'
                              : 'text-[var(--k-text-sec)] hover:text-white'
                          }`}
                        >
                          Chance (%)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateField('liquidityTriggerMode', 'cycle')
                          }
                          className={`rounded-md py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                            config.liquidityTriggerMode === 'cycle'
                              ? 'bg-[var(--k-accent-blue)] font-semibold text-white'
                              : 'text-[var(--k-text-sec)] hover:text-white'
                          }`}
                        >
                          Ciclo (X/Y)
                        </button>
                      </div>
                    </div>

                    {config.liquidityTriggerMode === 'chance' ? (
                      <div className="rounded-xl bg-[var(--k-recessed)] p-3.5 sm:col-span-2">
                        <label
                          htmlFor="cfg-liq-chance"
                          className="block text-xs text-[var(--k-text-sec)]"
                        >
                          Chance de Aplicar Coleta na Faixa (%)
                        </label>
                        <EditableNumberInput
                          id="cfg-liq-chance"
                          min={0}
                          max={100}
                          value={config.liquidityTriggerChancePct}
                          onCommit={(val) =>
                            updateField('liquidityTriggerChancePct', val)
                          }
                          className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)] sm:max-w-[220px]"
                        />
                      </div>
                    ) : (
                      <>
                        <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                          <label
                            htmlFor="cfg-liq-hits"
                            className="block text-xs text-[var(--k-text-sec)]"
                          >
                            Entradas Afetadas (X)
                          </label>
                          <EditableNumberInput
                            id="cfg-liq-hits"
                            min={0}
                            max={20}
                            value={config.liquidityCycleHits}
                            onCommit={(val) =>
                              updateField(
                                'liquidityCycleHits',
                                Math.min(val, config.liquidityCycleTotal)
                              )
                            }
                            className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-[#EF4444] outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                          />
                        </div>
                        <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                          <label
                            htmlFor="cfg-liq-total"
                            className="block text-xs text-[var(--k-text-sec)]"
                          >
                            Ciclo Total de Entradas (Y)
                          </label>
                          <EditableNumberInput
                            id="cfg-liq-total"
                            min={1}
                            max={20}
                            value={config.liquidityCycleTotal}
                            onCommit={(val) => {
                              const nextHits = Math.min(
                                config.liquidityCycleHits,
                                val
                              );
                              onChangeConfig({
                                ...config,
                                liquidityCycleTotal: val,
                                liquidityCycleHits: nextHits,
                                liquidityCycleIndex:
                                  config.liquidityCycleIndex % val,
                              });
                            }}
                            className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  {/* Target Amount, Adaptation Interval & Collected */}
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                      <label
                        htmlFor="cfg-liq-target"
                        className="block text-xs text-[var(--k-text-sec)]"
                      >
                        Meta de PnL para Coletar (🧊)
                      </label>
                      <EditableNumberInput
                        id="cfg-liq-target"
                        min={10}
                        max={100_000_000}
                        value={config.liquidityTargetAmount}
                        onCommit={(val) =>
                          onChangeConfig({
                            ...config,
                            liquidityTargetAmount: val,
                            liquidityLockedDeltaPct: null,
                          })
                        }
                        className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                      />
                    </div>

                    <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                      <label
                        htmlFor="cfg-liq-adapt-rounds"
                        className="block text-xs text-[var(--k-text-sec)]"
                      >
                        Adaptar a cada (rodadas)
                      </label>
                      <EditableNumberInput
                        id="cfg-liq-adapt-rounds"
                        min={1}
                        max={20}
                        value={config.liquidityAdaptEveryRounds ?? 5}
                        onCommit={(val) =>
                          onChangeConfig({
                            ...config,
                            liquidityAdaptEveryRounds: val,
                            liquidityLockedDeltaPct: null,
                          })
                        }
                        className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                      />
                      <div className="mt-1 font-mono text-[10px] text-[var(--k-text-muted)]">
                        Faltam {adaptiveLiquidity.roundsRemainingToAdapt} para recalcular
                      </div>
                    </div>

                    <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                      <div className="text-xs text-[var(--k-text-sec)]">
                        Coletado na Meta
                      </div>
                      <div
                        className={`mt-2 font-mono text-lg font-semibold tabular-nums ${
                          config.liquidityCollectedAmount > 0
                            ? 'text-[#22C55E]'
                            : config.liquidityCollectedAmount < 0
                            ? 'text-[#EF4444]'
                            : 'text-white'
                        }`}
                      >
                        {config.liquidityCollectedAmount > 0 ? '+' : ''}
                        {formatUsd(config.liquidityCollectedAmount)}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-[var(--k-text-muted)]">
                        {adaptiveLiquidity.targetReached
                          ? 'Meta atingida'
                          : `Falta ${formatUsd(adaptiveLiquidity.remainingAmount)}`}
                      </div>
                    </div>
                  </div>

                  {/* Progress & Live Cycle / Chance Preview */}
                  <div className="mt-4 rounded-xl bg-[var(--k-recessed)] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--k-text-soft)]">
                        {config.marketRegime === 'liquidity_collect'
                          ? targetActive
                            ? `Coletando na faixa 🧊 ${config.liquidityMinAmount.toLocaleString(
                                'en-US'
                              )}–${config.liquidityMaxAmount.toLocaleString(
                                'en-US'
                              )} (${adaptiveDeltaText})`
                            : 'Meta atingida'
                          : 'Modo desativado'}
                      </span>
                      <span className="font-mono tabular-nums text-[var(--k-text-sec)]">
                        {config.liquidityStopOnTarget
                          ? `${Math.round(liquidityProgressPct)}% da meta`
                          : 'Contínuo'}
                      </span>
                    </div>
                    <div className="mt-2.5 h-2 w-full rounded-full bg-[var(--k-progress-track)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          config.marketRegime === 'liquidity_collect'
                            ? 'bg-[#22C55E]'
                            : 'bg-[var(--k-border-hover)]'
                        }`}
                        style={{
                          width: `${
                            config.liquidityStopOnTarget
                              ? liquidityProgressPct
                              : 100
                          }%`,
                        }}
                      />
                    </div>

                    {config.liquidityTriggerMode === 'cycle' && (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-[var(--k-text-sec)]">
                          Sequência do ciclo ({safeCycleHits}/{safeCycleTotal}):
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                          {Array.from({ length: safeCycleTotal }).map(
                            (_, slot) => {
                              const isHit = isLiquidityCollectHit(
                                slot,
                                safeCycleHits,
                                safeCycleTotal
                              );
                              const isCurrent = slot === currentCycleSlot;
                              return (
                                <span
                                  key={slot}
                                  className={`border px-2.5 py-1 ${
                                    isCurrent
                                      ? 'border-white bg-[var(--k-active)] text-white font-semibold'
                                      : 'border-[var(--k-border)] bg-[var(--k-surface)] text-[var(--k-text-muted)]'
                                  }`}
                                >
                                  {slot + 1}:{' '}
                                  <span
                                    className={
                                      isHit
                                        ? adaptiveLiquidity.effectiveDeltaPct > 0
                                          ? 'text-[#22C55E]'
                                          : 'text-[#EF4444]'
                                        : 'text-[var(--k-text-soft)]'
                                    }
                                  >
                                    {isHit ? adaptiveDeltaText : 'Normal'}
                                  </span>
                                </span>
                              );
                            }
                          )}
                        </div>
                      </div>
                    )}

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 font-mono text-xs tabular-nums">
                      {previewRows.map((row) => {
                        const inRange = isAmountInLiquidityRange(
                          row.sampleAmount,
                          config
                        );
                        const adjusted = Math.max(
                          5,
                          Math.min(
                            95,
                            row.base + adaptiveLiquidity.effectiveDeltaPct
                          )
                        );
                        const deltaColor =
                          adjusted > row.base
                            ? 'text-[#22C55E]'
                            : adjusted < row.base
                            ? 'text-[#EF4444]'
                            : 'text-white';
                        return (
                          <div
                            key={row.label}
                            className="bg-[var(--k-surface)] p-3 flex items-center justify-between gap-2"
                          >
                            <span className="text-[var(--k-text-sec)]">
                              {row.label}
                            </span>
                            {inRange && !adaptiveLiquidity.targetReached ? (
                              <span className={`font-semibold ${deltaColor}`}>
                                {adjusted}% · {row.base}%
                              </span>
                            ) : (
                              <span className="font-semibold text-white">
                                {row.base}% ({adaptiveLiquidity.targetReached ? 'Meta OK' : 'Fora'})
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>
              </>
            )}

            {activePage === 'pnl' && (
              <>
                <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-2xl bg-[var(--k-surface)] p-4">
                    <div className="text-xs text-[var(--k-text-sec)]">
                      Nosso PnL (Lucro Atual)
                    </div>
                    <div
                      className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                        analytics.housePnL > 0
                          ? 'text-[#22C55E]'
                          : analytics.housePnL < 0
                          ? 'text-[#EF4444]'
                          : 'text-white'
                      }`}
                    >
                      {analytics.housePnL > 0 ? '+' : ''}
                      {formatUsd(analytics.housePnL)}
                    </div>
                    <div className="mt-1.5 font-mono text-[11px] text-[var(--k-text-muted)]">
                      {analytics.totalTrades} ops fechadas · {activeTradesCount}{' '}
                      aberta(s)
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[var(--k-surface)] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[var(--k-text-sec)]">
                        Banca em Robux
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setResetNotice(null);
                          setIsResetPanelOpen(true);
                        }}
                        className="font-mono text-[11px] text-[var(--k-text-muted)] hover:text-white cursor-pointer"
                      >
                        Definir / Zerar
                      </button>
                    </div>
                    <div
                      className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                        analytics.robuxBankroll > 0
                          ? 'text-[#22C55E]'
                          : analytics.robuxBankroll < 0
                          ? 'text-[#EF4444]'
                          : 'text-white'
                      }`}
                    >
                      {formatRobux(analytics.robuxBankroll)}
                    </div>
                    <div className="mt-1.5 font-mono text-[11px] text-[var(--k-text-muted)]">
                      Inicial {formatRobux(analytics.initialRobux)} · Entradas{' '}
                      {formatRobux(analytics.totalDeposited)} · Saídas{' '}
                      {formatRobux(analytics.totalWithdrawn)}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[var(--k-surface)] p-4">
                    <div className="text-xs text-[var(--k-text-sec)]">
                      Retenção da Plataforma
                    </div>
                    <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-white">
                      {analytics.houseWinRatePct}%
                    </div>
                    <div className="mt-1.5 font-mono text-[11px] text-[var(--k-text-muted)]">
                      Volume: {formatUsd(analytics.totalVolume)}
                    </div>
                  </div>
                </section>

                <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl bg-[var(--k-surface)] p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--k-text-sec)]">
                        Perdas dos Usuários (Ganho da Casa)
                      </span>
                      <span className="font-mono text-xs text-[var(--k-text-muted)]">
                        {analytics.userLossesCount} ops
                      </span>
                    </div>
                    <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-[#22C55E]">
                      +{formatUsd(analytics.userLossesTotal)}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[var(--k-surface)] p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--k-text-sec)]">
                        Ganhos dos Usuários (Pago pela Casa)
                      </span>
                      <span className="font-mono text-xs text-[var(--k-text-muted)]">
                        {analytics.userWinsCount} ops
                      </span>
                    </div>
                    <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-[#EF4444]">
                      -{formatUsd(analytics.userWinsTotal)}
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl bg-[var(--k-surface)] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-white">
                        Gráfico — Nosso PnL
                      </h2>
                      <p className="mt-1 font-mono text-xs tabular-nums text-[var(--k-text-sec)]">
                        {activeHoverPoint
                          ? activeHoverPoint.index === 0
                            ? 'Base · 🧊 0.00'
                            : `Op ${activeHoverPoint.label} (${
                                activeHoverPoint.symbol
                              }) · Usuário ${
                                activeHoverPoint.userStatus
                              } (${formatUsd(activeHoverPoint.stake)}) · Casa ${
                                activeHoverPoint.houseDelta >= 0 ? '+' : ''
                              }${formatUsd(
                                activeHoverPoint.houseDelta
                              )} · Acumulado ${
                                activeHoverPoint.cumulativePnL >= 0 ? '+' : ''
                              }${formatUsd(activeHoverPoint.cumulativePnL)}`
                          : 'Nenhuma operação liquidada'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 rounded-xl bg-[var(--k-recessed)] p-1">
                      <button
                        type="button"
                        onClick={() => setChartView('candles')}
                        className={`rounded-lg px-3 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                          chartView === 'candles'
                            ? 'bg-[var(--k-accent-blue)] text-white font-semibold'
                            : 'text-[var(--k-text-sec)] hover:text-white'
                        }`}
                      >
                        Velas PnL
                      </button>
                      <button
                        type="button"
                        onClick={() => setChartView('bars')}
                        className={`rounded-lg px-3 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                          chartView === 'bars'
                            ? 'bg-[var(--k-accent-blue)] text-white font-semibold'
                            : 'text-[var(--k-text-sec)] hover:text-white'
                        }`}
                      >
                        Perdas / Ganhos
                      </button>
                    </div>
                  </div>

                  {analytics.totalTrades === 0 ? (
                    <div className="mt-4 flex h-[220px] items-center justify-center rounded-xl bg-[var(--k-recessed)] text-xs text-[var(--k-text-muted)]">
                      Nenhuma operação finalizada ainda.
                    </div>
                  ) : (
                    <div className="mt-4 rounded-xl bg-[var(--k-recessed)] p-3">
                      <svg
                        viewBox={`0 0 ${chartW} ${chartH}`}
                        className="h-[240px] w-full select-none"
                        onMouseLeave={() => setHoveredPointIdx(null)}
                      >
                        <line
                          x1={padX}
                          x2={chartW - padX}
                          y1={chartSeries.zeroY}
                          y2={chartSeries.zeroY}
                          stroke="var(--k-border)"
                          strokeDasharray="4 4"
                          strokeWidth="1"
                        />
                        <text
                          x={6}
                          y={chartSeries.zeroY + 4}
                          fill="var(--k-text-muted)"
                          fontSize="10"
                          fontFamily="monospace"
                        >
                          🧊 0
                        </text>

                        {chartSeries.type === 'candles' ? (
                          chartSeries.candleItems.map((c) => {
                            const isHovered =
                              hoveredPointIdx === c.point.index;
                            const color = c.isUp ? '#22C55E' : '#EF4444';
                            return (
                              <g
                                key={c.point.index}
                                onMouseEnter={() =>
                                  setHoveredPointIdx(c.point.index)
                                }
                                className="cursor-pointer"
                              >
                                <line
                                  x1={c.cx}
                                  x2={c.cx}
                                  y1={c.wickTopY}
                                  y2={c.wickBotY}
                                  stroke={color}
                                  strokeWidth="1.5"
                                  opacity={isHovered ? 1 : 0.85}
                                />
                                <rect
                                  x={c.x}
                                  y={c.bodyY}
                                  width={c.w}
                                  height={c.bodyH}
                                  fill={color}
                                  opacity={isHovered ? 1 : 0.88}
                                />
                                <rect
                                  x={c.cx - Math.max(10, c.w / 2)}
                                  y={padY}
                                  width={Math.max(20, c.w)}
                                  height={plotH}
                                  fill="transparent"
                                />
                              </g>
                            );
                          })
                        ) : (
                          chartSeries.bars.map((bar) => {
                            const isPos = bar.point.houseDelta >= 0;
                            const isHovered =
                              hoveredPointIdx === bar.point.index;
                            return (
                              <g
                                key={bar.point.index}
                                onMouseEnter={() =>
                                  setHoveredPointIdx(bar.point.index)
                                }
                                className="cursor-pointer"
                              >
                                <rect
                                  x={bar.x}
                                  y={bar.y}
                                  width={bar.w}
                                  height={bar.h}
                                  fill={isPos ? '#22C55E' : '#EF4444'}
                                  opacity={isHovered ? 1 : 0.82}
                                />
                              </g>
                            );
                          })
                        )}

                        <text
                          x={6}
                          y={padY + 4}
                          fill="var(--k-text-muted)"
                          fontSize="10"
                          fontFamily="monospace"
                        >
                          {formatUsd(chartSeries.maxVal)}
                        </text>
                        <text
                          x={6}
                          y={chartH - padY + 4}
                          fill="var(--k-text-muted)"
                          fontSize="10"
                          fontFamily="monospace"
                        >
                          {formatUsd(chartSeries.minVal)}
                        </text>
                      </svg>
                    </div>
                  )}

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="flex items-center justify-between rounded-xl bg-[var(--k-recessed)] px-3.5 py-2.5 font-mono text-xs">
                      <span className="text-[var(--k-text-sec)]">Depósitos Robux</span>
                      <span className="text-[#22C55E] tabular-nums">
                        +{formatRobux(analytics.totalDeposited)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-[var(--k-recessed)] px-3.5 py-2.5 font-mono text-xs">
                      <span className="text-[var(--k-text-sec)]">Saques Robux Pagos</span>
                      <span className="text-[#EF4444] tabular-nums">
                        -{formatRobux(analytics.totalWithdrawn)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-[var(--k-recessed)] px-3.5 py-2.5 font-mono text-xs">
                      <span className="text-[var(--k-text-sec)]">Saldo Banca Robux</span>
                      <span className="text-white tabular-nums">
                        {formatRobux(analytics.robuxBankroll)}
                      </span>
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl bg-[var(--k-surface)] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold text-white">
                      Registro de Operações ({analytics.totalTrades})
                    </h2>
                    <div className="flex items-center gap-3">
                      {transactions.length > 0 && (
                        <button
                          type="button"
                          onClick={onClearTransactions}
                          className="text-xs text-[var(--k-text-sec)] transition-colors hover:text-white cursor-pointer"
                        >
                          Zerar depósitos/saques
                        </button>
                      )}
                      {analytics.totalTrades > 0 && (
                        <button
                          type="button"
                          onClick={onResetHouseLedger}
                          className="text-xs text-[#EF4444] transition-colors hover:text-white cursor-pointer"
                        >
                          Zerar lucro e PnL
                        </button>
                      )}
                    </div>
                  </div>

                  {analytics.totalTrades === 0 ? (
                    <div className="mt-3 rounded-xl bg-[var(--k-recessed)] px-4 py-6 text-center text-xs text-[var(--k-text-muted)]">
                      Nenhuma operação finalizada.
                    </div>
                  ) : (
                    <div className="mt-3 overflow-x-auto rounded-xl bg-[var(--k-recessed)] p-3">
                      <table className="w-full min-w-[600px] border-collapse text-left font-mono text-xs tabular-nums">
                        <thead>
                          <tr className="text-[var(--k-text-muted)]">
                            <th className="py-1.5 font-medium">Ativo</th>
                            <th className="py-1.5 font-medium">Lado</th>
                            <th className="py-1.5 text-right font-medium">
                              Entrada
                            </th>
                            <th className="py-1.5 text-right font-medium">
                              Usuário
                            </th>
                            <th className="py-1.5 text-right font-medium">
                              Nosso PnL
                            </th>
                            <th className="py-1.5 text-right font-medium">
                              Horário
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {houseLedger.map((trade) => {
                            const houseDelta = -trade.profit;
                            return (
                              <tr key={trade.id} className="text-[var(--k-text-row)]">
                                <td className="py-2">{trade.symbol}</td>
                                <td className="py-2 text-[var(--k-text-sec)]">
                                  {trade.side === 'CALL' ? 'ACIMA' : 'ABAIXO'}
                                </td>
                                <td className="py-2 text-right">
                                  {formatUsd(trade.amount)}
                                </td>
                                <td
                                  className={`py-2 text-right ${
                                    trade.status === 'GANHO'
                                      ? 'text-[#22C55E]'
                                      : 'text-[#EF4444]'
                                  }`}
                                >
                                  {trade.status}
                                </td>
                                <td
                                  className={`py-2 text-right font-semibold ${
                                    houseDelta > 0
                                      ? 'text-[#22C55E]'
                                      : houseDelta < 0
                                      ? 'text-[#EF4444]'
                                      : 'text-[var(--k-text-sec)]'
                                  }`}
                                >
                                  {houseDelta > 0 ? '+' : ''}
                                  {formatUsd(houseDelta)}
                                </td>
                                <td className="py-2 text-right text-[var(--k-text-muted)]">
                                  {new Date(trade.closedAt).toLocaleTimeString(
                                    'pt-BR',
                                    {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                      second: '2-digit',
                                    }
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            )}

            {activePage === 'withdrawals' && (
              <>
                <section className="rounded-2xl bg-[var(--k-surface)] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold text-white">
                      Faixas de Saque (IceBux)
                    </h2>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setAllTiers(true)}
                        className="rounded-lg bg-[var(--k-recessed)] px-3 py-1.5 font-mono text-[11px] text-[#22C55E] transition-colors hover:bg-[var(--k-hover)] cursor-pointer"
                      >
                        Autorizar todas
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllTiers(false)}
                        className="rounded-lg bg-[var(--k-recessed)] px-3 py-1.5 font-mono text-[11px] text-[#EF4444] transition-colors hover:bg-[var(--k-hover)] cursor-pointer"
                      >
                        Bloquear todas
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-2.5">
                    {config.withdrawalTiers.length === 0 ? (
                      <div className="rounded-xl bg-[var(--k-recessed)] px-4 py-5 text-center text-xs text-[var(--k-text-muted)]">
                        Nenhuma faixa cadastrada.
                      </div>
                    ) : (
                      config.withdrawalTiers.map((tier) => (
                        <div
                          key={tier.id}
                          className="grid grid-cols-1 gap-3 rounded-xl bg-[var(--k-recessed)] p-3 sm:grid-cols-12 sm:items-center"
                        >
                          <div className="sm:col-span-4 flex items-center gap-2">
                            <span className="font-mono text-[11px] text-[var(--k-text-muted)] w-10">
                              Mín 🧊
                            </span>
                            <EditableNumberInput
                              min={1}
                              max={100_000_000}
                              value={tier.minAmount}
                              onCommit={(val) =>
                                updateTierBound(tier.id, 'minAmount', val)
                              }
                              ariaLabel="Valor mínimo da faixa"
                              className="w-full rounded-lg bg-[var(--k-surface)] px-2.5 py-1.5 font-mono text-xs tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                            />
                          </div>

                          <div className="sm:col-span-4 flex items-center gap-2">
                            <span className="font-mono text-[11px] text-[var(--k-text-muted)] w-10">
                              Máx 🧊
                            </span>
                            <EditableNumberInput
                              min={1}
                              max={100_000_000}
                              value={tier.maxAmount}
                              onCommit={(val) =>
                                updateTierBound(tier.id, 'maxAmount', val)
                              }
                              ariaLabel="Valor máximo da faixa"
                              className="w-full rounded-lg bg-[var(--k-surface)] px-2.5 py-1.5 font-mono text-xs tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                            />
                          </div>

                          <div className="sm:col-span-4 flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => toggleTierAuthorized(tier.id)}
                              className={`min-w-[110px] rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                                tier.authorized
                                  ? 'bg-[#15803D]/25 text-[#22C55E]'
                                  : 'bg-[#DC2626]/20 text-[#EF4444]'
                              }`}
                            >
                              {tier.authorized ? 'Autorizada' : 'Bloqueada'}
                            </button>

                            <button
                              type="button"
                              onClick={() => removeTier(tier.id)}
                              aria-label="Remover faixa"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--k-surface)] text-[var(--k-text-muted)] transition-colors hover:text-[#EF4444] cursor-pointer"
                            >
                              <FaTrash className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <form
                    onSubmit={handleAddTier}
                    className="mt-4 flex flex-wrap items-end gap-3 pt-1"
                  >
                    <div className="w-36">
                      <label
                        htmlFor="new-tier-min"
                        className="block font-mono text-[11px] text-[var(--k-text-muted)]"
                      >
                        Novo mínimo (🧊)
                      </label>
                      <input
                        id="new-tier-min"
                        type="number"
                        min={1}
                        value={newMin}
                        onChange={(e) => setNewMin(e.target.value)}
                        placeholder="Ex: 500"
                        className="mt-1 w-full rounded-lg bg-[var(--k-recessed)] px-2.5 py-2 font-mono text-xs tabular-nums text-white outline-none placeholder:text-[var(--k-text-dim)] focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                      />
                    </div>

                    <div className="w-36">
                      <label
                        htmlFor="new-tier-max"
                        className="block font-mono text-[11px] text-[var(--k-text-muted)]"
                      >
                        Novo máximo (🧊)
                      </label>
                      <input
                        id="new-tier-max"
                        type="number"
                        min={1}
                        value={newMax}
                        onChange={(e) => setNewMax(e.target.value)}
                        placeholder="Ex: 1000"
                        className="mt-1 w-full rounded-lg bg-[var(--k-recessed)] px-2.5 py-2 font-mono text-xs tabular-nums text-white outline-none placeholder:text-[var(--k-text-dim)] focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                      />
                    </div>

                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--k-accent-green)] px-4 py-2 text-xs font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] cursor-pointer"
                    >
                      <FaPlus className="h-3.5 w-3.5" />
                      <span>Adicionar faixa</span>
                    </button>

                    {tierError && (
                      <span className="text-xs text-[#EF4444]">{tierError}</span>
                    )}
                  </form>
                </section>

                <section className="border border-[var(--k-border)] bg-[var(--k-surface)] p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold text-white">
                      Registro de Depósitos e Saques IceBux ({transactions.length})
                    </h2>
                    {transactions.length > 0 && (
                      <button
                        type="button"
                        onClick={onClearTransactions}
                        className="text-xs text-[var(--k-text-sec)] transition-colors hover:text-white cursor-pointer"
                      >
                        Limpar registro
                      </button>
                    )}
                  </div>

                  {transactions.length === 0 ? (
                    <div className="mt-3 bg-[var(--k-recessed)] px-4 py-6 text-center text-xs text-[var(--k-text-muted)]">
                      Nenhuma solicitação de depósito ou saque registrada ainda.
                    </div>
                  ) : (
                    <div className="mt-3 overflow-x-auto bg-[var(--k-recessed)] p-3">
                      <table className="w-full min-w-[540px] border-collapse text-left font-mono text-xs tabular-nums">
                        <thead>
                          <tr className="text-[var(--k-text-muted)]">
                            <th className="py-1.5 font-medium">Tipo</th>
                            <th className="py-1.5 font-medium">Usuário</th>
                            <th className="py-1.5 text-right font-medium">
                              Valor
                            </th>
                            <th className="py-1.5 text-right font-medium">
                              Status
                            </th>
                            <th className="py-1.5 text-right font-medium">
                              Horário
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {transactions.map((tx) => (
                            <tr key={tx.id} className="text-[var(--k-text-row)]">
                              <td className="py-2">
                                {tx.type === 'DEPOSIT'
                                  ? 'Depósito'
                                  : 'Saque IceBux'}
                              </td>
                              <td className="py-2 text-[var(--k-text-sec)]">
                                {tx.robuxUsername || '—'}
                              </td>
                              <td className="py-2 text-right">
                                {formatUsd(tx.amount)}
                              </td>
                              <td
                                className={`py-2 text-right font-semibold ${
                                  tx.status === 'APROVADO'
                                    ? 'text-[#22C55E]'
                                    : 'text-[#EF4444]'
                                }`}
                              >
                                {tx.status}
                              </td>
                              <td className="py-2 text-right text-[var(--k-text-muted)]">
                                {new Date(tx.createdAt).toLocaleTimeString(
                                  'pt-BR',
                                  {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    second: '2-digit',
                                  }
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            )}

            {activePage === 'gamepasses' && (() => {
              const selectedAccount =
                robuxAccounts.find((a) => a.id === effectiveSelectedAccountId) ??
                null;
              const scopedGamepasses = selectedAccount
                ? config.gamepasses.filter(
                    (g) => g.accountId === selectedAccount.id
                  )
                : config.gamepasses;
              const unassignedGamepasses = selectedAccount
                ? config.gamepasses.filter((g) => !g.accountId)
                : [];
              const scopedIds = scopedGamepasses.map((g) => g.id);

              return (
                <>
                  {/* Accounts per day (1 conta por dia) */}
                  <section className="rounded-2xl bg-[var(--k-surface)] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-sm font-semibold text-white">
                        Contas Roblox (1 conta por dia)
                      </h2>
                      <span className="rounded-lg bg-[var(--k-recessed)] px-3 py-1 font-mono text-xs text-[var(--k-text)]">
                        {robuxAccounts.length} conta(s)
                      </span>
                    </div>

                    <form
                      onSubmit={handleAddRobuxAccount}
                      className="mt-4 grid grid-cols-1 gap-3 rounded-xl bg-[var(--k-recessed)] p-3.5 sm:grid-cols-12 sm:items-end"
                    >
                      <div className="sm:col-span-5">
                        <label
                          htmlFor="acc-new-user"
                          className="block font-mono text-[11px] text-[var(--k-text-muted)]"
                        >
                          Usuário Roblox
                        </label>
                        <input
                          id="acc-new-user"
                          type="text"
                          maxLength={32}
                          value={newAccUsername}
                          onChange={(e) => setNewAccUsername(e.target.value)}
                          placeholder="Ex: KronoVault_Dia1"
                          className="mt-1.5 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 text-xs text-white outline-none placeholder:text-[var(--k-text-dim)] focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <label
                          htmlFor="acc-new-day"
                          className="block font-mono text-[11px] text-[var(--k-text-muted)]"
                        >
                          Dia / Etiqueta (opcional)
                        </label>
                        <input
                          id="acc-new-day"
                          type="text"
                          maxLength={24}
                          value={newAccDayLabel}
                          onChange={(e) => setNewAccDayLabel(e.target.value)}
                          placeholder="Ex: Segunda / Conta #1"
                          className="mt-1.5 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 text-xs text-white outline-none placeholder:text-[var(--k-text-dim)] focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <button
                          type="submit"
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--k-accent-green)] px-3 py-2 text-xs font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] cursor-pointer"
                        >
                          <FaPlus className="h-3.5 w-3.5" />
                          <span>Adicionar Conta</span>
                        </button>
                      </div>

                      {accountError && (
                        <div className="sm:col-span-12 text-xs text-[#EF4444]">
                          {accountError}
                        </div>
                      )}
                    </form>

                    <div className="mt-4 flex flex-col gap-2">
                      {robuxAccounts.length === 0 ? (
                        <div className="rounded-xl bg-[var(--k-recessed)] px-4 py-5 text-center text-xs text-[var(--k-text-muted)]">
                          Nenhuma conta cadastrada. Crie uma conta acima para separar os gamepasses por dia.
                        </div>
                      ) : (
                        robuxAccounts.map((acc) => {
                          const isSelected = acc.id === effectiveSelectedAccountId;
                          const isDayAccount =
                            config.activeRobuxAccountId === acc.id;
                          const countPasses = config.gamepasses.filter(
                            (g) => g.accountId === acc.id && g.active
                          ).length;

                          return (
                            <div
                              key={acc.id}
                              onClick={() => setSelectedAccountId(acc.id)}
                              className={`grid grid-cols-1 gap-3 rounded-xl p-3 sm:grid-cols-12 sm:items-center cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-[var(--k-active)] ring-1 ring-[var(--k-accent-blue)]'
                                  : 'bg-[var(--k-recessed)] hover:bg-[var(--k-hover)]'
                              }`}
                            >
                              <div className="sm:col-span-4 flex items-center gap-2 min-w-0">
                                <input
                                  type="text"
                                  maxLength={32}
                                  aria-label="Usuário da conta"
                                  value={acc.username}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) =>
                                    updateRobuxAccountField(
                                      acc.id,
                                      'username',
                                      e.target.value
                                    )
                                  }
                                  className="w-full rounded-lg bg-[var(--k-surface)] px-2.5 py-1.5 text-xs font-semibold text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                                />
                              </div>

                              <div className="sm:col-span-3">
                                <input
                                  type="text"
                                  maxLength={24}
                                  aria-label="Dia ou etiqueta"
                                  placeholder="Dia / Rótulo"
                                  value={acc.dayLabel ?? ''}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) =>
                                    updateRobuxAccountField(
                                      acc.id,
                                      'dayLabel',
                                      e.target.value
                                    )
                                  }
                                  className="w-full rounded-lg bg-[var(--k-surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--k-text-soft)] outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                                />
                              </div>

                              <div className="sm:col-span-5 flex flex-wrap items-center justify-end gap-1.5">
                                <span className="font-mono text-[11px] text-[var(--k-text-muted)] mr-1">
                                  {countPasses} GP
                                </span>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSetDayAccount(acc.id);
                                  }}
                                  className={`rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                                    isDayAccount
                                      ? 'bg-[var(--k-accent-blue)] text-white'
                                      : 'bg-[var(--k-surface)] text-[var(--k-text-sec)] hover:text-white'
                                  }`}
                                >
                                  {isDayAccount ? 'Conta do Dia' : 'Usar hoje'}
                                </button>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleRobuxAccountActive(acc.id);
                                  }}
                                  className={`rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                                    acc.active
                                      ? 'bg-[#15803D]/25 text-[#22C55E]'
                                      : 'bg-[var(--k-surface)] text-[var(--k-text-muted)]'
                                  }`}
                                >
                                  {acc.active ? 'Ativa' : 'Pausada'}
                                </button>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeRobuxAccount(acc.id);
                                  }}
                                  aria-label={`Remover conta ${acc.username}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--k-surface)] text-[var(--k-text-muted)] transition-colors hover:text-[#EF4444] cursor-pointer"
                                >
                                  <FaTrash className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </section>

                  {/* Scoped Gamepasses Queue */}
                  <section className="rounded-2xl bg-[var(--k-surface)] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-sm font-semibold text-white">
                        {selectedAccount
                          ? `Gamepasses · ${selectedAccount.username}${
                              selectedAccount.dayLabel
                                ? ` (${selectedAccount.dayLabel})`
                                : ''
                            }`
                          : 'Fila de Gamepasses (Robux → IceBux)'}
                      </h2>

                      <span className="rounded-lg bg-[var(--k-recessed)] px-3 py-1.5 font-mono text-xs tabular-nums text-[var(--k-text)]">
                        {scopedGamepasses.length} na fila
                      </span>
                    </div>

                    {/* Add Gamepass Form */}
                    <form
                      onSubmit={handleAddGamepass}
                      className="mt-4 grid grid-cols-1 gap-3 rounded-xl bg-[var(--k-recessed)] p-4 sm:grid-cols-12 sm:items-end"
                    >
                      <div className="sm:col-span-3">
                        <label
                          htmlFor="gp-new-name"
                          className="block font-mono text-[11px] text-[var(--k-text-muted)]"
                        >
                          Título (opcional)
                        </label>
                        <input
                          id="gp-new-name"
                          type="text"
                          maxLength={48}
                          value={newGpName}
                          onChange={(e) => setNewGpName(e.target.value)}
                          placeholder="Ex: Passe VIP"
                          className="mt-1.5 w-full rounded-lg bg-[var(--k-surface)] px-2.5 py-2 text-xs text-white outline-none placeholder:text-[var(--k-text-dim)] focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label
                          htmlFor="gp-new-robux"
                          className="block font-mono text-[11px] text-[var(--k-text-muted)]"
                        >
                          Valor em Robux
                        </label>
                        <input
                          id="gp-new-robux"
                          type="number"
                          min={1}
                          value={newGpRobux}
                          onChange={(e) => setNewGpRobux(e.target.value)}
                          placeholder="Ex: 500"
                          className="mt-1.5 w-full rounded-lg bg-[var(--k-surface)] px-2.5 py-2 font-mono text-xs tabular-nums text-white outline-none placeholder:text-[var(--k-text-dim)] focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <label
                          htmlFor="gp-new-url"
                          className="block font-mono text-[11px] text-[var(--k-text-muted)]"
                        >
                          Link do Gamepass
                        </label>
                        <input
                          id="gp-new-url"
                          type="url"
                          value={newGpUrl}
                          onChange={(e) => setNewGpUrl(e.target.value)}
                          placeholder="https://www.roblox.com/game-pass/..."
                          className="mt-1.5 w-full rounded-lg bg-[var(--k-surface)] px-2.5 py-2 font-mono text-xs text-white outline-none placeholder:text-[var(--k-text-dim)] focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <button
                          type="submit"
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--k-accent-green)] px-3 py-2 text-xs font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] cursor-pointer"
                        >
                          <FaPlus className="h-3.5 w-3.5" />
                          <span>Adicionar</span>
                        </button>
                      </div>

                      {gamepassError && (
                        <div className="sm:col-span-12 text-xs text-[#EF4444]">
                          {gamepassError}
                        </div>
                      )}
                    </form>

                    {/* Queue List */}
                    <div className="mt-4 flex flex-col gap-2.5">
                      {scopedGamepasses.length === 0 ? (
                        <div className="rounded-xl bg-[var(--k-recessed)] px-4 py-6 text-center text-xs text-[var(--k-text-muted)]">
                          {selectedAccount
                            ? `Nenhum gamepass vinculado a ${selectedAccount.username}.`
                            : 'Nenhum gamepass cadastrado.'}
                        </div>
                      ) : (
                        scopedGamepasses.map((gp, index) => {
                          const safeUrl = sanitizeHttpUrl(gp.gamepassUrl);
                          return (
                            <div
                              key={gp.id}
                              className="grid grid-cols-1 gap-3 rounded-xl bg-[var(--k-recessed)] p-3.5 sm:grid-cols-12 sm:items-center"
                            >
                              <div className="sm:col-span-1 font-mono text-xs font-semibold tabular-nums text-[var(--k-text-muted)]">
                                #{index + 1}
                              </div>

                              <div className="sm:col-span-3">
                                <input
                                  type="text"
                                  maxLength={48}
                                  aria-label="Nome do gamepass"
                                  value={gp.name}
                                  onChange={(e) =>
                                    updateGamepassField(
                                      gp.id,
                                      'name',
                                      e.target.value
                                    )
                                  }
                                  className="w-full rounded-lg bg-[var(--k-surface)] px-2.5 py-1.5 text-xs text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                                />
                              </div>

                              <div className="sm:col-span-2 flex items-center gap-1.5">
                                <EditableNumberInput
                                  min={1}
                                  max={100_000_000}
                                  value={gp.robuxAmount}
                                  onCommit={(val) =>
                                    updateGamepassField(gp.id, 'robuxAmount', val)
                                  }
                                  ariaLabel="Valor em Robux"
                                  className="w-full rounded-lg bg-[var(--k-surface)] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#22C55E] outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                                />
                                <span className="font-mono text-[10px] text-[var(--k-text-muted)]">
                                  R$
                                </span>
                              </div>

                              <div className="sm:col-span-3 flex items-center gap-1.5">
                                <input
                                  type="url"
                                  aria-label="Link do gamepass"
                                  value={gp.gamepassUrl}
                                  onChange={(e) =>
                                    updateGamepassField(
                                      gp.id,
                                      'gamepassUrl',
                                      e.target.value
                                    )
                                  }
                                  className="w-full rounded-lg bg-[var(--k-surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--k-text-soft)] outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                                />
                                {safeUrl && (
                                  <a
                                    href={safeUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label="Abrir link do gamepass"
                                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--k-surface)] text-[var(--k-text-sec)] transition-colors hover:text-white"
                                  >
                                    <FaArrowUpRightFromSquare className="h-3.5 w-3.5" />
                                  </a>
                                )}
                              </div>

                              <div className="sm:col-span-3 flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    moveFilteredGamepass(gp.id, -1, scopedIds)
                                  }
                                  disabled={index === 0}
                                  aria-label="Mover para cima na fila"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--k-surface)] text-[var(--k-text-sec)] transition-colors hover:text-white disabled:opacity-35 cursor-pointer"
                                >
                                  <FaArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    moveFilteredGamepass(gp.id, 1, scopedIds)
                                  }
                                  disabled={index === scopedGamepasses.length - 1}
                                  aria-label="Mover para baixo na fila"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--k-surface)] text-[var(--k-text-sec)] transition-colors hover:text-white disabled:opacity-35 cursor-pointer"
                                >
                                  <FaArrowDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleGamepassActive(gp.id)}
                                  className={`min-w-[68px] rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                                    gp.active
                                      ? 'bg-[#15803D]/25 text-[#22C55E]'
                                      : 'bg-[var(--k-surface)] text-[var(--k-text-muted)]'
                                  }`}
                                >
                                  {gp.active ? 'Ativo' : 'Pausado'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeGamepass(gp.id)}
                                  aria-label="Remover gamepass"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--k-surface)] text-[var(--k-text-muted)] transition-colors hover:text-[#EF4444] cursor-pointer"
                                >
                                  <FaTrash className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {unassignedGamepasses.length > 0 && selectedAccount && (
                      <div className="mt-5 rounded-xl bg-[var(--k-recessed)] p-3.5">
                        <div className="mb-2.5 flex items-center justify-between">
                          <span className="text-xs font-semibold text-[var(--k-text-sec)]">
                            Gamepasses sem conta vinculada ({unassignedGamepasses.length})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateField(
                                'gamepasses',
                                config.gamepasses.map((g) =>
                                  !g.accountId
                                    ? { ...g, accountId: selectedAccount.id }
                                    : g
                                )
                              )
                            }
                            className="rounded-lg bg-[var(--k-accent-blue)] px-2.5 py-1 font-mono text-[11px] font-semibold text-white transition-colors hover:bg-[var(--k-accent-blue-hover)] cursor-pointer"
                          >
                            Vincular todos a {selectedAccount.username}
                          </button>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          {unassignedGamepasses.map((gp) => (
                            <div
                              key={gp.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-xs"
                            >
                              <span className="text-white">
                                {gp.name} ·{' '}
                                <span className="text-[#22C55E]">
                                  R$ {gp.robuxAmount.toLocaleString('en-US')}
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateGamepassField(
                                    gp.id,
                                    'accountId',
                                    selectedAccount.id
                                  )
                                }
                                className="rounded-md bg-[var(--k-recessed)] px-2.5 py-1 text-[11px] text-[var(--k-text-soft)] hover:bg-[var(--k-accent-blue)] hover:text-white cursor-pointer"
                              >
                                Vincular aqui
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                </>
              );
            })()}

            {activePage === 'algorithm' && (
              <>
                {/* Algorithm Presets Section */}
                <section className="rounded-2xl bg-[var(--k-surface)] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold text-white">
                      Predefinições de Algoritmo
                    </h2>
                    {presetNotice && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--k-recessed)] px-3 py-1 font-mono text-[11px] text-[#22C55E]">
                        <FaCheck className="h-3.5 w-3.5" />
                        <span>{presetNotice}</span>
                      </span>
                    )}
                  </div>

                  <form
                    onSubmit={handleSavePreset}
                    className="mt-4 flex flex-wrap items-end gap-3 rounded-xl bg-[var(--k-recessed)] p-3.5"
                  >
                    <div className="flex-1 min-w-[200px]">
                      <label
                        htmlFor="cfg-preset-name"
                        className="block font-mono text-[11px] text-[var(--k-text-muted)]"
                      >
                        Nome da predefinição
                      </label>
                      <input
                        id="cfg-preset-name"
                        type="text"
                        maxLength={40}
                        value={presetName}
                        onChange={(e) => setPresetName(e.target.value)}
                        placeholder="Ex: Fim de semana Bull"
                        className="mt-1.5 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 text-xs text-white outline-none placeholder:text-[var(--k-text-dim)] focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                      />
                    </div>

                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--k-accent-green)] px-4 py-2 text-xs font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] cursor-pointer"
                    >
                      <FaBookmark className="h-3.5 w-3.5" />
                      <span>Salvar predefinição</span>
                    </button>
                  </form>

                  <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {allPresets.map((preset) => {
                      const v = preset.values;
                      return (
                        <div
                          key={preset.id}
                          className="flex flex-col justify-between gap-3 rounded-xl bg-[var(--k-recessed)] p-3.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-xs font-semibold text-white">
                                  {preset.name}
                                </span>
                                <span className="font-mono text-[10px] text-[var(--k-text-muted)]">
                                  {preset.builtIn ? 'Sistema' : 'Salva'}
                                </span>
                              </div>
                              <div className="mt-1 font-mono text-[11px] tabular-nums text-[var(--k-text-sec)]">
                                Payout {v.payoutPct}% · Faixas{' '}
                                {v.tierMicroWinPct ?? v.tierLowWinPct}/
                                {v.tierLowWinPct}/{v.tierMidWinPct}/
                                {v.tierHighWinPct}% ·{' '}
                                {v.marketRegime === 'bull_day'
                                  ? `Bull +${v.bullDayBonusPct}%`
                                  : v.marketRegime === 'bear_day'
                                  ? `Bear -${v.bearDayPenaltyPct}%`
                                  : v.marketRegime === 'liquidity_collect'
                                  ? `Liquidez -${v.liquidityPenaltyPct}%`
                                  : 'Normal'}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {!preset.builtIn && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOverwritePreset(preset.id)
                                  }
                                  className="rounded-lg bg-[var(--k-surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--k-text-soft)] transition-colors hover:text-white cursor-pointer"
                                >
                                  Atualizar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePreset(preset.id)}
                                  aria-label={`Remover predefinição ${preset.name}`}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--k-surface)] text-[var(--k-text-muted)] transition-colors hover:text-[#EF4444] cursor-pointer"
                                >
                                  <FaTrash className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => handleApplyPreset(preset)}
                              className="rounded-lg bg-[var(--k-accent-blue)] px-3 py-1.5 font-mono text-[11px] font-semibold text-white transition-colors hover:bg-[var(--k-accent-blue-hover)] cursor-pointer"
                            >
                              Aplicar
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="rounded-2xl bg-[var(--k-surface)] p-5">
                  <h2 className="text-sm font-semibold text-white">
                    Ajuste de Porcentagens e Algoritmo
                  </h2>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                    <label
                      htmlFor="cfg-micro-win"
                      className="block text-xs text-[var(--k-text-sec)]"
                    >
                      Faixa 🧊 1 – {microCutoff} (%)
                    </label>
                    <EditableNumberInput
                      id="cfg-micro-win"
                      min={5}
                      max={95}
                      value={config.tierMicroWinPct}
                      onCommit={(val) => updateField('tierMicroWinPct', val)}
                      className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                    />
                  </div>

                  <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                    <label
                      htmlFor="cfg-low-win"
                      className="block text-xs text-[var(--k-text-sec)]"
                    >
                      Faixa 🧊 {microCutoff + 1} – 500 (%)
                    </label>
                    <EditableNumberInput
                      id="cfg-low-win"
                      min={5}
                      max={95}
                      value={config.tierLowWinPct}
                      onCommit={(val) => updateField('tierLowWinPct', val)}
                      className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                    />
                  </div>

                  <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                    <label
                      htmlFor="cfg-mid-win"
                      className="block text-xs text-[var(--k-text-sec)]"
                    >
                      Faixa 🧊 501 – 1,000 (%)
                    </label>
                    <EditableNumberInput
                      id="cfg-mid-win"
                      min={5}
                      max={95}
                      value={config.tierMidWinPct}
                      onCommit={(val) => updateField('tierMidWinPct', val)}
                      className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                    />
                  </div>

                  <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                    <label
                      htmlFor="cfg-high-win"
                      className="block text-xs text-[var(--k-text-sec)]"
                    >
                      Faixa 🧊 1,001 – Máximo (%)
                    </label>
                    <EditableNumberInput
                      id="cfg-high-win"
                      min={5}
                      max={95}
                      value={config.tierHighWinPct}
                      onCommit={(val) => updateField('tierHighWinPct', val)}
                      className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                    />
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                    <label
                      htmlFor="cfg-bonus"
                      className="block text-xs text-[var(--k-text-sec)]"
                    >
                      Bônus Análise (+%)
                    </label>
                    <EditableNumberInput
                      id="cfg-bonus"
                      min={0}
                      max={30}
                      value={config.analysisBonusPct}
                      onCommit={(val) => updateField('analysisBonusPct', val)}
                      className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-[#22C55E] outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                    />
                  </div>

                  <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                    <label
                      htmlFor="cfg-bonus-chance"
                      className="block text-xs text-[var(--k-text-sec)]"
                    >
                      Frequência do Bônus (%)
                    </label>
                    <EditableNumberInput
                      id="cfg-bonus-chance"
                      min={0}
                      max={100}
                      value={config.analysisBonusChancePct}
                      onCommit={(val) =>
                        updateField('analysisBonusChancePct', val)
                      }
                      className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                    />
                  </div>

                  <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                    <label
                      htmlFor="cfg-payout"
                      className="block text-xs text-[var(--k-text-sec)]"
                    >
                      Payout da Operação (%)
                    </label>
                    <EditableNumberInput
                      id="cfg-payout"
                      min={10}
                      max={200}
                      value={config.payoutPct}
                      onCommit={(val) => updateField('payoutPct', val)}
                      className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                    />
                  </div>

                  <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                    <label
                      htmlFor="cfg-penalty"
                      className="block text-xs text-[var(--k-text-sec)]"
                    >
                      Penalidade Sem Análise (-%)
                    </label>
                    <EditableNumberInput
                      id="cfg-penalty"
                      min={0}
                      max={40}
                      value={config.noAnalysisPenaltyPct}
                      onCommit={(val) =>
                        updateField('noAnalysisPenaltyPct', val)
                      }
                      className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-[#EF4444] outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                    />
                  </div>

                  <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                    <label
                      htmlFor="cfg-extra-penalty"
                      className="block text-xs text-[var(--k-text-sec)]"
                    >
                      Extra Chute Óbvio / Rápido (-%)
                    </label>
                    <EditableNumberInput
                      id="cfg-extra-penalty"
                      min={0}
                      max={40}
                      value={config.obviousGuessExtraPenaltyPct}
                      onCommit={(val) =>
                        updateField('obviousGuessExtraPenaltyPct', val)
                      }
                      className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-[#EF4444] outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                    />
                  </div>

                  <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                    <label
                      htmlFor="cfg-revenge-penalty"
                      className="block text-xs text-[var(--k-text-sec)]"
                    >
                      Revenge / Dobrar Banca Base (-%)
                    </label>
                    <EditableNumberInput
                      id="cfg-revenge-penalty"
                      min={0}
                      max={40}
                      value={config.revengeBasePenaltyPct}
                      onCommit={(val) =>
                        updateField('revengeBasePenaltyPct', val)
                      }
                      className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-[#EF4444] outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                    />
                  </div>

                  <div className="rounded-xl bg-[var(--k-recessed)] p-3.5 sm:col-span-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-medium text-white">
                        Detecção de Revenge Trade & Martingale
                      </div>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-[#EF4444]">
                        <span>1ª: -{config.revengeBasePenaltyPct}%</span>
                        <span>·</span>
                        <span>2ª: -{config.revengeBasePenaltyPct * 2}%</span>
                        <span>·</span>
                        <span>3ª: -{config.revengeBasePenaltyPct * 4}%</span>
                        <span>·</span>
                        <span>4ª: -{Math.min(90, config.revengeBasePenaltyPct * 8)}%</span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[var(--k-recessed)] p-3.5 sm:col-span-3">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="cfg-micro-max"
                          className="block text-xs text-[var(--k-text-sec)]"
                        >
                          Limite da Faixa Inicial (🧊)
                        </label>
                        <EditableNumberInput
                          id="cfg-micro-max"
                          min={10}
                          max={500}
                          value={config.tierMicroMaxAmount ?? 200}
                          onCommit={(val) =>
                            updateField('tierMicroMaxAmount', val)
                          }
                          className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="cfg-max-order"
                          className="block text-xs text-[var(--k-text-sec)]"
                        >
                          Máximo por Operação (🧊)
                        </label>
                        <EditableNumberInput
                          id="cfg-max-order"
                          min={100}
                          max={1_000_000}
                          value={config.maxOrderAmount}
                          onCommit={(val) => updateField('maxOrderAmount', val)}
                          className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Effective Matrix */}
                <div className="mt-5 overflow-x-auto rounded-xl bg-[var(--k-recessed)] p-3.5">
                  <table className="w-full min-w-[560px] border-collapse text-left font-mono text-xs tabular-nums">
                    <thead>
                      <tr className="text-[var(--k-text-muted)]">
                        <th className="py-1.5 font-medium">Faixa de Entrada</th>
                        <th className="py-1.5 text-right font-medium">Base</th>
                        <th className="py-1.5 text-right font-medium">
                          Modo Ativo ({regimeBadgeText})
                        </th>
                        <th className="py-1.5 text-right font-medium">
                          Com Análise (+{config.analysisBonusPct}%)
                        </th>
                        <th className="py-1.5 text-right font-medium">
                          Sem Análise (-{config.noAnalysisPenaltyPct}%)
                        </th>
                        <th className="py-1.5 text-right font-medium">
                          Chute Óbvio (-{totalObviousPenalty}%)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewRows.map((row) => {
                        const activeBase = applyMarketRegimeToPct(
                          row.base,
                          row.sampleAmount,
                          config,
                          {
                            forceCollectHit: true,
                            forceRegimeTrigger: true,
                            housePnL: analytics.housePnL,
                            recentTrades: houseLedger,
                          }
                        );
                        const withBonus = applyMarketRegimeToPct(
                          row.base + config.analysisBonusPct,
                          row.sampleAmount,
                          config,
                          {
                            forceCollectHit: true,
                            forceRegimeTrigger: true,
                            housePnL: analytics.housePnL,
                            recentTrades: houseLedger,
                          }
                        );
                        const noAnalysis = applyMarketRegimeToPct(
                          row.base - config.noAnalysisPenaltyPct,
                          row.sampleAmount,
                          config,
                          {
                            forceCollectHit: true,
                            forceRegimeTrigger: true,
                            housePnL: analytics.housePnL,
                            recentTrades: houseLedger,
                          }
                        );
                        const obviousGuess = applyMarketRegimeToPct(
                          row.base - totalObviousPenalty,
                          row.sampleAmount,
                          config,
                          {
                            forceCollectHit: true,
                            forceRegimeTrigger: true,
                            housePnL: analytics.housePnL,
                            recentTrades: houseLedger,
                          }
                        );
                        const hitsLiq =
                          config.marketRegime === 'liquidity_collect' &&
                          isAmountInLiquidityRange(row.sampleAmount, config);
                        return (
                          <tr key={row.label} className="text-[var(--k-text-row)]">
                            <td className="py-1.5">{row.label}</td>
                            <td className="py-1.5 text-right text-[var(--k-text-sec)]">
                              {row.base}%
                            </td>
                            <td className="py-1.5 text-right font-semibold text-white">
                              {activeBase}%
                              {hitsLiq
                                ? config.liquidityTriggerMode === 'chance'
                                  ? ` (${config.liquidityTriggerChancePct}%)`
                                  : ` (${safeCycleHits}/${safeCycleTotal})`
                                : ''}
                            </td>
                            <td className="py-1.5 text-right text-[#22C55E]">
                              {withBonus}%
                            </td>
                            <td className="py-1.5 text-right text-[#EF4444]">
                              {noAnalysis}%
                            </td>
                            <td className="py-1.5 text-right text-[#EF4444]">
                              {obviousGuess}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
              </>
            )}

            {activePage === 'freemoney' && (() => {
              const fmRules = normalizeSlotRules(config.freeMoneyRewardRules);
              const fmMaxPrize = Math.max(0, Number(config.freeMoneyMaxPrize ?? 500));
              const fmThreshold = Math.max(
                10,
                Math.round(config.freeMoneyLossThreshold ?? 1000)
              );
              const fmSpinChance = Math.max(
                0,
                Math.min(100, Number(config.freeMoneySpinChancePct ?? 30))
              );
              const totalActiveWeight = fmRules
                .filter((r) => r.active && r.weightPct > 0)
                .reduce((acc, r) => acc + r.weightPct, 0);

              const updateRewardRule = <K extends keyof FreeMoneyRewardRule>(
                id: string,
                field: K,
                value: FreeMoneyRewardRule[K]
              ) => {
                updateField(
                  'freeMoneyRewardRules',
                  fmRules.map((r) => (r.id === id ? { ...r, [field]: value } : r))
                );
              };

              const removeRewardRule = (id: string) => {
                if (fmRules.length <= 1) return;
                updateField(
                  'freeMoneyRewardRules',
                  fmRules.filter((r) => r.id !== id)
                );
              };

              const handleAddRewardRule = (e: React.FormEvent) => {
                e.preventDefault();
                const prizeVal =
                  newRuleType === 'NOTHING'
                    ? 0
                    : Math.max(0, Number(newRulePrize) || 0);
                const weightVal = Math.max(0, Number(newRuleWeight) || 0);
                const fallbackLabel =
                  newRuleType === 'NOTHING'
                    ? 'Sem Prêmio (Nada)'
                    : newRuleType === 'PAIR'
                    ? 'Par Igual'
                    : `3x ${
                        SLOT_SYMBOLS.find((s) => s.id === newRuleSymbol)?.name ??
                        newRuleSymbol
                      }`;
                const created: FreeMoneyRewardRule = {
                  id: `fm-custom-${Date.now()}-${Math.random()
                    .toString(36)
                    .slice(2, 6)}`,
                  label: newRuleLabel.trim() || fallbackLabel,
                  outcomeType: newRuleType,
                  ...(newRuleType === 'TRIPLE' ? { symbol: newRuleSymbol } : {}),
                  prizeAmount: Number(prizeVal.toFixed(2)),
                  weightPct: Number(weightVal.toFixed(2)),
                  active: true,
                };
                updateField('freeMoneyRewardRules', [...fmRules, created]);
                setNewRuleLabel('');
              };

              return (
                <>
                  <section className="rounded-2xl bg-[var(--k-surface)] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-sm font-semibold text-white">
                        Free Money · Regras & Teto
                      </h2>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onGrantFreeSpins(1)}
                          className="rounded-lg bg-[#15803D]/25 px-3 py-1.5 font-mono text-[11px] font-semibold text-[#22C55E] transition-colors hover:bg-[#15803D]/40 cursor-pointer"
                        >
                          +1 Giro Teste
                        </button>
                        <button
                          type="button"
                          onClick={() => onGrantFreeSpins(5)}
                          className="rounded-lg bg-[#15803D]/25 px-3 py-1.5 font-mono text-[11px] font-semibold text-[#22C55E] transition-colors hover:bg-[#15803D]/40 cursor-pointer"
                        >
                          +5 Giros Teste
                        </button>
                        <button
                          type="button"
                          onClick={onResetFreeMoney}
                          className="rounded-lg bg-[var(--k-recessed)] px-3 py-1.5 font-mono text-[11px] text-[var(--k-text-sec)] transition-colors hover:text-[#EF4444] cursor-pointer"
                        >
                          Zerar Progresso
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-xl bg-[var(--k-recessed)] p-3">
                        <div className="text-[11px] text-[var(--k-text-muted)]">
                          Giros Disponíveis
                        </div>
                        <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#22C55E]">
                          {freeMoneyState.freeSpins}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[var(--k-recessed)] p-3">
                        <div className="text-[11px] text-[var(--k-text-muted)]">
                          Perda Acumulada
                        </div>
                        <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-white">
                          R$ {freeMoneyState.lostRobuxAccumulator.toLocaleString('en-US')}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[var(--k-recessed)] p-3">
                        <div className="text-[11px] text-[var(--k-text-muted)]">
                          Sorteios (Ganhos/Total)
                        </div>
                        <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#FBBF24]">
                          {freeMoneyState.totalRafflesWon}/{freeMoneyState.totalRafflesRun}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[var(--k-recessed)] p-3">
                        <div className="text-[11px] text-[var(--k-text-muted)]">
                          Total Pago no Slot
                        </div>
                        <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#22C55E]">
                          {formatUsd(freeMoneyState.totalPrizeWon)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                        <label
                          htmlFor="cfg-fm-threshold"
                          className="block text-xs text-[var(--k-text-sec)]"
                        >
                          Perda para Sorteio (R$ / 🧊)
                        </label>
                        <EditableNumberInput
                          id="cfg-fm-threshold"
                          min={10}
                          max={100_000}
                          value={fmThreshold}
                          onCommit={(val) =>
                            updateField('freeMoneyLossThreshold', val)
                          }
                          className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                        />
                      </div>

                      <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                        <label
                          htmlFor="cfg-fm-chance"
                          className="block text-xs text-[var(--k-text-sec)]"
                        >
                          Chance de Ganhar Giro (%)
                        </label>
                        <EditableNumberInput
                          id="cfg-fm-chance"
                          min={0}
                          max={100}
                          value={fmSpinChance}
                          onCommit={(val) =>
                            updateField('freeMoneySpinChancePct', val)
                          }
                          className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-[#FBBF24] outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                        />
                      </div>

                      <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                        <label
                          htmlFor="cfg-fm-max-prize"
                          className="block text-xs text-[var(--k-text-sec)]"
                        >
                          Prêmio Máximo do Slot (🧊 / R$)
                        </label>
                        <EditableNumberInput
                          id="cfg-fm-max-prize"
                          min={1}
                          max={100_000}
                          allowDecimal
                          value={fmMaxPrize}
                          onCommit={(val) =>
                            updateField('freeMoneyMaxPrize', val)
                          }
                          className="mt-2 w-full rounded-lg bg-[var(--k-surface)] px-3 py-2 font-mono text-sm tabular-nums text-[#22C55E] outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                        />
                      </div>
                    </div>
                  </section>

                  <section className="rounded-2xl bg-[var(--k-surface)] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="text-sm font-semibold text-white">
                        Combinações do Slot (Teto {formatUsd(fmMaxPrize)})
                      </h3>

                      <button
                        type="button"
                        onClick={() =>
                          updateField(
                            'freeMoneyRewardRules',
                            DEFAULT_FREE_MONEY_RULES.map((r) => ({ ...r }))
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--k-recessed)] px-3 py-1.5 text-xs text-[var(--k-text-soft)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
                      >
                        <FaRotateRight className="h-3.5 w-3.5" />
                        <span>Restaurar padrão</span>
                      </button>
                    </div>

                    <div className="mt-4 flex flex-col gap-2">
                      {fmRules.map((rule) => {
                        const effectiveCap = clampPrizeWithMax(
                          rule.prizeAmount,
                          fmMaxPrize,
                          rule.outcomeType
                        );
                        const isCapped =
                          rule.outcomeType !== 'NOTHING' &&
                          rule.prizeAmount > fmMaxPrize;
                        const realSharePct =
                          rule.active && totalActiveWeight > 0 && rule.weightPct > 0
                            ? (rule.weightPct / totalActiveWeight) * 100
                            : 0;

                        return (
                          <div
                            key={rule.id}
                            className="grid grid-cols-1 gap-3 rounded-xl bg-[var(--k-recessed)] p-3 sm:grid-cols-12 sm:items-center"
                          >
                            <div className="sm:col-span-4 flex items-center gap-2.5 min-w-0">
                              <div className="flex items-center gap-1 shrink-0">
                                {rule.outcomeType === 'TRIPLE' && rule.symbol ? (
                                  <SlotSymbolGlyph symbol={rule.symbol} size={20} />
                                ) : rule.outcomeType === 'PAIR' ? (
                                  <SlotSymbolGlyph symbol="ICE" size={20} />
                                ) : (
                                  <span className="inline-flex h-5 w-5 items-center justify-center font-mono text-xs text-[#EF4444]">
                                    ×
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <input
                                  type="text"
                                  value={rule.label}
                                  onChange={(e) =>
                                    updateRewardRule(
                                      rule.id,
                                      'label',
                                      e.target.value
                                    )
                                  }
                                  className="w-full bg-transparent text-xs font-semibold text-white outline-none focus:underline"
                                />
                                <div className="mt-0.5 font-mono text-[10px] text-[var(--k-text-muted)]">
                                  {rule.outcomeType === 'NOTHING'
                                    ? 'Sem Prêmio (Nada)'
                                    : rule.outcomeType === 'PAIR'
                                    ? 'Par 2x iguais'
                                    : `Triplo 3x ${rule.symbol ?? 'ICE'}`}
                                  {isCapped
                                    ? ` · teto: ${formatUsd(effectiveCap)}`
                                    : ''}
                                </div>
                              </div>
                            </div>

                            <div className="sm:col-span-3">
                              <label className="block text-[10px] text-[var(--k-text-muted)]">
                                Prêmio (🧊)
                              </label>
                              {rule.outcomeType === 'NOTHING' ? (
                                <div className="mt-1 rounded-lg bg-[var(--k-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--k-text-muted)]">
                                  0.00 (Nada)
                                </div>
                              ) : (
                                <EditableNumberInput
                                  min={0}
                                  max={100_000}
                                  allowDecimal
                                  value={rule.prizeAmount}
                                  onCommit={(val) =>
                                    updateRewardRule(rule.id, 'prizeAmount', val)
                                  }
                                  className="mt-1 w-full rounded-lg bg-[var(--k-surface)] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#22C55E] outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                                />
                              )}
                            </div>

                            <div className="sm:col-span-2">
                              <label className="block text-[10px] text-[var(--k-text-muted)]">
                                Peso
                              </label>
                              <EditableNumberInput
                                min={0}
                                max={1000}
                                allowDecimal
                                value={rule.weightPct}
                                onCommit={(val) =>
                                  updateRewardRule(rule.id, 'weightPct', val)
                                }
                                className="mt-1 w-full rounded-lg bg-[var(--k-surface)] px-2.5 py-1.5 font-mono text-xs tabular-nums text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                              />
                            </div>

                            <div className="sm:col-span-3 flex items-center justify-between sm:justify-end gap-2">
                              <span className="font-mono text-xs tabular-nums text-[var(--k-text-sec)]">
                                {realSharePct.toFixed(1)}%
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateRewardRule(rule.id, 'active', !rule.active)
                                }
                                className={`rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                                  rule.active
                                    ? 'bg-[#15803D]/25 text-[#22C55E]'
                                    : 'bg-[var(--k-surface)] text-[var(--k-text-muted)]'
                                }`}
                              >
                                {rule.active ? 'Ativa' : 'Off'}
                              </button>
                              {fmRules.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeRewardRule(rule.id)}
                                  aria-label={`Remover ${rule.label}`}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--k-surface)] text-[var(--k-text-muted)] transition-colors hover:text-[#EF4444] cursor-pointer"
                                >
                                  <FaTrash className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Add New Combination */}
                    <form
                      onSubmit={handleAddRewardRule}
                      className="mt-4 grid grid-cols-1 gap-3 rounded-xl bg-[var(--k-recessed)] p-3.5 sm:grid-cols-12 sm:items-end"
                    >
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] text-[var(--k-text-sec)]">
                          Nome da combinação
                        </label>
                        <input
                          type="text"
                          value={newRuleLabel}
                          onChange={(e) => setNewRuleLabel(e.target.value)}
                          placeholder="Ex: 3x Robux Especial"
                          className="mt-1 w-full rounded-lg bg-[var(--k-surface)] px-2.5 py-1.5 text-xs text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] text-[var(--k-text-sec)]">
                          Tipo
                        </label>
                        <select
                          value={newRuleType}
                          onChange={(e) =>
                            setNewRuleType(e.target.value as SlotOutcomeType)
                          }
                          className="mt-1 w-full rounded-lg bg-[var(--k-surface)] px-2 py-1.5 text-xs text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                        >
                          <option value="TRIPLE">Triplo (3x)</option>
                          <option value="PAIR">Par (2x)</option>
                          <option value="NOTHING">Nada (0)</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] text-[var(--k-text-sec)]">
                          Símbolo
                        </label>
                        <select
                          disabled={newRuleType !== 'TRIPLE'}
                          value={newRuleSymbol}
                          onChange={(e) =>
                            setNewRuleSymbol(e.target.value as SlotSymbolId)
                          }
                          className="mt-1 w-full rounded-lg bg-[var(--k-surface)] px-2 py-1.5 text-xs text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)] disabled:opacity-45"
                        >
                          {SLOT_SYMBOLS.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] text-[var(--k-text-sec)]">
                          Prêmio (🧊)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          disabled={newRuleType === 'NOTHING'}
                          value={newRuleType === 'NOTHING' ? '0' : newRulePrize}
                          onChange={(e) => setNewRulePrize(e.target.value)}
                          className="mt-1 w-full rounded-lg bg-[var(--k-surface)] px-2.5 py-1.5 font-mono text-xs text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)] disabled:opacity-45"
                        />
                      </div>

                      <div className="sm:col-span-1">
                        <label className="block text-[11px] text-[var(--k-text-sec)]">
                          Peso
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={newRuleWeight}
                          onChange={(e) => setNewRuleWeight(e.target.value)}
                          className="mt-1 w-full rounded-lg bg-[var(--k-surface)] px-2 py-1.5 font-mono text-xs text-white outline-none focus:ring-1 focus:ring-[var(--k-accent-blue)]"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <button
                          type="submit"
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--k-accent-green)] px-3 py-1.5 text-xs font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] cursor-pointer"
                        >
                          <FaPlus className="h-3.5 w-3.5" />
                          <span>Adicionar</span>
                        </button>
                      </div>
                    </form>
                  </section>
                </>
              );
            })()}
          </div>
        </div>
      </div>
    </div>
  );
}
