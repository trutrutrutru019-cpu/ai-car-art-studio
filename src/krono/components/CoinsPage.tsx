// @ts-nocheck
import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  FaArrowRight,
  FaArrowsUpDown,
  FaCoins,
  FaPlus,
} from 'react-icons/fa6';
import { playSoundFx } from '../utils/soundFx';
import {
  COIN_MAP,
  PLATFORM_COINS,
  convertCoinAmount,
  formatCoinAmount,
  getConversionRate,
  type CoinId,
  type GamecoinBalances,
} from '../data/coins';

interface CoinsPageProps {
  icebuxBalance: number;
  gamecoinBalances: GamecoinBalances;
  onConvert: (
    from: CoinId,
    to: CoinId,
    amount: number
  ) => { ok: boolean; message: string };
  onOpenDeposit: () => void;
  onNotify: (message: string, tone: 'error' | 'success') => void;
}

function CoinEmblem({ coinId, size = 20 }: { coinId: CoinId; size?: number }) {
  if (coinId === 'ROBUX') {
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
          stroke="#4ADE80"
          strokeWidth="2"
          fill="#16A34A"
          fillOpacity="0.16"
        />
        <rect x="9.25" y="9.25" width="5.5" height="5.5" fill="#4ADE80" />
      </svg>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="inline-flex items-center justify-center shrink-0 select-none"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.85) }}
    >
      🧊
    </span>
  );
}

