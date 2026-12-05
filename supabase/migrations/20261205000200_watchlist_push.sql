-- Lista "Da vedere" e iscrizioni alle notifiche push
-- --------------------------------------------------
-- user_watchlist: i film che l'utente vuole vedere. alerted_*_at = quando è stato avvisato
-- che il film è incluso in un suo abbonamento (streaming) o è in sala (cinema); tornano
-- NULL se la disponibilità finisce, così un ritorno genera un nuovo avviso.
-- push_subscriptions: iscrizioni Web Push del browser/PWA (endpoint e chiavi pubbliche
-- del browser, nessun dato personale oltre all'utente).
--
-- RLS: ogni utente vede e modifica solo le proprie righe. Il controllo giornaliero
-- (/api/cron/watchlist-alerts) usa la service role. Idempotente.

create table if not exists public.user_watchlist (
    user_id uuid not null references public.users(id) on delete cascade,
    film_id integer not null references public.films(id) on delete cascade,
    created_at timestamptz not null default now(),
    alerted_streaming_at timestamptz,
    alerted_cinema_at timestamptz,
    primary key (user_id, film_id)
);

create index if not exists user_watchlist_film_idx on public.user_watchlist (film_id);

alter table public.user_watchlist enable row level security;

drop policy if exists "Users manage own watchlist" on public.user_watchlist;
create policy "Users manage own watchlist"
    on public.user_watchlist for all
    to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

create table if not exists public.push_subscriptions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.users(id) on delete cascade,
    endpoint text not null unique,
    p256dh text not null,
    auth text not null,
    created_at timestamptz not null default now(),
    last_success_at timestamptz
);

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "Users manage own push subscriptions" on public.push_subscriptions;
create policy "Users manage own push subscriptions"
    on public.push_subscriptions for all
    to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);
