import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Feather,
  Moon,
  PanelLeft,
  PanelRight,
  Sun,
} from 'lucide-react';
import { BiblePanel } from './components/BiblePanel';
import { NewSermonModal } from './components/NewSermonModal';
import {
  SermonEditor,
  type SermonEditorHandle,
} from './components/SermonEditor';
import { SermonListSidebar } from './components/SermonListSidebar';
import {
  formatVerseQuote,
  loadBible,
  loadChapterVerses,
  makeLegacyVerseId,
  makeVerseId,
} from './services/bible';
import {
  createEmptySermon,
  loadActiveSermonId,
  loadBibleTranslation,
  loadSermons,
  loadTheme,
  saveActiveSermonId,
  saveBibleTranslation,
  saveSermons,
  saveTheme,
} from './services/storage';
import type {
  BibleBook,
  BibleTranslationId,
  BibleVerseLocation,
  ChapterVerse,
  LinkedVerse,
  Sermon,
  SermonType,
  ThemeMode,
} from './types/sermon';

export function App() {
  const [sermons, setSermons] = useState<Sermon[]>(() => loadSermons());
  const [activeSermonId, setActiveSermonId] = useState<string>(() =>
    loadActiveSermonId(sermons),
  );

  const [books, setBooks] = useState<BibleBook[]>([]);
  const [bibleTranslation, setBibleTranslation] = useState<BibleTranslationId>(
    () => loadBibleTranslation(),
  );
  const [chapterState, setChapterState] = useState<{
    key: string;
    verses: ChapterVerse[];
    error: string | null;
  } | null>(null);
  const [bibleLoading, setBibleLoading] = useState(true);
  const [bibleError, setBibleError] = useState<string | null>(null);
  const [chapterRetryNonce, setChapterRetryNonce] = useState(0);

  // Default Bible position: João 3 (index 42, chapter 3)
  const [bibleBookIndex, setBibleBookIndex] = useState(42);
  const [bibleChapter, setBibleChapter] = useState(3);
  const [highlightedVerse, setHighlightedVerse] = useState<number | null>(null);

  const [showSidebar, setShowSidebar] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 960 : true,
  );
  const [showBible, setShowBible] = useState(true);
  const [mobileTab, setMobileTab] = useState<'editor' | 'bible'>('editor');
  const [showNewSermonModal, setShowNewSermonModal] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());

  const editorRef = useRef<SermonEditorHandle | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    saveSermons(sermons);
  }, [sermons]);

  useEffect(() => {
    saveActiveSermonId(activeSermonId);
  }, [activeSermonId]);

  useEffect(() => {
    saveBibleTranslation(bibleTranslation);
  }, [bibleTranslation]);

  useEffect(() => {
    let active = true;
    loadBible()
      .then((loaded) => {
        if (!active) return;
        setBooks(loaded);
        if (loaded.length <= 42) {
          setBibleBookIndex(0);
          setBibleChapter(1);
        }
        setBibleLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setBibleError(
          err instanceof Error ? err.message : 'Erro ao carregar a Bíblia.',
        );
        setBibleLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const chapterKey =
    books.length > 0
      ? `${bibleTranslation}:${bibleBookIndex}:${bibleChapter}:${chapterRetryNonce}`
      : '';
  const isCurrentChapterReady =
    Boolean(chapterKey) && chapterState?.key === chapterKey;
  const chapterLoading = books.length > 0 && !isCurrentChapterReady;
  const chapterVerses = isCurrentChapterReady
    ? (chapterState?.verses ?? [])
    : [];
  const activeBibleError =
    bibleError ?? (isCurrentChapterReady ? (chapterState?.error ?? null) : null);

  useEffect(() => {
    if (!chapterKey) return;
    const controller = new AbortController();

    loadChapterVerses(
      bibleTranslation,
      bibleBookIndex,
      bibleChapter,
      controller.signal,
    )
      .then((verses) => {
        if (controller.signal.aborted) return;
        setChapterState({ key: chapterKey, verses, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setChapterState({
          key: chapterKey,
          verses: [],
          error:
            err instanceof Error
              ? err.message
              : 'Erro ao carregar capítulo desta tradução.',
        });
      });

    return () => {
      controller.abort();
    };
  }, [chapterKey, bibleTranslation, bibleBookIndex, bibleChapter]);

  const activeSermon = useMemo(
    () => sermons.find((s) => s.id === activeSermonId) ?? sermons[0],
    [sermons, activeSermonId],
  );

  const linkedVerseIds = useMemo(
    () => new Set(activeSermon.linkedVerses.map((v) => v.id)),
    [activeSermon.linkedVerses],
  );

  const handleUpdateSermon = useCallback(
    (sermonId: string, updater: (prev: Sermon) => Sermon) => {
      setSermons((prevList) =>
        prevList.map((s) => (s.id === sermonId ? updater(s) : s)),
      );
    },
    [],
  );

  const handleCreateSermonByType = (type: SermonType) => {
    const titleMap: Record<SermonType, string> = {
      expositivo: 'Novo Sermão Expositivo',
      tematico: 'Novo Sermão Temático',
      textual: 'Novo Sermão Textual',
    };
    const newSermon = createEmptySermon(titleMap[type], type);
    setSermons((prev) => [newSermon, ...prev]);
    setActiveSermonId(newSermon.id);
    setShowNewSermonModal(false);
    setMobileTab('editor');
    if (typeof window !== 'undefined' && window.innerWidth < 960) {
      setShowSidebar(false);
    }
  };

  const handleDeleteSermon = (id: string) => {
    setSermons((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((s) => s.id !== id);
      if (activeSermonId === id && next.length > 0) {
        setActiveSermonId(next[0].id);
      }
      return next;
    });
  };

  const handleToggleVerse = useCallback(
    (verse: BibleVerseLocation) => {
      const verseTranslation = verse.translation ?? bibleTranslation;
      const id = makeVerseId(
        verse.bookIndex,
        verse.chapter,
        verse.verse,
        verseTranslation,
      );
      const legacyId = makeLegacyVerseId(
        verse.bookIndex,
        verse.chapter,
        verse.verse,
      );

      handleUpdateSermon(activeSermon.id, (prev) => {
        const matchesTarget = (v: LinkedVerse) =>
          v.id === id || (verseTranslation === 'ACF' && v.id === legacyId);
        const exists = prev.linkedVerses.some(matchesTarget);
        const linkedVerses: LinkedVerse[] = exists
          ? prev.linkedVerses.filter((v) => !matchesTarget(v))
          : [
              ...prev.linkedVerses,
              {
                ...verse,
                translation: verseTranslation,
                id,
                addedAt: new Date().toISOString(),
              },
            ];
        return {
          ...prev,
          linkedVerses,
          updatedAt: new Date().toISOString(),
        };
      });
    },
    [activeSermon.id, bibleTranslation, handleUpdateSermon],
  );

  const handleInsertVerseIntoSermon = useCallback(
    (verse: BibleVerseLocation) => {
      const verseTranslation = verse.translation ?? bibleTranslation;
      const id = makeVerseId(
        verse.bookIndex,
        verse.chapter,
        verse.verse,
        verseTranslation,
      );
      const legacyId = makeLegacyVerseId(
        verse.bookIndex,
        verse.chapter,
        verse.verse,
      );

      handleUpdateSermon(activeSermon.id, (prev) => {
        const exists = prev.linkedVerses.some(
          (v) => v.id === id || (verseTranslation === 'ACF' && v.id === legacyId),
        );
        if (exists) return prev;
        return {
          ...prev,
          linkedVerses: [
            ...prev.linkedVerses,
            {
              ...verse,
              translation: verseTranslation,
              id,
              addedAt: new Date().toISOString(),
            },
          ],
          updatedAt: new Date().toISOString(),
        };
      });

      const quote = formatVerseQuote({ ...verse, translation: verseTranslation });
      setMobileTab('editor');
      requestAnimationFrame(() => {
        editorRef.current?.insertTextAtCursor(quote);
      });
    },
    [activeSermon.id, bibleTranslation, handleUpdateSermon],
  );

  const handleRemoveLinkedVerse = useCallback(
    (verseId: string) => {
      handleUpdateSermon(activeSermon.id, (prev) => ({
        ...prev,
        linkedVerses: prev.linkedVerses.filter((v) => v.id !== verseId),
        updatedAt: new Date().toISOString(),
      }));
    },
    [activeSermon.id, handleUpdateSermon],
  );

  const handleReorderLinkedVerse = useCallback(
    (verseId: string, direction: 'up' | 'down') => {
      handleUpdateSermon(activeSermon.id, (prev) => {
        const list = [...prev.linkedVerses];
        const idx = list.findIndex((v) => v.id === verseId);
        if (idx === -1) return prev;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= list.length) return prev;
        const [item] = list.splice(idx, 1);
        list.splice(targetIdx, 0, item);
        return {
          ...prev,
          linkedVerses: list,
          updatedAt: new Date().toISOString(),
        };
      });
    },
    [activeSermon.id, handleUpdateSermon],
  );

  const handleNavigateBible = useCallback(
    (bookIndex: number, chapter: number, highlight: number | null = null) => {
      setBibleBookIndex(bookIndex);
      setBibleChapter(chapter);
      setHighlightedVerse(highlight);
    },
    [],
  );

  const handleOpenVerseInBible = useCallback(
    (verse: LinkedVerse) => {
      if (verse.translation) {
        setBibleTranslation(verse.translation);
      }
      setBibleBookIndex(verse.bookIndex);
      setBibleChapter(verse.chapter);
      setHighlightedVerse(verse.verse);
      setShowBible(true);
      setMobileTab('bible');
    },
    [],
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className={`topbar-toggle ${showSidebar ? 'is-active' : ''}`}
            onClick={() => setShowSidebar((prev) => !prev)}
            title="Mostrar ou ocultar lista de sermões"
            aria-label="Alternar lista de sermões"
          >
            <PanelLeft size={17} />
            <span className="hide-sm">Sermões</span>
          </button>

          <div className="brand">
            <Feather size={17} className="brand-icon" />
            <span className="brand-name">UpperChamber</span>
          </div>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="topbar-toggle topbar-icon-only"
            onClick={() =>
              setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
            }
            title={
              theme === 'light'
                ? 'Mudar para modo escuro'
                : 'Mudar para modo claro'
            }
            aria-label={
              theme === 'light'
                ? 'Ativar modo escuro'
                : 'Ativar modo claro'
            }
          >
            {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          </button>

          <button
            type="button"
            className={`topbar-toggle hide-mobile ${showBible ? 'is-active' : ''}`}
            onClick={() => setShowBible((prev) => !prev)}
            title="Mostrar ou ocultar painel da Bíblia"
            aria-label="Alternar painel da Bíblia"
          >
            <BookOpen size={16} />
            <span>Bíblia</span>
            <PanelRight size={16} />
          </button>
        </div>
      </header>

      <div
        className={`workspace-grid ${showSidebar ? 'has-sidebar' : ''} ${showBible ? 'has-bible' : ''}`}
      >
        {showSidebar && (
          <>
            <div
              className="sidebar-backdrop"
              onClick={() => setShowSidebar(false)}
              aria-hidden="true"
            />
            <SermonListSidebar
              sermons={sermons}
              activeSermonId={activeSermon.id}
              onSelectSermon={(id) => {
                setActiveSermonId(id);
                setMobileTab('editor');
                if (typeof window !== 'undefined' && window.innerWidth < 960) {
                  setShowSidebar(false);
                }
              }}
              onCreateSermon={() => setShowNewSermonModal(true)}
              onDeleteSermon={handleDeleteSermon}
            />
          </>
        )}

        <div
          className={`pane-editor-wrap ${mobileTab === 'editor' ? 'is-mobile-visible' : 'is-mobile-hidden'}`}
        >
          <SermonEditor
            ref={editorRef}
            sermon={activeSermon}
            onUpdateSermon={handleUpdateSermon}
            onOpenVerseInBible={handleOpenVerseInBible}
            onRemoveLinkedVerse={handleRemoveLinkedVerse}
            onReorderLinkedVerse={handleReorderLinkedVerse}
          />
        </div>

        {showBible && (
          <div
            className={`pane-bible-wrap ${mobileTab === 'bible' ? 'is-mobile-visible' : 'is-mobile-hidden'}`}
          >
            <BiblePanel
              books={books}
              translation={bibleTranslation}
              chapterVerses={chapterVerses}
              isBooksLoading={bibleLoading}
              isChapterLoading={chapterLoading}
              loadError={activeBibleError}
              linkedVerseIds={linkedVerseIds}
              selectedBookIndex={bibleBookIndex}
              selectedChapter={bibleChapter}
              highlightedVerse={highlightedVerse}
              onChangeTranslation={setBibleTranslation}
              onRetryLoad={() => setChapterRetryNonce((n) => n + 1)}
              onNavigate={handleNavigateBible}
              onToggleVerse={handleToggleVerse}
              onInsertVerseIntoSermon={handleInsertVerseIntoSermon}
            />
          </div>
        )}
      </div>

      <nav className="mobile-bottom-nav" aria-label="Navegação mobile">
        <button
          type="button"
          className={`mobile-nav-btn ${mobileTab === 'editor' ? 'is-active' : ''}`}
          onClick={() => {
            setMobileTab('editor');
            setShowSidebar(false);
          }}
        >
          <Feather size={17} />
          <span>Sermão</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${mobileTab === 'bible' ? 'is-active' : ''}`}
          onClick={() => {
            setMobileTab('bible');
            setShowSidebar(false);
          }}
        >
          <BookOpen size={17} />
          <span>Bíblia</span>
        </button>
      </nav>

      <NewSermonModal
        isOpen={showNewSermonModal}
        onClose={() => setShowNewSermonModal(false)}
        onSelectType={handleCreateSermonByType}
      />
    </div>
  );
}

export default App;
