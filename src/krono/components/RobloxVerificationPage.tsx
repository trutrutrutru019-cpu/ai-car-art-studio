import { useCallback, useEffect, useRef, useState } from "react";
import { FaCheck, FaCopy, FaGamepad, FaRightFromBracket, FaRotateRight } from "react-icons/fa6";
import { getRobloxVerificationChallenge, verifyRobloxAccount } from "@/lib/roblox.functions";
import { playSoundFx } from "../utils/soundFx";

type RobloxVerificationChallenge = {
  verified: false;
  phrase: string;
  username: string;
  avatarUrl?: string;
};

interface RobloxVerificationPageProps {
  onVerified: () => void;
  onLogout: () => void;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      reject(new Error("A verificação demorou mais que o esperado. Tente novamente."));
    }, timeoutMs);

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

export function RobloxVerificationPage({ onVerified, onLogout }: RobloxVerificationPageProps) {
  const [challenge, setChallenge] = useState<RobloxVerificationChallenge | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isChecking, setIsChecking] = useState(false);
  const [isPhraseVisible, setIsPhraseVisible] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const onVerifiedRef = useRef(onVerified);

  useEffect(() => {
    onVerifiedRef.current = onVerified;
  }, [onVerified]);

  const loadChallenge = useCallback(async () => {
    setIsLoading(true);
    setError("");
    setChallenge(null);
    try {
      const result = await withTimeout(getRobloxVerificationChallenge(), 5_000);
      if (result.verified) {
        onVerifiedRef.current();
        return;
      }
      setChallenge(result);
      setIsPhraseVisible(false);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Não foi possível carregar sua frase. Tente novamente.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadChallenge();
  }, [loadChallenge]);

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
      setNotice("Frase copiada. Cole-a na descrição pública do seu perfil Roblox.");
      playSoundFx("coin");
    } catch {
      setError("Não foi possível copiar automaticamente. Selecione a frase e copie manualmente.");
    }
  };

  const handleVerify = async () => {
    setIsChecking(true);
    setError("");
    setNotice("");
    try {
      const result = await verifyRobloxAccount();
      if (!result.ok) {
        setError(result.error);
        playSoundFx("error");
        return;
      }
      playSoundFx("coin");
      onVerified();
    } catch {
      setError("A consulta do perfil Roblox falhou. Tente novamente em instantes.");
      playSoundFx("error");
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-[var(--k-bg)] px-4 py-8 text-[var(--k-text)]">
      <section className="w-full max-w-[520px] rounded-2xl bg-[var(--k-surface)] p-6 shadow-2xl sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#16A34A]/15 text-[#4ADE80]">
            <FaGamepad className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#4ADE80]">
              Etapa obrigatória
            </p>
            <h1 className="mt-0.5 text-xl font-bold tracking-tight text-white">
              Verifique seu Roblox
            </h1>
          </div>
        </div>

        <p className="mt-5 text-sm leading-6 text-[var(--k-text-sec)]">
          Para acessar a plataforma, confirme que este perfil Roblox é seu. A IceOption consulta
          somente o nome e a descrição pública do perfil; não peça nem informe sua senha Roblox.
        </p>

        {isLoading ? (
          <div className="mt-6 rounded-xl bg-[var(--k-recessed)] p-5 text-center text-sm text-[var(--k-text-sec)]">
            Carregando sua verificação...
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
                <div>
                  <div className="text-[11px] font-medium text-[var(--k-text-muted)]">
                    Conta Roblox vinculada
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold text-white">
                    @{challenge.username}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-[#38BDF8]/25 bg-[#38BDF8]/[0.06] p-4">
              <p className="text-xs font-medium text-white">
                1. Copie esta frase e coloque na descrição pública do seu perfil Roblox.
              </p>
              <div className="mt-3 rounded-lg bg-black/25 p-3">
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

            <div className="mt-4 rounded-xl bg-[var(--k-recessed)] p-4">
              <p className="text-xs font-medium text-white">
                2. Salve a bio no Roblox e volte para confirmar.
              </p>
              <p className="mt-1.5 text-[11px] leading-5 text-[var(--k-text-muted)]">
                Depois de salvar a bio, clique no botão abaixo para consultar a descrição pública.
                Quando a frase for encontrada, a conta recebe o selo de verificada.
              </p>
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
              {isChecking ? "Consultando bio pública..." : "Verificar conta"}
            </button>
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
          <FaRightFromBracket className="h-3.5 w-3.5" /> Sair da conta
        </button>
      </section>
    </main>
  );
}
