// @ts-nocheck
import { useMemo, useState } from 'react';
import { FaCopy, FaGift, FaShareNodes, FaUsers } from 'react-icons/fa6';
import { AffiliateSolidIcon } from './KronoIcons';
import type { ReferralFriend } from '../data/copyTraders';
import { formatFakeBux } from '../services/marketFeed';
import { playSoundFx } from '../utils/soundFx';

interface ReferralsPageProps {
  referralCode: string | null;
  friends: ReferralFriend[];
  claimableAmount: number;
  totalClaimedAmount: number;
  isLoading: boolean;
  isSavingCode: boolean;
  onSaveReferralCode: (code: string) => Promise<void>;
  onClaimRewards: () => void;
  onNotify: (message: string, tone: 'error' | 'success') => void;
}

export function ReferralsPage({
  referralCode,
  friends,
  claimableAmount,
  totalClaimedAmount,
  isLoading,
  isSavingCode,
  onSaveReferralCode,
  onClaimRewards,
  onNotify,
}: ReferralsPageProps) {
  const [codeDraft, setCodeDraft] = useState('');
  const [isSubmittingCode, setIsSubmittingCode] = useState(false);
  const shareUrl = useMemo(() => {
    if (!referralCode) return '';
    if (typeof window === 'undefined') return `/?ref=${encodeURIComponent(referralCode)}`;
    return `${window.location.origin}/?ref=${encodeURIComponent(referralCode)}`;
  }, [referralCode]);

  const totalVolume = useMemo(
    () => friends.reduce((acc, friend) => acc + friend.volumeUsd, 0),
    [friends],
  );
  const activeCount = useMemo(
    () => friends.filter((friend) => friend.status === 'ATIVO').length,
    [friends],
  );
  const totalEarned = useMemo(
    () => Number((friends.reduce((acc, friend) => acc + friend.commissionEarned, 0)).toFixed(2)),
    [friends],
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

  const handleSaveCode = async (event: React.FormEvent) => {
    event.preventDefault();
    const clean = codeDraft.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(clean)) {
      onNotify('Use de 3 a 20 letras, números ou sublinhado (_).', 'error');
      return;
    }
    setIsSubmittingCode(true);
    try {
      await onSaveReferralCode(clean);
    } finally {
      setIsSubmittingCode(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-1 flex-col gap-5 px-4 pb-10 pt-3 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <AffiliateSolidIcon className="h-4 w-4 text-[var(--k-text-muted)]" />
          <h1 className="text-xl font-semibold tracking-tight text-white">Referrals</h1>
        </div>
        <span className="rounded-lg bg-[var(--k-surface)] px-3.5 py-1.5 font-mono text-xs text-[#FBBF24]">
          Comissão de 5% em FakeBux (F$)
        </span>
      </div>

      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
        <section className="flex flex-col justify-between gap-4 rounded-2xl bg-[var(--k-surface)] p-5 lg:col-span-7">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <FaShareNodes className="h-4 w-4 text-[var(--k-accent-blue)]" />
            <span>Link e código</span>
          </div>
          {isLoading ? (
            <div className="rounded-xl bg-[var(--k-recessed)] px-4 py-6 text-center text-xs text-[var(--k-text-muted)]">Carregando seus dados reais de referral...</div>
          ) : referralCode ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 rounded-xl bg-[var(--k-recessed)] px-3.5 py-2.5">
                <span className="min-w-0 flex-1 truncate font-mono text-xs text-[var(--k-text-soft)]">{shareUrl}</span>
                <button type="button" onClick={() => handleCopy(shareUrl, 'Link de indicação')} className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--k-accent-blue)] px-3 py-1.5 text-xs font-semibold text-white transition-all hover:bg-[var(--k-accent-blue-hover)] active:scale-[0.97]">
                  <FaCopy className="h-3.5 w-3.5" /><span>Copiar link</span>
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--k-recessed)] px-3.5 py-2.5">
                <span className="font-mono text-sm font-semibold tracking-wider text-white">{referralCode}</span>
                <button type="button" onClick={() => handleCopy(referralCode, 'Código de indicação')} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--k-surface)] px-3 py-1.5 text-xs font-medium text-[var(--k-text-soft)] transition-all hover:bg-[var(--k-hover)] hover:text-white active:scale-[0.97]">
                  <FaCopy className="h-3.5 w-3.5" /><span>Copiar código</span>
                </button>
              </div>
              <p className="text-xs leading-relaxed text-[var(--k-text-muted)]">Seu código é exclusivo desta plataforma e não pode ser trocado depois de criado.</p>
            </div>
          ) : (
            <form onSubmit={handleSaveCode} className="flex flex-col gap-3">
              <div>
                <label htmlFor="referral-name" className="block text-xs font-medium text-[var(--k-text-sec)]">Escolha o nome do seu referral</label>
                <input id="referral-name" value={codeDraft} onChange={(event) => setCodeDraft(event.target.value)} minLength={3} maxLength={20} pattern="[A-Za-z0-9_]{3,20}" required autoComplete="off" placeholder="Ex.: meu_nome123" className="mt-1.5 w-full rounded-xl bg-[var(--k-recessed)] px-3.5 py-3 font-mono text-sm text-white outline-none placeholder:text-[var(--k-text-muted)] focus:ring-1 focus:ring-[var(--k-accent-blue)]" />
                <p className="mt-2 text-xs leading-relaxed text-[var(--k-text-muted)]">Esse nome será o código que aparece no seu link. Escolha com cuidado: ele é exclusivo, só pode ser usado uma vez e não pode ser alterado.</p>
              </div>
              <button type="submit" disabled={isSavingCode || isSubmittingCode} className="min-h-[44px] cursor-pointer rounded-xl bg-[var(--k-accent-blue)] px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-[var(--k-accent-blue-hover)] disabled:cursor-not-allowed disabled:opacity-60">{isSavingCode || isSubmittingCode ? 'Salvando...' : 'Criar meu código de referral'}</button>
            </form>
          )}
        </section>

        <section className="flex flex-col justify-between gap-4 rounded-2xl bg-[var(--k-surface)] p-5 lg:col-span-5">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-white"><FaGift className="h-4 w-4 text-[#4ADE80]" /><span>Recompensas pendentes</span></div>
            <div className="mt-3 font-mono text-3xl font-semibold tracking-tight tabular-nums text-[#FBBF24]">{formatFakeBux(claimableAmount)}</div>
          </div>
          <button type="button" onClick={() => {
            if (claimableAmount <= 0) { playSoundFx('error'); onNotify('Nenhuma recompensa pendente para resgate.', 'error'); return; }
            onClaimRewards();
          }} className={`min-h-[44px] rounded-xl px-5 py-2.5 text-sm font-semibold transition-all active:scale-[0.98] ${claimableAmount > 0 ? 'cursor-pointer bg-[var(--k-accent-green)] text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] hover:bg-[var(--k-accent-green-hover)]' : 'cursor-not-allowed bg-[var(--k-recessed)] text-[var(--k-text-muted)]'}`}>
            Resgatar para FakeBux (F$)
          </button>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-[var(--k-surface)] p-4"><div className="text-xs text-[var(--k-text-muted)]">Indicados ativos</div><div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-white">{activeCount}<span className="ml-1.5 text-xs font-normal text-[var(--k-text-muted)]">/ {friends.length}</span></div></div>
        <div className="rounded-2xl bg-[var(--k-surface)] p-4"><div className="text-xs text-[var(--k-text-muted)]">Volume dos indicados</div><div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-white">{formatFakeBux(totalVolume)}</div></div>
        <div className="rounded-2xl bg-[var(--k-surface)] p-4"><div className="text-xs text-[var(--k-text-muted)]">Total em comissões</div><div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#FBBF24]">{formatFakeBux(totalEarned)}</div><div className="mt-1 text-[10px] text-[var(--k-text-muted)]">Resgatado: {formatFakeBux(totalClaimedAmount)}</div></div>
      </div>

      <section className="rounded-2xl bg-[var(--k-surface)] p-5">
        <div className="mb-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2"><FaUsers className="h-4 w-4 text-[var(--k-text-muted)]" /><h2 className="text-sm font-semibold text-white">Seus indicados</h2></div>
          <span className="font-mono text-[11px] text-[var(--k-text-muted)]">{friends.length}</span>
        </div>
        {friends.length === 0 ? (
          <p className="rounded-xl bg-[var(--k-recessed)] px-4 py-6 text-center text-xs text-[var(--k-text-muted)]">Nenhum usuário se cadastrou com seu código ainda.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {friends.map((friend) => (
              <div key={friend.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[var(--k-recessed)] px-4 py-3 text-xs">
                <div className="flex min-w-[160px] flex-1 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--k-surface)] font-mono text-[11px] font-semibold text-white">{friend.username.slice(0, 2).toUpperCase()}</div>
                  <div className="min-w-0"><div className="font-mono font-semibold text-white">{friend.username}</div><div className="mt-0.5 text-[11px] text-[var(--k-text-muted)]">{Number.isNaN(Date.parse(friend.joinedAt)) ? friend.joinedAt : new Date(friend.joinedAt).toLocaleDateString('pt-BR')}</div></div>
                </div>
                <div className="flex flex-wrap items-center gap-6 font-mono tabular-nums">
                  <div className="text-right"><div className="text-[10px] text-[var(--k-text-muted)]">Volume</div><div className="text-[var(--k-text-soft)]">{formatFakeBux(friend.volumeUsd)}</div></div>
                  <div className="min-w-[92px] text-right"><div className="text-[10px] text-[var(--k-text-muted)]">Comissão</div><div className="font-semibold text-[#FBBF24]">+{formatFakeBux(friend.commissionEarned)}</div></div>
                  <span className={`min-w-[68px] rounded-md px-2 py-1 text-center text-[10px] font-semibold ${friend.status === 'ATIVO' ? 'bg-[#16A34A]/20 text-[#4ADE80]' : 'bg-[var(--k-surface)] text-[var(--k-text-muted)]'}`}>{friend.status === 'ATIVO' ? 'ATIVO' : 'CADASTRADO'}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
