// @ts-nocheck
import { useEffect, useState } from 'react';
import { FaCheck, FaCopy, FaDownload, FaXmark } from 'react-icons/fa6';
import { formatPrice, formatUsd } from '../services/marketFeed';
import type {
  AppTheme,
  ClosedBinaryTrade,
  UserProfile,
} from '../types/trading';

interface TradeCardModalProps {
  trade: ClosedBinaryTrade | null;
  profile: UserProfile;
  theme: AppTheme;
  onClose: () => void;
  onNotify: (message: string, tone: 'error' | 'success') => void;
}

function formatDurationLabel(sec: number): string {
  return sec >= 60 ? `${sec / 60}m` : `${sec}s`;
}

function formatCardTimestamp(ts: number): string {
  const d = new Date(ts);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${day}/${month} · ${hours}:${mins}`;
}

interface MiniArtCandle {
  open: number;
  close: number;
  high: number;
  low: number;
}

function buildCardArtCandles(isWin: boolean, isTie: boolean, seedStr: string): MiniArtCandle[] {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) | 0;
  }

  const count = 9;
  const candles: MiniArtCandle[] = [];
  let level = isWin ? 28 : isTie ? 50 : 72;

  for (let i = 0; i < count; i += 1) {
    const pseudo = Math.abs(Math.sin(hash * 0.13 + i * 1.97));
    const pullback = i === 2 || i === 5 || i === 7;
    const baseStep = isTie ? (pseudo - 0.5) * 10 : isWin ? 6 + pseudo * 8 : -(6 + pseudo * 8);
    const delta = pullback && !isTie ? -baseStep * 0.45 : baseStep;
    const open = level;
    const close = Math.max(12, Math.min(88, open + delta));
    const wickUp = 3 + pseudo * 6;
    const wickDown = 3 + ((pseudo * 1.7) % 1) * 6;
    const high = Math.min(96, Math.max(open, close) + wickUp);
    const low = Math.max(4, Math.min(open, close) - wickDown);
    candles.push({ open, close, high, low });
    level = close;
  }

  return candles;
}

export function TradeCardModal({
  trade,
  profile,
  theme,
  onClose,
  onNotify,
}: TradeCardModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!trade) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [trade, onClose]);

  if (!trade) return null;

  const isFakeBux = trade.currency === 'FAKEBUX';
  const currencyPrefix = isFakeBux ? 'F$' : '🧊';
  const isWin = trade.status === 'GANHO';
  const isTie = trade.status === 'EMPATE';
  const profitPct = trade.amount > 0 ? (trade.profit / trade.amount) * 100 : 0;
  const pctFormatted = `${profitPct > 0 ? '+' : ''}${profitPct.toFixed(1)}%`;
  const iceFormatted = `${trade.profit > 0 ? '+' : trade.profit < 0 ? '-' : ''}${currencyPrefix} ${Math.abs(
    trade.profit
  ).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
  const totalReturn = isWin
    ? Number((trade.amount + trade.profit).toFixed(2))
    : isTie
    ? trade.amount
    : 0;

  const accentHex = isTie ? '#94A3B8' : isWin ? '#22C55E' : '#EF4444';
  const sideLabel = trade.side === 'CALL' ? 'BUY' : 'SELL';
  const durationLabel = formatDurationLabel(trade.durationSec);
  const artCandles = buildCardArtCandles(isWin, isTie, trade.id);

  const initials =
    profile.username
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'KR';

  const handleCopySummary = async () => {
    const summary = `IceOption · ${trade.symbol} ${sideLabel} (${durationLabel})\nLucro: ${pctFormatted} (${iceFormatted})\nValor: ${formatUsd(
      trade.amount
    )} | Entrada: $${formatPrice(trade.entryPrice, trade.symbol)} | Saída: $${formatPrice(
      trade.exitPrice,
      trade.symbol
    )}`;
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      onNotify('Resumo do card copiado!', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Não foi possível copiar o resumo.', 'error');
    }
  };

  const handleDownloadPng = () => {
    const scale = 2;
    const width = 640;
    const height = 380;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(scale, scale);

    const bgHex = theme === 'light' ? '#16191D' : '#0A0E17';
    const panelHex = theme === 'light' ? '#1C2025' : '#111827';
    const borderHex = theme === 'light' ? '#2D343F' : '#1E293B';
    const mutedHex = theme === 'light' ? '#8D96A5' : '#64748B';
    const softHex = theme === 'light' ? '#D3D8E1' : '#E2E8F0';

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = panelHex;
    ctx.fillRect(16, 16, width - 32, height - 32);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 1;
    ctx.strokeRect(16.5, 16.5, width - 33, height - 33);

    // Subtle right candlestick art
    const chartLeft = 390;
    const chartTop = 82;
    const chartW = 200;
    const chartH = 148;
    artCandles.forEach((c, idx) => {
      const slot = chartW / artCandles.length;
      const cx = chartLeft + idx * slot + slot / 2;
      const toY = (v: number) => chartTop + ((100 - v) / 100) * chartH;
      const up = c.close >= c.open;
      const cColor = up ? '#22C55E' : '#EF4444';
      ctx.globalAlpha = 0.24;
      ctx.strokeStyle = cColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, toY(c.high));
      ctx.lineTo(cx, toY(c.low));
      ctx.stroke();

      const bodyTop = toY(Math.max(c.open, c.close));
      const bodyBot = toY(Math.min(c.open, c.close));
      ctx.fillStyle = cColor;
      ctx.fillRect(cx - 5, bodyTop, 10, Math.max(3, bodyBot - bodyTop));
    });
    ctx.globalAlpha = 1;

    // Header
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('ICEOPTION', 40, 56);

    ctx.textAlign = 'right';
    ctx.fillStyle = softHex;
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText(`${trade.symbol}  ·  ${sideLabel}  ·  ${durationLabel}`, width - 40, 56);
    ctx.textAlign = 'left';

    // Divider
    ctx.strokeStyle = borderHex;
    ctx.beginPath();
    ctx.moveTo(40, 76);
    ctx.lineTo(width - 40, 76);
    ctx.stroke();

    // Hero numbers
    ctx.fillStyle = mutedHex;
    ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Lucro da Operação', 40, 114);

    ctx.fillStyle = accentHex;
    ctx.font = '700 54px "JetBrains Mono", monospace';
    ctx.fillText(pctFormatted, 40, 174);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillText(iceFormatted, 40, 212);

    // Metrics row divider
    ctx.strokeStyle = borderHex;
    ctx.beginPath();
    ctx.moveTo(40, 240);
    ctx.lineTo(width - 40, 240);
    ctx.stroke();

    const cols = [
      { label: 'Valor', value: formatUsd(trade.amount) },
      { label: 'Retorno', value: formatUsd(totalReturn) },
      { label: 'Entrada', value: `$${formatPrice(trade.entryPrice, trade.symbol)}` },
      { label: 'Saída', value: `$${formatPrice(trade.exitPrice, trade.symbol)}` },
    ];
    const colW = (width - 80) / 4;
    cols.forEach((col, i) => {
      const x = 40 + i * colW;
      ctx.fillStyle = mutedHex;
      ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(col.label, x, 266);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 14px "JetBrains Mono", monospace';
      ctx.fillText(col.value, x, 288);
    });

    // Footer divider
    ctx.strokeStyle = borderHex;
    ctx.beginPath();
    ctx.moveTo(40, 310);
    ctx.lineTo(width - 40, 310);
    ctx.stroke();

    // Avatar + username
    ctx.fillStyle = profile.avatarColor;
    ctx.fillRect(40, 324, 22, 22);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(initials, 51, 339);
    ctx.textAlign = 'left';

    ctx.fillStyle = softHex;
    ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(profile.username, 72, 339);

    ctx.textAlign = 'right';
    ctx.fillStyle = accentHex;
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText(`${formatCardTimestamp(trade.closedAt)}  ·  ${trade.status}`, width - 40, 339);
    ctx.textAlign = 'left';

    const link = document.createElement('a');
    link.download = `krono-${trade.symbol.replace('/', '-').toLowerCase()}-${trade.status.toLowerCase()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    onNotify('Card salvo em PNG!', 'success');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Card da operação"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 py-6 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[540px] flex flex-col gap-3"
      >
        {/* Main Trade PnL Card */}
        <article className="relative overflow-hidden rounded-2xl bg-[var(--k-surface)] p-6 shadow-2xl">
          {/* Card Header */}
          <div className="flex items-center justify-between gap-3 pb-3">
            <span className="text-sm font-bold tracking-wider text-white">
              ICEOPTION
            </span>

            <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
              <span className="font-semibold text-white">{trade.symbol}</span>
              <span className="text-[var(--k-text-dim)]">·</span>
              <span
                className={`font-semibold ${
                  trade.side === 'CALL' ? 'text-[#22C55E]' : 'text-[#EF4444]'
                }`}
              >
                {sideLabel}
              </span>
              <span className="text-[var(--k-text-dim)]">·</span>
              <span className="text-[var(--k-text-sec)]">{durationLabel}</span>
            </div>
          </div>

          {/* Hero Zone: Percentage + IceBux Value + Candlestick Motif */}
          <div className="relative flex items-center justify-between gap-4 py-6">
            <div className="relative z-10 min-w-0">
              <div className="text-xs font-medium text-[var(--k-text-muted)]">
                Lucro da Operação
              </div>

              <div
                className="mt-1.5 font-mono text-4xl sm:text-5xl font-bold tracking-tight tabular-nums"
                style={{ color: accentHex }}
              >
                {pctFormatted}
              </div>

              <div className="mt-2.5 flex items-baseline gap-2 font-mono text-xl font-semibold tabular-nums text-white">
                <span>{iceFormatted}</span>
                <span className="text-xs font-normal text-[var(--k-text-muted)]">
                  IceBux
                </span>
              </div>
            </div>

            {/* Clean Candlestick Graphic */}
            <svg
              viewBox="0 0 180 120"
              className="hidden sm:block h-[112px] w-[172px] shrink-0 select-none opacity-85"
              aria-hidden="true"
            >
              {artCandles.map((c, idx) => {
                const slot = 180 / artCandles.length;
                const cx = idx * slot + slot / 2;
                const toY = (v: number) => 6 + ((100 - v) / 100) * 108;
                const isUp = c.close >= c.open;
                const color = isUp ? '#22C55E' : '#EF4444';
                const topY = toY(Math.max(c.open, c.close));
                const botY = toY(Math.min(c.open, c.close));
                return (
                  <g key={idx}>
                    <line
                      x1={cx}
                      x2={cx}
                      y1={toY(c.high)}
                      y2={toY(c.low)}
                      stroke={color}
                      strokeWidth="1.5"
                      strokeOpacity="0.55"
                    />
                    <rect
                      x={cx - 4.5}
                      y={topY}
                      width={9}
                      height={Math.max(3, botY - topY)}
                      fill={color}
                      fillOpacity="0.38"
                      stroke={color}
                      strokeOpacity="0.65"
                      strokeWidth="1"
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          {/* 4-Column Trade Breakdown */}
          <div className="grid grid-cols-2 gap-4 rounded-xl bg-[var(--k-recessed)] p-4 sm:grid-cols-4">
            <div>
              <div className="text-[11px] text-[var(--k-text-muted)]">Valor</div>
              <div className="mt-1 font-mono text-xs font-semibold tabular-nums text-white">
                {formatUsd(trade.amount)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--k-text-muted)]">Retorno</div>
              <div className="mt-1 font-mono text-xs font-semibold tabular-nums text-white">
                {formatUsd(totalReturn)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--k-text-muted)]">Entrada</div>
              <div className="mt-1 font-mono text-xs font-semibold tabular-nums text-[var(--k-text-soft)]">
                ${formatPrice(trade.entryPrice, trade.symbol)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--k-text-muted)]">Saída</div>
              <div className="mt-1 font-mono text-xs font-semibold tabular-nums text-white">
                ${formatPrice(trade.exitPrice, trade.symbol)}
              </div>
            </div>
          </div>

          {/* Footer: User + Date + Outcome */}
          <div className="mt-4 flex items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 min-w-0">
              <span
                style={{ backgroundColor: profile.avatarColor }}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-bold text-white"
              >
                {initials}
              </span>
              <span className="truncate text-xs font-medium text-[var(--k-text-soft)]">
                {profile.username}
              </span>
            </div>

            <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
              <span className="text-[var(--k-text-muted)]">
                {formatCardTimestamp(trade.closedAt)}
              </span>
              <span className="text-[var(--k-text-dim)]">·</span>
              <span className="font-semibold" style={{ color: accentHex }}>
                {trade.status}
              </span>
            </div>
          </div>
        </article>

        {/* Modal Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--k-surface)] px-3.5 py-2 text-xs font-medium text-[var(--k-text-soft)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
          >
            {copied ? (
              <FaCheck className="h-3.5 w-3.5 text-[#4ADE80]" />
            ) : (
              <FaCopy className="h-3.5 w-3.5" />
            )}
            <span>{copied ? 'Copiado' : 'Copiar resumo'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--k-accent-blue)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--k-accent-blue-hover)] cursor-pointer"
          >
            <FaDownload className="h-3.5 w-3.5" />
            <span>Baixar PNG</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar card"
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--k-surface)] px-3 py-2 text-xs font-medium text-[var(--k-text-muted)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
          >
            <FaXmark className="h-3.5 w-3.5" />
            <span>Fechar</span>
          </button>
        </div>
      </div>
    </div>
  );
}
