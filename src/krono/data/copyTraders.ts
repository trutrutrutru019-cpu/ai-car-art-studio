// @ts-nocheck
import type { PairSymbol } from '../types/trading';

export interface CopyTraderRecentOp {
  id: string;
  pair: PairSymbol;
  side: 'BUY' | 'SELL';
  duration: string;
  resultPct: number;
  pnlUsd: number;
  timeAgo: string;
}

export interface CopyTrader {
  id: string;
  rank: number;
  name: string; // Community name
  ownerName: string; // Community owner / lead trader
  handle: string;
  initials: string;
  accentHex: string;
  strategy: string;
  bio: string;
  pnl30dUsd: number;
  roi30dPct: number;
  winRatePct: number;
  copiers: number; // Members copying the owner
  maxDrawdownPct: number;
  trades30d: number;
  avgDuration: string;
  minCopyAmount: number;
  preferredPairs: PairSymbol[];
  pnl30dSeries: number[]; // 30 daily cumulative PnL points in IceBux
  recentOps: CopyTraderRecentOp[];
  isUserCreated?: boolean;
}

export interface ActiveCopyPosition {
  traderId: string;
  allocatedAmount: number;
  startedAt: number;
  copyPnl: number;
}

export interface ReferralFriend {
  id: string;
  username: string;
  joinedAt: string;
  volumeUsd: number;
  commissionEarned: number;
  status: 'ATIVO' | 'PENDENTE';
}

function buildCurve(targetFinal: number, seed: number, dips: number[]): number[] {
  const days = 30;
  const pts: number[] = [];
  let acc = 0;
  const rawSteps: number[] = [];
  for (let i = 0; i < days; i += 1) {
    const wave = Math.sin((i + 1) * 0.7 + seed) * 0.35 + 0.85;
    const isDip = dips.includes(i);
    rawSteps.push(isDip ? -Math.abs(wave) * 0.42 : wave);
  }
  const sum = rawSteps.reduce((a, b) => a + b, 0) || 1;
  for (let i = 0; i < days; i += 1) {
    acc += (rawSteps[i] / sum) * targetFinal;
    pts.push(Number(acc.toFixed(2)));
  }
  pts[days - 1] = targetFinal;
  return pts;
}

