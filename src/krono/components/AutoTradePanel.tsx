// @ts-nocheck
import { FaPause, FaPlay, FaRotateRight } from 'react-icons/fa6';
import { formatTradeCurrency } from '../services/marketFeed';
import type { ExpirationSeconds, TradingCurrency } from '../types/trading';

export type AutoDirectionMode =
  | 'CALL'
  | 'PUT'
  | 'alternate'
  | 'trend'
  | 'random';

export type AutoWinAction = 'reset' | 'soros' | 'keep';
export type AutoLossAction = 'reset' | 'martingale' | 'halve';

export interface AutoTradeConfig {
  baseAmount: number;
  expirationSec: ExpirationSeconds;
  directionMode: AutoDirectionMode;
  unlimitedRounds: boolean;
  maxRounds: number;
  delayBetweenRoundsSec: number;
  onWinAction: AutoWinAction;
  sorosMaxLevels: number;
  onLossAction: AutoLossAction;
  martingaleMultiplier: number;
  martingaleMaxSteps: number;
  stopGainEnabled: boolean;
  stopGainAmount: number;
  stopLossEnabled: boolean;
  stopLossAmount: number;
  stopOnInsufficientBalance: boolean;
}

export interface AutoTradeSessionState {
  running: boolean;
  roundsCompleted: number;
  wins: number;
  losses: number;
  ties: number;
  sessionProfit: number;
  nextStake: number;
  consecutiveWins: number;
  consecutiveLosses: number;
  nextDirection: 'CALL' | 'PUT';
  stopReason: string | null;
}

export const DEFAULT_AUTO_TRADE_CONFIG: AutoTradeConfig = {
  baseAmount: 50,
  expirationSec: 30,
  directionMode: 'alternate',
  unlimitedRounds: false,
  maxRounds: 10,
  delayBetweenRoundsSec: 2,
  onWinAction: 'reset',
  sorosMaxLevels: 2,
  onLossAction: 'martingale',
  martingaleMultiplier: 2,
  martingaleMaxSteps: 3,
  stopGainEnabled: true,
  stopGainAmount: 250,
  stopLossEnabled: true,
  stopLossAmount: 200,
  stopOnInsufficientBalance: true,
};

interface AutoTradePanelProps {
  config: AutoTradeConfig;
  session: AutoTradeSessionState;
  currency: TradingCurrency;
  walletBalance: number;
  maxOrderAmount: number;
  sentimentBullPct: number;
  onChangeConfig: (updater: (prev: AutoTradeConfig) => AutoTradeConfig) => void;
  onStart: () => void;
  onStop: (reason?: string) => void;
  onResetSession: () => void;
  embedded?: boolean;
}

const EXPIRATIONS: Array<{ value: ExpirationSeconds; label: string }> = [
  { value: 15, label: '15s' },
  { value: 30, label: '30s' },
  { value: 60, label: '1m' },
  { value: 300, label: '5m' },
  { value: 900, label: '15m' },
];

const DIRECTION_OPTIONS: Array<{ value: AutoDirectionMode; label: string }> = [
  { value: 'alternate', label: 'Alternar' },
  { value: 'trend', label: 'Tendência' },
  { value: 'CALL', label: 'Só BUY' },
  { value: 'PUT', label: 'Só SELL' },
  { value: 'random', label: 'Aleatório' },
];

