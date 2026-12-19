import { supabase } from '../lib/supabase';
import { makeVerseId } from './bible';
import { createEmptySermon } from './storage';
import type { ProfileRow, SermonRow, SermonVerseRow } from '../types/database';
import type {
  BibleTranslationId,
  LinkedVerse,
  Sermon,
  ThemeMode,
} from '../types/sermon';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function ensureUuid(id: string): string {
  return UUID_REGEX.test(id) ? id : crypto.randomUUID();
}

export function isMeaningfulSermon(sermon: Sermon): boolean {
  const title = sermon.title.trim();
  const hasCustomTitle = title.length > 0 && title !== 'Meu Primeiro Sermão';
  return Boolean(
    hasCustomTitle ||
      sermon.theme.trim() ||
      sermon.content.trim() ||
      sermon.linkedVerses.length > 0,
  );
}

function mapVerseRowToLinkedVerse(row: SermonVerseRow): LinkedVerse {
  const translation: BibleTranslationId = row.translation ?? 'ACF';
  return {
    id: makeVerseId(row.book_index, row.chapter, row.verse, translation),
    bookIndex: row.book_index,
    bookName: row.book_name,
    abbrev: row.abbrev,
    chapter: row.chapter,
    verse: row.verse,
    text: row.verse_text,
    reference: row.reference,
    translation,
    addedAt: row.added_at,
  };
}

