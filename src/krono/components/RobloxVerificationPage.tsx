import { useCallback, useEffect, useRef, useState } from "react";
import { FaCheck, FaCopy, FaGamepad, FaRightFromBracket, FaRotateRight } from "react-icons/fa6";
import { getRobloxVerificationChallenge, verifyRobloxAccount } from "@/lib/roblox.functions";
import { playSoundFx } from "../utils/soundFx";

type RobloxVerificationChallenge = {
  verified: false;
  phrase: string;
  username: string;
  expiresAt: number;
  signature: string;
  avatarUrl?: string;
};

interface RobloxVerificationPageProps {
  onVerified: () => void;
  onLogout: () => void;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(
      () => reject(new Error("Não foi possível carregar a frase.")),
      timeoutMs,
    );
    promise.then(
      (value) => {
        window.clearTimeout(timeout);
        resolve(value);
      },
      (reason) => {
        window.clearTimeout(timeout);
        reject(reason);
      },
    );
  });
}

function formatRemaining(expiresAt: number, now: number): string {
  const remaining = Math.max(0, expiresAt - now);
  const minutes = Math.floor(remaining / 60_000);
  const seconds = Math.ceil((remaining % 60_000) / 1_000);
  return remaining > 0
    ? `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : "expirada";
}

export function RobloxVerificationPage({ onVerified, onLogout }: RobloxVerificationPageProps) {
  const [challenge, setChallenge] = useState<RobloxVerificationChallenge | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isChecking, setIsChecking] = useState(false);
  const [isPhraseVisible, setIsPhraseVisible] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const onVerifiedRef = useRef(onVerified);

  useEffect(() => {
    onVerifiedRef.current = onVerified;
  }, [onVerified]);

  const loadChallenge = useCallback(async () => {
    setIsLoading(true);
    setError("");
    setNotice("");
    setChallenge(null);
    try {
      const result = await withTimeout(getRobloxVerificationChallenge(), 5_000);
      if (result.verified) {
        onVerifiedRef.current();
        return;
      }
      setChallenge(result);
      setIsPhraseVisible(false);
      setNow(Date.now());
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Não foi possível carregar a frase.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadChallenge();
  }, [loadChallenge]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  const handleCopy = async () => {
    if (!challenge?.phrase) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(challenge.phrase);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = challenge.phrase;
        textarea.setAttribute("readonly", "true");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        if (!document.execCommand("copy")) throw new Error("Clipboard unavailable");
        textarea.remove();
      }
      setNotice("Frase copiada.");
      playSoundFx("coin");
    } catch {
      setError("Não foi possível copiar. Tente selecionar a frase.");
    }
  };

  const handleVerify = async () => {
    setIsChecking(true);
    setError("");
    setNotice("");
    try {
      if (!challenge) return;
      const result = await verifyRobloxAccount({
        data: {
          challenge: {
            username: challenge.username,
            phrase: challenge.phrase,
            expiresAt: challenge.expiresAt,
            signature: challenge.signature,
          },
        },
      });
      if (!result.ok) {
        setError(result.error);
        playSoundFx("error");
        return;
      }
      playSoundFx("coin");
      onVerified();
    } catch {
      setError("Não deu certo agora. Tente novamente.");
      playSoundFx("error");
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-[var(--k-bg)] px-4 py-8 text-[var(--k-text)]">
      <section className="w-full max-w-[480px] rounded-2xl bg-[var(--k-surface)] p-5 shadow-2xl sm:p-7">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#16A34A]/15 text-[#4ADE80]">
            <FaGamepad className="h-5 w-5" />
          </span>
          <h1 className="text-xl font-bold tracking-tight text-white">Verifique seu Roblox</h1>
        </div>

        {isLoading ? (
          <div className="mt-6 rounded-xl bg-[var(--k-recessed)] p-5 text-center text-sm text-[var(--k-text-sec)]">
            Carregando...
          </div>
        ) : challenge ? (
          <>
            <div className="mt-5 rounded-xl bg-[var(--k-recessed)] p-4">
              <div className="flex items-center gap-3">
                {challenge.avatarUrl ? (
                  <img
                    src={challenge.avatarUrl}
                    alt={`Avatar de ${challenge.username}`}
                    className="h-11 w-11 rounded-full object-cover"
                  />
                ) : null}
                <div className="font-mono text-sm font-semibold text-white">
                  @{challenge.username}
                </div>
              </div>
              <div className="mt-3 text-right font-mono text-[11px] text-[var(--k-text-muted)]">
                {formatRemaining(challenge.expiresAt, now)}
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-[#38BDF8]/25 bg-[#38BDF8]/[0.06] p-4">
              <div className="rounded-lg bg-black/25 p-3">
                <code className="block min-h-5 text-center font-mono text-sm font-bold tracking-wide text-[#7DD3FC]">
                  {isPhraseVisible ? challenge.phrase : "Frase oculta"}
                </code>
              </div>
              <button
                type="button"
                onClick={() => setIsPhraseVisible((visible) => !visible)}
                className="mt-3 inline-flex min-h-10 w-full items-center justify-center rounded-lg border border-white/10 bg-[var(--k-surface)] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--k-hover)]"
              >
                {isPhraseVisible ? "Ocultar frase" : "Mostrar frase"}
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="mt-2 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-[var(--k-surface)] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--k-hover)]"
              >
                <FaCopy className="h-3.5 w-3.5" /> Copiar frase
              </button>
            </div>

            {notice && (
              <p role="status" className="mt-3 text-xs text-[#4ADE80]">
                {notice}
              </p>
            )}
            {error && (
              <p
                role="alert"
                className="mt-3 rounded-lg bg-[#DC2626]/15 px-3 py-2.5 text-xs text-[#F87171]"
              >
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleVerify}
              disabled={isChecking}
              className="mt-5 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--k-accent-green)] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--k-accent-green-hover)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isChecking ? (
                <FaRotateRight className="h-4 w-4 animate-spin" />
              ) : (
                <FaCheck className="h-4 w-4" />
              )}
              {isChecking ? "Verificando..." : "Verificar"}
            </button>

            {now >= challenge.expiresAt && (
              <button
                type="button"
                onClick={loadChallenge}
                className="mt-2 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-white"
              >
                <FaRotateRight className="h-3.5 w-3.5" /> Nova frase
              </button>
            )}
          </>
        ) : (
          <>
            {error && (
              <p
                role="alert"
                className="mt-5 rounded-lg bg-[#DC2626]/15 px-3 py-2.5 text-xs text-[#F87171]"
              >
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={loadChallenge}
              className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--k-accent-blue)] px-4 py-3 text-sm font-semibold text-white"
            >
              <FaRotateRight className="h-3.5 w-3.5" /> Tentar novamente
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onLogout}
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-medium text-[var(--k-text-muted)] transition-colors hover:bg-[var(--k-hover)] hover:text-white"
        >
          <FaRightFromBracket className="h-3.5 w-3.5" /> Sair
        </button>
      </section>
    </main>
  );
}
