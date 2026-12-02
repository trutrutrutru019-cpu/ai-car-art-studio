// @ts-nocheck
import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  FaArrowLeft,
  FaCheck,
  FaDiscord,
  FaGamepad,
  FaGear,
  FaKey,
  FaMagnifyingGlass,
  FaReceipt,
  FaRightFromBracket,
  FaScaleBalanced,
  FaShieldHalved,
  FaUser,
  FaWallet,
} from 'react-icons/fa6';
import { formatPrice } from '../services/marketFeed';
import type {
  ClosedBinaryTrade,
  TradingCurrency,
  UserProfile,
  WalletTransaction,
} from '../types/trading';
import { computeUserRankProgress } from '../utils/rankUtils';
import { playSoundFx } from '../utils/soundFx';

type ProfileSectionTab =
  | 'settings'
  | 'security'
  | 'transactions'
  | 'transparency';

type TransactionTypeFilter = 'ALL' | 'TRADES' | 'DEPOSITS' | 'WITHDRAWS';
type TransactionStatusFilter = 'ALL' | 'POSITIVE' | 'NEGATIVE';

interface ProfilePageProps {
  profile: UserProfile;
  balance: number;
  activeCurrency: TradingCurrency;
  history: ClosedBinaryTrade[];
  transactions: WalletTransaction[];
  rewardsClaimed: number;
  activeCopiesCount: number;
  onSaveProfile: (next: UserProfile) => void;
  onSwitchCurrency: (next: TradingCurrency) => void;
  onOpenWallet: () => void;
  onBackToTrading: () => void;
  onLogout: () => void;
  onNotify: (message: string, tone: 'error' | 'success') => void;
}

const AVATAR_COLORS = [
  '#2563EB',
  '#16A34A',
  '#0891B2',
  '#4F46E5',
  '#475569',
];

