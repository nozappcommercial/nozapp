---
titolo: "Sessione corrente"
tipo: session
data-creazione: 04-12-2026
data-aggiornamento: 04-12-2026
agente: —
stato: aperta
---

# Sessione corrente

## Obiettivo sessione
Miglioramenti e nuove funzioni del 04-12-2026 (prompt `docs/prompts/miglioramenti-04-12-2026.md`): problemi visibili rimasti dopo l'audit, pulizia del repository, grafo personalizzato, sicurezza, SEO, "Stasera cosa guardo", "Perché questo film?", test end-to-end e CI. Branch `miglioramenti-dic-2026`.

## Modifiche apportate

### [01] Archiviazione sessione 03 e misure di partenza
- **File coinvolti:** `docs/sessions/session03-27-11-2026.md` (creato), `docs/session-manager.md`, `docs/session-current.md`, `eslint.config.mjs`
- **Tipo operazione:** archiviazione / configurazione
- **Macroarea:** [global, sviluppo-strumenti]
- **Descrizione:** la sessione del 26/27-11 era ancora aperta: archiviata come sessione 03. Misure di partenza: `npx tsc --noEmit` ok, `npm test` 89/89, `npm run lint` 0 errori e 41 avvisi nel codice del progetto. ESLint leggeva anche il worktree in `.claude/worktrees/` (1736 errori non del progetto): aggiunto `.claude/**` agli ignorati.
- **Impatto atteso:** registro sessioni coerente, lint che misura solo il codice del progetto.

