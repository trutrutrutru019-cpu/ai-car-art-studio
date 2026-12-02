// @ts-nocheck
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  FaArrowUpRightFromSquare,
  FaCheck,
  FaChevronRight,
  FaCircleCheck,
  FaCoins,
  FaCopy,
  FaGamepad,
  FaGift,
  FaLink,
  FaMoneyBillTransfer,
  FaWallet,
  FaXmark,
} from 'react-icons/fa6';
import { sanitizeHttpUrl } from '../utils/adminAlgorithm';
import { playSoundFx } from '../utils/soundFx';
import type {
  RobuxDepositAccount,
  RobuxGamepass,
  WithdrawalTierRule,
} from '../types/trading';

export const MIN_DEPOSIT_ROBUX = 100;
export const MIN_WITHDRAWAL_ROBUX = 200;

type WalletStep = 'method' | 'robux' | 'crypto';
type CryptoAssetId = 'USDT' | 'BTC' | 'ETH' | 'SOL';

interface CryptoAssetConfig {
  id: CryptoAssetId;
  name: string;
  network: string;
  color: string;
  address: string;
}

const CRYPTO_ASSETS: CryptoAssetConfig[] = [
  {
    id: 'USDT',
    name: 'Tether',
    network: 'TRC20',
    color: '#26A17B',
    address: 'TX8mK4vP9qR2nL7wZ3cF6hJ1sB5yD8uN4pA',
  },
  {
    id: 'BTC',
    name: 'Bitcoin',
    network: 'Bitcoin',
    color: '#F7931A',
    address: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
  },
  {
    id: 'ETH',
    name: 'Ethereum',
    network: 'ERC20',
    color: '#627EEA',
    address: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
  },
  {
    id: 'SOL',
    name: 'Solana',
    network: 'Solana',
    color: '#14F195',
    address: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
  },
];

interface WalletPageProps {
  initialTab: 'deposit' | 'withdraw';
  balance: number;
  robuxBalance?: number;
  icebuxBalance?: number;
  withdrawalTiers: WithdrawalTierRule[];
  robuxAccounts?: RobuxDepositAccount[];
  activeRobuxAccountId?: string | null;
  gamepasses?: RobuxGamepass[];
  defaultRobuxUser?: string;
  onTabChange?: (tab: 'deposit' | 'withdraw') => void;
  onClose: () => void;
  onDeposit: (
    amount: number,
    robuxUsername?: string,
    cryptoAsset?: string
  ) => void;
  onWithdraw: (
    amount: number,
    robuxUsername: string
  ) => { ok: boolean; message: string };
  onCryptoWithdraw?: (
    amount: number,
    asset: string,
    address: string
  ) => { ok: boolean; message: string };
  onNotify: (message: string, tone: 'error' | 'success') => void;
}

function RobuxEmblem({
  size = 18,
  tone = 'green',
}: {
  size?: number;
  tone?: 'green' | 'white';
}) {
  const strokeColor = tone === 'white' ? '#FFFFFF' : '#4ADE80';
  const fillColor = tone === 'white' ? '#FFFFFF' : '#16A34A';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <polygon
        points="12,2 20.66,7 20.66,17 12,22 3.34,17 3.34,7"
        stroke={strokeColor}
        strokeWidth="2.1"
        fill={fillColor}
        fillOpacity={tone === 'white' ? '0.18' : '0.2'}
      />
      <rect x="9.25" y="9.25" width="5.5" height="5.5" fill={strokeColor} />
    </svg>
  );
}

