-- Indici per le letture degli archi della sfera
-- ---------------------------------------------
-- getPersonalizedGraph (src/app/actions/graph.ts) legge a ogni apertura di /sphere gli
-- archi che toccano pilastri, guscio 1 e "Mi piace" (from_film_id IN … OR to_film_id IN …)
-- e quelli tra i film del guscio 2. Senza indici ogni lettura è una scansione completa
-- di editorial_edges. Idempotente.

create index if not exists editorial_edges_from_film_idx on public.editorial_edges (from_film_id);
create index if not exists editorial_edges_to_film_idx on public.editorial_edges (to_film_id);
