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
}

export type SermonType = 'expositivo' | 'tematico' | 'textual';

export type ThemeMode = 'light' | 'dark';

export interface LinkedVerse extends BibleVerseLocation {
  id: string; // `${bookIndex}:${chapter}:${verse}`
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
