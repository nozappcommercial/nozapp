-- Film citati negli articoli della redazione
-- ------------------------------------------
-- La redazione indica i film di cui parla un articolo (modulo in /admin/redazione).
-- - Pagina dell'articolo: i film citati si aprono nella sfera (/sphere?film=<id>).
-- - Scheda del film nella sfera: "Ne abbiamo parlato" con gli articoli che lo citano.
--
-- RLS: si leggono solo i collegamenti degli articoli visibili all'utente (la sottoquery
-- passa dalle RLS di articles: pubblicati e non scaduti, tutti per la redazione);
-- scrittura solo per admin e redattori. Idempotente.

create table if not exists public.article_films (
    article_id uuid not null references public.articles(id) on delete cascade,
    film_id integer not null references public.films(id) on delete cascade,
    position smallint not null default 0,
    created_at timestamptz not null default now(),
    primary key (article_id, film_id)
);

create index if not exists article_films_film_idx on public.article_films (film_id);

comment on table public.article_films is 'Film citati in un articolo della redazione';

alter table public.article_films enable row level security;

drop policy if exists "Article films follow article visibility" on public.article_films;
create policy "Article films follow article visibility"
    on public.article_films for select
    using (exists (select 1 from public.articles a where a.id = article_id));

drop policy if exists "Editors manage article films" on public.article_films;
create policy "Editors manage article films"
    on public.article_films for all
    to authenticated
    using (public.get_auth_user_role() in ('admin', 'redattore'))
    with check (public.get_auth_user_role() in ('admin', 'redattore'));
