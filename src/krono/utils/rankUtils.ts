// @ts-nocheck
import type { ClosedBinaryTrade } from '../types/trading';

export interface RankTierInfo {
  id: string;
  label: string;
  roman: string;
  bgColor: string;
  borderColor: string;
  textColor: string;
  minXp: number;
}

export const RANK_TIERS: RankTierInfo[] = [
  {
    id: 'bronze-1',
    label: 'Bronze I',
    roman: 'I',
    bgColor: '#5C3A21',
    borderColor: '#A97142',
    textColor: '#FDE68A',
    minXp: 0,
  },
  {
    id: 'bronze-2',
    label: 'Bronze II',
    roman: 'II',
    bgColor: '#6D4427',
    borderColor: '#C68642',
    textColor: '#FDE68A',
    minXp: 100,
  },
  {
    id: 'bronze-3',
    label: 'Bronze III',
    roman: 'III',
    bgColor: '#7C4D2B',
    borderColor: '#D99B52',
    textColor: '#FEF3C7',
    minXp: 350,
  },
  {
    id: 'prata-1',
    label: 'Prata I',
    roman: 'I',
    bgColor: '#334155',
    borderColor: '#94A3B8',
    textColor: '#F1F5F9',
    minXp: 800,
  },
  {
    id: 'prata-2',
    label: 'Prata II',
    roman: 'II',
    bgColor: '#3F4E63',
    borderColor: '#CBD5E1',
    textColor: '#FFFFFF',
    minXp: 1600,
  },
  {
    id: 'ouro-1',
    label: 'Ouro I',
    roman: 'I',
    bgColor: '#713F12',
    borderColor: '#FACC15',
    textColor: '#FEF08A',
    minXp: 3000,
  },
  {
    id: 'ouro-2',
    label: 'Ouro II',
    roman: 'II',
    bgColor: '#854D0E',
    borderColor: '#FDE047',
    textColor: '#FEF9C3',
    minXp: 5500,
  },
  {
    id: 'diamante',
    label: 'Diamante',
    roman: 'V',
    bgColor: '#0E4E6E',
    borderColor: '#38BDF8',
    textColor: '#E0F2FE',
    minXp: 10000,
  },
];

export interface UserRankProgress {
  xp: number;
  totalVolume: number;
  totalTrades: number;
  current: RankTierInfo;
  next: RankTierInfo;
  progressPct: number;
}

export function computeUserRankProgress(
  history: ClosedBinaryTrade[]
): UserRankProgress {
  const totalTrades = history.length;
  const totalVolume = history.reduce((acc, item) => acc + item.amount, 0);
  const xp = Math.round(totalVolume * 0.35 + totalTrades * 12);

  let currentIdx = 0;
  for (let i = 0; i < RANK_TIERS.length; i += 1) {
    if (xp >= RANK_TIERS[i].minXp) {
      currentIdx = i;
    }
  }

  const current = RANK_TIERS[currentIdx];
  const next =
    currentIdx < RANK_TIERS.length - 1
      ? RANK_TIERS[currentIdx + 1]
      : RANK_TIERS[RANK_TIERS.length - 1];

  const span = next.minXp - current.minXp;
  const progressPct =
    span <= 0
      ? 100
      : Math.min(100, Math.max(8, Math.round(((xp - current.minXp) / span) * 100)));

  return {
    xp,
    totalVolume,
    totalTrades,
    current,
    next,
    progressPct,
  };
}
