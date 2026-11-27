import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  CornerDownLeft,
  Search,
  X,
} from 'lucide-react';
import {
  formatReference,
  makeVerseId,
  searchBible,
} from '../services/bible';
import type { BibleBook, BibleVerseLocation } from '../types/sermon';

interface BiblePanelProps {
  books: BibleBook[];
  isLoading: boolean;
  loadError: string | null;
  linkedVerseIds: Set<string>;
  selectedBookIndex: number;
  selectedChapter: number;
  highlightedVerse: number | null;
  onNavigate: (bookIndex: number, chapter: number, highlightVerse?: number | null) => void;
  onToggleVerse: (verse: BibleVerseLocation) => void;
  onInsertVerseIntoSermon: (verse: BibleVerseLocation) => void;
}

export function BiblePanel({
  books,
  isLoading,
  loadError,
  linkedVerseIds,
  selectedBookIndex,
  selectedChapter,
  highlightedVerse,
  onNavigate,
  onToggleVerse,
  onInsertVerseIntoSermon,
}: BiblePanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const verseListRef = useRef<HTMLDivElement | null>(null);

  const currentBook = books[selectedBookIndex];
  const chapterCount = currentBook?.chapters.length ?? 0;
  const chapterVerses = currentBook?.chapters[selectedChapter - 1] ?? [];

  const searchResults = useMemo(() => {
    if (!books.length || !searchQuery.trim()) return null;
    return searchBible(searchQuery, books, 60);
  }, [books, searchQuery]);

  useEffect(() => {
    if (!highlightedVerse || searchResults) return;
    const el = verseListRef.current?.querySelector(
      `[data-verse="${highlightedVerse}"]`,
    );
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedVerse, selectedBookIndex, selectedChapter, searchResults]);

  const handleBookChange = (newIndex: number) => {
    onNavigate(newIndex, 1, null);
  };

  const handlePrevChapter = () => {
    if (!books.length) return;
    if (selectedChapter > 1) {
      onNavigate(selectedBookIndex, selectedChapter - 1, null);
    } else if (selectedBookIndex > 0) {
      const prevBook = books[selectedBookIndex - 1];
      onNavigate(selectedBookIndex - 1, prevBook.chapters.length, null);
    }
  };

  const handleNextChapter = () => {
    if (!books.length) return;
    if (selectedChapter < chapterCount) {
      onNavigate(selectedBookIndex, selectedChapter + 1, null);
    } else if (selectedBookIndex < books.length - 1) {
      onNavigate(selectedBookIndex + 1, 1, null);
    }
  };

  const oldTestament = books.slice(0, 39);
  const newTestament = books.slice(39);

  return (
    <aside className="bible-panel" aria-label="Bíblia Sagrada">
      <div className="bible-header">
        <div className="bible-title-row">
          <div className="bible-title-group">
            <BookOpen size={17} className="bible-title-icon" />
            <div>
              <h2>Bíblia Sagrada</h2>
              <span className="bible-subtitle">Almeida Corrigida Fiel (ACF)</span>
            </div>
          </div>
        </div>

        <div className="search-input-wrap">
          <Search size={15} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder="Buscar palavra ou ref. (ex: João 3:16, Sl 23, graça)"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Pesquisar na Bíblia"
          />
          {searchQuery && (
            <button
              type="button"
              className="icon-clear-btn"
              onClick={() => setSearchQuery('')}
              aria-label="Limpar busca bíblica"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {!searchResults && books.length > 0 && (
          <div className="bible-nav-row">
            <select
              className="bible-select bible-book-select"
              value={selectedBookIndex}
              onChange={(e) => handleBookChange(Number(e.target.value))}
              aria-label="Selecionar livro"
            >
              <optgroup label="Antigo Testamento">
                {oldTestament.map((book, idx) => (
                  <option key={book.abbrev} value={idx}>
                    {book.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Novo Testamento">
                {newTestament.map((book, idx) => (
                  <option key={book.abbrev} value={39 + idx}>
                    {book.name}
                  </option>
                ))}
              </optgroup>
            </select>

            <div className="chapter-controls">
              <button
                type="button"
                className="icon-nav-btn"
                onClick={handlePrevChapter}
                disabled={selectedBookIndex === 0 && selectedChapter === 1}
                title="Capítulo anterior"
                aria-label="Capítulo anterior"
              >
                <ChevronLeft size={16} />
              </button>

              <select
                className="bible-select bible-chapter-select"
                value={selectedChapter}
                onChange={(e) => onNavigate(selectedBookIndex, Number(e.target.value), null)}
                aria-label="Selecionar capítulo"
              >
                {Array.from({ length: chapterCount }, (_, idx) => idx + 1).map(
                  (ch) => (
                    <option key={ch} value={ch}>
                      Cap. {ch}
                    </option>
                  ),
                )}
              </select>

              <button
                type="button"
                className="icon-nav-btn"
                onClick={handleNextChapter}
                disabled={
                  selectedBookIndex === books.length - 1 &&
                  selectedChapter === chapterCount
                }
                title="Próximo capítulo"
                aria-label="Próximo capítulo"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="bible-body" ref={verseListRef}>
        {isLoading ? (
          <div className="bible-status-box">Carregando texto bíblico...</div>
        ) : loadError ? (
          <div className="bible-status-box is-error">{loadError}</div>
        ) : searchResults ? (
          <div className="bible-search-results">
            <div className="search-meta-bar">
              <span>
                {searchResults.verses.length === 0
                  ? 'Nenhum versículo encontrado.'
                  : searchResults.matchedReference
                    ? `Referência: ${books[searchResults.matchedReference.bookIndex].name} ${searchResults.matchedReference.chapter}`
                    : `${searchResults.verses.length}${searchResults.verses.length === 60 ? '+' : ''} resultados encontrados`}
              </span>
              {searchResults.matchedReference && (
                <button
                  type="button"
                  className="btn-link-sm"
                  onClick={() => {
                    const ref = searchResults.matchedReference!;
                    setSearchQuery('');
                    onNavigate(ref.bookIndex, ref.chapter, ref.verseStart ?? null);
                  }}
                >
                  Abrir capítulo completo
                </button>
              )}
            </div>

            {searchResults.verses.map((v) => {
              const id = makeVerseId(v.bookIndex, v.chapter, v.verse);
              const isLinked = linkedVerseIds.has(id);

              return (
                <div
                  key={id}
                  className={`verse-card ${isLinked ? 'is-marked' : ''}`}
                >
                  <div className="verse-card-head">
                    <button
                      type="button"
                      className="verse-ref-jump"
                      onClick={() => {
                        setSearchQuery('');
                        onNavigate(v.bookIndex, v.chapter, v.verse);
                      }}
                      title="Abrir este capítulo na Bíblia"
                    >
                      {v.reference}
                    </button>
                    <div className="verse-card-actions">
                      <button
                        type="button"
                        className={`verse-action-pill ${isLinked ? 'is-active' : ''}`}
                        onClick={() => onToggleVerse(v)}
                        title={
                          isLinked
                            ? 'Desmarcar do sermão'
                            : 'Marcar para aparecer no sermão'
                        }
                      >
                        {isLinked ? (
                          <>
                            <BookmarkCheck size={13} />
                            No sermão
                          </>
                        ) : (
                          <>
                            <Bookmark size={13} />
                            Marcar
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        className="verse-action-pill"
                        onClick={() => onInsertVerseIntoSermon(v)}
                        title="Citar no texto do sermão e marcar"
                      >
                        <CornerDownLeft size={13} />
                        Citar
                      </button>
                    </div>
                  </div>
                  <p className="verse-text">{v.text}</p>
                </div>
              );
            })}
          </div>
        ) : currentBook ? (
          <div className="bible-chapter-view">
            <div className="chapter-heading">
              <h3>
                {currentBook.name} {selectedChapter}
              </h3>
              <span className="chapter-hint">
                Clique em “Marcar” para vincular ao sermão
              </span>
            </div>

            <div className="chapter-verses">
              {chapterVerses.map((text, idx) => {
                const verseNum = idx + 1;
                const id = makeVerseId(selectedBookIndex, selectedChapter, verseNum);
                const isLinked = linkedVerseIds.has(id);
                const isHighlighted = highlightedVerse === verseNum;
                const location: BibleVerseLocation = {
                  bookIndex: selectedBookIndex,
                  bookName: currentBook.name,
                  abbrev: currentBook.abbrev,
                  chapter: selectedChapter,
                  verse: verseNum,
                  text,
                  reference: formatReference(
                    currentBook.name,
                    selectedChapter,
                    verseNum,
                  ),
                };

                return (
                  <div
                    key={id}
                    data-verse={verseNum}
                    className={`chapter-verse-row ${isLinked ? 'is-marked' : ''} ${isHighlighted ? 'is-highlighted' : ''}`}
                  >
                    <span className="verse-number">{verseNum}</span>
                    <p className="verse-text">{text}</p>
                    <div className="verse-row-actions">
                      <button
                        type="button"
                        className={`verse-icon-btn ${isLinked ? 'is-active' : ''}`}
                        onClick={() => onToggleVerse(location)}
                        title={
                          isLinked
                            ? 'Remover dos versículos do sermão'
                            : 'Marcar versículo para este sermão'
                        }
                        aria-label={
                          isLinked
                            ? `Desmarcar ${location.reference}`
                            : `Marcar ${location.reference}`
                        }
                      >
                        {isLinked ? (
                          <BookmarkCheck size={15} />
                        ) : (
                          <Bookmark size={15} />
                        )}
                      </button>
                      <button
                        type="button"
                        className="verse-icon-btn"
                        onClick={() => onInsertVerseIntoSermon(location)}
                        title="Citar no texto do sermão"
                        aria-label={`Citar ${location.reference} no sermão`}
                      >
                        <CornerDownLeft size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
