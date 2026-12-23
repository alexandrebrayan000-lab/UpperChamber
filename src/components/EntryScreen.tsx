import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Cloud,
  Eye,
  EyeOff,
  Feather,
  Loader2,
  Lock,
  LogIn,
  Mail,
  MailCheck,
  Mic,
  Moon,
  RefreshCw,
  Sun,
  UserPlus,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ThemeMode } from '../types/sermon';

export type EntryMode = 'signin' | 'signup' | 'reset' | 'recovery';

interface EntryScreenProps {
  theme: ThemeMode;
  initialMode?: EntryMode;
  onToggleTheme: () => void;
  onContinueLocal: () => void;
  onRecoveryComplete?: () => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou senha incorretos.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada ou spam.';
  }
  if (lower.includes('user already registered')) {
    return 'Já existe uma conta cadastrada com este e-mail.';
  }
  if (lower.includes('password should be at least')) {
    return 'A senha precisa ter pelo menos 6 caracteres.';
  }
  if (lower.includes('new password should be different')) {
    return 'A nova senha precisa ser diferente da senha atual.';
  }
  if (lower.includes('unable to validate email address')) {
    return 'Digite um endereço de e-mail válido.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.';
  }
  return message;
}

function getPasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3;
  label: string;
} {
  if (!password) return { score: 0, label: '' };
  let points = 0;
  if (password.length >= 6) points++;
  if (password.length >= 8 && /[a-zA-Z]/.test(password) && /\d/.test(password)) {
    points++;
  }
  if (password.length >= 10 && /[^a-zA-Z0-9]/.test(password)) {
    points++;
  }
  if (points <= 1) return { score: 1, label: 'Fraca' };
  if (points === 2) return { score: 2, label: 'Boa' };
  return { score: 3, label: 'Forte' };
}

