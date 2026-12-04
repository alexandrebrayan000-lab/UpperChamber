import type {
  BibleBook,
  BibleSearchResult,
  BibleTranslationId,
  BibleTranslationInfo,
  BibleVerseLocation,
  ChapterVerse,
} from '../types/sermon';

export const BIBLE_TRANSLATIONS: BibleTranslationInfo[] = [
  {
    id: 'ACF',
    label: 'ACF',
    fullName: 'Almeida Corrigida Fiel (Offline)',
    source: 'local',
  },
  {
    id: 'NVI',
    label: 'NVI',
    fullName: 'Nova Versão Internacional',
    source: 'json-cdn',
  },
  {
    id: 'ARA',
    label: 'ARA',
    fullName: 'Almeida Revista e Atualizada',
    source: 'bolls-api',
  },
  {
    id: 'NAA',
    label: 'NAA',
    fullName: 'Nova Almeida Atualizada',
    source: 'bolls-api',
  },
  {
    id: 'NVT',
    label: 'NVT',
    fullName: 'Nova Versão Transformadora',
    source: 'bolls-api',
  },
  {
    id: 'NTLH',
    label: 'NTLH',
    fullName: 'Nova Tradução na Linguagem de Hoje',
    source: 'bolls-api',
  },
  {
    id: 'ALM21',
    label: 'ALM21',
    fullName: 'Almeida Século 21',
    source: 'bolls-api',
  },
  {
    id: 'ARC09',
    label: 'ARC',
    fullName: 'Almeida Revista e Corrigida',
    source: 'bolls-api',
  },
  {
    id: 'KJA',
    label: 'KJA',
    fullName: 'King James Atualizada',
    source: 'bolls-api',
  },
];

const TRANSLATION_MAP: Record<BibleTranslationId, BibleTranslationInfo> =
  Object.fromEntries(
    BIBLE_TRANSLATIONS.map((item) => [item.id, item]),
  ) as Record<BibleTranslationId, BibleTranslationInfo>;

const BOLLS_BASE_URL = 'https://bolls.life';
const NVI_JSON_URL =
  'https://raw.githubusercontent.com/thiagobodruk/biblia/master/json/nvi.json';

interface IndexedVerse extends BibleVerseLocation {
  normalizedText: string;
}

interface FullBibleCache {
  books: BibleBook[];
  index: IndexedVerse[];
}

interface BollsChapterVerse {
  pk?: number;
  verse: number;
  text: string;
}

interface BollsSearchHit {
  book: number;
  chapter: number;
  verse: number;
  text: string;
}

interface BollsSearchResponse {
  results?: BollsSearchHit[];
  total?: number;
}

let acfBooks: BibleBook[] | null = null;
let acfLoadPromise: Promise<BibleBook[]> | null = null;

const fullBibleCaches = new Map<BibleTranslationId, FullBibleCache>();
const fullBiblePromises = new Map<BibleTranslationId, Promise<FullBibleCache>>();

const chapterCache = new Map<string, ChapterVerse[]>();
const chapterPromises = new Map<string, Promise<ChapterVerse[]>>();

export function getTranslationInfo(
  translation: BibleTranslationId,
): BibleTranslationInfo {
  return TRANSLATION_MAP[translation] ?? TRANSLATION_MAP.ACF;
}

/** Normalizes Portuguese text by removing diacritics and lowercasing. */
export function normalizeText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function makeLegacyVerseId(
  bookIndex: number,
  chapter: number,
  verse: number,
): string {
  return `${bookIndex}:${chapter}:${verse}`;
}

export function makeVerseId(
  bookIndex: number,
  chapter: number,
  verse: number,
  translation: BibleTranslationId = 'ACF',
): string {
  return `${translation}:${bookIndex}:${chapter}:${verse}`;
}

export function isVerseLinkedInSet(
  linkedVerseIds: ReadonlySet<string>,
  bookIndex: number,
  chapter: number,
  verse: number,
  translation: BibleTranslationId,
): boolean {
  if (linkedVerseIds.has(makeVerseId(bookIndex, chapter, verse, translation))) {
    return true;
  }
  if (translation === 'ACF') {
    return linkedVerseIds.has(makeLegacyVerseId(bookIndex, chapter, verse));
  }
  return false;
}

export function formatReference(
  bookName: string,
  chapter: number,
  verse: number,
): string {
  return `${bookName} ${chapter}:${verse}`;
}

export function formatVerseQuote(verse: BibleVerseLocation): string {
  const translationLabel = verse.translation
    ? getTranslationInfo(verse.translation).label
    : 'ACF';
  return `“${verse.text}” (${verse.reference} · ${translationLabel})`;
}

