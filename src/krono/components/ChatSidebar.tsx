// @ts-nocheck
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  FaBell,
  FaBellSlash,
  FaChevronRight,
  FaClock,
  FaComments,
  FaFaceSmile,
  FaPlus,
} from 'react-icons/fa6';
import type {
  ClosedBinaryTrade,
  TradingCurrency,
  UserProfile,
} from '../types/trading';
import { computeUserRankProgress } from '../utils/rankUtils';
import { playSoundFx } from '../utils/soundFx';

interface ChatMessage {
  id: string;
  author: string;
  rankRoman: string;
  rankBg: string;
  rankBorder: string;
  rankText: string;
  avatarColor: string;
  text: string;
  isSystem?: boolean;
}

interface ChatSidebarProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  profile: UserProfile;
  history: ClosedBinaryTrade[];
  activeCurrency: TradingCurrency;
  onContributeRain: (amount: number) => boolean;
  onNotify: (message: string, tone: 'error' | 'success') => void;
}

const QUICK_EMOJIS = ['🚀', '🔥', '🧊', '📈', '📉', '💎', '⚡', '👏'];
const RAIN_ADD_AMOUNTS = [10, 25, 50, 100];
const RAIN_CYCLE_SECONDS = 30 * 60;

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'm-1',
    author: 'RafaelK9',
    rankRoman: 'III',
    rankBg: '#7C4D2B',
    rankBorder: '#D99B52',
    rankText: '#FEF3C7',
    avatarColor: '#2563EB',
    text: 'BTC segurando suporte forte no 15m.',
  },
  {
    id: 'm-2',
    author: 'LucasTrades',
    rankRoman: 'II',
    rankBg: '#3F4E63',
    rankBorder: '#CBD5E1',
    rankText: '#FFFFFF',
    avatarColor: '#0891B2',
    text: 'Peguei CALL de 30s no ETH agora pouco.',
  },
  {
    id: 'm-3',
    author: 'Anônimo',
    rankRoman: 'I',
    rankBg: '#713F12',
    rankBorder: '#FACC15',
    rankText: '#FEF08A',
    avatarColor: '#475569',
    text: 'Alguém acompanhando SOL/USDT?',
  },
  {
    id: 'm-4',
    author: 'BielCripto',
    rankRoman: 'II',
    rankBg: '#6D4427',
    rankBorder: '#C68642',
    rankText: '#FDE68A',
    avatarColor: '#16A34A',
    text: 'Volume subindo rápido nas últimas velas.',
  },
  {
    id: 'm-5',
    author: 'ViniAlpha',
    rankRoman: 'V',
    rankBg: '#0E4E6E',
    rankBorder: '#38BDF8',
    rankText: '#E0F2FE',
    avatarColor: '#4F46E5',
    text: 'Boa sorte nas entradas hoje, pessoal.',
  },
  {
    id: 'm-6',
    author: 'MatheusBR',
    rankRoman: 'I',
    rankBg: '#5C3A21',
    rankBorder: '#A97142',
    rankText: '#FDE68A',
    avatarColor: '#0284C7',
    text: 'Rain pool já está quase batendo 1.000 IceBux.',
  },
];

const AMBIENT_CHAT_LINES: Omit<ChatMessage, 'id'>[] = [
  {
    author: 'GabrielFX',
    rankRoman: 'II',
    rankBg: '#6D4427',
    rankBorder: '#C68642',
    rankText: '#FDE68A',
    avatarColor: '#0891B2',
    text: 'Fechei 3 sequências seguidas no BTC.',
  },
  {
    author: 'Anônimo',
    rankRoman: 'I',
    rankBg: '#334155',
    rankBorder: '#94A3B8',
    rankText: '#F1F5F9',
    avatarColor: '#475569',
    text: 'Esperando a próxima vela confirmar tendência.',
  },
  {
    author: 'CaioZero',
    rankRoman: 'III',
    rankBg: '#7C4D2B',
    rankBorder: '#D99B52',
    rankText: '#FEF3C7',
    avatarColor: '#4F46E5',
    text: 'BNB bem estável para expiração de 1m.',
  },
  {
    author: 'Thiago_RBX',
    rankRoman: 'I',
    rankBg: '#713F12',
    rankBorder: '#FACC15',
    rankText: '#FEF08A',
    avatarColor: '#16A34A',
    text: 'Entrei leve no XRP, gestão sempre.',
  },
];

