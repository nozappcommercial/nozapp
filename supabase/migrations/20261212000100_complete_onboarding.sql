-- Salvataggio dell'onboarding e riordino dei pilastri in una sola transazione
-- --------------------------------------------------------------------------
-- Prima /api/onboarding/complete cancellava i pilastri e poi li reinseriva con chiamate
-- separate: un errore a metà lasciava l'utente senza pilastri (sfera vuota). Ora tutto
-- avviene in complete_onboarding(), che riesce o fallisce per intero:
-- - valida i pilastri: da 1 a 6, film distinti ed esistenti, rank esattamente 1..n;
-- - aggiorna public.users (onboarding completato, abbonamenti, dati anagrafici);
-- - sostituisce i pilastri;
-- - salva il payload in user_onboarding_results;
-- - registra le reazioni come interazioni (film amati non pilastri → liked, visti → seen,
--   "No" → ignored) senza toccare quelle che l'utente ha già dato nella sfera.
-- reorder_pillars() cambia l'ordine dei pilastri solo se gli id sono esattamente i suoi.
--
-- Entrambe usano auth.uid(): agiscono solo sull'utente che chiama. SECURITY DEFINER
-- perché public.users non è scrivibile dall'utente per onboarding_complete (prima la
-- route usava il client admin). Idempotente.

create or replace function public.complete_onboarding(
    p_pillars jsonb,        -- [{"film_id": 12, "rank": 1}, …]
    p_interactions jsonb,   -- [{"film_id": 5, "type": "liked"}, …]
    p_result jsonb,         -- payload completo, salvato così com'è
    p_streaming text[],
    p_birth_date date,
    p_country text,
    p_gender text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
    v_user uuid := auth.uid();
    v_count int;
    v_distinct int;
    v_existing int;
    v_ranks int[];
begin
    if v_user is null then
        raise exception 'not authenticated' using errcode = '28000';
    end if;

    -- Pilastri: da 1 a 6, film distinti ed esistenti, rank 1..n senza buchi né doppioni
    select count(*), count(distinct (x->>'film_id')::int), array_agg((x->>'rank')::int order by (x->>'rank')::int)
    into v_count, v_distinct, v_ranks
    from jsonb_array_elements(p_pillars) x;
    select count(*) into v_existing
    from public.films f
    where f.id in (select (x->>'film_id')::int from jsonb_array_elements(p_pillars) x);
    if v_count < 1 or v_count > 6 or v_distinct <> v_count or v_existing <> v_count
        or v_ranks is distinct from (select array_agg(g order by g) from generate_series(1, v_count) g)
    then
        raise exception 'invalid pillars' using errcode = '22023';
    end if;

    insert into public.users (id, onboarding_complete, streaming_subscriptions, birth_date, country, gender)
    values (v_user, true, coalesce(p_streaming, '{}'), p_birth_date, p_country, p_gender)
    on conflict (id) do update set
        onboarding_complete = true,
        streaming_subscriptions = excluded.streaming_subscriptions,
        birth_date = excluded.birth_date,
        country = excluded.country,
        gender = excluded.gender;

    delete from public.user_pillars where user_id = v_user;
    insert into public.user_pillars (user_id, film_id, rank)
        select v_user, (x->>'film_id')::int, (x->>'rank')::int from jsonb_array_elements(p_pillars) x;

    insert into public.user_onboarding_results (user_id, result)
    values (v_user, p_result)
    on conflict (user_id) do update set result = excluded.result;

    -- Reazioni → interazioni: solo film esistenti, mai sopra a una scelta già fatta
    insert into public.user_film_interactions (user_id, film_id, interaction_type)
        select distinct on ((x->>'film_id')::int) v_user, (x->>'film_id')::int, x->>'type'
        from jsonb_array_elements(coalesce(p_interactions, '[]'::jsonb)) x
        join public.films f on f.id = (x->>'film_id')::int
        where x->>'type' in ('seen', 'liked', 'ignored')
    on conflict (user_id, film_id) do nothing;
end;
$$;

create or replace function public.reorder_pillars(p_film_ids int[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
    v_user uuid := auth.uid();
begin
    if v_user is null then
        raise exception 'not authenticated' using errcode = '28000';
    end if;
    if (select array_agg(film_id order by film_id) from public.user_pillars where user_id = v_user)
        is distinct from (select array_agg(x order by x) from unnest(p_film_ids) x)
    then
        raise exception 'pillars mismatch' using errcode = '22023';
    end if;
    update public.user_pillars p
    set rank = t.ord
    from unnest(p_film_ids) with ordinality as t(film_id, ord)
    where p.user_id = v_user and p.film_id = t.film_id;
end;
$$;

revoke all on function public.complete_onboarding(jsonb, jsonb, jsonb, text[], date, text, text) from public, anon;
grant execute on function public.complete_onboarding(jsonb, jsonb, jsonb, text[], date, text, text) to authenticated;
revoke all on function public.reorder_pillars(int[]) from public, anon;
grant execute on function public.reorder_pillars(int[]) to authenticated;