### [02] Fase 1 — Problemi visibili sul sito
- **File coinvolti:** `scripts/fix-directors.mjs` (solo verifica); `src/lib/theme-translations.ts` (+test), `src/lib/theme-translations.server.ts`, `supabase/migrations/20261204000000_theme_translations.sql`, `scripts/export-themes.mjs`, `scripts/theme-translations-sql.mjs`, `scripts/auto-link-films.mjs`, `src/lib/graph/auto-links.ts` (+test), `src/app/actions/graph.ts`, `src/lib/cinema/{catalog,movie-details,now-playing}.ts`, `src/types/supabase.ts`; `src/lib/sphere-v2/labels.ts`, `src/lib/sphere-v2/SphereEngineV2.ts`, `src/components/sphere-v2/{SemanticSphereV2.tsx,sphere-v2.css}`; `src/lib/streaming-services.ts` (+test), `src/components/sphere/MovieDetailSections.tsx`; `src/lib/cinema/release-order.ts` (+test), `src/components/cinema/NowPlayingGrid.tsx`, `src/app/cinema/page.tsx`, `src/app/sphere/page.tsx`
- **Tipo operazione:** correzione / nuova funzionalità
- **Macroarea:** [sviluppo-strumenti, feature-redazione, feature-sphere, feature-cinema, infrastruttura]
- **Descrizione:**
  - 1.1 `fix-directors.mjs` verificato con lo schema attuale: dry-run contro un PostgREST finto in locale, CSV corretto, solo letture. Non lanciato.
  - 1.2 (D1) tabella `theme_translations` (RLS lettura pubblica, scrittura admin); temi tradotti con ripiego sull'originale in `graph.ts` e nel catalogo di `/cinema`; generi tradotti in codice; label automatiche già salvate in inglese tradotte in lettura; `auto-link-films.mjs --relabel` (dry-run di default) per riscrivere solo le label automatiche (prefisso + id nei file `auto-links-*.json`). Nessun elenco dei temi in locale: CSV di traduzione da produrre con `export-themes.mjs` (vedi Problemi aperti).
  - 1.3 etichette della sfera con larghezza massima, testo a sinistra e titolo su due righe con i puntini ("Sei qui", "Prossima tappa", riquadro in alto); misura presa dopo le classi che la cambiano (bug: `is-active` veniva applicata dopo la misura).
  - 1.4 etichette cliccabili (stessa soglia di trascinamento, il trascinamento da un'etichetta ruota la sfera, area di tocco 44 px). Provato nel browser: clic apre il film, trascinamento no.
  - 1.5 testo dello streaming: "Incluso in Prime Video, che non hai tra i tuoi abbonamenti.", "Con abbonamento a <servizio>", piattaforme dell'utente per prime.
  - 1.6 (D6) `/cinema` con "In sala in Italia" (uscita ≤ oggi, Europe/Rome) e "Prossimamente" ("Dal 9 dic"); sottotitolo calcolato sui soli film in sala; stessa regola nel carosello della sfera. Provato in locale: "Uscite dal 28 ottobre al 4 dicembre", 2 film in Prossimamente.
- **Impatto atteso:** sfera e scheda più leggibili, temi in italiano dopo la migrazione e il CSV, niente film futuri tra quelli in sala.

### [03] Fase 2.1 — `scripts/` versionata
- **File coinvolti:** `.gitignore`, `scripts/{fix-directors,resync-streaming,auto-link-films,export-themes,theme-translations-sql}.mjs`, `scripts/editorial-edges-labels.sql`
- **Tipo operazione:** configurazione
- **Macroarea:** [sviluppo-strumenti]
- **Descrizione:** tolte `/scripts` e `.agents` dal `.gitignore` (`.agents` era già tracciata); ignorati gli output (`scripts/auto-links-*.json`, `scripts/out/`, CSV tranne `scripts/data/`), i worktree in `.claude/worktrees/` e i report di Playwright; corretta l'eccezione di `.env.example` (`! .env.example` con lo spazio non funzionava ed era annullata da `.env*`). Controllati script e JSON: nessuna chiave, token o dato personale. Fatto prima del punto 1.2 perché i nuovi script finissero nei commit.
- **Impatto atteso:** gli script di manutenzione non vanno più persi.

### [04] Fase 2.2–2.4 — Pulizia del repository e del codice
- **File coinvolti:** `scripts/db/supabase_reset_users.sql` (spostato), `src/app/(auth)/login/add_oauth.py`, `utility/*.py` (eliminati), `eslint.config.mjs`; `src/types/graph.ts` (creato), `src/app/actions/graph.ts`, `src/components/profile/SphereWithProfile.tsx`, `src/app/sphere/page.tsx`, `src/components/sphere-v2/*`, `src/components/sphere/MovieDetailSections.tsx`, `src/lib/sphere-v2/mock.ts`, `.env.example`; eliminati `src/components/SemanticSphere.tsx`, `src/hooks/useSphereEngine.ts`, `src/components/sphere.css`, `src/components/sphere/{MovieDetailPanel,ShellNavigator,SphereUIOverlays}.tsx`; `src/lib/scroll-utils.ts`, `package.json`, `package-lock.json`; documentazione in `docs/areas/feature-sphere/`, `docs/areas/sviluppo-strumenti/`, `docs/areas/interfaccia-utente/`, `docs/project-index.md`
- **Tipo operazione:** pulizia / refactor
- **Macroarea:** [sviluppo-strumenti, feature-sphere, interfaccia-utente]
- **Descrizione:**
  - 2.2 reset utenti in `scripts/db/` con l'avviso "DISTRUTTIVO" (contenuto invariato); patch Python una tantum eliminate: il loro effetto è già nel codice (OAuth Google nel login; stato e navigazione della sfera v1, ora rimossa). Il worktree `.claude/worktrees/film-al-cinema` è pulito e il branch `feat/film-al-cinema` punta allo stesso commit di `main` (unito): si può rimuovere con `git worktree remove`.
  - 2.3 (D2) sfera v1 rimossa: tipi in `src/types/graph.ts`, regole CSS ancora usate spostate in testa a `sphere-v2.css`, niente flag; verificato con `grep` e nel browser (sfera, scheda, streaming, pulsanti invariati). Pagine della v1 segnate come storiche.
  - 2.4 `animejs` sostituito da `animate` di Motion in `smoothScrollTo` (provato: scorrimento 0 → 768 px), rimossi `animejs`, `@types/animejs`, `@hookform/resolvers`. Nessun aggiornamento di React/Next.
- **Impatto atteso:** meno codice morto, una sola sfera da mantenere.

### [05] Fase 3 — Grafo personalizzato
- **File coinvolti:** `src/lib/graph/personalized.ts` (+test, creato), `src/app/actions/graph.ts`, `src/types/graph.ts`, `src/lib/sphere-v2/journey.test.ts`, `src/lib/sphere-v2/SphereEngineV2.ts`, `src/components/sphere-v2/SemanticSphereV2.tsx`, `docs/areas/feature-sphere/{interazioni-utente-3d,sfera-v2}.md`
- **Tipo operazione:** nuova funzionalità / refactor
- **Macroarea:** [feature-sphere, infrastruttura]
- **Descrizione:** 3.1 candidati ordinati per somma dei pesi verso le sorgenti e tipo prima del limite (funzione pura con 14 test); 3.2 ignorati esclusi dai gusci 1 e 2 lato server, dissolvenza immediata nella sfera (provata dal motore senza scrivere sul database); 3.3 "Mi piace" come semi a peso 0,6, massimo 100 nodi, pilastri invariati; tappe del percorso scelte per prime; test del percorso con i gusci del server. `graph.ts` passa da 6 a 4 viaggi in sequenza e aggiunge `minutes`. Verificato in locale: 6/17/25 film e 12 tappe, come prima. 3.4 (funzione Postgres) non fatto in questa fase.
- **Impatto atteso:** sfera stabile e coerente con le scelte dell'utente.

### [06] Fase 4 — Sicurezza
- **File coinvolti:** `next.config.mjs`, `src/lib/master-otp.ts` (+test, creato), `src/app/actions/admin_auth.ts`, `.env.example`, `docs/areas/amministrazione/gestione-permessi.md`, `docs/areas/architettura-core/configurazioni-globali.md`, `docs/areas/sviluppo-strumenti/scripts-configurazione.md`
- **Tipo operazione:** sicurezza
- **Macroarea:** [infrastruttura, amministrazione]
- **Descrizione:** (D3) CSP costruita per ambiente: `'unsafe-eval'` solo in sviluppo (più `va.vercel-scripts.com` per gli script di debug di Analytics, che prima riempivano la console di errori); verificata con build e `npm start` locale. (D4) `MASTER_ADMIN_OTP` ignorata in produzione, confronto con `timingSafeEqual` su hash SHA-256 (lunghezze diverse gestite), test.
- **Impatto atteso:** niente `eval` consentito in produzione, nessun bypass dell'OTP sul sito pubblico.

### [07] Fase 5 — SEO e condivisione
- **File coinvolti:** `src/app/robots.ts`, `src/app/sitemap.ts`, `src/app/opengraph-image.tsx`, `src/app/redazione/[slug]/opengraph-image.tsx`, `src/lib/og/brand.tsx`, `src/lib/site-url.ts`, `src/lib/bots.ts` (creati); `src/proxy.ts`, `src/lib/supabase/middleware.ts` (`PUBLIC_PATHS` esportata), `src/app/layout.tsx`, `src/app/redazione/[slug]/page.tsx`; `docs/areas/architettura-core/pagine-istituzionali.md`, `docs/areas/infrastruttura/supabase-ssr-integration.md`
- **Tipo operazione:** nuova funzionalità
- **Macroarea:** [architettura-core, infrastruttura, feature-redazione]
- **Descrizione:** robots (bot bloccati coerenti con il proxy, lista condivisa), sitemap con le sole pagine pubbliche (`/cinema` e gli articoli richiedono il login: esclusi), immagine OG del sito e degli articoli (titolo e copertina col client anonimo), nessuna per `/cinema/film/[id]` (non pubblica); matcher del proxy aperto alle immagini OG; `metadataBase` con ripiego sul dominio di produzione. Verificato con build e `npm start`, senza cookie: robots/sitemap/manifest 200 con il tipo giusto, pagine pubbliche 200, immagini OG 200 `image/png`.
- **Impatto atteso:** niente più 404 su robots e sitemap, anteprime nei social.

### [08] Fase 6 — Nuove funzioni
- **File coinvolti:** `src/lib/sphere-v2/tonight.ts` (+test), `src/components/sphere-v2/TonightPanel.tsx` (creati), `src/components/sphere-v2/{SemanticSphereV2,SphereFiltersV2,DetailPanelV2}.tsx`, `src/components/sphere-v2/sphere-v2.css`, `src/lib/graph/traversal.ts` (+test), `docs/areas/feature-sphere/sfera-v2.md`
- **Tipo operazione:** nuova funzionalità
- **Macroarea:** [feature-sphere]
- **Descrizione:** 6.1 (D5) "Stasera cosa guardo": tre proposte dai nodi già caricati (filtri abbonamenti e durata, rilevanza, prossime tappe, varietà, "Altri 3"), pannello in vetro / bottom sheet, stati vuoti, accessibilità; provato nel browser su desktop e mobile (proposte, "Altri 3", filtri, Esc, apertura del film). 6.2 "Perché questo film?": percorso più forte da un pilastro o da un "Mi piace" in al massimo due passaggi, film del percorso cliccabili; provato su un film di Affinità, uno di Scoperta e un pilastro (niente blocco).
- **Impatto atteso:** dalla sfera a cosa guardare stasera, e un motivo leggibile per ogni film proposto.

### [09] Fase 7 — Test end-to-end e CI
- **File coinvolti:** `playwright.config.ts`, `e2e/public.e2e.ts`, `e2e/sphere.e2e.ts`, `.github/workflows/ci.yml` (creati), `package.json`, `package-lock.json` (`@playwright/test`, script `test:e2e`), `.env.example` (`E2E_EMAIL`, `E2E_PASSWORD`), `.gitignore` (report di Playwright), `src/components/sphere-v2/SphereFiltersV2.tsx` (`aria-label` del pulsante "Stasera"), `docs/areas/sviluppo-strumenti/{pipeline-deploy,scripts-configurazione}.md`
- **Tipo operazione:** configurazione / test
- **Macroarea:** [sviluppo-strumenti]
- **Descrizione:** Playwright contro `npm run build && npm start` (porta 3200); prove pubbliche (login da tastiera, pagine pubbliche, redirect, robots/sitemap/manifest, immagine OG) e prove con login che si saltano senza credenziali; CI con lint, tipi, test e build, e2e solo con i secret. In locale (Chrome di sistema, nessun download di browser): 9 superate, 2 saltate. Le prove con login non sono state eseguite: non c'è un account di prova.
- **Impatto atteso:** regressioni visibili prima del merge.

### [10] Traduzione dei 92 temi
- **File coinvolti:** `scripts/data/theme-translations.csv` (creato), `supabase/migrations/20261204000100_theme_translations_data.sql` (generato)
- **Tipo operazione:** dati
- **Macroarea:** [feature-redazione]
- **Descrizione:** l'utente ha esportato i temi (`export-themes.mjs`: 92 temi distinti); traduzioni brevi in minuscolo tranne i nomi propri (es. "Crude humor and satire" → "umorismo crudo e satira"), migrazione generata con `theme-translations-sql.mjs` (`INSERT … ON CONFLICT DO UPDATE`). Da rivedere e applicare a mano.
- **Impatto atteso:** temi in italiano nella sfera e su `/cinema` dopo le due migrazioni.

### [11] Collegamenti automatici come proposte
- **File coinvolti:** `supabase/migrations/20261205000000_edge_proposals.sql`, `src/components/admin/EdgeProposals.tsx` (creati), `src/app/actions/editorial_edges.ts`, `src/app/admin/collegamenti/page.tsx`, `scripts/auto-link-films.mjs`, `src/types/supabase.ts`, `docs/areas/amministrazione/pannello-controllo-admin.md`, `docs/areas/sviluppo-strumenti/scripts-configurazione.md`
- **Tipo operazione:** nuova funzionalità
- **Macroarea:** [amministrazione, feature-redazione, sviluppo-strumenti]
- **Descrizione:** tabella `edge_proposals` separata da `editorial_edges` (la sfera non cambia); sezione "Proposte da approvare" in `/admin/collegamenti` con Approva/Rifiuta e motivazione modificabile; `auto-link-films.mjs --propose [--apply]`, che non ripropone le coppie già proposte o rifiutate. Provato in dry-run contro un PostgREST finto; la pagina admin non è stata aperta (serve la verifica OTP).
- **Impatto atteso:** la redazione decide quali collegamenti automatici entrano nella sfera.

### [12] Redazione e sfera collegate
- **File coinvolti:** `supabase/migrations/20261205000100_article_films.sql`, `src/components/admin/ArticleFilmsPicker.tsx` (creati), `src/components/admin/ArticleForm.tsx`, `src/app/admin/redazione/[id]/page.tsx`, `src/app/actions/{editorial,graph}.ts`, `src/app/redazione/[slug]/page.tsx`, `src/app/sphere/page.tsx`, `src/components/profile/SphereWithProfile.tsx`, `src/components/sphere-v2/{SemanticSphereV2,DetailPanelV2}.tsx`, `sphere-v2.css`, `src/types/{graph,supabase}.ts`, `docs/areas/feature-redazione/gestione-contenuti.md`
- **Tipo operazione:** nuova funzionalità
- **Macroarea:** [feature-redazione, feature-sphere, amministrazione]
- **Descrizione:** film citati scelti nel modulo articolo (`article_films`); nella pagina dell'articolo aprono la sfera (`/sphere?film=<id>`); nella scheda del film "Ne abbiamo parlato". Provato in locale: apertura da `?film=` (film presente e assente), pagina articolo senza errori prima della migrazione.
- **Impatto atteso:** articoli e sfera si richiamano a vicenda.

### [13] /cinema: ricerca per qualsiasi comune
- **File coinvolti:** `scripts/build-comuni.mjs`, `public/data/comuni.json`, `src/lib/cinema/comuni.ts` (+test), `src/components/cinema/ComuneSearch.tsx` (creati), `src/components/cinema/CinemaFinder.tsx`, `docs/areas/feature-cinema/{feature-cinema,film-al-cinema}.md`
- **Tipo operazione:** nuova funzionalità
- **Macroarea:** [feature-cinema]
- **Descrizione:** elenco statico dei 7892 comuni da OpenStreetMap (script lanciato una volta: solo letture pubbliche da Overpass), scaricato dal browser solo quando serve; casella con suggerimenti accessibile da tastiera al posto del menu dei capoluoghi. La posizione e la ricerca restano nel dispositivo.
- **Impatto atteso:** anche chi vive in un piccolo comune trova la sala più vicina.

### [14] "La mia sfera" da condividere
- **File coinvolti:** `src/lib/share/my-sphere.ts` (+test), `src/app/api/share/my-sphere/route.tsx`, `src/components/profile/ShareSphereButton.tsx` (creati), `src/components/profile/{ProfileModal.tsx,profile.css}`, `docs/areas/feature-sphere/profilo-utente.md`
- **Tipo operazione:** nuova funzionalità
- **Macroarea:** [feature-sphere]
- **Descrizione:** immagine PNG del percorso dell'utente (pilastri, tappe, "Sei qui"), solo titoli di film, generata su richiesta per l'utente autenticato; pulsante nel profilo con condivisione nativa o download. Verificata la route in locale (PNG 1080×1350, 221 KB, nessuna cache condivisa); il pulsante non è stato premuto (avrebbe scaricato un file).
- **Impatto atteso:** il percorso nella sfera si può mostrare sui social.

### [15] Lista "Da vedere" con avvisi e notifiche
- **File coinvolti:** `supabase/migrations/20261205000200_watchlist_push.sql`, `src/lib/watchlist/{alerts.ts,alerts.test.ts,cinema.server.ts}`, `src/lib/push.server.ts`, `src/app/actions/watchlist.ts`, `src/app/api/push/subscription/route.ts`, `src/app/api/cron/watchlist-alerts/route.ts`, `src/components/profile/{ProfileWatchlist,PushAlertsToggle}.tsx`, `public/sw.js` (creati); `src/app/actions/graph.ts`, `src/components/sphere-v2/{SemanticSphereV2,DetailPanelV2}.tsx`, `sphere-v2.css`, `src/components/profile/{ProfileModal.tsx,profile.css}`, `src/lib/config.ts`, `src/proxy.ts`, `src/types/graph.ts`, `vercel.json`, `.env.example`, `package.json` (`web-push`, `@types/web-push`), documentazione
- **Tipo operazione:** nuova funzionalità
- **Macroarea:** [feature-sphere, infrastruttura, sviluppo-strumenti]
- **Descrizione:** lista "Da vedere" (pulsante nella scheda, scheda nel profilo), avvisi quando un film diventa incluso in un abbonamento dell'utente o arriva in sala, nell'app all'apertura della sfera e con notifiche push della PWA tramite un controllo giornaliero pianificato. Provato in locale senza scrivere: pulsante nella scheda, scheda del profilo e stati "non ancora attivi" prima della migrazione, route giornaliera che rifiuta le richieste senza `CRON_SECRET`. La prova ha trovato un bug (`web-push` 4 non ha l'export di default), corretto. Invio reale delle notifiche non provato: servono migrazione e chiavi VAPID. `npm audit`: 29 vulnerabilità già presenti prima, nessuna nuova.
- **Impatto atteso:** un motivo per tornare: "il film che volevi vedere ora è sul tuo abbonamento".

