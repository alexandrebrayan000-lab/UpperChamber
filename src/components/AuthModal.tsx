import { useEffect, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  Cloud,
  CloudAlert,
  Loader2,
  LogIn,
  LogOut,
  MailCheck,
  RefreshCw,
  UserPlus,
  X,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export type CloudSyncStatus = 'local' | 'syncing' | 'synced' | 'error';

interface AuthModalProps {
  isOpen: boolean;
  user: User | null;
  displayName: string | null;
  syncStatus: CloudSyncStatus;
  syncError: string | null;
  onClose: () => void;
  onForceSync: () => void;
  onSignOut: () => Promise<void>;
}

type AuthMode = 'signin' | 'signup' | 'reset';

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
  if (lower.includes('unable to validate email address')) {
    return 'Digite um endereço de e-mail válido.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.';
  }
  return message;
}

export function AuthModal({
  isOpen,
  user,
  displayName,
  syncStatus,
  syncError,
  onClose,
  onForceSync,
  onSignOut,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const resetMessages = () => {
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    resetMessages();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setErrorMsg('Banco de dados não configurado neste ambiente.');
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Informe seu e-mail.');
      return;
    }

    resetMessages();
    setSubmitting(true);

    try {
      if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(
          trimmedEmail,
          {
            redirectTo: window.location.origin,
          },
        );
        if (error) throw error;
        setInfoMsg(
          'Enviamos um link de redefinição de senha para o seu e-mail.',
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
        if (error) throw error;
        onClose();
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

      if (data.session) {
        onClose();
      } else {
        setInfoMsg(
          'Conta criada! Enviamos um link de confirmação para o seu e-mail. Confirme por lá e depois clique em Entrar.',
        );
        setMode('signin');
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Erro ao autenticar sua conta.';
      setErrorMsg(translateAuthError(msg));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOutClick = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onSignOut();
      onClose();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao sair da conta.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div
        className="modal-card auth-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="auth-modal-title">
              {user ? 'Sua Conta na Nuvem' : 'Salvar Sermões na Nuvem'}
            </h2>
            <p className="modal-subtitle">
              {user
                ? 'Seus sermões e versículos ficam sincronizados automaticamente.'
                : 'Entre ou crie uma conta gratuita para acessar seus sermões em qualquer celular ou computador.'}
            </p>
          </div>
          <button
            type="button"
            className="icon-action-btn"
            onClick={onClose}
            aria-label="Fechar janela de conta"
          >
            <X size={18} />
          </button>
        </div>

        {!isSupabaseConfigured ? (
          <div className="auth-notice is-error">
            <span>
              Supabase não configurado. Preencha <code>VITE_SUPABASE_URL</code>{' '}
              e <code>VITE_SUPABASE_ANON_KEY</code> no ambiente.
            </span>
          </div>
        ) : user ? (
          <div className="account-panel">
            <div className="account-user-card">
              <div className="account-avatar" aria-hidden="true">
                {(displayName || user.email || 'U').slice(0, 1).toUpperCase()}
              </div>
              <div className="account-user-meta">
                <strong>
                  {displayName || user.email?.split('@')[0] || 'Pregador'}
                </strong>
                <span>{user.email}</span>
              </div>
            </div>

            <div
              className={`account-sync-card ${syncStatus === 'error' ? 'is-error' : ''}`}
            >
              <div className="account-sync-info">
                {syncStatus === 'syncing' ? (
                  <Loader2 size={16} className="spin-icon" />
                ) : syncStatus === 'error' ? (
                  <CloudAlert size={16} />
                ) : (
                  <Cloud size={16} />
                )}
                <div>
                  <strong>
                    {syncStatus === 'syncing'
                      ? 'Sincronizando com a nuvem...'
                      : syncStatus === 'error'
                        ? 'Falha na sincronização'
                        : 'Tudo salvo na nuvem'}
                  </strong>
                  <span>
                    {syncError ??
                      'Rascunhos também ficam guardados offline neste aparelho.'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                className="btn-fallback-offline"
                onClick={onForceSync}
                disabled={syncStatus === 'syncing'}
              >
                <RefreshCw size={13} />
                Sincronizar
              </button>
            </div>

            {errorMsg && (
              <div className="auth-notice is-error">{errorMsg}</div>
            )}

            <div className="account-actions-row">
              <button
                type="button"
                className="btn-signout"
                onClick={handleSignOutClick}
                disabled={submitting}
              >
                <LogOut size={15} />
                {submitting ? 'Saindo...' : 'Sair da conta'}
              </button>
            </div>
          </div>
        ) : (
          <>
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

            <form className="auth-form" onSubmit={handleSubmit}>
              {mode === 'signup' && (
                <label className="auth-field">
                  <span>Nome (opcional)</span>
                  <input
                    type="text"
                    placeholder="Como prefere ser chamado"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                  />
                </label>
              )}

              <label className="auth-field">
                <span>E-mail</span>
                <input
                  type="email"
                  required
                  placeholder="voce@exemplo.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
              </label>

              {mode !== 'reset' && (
                <label className="auth-field">
                  <span>Senha</span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Mínimo 6 caracteres"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={
                      mode === 'signin' ? 'current-password' : 'new-password'
                    }
                  />
                </label>
              )}

              {errorMsg && (
                <div className="auth-notice is-error" role="alert">
                  {errorMsg}
                </div>
              )}

              {infoMsg && (
                <div className="auth-notice is-success" role="status">
                  <MailCheck size={16} />
                  <span>{infoMsg}</span>
                </div>
              )}

              <button
                type="submit"
                className="btn-primary-full auth-submit-btn"
                disabled={submitting}
              >
                {submitting && <Loader2 size={15} className="spin-icon" />}
                {mode === 'signin'
                  ? 'Entrar na minha conta'
                  : mode === 'signup'
                    ? 'Criar conta gratuita'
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
                ) : (
                  <span className="auth-local-hint">
                    Seus sermões já escritos neste aparelho serão migrados
                    automaticamente.
                  </span>
                )}
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