function formatCountdown(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')} : ${String(s).padStart(2, '0')}`;
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'KR'
  );
}

function RainIceIcon() {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M14 3L24 8.5V19.5L14 25L4 19.5V8.5L14 3Z"
        fill="#38BDF8"
        fillOpacity="0.2"
        stroke="#38BDF8"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M14 14L24 8.5M14 14L4 8.5M14 14V25"
        stroke="#7DD3FC"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export const ChatSidebar = memo(function ChatSidebar({
  isOpen,
  onToggleOpen,
  profile,
  history,
  activeCurrency,
  onContributeRain,
  onNotify,
}: ChatSidebarProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [draft, setDraft] = useState<string>('');
  const [rainPool, setRainPool] = useState<number>(907);
  const [rainSecondsLeft, setRainSecondsLeft] = useState<number>(28 * 60 + 30);
  const [rainPickerOpen, setRainPickerOpen] = useState<boolean>(false);
  const [emojiOpen, setEmojiOpen] = useState<boolean>(false);
  const [alertsMuted, setAlertsMuted] = useState<boolean>(false);
  const [onlineCount, setOnlineCount] = useState<number>(98);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const ambientIndexRef = useRef<number>(0);

  const rankProgress = useMemo(() => computeUserRankProgress(history), [history]);
  const displayName = profile.incognitoMode ? 'Anônimo' : profile.username;
  const initials = getInitials(displayName);
  const rainProgressPct = Math.max(
    4,
    Math.min(100, (rainSecondsLeft / RAIN_CYCLE_SECONDS) * 100)
  );

  // Isolated 1-second Rain Pool countdown inside ChatSidebar so TradingChart never re-renders
  useEffect(() => {
    const interval = window.setInterval(() => {
      setRainSecondsLeft((prev) => {
        if (prev <= 1) {
          setMessages((curr) => [
            ...curr.slice(-45),
            {
              id: `sys-${Date.now()}`,
              author: 'Rain Pool',
              rankRoman: '★',
              rankBg: '#14532D',
              rankBorder: '#22C55E',
              rankText: '#BBF7D0',
              avatarColor: '#16A34A',
              text: 'Rodada distribuída entre traders online. Novo ciclo iniciado!',
              isSystem: true,
            },
          ]);
          setRainPool(250);
          return RAIN_CYCLE_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  // Gentle ambient trader chatter & online fluctuation
  useEffect(() => {
    const interval = window.setInterval(() => {
      setOnlineCount((prev) => {
        const delta = Math.random() > 0.5 ? 1 : -1;
        return Math.max(84, Math.min(132, prev + delta));
      });
      if (Math.random() > 0.45) {
        const nextLine =
          AMBIENT_CHAT_LINES[ambientIndexRef.current % AMBIENT_CHAT_LINES.length];
        ambientIndexRef.current += 1;
        setMessages((curr) => [
          ...curr.slice(-45),
          {
            ...nextLine,
            id: `amb-${Date.now()}-${ambientIndexRef.current}`,
          },
        ]);
      }
    }, 18000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (nearBottom) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    if (clean.length > 200) {
      onNotify('Mensagem excede o limite de 200 caracteres.', 'error');
      return;
    }

    const nextMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      author: displayName,
      rankRoman: rankProgress.current.roman,
      rankBg: rankProgress.current.bgColor,
      rankBorder: rankProgress.current.borderColor,
      rankText: rankProgress.current.textColor,
      avatarColor: profile.incognitoMode ? '#475569' : profile.avatarColor,
      text: clean,
    };

    setMessages((curr) => [...curr.slice(-45), nextMsg]);
    setDraft('');
    setEmojiOpen(false);
    playSoundFx('chat_send');
    window.requestAnimationFrame(() => {
      if (feedRef.current) {
        feedRef.current.scrollTop = feedRef.current.scrollHeight;
      }
    });
  };

  const handleAddRain = (amount: number) => {
    if (activeCurrency !== 'ICEBUX') {
      playSoundFx('error');
      onNotify('Alterne para IceBux para contribuir na Rain Pool.', 'error');
      setRainPickerOpen(false);
      return;
    }
    const ok = onContributeRain(amount);
    if (ok) {
      playSoundFx('coin');
      setRainPool((prev) => prev + amount);
      setMessages((curr) => [
        ...curr.slice(-45),
        {
          id: `rain-${Date.now()}`,
          author: displayName,
          rankRoman: rankProgress.current.roman,
          rankBg: rankProgress.current.bgColor,
          rankBorder: rankProgress.current.borderColor,
          rankText: rankProgress.current.textColor,
          avatarColor: profile.incognitoMode ? '#475569' : profile.avatarColor,
          text: `adicionou 🧊 ${amount} na Rain pool!`,
          isSystem: true,
        },
      ]);
      setRainPickerOpen(false);
    } else {
      playSoundFx('error');
    }
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={onToggleOpen}
        aria-label="Abrir chat da comunidade"
        title="Abrir chat"
        className="fixed right-0 bottom-4 z-40 flex h-8 w-8 items-center justify-center rounded-l-lg border-y border-l border-[var(--k-border)] bg-[var(--k-surface)] text-[var(--k-text-sec)] shadow-md transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
      >
        <FaComments className="h-3.5 w-3.5 text-[#4ADE80]" />
      </button>
    );
  }

  return (
    <>
      {/* Mobile backdrop when open on small screens */}
      <button
        type="button"
        aria-label="Fechar chat"
        onClick={onToggleOpen}
        className="fixed inset-0 z-30 bg-[var(--k-backdrop)] lg:hidden"
      />

      <aside
        aria-label="Chat da comunidade"
        className="fixed inset-y-0 right-0 z-40 flex h-screen w-[264px] shrink-0 flex-col border-l border-[var(--k-border)] bg-[var(--k-surface)] lg:sticky lg:top-0 lg:z-20"
      >
        {/* Top Profile & Controls Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--k-border)] bg-[var(--k-card-alt)] px-3 py-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div
              style={{
                backgroundColor: profile.incognitoMode
                  ? '#475569'
                  : profile.avatarColor,
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold text-white ring-2 ring-[#FACC15]/45 select-none"
            >
              {initials}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  style={{
                    backgroundColor: rankProgress.current.bgColor,
                    borderColor: rankProgress.current.borderColor,
                    color: rankProgress.current.textColor,
                  }}
                  className="inline-flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded border px-1 font-mono text-[9px] font-bold leading-none"
                >
                  {rankProgress.current.roman}
                </span>
                <span className="truncate text-xs font-semibold text-white">
                  {displayName}
                </span>
              </div>

              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[var(--k-progress-track)]">
                <div
                  className="h-full rounded-full bg-[#22C55E] transition-all duration-300"
                  style={{ width: `${rankProgress.progressPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const next = !alertsMuted;
                setAlertsMuted(next);
                onNotify(
                  next
                    ? 'Notificações do chat silenciadas.'
                    : 'Notificações do chat ativadas.',
                  'success'
                );
              }}
              aria-label={
                alertsMuted ? 'Ativar alertas do chat' : 'Silenciar alertas do chat'
              }
              title={alertsMuted ? 'Ativar alertas' : 'Silenciar alertas'}
              className="relative inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--k-recessed)] text-[var(--k-text-sec)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
            >
              {alertsMuted ? (
                <FaBellSlash className="h-3.5 w-3.5 text-[var(--k-text-muted)]" />
              ) : (
                <>
                  <FaBell className="h-3.5 w-3.5" />
                  <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleOpen}
              aria-label="Recolher chat"
              title="Recolher chat"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--k-recessed)] text-[var(--k-text-sec)] transition-colors hover:bg-[var(--k-hover)] hover:text-white cursor-pointer"
            >
              <FaChevronRight className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Sticky Rain Pool Card */}
        <div className="px-2.5 pt-2.5 pb-1">
          <div className="relative overflow-hidden rounded-xl border border-[var(--k-border)] bg-gradient-to-br from-[#16A34A]/18 via-[var(--k-recessed)] to-[var(--k-recessed)] px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-[#22C55E]" />
                  <span className="text-xs font-semibold text-white">
                    Rain pool
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-[var(--k-text-sec)]">
                  <FaClock className="h-3 w-3 text-[var(--k-text-muted)]" />
                  <span>{formatCountdown(rainSecondsLeft)}</span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--k-border)] bg-[var(--k-bg)]/85 p-1 pl-2">
                <RainIceIcon />
                <span className="font-mono text-xs font-bold tabular-nums text-white">
                  {rainPool.toLocaleString('en-US')}
                </span>
                <button
                  type="button"
                  onClick={() => setRainPickerOpen((v) => !v)}
                  aria-label="Contribuir com Rain pool"
                  title="Adicionar IceBux na Rain pool"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[var(--k-accent-green)] text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] cursor-pointer"
                >
                  <FaPlus className="h-3 w-3" />
                </button>
              </div>
            </div>

            {rainPickerOpen && (
              <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                {RAIN_ADD_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleAddRain(amt)}
                    className="rounded-md bg-[var(--k-bg)]/80 py-1 font-mono text-[11px] font-semibold tabular-nums text-[#4ADE80] transition-colors hover:bg-[var(--k-accent-green)] hover:text-white cursor-pointer"
                  >
                    +{amt}
                  </button>
                ))}
              </div>
            )}

            <div className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--k-progress-track)]">
              <div
                className="h-full bg-[#22C55E] transition-[width] duration-700"
                style={{ width: `${rainProgressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Scrollable Message Feed */}
        <div
          ref={feedRef}
          className="flex-1 space-y-1.5 overflow-y-auto px-2.5 py-2"
        >
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-lg px-2.5 py-1.5 text-[12px] leading-[1.45] ${
                msg.isSystem
                  ? 'bg-[#16A34A]/15 text-[#BBF7D0]'
                  : 'bg-[var(--k-recessed)] text-[var(--k-text-soft)]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 align-middle">
                <span
                  style={{ backgroundColor: msg.avatarColor }}
                  className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full font-mono text-[8px] font-bold text-white"
                >
                  {getInitials(msg.author).slice(0, 1)}
                </span>
                <span
                  style={{
                    backgroundColor: msg.rankBg,
                    borderColor: msg.rankBorder,
                    color: msg.rankText,
                  }}
                  className="inline-flex h-3.5 min-w-[14px] shrink-0 items-center justify-center rounded border px-1 font-mono text-[8px] font-bold leading-none"
                >
                  {msg.rankRoman}
                </span>
                <span className="font-semibold text-white">{msg.author}:</span>
              </span>{' '}
              <span className="break-words text-[var(--k-text-soft)]">
                {msg.text}
              </span>
            </div>
          ))}
        </div>

        {/* Bottom Composer */}
        <form
          onSubmit={handleSendMessage}
          className="border-t border-[var(--k-border)] bg-[var(--k-card-alt)] px-2.5 py-2.5"
        >
          {emojiOpen && (
            <div className="mb-2 flex flex-wrap gap-1 rounded-lg bg-[var(--k-recessed)] p-1.5">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    setDraft((prev) =>
                      prev.length + emoji.length <= 200 ? prev + emoji : prev
                    );
                    setEmojiOpen(false);
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-sm transition-colors hover:bg-[var(--k-hover)] cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 rounded-lg bg-[var(--k-recessed)] px-3 py-2 focus-within:ring-1 focus-within:ring-[var(--k-accent-green)]">
            <input
              type="text"
              maxLength={200}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Enviar mensagem..."
              className="min-w-0 flex-1 bg-transparent text-xs text-white outline-none placeholder:text-[var(--k-text-muted)]"
            />
            <button
              type="button"
              onClick={() => setEmojiOpen((v) => !v)}
              aria-label="Inserir emoji"
              className="shrink-0 text-[var(--k-text-muted)] transition-colors hover:text-white cursor-pointer"
            >
              <FaFaceSmile className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--k-text-soft)]">
              <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
              <span className="font-mono tabular-nums">
                {onlineCount} online
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] tabular-nums text-[var(--k-text-muted)]">
                {draft.length}/200
              </span>
              <button
                type="submit"
                className="rounded-lg bg-[var(--k-accent-green)] px-3 py-1 text-xs font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-colors hover:bg-[var(--k-accent-green-hover)] cursor-pointer"
              >
                Enviar
              </button>
            </div>
          </div>
        </form>
      </aside>
    </>
  );
});