### [16] Messa in opera sul database (su richiesta dell'utente, 07-12-2026)
- **File coinvolti:** nessun file di codice; database di produzione; `.env.local` (non versionato); `docs/session-current.md`
- **Tipo operazione:** dati / configurazione
- **Macroarea:** [infrastruttura, feature-redazione, amministrazione]
- **Descrizione:** l'utente ha chiesto di procedere in automatico. Eseguito con il `SUPABASE_ACCESS_TOKEN` di `.env.local` (Management API, una migrazione per volta, non `db push`):
  - applicate `20261205000000_edge_proposals.sql`, `20261205000100_article_films.sql`, `20261205000200_watchlist_push.sql`; verificate tabelle, RLS, policy, nomi delle chiavi esterne e accesso dall'API;
  - `auto-link-films.mjs --relabel`: prova (186 label, tutte automatiche, nessuna della redazione), scrittura 186/186, nuova prova con 0 rimaste;
  - `auto-link-films.mjs --propose`: con i parametri predefiniti 0 proposte (ogni film ha già 4 collegamenti); con `--per-film=6` 79 proposte tematiche, salvate in attesa in `edge_proposals` (non entrano nella sfera finché la redazione non le approva); un nuovo lancio non ne ricrea;
  - regista di *GoodFellas* corretto in Martin Scorsese (prima Robert De Niro);
  - chiavi VAPID generate e scritte solo in `.env.local` (contatto `mailto:nozapp.redazione@gmail.com`), verificate.
