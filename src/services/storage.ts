import type {
  BibleTranslationId,
  Sermon,
  SermonType,
  ThemeMode,
} from '../types/sermon';

const SERMONS_KEY = 'pregacao.sermons.v1';
const ACTIVE_SERMON_KEY = 'pregacao.activeSermonId.v1';
const THEME_KEY = 'pregacao.theme.v1';
const TRANSLATION_KEY = 'pregacao.translation.v1';

const VALID_TRANSLATIONS: ReadonlySet<string> = new Set<BibleTranslationId>([
  'ACF',
  'NVI',
  'ARA',
  'NAA',
  'NVT',
  'NTLH',
  'ALM21',
  'ARC09',
  'KJA',
]);

export function createEmptySermon(
  title = 'Novo Sermão',
  type?: SermonType,
): Sermon {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    type,
    title,
    theme: '',
    content: '',
    linkedVerses: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function loadTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage access errors
  }
}

export function loadBibleTranslation(): BibleTranslationId {
  try {
    const saved = localStorage.getItem(TRANSLATION_KEY);
    if (saved && VALID_TRANSLATIONS.has(saved)) {
      return saved as BibleTranslationId;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'ACF';
}

export function saveBibleTranslation(translation: BibleTranslationId): void {
  try {
    localStorage.setItem(TRANSLATION_KEY, translation);
  } catch {
    // Ignore storage access errors
  }
}

export function loadSermons(): Sermon[] {
  try {
    const raw = localStorage.getItem(SERMONS_KEY);
    if (!raw) {
      const initial = createEmptySermon('Meu Primeiro Sermão');
      return [initial];
    }
    const parsed = JSON.parse(raw) as Sermon[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createEmptySermon('Meu Primeiro Sermão')];
    }
    return parsed;
  } catch {
    return [createEmptySermon('Meu Primeiro Sermão')];
  }
}

export function saveSermons(sermons: Sermon[]): void {
  try {
    localStorage.setItem(SERMONS_KEY, JSON.stringify(sermons));
  } catch (err) {
    console.error('Erro ao salvar sermões no armazenamento local:', err);
  }
}

export function loadActiveSermonId(sermons: Sermon[]): string {
  try {
    const savedId = localStorage.getItem(ACTIVE_SERMON_KEY);
    if (savedId && sermons.some((s) => s.id === savedId)) {
      return savedId;
    }
  } catch {
    // Ignore storage access errors and fall back to the first sermon
  }
  return sermons[0].id;
}

export function saveActiveSermonId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_SERMON_KEY, id);
  } catch {
    // Ignore storage access errors
  }
}
