-- Traduzioni dei temi dei film
-- ----------------------------
-- I temi in film_themes.theme sono in inglese e restano invariati: questa tabella
-- associa a ogni tema il testo in italiano. L'interfaccia mostra theme_it e, se manca,
-- il testo originale (src/lib/theme-translations.ts).
--
-- Il caricamento delle traduzioni è una migrazione separata, generata dal CSV rivisto
-- (scripts/data/theme-translations.csv) con:
--   node scripts/theme-translations-sql.mjs
-- che scrive INSERT ... ON CONFLICT (theme) DO UPDATE.
--
-- RLS: lettura pubblica (il sito la legge con la chiave anonima), scrittura solo admin.
-- Idempotente.

create table if not exists public.theme_translations (
    theme text primary key,
    theme_it text not null check (length(trim(theme_it)) > 0),
    updated_at timestamptz not null default now()
);

comment on table public.theme_translations is
    'Traduzione in italiano dei temi di film_themes.theme (il tema originale resta invariato)';

alter table public.theme_translations enable row level security;

drop policy if exists "Theme translations are viewable by everyone" on public.theme_translations;
create policy "Theme translations are viewable by everyone"
    on public.theme_translations for select
    using (true);

drop policy if exists "Admins manage theme translations" on public.theme_translations;
create policy "Admins manage theme translations"
    on public.theme_translations for all
    to authenticated
    using (public.get_auth_user_role() = 'admin')
    with check (public.get_auth_user_role() = 'admin');
