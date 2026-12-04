export type BibleTranslationId =
  | 'ACF'
  | 'NVI'
  | 'ARA'
  | 'NAA'
  | 'NVT'
  | 'NTLH'
  | 'ALM21'
  | 'ARC09'
  | 'KJA';

export interface BibleTranslationInfo {
  id: BibleTranslationId;
  label: string;
  fullName: string;
  source: 'local' | 'json-cdn' | 'bolls-api';
}

export interface BibleBook {
  abbrev: string;
  name: string;
  chapters: string[][];
}

export interface BibleVerseLocation {
  bookIndex: number;
  bookName: string;
  abbrev: string;
  chapter: number; // 1-based
  verse: number; // 1-based
  text: string;
  reference: string;
  translation?: BibleTranslationId;
}

export type SermonType = 'expositivo' | 'tematico' | 'textual';

export type ThemeMode = 'light' | 'dark';

export interface ChapterVerse {
  verse: number;
  text: string;
}

export interface LinkedVerse extends BibleVerseLocation {
  id: string; // `${translation}:${bookIndex}:${chapter}:${verse}` (or legacy `${bookIndex}:${chapter}:${verse}`)
  addedAt: string;
}

export interface Sermon {
  id: string;
  type?: SermonType;
  title: string;
  theme: string;
  content: string;
  linkedVerses: LinkedVerse[];
  createdAt: string;
  updatedAt: string;
}

export interface BibleSearchResult {
  matchedReference: {
    bookIndex: number;
    chapter: number;
    verseStart?: number;
    verseEnd?: number;
  } | null;
  verses: BibleVerseLocation[];
}
