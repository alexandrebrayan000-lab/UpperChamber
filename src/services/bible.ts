import type {
  BibleBook,
  BibleSearchResult,
  BibleVerseLocation,
} from '../types/sermon';

interface IndexedVerse extends BibleVerseLocation {
  normalizedText: string;
}

let cachedBooks: BibleBook[] | null = null;
let cachedIndex: IndexedVerse[] | null = null;
let loadPromise: Promise<BibleBook[]> | null = null;

/** Normalizes Portuguese text by removing diacritics and lowercasing. */
export function normalizeText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function makeVerseId(
  bookIndex: number,
  chapter: number,
  verse: number,
): string {
  return `${bookIndex}:${chapter}:${verse}`;
}

export function formatReference(
  bookName: string,
  chapter: number,
  verse: number,
): string {
  return `${bookName} ${chapter}:${verse}`;
}

/** Loads the local Portuguese ACF Bible JSON and builds a fast search index. */
export async function loadBible(): Promise<BibleBook[]> {
  if (cachedBooks) return cachedBooks;
  if (loadPromise) return loadPromise;

  loadPromise = fetch('/data/biblia-acf.json')
    .then((res) => {
      if (!res.ok) {
        throw new Error(`Falha ao carregar a Bíblia (${res.status})`);
      }
      return res.json() as Promise<BibleBook[]>;
    })
    .then((books) => {
      cachedBooks = books;
      const index: IndexedVerse[] = [];
      books.forEach((book, bookIndex) => {
        book.chapters.forEach((verses, chIdx) => {
          const chapter = chIdx + 1;
          verses.forEach((text, vIdx) => {
            const verse = vIdx + 1;
            index.push({
              bookIndex,
              bookName: book.name,
              abbrev: book.abbrev,
              chapter,
              verse,
              text,
              reference: formatReference(book.name, chapter, verse),
              normalizedText: normalizeText(text),
            });
          });
        });
      });
      cachedIndex = index;
      return books;
    })
    .catch((err) => {
      loadPromise = null;
      throw err;
    });

  return loadPromise;
}

/** Resolves a book query like "jo", "joao", "1co", "1 corintios" to a book index. */
function findBookIndex(rawBookQuery: string, books: BibleBook[]): number {
  const q = normalizeText(rawBookQuery).replace(/\s+/g, ' ');
  if (!q) return -1;

  // 1. Exact abbrev or name match
  const exactIdx = books.findIndex(
    (b) => normalizeText(b.abbrev) === q || normalizeText(b.name) === q,
  );
  if (exactIdx !== -1) return exactIdx;

  // 2. Prefix match (skipping leading space differences like "1co" vs "1 co")
  const compactQ = q.replace(/\s+/g, '');
  const prefixIdx = books.findIndex((b) => {
    const normName = normalizeText(b.name);
    const compactName = normName.replace(/\s+/g, '');
    const normAbbrev = normalizeText(b.abbrev);
    return (
      normName.startsWith(q) ||
      compactName.startsWith(compactQ) ||
      normAbbrev.startsWith(compactQ)
    );
  });
  return prefixIdx;
}

/**
 * Parses common Portuguese Bible references such as:
 * "João 3:16", "jo 3 16", "Sl 23", "1Co 13:4-7", "gn 1.1"
 */
export function parseBibleReference(
  query: string,
  books: BibleBook[],
): BibleSearchResult['matchedReference'] {
  const cleaned = query.trim();
  if (!cleaned) return null;

  const match = cleaned.match(
    /^([1-3]?\s*[A-Za-zÀ-ÿ]+(?:\s+[A-Za-zÀ-ÿ]+)*)\s+(\d+)(?:[:.,\s]+(\d+)(?:\s*-\s*(\d+))?)?$/,
  );
  if (!match) return null;

  const [, rawBook, rawChapter, rawVerseStart, rawVerseEnd] = match;
  const bookIndex = findBookIndex(rawBook, books);
  if (bookIndex === -1) return null;

  const book = books[bookIndex];
  const chapter = Number(rawChapter);
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > book.chapters.length) {
    return null;
  }

  const chapterVerses = book.chapters[chapter - 1];
  let verseStart: number | undefined;
  let verseEnd: number | undefined;

  if (rawVerseStart) {
    const parsedStart = Number(rawVerseStart);
    if (parsedStart >= 1 && parsedStart <= chapterVerses.length) {
      verseStart = parsedStart;
      if (rawVerseEnd) {
        const parsedEnd = Number(rawVerseEnd);
        if (parsedEnd >= parsedStart) {
          verseEnd = Math.min(parsedEnd, chapterVerses.length);
        }
      }
    }
  }

  return {
    bookIndex,
    chapter,
    verseStart,
    verseEnd,
  };
}

export function searchBible(
  query: string,
  books: BibleBook[],
  limit = 60,
): BibleSearchResult {
  const trimmed = query.trim();
  if (!trimmed) {
    return { matchedReference: null, verses: [] };
  }

  const matchedReference = parseBibleReference(trimmed, books);
  if (matchedReference) {
    const book = books[matchedReference.bookIndex];
    const chapterArr = book.chapters[matchedReference.chapter - 1];
    const start = matchedReference.verseStart ?? 1;
    const end = matchedReference.verseEnd ?? (matchedReference.verseStart ? start : chapterArr.length);

    const verses: BibleVerseLocation[] = [];
    for (let v = start; v <= end; v++) {
      verses.push({
        bookIndex: matchedReference.bookIndex,
        bookName: book.name,
        abbrev: book.abbrev,
        chapter: matchedReference.chapter,
        verse: v,
        text: chapterArr[v - 1],
        reference: formatReference(book.name, matchedReference.chapter, v),
      });
    }
    return { matchedReference, verses };
  }

  const normQuery = normalizeText(trimmed);
  if (normQuery.length < 2 || !cachedIndex) {
    return { matchedReference: null, verses: [] };
  }

  const terms = normQuery.split(/\s+/).filter(Boolean);
  const results: BibleVerseLocation[] = [];

  for (let i = 0; i < cachedIndex.length; i++) {
    const item = cachedIndex[i];
    let allMatch = true;
    for (let t = 0; t < terms.length; t++) {
      if (!item.normalizedText.includes(terms[t])) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) {
      results.push({
        bookIndex: item.bookIndex,
        bookName: item.bookName,
        abbrev: item.abbrev,
        chapter: item.chapter,
        verse: item.verse,
        text: item.text,
        reference: item.reference,
      });
      if (results.length >= limit) break;
    }
  }

  return { matchedReference: null, verses: results };
}
