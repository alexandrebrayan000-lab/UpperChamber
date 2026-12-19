import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookMarked,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  CornerDownLeft,
  Mic,
  MicOff,
  Trash2,
} from 'lucide-react';
import { useVoiceDictation } from '../hooks/useVoiceDictation';
import { formatVerseQuote, getTranslationInfo } from '../services/bible';
import type { CloudSyncStatus } from './AuthModal';
import type { LinkedVerse, Sermon, SermonType } from '../types/sermon';

const SERMON_TYPE_TITLES: Record<SermonType, string> = {
  expositivo: 'Sermão Expositivo',
  tematico: 'Sermão Temático',
  textual: 'Sermão Textual',
};

export interface SermonEditorHandle {
  insertTextAtCursor: (text: string) => void;
}

interface SermonEditorProps {
  sermon: Sermon;
  syncStatus?: CloudSyncStatus;
  onUpdateSermon: (
    sermonId: string,
    updater: (prev: Sermon) => Sermon,
  ) => void;
  onOpenVerseInBible: (verse: LinkedVerse) => void;
  onRemoveLinkedVerse: (verseId: string) => void;
  onReorderLinkedVerse: (verseId: string, direction: 'up' | 'down') => void;
}

export const SermonEditor = forwardRef<SermonEditorHandle, SermonEditorProps>(
  function SermonEditor(
    {
      sermon,
      syncStatus = 'local',
      onUpdateSermon,
      onOpenVerseInBible,
      onRemoveLinkedVerse,
      onReorderLinkedVerse,
    },
    ref,
  ) {
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const linkedSectionRef = useRef<HTMLElement | null>(null);
    const [versesExpanded, setVersesExpanded] = useState(true);
    const [copiedVerseId, setCopiedVerseId] = useState<string | null>(null);

    const handleToggleVersesSection = () => {
      setVersesExpanded((prev) => {
        const next = !prev;
        if (next) {
          requestAnimationFrame(() => {
            linkedSectionRef.current?.scrollIntoView({
              behavior: 'smooth',
              block: 'nearest',
            });
          });
        }
        return next;
      });
    };

    const insertTextAtCursor = useCallback(
      (snippet: string, mode: 'quote' | 'speech' = 'quote') => {
        const textarea = textareaRef.current;
        let nextCursor = 0;

        onUpdateSermon(sermon.id, (prev) => {
          const current = prev.content;
          const start = textarea ? textarea.selectionStart : current.length;
          const end = textarea ? textarea.selectionEnd : current.length;

          const before = current.slice(0, start);
          const after = current.slice(end);

          let textToInsert = snippet;
          if (mode === 'quote') {
            const needsLeadingBreak =
              before.length > 0 && !before.endsWith('\n\n')
                ? before.endsWith('\n')
                  ? '\n'
                  : '\n\n'
                : '';
            const needsTrailingBreak =
              after.length > 0 && !after.startsWith('\n\n')
                ? after.startsWith('\n')
                  ? '\n'
                  : '\n\n'
                : after.length === 0
                  ? '\n'
                  : '';
            textToInsert = `${needsLeadingBreak}${snippet}${needsTrailingBreak}`;
          } else {
            const needsSpace =
              before.length > 0 && !/[\s\n]$/.test(before) ? ' ' : '';
            textToInsert = `${needsSpace}${snippet}`;
          }

          nextCursor = before.length + textToInsert.length;
          return {
            ...prev,
            content: `${before}${textToInsert}${after}`,
            updatedAt: new Date().toISOString(),
          };
        });

        requestAnimationFrame(() => {
          if (textareaRef.current) {
            textareaRef.current.focus();
            textareaRef.current.setSelectionRange(nextCursor, nextCursor);
          }
        });
      },
      [onUpdateSermon, sermon.id],
    );

    useImperativeHandle(
      ref,
      () => ({
        insertTextAtCursor: (text: string) => insertTextAtCursor(text, 'quote'),
      }),
      [insertTextAtCursor],
    );

    const handleVoiceChunk = useCallback(
      (spokenText: string) => {
        insertTextAtCursor(spokenText, 'speech');
      },
      [insertTextAtCursor],
    );

    const {
      isSupported: voiceSupported,
      isListening,
      interimText,
      error: voiceError,
      toggleListening,
    } = useVoiceDictation(handleVoiceChunk);

    const stats = useMemo(() => {
      const trimmed = sermon.content.trim();
      const words = trimmed ? trimmed.split(/\s+/).length : 0;
      const minutes = Math.max(1, Math.round(words / 130));
      return { words, minutes };
    }, [sermon.content]);

    const handleCopyVerse = async (verse: LinkedVerse) => {
      try {
        await navigator.clipboard.writeText(formatVerseQuote(verse));
        setCopiedVerseId(verse.id);
        setTimeout(() => setCopiedVerseId(null), 1600);
      } catch {
        // Clipboard permission unavailable
      }
    };

    return (
      <main className="editor-workspace" aria-label="Editor de sermão">
        <div className="editor-toolbar">
          <div className="editor-stats">
            <span>
              {stats.words} {stats.words === 1 ? 'palavra' : 'palavras'}
            </span>
            {stats.words > 0 && (
              <span className="hide-sm">· ~{stats.minutes} min de fala</span>
            )}
            <span className="save-status">
              {syncStatus === 'syncing' ? (
                '· Salvando na nuvem...'
              ) : syncStatus === 'synced' ? (
                '· Salvo na nuvem'
              ) : syncStatus === 'error' ? (
                '· Salvo local (sem nuvem)'
              ) : (
                <>
                  · Salvo<span className="hide-sm"> automaticamente</span>
                </>
              )}
            </span>
          </div>

          <div className="editor-actions">
            {voiceSupported && (
              <button
                type="button"
                className={`btn-voice ${isListening ? 'is-recording' : ''}`}
                onClick={toggleListening}
                title={
                  isListening
                    ? 'Parar ditado por voz'
                    : 'Ditar sermão por voz (Português)'
                }
              >
                {isListening ? <MicOff size={15} /> : <Mic size={15} />}
                {isListening ? 'Parar voz' : 'Ditar por voz'}
              </button>
            )}
          </div>
        </div>

        {(isListening || voiceError) && (
          <div
            className={`voice-banner ${voiceError ? 'is-error' : ''}`}
            role="status"
          >
            {voiceError ? (
              <span>{voiceError}</span>
            ) : (
              <span>
                <strong className="recording-dot">● Ouvindo (pt-BR):</strong>{' '}
                {interimText || 'Fale naturalmente para transcrever no sermão...'}
              </span>
            )}
          </div>
        )}

        <div className="editor-page-scroll">
          <div className="editor-sheet">
            {sermon.type && (
              <div className="editor-sermon-type-row">
                <span className="editor-type-badge">
                  {SERMON_TYPE_TITLES[sermon.type]}
                </span>
              </div>
            )}

            <input
              type="text"
              className="sermon-title-input"
              placeholder="Título do sermão..."
              value={sermon.title}
              onChange={(e) =>
                onUpdateSermon(sermon.id, (prev) => ({
                  ...prev,
                  title: e.target.value,
                  updatedAt: new Date().toISOString(),
                }))
              }
              aria-label="Título do sermão"
            />

            <input
              type="text"
              className="sermon-theme-input"
              placeholder="Tema, texto-base ou ocasião (opcional)"
              value={sermon.theme}
              onChange={(e) =>
                onUpdateSermon(sermon.id, (prev) => ({
                  ...prev,
                  theme: e.target.value,
                  updatedAt: new Date().toISOString(),
                }))
              }
              aria-label="Tema ou ocasião do sermão"
            />

            <textarea
              ref={textareaRef}
              className="sermon-textarea"
              placeholder="Escreva sua pregação livremente aqui... Você também pode ditar por voz ou marcar versículos na Bíblia ao lado para mantê-los reunidos abaixo."
              value={sermon.content}
              onChange={(e) =>
                onUpdateSermon(sermon.id, (prev) => ({
                  ...prev,
                  content: e.target.value,
                  updatedAt: new Date().toISOString(),
                }))
              }
              aria-label="Texto do sermão"
            />
          </div>

          <section
            ref={linkedSectionRef}
            className="linked-verses-section"
            aria-label="Versículos mencionados neste sermão"
          >
            <button
              type="button"
              className="linked-verses-header"
              aria-expanded={versesExpanded}
              onClick={handleToggleVersesSection}
            >
              <div className="linked-verses-title-wrap">
                <div className="linked-verses-title">
                  <BookMarked size={16} />
                  <span>Versículos mencionados</span>
                </div>
                {!versesExpanded && sermon.linkedVerses.length > 0 && (
                  <div className="mentioned-refs-summary">
                    {sermon.linkedVerses.map((v) => (
                      <span key={v.id} className="mentioned-ref-chip">
                        {v.reference}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {versesExpanded ? (
                <ChevronUp size={16} />
              ) : (
                <ChevronDown size={16} />
              )}
            </button>

            {versesExpanded && (
              <div className="linked-verses-body">
                {sermon.linkedVerses.length === 0 ? (
                  <p className="linked-verses-empty">
                    Nenhum versículo marcado ainda. Abra a Bíblia ao lado,
                    pesquise ou navegue até um capítulo e clique no ícone de
                    marcador para adicionar versículos ao contexto deste sermão.
                  </p>
                ) : (
                  <ol className="linked-verses-grid">
                    {sermon.linkedVerses.map((verse, index) => (
                      <li key={verse.id} className="linked-verse-card">
                        <div className="linked-verse-head">
                          <div className="linked-verse-location">
                            <span className="linked-verse-index">
                              {index + 1}.
                            </span>
                            <button
                              type="button"
                              className="verse-ref-jump"
                              onClick={() => onOpenVerseInBible(verse)}
                              title="Ver capítulo completo na Bíblia"
                            >
                              {verse.bookName}
                            </button>
                            <span className="linked-verse-meta">
                              Cap. {verse.chapter} · v. {verse.verse}
                            </span>
                            <span className="linked-verse-translation">
                              {getTranslationInfo(verse.translation ?? 'ACF').label}
                            </span>
                          </div>
                        </div>
                        <p className="linked-verse-text">“{verse.text}”</p>
                        <div className="linked-verse-footer">
                          <button
                            type="button"
                            className="verse-action-pill"
                            onClick={() =>
                              insertTextAtCursor(formatVerseQuote(verse), 'quote')
                            }
                            title="Inserir citação no ponto do cursor"
                          >
                            <CornerDownLeft size={13} />
                            Inserir no texto
                          </button>

                          <div className="linked-verse-controls">
                            <button
                              type="button"
                              className="verse-icon-btn"
                              onClick={() => handleCopyVerse(verse)}
                              title="Copiar versículo"
                              aria-label={`Copiar ${verse.reference}`}
                            >
                              {copiedVerseId === verse.id ? (
                                <Check size={14} />
                              ) : (
                                <Copy size={14} />
                              )}
                            </button>

                            <button
                              type="button"
                              className="verse-icon-btn"
                              onClick={() =>
                                onReorderLinkedVerse(verse.id, 'up')
                              }
                              disabled={index === 0}
                              title="Mover para cima"
                              aria-label="Mover versículo para cima"
                            >
                              <ArrowUp size={14} />
                            </button>

                            <button
                              type="button"
                              className="verse-icon-btn"
                              onClick={() =>
                                onReorderLinkedVerse(verse.id, 'down')
                              }
                              disabled={index === sermon.linkedVerses.length - 1}
                              title="Mover para baixo"
                              aria-label="Mover versículo para baixo"
                            >
                              <ArrowDown size={14} />
                            </button>

                            <button
                              type="button"
                              className="verse-icon-btn is-danger"
                              onClick={() => onRemoveLinkedVerse(verse.id)}
                              title="Remover versículo deste sermão"
                              aria-label={`Remover ${verse.reference}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
          </section>
        </div>
      </main>
    );
  },
);
