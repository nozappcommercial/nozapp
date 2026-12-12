-- Reazioni dell'onboarding già salvate → interazioni (recupero, una volta sola)
-- ---------------------------------------------------------------------------
-- Fino a 20261212000100 le reazioni dell'onboarding finivano solo nel JSON di
-- user_onboarding_results e la sfera non le usava. Da allora complete_onboarding() le
-- registra come interazioni; qui si fa lo stesso per chi ha già completato l'onboarding:
-- - "loved" non pilastro → liked (seme della sfera, compare in "Film che ami")
-- - "seen" (versioni vecchie dell'onboarding) → seen
-- - "disliked" ("No") → ignored (escluso dalle proposte)
-- - "unseen" → niente
-- I pilastri non vengono toccati; le interazioni già presenti non vengono mai
-- sovrascritte. Rieseguibile senza effetti (on conflict do nothing).

insert into public.user_film_interactions (user_id, film_id, interaction_type)
select r.user_id,
       k.film_id,
       case kv.value #>> '{}'
           when 'loved' then 'liked'
           when 'seen' then 'seen'
           when 'disliked' then 'ignored'
       end
from public.user_onboarding_results r
cross join lateral jsonb_each(
    case when jsonb_typeof(r.result -> 'reactions') = 'object' then r.result -> 'reactions' else '{}'::jsonb end
) as kv
-- Chiave non numerica → film_id null (il cast avviene solo sulle chiavi numeriche)
cross join lateral (select case when kv.key ~ '^[0-9]{1,9}$' then kv.key::int end as film_id) as k
where k.film_id is not null
  and kv.value #>> '{}' in ('loved', 'seen', 'disliked')
  and exists (select 1 from public.films f where f.id = k.film_id)
  and exists (select 1 from public.users u where u.id = r.user_id)
  and not exists (select 1 from public.user_pillars p where p.user_id = r.user_id and p.film_id = k.film_id)
on conflict (user_id, film_id) do nothing;
