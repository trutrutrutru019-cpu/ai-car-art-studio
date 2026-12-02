// @ts-nocheck
import { useMemo } from 'react';
import { FaCopy, FaGift, FaShareNodes, FaUsers } from 'react-icons/fa6';
import { AffiliateSolidIcon } from './KronoIcons';
import type { ReferralFriend } from '../data/copyTraders';
import { formatFakeBux } from '../services/marketFeed';
import { playSoundFx } from '../utils/soundFx';

interface ReferralsPageProps {
  referralCode: string;
  friends: ReferralFriend[];
  claimableAmount: number;
  totalClaimedAmount: number;
  onClaimRewards: () => void;
  onNotify: (message: string, tone: 'error' | 'success') => void;
}

export function ReferralsPage({
  referralCode,
  friends,
  claimableAmount,
  totalClaimedAmount,
  onClaimRewards,
  onNotify,
}: ReferralsPageProps) {
  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') {
      return `https://krono.trade/?ref=${referralCode}`;
    }
    return `${window.location.origin}/?ref=${referralCode}`;
  }, [referralCode]);

  const totalVolume = useMemo(
    () => friends.reduce((acc, f) => acc + f.volumeUsd, 0),
    [friends]
  );

  const activeCount = useMemo(
    () => friends.filter((f) => f.status === 'ATIVO').length,
    [friends]
  );

  const totalEarned = useMemo(
    () =>
      Number(
        (
          friends.reduce((acc, f) => acc + f.commissionEarned, 0) +
          totalClaimedAmount
        ).toFixed(2)
      ),
    [friends, totalClaimedAmount]
  );

  const handleCopy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      playSoundFx('copy_clip');
      onNotify(`${label} copiado para a área de transferência.`, 'success');
    } catch {
      playSoundFx('copy_clip');
      onNotify(`${label}: ${value}`, 'success');
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-1 flex-col gap-5 px-4 pb-10 pt-3 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <AffiliateSolidIcon className="h-4 w-4 text-[var(--k-text-muted)]" />
          <h1 className="text-xl font-semibold tracking-tight text-white">
            Referrals
          </h1>
        </div>

        <span className="rounded-lg bg-[var(--k-surface)] px-3.5 py-1.5 font-mono text-xs text-[#FBBF24]">
          5% em FakeBux (F$)
        </span>
      </div>

      {/* Invite Link + Claimable Balance */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch">
        <section className="flex flex-col justify-between gap-4 rounded-2xl bg-[var(--k-surface)] p-5 lg:col-span-7">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <FaShareNodes className="h-4 w-4 text-[var(--k-accent-blue)]" />
            <span>Link e código</span>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 rounded-xl bg-[var(--k-recessed)] px-3.5 py-2.5">
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-[var(--k-text-soft)]">
                {shareUrl}
              </span>
              <button
                type="button"
                onClick={() => handleCopy(shareUrl, 'Link de indicação')}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[var(--k-accent-blue)] px-3 py-1.5 text-xs font-semibold text-white transition-all hover:bg-[var(--k-accent-blue-hover)] active:scale-[0.97] cursor-pointer"
              >
                <FaCopy className="h-3.5 w-3.5" />
                <span>Copiar link</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--k-recessed)] px-3.5 py-2.5">
              <span className="font-mono text-sm font-semibold tracking-wider text-white">
                {referralCode}
              </span>
              <button
                type="button"
                onClick={() => handleCopy(referralCode, 'Código de indicação')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--k-surface)] px-3 py-1.5 text-xs font-medium text-[var(--k-text-soft)] transition-all hover:bg-[var(--k-hover)] hover:text-white active:scale-[0.97] cursor-pointer"
              >
                <FaCopy className="h-3.5 w-3.5" />
                <span>Copiar código</span>
              </button>
            </div>
          </div>
        </section>

        <section className="flex flex-col justify-between gap-4 rounded-2xl bg-[var(--k-surface)] p-5 lg:col-span-5">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <FaGift className="h-4 w-4 text-[#4ADE80]" />
              <span>Recompensas</span>
            </div>
            <div className="mt-3 font-mono text-3xl font-semibold tracking-tight tabular-nums text-[#FBBF24]">
              {formatFakeBux(claimableAmount)}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (claimableAmount <= 0) {
                playSoundFx('error');
                onNotify('Nenhuma recompensa pendente para resgate.', 'error');
                return;
              }
              onClaimRewards();
            }}
            className={`min-h-[44px] rounded-xl px-5 py-2.5 text-sm font-semibold transition-all active:scale-[0.98] cursor-pointer ${
              claimableAmount > 0
                ? 'bg-[var(--k-accent-green)] text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] hover:bg-[var(--k-accent-green-hover)]'
                : 'bg-[var(--k-recessed)] text-[var(--k-text-muted)]'
            }`}
          >
            Resgatar para FakeBux (F$)
          </button>
        </section>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-[var(--k-surface)] p-4">
          <div className="text-xs text-[var(--k-text-muted)]">
            Indicados ativos
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-white">
            {activeCount}
            <span className="ml-1.5 text-xs font-normal text-[var(--k-text-muted)]">
              / {friends.length}
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-[var(--k-surface)] p-4">
          <div className="text-xs text-[var(--k-text-muted)]">
            Volume dos indicados
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-white">
            {formatFakeBux(totalVolume)}
          </div>
        </div>

        <div className="rounded-2xl bg-[var(--k-surface)] p-4">
          <div className="text-xs text-[var(--k-text-muted)]">
            Total em comissões
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#FBBF24]">
            {formatFakeBux(totalEarned)}
          </div>
        </div>
      </div>

      {/* Invited Friends List */}
      <section className="rounded-2xl bg-[var(--k-surface)] p-5">
        <div className="mb-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FaUsers className="h-4 w-4 text-[var(--k-text-muted)]" />
            <h2 className="text-sm font-semibold text-white">
              Seus indicados
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[var(--k-text-muted)]">
            {friends.length}
          </span>
        </div>

        <div className="flex flex-col gap-2">
          {friends.map((friend) => (
            <div
              key={friend.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[var(--k-recessed)] px-4 py-3 text-xs"
            >
              <div className="flex items-center gap-3 min-w-[160px] flex-1">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--k-surface)] font-mono text-[11px] font-semibold text-white">
                  {friend.username.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="font-mono font-semibold text-white">
                    {friend.username}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--k-text-muted)]">
                    {friend.joinedAt}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 font-mono tabular-nums">
                <div className="text-right">
                  <div className="text-[10px] text-[var(--k-text-muted)]">Volume</div>
                  <div className="text-[var(--k-text-soft)]">
                    {formatFakeBux(friend.volumeUsd)}
                  </div>
                </div>
                <div className="text-right min-w-[92px]">
                  <div className="text-[10px] text-[var(--k-text-muted)]">Comissão</div>
                  <div className="font-semibold text-[#FBBF24]">
                    +{formatFakeBux(friend.commissionEarned)}
                  </div>
                </div>
                <span
                  className={`min-w-[68px] rounded-md px-2 py-1 text-center text-[10px] font-semibold ${
                    friend.status === 'ATIVO'
                      ? 'bg-[#16A34A]/20 text-[#4ADE80]'
                      : 'bg-[var(--k-surface)] text-[var(--k-text-muted)]'
                  }`}
                >
                  {friend.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