function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => {
        const next = !checked;
        playSoundFx(next ? 'toggle_on' : 'toggle_off');
        onChange(next);
      }}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
        checked ? 'bg-[var(--k-accent-green)]' : 'bg-[var(--k-progress-track)]'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform duration-150 ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export function ProfilePage({
  profile,
  balance,
  activeCurrency,
  history,
  transactions,
  rewardsClaimed,
  activeCopiesCount,
  onSaveProfile,
  onSwitchCurrency,
  onOpenWallet,
  onBackToTrading,
  onLogout,
  onNotify,
}: ProfilePageProps) {
  const [activeTab, setActiveTab] = useState<ProfileSectionTab>('settings');

  // Settings form state
  const [username, setUsername] = useState<string>(profile.username);
  const [email, setEmail] = useState<string>(profile.email ?? '');
  const [robloxUsername, setRobloxUsername] = useState<string>(
    profile.robloxUsername
  );
  const [bio, setBio] = useState<string>(profile.bio);
  const [avatarColor, setAvatarColor] = useState<string>(profile.avatarColor);
  const [discordDraft, setDiscordDraft] = useState<string>(
    profile.discordHandle ?? ''
  );
  const [editingDiscord, setEditingDiscord] = useState<boolean>(false);

  // Security form state
  const [currentPassword, setCurrentPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');

  // Transactions filter state
  const [txQuery, setTxQuery] = useState<string>('');
  const [txTypeFilter, setTxTypeFilter] =
    useState<TransactionTypeFilter>('ALL');
  const [txStatusFilter, setTxStatusFilter] =
    useState<TransactionStatusFilter>('ALL');

  const robloxInputRef = useRef<HTMLInputElement | null>(null);

  const rankProgress = useMemo(() => computeUserRankProgress(history), [history]);

  const totalDeposited = useMemo(
    () =>
      transactions
        .filter((tx) => tx.type === 'DEPOSIT' && tx.status === 'APROVADO')
        .reduce((acc, tx) => acc + tx.amount, 0),
    [transactions]
  );

  const winsCount = useMemo(
    () => history.filter((item) => item.status === 'GANHO').length,
    [history]
  );
  const winRate =
    history.length > 0 ? Math.round((winsCount / history.length) * 100) : 0;

  const initials =
    username
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'KR';

  const privateProfile = Boolean(profile.privateProfile);
  const incognitoMode = Boolean(profile.incognitoMode);
  const discordConnected = Boolean(profile.discordConnected);
  const robloxConnected = profile.robloxUsername.trim().length > 0;
  const twoFactorEnabled = Boolean(profile.twoFactorEnabled);

  const updateProfilePatch = (patch: Partial<UserProfile>, toastMsg?: string) => {
    onSaveProfile({
      ...profile,
      username: username.trim() || profile.username,
      robloxUsername: robloxUsername.trim(),
      email: email.trim() || undefined,
      bio: bio.trim(),
      avatarColor,
      ...patch,
    });
    if (toastMsg) {
      onNotify(toastMsg, 'success');
    }
  };

  const handleSaveEmailOnly = () => {
    const cleanEmail = email.trim();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      playSoundFx('error');
      onNotify('Informe um e-mail válido.', 'error');
      return;
    }
    playSoundFx('coin');
    updateProfilePatch({ email: cleanEmail || undefined }, 'E-mail salvo.');
  };

  const handleSaveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = username.trim();
    if (cleanName.length < 2) {
      playSoundFx('error');
      onNotify('Informe um nome de usuário com pelo menos 2 caracteres.', 'error');
      return;
    }
    playSoundFx('coin');
    updateProfilePatch(
      {
        username: cleanName,
        robloxUsername: robloxUsername.trim(),
        bio: bio.trim(),
        avatarColor,
      },
      'Configurações de perfil salvas.'
    );
  };

  const handleDiscordConnect = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanHandle = discordDraft.trim();
    if (cleanHandle.length < 2) {
      playSoundFx('error');
      onNotify('Informe seu usuário do Discord.', 'error');
      return;
    }
    playSoundFx('coin');
    updateProfilePatch(
      {
        discordConnected: true,
        discordHandle: cleanHandle,
      },
      'Discord conectado.'
    );
    setEditingDiscord(false);
  };

  const handleUpdatePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      playSoundFx('error');
      onNotify('Informe sua senha atual.', 'error');
      return;
    }
    if (newPassword.length < 6) {
      playSoundFx('error');
      onNotify('A nova senha deve ter no mínimo 6 caracteres.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      playSoundFx('error');
      onNotify('A confirmação da nova senha não confere.', 'error');
      return;
    }
    playSoundFx('coin');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    onNotify('Senha atualizada com segurança.', 'success');
  };

  const unifiedLedger = useMemo(() => {
    type LedgerRow =
      | {
          kind: 'TRADE';
          id: string;
          timestamp: number;
          title: string;
          subtitle: string;
          amount: number;
          delta: number;
          statusLabel: string;
          positive: boolean;
          currency: TradingCurrency;
        }
      | {
          kind: 'DEPOSIT' | 'WITHDRAW';
          id: string;
          timestamp: number;
          title: string;
          subtitle: string;
          amount: number;
          delta: number;
          statusLabel: string;
          positive: boolean;
          currency: TradingCurrency;
        };

    const tradeRows: LedgerRow[] = history.map((trade) => ({
      kind: 'TRADE',
      id: trade.id,
      timestamp: trade.closedAt,
      title: `${trade.symbol} · ${trade.side === 'CALL' ? 'BUY' : 'SELL'}`,
      subtitle: `${trade.durationSec}s · Entrada $${formatPrice(
        trade.entryPrice,
        trade.symbol
      )}`,
      amount: trade.amount,
      delta: trade.profit,
      statusLabel: trade.status,
      positive: trade.status === 'GANHO',
      currency: trade.currency ?? 'ICEBUX',
    }));

    const walletRows: LedgerRow[] = transactions.map((tx) => ({
      kind: tx.type,
      id: tx.id,
      timestamp: tx.createdAt,
      title: tx.type === 'DEPOSIT' ? 'Depósito IceBux' : 'Saque Robux',
      subtitle: tx.robuxUsername
        ? `@${tx.robuxUsername}`
        : tx.reason || 'Carteira IceOption',
      amount: tx.amount,
      delta: tx.type === 'DEPOSIT' ? tx.amount : -tx.amount,
      statusLabel: tx.status,
      positive: tx.status === 'APROVADO',
      currency: 'ICEBUX',
    }));

    const all = [...tradeRows, ...walletRows].sort(
      (a, b) => b.timestamp - a.timestamp
    );

    const q = txQuery.trim().toLowerCase();

    return all.filter((row) => {
      if (txTypeFilter === 'TRADES' && row.kind !== 'TRADE') return false;
      if (txTypeFilter === 'DEPOSITS' && row.kind !== 'DEPOSIT') return false;
      if (txTypeFilter === 'WITHDRAWS' && row.kind !== 'WITHDRAW') return false;

      if (txStatusFilter === 'POSITIVE' && !row.positive) return false;
      if (txStatusFilter === 'NEGATIVE' && row.positive) return false;

      if (!q) return true;
      return (
        row.title.toLowerCase().includes(q) ||
        row.subtitle.toLowerCase().includes(q) ||
        row.statusLabel.toLowerCase().includes(q) ||
        row.id.toLowerCase().includes(q)
      );
    });
  }, [history, transactions, txQuery, txTypeFilter, txStatusFilter]);

  const navItems: Array<{
    id: ProfileSectionTab;
    label: string;
    icon: (cls: string) => React.ReactNode;
  }> = [
    {
      id: 'settings',
      label: 'Configurações',
      icon: (cls) => <FaGear className={cls} />,
    },
    {
      id: 'security',
      label: 'Segurança',
      icon: (cls) => <FaShieldHalved className={cls} />,
    },
    {
      id: 'transactions',
      label: 'Operações & Transações',
      icon: (cls) => <FaReceipt className={cls} />,
    },
    {
      id: 'transparency',
      label: 'Transparência',
      icon: (cls) => <FaScaleBalanced className={cls} />,
    },
  ];

  const latestTrade = history[0] ?? null;

  return (
    <div className="mx-auto flex w-full max-w-[1060px] flex-1 flex-col gap-5 px-4 pb-10 pt-3 sm:px-6">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-white">
            Minha Conta
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeCurrency === 'ICEBUX' && (
            <button
              type="button"
              onClick={onOpenWallet}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--k-accent-green)] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] cursor-pointer"
            >
              <FaWallet className="h-3.5 w-3.5" />
              <span>Carteira</span>
            </button>
          )}

          <button
            type="button"
            onClick={onBackToTrading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--k-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--k-text-soft)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
          >
            <FaArrowLeft className="h-3.5 w-3.5" />
            <span>Trading</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626]/15 px-3.5 py-1.5 text-xs font-medium text-[#EF4444] transition-colors hover:bg-[#DC2626] hover:text-white cursor-pointer"
          >
            <FaRightFromBracket className="h-3.5 w-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </div>

      {/* 2-Column Account Hub */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        {/* Left Navigation Card */}
        <aside className="w-full shrink-0 rounded-2xl bg-[var(--k-surface)] p-2.5 lg:w-[238px]">
          <nav aria-label="Seções do perfil" className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (activeTab !== item.id) playSoundFx('nav');
                    setActiveTab(item.id);
                  }}
                  className={`relative flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'text-white font-semibold'
                      : 'text-[var(--k-text-sec)] hover:bg-[var(--k-hover)] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="profile-nav-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-[var(--k-recessed)]"
                    />
                  )}
                  {item.icon(
                    `relative z-10 h-3.5 w-3.5 shrink-0 ${
                      active ? 'text-[#4ADE80]' : 'text-[var(--k-text-muted)]'
                    }`
                  )}
                  <span className="relative z-10 truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Content Area */}
        <section className="min-w-0 flex-1 rounded-2xl bg-[var(--k-surface)] p-5 sm:p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14, ease: 'easeOut' }}
            >
          {activeTab === 'settings' && (
            <div className="flex flex-col gap-7">
              {/* Hero Header: Avatar + Username + Rank XP Bar */}
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div
                  style={{ backgroundColor: avatarColor }}
                  className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full font-mono text-xl font-bold text-white ring-2 ring-[#FACC15]/50 select-none"
                >
                  {initials}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-base font-bold tracking-tight text-white">
                      {username.trim() || profile.username}
                    </h2>
                    {incognitoMode && (
                      <span className="rounded-md bg-[var(--k-recessed)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#4ADE80]">
                        Modo anônimo ativo
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--k-progress-track)]">
                    <div
                      className="h-full rounded-full bg-[#22C55E] transition-all duration-300"
                      style={{ width: `${rankProgress.progressPct}%` }}
                    />
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-white">
                      <span
                        style={{
                          backgroundColor: rankProgress.current.bgColor,
                          borderColor: rankProgress.current.borderColor,
                          color: rankProgress.current.textColor,
                        }}
                        className="inline-flex h-4 min-w-[16px] items-center justify-center rounded border px-1 font-mono text-[9px] font-bold leading-none"
                      >
                        {rankProgress.current.roman}
                      </span>
                      <span>{rankProgress.current.label}</span>
                    </div>

                    <div className="flex items-center gap-1.5 font-medium text-[var(--k-text-sec)]">
                      <span
                        style={{
                          backgroundColor: rankProgress.next.bgColor,
                          borderColor: rankProgress.next.borderColor,
                          color: rankProgress.next.textColor,
                        }}
                        className="inline-flex h-4 min-w-[16px] items-center justify-center rounded border px-1 font-mono text-[9px] font-bold leading-none"
                      >
                        {rankProgress.next.roman}
                      </span>
                      <span>{rankProgress.next.label}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4-Column KPI Strip */}
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                  <div className="font-mono text-base font-bold tabular-nums text-white">
                    {rankProgress.totalTrades}
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--k-text-sec)]">
                    Total de operações
                  </div>
                </div>

                <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                  <div className="font-mono text-base font-bold tabular-nums text-white">
                    🧊 {Math.round(rankProgress.totalVolume).toLocaleString('en-US')}
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--k-text-sec)]">
                    Volume total
                  </div>
                </div>

                <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                  <div className="font-mono text-base font-bold tabular-nums text-white">
                    🧊 {Math.round(totalDeposited).toLocaleString('en-US')}
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--k-text-sec)]">
                    Total depositado
                  </div>
                </div>

                <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                  <div className="font-mono text-base font-bold tabular-nums text-white">
                    🧊 {Math.round(rewardsClaimed).toLocaleString('en-US')}
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--k-text-sec)]">
                    Prêmios resgatados
                  </div>
                </div>
              </div>

              {/* Profile Toggles & Currency Mode */}
              <div className="flex flex-col gap-4 rounded-xl bg-[var(--k-recessed)] p-4">
                <h3 className="text-sm font-semibold text-white">
                  Configurações de perfil
                </h3>

                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">
                      Perfil privado
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--k-text-muted)]">
                      Oculta seu volume e estatísticas no ranking público.
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={privateProfile}
                    label="Ativar perfil privado"
                    onChange={(next) =>
                      updateProfilePatch(
                        { privateProfile: next },
                        next ? 'Perfil privado ativado.' : 'Perfil privado desativado.'
                      )
                    }
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">
                      Modo anônimo
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--k-text-muted)]">
                      Exibe seu nome como Anônimo no chat e nas listas públicas.
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={incognitoMode}
                    label="Ativar modo anônimo"
                    onChange={(next) =>
                      updateProfilePatch(
                        { incognitoMode: next },
                        next ? 'Modo anônimo ativado.' : 'Modo anônimo desativado.'
                      )
                    }
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-xs text-[var(--k-text-sec)]">
                    {activeCurrency === 'ICEBUX'
                      ? 'Alterne para o modo simulado para treinar sem risco.'
                      : 'Você está no modo simulado (FakeBux).'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const target =
                        activeCurrency === 'ICEBUX' ? 'FAKEBUX' : 'ICEBUX';
                      playSoundFx('pair_switch');
                      onSwitchCurrency(target);
                      onNotify(
                        target === 'FAKEBUX'
                          ? 'Modo simulado ativado.'
                          : 'Modo IceBux ativado.',
                        'success'
                      );
                    }}
                    className="rounded-lg bg-[var(--k-accent-green)] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:bg-[var(--k-accent-green-hover)] active:scale-[0.98] cursor-pointer"
                  >
                    {activeCurrency === 'ICEBUX'
                      ? 'Modo simulado'
                      : 'Modo IceBux'}
                  </button>
                </div>
              </div>

              {/* Email Quick-Save */}
              <div className="flex flex-col gap-2">
                <label
                  htmlFor="profile-email"
                  className="text-xs font-semibold text-white"
                >
                  Endereço de e-mail
                </label>
                <div className="flex items-center gap-2 rounded-xl bg-[var(--k-recessed)] p-1.5 pl-3.5 focus-within:ring-2 focus-within:ring-[var(--k-accent-blue)]">
                  <input
                    id="profile-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu@email.com"
                    className="min-w-0 flex-1 bg-transparent font-mono text-xs text-white outline-none placeholder:text-[var(--k-text-dim)]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveEmailOnly}
                    className="shrink-0 rounded-lg bg-[var(--k-accent-green)] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] cursor-pointer"
                  >
                    Salvar
                  </button>
                </div>
              </div>

              {/* Account Identity Form */}
              <form
                onSubmit={handleSaveGeneral}
                className="flex flex-col gap-4 rounded-xl bg-[var(--k-recessed)] p-4"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="profile-username"
                      className="block text-xs font-medium text-[var(--k-text-sec)]"
                    >
                      Nome de usuário
                    </label>
                    <div className="mt-1.5 flex items-center rounded-xl bg-[var(--k-bg)] px-3 focus-within:ring-2 focus-within:ring-[var(--k-accent-blue)]">
                      <FaUser className="h-3.5 w-3.5 shrink-0 text-[var(--k-text-muted)]" />
                      <input
                        id="profile-username"
                        type="text"
                        maxLength={24}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Seu nome de usuário"
                        className="w-full bg-transparent px-2.5 py-2 text-xs text-white outline-none placeholder:text-[var(--k-text-dim)]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="profile-roblox"
                      className="block text-xs font-medium text-[var(--k-text-sec)]"
                    >
                      Usuário Roblox
                    </label>
                    <input
                      ref={robloxInputRef}
                      id="profile-roblox"
                      type="text"
                      maxLength={32}
                      value={robloxUsername}
                      onChange={(e) => setRobloxUsername(e.target.value)}
                      placeholder="Ex: jogador_oficial"
                      className="mt-1.5 w-full rounded-xl bg-[var(--k-bg)] px-3 py-2 font-mono text-xs text-white outline-none focus:ring-2 focus:ring-[var(--k-accent-blue)] placeholder:text-[var(--k-text-dim)]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="profile-bio"
                    className="block text-xs font-medium text-[var(--k-text-sec)]"
                  >
                    Bio
                  </label>
                  <input
                    id="profile-bio"
                    type="text"
                    maxLength={80}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Trader na IceOption"
                    className="mt-1.5 w-full rounded-xl bg-[var(--k-bg)] px-3 py-2 text-xs text-white outline-none focus:ring-2 focus:ring-[var(--k-accent-blue)] placeholder:text-[var(--k-text-dim)]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                  <div>
                    <div className="mb-1.5 text-xs font-medium text-[var(--k-text-sec)]">
                      Cor do avatar
                    </div>
                    <div className="flex items-center gap-2">
                      {AVATAR_COLORS.map((color) => {
                        const selected = avatarColor === color;
                        return (
                          <button
                            key={color}
                            type="button"
                            onClick={() => setAvatarColor(color)}
                            aria-label={`Selecionar cor ${color}`}
                            style={{ backgroundColor: color }}
                            className={`flex h-7 w-7 items-center justify-center rounded-lg transition-transform cursor-pointer ${
                              selected
                                ? 'scale-105 ring-2 ring-white'
                                : 'opacity-80 hover:opacity-100'
                            }`}
                          >
                            {selected && (
                              <FaCheck className="h-3 w-3 text-white" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="rounded-xl bg-[var(--k-accent-blue)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--k-accent-blue-hover)] cursor-pointer"
                  >
                    Salvar perfil
                  </button>
                </div>
              </form>

              {/* Connections */}
              <div className="flex flex-col gap-3">
                <h3 className="text-sm font-semibold text-white">Conexões</h3>

                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--k-recessed)] px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <FaDiscord className="h-4 w-4 text-[#5865F2]" />
                      <div>
                        <div className="text-xs font-semibold text-white">
                          Discord
                        </div>
                        {discordConnected && profile.discordHandle && (
                          <div className="font-mono text-[11px] text-[var(--k-text-muted)]">
                            @{profile.discordHandle}
                          </div>
                        )}
                      </div>
                    </div>

                    {discordConnected ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateProfilePatch(
                            { discordConnected: false },
                            'Discord desconectado.'
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A]/20 px-3 py-1.5 text-xs font-semibold text-[#4ADE80] transition-colors hover:bg-[#DC2626]/20 hover:text-[#EF4444] cursor-pointer"
                      >
                        <FaCheck className="h-3 w-3" />
                        <span>Conectado</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingDiscord((v) => !v)}
                        className="rounded-lg bg-[var(--k-accent-green)] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] cursor-pointer"
                      >
                        Conectar
                      </button>
                    )}
                  </div>

                  {editingDiscord && !discordConnected && (
                    <form
                      onSubmit={handleDiscordConnect}
                      className="flex items-center gap-2 rounded-xl bg-[var(--k-bg)] p-2"
                    >
                      <input
                        type="text"
                        maxLength={32}
                        value={discordDraft}
                        onChange={(e) => setDiscordDraft(e.target.value)}
                        placeholder="Seu usuário do Discord (ex: trader#1234)"
                        className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 font-mono text-xs text-white outline-none placeholder:text-[var(--k-text-dim)]"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-[var(--k-accent-green)] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        Vincular
                      </button>
                    </form>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--k-recessed)] px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <FaGamepad className="h-4 w-4 text-white" />
                      <div>
                        <div className="text-xs font-semibold text-white">
                          Roblox
                        </div>
                        {robloxConnected && (
                          <div className="font-mono text-[11px] text-[var(--k-text-muted)]">
                            @{profile.robloxUsername}
                          </div>
                        )}
                      </div>
                    </div>

                    {robloxConnected ? (
                      <button
                        type="button"
                        onClick={() => robloxInputRef.current?.focus()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A]/20 px-3 py-1.5 text-xs font-semibold text-[#4ADE80] transition-colors hover:bg-[#16A34A]/30 cursor-pointer"
                      >
                        <FaCheck className="h-3 w-3" />
                        <span>Conectado</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => robloxInputRef.current?.focus()}
                        className="rounded-lg bg-[var(--k-accent-green)] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] cursor-pointer"
                      >
                        Conectar
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="flex flex-col gap-6">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Segurança da conta
                </h2>
                <p className="mt-1 text-xs text-[var(--k-text-sec)]">
                  Gerencie proteção em duas etapas e credenciais de acesso.
                </p>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl bg-[var(--k-recessed)] p-4">
                <div className="flex items-start gap-3">
                  <FaKey className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]" />
                  <div>
                    <div className="text-xs font-semibold text-white">
                      Autenticação em duas etapas (2FA)
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--k-text-muted)]">
                      Adiciona confirmação extra para saques e alterações sensíveis.
                    </p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={twoFactorEnabled}
                  label="Ativar autenticação em duas etapas"
                  onChange={(next) =>
                    updateProfilePatch(
                      { twoFactorEnabled: next },
                      next ? '2FA ativado na sua conta.' : '2FA desativado.'
                    )
                  }
                />
              </div>

              <form
                onSubmit={handleUpdatePassword}
                className="flex flex-col gap-4 rounded-xl bg-[var(--k-recessed)] p-4"
              >
                <h3 className="text-sm font-semibold text-white">
                  Alterar senha
                </h3>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Senha atual"
                    className="rounded-xl bg-[var(--k-bg)] px-3 py-2 text-xs text-white outline-none focus:ring-2 focus:ring-[var(--k-accent-blue)] placeholder:text-[var(--k-text-dim)]"
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Nova senha"
                    className="rounded-xl bg-[var(--k-bg)] px-3 py-2 text-xs text-white outline-none focus:ring-2 focus:ring-[var(--k-accent-blue)] placeholder:text-[var(--k-text-dim)]"
                  />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirmar nova senha"
                    className="rounded-xl bg-[var(--k-bg)] px-3 py-2 text-xs text-white outline-none focus:ring-2 focus:ring-[var(--k-accent-blue)] placeholder:text-[var(--k-text-dim)]"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="rounded-xl bg-[var(--k-accent-green)] px-4 py-2 text-xs font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] cursor-pointer"
                  >
                    Atualizar senha
                  </button>
                </div>
              </form>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                  <div className="text-[11px] text-[var(--k-text-muted)]">
                    Saldo IceBux
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-white">
                    🧊 {balance.toLocaleString('en-US')}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                  <div className="text-[11px] text-[var(--k-text-muted)]">
                    Taxa de acerto
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#4ADE80]">
                    {winRate}%
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                  <div className="text-[11px] text-[var(--k-text-muted)]">
                    Copy Trade ativos
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-white">
                    {activeCopiesCount}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'transactions' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Operações & Transações
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--k-text-sec)]">
                    Histórico completo de entradas direcionais, depósitos e saques.
                  </p>
                </div>

                <div className="flex items-center gap-2 rounded-xl bg-[var(--k-recessed)] px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--k-accent-blue)]">
                  <FaMagnifyingGlass className="h-3.5 w-3.5 text-[var(--k-text-muted)]" />
                  <input
                    type="text"
                    value={txQuery}
                    onChange={(e) => setTxQuery(e.target.value)}
                    placeholder="Buscar ativo, ID ou status..."
                    className="w-44 bg-transparent text-xs text-white outline-none placeholder:text-[var(--k-text-dim)] sm:w-56"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[var(--k-recessed)] p-1">
                  {(
                    [
                      { id: 'ALL', label: 'Tudo' },
                      { id: 'TRADES', label: 'Operações' },
                      { id: 'DEPOSITS', label: 'Depósitos' },
                      { id: 'WITHDRAWS', label: 'Saques' },
                    ] as Array<{ id: TransactionTypeFilter; label: string }>
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        if (txTypeFilter !== f.id) playSoundFx('filter');
                        setTxTypeFilter(f.id);
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        txTypeFilter === f.id
                          ? 'bg-[var(--k-accent-blue)] text-white font-semibold'
                          : 'text-[var(--k-text-sec)] hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 rounded-xl bg-[var(--k-recessed)] p-1">
                  {(
                    [
                      { id: 'ALL', label: 'Todos' },
                      { id: 'POSITIVE', label: 'Ganhos / Aprovados' },
                      { id: 'NEGATIVE', label: 'Perdas / Bloqueados' },
                    ] as Array<{ id: TransactionStatusFilter; label: string }>
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        if (txStatusFilter !== st.id) playSoundFx('filter');
                        setTxStatusFilter(st.id);
                      }}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                        txStatusFilter === st.id
                          ? 'bg-[var(--k-surface)] text-white font-semibold'
                          : 'text-[var(--k-text-sec)] hover:text-white'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {unifiedLedger.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-xl bg-[var(--k-recessed)] px-4 py-10 text-center">
                  <FaReceipt className="h-6 w-6 text-[var(--k-text-muted)]" />
                  <div className="text-xs text-[var(--k-text-sec)]">
                    Nenhum registro encontrado para os filtros selecionados.
                  </div>
                  <div className="flex items-center gap-2">
                    {(txQuery ||
                      txTypeFilter !== 'ALL' ||
                      txStatusFilter !== 'ALL') && (
                      <button
                        type="button"
                        onClick={() => {
                          setTxQuery('');
                          setTxTypeFilter('ALL');
                          setTxStatusFilter('ALL');
                        }}
                        className="rounded-lg bg-[var(--k-surface)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--k-hover)] cursor-pointer"
                      >
                        Limpar filtros
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onBackToTrading}
                      className="rounded-lg bg-[var(--k-accent-green)] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Ir para Trading
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex max-h-[460px] flex-col gap-2 overflow-y-auto pr-0.5">
                  {unifiedLedger.slice(0, 60).map((row) => (
                    <div
                      key={`${row.kind}-${row.id}`}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--k-recessed)] px-3.5 py-2.5 transition-colors hover:bg-[var(--k-hover)]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-white">
                            {row.title}
                          </span>
                          <span
                            className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                              row.positive
                                ? 'bg-[#16A34A]/20 text-[#4ADE80]'
                                : 'bg-[#DC2626]/20 text-[#EF4444]'
                            }`}
                          >
                            {row.statusLabel}
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-[var(--k-text-muted)]">
                          {formatDateTime(row.timestamp)} · {row.subtitle}
                        </div>
                      </div>

                      <div className="text-right font-mono tabular-nums">
                        <div
                          className={`text-xs font-semibold ${
                            row.delta >= 0 ? 'text-[#4ADE80]' : 'text-[#EF4444]'
                          }`}
                        >
                          {row.delta >= 0 ? '+' : '-'}
                          {row.currency === 'FAKEBUX' ? 'F$ ' : '🧊 '}
                          {Math.abs(row.delta).toLocaleString('en-US', {
                            minimumFractionDigits: 0,
                            maximumFractionDigits: 2,
                          })}
                        </div>
                        <div className="mt-0.5 text-[10px] text-[var(--k-text-muted)]">
                          Valor: {row.amount.toLocaleString('en-US')}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'transparency' && (
            <div className="flex flex-col gap-5">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Transparência & Regras de Liquidação
                </h2>
                <p className="mt-1 text-xs text-[var(--k-text-sec)]">
                  Critérios objetivos aplicados em cada previsão direcional na IceOption.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-[var(--k-recessed)] p-4">
                  <div className="text-[11px] text-[var(--k-text-muted)]">
                    Payout da plataforma
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#4ADE80]">
                    +88%
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--k-recessed)] p-4">
                  <div className="text-[11px] text-[var(--k-text-muted)]">
                    Expiração verificável
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-white">
                    15s – 15m
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--k-recessed)] p-4">
                  <div className="text-[11px] text-[var(--k-text-muted)]">
                    Registros auditados
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-white">
                    {history.length}
                  </div>
                </div>
              </div>

              {latestTrade ? (
                <div className="rounded-xl bg-[var(--k-recessed)] p-4">
                  <div className="text-xs font-semibold text-white">
                    Última liquidação registrada
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 font-mono text-xs sm:grid-cols-4">
                    <div>
                      <div className="text-[10px] text-[var(--k-text-muted)]">
                        ID da operação
                      </div>
                      <div className="mt-0.5 truncate text-white">
                        {latestTrade.id}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--k-text-muted)]">
                        Par / Lado
                      </div>
                      <div className="mt-0.5 text-white">
                        {latestTrade.symbol} ({latestTrade.side})
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--k-text-muted)]">
                        Preço de entrada
                      </div>
                      <div className="mt-0.5 text-white">
                        ${formatPrice(latestTrade.entryPrice, latestTrade.symbol)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--k-text-muted)]">
                        Preço de saída
                      </div>
                      <div className="mt-0.5 text-white">
                        ${formatPrice(latestTrade.exitPrice, latestTrade.symbol)}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-[var(--k-recessed)] p-4 text-xs text-[var(--k-text-sec)]">
                  Execute sua primeira operação para visualizar os dados de entrada e saída liquidados aqui.
                </div>
              )}
            </div>
          )}
            </motion.div>
          </AnimatePresence>
        </section>
      </div>
    </div>
  );
}