export function EntryScreen({
  theme,
  initialMode = 'signin',
  onToggleTheme,
  onContinueLocal,
  onRecoveryComplete,
}: EntryScreenProps) {
  const [mode, setMode] = useState<EntryMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [pendingConfirmEmail, setPendingConfirmEmail] = useState<string | null>(
    null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const strength = useMemo(() => getPasswordStrength(password), [password]);
  const passwordsMatch =
    confirmPassword.length === 0 || password === confirmPassword;

  const switchMode = (nextMode: EntryMode) => {
    setMode(nextMode);
    setErrorMsg(null);
    setInfoMsg(null);
    setPendingConfirmEmail(null);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const handleResendConfirmation = async () => {
    if (!supabase || !pendingConfirmEmail) return;
    setResending(true);
    setErrorMsg(null);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: pendingConfirmEmail,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw error;
      setInfoMsg(
        `Reenviamos o link de confirmação para ${pendingConfirmEmail}. Confira também a pasta de spam.`,
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Erro ao reenviar confirmação.';
      setErrorMsg(translateAuthError(msg));
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setErrorMsg(
        'Banco de dados não configurado neste ambiente. Use o modo local abaixo.',
      );
      return;
    }

    setErrorMsg(null);
    setInfoMsg(null);

    if (mode === 'recovery') {
      if (password.length < 6) {
        setErrorMsg('A nova senha deve ter pelo menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('As duas senhas precisam ser iguais.');
        return;
      }
      setSubmitting(true);
      try {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        onRecoveryComplete?.();
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Erro ao atualizar a senha.';
        setErrorMsg(translateAuthError(msg));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMsg('Digite um e-mail válido.');
      return;
    }

    setSubmitting(true);

    try {
      if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(
          trimmedEmail,
          { redirectTo: window.location.origin },
        );
        if (error) throw error;
        setInfoMsg(
          `Enviamos um link de redefinição de senha para ${trimmedEmail}. Abra o link para cadastrar sua nova senha.`,
        );
        return;
      }

      if (password.length < 6) {
        setErrorMsg('A senha deve ter pelo menos 6 caracteres.');
        return;
      }

      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) {
          if (error.message.toLowerCase().includes('email not confirmed')) {
            setPendingConfirmEmail(trimmedEmail);
          }
          throw error;
        }
        return;
      }

      if (password !== confirmPassword) {
        setErrorMsg('As senhas digitadas não coincidem.');
        return;
      }

      const trimmedName = name.trim();
      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: trimmedName ? { full_name: trimmedName } : undefined,
        },
      });
      if (error) throw error;

      if (!data.session) {
        setPendingConfirmEmail(trimmedEmail);
        setInfoMsg(
          `Conta criada! Enviamos um e-mail de confirmação para ${trimmedEmail}. Confirme pelo link para entrar.`,
        );
        setMode('signin');
        setPassword('');
        setConfirmPassword('');
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Erro ao autenticar sua conta.';
      setErrorMsg(translateAuthError(msg));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="entry-shell">
      <header className="entry-topbar">
        <div className="brand">
          <Feather size={18} className="brand-icon" />
          <span className="brand-name">UpperChamber</span>
          <span className="entry-version-pill">V3</span>
        </div>

        <button
          type="button"
          className="topbar-toggle topbar-icon-only"
          onClick={onToggleTheme}
          title={
            theme === 'light'
              ? 'Mudar para modo escuro'
              : 'Mudar para modo claro'
          }
          aria-label={
            theme === 'light' ? 'Ativar modo escuro' : 'Ativar modo claro'
          }
        >
          {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
        </button>
      </header>

      <main className="entry-main">
        <div className="entry-grid">
          <section className="entry-hero" aria-label="Apresentação">
            <span className="entry-eyebrow">
              Estúdio bíblico para pregadores
            </span>
            <h1 className="entry-headline">
              Escreva seus sermões com clareza, Bíblia ao lado e tudo salvo na
              nuvem.
            </h1>
            <p className="entry-lead">
              Estruture mensagens expositivas, temáticas ou textuais em um
              ambiente limpo, feito para estudar a Palavra sem distrações — no
              celular ou no computador.
            </p>

            <ul className="entry-features">
              <li>
                <span className="entry-feature-icon">
                  <BookOpen size={17} />
                </span>
                <div>
                  <strong>9 traduções bíblicas em português</strong>
                  <span>
                    ACF offline, NVI, ARA, NAA, NVT, NTLH, ALM21, ARC e KJA com
                    busca rápida.
                  </span>
                </div>
              </li>
              <li>
                <span className="entry-feature-icon">
                  <Mic size={17} />
                </span>
                <div>
                  <strong>Ditado por voz e versículos vinculados</strong>
                  <span>
                    Marque passagens, cite no texto com um toque e reordene sua
                    pregação.
                  </span>
                </div>
              </li>
              <li>
                <span className="entry-feature-icon">
                  <Cloud size={17} />
                </span>
                <div>
                  <strong>Conta sincronizada em qualquer aparelho</strong>
                  <span>
                    Seus rascunhos permanecem seguros offline e sobem
                    automaticamente para a nuvem.
                  </span>
                </div>
              </li>
            </ul>
          </section>

          <section className="entry-auth-card" aria-label="Acesso à conta">
            {mode === 'recovery' ? (
              <div className="entry-card-head">
                <span className="entry-card-badge">
                  <Lock size={13} />
                  Recuperação de senha
                </span>
                <h2>Defina sua nova senha</h2>
                <p>
                  Escolha uma nova senha segura para voltar a acessar sua conta.
                </p>
              </div>
            ) : (
              <>
                <div className="entry-card-head">
                  <h2>
                    {mode === 'signin'
                      ? 'Entrar no UpperChamber'
                      : mode === 'signup'
                        ? 'Criar conta gratuita'
                        : 'Recuperar acesso'}
                  </h2>
                  <p>
                    {mode === 'signin'
                      ? 'Acesse seus sermões e traduções salvos na nuvem.'
                      : mode === 'signup'
                        ? 'Leva menos de 1 minuto para proteger seus sermões.'
                        : 'Informe seu e-mail para receber o link de redefinição.'}
                  </p>
                </div>

                {mode !== 'reset' && (
                  <div className="auth-tabs" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'signin'}
                      className={`auth-tab-btn ${mode === 'signin' ? 'is-active' : ''}`}
                      onClick={() => switchMode('signin')}
                    >
                      <LogIn size={14} />
                      Entrar
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'signup'}
                      className={`auth-tab-btn ${mode === 'signup' ? 'is-active' : ''}`}
                      onClick={() => switchMode('signup')}
                    >
                      <UserPlus size={14} />
                      Criar conta
                    </button>
                  </div>
                )}
              </>
            )}

            {!isSupabaseConfigured ? (
              <div className="auth-notice is-error">
                <span>
                  As chaves do banco de dados ainda não estão configuradas
                  neste deploy. Entre pelo modo local abaixo.
                </span>
              </div>
            ) : (
              <form className="auth-form" onSubmit={handleSubmit}>
                {mode === 'signup' && (
                  <label className="auth-field">
                    <span>Seu nome</span>
                    <input
                      type="text"
                      placeholder="Ex.: Lucas Oliveira"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      autoComplete="name"
                    />
                  </label>
                )}

                {mode !== 'recovery' && (
                  <label className="auth-field">
                    <span>E-mail</span>
                    <div className="auth-input-wrap">
                      <Mail size={15} className="auth-input-icon" />
                      <input
                        type="email"
                        required
                        className="has-leading-icon"
                        placeholder="voce@exemplo.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        autoComplete="email"
                      />
                    </div>
                  </label>
                )}

                {mode !== 'reset' && (
                  <div className="auth-field">
                    <span>
                      {mode === 'recovery' ? 'Nova senha' : 'Senha'}
                    </span>
                    <div className="auth-input-wrap">
                      <Lock size={15} className="auth-input-icon" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        className="has-leading-icon has-trailing-btn"
                        placeholder="Mínimo 6 caracteres"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete={
                          mode === 'signin'
                            ? 'current-password'
                            : 'new-password'
                        }
                      />
                      <button
                        type="button"
                        className="auth-eye-btn"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? 'Ocultar senha' : 'Mostrar senha'
                        }
                      >
                        {showPassword ? (
                          <EyeOff size={15} />
                        ) : (
                          <Eye size={15} />
                        )}
                      </button>
                    </div>

                    {(mode === 'signup' || mode === 'recovery') &&
                      password.length > 0 && (
                        <div className="password-strength-row">
                          <div className="password-strength-bars">
                            <span
                              className={`strength-bar ${strength.score >= 1 ? `level-${strength.score}` : ''}`}
                            />
                            <span
                              className={`strength-bar ${strength.score >= 2 ? `level-${strength.score}` : ''}`}
                            />
                            <span
                              className={`strength-bar ${strength.score >= 3 ? `level-${strength.score}` : ''}`}
                            />
                          </div>
                          <span className="password-strength-label">
                            Força: <strong>{strength.label}</strong>
                          </span>
                        </div>
                      )}
                  </div>
                )}

                {(mode === 'signup' || mode === 'recovery') && (
                  <div className="auth-field">
                    <span>Confirmar senha</span>
                    <div className="auth-input-wrap">
                      <Lock size={15} className="auth-input-icon" />
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        className="has-leading-icon has-trailing-btn"
                        placeholder="Repita a senha"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        className="auth-eye-btn"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword
                            ? 'Ocultar confirmação de senha'
                            : 'Mostrar confirmação de senha'
                        }
                      >
                        {showConfirmPassword ? (
                          <EyeOff size={15} />
                        ) : (
                          <Eye size={15} />
                        )}
                      </button>
                    </div>
                    {!passwordsMatch && (
                      <span className="field-inline-error">
                        As senhas digitadas não coincidem.
                      </span>
                    )}
                    {confirmPassword.length >= 6 && passwordsMatch && (
                      <span className="field-inline-ok">
                        <Check size={13} />
                        Senhas conferem
                      </span>
                    )}
                  </div>
                )}

                {errorMsg && (
                  <div className="auth-notice is-error" role="alert">
                    <span>{errorMsg}</span>
                  </div>
                )}

                {infoMsg && (
                  <div className="auth-notice is-success" role="status">
                    <MailCheck size={16} />
                    <span>{infoMsg}</span>
                  </div>
                )}

                {pendingConfirmEmail && (
                  <button
                    type="button"
                    className="btn-resend-email"
                    onClick={handleResendConfirmation}
                    disabled={resending}
                  >
                    {resending ? (
                      <Loader2 size={14} className="spin-icon" />
                    ) : (
                      <RefreshCw size={14} />
                    )}
                    Reenviar e-mail de confirmação
                  </button>
                )}

                <button
                  type="submit"
                  className="btn-primary-full auth-submit-btn"
                  disabled={
                    submitting ||
                    ((mode === 'signup' || mode === 'recovery') &&
                      !passwordsMatch)
                  }
                >
                  {submitting && <Loader2 size={15} className="spin-icon" />}
                  {mode === 'signin'
                    ? 'Entrar na minha conta'
                    : mode === 'signup'
                      ? 'Criar conta e começar'
                      : mode === 'recovery'
                        ? 'Salvar nova senha'
                        : 'Enviar link de recuperação'}
                </button>

                <div className="auth-footer-links">
                  {mode === 'signin' ? (
                    <button
                      type="button"
                      className="btn-link-sm"
                      onClick={() => switchMode('reset')}
                    >
                      Esqueci minha senha
                    </button>
                  ) : mode === 'reset' ? (
                    <button
                      type="button"
                      className="btn-link-sm"
                      onClick={() => switchMode('signin')}
                    >
                      Voltar para entrar
                    </button>
                  ) : null}
                </div>
              </form>
            )}

            <div className="entry-local-divider">
              <span>ou</span>
            </div>

            <button
              type="button"
              className="btn-continue-local"
              onClick={onContinueLocal}
            >
              <span>Continuar apenas neste aparelho (sem conta)</span>
              <ArrowRight size={15} />
            </button>
          </section>
        </div>
      </main>
    </div>
  );
}
