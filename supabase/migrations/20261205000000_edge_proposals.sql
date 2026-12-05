-- Proposte di collegamento da approvare
-- -------------------------------------
-- I collegamenti automatici (scripts/auto-link-films.mjs --propose) non entrano più
-- direttamente in editorial_edges: diventano proposte che la redazione approva o rifiuta
-- da /admin/collegamenti. Approvata = l'arco viene inserito in editorial_edges; rifiutata =
-- resta qui con status 'rejected' e lo script non la ripropone.
-- La sfera legge solo editorial_edges: questa tabella non cambia nulla per gli utenti.
--
-- RLS: lettura e scrittura solo per admin e redattori (get_auth_user_role()). Idempotente.

create table if not exists public.edge_proposals (
    id uuid primary key default gen_random_uuid(),
    from_film_id integer not null references public.films(id) on delete cascade,
    to_film_id integer not null references public.films(id) on delete cascade,
    type text not null check (type in ('thematic', 'stylistic', 'contrast')),
    weight real not null default 1.0,
    label text,
    similarity real,
    status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    created_at timestamptz not null default now(),
    reviewed_at timestamptz,
    reviewed_by uuid references public.users(id) on delete set null,
    check (from_film_id <> to_film_id)
);

-- Una sola proposta per coppia di film, in qualsiasi direzione
create unique index if not exists edge_proposals_pair_idx
    on public.edge_proposals (least(from_film_id, to_film_id), greatest(from_film_id, to_film_id));
create index if not exists edge_proposals_status_idx on public.edge_proposals (status, similarity desc);

comment on table public.edge_proposals is
    'Collegamenti proposti automaticamente (temi e generi in comune), da approvare o rifiutare in /admin/collegamenti';

alter table public.edge_proposals enable row level security;

drop policy if exists "Editors manage edge proposals" on public.edge_proposals;
create policy "Editors manage edge proposals"
    on public.edge_proposals for all
    to authenticated
    using (public.get_auth_user_role() in ('admin', 'redattore'))
    with check (public.get_auth_user_role() in ('admin', 'redattore'));
