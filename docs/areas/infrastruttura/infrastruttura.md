---
titolo: "Index — Infrastruttura & Backend"
tipo: index
data-creazione: 03-04-2026
data-aggiornamento: 03-12-2026
agente: relatore
macroarea: infrastruttura
---

# Infrastruttura & Backend

## Scopo e responsabilità
Include tutta la logica "low-level" che permette al sistema di funzionare: database, integrazioni terze parti, gestione API server-side, rate limiting e sicurezza.

## File che compongono questa area
- `supabase/` — Cartella CLI per la gestione di migrations e configurazione database
- `src/app/api/` — Route API REST interne (Route Handlers di Next.js)
- `src/lib/supabase/` — Inizializzazione client (browser vs server) e helper SSR
- `src/lib/rate-limit.ts` — Middleware per il controllo delle chiamate (Upstash)
- `src/proxy.ts` — Proxy globale Next.js 16: filtro bot, rate limit, sessione
- `src/lib/logger.ts` — Log di sicurezza su `security_logs`
- `vercel.json` — Regione delle funzioni Vercel (vedi sotto)

## Regione delle funzioni
- Le funzioni Vercel (pagine dinamiche, server action, route API, proxy) girano a **Francoforte (`fra1`)**, impostato in `vercel.json` con `"regions": ["fra1"]`.
- Motivo: il database Supabase è in **Central EU (Frankfurt)**. Prima le funzioni giravano a Washington (`iad1`): ogni query attraversava l'Atlantico (~90–100 ms) e l'apertura della sfera ne fa una dozzina, molte in sequenza.
- Se il progetto Supabase cambia regione, aggiornare `vercel.json` di conseguenza.
- Verifica: l'header `x-vercel-id` di una risposta dinamica ha la forma `<edge>::<regione funzione>::…`, es. `fra1::fra1::…`.

## Sezioni di approfondimento
> Questi file verranno generati dall'Agente Relatore

- [[supabase-ssr-integration]] — SSR, Session management e Middleware
- [[gestione-database-cache]] — PostgreSQL e Upstash Redis Rate limiting
- [[api-routes]] — Endpoint onboarding e sync streaming

## Dipendenze da altre macroaree
- [[areas/architettura-core/architettura-core]] — Utilizza le variabili d'ambiente caricate da `.env`

## Cronologia modifiche
- 03-12-2026 — Funzioni spostate da `iad1` a `fra1`, vicino al database (`vercel.json`).
- 26-11-2026 — Aggiunta sezione [[api-routes]]; documentati `proxy.ts`, tabelle reali e schema non migrato.