export function CoinsPage({
  icebuxBalance,
  gamecoinBalances,
  onConvert,
  onOpenDeposit,
  onNotify,
}: CoinsPageProps) {
  const [fromCoin, setFromCoin] = useState<CoinId>('ROBUX');
  const toCoin: CoinId = fromCoin === 'ROBUX' ? 'ICEBUX' : 'ROBUX';
  const [amountInput, setAmountInput] = useState<string>(() =>
    gamecoinBalances.ROBUX > 0 ? String(gamecoinBalances.ROBUX) : ''
  );

  const getBalance = (id: CoinId): number =>
    id === 'ICEBUX' ? icebuxBalance : gamecoinBalances.ROBUX;

  const sourceBalance = getBalance(fromCoin);
  const prevRobuxRef = useRef<number>(gamecoinBalances.ROBUX);

  useEffect(() => {
    const prev = prevRobuxRef.current;
    prevRobuxRef.current = gamecoinBalances.ROBUX;
    if (fromCoin === 'ROBUX' && gamecoinBalances.ROBUX > prev) {
      setAmountInput(String(gamecoinBalances.ROBUX));
    }
  }, [fromCoin, gamecoinBalances.ROBUX]);

  const numericAmount = Number(amountInput);
  const isValidAmount = Number.isFinite(numericAmount) && numericAmount > 0;
  const exceedsBalance = isValidAmount && numericAmount > sourceBalance;
  const convertedOutput = isValidAmount
    ? convertCoinAmount(numericAmount, fromCoin, toCoin)
    : 0;
  const liveRate = getConversionRate(fromCoin, toCoin);

  const [swapCount, setSwapCount] = useState(0);

  const selectDirection = (nextFrom: CoinId) => {
    if (nextFrom !== fromCoin) {
      playSoundFx('select', { stepIndex: nextFrom === 'ROBUX' ? 0 : 1 });
    }
    setFromCoin(nextFrom);
    const nextBal = getBalance(nextFrom);
    setAmountInput(nextBal > 0 ? String(nextBal) : '');
  };

  const handleSwapDirection = () => {
    setSwapCount((c) => c + 1);
    playSoundFx('select', { stepIndex: 2 });
    selectDirection(toCoin);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidAmount) {
      playSoundFx('error');
      onNotify('Informe um valor maior que zero para converter.', 'error');
      return;
    }
    if (exceedsBalance) {
      playSoundFx('error');
      onNotify(`Saldo insuficiente em ${COIN_MAP[fromCoin].name}.`, 'error');
      return;
    }
    const result = onConvert(fromCoin, toCoin, numericAmount);
    playSoundFx(result.ok ? 'coin' : 'error');
    onNotify(result.message, result.ok ? 'success' : 'error');
    if (result.ok) {
      setAmountInput('');
    }
  };

  const fromMeta = COIN_MAP[fromCoin];
  const toMeta = COIN_MAP[toCoin];

  return (
    <div className="mx-auto flex w-full max-w-[540px] flex-1 flex-col justify-center gap-4 px-4 pb-12 pt-4 sm:px-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--k-surface)] text-[#4ADE80]">
            <FaCoins className="h-4 w-4" />
          </span>
          <h1 className="text-lg font-semibold tracking-tight text-white">
            Coins
          </h1>
        </div>

        <button
          type="button"
          onClick={onOpenDeposit}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--k-accent-green)] px-3.5 text-xs font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] cursor-pointer"
        >
          <FaPlus className="h-3 w-3" />
          <span>Depositar</span>
        </button>
      </div>

      {/* Balance Cards (click to set source currency) */}
      <div className="grid grid-cols-2 gap-3">
        {PLATFORM_COINS.map((coin) => {
          const bal = getBalance(coin.id);
          const isSelected = fromCoin === coin.id;
          return (
            <button
              key={coin.id}
              type="button"
              onClick={() => selectDirection(coin.id)}
              className={`flex flex-col gap-2 rounded-2xl p-4 text-left transition-all cursor-pointer ${
                isSelected
                  ? 'bg-[var(--k-active)] ring-1 ring-[var(--k-accent-blue)]/70'
                  : 'bg-[var(--k-surface)] hover:bg-[var(--k-hover)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CoinEmblem coinId={coin.id} size={18} />
                  <span className="text-xs font-semibold text-white">
                    {coin.name}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-[var(--k-text-muted)]">
                  {coin.symbol}
                </span>
              </div>

              <div className="font-mono text-base font-bold tabular-nums text-white">
                {coin.id === 'ICEBUX'
                  ? `🧊 ${formatCoinAmount(bal, 'ICEBUX')}`
                  : `R$ ${formatCoinAmount(bal, 'ROBUX')}`}
              </div>
            </button>
          );
        })}
      </div>

      {/* Unified Converter Card */}
      <section
        aria-label="Converter moedas"
        className="rounded-2xl bg-[var(--k-surface)] p-5 shadow-xl"
      >
        <div className="flex items-center justify-between gap-2 pb-3.5">
          <h2 className="text-sm font-semibold text-white">Converter</h2>
          <span className="rounded-lg bg-[var(--k-recessed)] px-2.5 py-1 font-mono text-[11px] tabular-nums text-[var(--k-text-sec)]">
            1 {fromMeta.symbol} = {liveRate.toFixed(toMeta.decimals)}{' '}
            {toMeta.symbol}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-2.5">
          {/* From Box */}
          <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--k-text-sec)]">De</span>
              <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-[var(--k-text-muted)]">
                <span>
                  Saldo: {formatCoinAmount(sourceBalance, fromCoin)}
                </span>
                {sourceBalance > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const factor = Math.pow(10, fromMeta.decimals);
                        const half =
                          Math.floor(sourceBalance * 0.5 * factor) / factor;
                        setAmountInput(String(half));
                      }}
                      className="rounded bg-[var(--k-surface)] px-1.5 py-0.5 text-[var(--k-text-soft)] hover:text-white cursor-pointer"
                    >
                      50%
                    </button>
                    <button
                      type="button"
                      onClick={() => setAmountInput(String(sourceBalance))}
                      className="rounded bg-[#16A34A]/20 px-1.5 py-0.5 text-[#4ADE80] hover:bg-[#16A34A]/30 cursor-pointer"
                    >
                      MAX
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl bg-[var(--k-surface)] px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#4ADE80]/60 transition-shadow">
              <input
                id="coins-from-amount"
                type="number"
                min={0}
                step="any"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0.00"
                aria-label="Valor para converter"
                className="min-w-0 flex-1 bg-transparent font-mono text-lg font-bold tabular-nums text-white outline-none placeholder:text-[var(--k-text-dim)]"
              />

              <div className="flex items-center gap-1.5 shrink-0 rounded-lg bg-[var(--k-recessed)] px-2.5 py-1">
                <CoinEmblem coinId={fromCoin} size={15} />
                <span className="font-mono text-xs font-semibold text-white">
                  {fromMeta.name}
                </span>
              </div>
            </div>
          </div>

          {/* Swap Direction */}
          <div className="relative z-10 -my-3.5 flex justify-center">
            <motion.button
              type="button"
              onClick={handleSwapDirection}
              animate={{ rotate: swapCount * 180 }}
              whileTap={{ scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 360, damping: 24 }}
              aria-label="Inverter direção da conversão"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--k-surface)] text-[var(--k-text-soft)] shadow-md ring-1 ring-white/5 transition-colors hover:bg-[var(--k-accent-blue)] hover:text-white cursor-pointer"
            >
              <FaArrowsUpDown className="h-3.5 w-3.5" />
            </motion.button>
          </div>

          {/* To Box */}
          <div className="rounded-xl bg-[var(--k-recessed)] p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--k-text-sec)]">Para</span>
              <span className="font-mono text-[11px] tabular-nums text-[var(--k-text-muted)]">
                Atual: {formatCoinAmount(getBalance(toCoin), toCoin)}
              </span>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-3 px-1 py-1">
              <div className="min-w-0 flex-1 truncate font-mono text-lg font-bold tabular-nums text-[#4ADE80]">
                {formatCoinAmount(convertedOutput, toCoin)}
              </div>

              <div className="flex items-center gap-1.5 shrink-0 rounded-lg bg-[var(--k-surface)] px-2.5 py-1">
                <CoinEmblem coinId={toCoin} size={15} />
                <span className="font-mono text-xs font-semibold text-white">
                  {toMeta.name}
                </span>
              </div>
            </div>
          </div>

          {exceedsBalance && (
            <div className="text-xs font-medium text-[#EF4444]">
              Saldo insuficiente em {fromMeta.name}
            </div>
          )}

          <button
            type="submit"
            disabled={!isValidAmount || exceedsBalance}
            className="mt-1.5 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--k-accent-green)] px-5 py-2.5 text-sm font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <span>Converter para {toMeta.name}</span>
            <FaArrowRight className="h-3.5 w-3.5" />
          </button>
        </form>
      </section>
    </div>
  );
}
