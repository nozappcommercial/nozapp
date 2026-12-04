-- scripts/editorial-edges-labels.sql
-- ----------------------------------
-- Revisione delle label del grafo editoriale (audit 26-11-2026, Fase 2c).
-- NON viene eseguito automaticamente: lancialo a mano nel SQL editor di Supabase.
--
-- 1) Elenco completo delle label, per la revisione redazionale
SELECT
    e.id,
    e.type,
    e.label,
    f_from.title AS film_sorgente,
    f_to.title   AS film_target
FROM public.editorial_edges e
LEFT JOIN public.films f_from ON f_from.id = e.from_film_id
LEFT JOIN public.films f_to   ON f_to.id   = e.to_film_id
ORDER BY e.label NULLS FIRST, f_from.title;

-- 2) Righe con la label offensiva segnalata nell'audit (controllo prima dell'update)
SELECT id, from_film_id, to_film_id, label
FROM public.editorial_edges
WHERE lower(btrim(label)) = lower('I Negri Sono I Cinesi');

-- 3) Azzeramento della label offensiva.
--    Eseguito in transazione: controlla il numero di righe aggiornate, poi COMMIT
--    (oppure ROLLBACK se il risultato non è quello atteso).
BEGIN;

UPDATE public.editorial_edges
SET label = NULL
WHERE lower(btrim(label)) = lower('I Negri Sono I Cinesi');

-- COMMIT;
-- ROLLBACK;
