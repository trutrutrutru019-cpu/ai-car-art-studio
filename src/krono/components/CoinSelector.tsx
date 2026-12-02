// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FaChevronDown, FaMagnifyingGlass, FaXmark } from 'react-icons/fa6';
import { ALL_PAIRS, PAIR_CONFIGS, formatPrice } from '../services/marketFeed';
import type { PairSymbol, TickerInfo } from '../types/trading';
import { playSoundFx } from '../utils/soundFx';

interface CoinSelectorProps {
  symbol: PairSymbol;
  prices: Record<PairSymbol, number>;
  tickers?: Partial<Record<PairSymbol, TickerInfo>>;
  onSelect: (pair: PairSymbol) => void;
}

function CoinIcon({ symbol }: { symbol: PairSymbol }) {
  const asset = PAIR_CONFIGS[symbol].baseAsset;
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        aria-hidden="true"
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--k-recessed)] font-mono text-[10px] font-bold text-white"
      >
        {asset[0]}
      </span>
    );
  }

  return (
    <img
      src={`/api/icon/${asset}`}
      alt={asset}
      width={20}
      height={20}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-5 w-5 shrink-0 rounded-full object-contain"
    />
  );
}

export function CoinSelector({
  symbol,
  prices,
  tickers,
  onSelect,
}: CoinSelectorProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }

    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);

    const handleClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const filteredPairs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL_PAIRS;
    return ALL_PAIRS.filter((pair) => {
      const cfg = PAIR_CONFIGS[pair];
      return (
        pair.toLowerCase().includes(q) ||
        cfg.baseAsset.toLowerCase().includes(q) ||
        cfg.name.toLowerCase().includes(q)
      );
    });
  }, [query]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => {
            const next = !v;
            if (next) playSoundFx('dropdown');
            return next;
          });
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Selecionar moeda atual ${symbol}`}
        className="flex min-h-[38px] items-center gap-2.5 rounded-lg bg-[var(--k-recessed)] px-2.5 py-1 text-left transition-all hover:bg-[var(--k-hover)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--k-accent-blue)] cursor-pointer"
      >
        <CoinIcon symbol={symbol} />
        <span className="text-sm font-semibold tracking-tight text-white whitespace-nowrap">
          {symbol}
        </span>
        <FaChevronDown
          className={`h-3 w-3 text-[var(--k-text-muted)] transition-transform duration-150 ${
            open ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Pesquisar e selecionar moeda"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            style={{ transformOrigin: 'top left' }}
            className="absolute left-0 top-full z-30 mt-1.5 w-[290px] sm:w-[320px] rounded-xl bg-[var(--k-surface)] p-2.5 shadow-2xl"
          >
            {/* Search Bar */}
            <div className="flex items-center gap-2 rounded-lg bg-[var(--k-recessed)] px-2.5 py-2 focus-within:ring-2 focus-within:ring-[var(--k-accent-blue)] transition-shadow">
              <FaMagnifyingGlass className="h-3.5 w-3.5 shrink-0 text-[var(--k-text-muted)]" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Pesquisar moeda..."
                aria-label="Pesquisar moeda"
                className="w-full bg-transparent text-xs text-white outline-none placeholder:text-[var(--k-text-dim)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Limpar pesquisa"
                  className="text-[var(--k-text-muted)] hover:text-white cursor-pointer"
                >
                  <FaXmark className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Coins List */}
            <div
              role="listbox"
              aria-label="Moedas disponíveis"
              className="mt-2 max-h-[290px] overflow-y-auto flex flex-col gap-0.5"
            >
              {filteredPairs.length === 0 ? (
                <div className="px-2 py-5 text-center text-xs text-[var(--k-text-muted)]">
                  Nenhuma moeda encontrada.
                </div>
              ) : (
                filteredPairs.map((pair) => {
                  const selected = pair === symbol;
                  const p = prices[pair];
                  const chg = tickers?.[pair]?.change24h;
                  return (
                    <button
                      key={pair}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        if (pair !== symbol) {
                          playSoundFx('pair_switch');
                        }
                        onSelect(pair);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-all active:scale-[0.98] cursor-pointer ${
                        selected
                          ? 'bg-[var(--k-accent-blue)] text-white'
                          : 'text-[var(--k-text-soft)] hover:bg-[var(--k-hover)] hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <CoinIcon symbol={pair} />
                        <span className="text-xs font-semibold whitespace-nowrap">
                          {pair}
                        </span>
                      </span>

                      <span className="flex flex-col items-end shrink-0 font-mono tabular-nums">
                        <span className="text-xs text-white">
                          {p > 0 ? `$${formatPrice(p, pair)}` : '---'}
                        </span>
                        {typeof chg === 'number' && Number.isFinite(chg) && (
                          <span
                            className={`text-[10px] ${
                              selected
                                ? 'text-white/90'
                                : chg >= 0
                                ? 'text-[#22C55E]'
                                : 'text-[#EF4444]'
                            }`}
                          >
                            {chg >= 0 ? '+' : ''}
                            {chg.toFixed(2)}%
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