export function AutoTradePanel({
  config,
  session,
  currency,
  walletBalance,
  maxOrderAmount,
  sentimentBullPct,
  onChangeConfig,
  onStart,
  onStop,
  onResetSession,
  embedded = false,
}: AutoTradePanelProps) {
  const isFake = currency === 'FAKEBUX';
  const disabledWhileRunning = session.running;

  const updateNum = (
    key: keyof AutoTradeConfig,
    raw: string,
    min: number,
    max: number
  ) => {
    const parsed = Number(raw);
    const safe = Number.isFinite(parsed)
      ? Math.max(min, Math.min(max, parsed))
      : min;
    onChangeConfig((prev) => ({ ...prev, [key]: safe }));
  };

  const nextDirectionPreview =
    config.directionMode === 'CALL'
      ? 'BUY'
      : config.directionMode === 'PUT'
      ? 'SELL'
      : config.directionMode === 'trend'
      ? sentimentBullPct >= 50
        ? 'BUY'
        : 'SELL'
      : config.directionMode === 'alternate'
      ? session.nextDirection === 'CALL'
        ? 'BUY'
        : 'SELL'
      : 'Aleatório';

  return (
    <div className="flex flex-col gap-3">
      {/* Main Configuration Box */}
      <div
        className={
          embedded
            ? 'flex flex-col gap-4'
            : 'flex flex-col gap-4 rounded-2xl bg-[var(--k-surface)] p-4'
        }
      >
        {/* Row 1: Valor base + Expiração */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-6">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-[var(--k-text-sec)]">
              <span>Valor base</span>
              <span className="font-mono tabular-nums text-[var(--k-text-muted)]">
                {formatTradeCurrency(walletBalance, currency)}
              </span>
            </div>
            <div className="flex items-center rounded-xl bg-[var(--k-recessed)] focus-within:ring-2 focus-within:ring-[var(--k-accent-blue)] transition-shadow">
              <span
                className={`pl-3 text-sm select-none ${
                  isFake ? 'font-mono font-bold text-[#FBBF24]' : ''
                }`}
              >
                {isFake ? 'F$' : '🧊'}
              </span>
              <input
                type="number"
                min={1}
                max={maxOrderAmount}
                step="any"
                disabled={disabledWhileRunning}
                value={config.baseAmount}
                onChange={(e) =>
                  updateNum('baseAmount', e.target.value, 1, maxOrderAmount)
                }
                aria-label="Valor base automático"
                className="min-w-0 flex-1 bg-transparent px-2 py-2 font-mono text-sm font-semibold tabular-nums text-white outline-none disabled:opacity-60"
              />
              <div className="flex shrink-0 items-center gap-1 pr-1.5">
                {[25, 50, 100].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={disabledWhileRunning}
                    onClick={() =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        baseAmount: Math.min(maxOrderAmount, preset),
                      }))
                    }
                    className={`rounded-md px-2 py-1 font-mono text-[10px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                      config.baseAmount === preset
                        ? 'bg-[var(--k-accent-blue)] text-white'
                        : 'bg-[var(--k-surface)] text-[var(--k-text-sec)] hover:text-white'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="sm:col-span-6">
            <div className="mb-1.5 text-[11px] text-[var(--k-text-sec)]">
              Expiração
            </div>
            <div
              role="group"
              aria-label="Expiração automática"
              className="grid grid-cols-5 gap-1 rounded-xl bg-[var(--k-recessed)] p-1"
            >
              {EXPIRATIONS.map((exp) => {
                const selected = config.expirationSec === exp.value;
                return (
                  <button
                    key={exp.value}
                    type="button"
                    disabled={disabledWhileRunning}
                    onClick={() =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        expirationSec: exp.value,
                      }))
                    }
                    className={`min-h-[34px] rounded-lg font-mono text-xs tabular-nums transition-colors cursor-pointer disabled:opacity-60 ${
                      selected
                        ? 'bg-[var(--k-accent-blue)] text-white font-semibold shadow-sm'
                        : 'text-[var(--k-text-sec)] hover:bg-[var(--k-hover)] hover:text-white'
                    }`}
                  >
                    {exp.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Row 2: Direção */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-[var(--k-text-sec)]">
            <span>Direção</span>
            <span className="font-mono text-[var(--k-text-muted)]">
              Próx: {nextDirectionPreview}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--k-recessed)] p-1 sm:grid-cols-5">
            {DIRECTION_OPTIONS.map((opt) => {
              const active = config.directionMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={disabledWhileRunning}
                  onClick={() =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      directionMode: opt.value,
                    }))
                  }
                  className={`rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                    active
                      ? 'bg-[var(--k-accent-blue)] text-white font-semibold shadow-sm'
                      : 'text-[var(--k-text-soft)] hover:bg-[var(--k-hover)] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 3: Rodadas + Intervalo */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-7">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-[var(--k-text-sec)]">
              <span>Rodadas</span>
              <button
                type="button"
                disabled={disabledWhileRunning}
                onClick={() =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    unlimitedRounds: !prev.unlimitedRounds,
                  }))
                }
                className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                  config.unlimitedRounds
                    ? 'bg-[#16A34A]/20 text-[#4ADE80]'
                    : 'text-[var(--k-text-muted)] hover:text-white'
                }`}
              >
                {config.unlimitedRounds ? '∞ Ilimitado' : 'Usar ∞'}
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={500}
                disabled={disabledWhileRunning || config.unlimitedRounds}
                value={config.maxRounds}
                onChange={(e) => updateNum('maxRounds', e.target.value, 1, 500)}
                aria-label="Número de rodadas"
                className="w-20 rounded-lg bg-[var(--k-recessed)] px-2.5 py-2 font-mono text-xs font-semibold tabular-nums text-white outline-none focus:ring-2 focus:ring-[var(--k-accent-blue)] disabled:opacity-45"
              />
              {[5, 10, 25, 50].map((count) => {
                const active =
                  !config.unlimitedRounds && config.maxRounds === count;
                return (
                  <button
                    key={count}
                    type="button"
                    disabled={disabledWhileRunning}
                    onClick={() =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        unlimitedRounds: false,
                        maxRounds: count,
                      }))
                    }
                    className={`flex-1 rounded-lg py-2 font-mono text-xs tabular-nums transition-colors cursor-pointer disabled:opacity-60 ${
                      active
                        ? 'bg-[var(--k-accent-blue)] text-white font-semibold'
                        : 'bg-[var(--k-recessed)] text-[var(--k-text-soft)] hover:bg-[var(--k-hover)] hover:text-white'
                    }`}
                  >
                    {count}x
                  </button>
                );
              })}
            </div>
          </div>

          <div className="sm:col-span-5">
            <div className="mb-1.5 text-[11px] text-[var(--k-text-sec)]">
              Intervalo
            </div>
            <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-[var(--k-recessed)] p-1">
              {[1, 2, 5, 10].map((sec) => {
                const active = config.delayBetweenRoundsSec === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    disabled={disabledWhileRunning}
                    onClick={() =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        delayBetweenRoundsSec: sec,
                      }))
                    }
                    className={`rounded-lg py-1.5 font-mono text-xs tabular-nums transition-colors cursor-pointer disabled:opacity-60 ${
                      active
                        ? 'bg-[var(--k-accent-blue)] text-white font-semibold'
                        : 'text-[var(--k-text-soft)] hover:bg-[var(--k-hover)] hover:text-white'
                    }`}
                  >
                    {sec}s
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Row 4: Gestão após Ganho & após Perda */}
        <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
          {/* Após Ganho */}
          <div className="flex flex-col gap-2 rounded-xl bg-[var(--k-recessed)] p-3">
            <span className="text-[11px] font-semibold text-[#4ADE80]">
              Após ganho
            </span>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { value: 'reset', label: 'Base' },
                  { value: 'soros', label: 'Soros' },
                  { value: 'keep', label: 'Manter' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={disabledWhileRunning}
                  onClick={() =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      onWinAction: opt.value,
                    }))
                  }
                  className={`rounded-lg py-1.5 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                    config.onWinAction === opt.value
                      ? 'bg-[#16A34A] text-white'
                      : 'bg-[var(--k-surface)] text-[var(--k-text-soft)] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {config.onWinAction === 'soros' && (
              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--k-text-sec)]">
                <span>Níveis Soros</span>
                <input
                  type="number"
                  min={1}
                  max={6}
                  disabled={disabledWhileRunning}
                  value={config.sorosMaxLevels}
                  onChange={(e) =>
                    updateNum('sorosMaxLevels', e.target.value, 1, 6)
                  }
                  className="w-16 rounded-lg bg-[var(--k-surface)] px-2 py-1 text-right font-mono text-xs text-white outline-none focus:ring-2 focus:ring-[var(--k-accent-blue)] disabled:opacity-60"
                />
              </div>
            )}
          </div>

          {/* Após Perda */}
          <div className="flex flex-col gap-2 rounded-xl bg-[var(--k-recessed)] p-3">
            <span className="text-[11px] font-semibold text-[#EF4444]">
              Após perda
            </span>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { value: 'reset', label: 'Base' },
                  { value: 'martingale', label: 'Martingale' },
                  { value: 'halve', label: 'Metade' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={disabledWhileRunning}
                  onClick={() =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      onLossAction: opt.value,
                    }))
                  }
                  className={`rounded-lg py-1.5 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                    config.onLossAction === opt.value
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-[var(--k-surface)] text-[var(--k-text-soft)] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {config.onLossAction === 'martingale' && (
              <div className="grid grid-cols-2 gap-2 text-[11px] text-[var(--k-text-sec)]">
                <label className="flex items-center justify-between gap-1.5">
                  <span>Mult.</span>
                  <input
                    type="number"
                    min={1.1}
                    max={5}
                    step={0.1}
                    disabled={disabledWhileRunning}
                    value={config.martingaleMultiplier}
                    onChange={(e) =>
                      updateNum(
                        'martingaleMultiplier',
                        e.target.value,
                        1.1,
                        5
                      )
                    }
                    className="w-14 rounded-lg bg-[var(--k-surface)] px-1.5 py-1 text-right font-mono text-xs text-white outline-none focus:ring-2 focus:ring-[var(--k-accent-blue)] disabled:opacity-60"
                  />
                </label>
                <label className="flex items-center justify-between gap-1.5">
                  <span>Máx.</span>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    disabled={disabledWhileRunning}
                    value={config.martingaleMaxSteps}
                    onChange={(e) =>
                      updateNum('martingaleMaxSteps', e.target.value, 1, 8)
                    }
                    className="w-14 rounded-lg bg-[var(--k-surface)] px-1.5 py-1 text-right font-mono text-xs text-white outline-none focus:ring-2 focus:ring-[var(--k-accent-blue)] disabled:opacity-60"
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Row 5: Stop Gain & Stop Loss + Saldo insuficiente */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--k-recessed)] px-3 py-2.5">
            <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
              <input
                type="checkbox"
                disabled={disabledWhileRunning}
                checked={config.stopGainEnabled}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    stopGainEnabled: e.target.checked,
                  }))
                }
                className="accent-[#22C55E]"
              />
              <span>Stop Gain</span>
            </label>
            <input
              type="number"
              min={1}
              max={100_000}
              disabled={disabledWhileRunning || !config.stopGainEnabled}
              value={config.stopGainAmount}
              onChange={(e) =>
                updateNum('stopGainAmount', e.target.value, 1, 100_000)
              }
              aria-label="Valor Stop Gain"
              className="w-24 bg-transparent text-right font-mono text-xs font-semibold tabular-nums text-[#22C55E] outline-none disabled:opacity-45"
            />
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--k-recessed)] px-3 py-2.5">
            <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
              <input
                type="checkbox"
                disabled={disabledWhileRunning}
                checked={config.stopLossEnabled}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    stopLossEnabled: e.target.checked,
                  }))
                }
                className="accent-[#EF4444]"
              />
              <span>Stop Loss</span>
            </label>
            <input
              type="number"
              min={1}
              max={100_000}
              disabled={disabledWhileRunning || !config.stopLossEnabled}
              value={config.stopLossAmount}
              onChange={(e) =>
                updateNum('stopLossAmount', e.target.value, 1, 100_000)
              }
              aria-label="Valor Stop Loss"
              className="w-24 bg-transparent text-right font-mono text-xs font-semibold tabular-nums text-[#EF4444] outline-none disabled:opacity-45"
            />
          </div>
        </div>

        <label className="flex items-center justify-between gap-2 text-xs text-[var(--k-text-sec)] cursor-pointer">
          <span>Parar se saldo insuficiente</span>
          <input
            type="checkbox"
            disabled={disabledWhileRunning}
            checked={config.stopOnInsufficientBalance}
            onChange={(e) =>
              onChangeConfig((prev) => ({
                ...prev,
                stopOnInsufficientBalance: e.target.checked,
              }))
            }
            className="accent-[var(--k-accent-blue)]"
          />
        </label>
      </div>

      {/* Session Progress & Start/Stop Controls */}
      {(session.running || session.roundsCompleted > 0 || session.stopReason) && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 font-mono text-xs tabular-nums ${
            embedded ? 'bg-[var(--k-recessed)]' : 'bg-[var(--k-surface)]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-white">
              Rodadas:{' '}
              <strong>
                {session.roundsCompleted}
                {config.unlimitedRounds ? '' : `/${config.maxRounds}`}
              </strong>
            </span>
            <span className="text-[var(--k-text-sec)]">
              <span className="text-[#22C55E]">{session.wins}W</span> /{' '}
              <span className="text-[#EF4444]">{session.losses}L</span>
            </span>
            <span
              className={
                session.sessionProfit >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
              }
            >
              {session.sessionProfit > 0 ? '+' : ''}
              {formatTradeCurrency(session.sessionProfit, currency)}
            </span>
            <span className="text-[var(--k-text-muted)]">
              Próx: {formatTradeCurrency(session.nextStake, currency)}
            </span>
          </div>

          {!session.running && (
            <button
              type="button"
              onClick={onResetSession}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--k-recessed)] px-2.5 py-1 text-[11px] text-[var(--k-text-sec)] hover:text-white cursor-pointer"
            >
              <FaRotateRight className="h-3 w-3" />
              <span>Zerar</span>
            </button>
          )}
        </div>
      )}

      {session.stopReason && !session.running && (
        <div className="px-1 text-xs text-[var(--k-text-sec)]">
          {session.stopReason}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2">
        {session.running ? (
          <button
            type="button"
            onClick={() => onStop('Automático pausado pelo usuário.')}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#DC2626] px-5 py-3 text-sm font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[#EF4444] cursor-pointer"
          >
            <FaPause className="h-3.5 w-3.5" />
            <span>Parar Automático</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onStart}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--k-accent-green)] px-5 py-3 text-sm font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] cursor-pointer"
          >
            <FaPlay className="h-3.5 w-3.5" />
            <span>Iniciar Automático</span>
          </button>
        )}
      </div>
    </div>
  );
}
