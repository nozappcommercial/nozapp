---
titolo: "Gestione Database e Cache"
tipo: section
data-creazione: 03-04-2026
data-aggiornamento: 26-11-2026
agente: relatore
macroarea: infrastruttura
---

# Gestione Database e Cache

## Panoramica
L'infrastruttura dati di nozapp combina un database relazionale (PostgreSQL via Supabase) per la persistenza a lungo termine e un database Redis (via Upstash) per operazioni ad alta velocità come il rate limiting.

## Analisi tecnica

### Database Relazionale (Supabase)
**Punti chiave:**
- **Schema** (da `supabase/migrations/`): `users`, `films` (+ tabelle ponte `film_actors`, `film_themes`, `film_genres`, `film_countries`, `film_languages`, `film_studios`), `editorial_edges`, `user_pillars`, `user_onboarding_results`, `articles`, `article_analytics`, `cinema_movies`, `security_logs`.
- **Fuori dalle migrazioni**: il codice usa anche la tabella `user_film_interactions` e le colonne `films.streaming_providers`, `users.streaming_subscriptions/birth_date/country/gender`, che non sono definite in nessuna migrazione né nei tipi generati.
- **Relazioni**: Le connessioni semantiche tra i contenuti sono mappate tramite ID numerici o slug, alimentando il grafo 3D.
- **Sicurezza (RLS)**: Le Row Level Security policies sono implementate a livello di DB per impedire l'accesso non autorizzato ai profili o ai grafi personalizzati.

### Rate Limiting e Cache (Upstash Redis)
**Percorso:** `src/lib/rate-limit.ts`
**Ruolo:** Protezione contro flood e scraping.

**Descrizione:**
Utilizza Redis per tenere traccia delle richieste per IP o identificativo utente. 
- **Configurazione**: attivo solo se sono presenti `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN`; in loro assenza il rate limiting è disattivato.
- **Finestre Scorrevoli**: Implementa finestre di throttling differenziate per percorsi API (60/min), percorsi Auth (5/15min) percorsi Graph (120/h per utente: ogni apertura di `/sphere` ne consuma uno; fino al 03-12-2026 erano 10/h e l'undicesima apertura rompeva la sfera), codice admin (10 tentativi e 5 invii email ogni 15 minuti per utente).
- **Integrazione Proxy**: Il ratelimiter è invocato direttamente dal `src/proxy.ts` prima di processare la richiesta.

## Punti di attenzione
- **Costi Redis**: Monitorare l'utilizzo di Upstash Redis, specialmente in caso di bot attack (gestiti comunque dal bot filtering nel proxy).
- **Tipi generati**: `src/types/supabase.ts` va rigenerato con la Supabase CLI dopo ogni migrazione; oggi non include le tabelle/colonne elencate sopra come "fuori dalle migrazioni".

## Vedi anche
- [[infrastruttura]] — torna alla panoramica dell'area
- [[areas/architettura-core/configurazioni-globali]] — variabili d'ambiente per Redis/Supabase
