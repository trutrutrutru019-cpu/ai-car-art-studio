// @ts-nocheck
import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  FaArrowLeft,
  FaCircleExclamation,
  FaEnvelope,
  FaEye,
  FaEyeSlash,
  FaGamepad,
  FaLock,
} from 'react-icons/fa6';
import { KronoLogo } from './KronoLogo';
import { supabase } from '@/integrations/supabase/client';
import { toAuthUser } from '../utils/authUser';
import type { AuthUser } from '../types/trading';
import { playSoundFx } from '../utils/soundFx';
import { validateRobloxSignup } from '@/lib/roblox.functions';

interface AuthPageProps {
  initialMode?: 'register' | 'login';
  onBack?: () => void;
  onAuthenticated: (user: AuthUser, token: string) => void;
}

type AuthMode = 'register' | 'login';

export function AuthPage({
  initialMode = 'login',
  onBack,
  onAuthenticated,
}: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [robloxUsername, setRobloxUsername] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleModeSwitch = (nextMode: AuthMode) => {
    if (nextMode !== mode) {
      playSoundFx('filter');
    }
    setMode(nextMode);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    const cleanRoblox = robloxUsername.trim();

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      playSoundFx('error');
      setError('Informe um endereço de email válido.');
      return;
    }
    if (password.length < 6) {
      playSoundFx('error');
      setError('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }
    if (mode === 'register' && !/^[a-zA-Z0-9_]{3,20}$/.test(cleanRoblox)) {
      playSoundFx('error');
      setError(
        'O nome de usuário do Roblox deve ter entre 3 e 20 caracteres (letras, números ou _).'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      let verifiedRobloxUsername = cleanRoblox;
      if (mode === 'register') {
        const robloxCheck = await validateRobloxSignup({
          data: { username: cleanRoblox },
        });
        if (!robloxCheck.ok) {
          playSoundFx('error');
          setError(robloxCheck.error);
          return;
        }
        verifiedRobloxUsername = robloxCheck.username;
      }

      const referralCode = new URLSearchParams(window.location.search)
        .get('ref')
        ?.trim()
        .slice(0, 32);
      const result =
        mode === 'register'
          ? await supabase.auth.signUp({
              email: cleanEmail,
              password,
              options: {
                emailRedirectTo: window.location.origin,
                data: {
                  roblox_username: verifiedRobloxUsername,
                  ...(referralCode ? { referral_code: referralCode } : {}),
                },
              },
            })
          : await supabase.auth.signInWithPassword({ email: cleanEmail, password });

      if (result.error) {
        playSoundFx('error');
        const msg = result.error.message.toLowerCase();
        setError(
          msg.includes('invalid login')
            ? 'Email ou senha inválidos.'
            : msg.includes('already registered')
              ? 'Este email já está cadastrado.'
              : msg.includes('email not confirmed')
                ? 'Confirme seu email antes de entrar.'
                : 'Não foi possível concluir a autenticação.'
        );
        return;
      }
      if (!result.data.session || !result.data.user) {
        playSoundFx('coin');
        setError('Conta criada! Confira seu email para confirmar e depois entre.');
        return;
      }
      const data = { user: toAuthUser(result.data.user), token: result.data.session.access_token };

      playSoundFx('coin');
      onAuthenticated(data.user, data.token);
    } catch {
      playSoundFx('error');
      setError('Erro de conexão com o servidor. Tente novamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[var(--k-bg)] text-[var(--k-text)] flex flex-col">
      <header className="mx-auto flex w-full max-w-[1160px] items-center justify-between px-6 pt-5 pb-3">
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => {
              if (onBack) {
                playSoundFx('nav');
                onBack();
              }
            }}
            disabled={!onBack}
            className="inline-flex items-center transition-opacity hover:opacity-85 cursor-pointer disabled:cursor-default"
          >
            <KronoLogo />
          </button>

          {onBack && (
            <button
              type="button"
              onClick={() => {
                playSoundFx('nav');
                onBack();
              }}
              className="inline-flex items-center gap-1.5 text-xs text-[var(--k-text-sec)] transition-colors hover:text-white cursor-pointer whitespace-nowrap"
            >
              <FaArrowLeft className="h-3.5 w-3.5" />
              <span>Apresentação</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          aria-label={mode === 'register' ? 'Criar conta' : 'Fazer login'}
          className="w-full max-w-[420px] rounded-2xl bg-[var(--k-surface)] p-6 sm:p-7"
        >
          <div className="flex items-center gap-0.5 rounded-xl bg-[var(--k-recessed)] p-1">
            {(['login', 'register'] as const).map((item) => {
              const active = mode === item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => handleModeSwitch(item)}
                  className={`relative flex-1 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    active ? 'text-white' : 'text-[var(--k-text-sec)] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="auth-mode-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-[var(--k-accent-blue)]"
                    />
                  )}
                  <span className="relative z-10">
                    {item === 'login' ? 'Entrar' : 'Criar conta'}
                  </span>
                </button>
              );
            })}
          </div>

          <h1 className="mt-5 text-lg font-semibold tracking-tight text-white">
            {mode === 'login' ? 'Entrar na conta' : 'Criar conta'}
          </h1>

          <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-[var(--k-text-sec)]"
              >
                Email
              </label>
              <div className="mt-1.5 flex items-center rounded-xl bg-[var(--k-recessed)] focus-within:ring-1 focus-within:ring-[var(--k-accent-blue)] transition-shadow">
                <FaEnvelope className="ml-3 h-3.5 w-3.5 shrink-0 text-[var(--k-text-muted)]" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  maxLength={120}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setError(null);
                    setEmail(e.target.value);
                  }}
                  placeholder="voce@email.com"
                  className="w-full bg-transparent px-3 py-2.5 text-sm text-white outline-none placeholder:text-[var(--k-text-dim)]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-[var(--k-text-sec)]"
              >
                Senha
              </label>
              <div className="mt-1.5 flex items-center rounded-xl bg-[var(--k-recessed)] focus-within:ring-1 focus-within:ring-[var(--k-accent-blue)] transition-shadow">
                <FaLock className="ml-3 h-3.5 w-3.5 shrink-0 text-[var(--k-text-muted)]" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  maxLength={128}
                  autoComplete={
                    mode === 'register' ? 'new-password' : 'current-password'
                  }
                  value={password}
                  onChange={(e) => {
                    setError(null);
                    setPassword(e.target.value);
                  }}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full bg-transparent px-3 py-2.5 text-sm text-white outline-none placeholder:text-[var(--k-text-dim)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="pr-3 text-[var(--k-text-muted)] transition-colors hover:text-white cursor-pointer"
                >
                  {showPassword ? (
                    <FaEyeSlash className="h-4 w-4" />
                  ) : (
                    <FaEye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {mode === 'register' && (
                <motion.div
                  key="auth-roblox-field"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className="overflow-hidden"
                >
                  <label
                    htmlFor="auth-roblox"
                    className="block text-xs font-medium text-[var(--k-text-sec)]"
                  >
                    Usuário Roblox
                  </label>
                  <div className="mt-1.5 flex items-center rounded-xl bg-[var(--k-recessed)] focus-within:ring-1 focus-within:ring-[var(--k-accent-blue)] transition-shadow">
                    <FaGamepad className="ml-3 h-4 w-4 shrink-0 text-[var(--k-text-muted)]" />
                    <input
                      id="auth-roblox"
                      type="text"
                      required
                      minLength={3}
                      maxLength={20}
                      autoComplete="username"
                      value={robloxUsername}
                      onChange={(e) => {
                        setError(null);
                        setRobloxUsername(e.target.value);
                      }}
                      placeholder="Ex: jogador_oficial"
                      className="w-full bg-transparent px-3 py-2.5 font-mono text-sm text-white outline-none placeholder:text-[var(--k-text-dim)]"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {error && (
                <motion.div
                  role="alert"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                  className="flex items-start gap-2 rounded-xl bg-[#DC2626]/15 px-3 py-2.5 text-xs text-[#EF4444]"
                >
                  <FaCircleExclamation className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-1 min-h-[44px] rounded-xl bg-[var(--k-accent-green)] px-5 py-2.5 text-sm font-semibold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:bg-[var(--k-accent-green-hover)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting
                ? 'Processando...'
                : mode === 'login'
                ? 'Entrar'
                : 'Criar conta'}
            </button>
          </form>
        </motion.section>
      </main>
    </div>
  );
}
