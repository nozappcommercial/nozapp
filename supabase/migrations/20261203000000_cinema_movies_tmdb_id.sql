-- Film della redazione collegati a TMDB
-- ------------------------------------
-- tmdb_id viene salvato quando il film si sceglie con la ricerca TMDB del modulo admin
-- (/admin/cinema). La pagina /cinema/film/<uuid> lo usa direttamente invece di cercare
-- il film per titolo e anno. Facoltativo: i film inseriti a mano restano senza.

alter table public.cinema_movies
    add column if not exists tmdb_id integer;

comment on column public.cinema_movies.tmdb_id is
    'Id TMDB del film (facoltativo), scelto con la ricerca del modulo admin';
