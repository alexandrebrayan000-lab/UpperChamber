-- UpperChamber V3 - Supabase PostgreSQL Schema
-- Execute este script no SQL Editor do seu projeto Supabase.

create extension if not exists pgcrypto;

-- 1. Atualiza automaticamente a coluna updated_at
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 2. Perfis e preferências do pregador
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  preferred_theme text not null default 'light' check (preferred_theme in ('light', 'dark')),
  preferred_translation text not null default 'ACF',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists on_profiles_updated on public.profiles;
create trigger on_profiles_updated
  before update on public.profiles
  for each row
  execute function public.handle_updated_at();

-- Cria automaticamente um perfil ao registrar um novo usuário (E-mail ou Google)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      split_part(new.email, '@', 1)
    )
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- 3. Sermões do usuário
create table if not exists public.sermons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text check (type in ('expositivo', 'tematico', 'textual')),
  title text not null default '',
  theme text not null default '',
  content text not null default '',
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists sermons_user_updated_idx
  on public.sermons (user_id, updated_at desc);

drop trigger if exists on_sermons_updated on public.sermons;
create trigger on_sermons_updated
  before update on public.sermons
  for each row
  execute function public.handle_updated_at();

-- 4. Versículos vinculados a cada sermão
create table if not exists public.sermon_verses (
  id uuid primary key default gen_random_uuid(),
  sermon_id uuid not null references public.sermons (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  position integer not null default 0,
  translation text not null default 'ACF',
  book_index smallint not null check (book_index >= 0 and book_index <= 65),
  book_name text not null,
  abbrev text not null,
  chapter smallint not null check (chapter >= 1),
  verse smallint not null check (verse >= 1),
  verse_text text not null,
  reference text not null,
  added_at timestamptz not null default timezone('utc', now()),
  unique (sermon_id, translation, book_index, chapter, verse)
);

create index if not exists sermon_verses_sermon_pos_idx
  on public.sermon_verses (sermon_id, position asc);

create index if not exists sermon_verses_user_idx
  on public.sermon_verses (user_id);

-- 5. Row Level Security (RLS): cada pregador acessa apenas os próprios dados
alter table public.profiles enable row level security;
alter table public.sermons enable row level security;
alter table public.sermon_verses enable row level security;

-- Policies: profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Policies: sermons
drop policy if exists "sermons_select_own" on public.sermons;
create policy "sermons_select_own"
  on public.sermons for select
  using (auth.uid() = user_id);

drop policy if exists "sermons_insert_own" on public.sermons;
create policy "sermons_insert_own"
  on public.sermons for insert
  with check (auth.uid() = user_id);

drop policy if exists "sermons_update_own" on public.sermons;
create policy "sermons_update_own"
  on public.sermons for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "sermons_delete_own" on public.sermons;
create policy "sermons_delete_own"
  on public.sermons for delete
  using (auth.uid() = user_id);

-- Policies: sermon_verses (garante também que o sermão pertence ao mesmo usuário)
drop policy if exists "sermon_verses_select_own" on public.sermon_verses;
create policy "sermon_verses_select_own"
  on public.sermon_verses for select
  using (auth.uid() = user_id);

drop policy if exists "sermon_verses_insert_own" on public.sermon_verses;
create policy "sermon_verses_insert_own"
  on public.sermon_verses for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.sermons s
      where s.id = sermon_id and s.user_id = auth.uid()
    )
  );

drop policy if exists "sermon_verses_update_own" on public.sermon_verses;
create policy "sermon_verses_update_own"
  on public.sermon_verses for update
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.sermons s
      where s.id = sermon_id and s.user_id = auth.uid()
    )
  );

drop policy if exists "sermon_verses_delete_own" on public.sermon_verses;
create policy "sermon_verses_delete_own"
  on public.sermon_verses for delete
  using (auth.uid() = user_id);
