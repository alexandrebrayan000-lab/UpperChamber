import type { BibleTranslationId, SermonType, ThemeMode } from './sermon';

export interface ProfileRow {
  id: string;
  display_name: string | null;
  preferred_theme: ThemeMode;
  preferred_translation: BibleTranslationId;
  created_at: string;
  updated_at: string;
}

export interface SermonRow {
  id: string;
  user_id: string;
  type: SermonType | null;
  title: string;
  theme: string;
  content: string;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SermonVerseRow {
  id: string;
  sermon_id: string;
  user_id: string;
  position: number;
  translation: BibleTranslationId;
  book_index: number;
  book_name: string;
  abbrev: string;
  chapter: number;
  verse: number;
  verse_text: string;
  reference: string;
  added_at: string;
}

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: {
          id: string;
          display_name?: string | null;
          preferred_theme?: ThemeMode;
          preferred_translation?: BibleTranslationId;
        };
        Update: {
          display_name?: string | null;
          preferred_theme?: ThemeMode;
          preferred_translation?: BibleTranslationId;
        };
        Relationships: [];
      };
      sermons: {
        Row: SermonRow;
        Insert: {
          id?: string;
          user_id: string;
          type?: SermonType | null;
          title?: string;
          theme?: string;
          content?: string;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          type?: SermonType | null;
          title?: string;
          theme?: string;
          content?: string;
          deleted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      sermon_verses: {
        Row: SermonVerseRow;
        Insert: {
          id?: string;
          sermon_id: string;
          user_id: string;
          position: number;
          translation: BibleTranslationId;
          book_index: number;
          book_name: string;
          abbrev: string;
          chapter: number;
          verse: number;
          verse_text: string;
          reference: string;
          added_at?: string;
        };
        Update: {
          position?: number;
          translation?: BibleTranslationId;
          verse_text?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
