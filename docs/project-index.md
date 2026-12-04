---
titolo: "Project Index — nozapp"
tipo: index
data-creazione: 03-04-2026
data-aggiornamento: 02-12-2026
agente: scanner
versione: 2
---

# Project Index — nozapp

## Mappa macroaree

### Architettura Core
> Struttura principale dell'applicazione Next.js, layout globali e configurazioni base.

**File:**
- `src/app/layout.tsx` — Layout radice dell'applicazione
- `src/app/page.tsx` — Pagina di atterraggio principale
- `src/app/globals.css` — Stili globali Tailwind
- `src/lib/config.ts` — Configurazioni centralizzate
- `src/types/` — Definizioni TypeScript globali
- `src/app/manifesto/`, `src/app/contatti/`, `src/app/privacy/`, `src/app/cookie/` — Pagine istituzionali (pubbliche)

**Documentazione:** [[areas/architettura-core/architettura-core]]

### Autenticazione
> Gestione degli accessi, flussi di registrazione e sessioni utente tramite Supabase Auth.

**File:**
- `src/app/(auth)/` — Route di autenticazione (login, register)
- `src/app/auth/` — Endpoint per callback e gestione sessioni
- `src/components/auth/` — Componenti UI per l'autenticazione
- `src/lib/auth-utils.ts` — Utility per la gestione dei profili

**Documentazione:** [[areas/autenticazione/autenticazione]]

### Feature - Sphere
> Motore interattivo "Semantic Sphere" basato su Three.js per l'esplorazione dei contenuti.

**File:**
- `src/components/sphere-v2/` — La sfera (componente React, scheda, comandi, stili); la v1 è stata rimossa il 04-12-2026
- `src/lib/sphere-v2/` — Motore Three.js/GSAP, layout, etichette, percorso
- `src/types/graph.ts` — Tipi del grafo (`FilmNode`, `FilmEdge`, `StreamingProvider`, `ShellLevel`)
- `src/app/sphere/` — Pagina dedicata alla visualizzazione sferica
- `src/components/sphere/MovieDetailSections.tsx` — Sezioni della scheda film
- `src/components/profile/` — Modale profilo utente
- `src/app/actions/graph.ts`, `src/app/actions/movies.ts` — Grafo personalizzato e interazioni

**Documentazione:** [[areas/feature-sphere/feature-sphere]]

### Feature - Redazione
> Dashboard per la gestione editoriale dei contenuti e visualizzazione articoli.

**File:**
- `src/app/redazione/` — Pagina principale e gestione slug articoli
- `src/lib/graph/` — Utility per la gestione del grafo dei contenuti
- `src/app/archivio/` — Archivio articoli
- `src/components/home/` — Sezione editoriale e carosello cinema della home
- `src/app/actions/editorial.ts`, `editorial_edges.ts`, `cinema.ts` — Server Actions

**Documentazione:** [[areas/feature-redazione/feature-redazione]]

### Feature - Cinema
> Pagina "Film al cinema": film in sala in Italia (TMDB) e cinema più vicino (sale OpenStreetMap), con la posizione calcolata solo nel browser.

**File:**
- `src/app/cinema/` — Pagina `/cinema`
- `src/components/cinema/` — Ricerca della sala e griglia dei film in sala
- `src/lib/cinema/` — Distanze, città, import OSM, cache elenco sale, TMDB, collegamento al catalogo
- `src/app/api/cinema/directory/`, `src/app/api/admin/sync-cinemas/` — Elenco pubblico delle sale e import

**Documentazione:** [[areas/feature-cinema/feature-cinema]]

### Feature - Amministrazione
> Strumenti di gestione di sistema e monitoring dell'applicazione.

**File:**
- `src/app/admin/` — Pannello di controllo amministrazione
- `src/components/admin/` — Componenti specifici per l'interfaccia admin

**Documentazione:** [[areas/amministrazione/amministrazione]]

### Feature - Onboarding
> Percorso guidato per i nuovi utenti alla prima configurazione dell'account.

**File:**
- `src/app/onboarding/` — Layout e step del flusso di onboarding
- `src/components/onboarding/` — Componenti UI degli step di benvenuto

**Documentazione:** [[areas/feature-onboarding/feature-onboarding]]

### Interfaccia Utente
> Libreria di componenti comuni, sistema di design e animazioni.

**File:**
- `src/components/ui/` — Componenti atomici (Shadcn UI)
- `src/components/animations/` — Wrapper per animazioni Framer Motion / Animejs
- `src/components/layout/` — Componenti strutturali (Navbar, Footer)

**Documentazione:** [[areas/interfaccia-utente/interfaccia-utente]]

### Infrastruttura & Backend
> Integrazione con Supabase, API server-side e sistemi di caching (Upstash).

**File:**
- `supabase/` — Migrazioni e configurazione database local
- `src/app/api/` — Route API dell'applicazione
- `src/lib/supabase/` — Client e helper per l'integrazione backend
- `src/lib/rate-limit.ts` — Gestione rate limiting (Upstash)
- `src/proxy.ts` — Proxy globale (filtro bot, rate limit, sessione)
- `src/lib/logger.ts` — Log di sicurezza
- `src/lib/admin-session.ts` — Token firmato del cookie `admin_session`

**Documentazione:** [[areas/infrastruttura/infrastruttura]]

### Strumenti di Sviluppo
> Script di manutenzione, prototipi sandbox e istruzioni per gli agenti di documentazione.

**File:**
- `sandbox/` — Prototipi e specifiche (onboarding, data visualization)
- `scripts/` — Script di correzione dati da lanciare a mano (`fix-directors.mjs`, `editorial-edges-labels.sql`)
- `scripts/db/supabase_reset_users.sql` — Reset completo degli utenti (distruttivo, mai in produzione)
- `.agents/workflows/` — Istruzioni agenti Relatore e Aggiornatore

**Documentazione:** [[areas/sviluppo-strumenti/sviluppo-strumenti]]

---

## Indice file totali
Scan iniziale completato con 9 macroaree identificate.
Ultimo scan: 03-04-2026
Ultimo allineamento con il codice: 26-11-2026 (correzioni dell'audit: reintrodotta `scripts/`, nuove pagine Privacy/Cookie, helper in `src/lib/`).
