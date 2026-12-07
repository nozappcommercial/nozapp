---
titolo: "Project Index — nozapp"
tipo: index
data-creazione: 03-04-2026
data-aggiornamento: 05-12-2026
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
- `src/lib/graph/personalized.ts` — Scelta dei film dei gusci (ordinamento, ignorati, "Mi piace")
- `src/lib/sphere-v2/tonight.ts`, `src/components/sphere-v2/TonightPanel.tsx` — "Stasera cosa guardo"
- `src/lib/watchlist/`, `src/app/actions/watchlist.ts`, `public/sw.js` — Lista "Da vedere", avvisi e notifiche push
- `src/lib/share/`, `src/app/api/share/my-sphere/` — Immagine "La mia sfera" da condividere

**Documentazione:** [[areas/feature-sphere/feature-sphere]]

### Feature - Redazione
> Dashboard per la gestione editoriale dei contenuti e visualizzazione articoli.

**File:**
- `src/app/redazione/` — Pagina principale e gestione slug articoli
- `src/lib/graph/` — Grafo dei contenuti: gusci personalizzati, percorsi, collegamenti automatici
- `src/lib/theme-translations.ts` — Temi in italiano (`theme_translations`)
- `src/app/archivio/` — Archivio articoli
- `src/components/home/` — Sezione editoriale e carosello cinema della home
- `src/app/actions/editorial.ts`, `editorial_edges.ts`, `cinema.ts` — Server Actions

**Documentazione:** [[areas/feature-redazione/feature-redazione]]

### Feature - Cinema
> Pagina "Film al cinema": film in sala in Italia (TMDB) e cinema più vicino (sale OpenStreetMap), con la posizione calcolata solo nel browser.

**File:**
- `src/app/cinema/` — Pagina `/cinema`
- `src/components/cinema/` — Ricerca della sala e griglia dei film in sala
- `src/lib/cinema/` — Distanze, città e comuni, import OSM, cache elenco sale, TMDB, collegamento al catalogo
- `public/data/comuni.json` — Tutti i comuni italiani con coordinate (da `scripts/build-comuni.mjs`)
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
- `src/components/animations/` — Wrapper per animazioni Framer Motion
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
- `src/lib/master-otp.ts` — Codice master dell'accesso admin (solo fuori produzione)
- `src/app/robots.ts`, `src/app/sitemap.ts`, `src/app/opengraph-image.tsx` — SEO e condivisione

**Documentazione:** [[areas/infrastruttura/infrastruttura]]

### Strumenti di Sviluppo
> Script di manutenzione, prototipi sandbox e istruzioni per gli agenti di documentazione.

**File:**
- `sandbox/` — Prototipi e specifiche (onboarding, data visualization)
- `scripts/` — Script di manutenzione da lanciare a mano, **versionati dal 04-12-2026** (`fix-directors.mjs`, `auto-link-films.mjs`, `resync-streaming.mjs`, `export-themes.mjs`, `theme-translations-sql.mjs`, `editorial-edges-labels.sql`); output generati ignorati da git
- `scripts/data/` — Dati rivisti da caricare (es. `theme-translations.csv`)
- `e2e/`, `playwright.config.ts` — Prove end-to-end (Playwright, `npm run test:e2e`)
- `.github/workflows/ci.yml` — CI: lint, tipi, test, build e prove end-to-end
- `scripts/db/supabase_reset_users.sql` — Reset completo degli utenti (distruttivo, mai in produzione)
- `.agents/workflows/` — Istruzioni agenti Relatore e Aggiornatore

**Documentazione:** [[areas/sviluppo-strumenti/sviluppo-strumenti]]

---

## Indice file totali
Scan iniziale completato con 9 macroaree identificate.
Ultimo scan: 03-04-2026
Ultimo allineamento con il codice: 05-12-2026 (proposte di collegamento, film citati negli articoli, ricerca per comune, "La mia sfera", lista "Da vedere"); 04-12-2026 (sfera v1 rimossa, `scripts/` versionata, `src/types/graph.ts`, traduzioni dei temi, SEO, prove end-to-end e CI).
