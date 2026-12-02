// @ts-nocheck
import { motion } from 'motion/react';

interface SentimentBarProps {
  bullPct: number;
}

export function SentimentBar({ bullPct }: SentimentBarProps) {
  const safeBull = Math.max(5, Math.min(95, Math.round(bullPct)));
  const safeBear = 100 - safeBull;

  return (
    <aside
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={safeBull}
      aria-label={`Sentimento do mercado: ${safeBull}% BUY, ${safeBear}% SELL`}
      title={`Sentimento do mercado: ${safeBull}% BUY · ${safeBear}% SELL`}
      className="flex w-11 shrink-0 select-none flex-col items-center justify-between rounded-xl bg-[var(--k-surface)] py-3 px-1.5 sm:w-12"
    >
      <span className="font-mono text-[11px] font-semibold tabular-nums text-[#22C55E]">
        {safeBull}%
      </span>

      <div className="my-2.5 flex w-2 flex-1 flex-col overflow-hidden rounded-full bg-[#EF4444]">
        <motion.div
          className="w-full shrink-0 bg-[#22C55E]"
          initial={false}
          animate={{ height: `${safeBull}%` }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
        />
        <div className="h-[2px] w-full shrink-0 bg-[var(--k-surface)]" />
      </div>

      <span className="font-mono text-[11px] font-semibold tabular-nums text-[#EF4444]">
        {safeBear}%
      </span>
    </aside>
  );
}
