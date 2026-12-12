-- complete_onboarding(): abbonamenti sia come jsonb sia come text[]
-- ----------------------------------------------------------------
-- In produzione public.users.streaming_subscriptions è jsonb (creata prima di
-- 20261126000100, che la dichiara TEXT[] con ADD COLUMN IF NOT EXISTS e quindi non
-- l'ha cambiata). La versione di 20261212000100 scriveva un text[] e falliva con
-- 42804 "column streaming_subscriptions is of type jsonb but expression is of type text[]".
--
-- Ora p_streaming è jsonb (un array di stringhe, come lo manda la route) e la funzione
-- lo scrive nel tipo che la colonna ha davvero: così va bene in produzione e in un
-- database creato da zero con le migrazioni. Il resto è identico a 20261212000100.
-- Idempotente.

drop function if exists public.complete_onboarding(jsonb, jsonb, jsonb, text[], date, text, text);

create or replace function public.complete_onboarding(
    p_pillars jsonb,        -- [{"film_id": 12, "rank": 1}, …]
    p_interactions jsonb,   -- [{"film_id": 5, "type": "liked"}, …]
    p_result jsonb,         -- payload completo, salvato così com'è
    p_streaming jsonb,      -- ["netflix", "prime", …]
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
    v_streaming jsonb := case when jsonb_typeof(p_streaming) = 'array' then p_streaming else '[]'::jsonb end;
    v_streaming_is_jsonb boolean;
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

    -- Abbonamenti nel tipo reale della colonna (jsonb in produzione, text[] da migrazioni)
    select c.data_type = 'jsonb' into v_streaming_is_jsonb
    from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = 'users' and c.column_name = 'streaming_subscriptions';

    execute format($sql$
        insert into public.users (id, onboarding_complete, streaming_subscriptions, birth_date, country, gender)
        values ($1, true, %s, $3, $4, $5)
        on conflict (id) do update set
            onboarding_complete = true,
            streaming_subscriptions = excluded.streaming_subscriptions,
            birth_date = excluded.birth_date,
            country = excluded.country,
            gender = excluded.gender
    $sql$, case when v_streaming_is_jsonb then '$2' else 'array(select jsonb_array_elements_text($2))' end)
    using v_user, v_streaming, p_birth_date, p_country, p_gender;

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

revoke all on function public.complete_onboarding(jsonb, jsonb, jsonb, jsonb, date, text, text) from public, anon;
grant execute on function public.complete_onboarding(jsonb, jsonb, jsonb, jsonb, date, text, text) to authenticated;