export const COPY_TRADERS: CopyTrader[] = [
  {
    id: 'trader-andrade',
    rank: 1,
    name: 'Apex Quant Club',
    ownerName: 'Lucas Andrade',
    handle: '@andrade.quant',
    initials: 'AQ',
    accentHex: '#F59E0B',
    strategy: 'Fluxo & Micro-tendência 1m',
    bio: 'Comunidade focada em rompimentos limpos em BTC e ETH. Toda ordem aberta pelo dono é replicada automaticamente pelos membros.',
    pnl30dUsd: 48420,
    roi30dPct: 148.6,
    winRatePct: 74,
    copiers: 1284,
    maxDrawdownPct: 6.2,
    trades30d: 312,
    avgDuration: '1m',
    minCopyAmount: 25,
    preferredPairs: ['BTC/USDT', 'ETH/USDT', 'SOL/USDT'],
    pnl30dSeries: buildCurve(48420, 1.1, [4, 13, 22]),
    recentOps: [
      { id: 'op-1', pair: 'BTC/USDT', side: 'BUY', duration: '1m', resultPct: 88, pnlUsd: 1760, timeAgo: '14m atrás' },
      { id: 'op-2', pair: 'ETH/USDT', side: 'SELL', duration: '1m', resultPct: 88, pnlUsd: 1320, timeAgo: '41m atrás' },
      { id: 'op-3', pair: 'BTC/USDT', side: 'BUY', duration: '30s', resultPct: -100, pnlUsd: -900, timeAgo: '1h atrás' },
      { id: 'op-4', pair: 'SOL/USDT', side: 'BUY', duration: '5m', resultPct: 88, pnlUsd: 2200, timeAgo: '2h atrás' },
    ],
  },
  {
    id: 'trader-vance',
    rank: 2,
    name: 'Vance Alpha Room',
    ownerName: 'Elena Vance',
    handle: '@vance_alpha',
    initials: 'VA',
    accentHex: '#38BDF8',
    strategy: 'Momentum Intraday',
    bio: 'Sala de copy especializada em aceleração de volume em altcoins de alta liquidez nos horários de maior fluxo.',
    pnl30dUsd: 36150,
    roi30dPct: 119.4,
    winRatePct: 71,
    copiers: 942,
    maxDrawdownPct: 7.8,
    trades30d: 264,
    avgDuration: '5m',
    minCopyAmount: 25,
    preferredPairs: ['SOL/USDT', 'AVAX/USDT', 'ETH/USDT'],
    pnl30dSeries: buildCurve(36150, 2.4, [3, 10, 18, 25]),
    recentOps: [
      { id: 'op-5', pair: 'SOL/USDT', side: 'BUY', duration: '5m', resultPct: 88, pnlUsd: 1584, timeAgo: '22m atrás' },
      { id: 'op-6', pair: 'AVAX/USDT', side: 'BUY', duration: '5m', resultPct: 88, pnlUsd: 1144, timeAgo: '58m atrás' },
      { id: 'op-7', pair: 'ETH/USDT', side: 'SELL', duration: '1m', resultPct: 88, pnlUsd: 880, timeAgo: '2h atrás' },
      { id: 'op-8', pair: 'SOL/USDT', side: 'SELL', duration: '1m', resultPct: -100, pnlUsd: -750, timeAgo: '3h atrás' },
    ],
  },
  {
    id: 'trader-kurosawa',
    rank: 3,
    name: 'Kuro Macro Desk',
    ownerName: 'Rafael Kurosawa',
    handle: '@kuro.macro',
    initials: 'KM',
    accentHex: '#22C55E',
    strategy: 'Pullback Estrutural',
    bio: 'Comunidade com perfil conservador que acompanha as entradas de pullback do líder em expirações de 5m e 15m.',
    pnl30dUsd: 29840,
    roi30dPct: 94.2,
    winRatePct: 69,
    copiers: 785,
    maxDrawdownPct: 5.4,
    trades30d: 198,
    avgDuration: '5m',
    minCopyAmount: 20,
    preferredPairs: ['BTC/USDT', 'BNB/USDT', 'LINK/USDT'],
    pnl30dSeries: buildCurve(29840, 3.7, [6, 15, 24]),
    recentOps: [
      { id: 'op-9', pair: 'BNB/USDT', side: 'SELL', duration: '5m', resultPct: 88, pnlUsd: 1408, timeAgo: '19m atrás' },
      { id: 'op-10', pair: 'BTC/USDT', side: 'BUY', duration: '15m', resultPct: 88, pnlUsd: 1760, timeAgo: '1h atrás' },
      { id: 'op-11', pair: 'LINK/USDT', side: 'BUY', duration: '5m', resultPct: -100, pnlUsd: -600, timeAgo: '3h atrás' },
      { id: 'op-12', pair: 'BTC/USDT', side: 'SELL', duration: '5m', resultPct: 88, pnlUsd: 1056, timeAgo: '4h atrás' },
    ],
  },
  {
    id: 'trader-costa',
    rank: 4,
    name: 'Costa Reversal Lab',
    ownerName: 'Marina Costa',
    handle: '@costa.fx',
    initials: 'CR',
    accentHex: '#A855F7',
    strategy: 'Reversão de Pavio',
    bio: 'Grupo focado em rejeições rápidas em zonas extremas de ETH e LINK com gestão fixa por operação.',
    pnl30dUsd: 21390,
    roi30dPct: 76.5,
    winRatePct: 68,
    copiers: 540,
    maxDrawdownPct: 6.9,
    trades30d: 215,
    avgDuration: '1m',
    minCopyAmount: 15,
    preferredPairs: ['ETH/USDT', 'LINK/USDT'],
    pnl30dSeries: buildCurve(21390, 4.5, [2, 9, 17, 26]),
    recentOps: [
      { id: 'op-13', pair: 'ETH/USDT', side: 'BUY', duration: '1m', resultPct: 88, pnlUsd: 792, timeAgo: '31m atrás' },
      { id: 'op-14', pair: 'LINK/USDT', side: 'SELL', duration: '1m', resultPct: 88, pnlUsd: 616, timeAgo: '1h atrás' },
    ],
  },
  {
    id: 'trader-nogueira',
    rank: 5,
    name: 'Scalp Syndicate',
    ownerName: 'Diego Nogueira',
    handle: '@diego.scalp',
    initials: 'SS',
    accentHex: '#F97316',
    strategy: 'Micro Scalping 15s/30s',
    bio: 'Comunidade ágil para copiar micro-impulsos de liquidez em SOL e DOGE com giro curto.',
    pnl30dUsd: 17920,
    roi30dPct: 64.1,
    winRatePct: 65,
    copiers: 418,
    maxDrawdownPct: 9.1,
    trades30d: 446,
    avgDuration: '30s',
    minCopyAmount: 10,
    preferredPairs: ['SOL/USDT', 'DOGE/USDT'],
    pnl30dSeries: buildCurve(17920, 5.2, [5, 11, 16, 21, 27]),
    recentOps: [
      { id: 'op-15', pair: 'DOGE/USDT', side: 'BUY', duration: '30s', resultPct: 88, pnlUsd: 440, timeAgo: '9m atrás' },
      { id: 'op-16', pair: 'SOL/USDT', side: 'SELL', duration: '15s', resultPct: -100, pnlUsd: -300, timeAgo: '26m atrás' },
    ],
  },
  {
    id: 'trader-duarte',
    rank: 6,
    name: 'Swing Flow Guild',
    ownerName: 'Camila Duarte',
    handle: '@duarte.swing',
    initials: 'SF',
    accentHex: '#10B981',
    strategy: 'Continuação de Tendência',
    bio: 'Comunidade que replica apenas entradas confirmadas de fluxo em BTC e LTC com baixo drawdown.',
    pnl30dUsd: 14680,
    roi30dPct: 52.8,
    winRatePct: 67,
    copiers: 362,
    maxDrawdownPct: 4.8,
    trades30d: 142,
    avgDuration: '5m',
    minCopyAmount: 20,
    preferredPairs: ['BTC/USDT', 'LTC/USDT'],
    pnl30dSeries: buildCurve(14680, 6.1, [7, 19]),
    recentOps: [
      { id: 'op-17', pair: 'LTC/USDT', side: 'BUY', duration: '5m', resultPct: 88, pnlUsd: 704, timeAgo: '44m atrás' },
      { id: 'op-18', pair: 'BTC/USDT', side: 'BUY', duration: '5m', resultPct: 88, pnlUsd: 880, timeAgo: '2h atrás' },
    ],
  },
  {
    id: 'trader-moreira',
    rank: 7,
    name: 'Liquidity Hunters',
    ownerName: 'Thiago Moreira',
    handle: '@moreira.desk',
    initials: 'LH',
    accentHex: '#06B6D4',
    strategy: 'Zonas de Liquidez',
    bio: 'Grupo dedicado a varreduras de máximas e mínimas intraday em XRP e ADA.',
    pnl30dUsd: 11450,
    roi30dPct: 44.3,
    winRatePct: 64,
    copiers: 289,
    maxDrawdownPct: 7.2,
    trades30d: 174,
    avgDuration: '1m',
    minCopyAmount: 10,
    preferredPairs: ['XRP/USDT', 'ADA/USDT'],
    pnl30dSeries: buildCurve(11450, 7.3, [4, 12, 20]),
    recentOps: [
      { id: 'op-19', pair: 'XRP/USDT', side: 'SELL', duration: '1m', resultPct: 88, pnlUsd: 528, timeAgo: '37m atrás' },
      { id: 'op-20', pair: 'ADA/USDT', side: 'BUY', duration: '1m', resultPct: 88, pnlUsd: 440, timeAgo: '1h atrás' },
    ],
  },
  {
    id: 'trader-alencar',
    rank: 8,
    name: 'Delta Pulse Group',
    ownerName: 'Sofia Alencar',
    handle: '@sofia.delta',
    initials: 'DP',
    accentHex: '#EC4899',
    strategy: 'Delta & Volatilidade',
    bio: 'Comunidade que combina leitura de sentimento comprador/vendedor com entradas de 1m em ETH e AVAX.',
    pnl30dUsd: 9210,
    roi30dPct: 38.9,
    winRatePct: 63,
    copiers: 214,
    maxDrawdownPct: 8.4,
    trades30d: 165,
    avgDuration: '1m',
    minCopyAmount: 10,
    preferredPairs: ['ETH/USDT', 'AVAX/USDT'],
    pnl30dSeries: buildCurve(9210, 8.6, [3, 14, 23]),
    recentOps: [
      { id: 'op-21', pair: 'AVAX/USDT', side: 'BUY', duration: '1m', resultPct: 88, pnlUsd: 396, timeAgo: '52m atrás' },
      { id: 'op-22', pair: 'ETH/USDT', side: 'SELL', duration: '1m', resultPct: -100, pnlUsd: -250, timeAgo: '2h atrás' },
    ],
  },
  {
    id: 'trader-takahashi',
    rank: 9,
    name: 'Quant Grid Room',
    ownerName: 'Bruno Takahashi',
    handle: '@takahashi.bot',
    initials: 'QG',
    accentHex: '#84CC16',
    strategy: 'Sistemático Quant',
    bio: 'Comunidade sistemática baseada em desvio médio de 5m para BTC e SOL.',
    pnl30dUsd: 7640,
    roi30dPct: 31.7,
    winRatePct: 62,
    copiers: 176,
    maxDrawdownPct: 5.1,
    trades30d: 130,
    avgDuration: '5m',
    minCopyAmount: 10,
    preferredPairs: ['BTC/USDT', 'SOL/USDT'],
    pnl30dSeries: buildCurve(7640, 9.4, [8, 17, 25]),
    recentOps: [
      { id: 'op-23', pair: 'BTC/USDT', side: 'BUY', duration: '5m', resultPct: 88, pnlUsd: 352, timeAgo: '1h atrás' },
      { id: 'op-24', pair: 'SOL/USDT', side: 'BUY', duration: '5m', resultPct: 88, pnlUsd: 308, timeAgo: '3h atrás' },
    ],
  },
];

export const INITIAL_REFERRAL_FRIENDS: ReferralFriend[] = [
  {
    id: 'ref-1',
    username: 'pedro_k9',
    joinedAt: '18 Nov 2026',
    volumeUsd: 3200,
    commissionEarned: 160.0,
    status: 'ATIVO',
  },
  {
    id: 'ref-2',
    username: 'lara.btc',
    joinedAt: '21 Nov 2026',
    volumeUsd: 2100,
    commissionEarned: 105.0,
    status: 'ATIVO',
  },
  {
    id: 'ref-3',
    username: 'gab_scalp',
    joinedAt: '23 Nov 2026',
    volumeUsd: 950,
    commissionEarned: 47.5,
    status: 'ATIVO',
  },
  {
    id: 'ref-4',
    username: 'vinicius_r',
    joinedAt: '25 Nov 2026',
    volumeUsd: 0,
    commissionEarned: 0,
    status: 'PENDENTE',
  },
];