function mapRowsToSermons(
  sermonRows: SermonRow[],
  verseRows: SermonVerseRow[],
): Sermon[] {
  const versesBySermon = new Map<string, LinkedVerse[]>();
  for (const vRow of verseRows) {
    const list = versesBySermon.get(vRow.sermon_id) ?? [];
    list.push(mapVerseRowToLinkedVerse(vRow));
    versesBySermon.set(vRow.sermon_id, list);
  }

  return sermonRows.map((row) => ({
    id: row.id,
    type: row.type ?? undefined,
    title: row.title,
    theme: row.theme,
    content: row.content,
    linkedVerses: versesBySermon.get(row.id) ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export interface HydratedCloudState {
  profile: ProfileRow | null;
  sermons: Sermon[];
  migratedCount: number;
}

export async function syncSermonToCloud(
  userId: string,
  sermon: Sermon,
): Promise<void> {
  if (!supabase) return;

  const sermonId = ensureUuid(sermon.id);

  const { error: sermonError } = await supabase.from('sermons').upsert(
    {
      id: sermonId,
      user_id: userId,
      type: sermon.type ?? null,
      title: sermon.title,
      theme: sermon.theme,
      content: sermon.content,
      deleted_at: null,
      created_at: sermon.createdAt,
      updated_at: sermon.updatedAt,
    },
    { onConflict: 'id' },
  );

  if (sermonError) {
    throw new Error(`Erro ao salvar sermão: ${sermonError.message}`);
  }

  const versePayloads = sermon.linkedVerses.map((v, index) => ({
    sermon_id: sermonId,
    user_id: userId,
    position: index,
    translation: v.translation ?? 'ACF',
    book_index: v.bookIndex,
    book_name: v.bookName,
    abbrev: v.abbrev,
    chapter: v.chapter,
    verse: v.verse,
    verse_text: v.text,
    reference: v.reference,
    added_at: v.addedAt,
  }));

  if (versePayloads.length > 0) {
    const { error: upsertVersesError } = await supabase
      .from('sermon_verses')
      .upsert(versePayloads, {
        onConflict: 'sermon_id,translation,book_index,chapter,verse',
      });

    if (upsertVersesError) {
      throw new Error(
        `Erro ao salvar versículos: ${upsertVersesError.message}`,
      );
    }
  }

  const { data: existingRows, error: fetchExistingError } = await supabase
    .from('sermon_verses')
    .select('id, translation, book_index, chapter, verse')
    .eq('sermon_id', sermonId)
    .eq('user_id', userId);

  if (fetchExistingError) {
    throw new Error(
      `Erro ao sincronizar versículos: ${fetchExistingError.message}`,
    );
  }

  const desiredKeys = new Set(
    versePayloads.map(
      (v) => `${v.translation}:${v.book_index}:${v.chapter}:${v.verse}`,
    ),
  );
  const staleIds = (existingRows ?? [])
    .filter(
      (row) =>
        !desiredKeys.has(
          `${row.translation}:${row.book_index}:${row.chapter}:${row.verse}`,
        ),
    )
    .map((row) => row.id);

  if (staleIds.length > 0) {
    const { error: deleteError } = await supabase
      .from('sermon_verses')
      .delete()
      .in('id', staleIds)
      .eq('user_id', userId);

    if (deleteError) {
      throw new Error(
        `Erro ao remover versículos antigos: ${deleteError.message}`,
      );
    }
  }
}

export async function softDeleteSermonInCloud(
  userId: string,
  sermonId: string,
): Promise<void> {
  if (!supabase || !UUID_REGEX.test(sermonId)) return;

  const { error } = await supabase
    .from('sermons')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', sermonId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(`Erro ao excluir sermão na nuvem: ${error.message}`);
  }
}

export async function updateProfilePreferences(
  userId: string,
  prefs: {
    preferred_theme?: ThemeMode;
    preferred_translation?: BibleTranslationId;
  },
): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase
    .from('profiles')
    .upsert({ id: userId, ...prefs }, { onConflict: 'id' });

  if (error) {
    throw new Error(`Erro ao salvar preferências: ${error.message}`);
  }
}

export async function hydrateAndMigrateUserData(
  userId: string,
  localSermons: Sermon[],
  localPrefs: {
    theme: ThemeMode;
    translation: BibleTranslationId;
  },
): Promise<HydratedCloudState> {
  if (!supabase) {
    return { profile: null, sermons: localSermons, migratedCount: 0 };
  }

  const [{ data: profileData, error: profileErr }, { data: sermonData, error: sermonErr }, { data: verseData, error: verseErr }] =
    await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase
        .from('sermons')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('updated_at', { ascending: false }),
      supabase
        .from('sermon_verses')
        .select('*')
        .eq('user_id', userId)
        .order('position', { ascending: true }),
    ]);

  if (profileErr) {
    throw new Error(`Erro ao carregar perfil: ${profileErr.message}`);
  }
  if (sermonErr) {
    throw new Error(`Erro ao carregar sermões: ${sermonErr.message}`);
  }
  if (verseErr) {
    throw new Error(`Erro ao carregar versículos: ${verseErr.message}`);
  }

  let profile = profileData;
  if (!profile) {
    const { data: createdProfile, error: upsertProfileErr } = await supabase
      .from('profiles')
      .upsert(
        {
          id: userId,
          preferred_theme: localPrefs.theme,
          preferred_translation: localPrefs.translation,
        },
        { onConflict: 'id' },
      )
      .select('*')
      .single();

    if (upsertProfileErr) {
      throw new Error(`Erro ao criar perfil: ${upsertProfileErr.message}`);
    }
    profile = createdProfile;
  }

  const cloudSermons = mapRowsToSermons(sermonData ?? [], verseData ?? []);
  const cloudIds = new Set(cloudSermons.map((s) => s.id));

  // Upload meaningful local-only sermons (e.g. written before signing in)
  const localToMigrate = localSermons
    .filter((s) => !cloudIds.has(s.id) && isMeaningfulSermon(s))
    .map((s) => ({ ...s, id: ensureUuid(s.id) }));

  for (const sermon of localToMigrate) {
    await syncSermonToCloud(userId, sermon);
  }

  let merged = [...localToMigrate, ...cloudSermons];
  if (merged.length === 0) {
    const starter = createEmptySermon('Meu Primeiro Sermão');
    await syncSermonToCloud(userId, starter);
    merged = [starter];
  } else {
    merged.sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
  }

  return {
    profile,
    sermons: merged,
    migratedCount: localToMigrate.length,
  };
}