/** Strips HTML tags, footnotes, and Strong markers returned by external Bible APIs. */
export function cleanApiVerseText(raw: string): string {
  return raw
    .replace(/<(sup|s)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildSearchIndex(
  books: BibleBook[],
  canonicalBooks: BibleBook[],
  translation: BibleTranslationId,
): IndexedVerse[] {
  const index: IndexedVerse[] = [];
  books.forEach((book, bookIndex) => {
    const metaBook = canonicalBooks[bookIndex] ?? book;
    book.chapters.forEach((verses, chIdx) => {
      const chapter = chIdx + 1;
      verses.forEach((text, vIdx) => {
        const verse = vIdx + 1;
        index.push({
          bookIndex,
          bookName: metaBook.name,
          abbrev: metaBook.abbrev,
          chapter,
          verse,
          text,
          reference: formatReference(metaBook.name, chapter, verse),
          translation,
          normalizedText: normalizeText(text),
        });
      });
    });
  });
  return index;
}

/** Loads the local Portuguese ACF Bible JSON used both offline and as canonical book metadata. */
export async function loadBible(): Promise<BibleBook[]> {
  if (acfBooks) return acfBooks;
  if (acfLoadPromise) return acfLoadPromise;

  acfLoadPromise = fetch('/data/biblia-acf.json')
    .then((res) => {
      if (!res.ok) {
        throw new Error(`Falha ao carregar a Bíblia (${res.status})`);
      }
      return res.json() as Promise<BibleBook[]>;
    })
    .then((books) => {
      acfBooks = books;
      fullBibleCaches.set('ACF', {
        books,
        index: buildSearchIndex(books, books, 'ACF'),
      });
      return books;
    })
    .catch((err) => {
      acfLoadPromise = null;
      throw err;
    });

  return acfLoadPromise;
}

async function loadFullJsonBible(
  translation: BibleTranslationId,
  url: string,
): Promise<FullBibleCache> {
  const existing = fullBibleCaches.get(translation);
  if (existing) return existing;

  const inflight = fullBiblePromises.get(translation);
  if (inflight) return inflight;

  const promise = (async () => {
    const canonicalBooks = await loadBible();
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(
        `Não foi possível carregar a tradução ${translation} (${res.status}).`,
      );
    }
    const books = (await res.json()) as BibleBook[];
    const cache: FullBibleCache = {
      books,
      index: buildSearchIndex(books, canonicalBooks, translation),
    };
    fullBibleCaches.set(translation, cache);
    return cache;
  })().finally(() => {
    fullBiblePromises.delete(translation);
  });

  fullBiblePromises.set(translation, promise);
  return promise;
}

/** Loads the verses of a single chapter for any supported translation. */
export async function loadChapterVerses(
  translation: BibleTranslationId,
  bookIndex: number,
  chapter: number,
  signal?: AbortSignal,
): Promise<ChapterVerse[]> {
  if (translation === 'ACF') {
    const books = await loadBible();
    const verses = books[bookIndex]?.chapters[chapter - 1] ?? [];
    return verses.map((text, idx) => ({ verse: idx + 1, text }));
  }

  if (translation === 'NVI') {
    const cache = await loadFullJsonBible('NVI', NVI_JSON_URL);
    const verses = cache.books[bookIndex]?.chapters[chapter - 1] ?? [];
    return verses.map((text, idx) => ({ verse: idx + 1, text }));
  }

  const key = `${translation}:${bookIndex}:${chapter}`;
  const cached = chapterCache.get(key);
  if (cached) return cached;

  const inflight = chapterPromises.get(key);
  if (inflight) return inflight;

  const bookNumber = bookIndex + 1;
  const url = `${BOLLS_BASE_URL}/get-text/${encodeURIComponent(translation)}/${bookNumber}/${chapter}/`;

  const promise = fetch(url, { signal })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(
          `Erro na API bíblica ao carregar ${translation} (${res.status}).`,
        );
      }
      const rows = (await res.json()) as BollsChapterVerse[];
      const cleaned = rows
        .map((row) => ({
          verse: row.verse,
          text: cleanApiVerseText(row.text ?? ''),
        }))
        .filter((row) => row.verse > 0 && row.text.length > 0)
        .sort((a, b) => a.verse - b.verse);

      chapterCache.set(key, cleaned);
      return cleaned;
    })
    .finally(() => {
      chapterPromises.delete(key);
    });

  chapterPromises.set(key, promise);
  return promise;
}