- **Impatto atteso:** proposte, film citati e lista "Da vedere" attivi; label automatiche in italiano nel database.

## Problemi aperti
- [x] Migrazioni delle traduzioni, `--relabel` e `fix-directors` fatti (traduzioni e registi dall'utente, label il 07-12).
- [x] Merge di `miglioramenti-dic-2026` su `main` (07-12-2026, `c95244a`): CI verde, deploy di produzione riuscito, controllo del sito pubblico ok.
- [ ] **Da fare a mano**: copiare su Vercel `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` da `.env.local` e verificare `CRON_SECRET`; secret su GitHub per la CI; merge del branch su `main`.
- [x] 79 proposte approvate il 07-12-2026 su richiesta dell'utente, in un'unica operazione SQL (archi inseriti e proposte `approved`, nessuna coppia doppia): `editorial_edges` passa da 188 a 267 archi; gli id dei nuovi archi sono in `scripts/auto-links-2026-12-07-18-01-52.json` (locale, ignorato da git), così `--relabel` e `--rollback` li riconoscono. Sfera del profilo di prova: da 6/17/25 a 6/22/36 film, percorso invariato (12 tappe).
- [x] Registi corretti il 07-12-2026 (attore protagonista al posto del regista, trovati confrontando `films.director` con `film_actors`): *GoodFellas* → Martin Scorsese, *Glass Onion* → Rian Johnson, *Kill Bill: Vol. 1* → Quentin Tarantino, *Once Upon a Time… in Hollywood* → Quentin Tarantino, *Se7en* → David Fincher, *WALL·E* → Andrew Stanton. Restano nel controllo solo registi che compaiono davvero nel cast (camei e voci).
- [ ] 3.4 (funzione Postgres `get_personalized_graph`) non fatto: nessun Postgres né Supabase CLI in locale per provarla.
- [ ] Prove end-to-end con login non eseguite: serve un account di prova (`E2E_EMAIL`, `E2E_PASSWORD`).
- [ ] `package.json` dichiara React 18 (`^18`) con Next 16: da allineare in una sessione dedicata (non toccato).
- [ ] Componenti shadcn in `src/components/ui/` (`button`, `card`, `form`, `input`, `label`, `tabs`) non usati da nessuna pagina: con loro si potrebbero togliere `@radix-ui/*`, `react-hook-form`, `class-variance-authority`. Lasciati: erano inutilizzati già prima della rimozione della v1.
- [ ] **Traduzioni dei temi**: nessun elenco dei temi in file locali. Lanciare `node scripts/export-themes.mjs`, tradurre `scripts/out/themes.csv` (o rimandarlo all'agente) e salvarlo in `scripts/data/theme-translations.csv`, poi `node scripts/theme-translations-sql.mjs`.
- [ ] `scripts/editorial-edges-labels.sql` contiene per esteso la label offensiva da azzerare (serve per il `WHERE`): ora è versionato. Valutare se lanciarlo e poi rimuovere il file.

## Note
Verifiche del 05-12-2026 (dopo le idee 11–15): lint 0 errori e 37 avvisi, `npx tsc --noEmit` ok, `npm test` 151/151, `npm run test:e2e` (con build) 9 superate e 2 saltate. Nessuna scrittura sul database di produzione: solo letture dell'app in locale e letture pubbliche da Overpass per l'elenco dei comuni.
Verifiche finali (04-12-2026): `npm run lint` 0 errori e 37 avvisi (erano 41), `npx tsc --noEmit` ok, `npm test` 138/138 (erano 89), `npm run build` ok, `npm run test:e2e` 9 superate e 2 saltate. Nessuna operazione sul database di produzione: solo letture dell'app in locale da utente già loggato; script provati contro un PostgREST finto; nessun `--apply`, nessuna migrazione applicata, nessun push.
