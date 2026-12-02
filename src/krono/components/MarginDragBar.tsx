// @ts-nocheck
import { useCallback, useRef, useState } from 'react';
import { formatUsd } from '../services/marketFeed';
import { playSoundFx } from '../utils/soundFx';

interface MarginDragBarProps {
  percent: number;
  maxAllocatable: number;
  onChangePercent: (pct: number) => void;
}

const SNAP_MARKS = [0, 25, 50, 75, 100];

export function MarginDragBar({
  percent,
  maxAllocatable,
  onChangePercent,
}: MarginDragBarProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const clampedPct = Math.max(0, Math.min(100, Math.round(percent)));
  const previewAmount = Math.max(
    0,
    Math.floor(maxAllocatable * (clampedPct / 100) * 100) / 100
  );

  const resolvePctFromClientX = useCallback((clientX: number): number => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    const ratio = (clientX - rect.left) / rect.width;
    const clamped = Math.max(0, Math.min(1, ratio));
    return Math.round(clamped * 100);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    onChangePercent(resolvePctFromClientX(e.clientX));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    onChangePercent(resolvePctFromClientX(e.clientX));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 5 : 1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChangePercent(Math.min(100, clampedPct + step));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChangePercent(Math.max(0, clampedPct - step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChangePercent(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChangePercent(100);
    }
  };

  return (
    <div className="mt-3 select-none">
      {/* Header readout */}
      <div className="mb-1.5 flex items-center justify-between text-[11px]">
        <span className="font-medium text-[var(--k-text-muted)]">
          Margem da banca
        </span>
        <span className="font-mono tabular-nums">
          <span
            className={`font-semibold ${
              clampedPct > 0 ? 'text-white' : 'text-[var(--k-text-muted)]'
            }`}
          >
            {clampedPct}%
          </span>
          {maxAllocatable > 0 && (
            <span className="ml-1.5 text-[var(--k-text-sec)]">
              · {formatUsd(previewAmount)}
            </span>
          )}
        </span>
      </div>

      {/* Sleek Draggable Slider */}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Porcentagem da margem da banca"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clampedPct}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        className="group relative flex h-6 w-full touch-none items-center cursor-pointer focus-visible:outline-none"
      >
        {/* Clean Solid Track */}
        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--k-recessed)] transition-colors group-focus-visible:ring-2 group-focus-visible:ring-[var(--k-accent-blue)]">
          <div
            className="h-full rounded-full bg-[var(--k-accent-blue)]"
            style={{
              width: `${clampedPct}%`,
              transition: isDragging ? 'none' : 'width 120ms ease-out',
            }}
          />
        </div>

        {/* Clean Circular Thumb */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${clampedPct}%`,
            transition: isDragging ? 'none' : 'left 120ms ease-out',
          }}
        >
          {isDragging && (
            <div className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 rounded-lg bg-[var(--k-surface)] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-white shadow-lg ring-1 ring-[var(--k-border)] whitespace-nowrap">
              {clampedPct}%
            </div>
          )}

          <div
            className={`h-4 w-4 rounded-full bg-white shadow-[0_1px_5px_rgba(0,0,0,0.45)] ring-2 ring-[var(--k-accent-blue)] transition-transform duration-100 ${
              isDragging
                ? 'scale-115 ring-[3px]'
                : 'group-hover:scale-110'
            }`}
          />
        </div>
      </div>

      {/* Quick Stops */}
      <div className="mt-1 flex items-center justify-between font-mono text-[10px] tabular-nums">
        {SNAP_MARKS.map((mark) => {
          const isReached = clampedPct === mark;
          return (
            <button
              key={mark}
              type="button"
              onClick={() => {
                playSoundFx('select', { stepIndex: SNAP_MARKS.indexOf(mark) });
                onChangePercent(mark);
              }}
              className={`rounded-md px-1.5 py-0.5 transition-colors cursor-pointer ${
                isReached
                  ? 'bg-[var(--k-recessed)] font-semibold text-white'
                  : 'text-[var(--k-text-muted)] hover:text-white'
              }`}
            >
              {mark}%
            </button>
          );
        })}
      </div>
    </div>
  );
}
