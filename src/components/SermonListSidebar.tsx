import { useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  Cloud,
  CloudAlert,
  FileText,
  Loader2,
  LogIn,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { CloudSyncStatus } from './AuthModal';
import type { Sermon, SermonType } from '../types/sermon';

const SERMON_TYPE_LABEL: Record<SermonType, string> = {
  expositivo: 'Expositivo',
  tematico: 'Temático',
  textual: 'Textual',
};

interface SermonListSidebarProps {
  sermons: Sermon[];
  activeSermonId: string;
  authUser: User | null;
  profileName: string | null;
  syncStatus: CloudSyncStatus;
  onOpenAuth: () => void;
  onSelectSermon: (id: string) => void;
  onCreateSermon: () => void;
  onDeleteSermon: (id: string) => void;
}

function formatUpdatedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return date.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
  });
}

export function SermonListSidebar({
  sermons,
  activeSermonId,
  authUser,
  profileName,
  syncStatus,
  onOpenAuth,
  onSelectSermon,
  onCreateSermon,
  onDeleteSermon,
}: SermonListSidebarProps) {
  const [filter, setFilter] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredSermons = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const sorted = [...sermons].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
    if (!q) return sorted;
    return sorted.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.theme.toLowerCase().includes(q) ||
        s.content.toLowerCase().includes(q) ||
        s.linkedVerses.some((v) => v.reference.toLowerCase().includes(q)),
    );
  }, [sermons, filter]);

  return (
    <aside className="sidebar-panel" aria-label="Lista de sermões">
      <div className="sidebar-header">
        <div className="sidebar-title-row">
          <span className="section-eyebrow">Meus Sermões</span>
          <span className="count-pill">{sermons.length}</span>
        </div>
        <button
          type="button"
          className="btn-primary-full"
          onClick={onCreateSermon}
        >
          <Plus size={16} />
          Novo sermão
        </button>

        <div className="search-input-wrap">
          <Search size={14} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder="Filtrar sermões..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Filtrar sermões"
          />
          {filter && (
            <button
              type="button"
              className="icon-clear-btn"
              onClick={() => setFilter('')}
              aria-label="Limpar filtro"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      <div className="sermon-list">
        {filteredSermons.length === 0 ? (
          <p className="empty-muted">Nenhum sermão encontrado.</p>
        ) : (
          filteredSermons.map((sermon) => {
            const isActive = sermon.id === activeSermonId;
            const isConfirming = confirmDeleteId === sermon.id;
            const preview = sermon.content.trim().slice(0, 72);

            return (
              <div
                key={sermon.id}
                className={`sermon-item ${isActive ? 'is-active' : ''}`}
              >
                <button
                  type="button"
                  className="sermon-item-main"
                  onClick={() => {
                    setConfirmDeleteId(null);
                    onSelectSermon(sermon.id);
                  }}
                >
                  <div className="sermon-item-top">
                    <span className="sermon-item-title">
                      <FileText size={14} className="sermon-item-icon" />
                      {sermon.title.trim() || 'Sem título'}
                    </span>
                    <span className="sermon-item-date">
                      {formatUpdatedDate(sermon.updatedAt)}
                    </span>
                  </div>

                  {(sermon.type || sermon.theme) && (
                    <div className="sermon-item-meta-row">
                      {sermon.type && (
                        <span className="sermon-type-tag">
                          {SERMON_TYPE_LABEL[sermon.type]}
                        </span>
                      )}
                      {sermon.theme && (
                        <span className="sermon-item-theme">{sermon.theme}</span>
                      )}
                    </div>
                  )}

                  <div className="sermon-item-preview">
                    {preview || 'Comece a escrever seu sermão...'}
                  </div>
                </button>

                {sermons.length > 1 && (
                  <div className="sermon-item-actions">
                    {isConfirming ? (
                      <div className="confirm-delete-row">
                        <button
                          type="button"
                          className="btn-danger-xs"
                          onClick={() => {
                            onDeleteSermon(sermon.id);
                            setConfirmDeleteId(null);
                          }}
                        >
                          Excluir
                        </button>
                        <button
                          type="button"
                          className="btn-ghost-xs"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="icon-action-btn"
                        title="Excluir sermão"
                        aria-label={`Excluir ${sermon.title || 'sermão'}`}
                        onClick={() => setConfirmDeleteId(sermon.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="sidebar-footer">
        <button
          type="button"
          className={`sidebar-account-btn ${authUser ? 'is-connected' : ''} ${syncStatus === 'error' ? 'is-error' : ''}`}
          onClick={onOpenAuth}
          aria-label={authUser ? 'Abrir conta na nuvem' : 'Entrar na conta'}
        >
          {!authUser ? (
            <>
              <span className="sidebar-account-avatar is-guest">
                <LogIn size={15} />
              </span>
              <span className="sidebar-account-meta">
                <strong>Entrar</strong>
                <span>Salvar sermões na nuvem</span>
              </span>
            </>
          ) : (
            <>
              <span className="sidebar-account-avatar">
                {(profileName || authUser.email || 'U')
                  .slice(0, 1)
                  .toUpperCase()}
              </span>
              <span className="sidebar-account-meta">
                <strong>
                  {profileName || authUser.email?.split('@')[0] || 'Minha conta'}
                </strong>
                <span>
                  {syncStatus === 'syncing'
                    ? 'Sincronizando...'
                    : syncStatus === 'error'
                      ? 'Erro na nuvem'
                      : 'Salvo na nuvem'}
                </span>
              </span>
              {syncStatus === 'syncing' ? (
                <Loader2 size={14} className="spin-icon" />
              ) : syncStatus === 'error' ? (
                <CloudAlert size={14} />
              ) : (
                <Cloud size={14} />
              )}
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