/** Resolves a book query like "jo", "joao", "1co", "1 corintios" to a book index. */
function findBookIndex(rawBookQuery: string, books: BibleBook[]): number {
  const q = normalizeText(rawBookQuery).replace(/\s+/g, ' ');
  if (!q) return -1;

  const exactIdx = books.findIndex(
    (b) => normalizeText(b.abbrev) === q || normalizeText(b.name) === q,
  );
  if (exactIdx !== -1) return exactIdx;

  const compactQ = q.replace(/\s+/g, '');
  return books.findIndex((b) => {
    const normName = normalizeText(b.name);
    const compactName = normName.replace(/\s+/g, '');
    const normAbbrev = normalizeText(b.abbrev);
    return (
      normName.startsWith(q) ||
      compactName.startsWith(compactQ) ||
      normAbbrev.startsWith(compactQ)
    );
  });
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

function searchLocalIndex(
  query: string,
  index: IndexedVerse[],
  limit: number,
): BibleVerseLocation[] {
  const normQuery = normalizeText(query);
  if (normQuery.length < 2) return [];

  const terms = normQuery.split(/\s+/).filter(Boolean);
  const results: BibleVerseLocation[] = [];

  for (let i = 0; i < index.length; i++) {
    const item = index[i];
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
        translation: item.translation,
      });
      if (results.length >= limit) break;
    }
  }

  return results;
}

async function fetchBollsSearch(
  translation: BibleTranslationId,
  query: string,
  limit: number,
  matchWhole: boolean,
  signal?: AbortSignal,
): Promise<BollsSearchHit[]> {
  const params = new URLSearchParams({
    search: query,
    limit: String(limit),
    page: '1',
  });
  if (matchWhole) {
    params.set('match_whole', 'true');
  }
  const url = `${BOLLS_BASE_URL}/v2/find/${encodeURIComponent(translation)}?${params.toString()}`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Erro ao pesquisar em ${translation} (${res.status}).`);
  }
  const data = (await res.json()) as BollsSearchResponse;
  return Array.isArray(data.results) ? data.results : [];
}

/** Searches references or keywords in the selected Bible translation. */
export async function searchBibleInTranslation(
  query: string,
  books: BibleBook[],
  translation: BibleTranslationId,
  limit = 60,
  signal?: AbortSignal,
): Promise<BibleSearchResult> {
  const trimmed = query.trim();
  if (!trimmed || books.length === 0) {
    return { matchedReference: null, verses: [] };
  }

  const matchedReference = parseBibleReference(trimmed, books);
  if (matchedReference) {
    const book = books[matchedReference.bookIndex];
    const chapterVerses = await loadChapterVerses(
      translation,
      matchedReference.bookIndex,
      matchedReference.chapter,
      signal,
    );

    const start = matchedReference.verseStart ?? 1;
    const end =
      matchedReference.verseEnd ??
      (matchedReference.verseStart ? start : Number.MAX_SAFE_INTEGER);

    const verses: BibleVerseLocation[] = chapterVerses
      .filter((v) => v.verse >= start && v.verse <= end)
      .map((v) => ({
        bookIndex: matchedReference.bookIndex,
        bookName: book.name,
        abbrev: book.abbrev,
        chapter: matchedReference.chapter,
        verse: v.verse,
        text: v.text,
        reference: formatReference(book.name, matchedReference.chapter, v.verse),
        translation,
      }));

    return { matchedReference, verses };
  }

  if (normalizeText(trimmed).length < 2) {
    return { matchedReference: null, verses: [] };
  }

  if (translation === 'ACF') {
    await loadBible();
    const cache = fullBibleCaches.get('ACF');
    return {
      matchedReference: null,
      verses: cache ? searchLocalIndex(trimmed, cache.index, limit) : [],
    };
  }

  if (translation === 'NVI') {
    const cache = await loadFullJsonBible('NVI', NVI_JSON_URL);
    return {
      matchedReference: null,
      verses: searchLocalIndex(trimmed, cache.index, limit),
    };
  }

  let hits = await fetchBollsSearch(translation, trimmed, limit, false, signal);
  if (hits.length === 0) {
    hits = await fetchBollsSearch(translation, trimmed, limit, true, signal);
  }

  const verses: BibleVerseLocation[] = [];
  for (const hit of hits) {
    const bookIndex = hit.book - 1;
    const book = books[bookIndex];
    if (!book) continue;
    const cleanText = cleanApiVerseText(hit.text ?? '');
    if (!cleanText) continue;

    verses.push({
      bookIndex,
      bookName: book.name,
      abbrev: book.abbrev,
      chapter: hit.chapter,
      verse: hit.verse,
      text: cleanText,
      reference: formatReference(book.name, hit.chapter, hit.verse),
      translation,
    });
    if (verses.length >= limit) break;
  }

  return { matchedReference: null, verses };
}