export function WalletPage({
  initialTab,
  balance,
  icebuxBalance,
  withdrawalTiers,
  robuxAccounts = [],
  activeRobuxAccountId = null,
  gamepasses = [],
  defaultRobuxUser = '',
  onTabChange,
  onClose,
  onDeposit,
  onWithdraw,
  onCryptoWithdraw,
  onNotify,
}: WalletPageProps) {
  const [tab, setTab] = useState<'deposit' | 'withdraw'>(initialTab);
  const [step, setStep] = useState<WalletStep>('method');

  // Robux state
  const [depositInput, setDepositInput] = useState<string>('');
  const [withdrawInput, setWithdrawInput] = useState<string>(
    String(MIN_WITHDRAWAL_ROBUX)
  );
  const [robuxUser, setRobuxUser] = useState<string>(defaultRobuxUser);
  const [isEditingAccount, setIsEditingAccount] = useState<boolean>(false);
  const [accountDraft, setAccountDraft] = useState<string>(defaultRobuxUser);
  const [withdrawReward, setWithdrawReward] = useState<{
    amount: number;
    robuxUsername: string;
    createdAt: number;
  } | null>(null);

  // Crypto state
  const [selectedCrypto, setSelectedCrypto] = useState<CryptoAssetId>('USDT');
  const [cryptoDepositInput, setCryptoDepositInput] = useState<string>('');
  const [cryptoWithdrawInput, setCryptoWithdrawInput] = useState<string>('');
  const [cryptoAddressInput, setCryptoAddressInput] = useState<string>('');
  const [copiedAddress, setCopiedAddress] = useState<boolean>(false);

  const activeAccounts = useMemo(
    () =>
      robuxAccounts.filter(
        (acc) => acc.active && acc.username.trim().length > 0
      ),
    [robuxAccounts]
  );

  const defaultSelectedAccountId = useMemo(() => {
    if (
      activeRobuxAccountId &&
      activeAccounts.some((acc) => acc.id === activeRobuxAccountId)
    ) {
      return activeRobuxAccountId;
    }
    return activeAccounts[0]?.id ?? '';
  }, [activeAccounts, activeRobuxAccountId]);

  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    defaultSelectedAccountId
  );

  useEffect(() => {
    if (!activeAccounts.some((acc) => acc.id === selectedAccountId)) {
      setSelectedAccountId(defaultSelectedAccountId);
    }
  }, [activeAccounts, defaultSelectedAccountId, selectedAccountId]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (defaultRobuxUser && !robuxUser) {
      setRobuxUser(defaultRobuxUser);
      setAccountDraft(defaultRobuxUser);
    }
  }, [defaultRobuxUser, robuxUser]);

  const switchTab = (next: 'deposit' | 'withdraw') => {
    if (next !== tab) {
      playSoundFx('select', { stepIndex: next === 'deposit' ? 0 : 1 });
    }
    setTab(next);
    setIsEditingAccount(false);
    setWithdrawReward(null);
    onTabChange?.(next);
  };

  const selectMethodStep = (next: 'crypto' | 'robux') => {
    if (next !== step) {
      playSoundFx('select', { stepIndex: next === 'crypto' ? 1 : 2 });
    }
    setWithdrawReward(null);
    setIsEditingAccount(false);
    setStep(next);
  };

  const selectedAccount = useMemo(
    () => activeAccounts.find((acc) => acc.id === selectedAccountId) ?? null,
    [activeAccounts, selectedAccountId]
  );

  const activeGamepasses = useMemo(() => {
    const valid = gamepasses.filter(
      (g) => g.active && sanitizeHttpUrl(g.gamepassUrl) !== null
    );
    if (activeAccounts.length === 0) {
      return valid;
    }
    if (!selectedAccount) {
      return [];
    }
    const accountMatched = valid.filter(
      (g) => g.accountId === selectedAccount.id
    );
    if (accountMatched.length > 0) {
      return accountMatched;
    }
    if (selectedAccount.id === defaultSelectedAccountId) {
      const knownIds = new Set(robuxAccounts.map((a) => a.id));
      return valid.filter((g) => !g.accountId || !knownIds.has(g.accountId));
    }
    return [];
  }, [
    activeAccounts.length,
    defaultSelectedAccountId,
    gamepasses,
    robuxAccounts,
    selectedAccount,
  ]);

  const cleanRobuxUser = robuxUser.trim();
  const robloxInitials =
    cleanRobuxUser
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 2)
      .toUpperCase() || 'RB';

  const depositNumeric = Number(depositInput);
  const isDepositBelowMin =
    depositInput.trim().length > 0 &&
    (!Number.isFinite(depositNumeric) || depositNumeric < MIN_DEPOSIT_ROBUX);
  const isDepositValid =
    Number.isFinite(depositNumeric) && depositNumeric >= MIN_DEPOSIT_ROBUX;

  const withdrawNumeric = Number(withdrawInput);
  const isWithdrawBelowMin =
    !Number.isFinite(withdrawNumeric) || withdrawNumeric < MIN_WITHDRAWAL_ROBUX;
  const isWithdrawAboveBalance =
    Number.isFinite(withdrawNumeric) && withdrawNumeric > balance;
  const isWithdrawUserMissing = !cleanRobuxUser;
  const isTierBlocked =
    !isWithdrawBelowMin &&
    !isWithdrawAboveBalance &&
    !withdrawalTiers.some(
      (t) =>
        t.authorized &&
        withdrawNumeric >= t.minAmount &&
        withdrawNumeric <= t.maxAmount
    );
  const canWithdraw =
    !isWithdrawBelowMin && !isWithdrawAboveBalance && !isWithdrawUserMissing;

  const currentCrypto = useMemo(
    () => CRYPTO_ASSETS.find((a) => a.id === selectedCrypto) ?? CRYPTO_ASSETS[0],
    [selectedCrypto]
  );

  const cryptoDepositNumeric = Number(cryptoDepositInput);
  const isCryptoDepositValid =
    Number.isFinite(cryptoDepositNumeric) && cryptoDepositNumeric >= 1;

  const cryptoAvailableBalance = icebuxBalance ?? balance;
  const cryptoWithdrawNumeric = Number(cryptoWithdrawInput);
  const isCryptoWithdrawValid =
    Number.isFinite(cryptoWithdrawNumeric) &&
    cryptoWithdrawNumeric >= 10 &&
    cryptoWithdrawNumeric <= cryptoAvailableBalance &&
    cryptoAddressInput.trim().length >= 8;

  const handleSaveAccount = () => {
    const trimmed = accountDraft.trim();
    if (!trimmed) {
      onNotify('Informe um usuário Roblox válido.', 'error');
      return;
    }
    setRobuxUser(trimmed);
    setIsEditingAccount(false);
  };

  const handleDepositSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isDepositValid) {
      playSoundFx('error');
      onNotify(`Valor mínimo de ${MIN_DEPOSIT_ROBUX} R$.`, 'error');
      return;
    }
    if (!cleanRobuxUser) {
      playSoundFx('error');
      onNotify('Informe sua conta Roblox.', 'error');
      return;
    }
    const clean = Number(depositNumeric.toFixed(2));
    onDeposit(clean, cleanRobuxUser);
    playSoundFx('coin');
    onNotify(
      `Depósito de R$ ${clean.toLocaleString('en-US')} creditado em Coins.`,
      'success'
    );
    setDepositInput('');
    onClose();
  };

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isWithdrawBelowMin) {
      playSoundFx('error');
      onNotify(`Mínimo de ${MIN_WITHDRAWAL_ROBUX} R$.`, 'error');
      return;
    }
    if (isWithdrawUserMissing) {
      playSoundFx('error');
      onNotify('Informe sua conta Roblox.', 'error');
      return;
    }
    if (isWithdrawAboveBalance) {
      playSoundFx('error');
      onNotify('Saldo insuficiente.', 'error');
      return;
    }
    const cleanAmount = Number(withdrawNumeric.toFixed(2));
    const result = onWithdraw(cleanAmount, cleanRobuxUser);
    if (!result.ok) {
      playSoundFx('error');
      onNotify(result.message, 'error');
      return;
    }
    playSoundFx('coin');
    setWithdrawReward({
      amount: cleanAmount,
      robuxUsername: cleanRobuxUser,
      createdAt: Date.now(),
    });
  };

  const handleCopyCryptoAddress = async () => {
    try {
      await navigator.clipboard.writeText(currentCrypto.address);
      setCopiedAddress(true);
      playSoundFx('copy_clip');
      onNotify(`Endereço ${currentCrypto.id} copiado.`, 'success');
      window.setTimeout(() => setCopiedAddress(false), 1800);
    } catch {
      playSoundFx('error');
      onNotify('Não foi possível copiar o endereço.', 'error');
    }
  };

  const handleCryptoDepositSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCryptoDepositValid) {
      playSoundFx('error');
      onNotify('Informe um valor mínimo de $1.', 'error');
      return;
    }
    const clean = Number(cryptoDepositNumeric.toFixed(2));
    onDeposit(clean, undefined, currentCrypto.id);
    playSoundFx('coin');
    onNotify(
      `Depósito via ${currentCrypto.id} de 🧊 ${clean.toLocaleString('en-US')} creditado.`,
      'success'
    );
    setCryptoDepositInput('');
    onClose();
  };

  const handleCryptoWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(cryptoWithdrawNumeric) || cryptoWithdrawNumeric < 10) {
      playSoundFx('error');
      onNotify('Valor mínimo de saque crypto: $10.', 'error');
      return;
    }
    if (cryptoWithdrawNumeric > cryptoAvailableBalance) {
      playSoundFx('error');
      onNotify('Saldo insuficiente em IceBux.', 'error');
      return;
    }
    const addr = cryptoAddressInput.trim();
    if (addr.length < 8) {
      playSoundFx('error');
      onNotify('Informe um endereço de carteira válido.', 'error');
      return;
    }
    if (!onCryptoWithdraw) return;
    const result = onCryptoWithdraw(
      Number(cryptoWithdrawNumeric.toFixed(2)),
      currentCrypto.id,
      addr
    );
    if (!result.ok) {
      playSoundFx('error');
      onNotify(result.message, 'error');
      return;
    }
    playSoundFx('coin');
    onNotify(result.message, 'success');
    setCryptoWithdrawInput('');
    setCryptoAddressInput('');
    onClose();
  };

  const renderDepositWithdrawSwitch = () => (
    <div
      role="tablist"
      aria-label="Ações da carteira"
      className="flex items-center gap-1 rounded-xl bg-[var(--k-recessed)] p-1"
    >
      <button
        type="button"
        role="tab"
        aria-selected={tab === 'deposit'}
        onClick={() => switchTab('deposit')}
        className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
          tab === 'deposit'
            ? 'text-white'
            : 'text-[var(--k-text-sec)] hover:text-white'
        }`}
      >
        {tab === 'deposit' && (
          <motion.span
            layoutId="wallet-tab-pill"
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            className="absolute inset-0 rounded-lg bg-[var(--k-accent-blue)] shadow-sm"
          />
        )}
        <FaWallet className="relative z-10 h-3 w-3 shrink-0" />
        <span className="relative z-10">Depositar</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={tab === 'withdraw'}
        onClick={() => switchTab('withdraw')}
        className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
          tab === 'withdraw'
            ? 'text-white'
            : 'text-[var(--k-text-sec)] hover:text-white'
        }`}
      >
        {tab === 'withdraw' && (
          <motion.span
            layoutId="wallet-tab-pill"
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            className="absolute inset-0 rounded-lg bg-[var(--k-accent-blue)] shadow-sm"
          />
        )}
        <FaMoneyBillTransfer className="relative z-10 h-3 w-3 shrink-0" />
        <span className="relative z-10">Sacar</span>
      </button>
    </div>
  );

  return (
    <section
      aria-label={tab === 'deposit' ? 'Carteira · Depositar' : 'Carteira · Sacar'}
      className="w-full"
    >
      {/* Top Modal Header */}
      <div className="flex items-center justify-between gap-2 pb-4">
        {step === 'method' ? (
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--k-accent-green)]/15 text-[#4ADE80]">
              <FaWallet className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-semibold text-white">Carteira</h2>
          </div>
        ) : (
          <div className="flex items-center gap-1 rounded-xl bg-[var(--k-recessed)] p-1">
            <button
              type="button"
              onClick={() => selectMethodStep('crypto')}
              className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                step === 'crypto'
                  ? 'text-white'
                  : 'text-[var(--k-text-sec)] hover:text-white'
              }`}
            >
              {step === 'crypto' && (
                <motion.span
                  layoutId="wallet-method-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 rounded-lg bg-[var(--k-active)] shadow-sm"
                />
              )}
              <FaCoins className="relative z-10 h-3 w-3 shrink-0 text-[#F7931A]" />
              <span className="relative z-10">Crypto</span>
            </button>
            <button
              type="button"
              onClick={() => selectMethodStep('robux')}
              className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                step === 'robux'
                  ? 'text-white'
                  : 'text-[var(--k-text-sec)] hover:text-white'
              }`}
            >
              {step === 'robux' && (
                <motion.span
                  layoutId="wallet-method-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 rounded-lg bg-[var(--k-active)] shadow-sm"
                />
              )}
              <RobuxEmblem size={13} />
              <span className="relative z-10">Robux</span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar carteira"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--k-recessed)] text-[var(--k-text-sec)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
        >
          <FaXmark className="h-4 w-4" />
        </button>
      </div>

      <AnimatePresence mode="wait">
        {/* Step 1: Method Picker (Crypto vs Game Coins) */}
        {step === 'method' && (
          <motion.div
            key="step-method"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
          >
            <button
              type="button"
              onClick={() => selectMethodStep('crypto')}
              className="group flex items-center justify-between gap-3 rounded-xl bg-[var(--k-recessed)] p-4 text-left transition-all hover:bg-[var(--k-hover)] hover:ring-1 hover:ring-[var(--k-accent-blue)]/50 active:scale-[0.98] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F7931A]/15 text-[#F7931A]">
                  <FaCoins className="h-4.5 w-4.5" />
                </div>
                <div className="text-sm font-semibold text-white">Crypto</div>
              </div>
              <FaChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--k-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-white" />
            </button>

            <button
              type="button"
              onClick={() => selectMethodStep('robux')}
              className="group flex items-center justify-between gap-3 rounded-xl bg-[var(--k-recessed)] p-4 text-left transition-all hover:bg-[var(--k-hover)] hover:ring-1 hover:ring-[#4ADE80]/50 active:scale-[0.98] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#16A34A]/15 text-[#4ADE80]">
                  <FaGamepad className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white">
                    Game Coins
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-[#4ADE80]">
                    Robux
                  </div>
                </div>
              </div>
              <FaChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--k-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-white" />
            </button>
          </motion.div>
        )}

        {/* Step 2a: Crypto Flow */}
        {step === 'crypto' && (
          <motion.div
            key="step-crypto"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className="flex flex-col gap-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: currentCrypto.color }}
                />
                <h3 className="text-base font-semibold text-white">
                  {currentCrypto.id}
                </h3>
                <span className="rounded-md bg-[var(--k-recessed)] px-2 py-0.5 font-mono text-[11px] text-[var(--k-text-soft)]">
                  {currentCrypto.network}
                </span>
                <span className="rounded-md bg-[var(--k-recessed)] px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[#4ADE80]">
                  🧊 {cryptoAvailableBalance.toLocaleString('en-US')}
                </span>
              </div>

              {renderDepositWithdrawSwitch()}
            </div>

            {/* Asset Switcher */}
            <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-[var(--k-recessed)] p-1.5">
              {CRYPTO_ASSETS.map((asset) => {
                const active = asset.id === selectedCrypto;
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => {
                      setSelectedCrypto(asset.id);
                      setCopiedAddress(false);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--k-accent-blue)] text-white shadow-sm'
                        : 'text-[var(--k-text-sec)] hover:bg-[var(--k-hover)] hover:text-white'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: asset.color }}
                    />
                    <span>{asset.id}</span>
                  </button>
                );
              })}
            </div>

            {tab === 'deposit' ? (
              <form
                onSubmit={handleCryptoDepositSubmit}
                className="flex flex-col gap-3"
              >
                <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--k-text-sec)]">
                    <span>{currentCrypto.network}</span>
                    <button
                      type="button"
                      onClick={handleCopyCryptoAddress}
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--k-hover)] px-2 py-1 font-mono text-[11px] text-white transition-colors hover:bg-[var(--k-active)] cursor-pointer"
                    >
                      {copiedAddress ? (
                        <>
                          <FaCheck className="h-3 w-3 text-[#4ADE80]" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <FaCopy className="h-3 w-3" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="mt-2 break-all font-mono text-xs text-white select-all">
                    {currentCrypto.address}
                  </div>
                </div>

                <div className="flex items-center gap-2.5 rounded-xl bg-[var(--k-recessed)] px-3.5 py-3 focus-within:ring-2 focus-within:ring-[#4ADE80]/60 transition-shadow">
                  <span className="font-mono text-base font-bold text-[#4ADE80]">
                    $
                  </span>
                  <input
                    id="wallet-crypto-deposit-amount"
                    type="number"
                    min={1}
                    step="any"
                    aria-label="Valor do depósito"
                    value={cryptoDepositInput}
                    onChange={(e) => setCryptoDepositInput(e.target.value)}
                    placeholder="Digite o valor"
                    className="w-full bg-transparent font-mono text-xl font-bold tabular-nums text-white outline-none placeholder:text-sm placeholder:font-normal placeholder:text-[var(--k-text-muted)]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!isCryptoDepositValid}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--k-accent-green)] px-5 py-2.5 text-sm font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span>Depositar</span>
                  <span className="font-mono tabular-nums">
                    ${isCryptoDepositValid ? cryptoDepositNumeric : 0}
                  </span>
                </button>
              </form>
            ) : (
              <form
                onSubmit={handleCryptoWithdrawSubmit}
                className="flex flex-col gap-3"
              >
                <input
                  id="wallet-crypto-withdraw-address"
                  type="text"
                  aria-label={`Endereço ${currentCrypto.id}`}
                  value={cryptoAddressInput}
                  onChange={(e) => setCryptoAddressInput(e.target.value)}
                  placeholder={`Endereço ${currentCrypto.id} (${currentCrypto.network})`}
                  className="w-full rounded-xl bg-[var(--k-recessed)] px-3.5 py-3 font-mono text-xs text-white outline-none focus:ring-2 focus:ring-[var(--k-accent-blue)] placeholder:text-[var(--k-text-muted)]"
                />

                <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--k-recessed)] px-3.5 py-3 focus-within:ring-2 focus-within:ring-[#4ADE80]/60 transition-shadow">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#4ADE80]">
                      $
                    </span>
                    <input
                      id="wallet-crypto-withdraw-amount"
                      type="number"
                      min={10}
                      step="any"
                      aria-label="Valor do saque"
                      value={cryptoWithdrawInput}
                      onChange={(e) => setCryptoWithdrawInput(e.target.value)}
                      placeholder="Mínimo $10"
                      className="w-full bg-transparent font-mono text-sm font-semibold tabular-nums text-white outline-none placeholder:font-normal placeholder:text-[var(--k-text-muted)]"
                    />
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-[#4ADE80]">
                    {currentCrypto.id}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={!isCryptoWithdrawValid}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--k-accent-green)] px-5 py-2.5 text-sm font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <FaMoneyBillTransfer className="h-4 w-4 shrink-0" />
                  <span>Sacar {currentCrypto.id}</span>
                </button>
              </form>
            )}
          </motion.div>
        )}

        {/* Step 2b: Robux Flow */}
        {step === 'robux' && (
          <motion.div
            key="step-robux"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <RobuxEmblem size={20} />
                <h3 className="text-base font-semibold text-white">Robux</h3>
                <span className="rounded-lg bg-[var(--k-recessed)] px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums text-[#4ADE80]">
                  R$ {balance.toLocaleString('en-US')}
                </span>
              </div>

              {renderDepositWithdrawSwitch()}
            </div>

            {tab === 'deposit' ? (
              <form
                onSubmit={handleDepositSubmit}
                className="mt-4 flex flex-col gap-3.5"
              >
                {/* User's Roblox Account */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--k-recessed)] px-3.5 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--k-active)] font-mono text-xs font-bold text-white">
                      {robloxInitials}
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0 text-sm font-semibold text-white">
                      <span className="truncate font-mono">
                        {cleanRobuxUser || 'Definir conta'}
                      </span>
                      <FaLink className="h-3.5 w-3.5 shrink-0 text-[var(--k-text-muted)]" />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setAccountDraft(robuxUser);
                      setIsEditingAccount((v) => !v);
                    }}
                    className="rounded-lg bg-[var(--k-active)] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[var(--k-hover)] cursor-pointer whitespace-nowrap"
                  >
                    {isEditingAccount ? 'Cancelar' : 'Trocar conta'}
                  </button>
                </div>

                {isEditingAccount && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={accountDraft}
                      onChange={(e) => setAccountDraft(e.target.value)}
                      placeholder="Usuário do Roblox"
                      className="w-full rounded-xl bg-[var(--k-recessed)] px-3.5 py-2.5 font-mono text-xs text-white outline-none focus:ring-2 focus:ring-[var(--k-accent-blue)] placeholder:text-[var(--k-text-muted)]"
                    />
                    <button
                      type="button"
                      onClick={handleSaveAccount}
                      className="shrink-0 rounded-xl bg-[var(--k-accent-blue)] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--k-accent-blue-hover)] cursor-pointer"
                    >
                      Salvar
                    </button>
                  </div>
                )}

                {/* Account Selector ("1 conta por dia") */}
                {activeAccounts.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 rounded-xl bg-[var(--k-recessed)] p-1.5">
                    {activeAccounts.map((acc) => {
                      const isSelected = selectedAccount?.id === acc.id;
                      const isDayMain = acc.id === activeRobuxAccountId;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => setSelectedAccountId(acc.id)}
                          className={`flex flex-1 min-w-[120px] items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--k-accent-blue)] text-white font-semibold shadow-sm'
                              : 'text-[var(--k-text-sec)] hover:bg-[var(--k-hover)] hover:text-white'
                          }`}
                        >
                          <span className="truncate font-mono">
                            {acc.username}
                          </span>
                          {isDayMain && (
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold shrink-0 ${
                                isSelected
                                  ? 'bg-white/20 text-white'
                                  : 'bg-[#16A34A]/20 text-[#4ADE80]'
                              }`}
                            >
                              Hoje
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Clean Typable Deposit Input */}
                <div className="flex items-center gap-2.5 rounded-xl bg-[var(--k-recessed)] px-4 py-3.5 focus-within:ring-2 focus-within:ring-[#4ADE80]/60 transition-shadow">
                  <RobuxEmblem size={22} />
                  <input
                    id="wallet-deposit-amount"
                    type="number"
                    min={MIN_DEPOSIT_ROBUX}
                    step="any"
                    aria-label="Valor em Robux para depósito"
                    value={depositInput}
                    onChange={(e) => setDepositInput(e.target.value)}
                    placeholder={`Mínimo ${MIN_DEPOSIT_ROBUX}`}
                    className="w-full bg-transparent font-mono text-2xl font-bold tabular-nums text-white outline-none placeholder:text-sm placeholder:font-normal placeholder:text-[var(--k-text-muted)]"
                  />
                </div>

                {isDepositBelowMin && (
                  <div className="text-xs font-medium text-[#EF4444]">
                    Mínimo: {MIN_DEPOSIT_ROBUX} R$
                  </div>
                )}

                {activeGamepasses.length > 0 && (
                  <div className="flex flex-col gap-2">
                    {activeGamepasses.map((gp, index) => {
                      const safeUrl = sanitizeHttpUrl(gp.gamepassUrl);
                      const selected = Number(depositInput) === gp.robuxAmount;
                      return (
                        <div
                          key={gp.id}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs transition-colors ${
                            selected
                              ? 'bg-[var(--k-active)] ring-2 ring-[#4ADE80]/60'
                              : 'bg-[var(--k-recessed)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 font-medium text-white">
                              <span className="font-mono text-[11px] text-[var(--k-text-muted)]">
                                #{index + 1}
                              </span>
                              <span className="truncate">{gp.name}</span>
                            </div>
                            <div className="font-mono text-[11px] font-semibold tabular-nums text-[#4ADE80]">
                              R$ {gp.robuxAmount.toLocaleString('en-US')}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-[var(--k-hover)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--k-text-soft)] transition-colors hover:bg-[var(--k-active)] hover:text-white"
                              >
                                <span>Link</span>
                                <FaArrowUpRightFromSquare className="h-3 w-3" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setDepositInput(String(gp.robuxAmount))
                              }
                              className={`rounded-lg px-3 py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                selected
                                  ? 'bg-[#16A34A] text-white'
                                  : 'bg-[var(--k-accent-blue)] text-white hover:bg-[var(--k-accent-blue-hover)]'
                              }`}
                            >
                              {selected ? 'Selecionado' : 'Selecionar'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!isDepositValid}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--k-accent-green)] px-5 py-2.5 text-sm font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span>Depositar</span>
                  <RobuxEmblem size={16} tone="white" />
                  <span className="font-mono tabular-nums">
                    {isDepositValid ? depositNumeric : 0}
                  </span>
                </button>
              </form>
            ) : withdrawReward ? (
              <div className="mt-4 flex flex-col gap-4">
                <div className="flex flex-col items-center rounded-xl bg-[#16A34A]/15 p-5 text-center">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#16A34A]/25 text-[#4ADE80]">
                    <FaGift className="h-5 w-5" />
                  </div>

                  <div className="mt-3 flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#4ADE80]">
                    <FaCircleCheck className="h-3.5 w-3.5" />
                    <span>Recompensa confirmada</span>
                  </div>

                  <h2 className="mt-2 text-xl font-semibold tracking-tight text-white">
                    Você ganhou{' '}
                    <span className="font-mono text-[#4ADE80] tabular-nums">
                      R$ {withdrawReward.amount.toLocaleString('en-US')}
                    </span>{' '}
                    de doação!
                  </h2>
                </div>

                <div className="flex flex-col gap-2.5 rounded-xl bg-[var(--k-recessed)] p-4 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[var(--k-text-sec)]">
                      Conta Roblox
                    </span>
                    <span className="font-mono font-semibold text-white">
                      {withdrawReward.robuxUsername}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[var(--k-text-sec)]">Valor</span>
                    <span className="font-mono font-semibold tabular-nums text-[#4ADE80]">
                      R$ {withdrawReward.amount.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[var(--k-text-sec)]">Entrega</span>
                    <span className="font-mono text-[var(--k-text-soft)]">
                      Gamepass / Gift
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setWithdrawReward(null)}
                    className="min-h-[42px] rounded-xl bg-[var(--k-recessed)] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[var(--k-hover)] cursor-pointer"
                  >
                    Fazer outro saque
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[42px] rounded-xl bg-[var(--k-accent-green)] px-4 py-2 text-xs font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleWithdrawSubmit}
                className="mt-4 flex flex-col gap-3.5"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--k-recessed)] px-3.5 py-3 focus-within:ring-2 focus-within:ring-[#4ADE80]/60 transition-shadow">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <RobuxEmblem size={18} />
                      <input
                        id="wallet-withdraw-amount"
                        type="number"
                        min={1}
                        step="any"
                        aria-label="Valor do saque"
                        value={withdrawInput}
                        onChange={(e) => setWithdrawInput(e.target.value)}
                        placeholder="Valor"
                        className="w-full bg-transparent font-mono text-sm font-semibold tabular-nums text-white outline-none placeholder:text-[var(--k-text-muted)]"
                      />
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-semibold text-[#4ADE80]">
                      ROBUX
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--k-recessed)] px-3.5 py-3 focus-within:ring-2 focus-within:ring-[var(--k-accent-blue)] transition-shadow">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[var(--k-active)] font-mono text-[9px] font-bold text-white">
                        {robloxInitials}
                      </span>
                      <input
                        id="wallet-robux-user"
                        type="text"
                        aria-label="Usuário Roblox"
                        value={robuxUser}
                        onChange={(e) => setRobuxUser(e.target.value)}
                        placeholder="Usuário Roblox"
                        className="w-full bg-transparent font-mono text-xs font-semibold text-white outline-none placeholder:text-[var(--k-text-muted)]"
                      />
                    </div>
                    <FaLink className="h-3.5 w-3.5 shrink-0 text-[var(--k-text-muted)]" />
                  </div>
                </div>

                {isWithdrawBelowMin ? (
                  <div className="text-xs font-medium text-[#EF4444]">
                    Mínimo: {MIN_WITHDRAWAL_ROBUX} R$
                  </div>
                ) : isWithdrawAboveBalance ? (
                  <div className="text-xs font-medium text-[#EF4444]">
                    Saldo insuficiente
                  </div>
                ) : isWithdrawUserMissing ? (
                  <div className="text-xs font-medium text-[#EF4444]">
                    Informe a conta Roblox
                  </div>
                ) : isTierBlocked ? (
                  <div className="text-xs font-medium text-[#EF4444]">
                    Valor fora das faixas liberadas
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={!canWithdraw}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--k-accent-green)] px-5 py-2.5 text-sm font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <FaMoneyBillTransfer className="h-4 w-4 shrink-0" />
                  <span>Continuar</span>
                </button>
              </form>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
