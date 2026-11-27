---
titolo: "Sessione corrente"
tipo: session
data-creazione: 26-11-2026
data-aggiornamento: 27-11-2026
agente: —
stato: aperta
---

# Sessione corrente

## Obiettivo sessione
Allineare la documentazione in `docs/` allo stato reale del codice: correggere le discrepanze rilevate e documentare le parti non ancora coperte. Poi correggere i problemi emersi dall'audit del 26-11-2026 (prompt `fix-audit-26-11-2026.md`, fasi 1–5).

## Modifiche apportate

### [01] Archiviazione sessione 02 (Aggiornatore)
- **File coinvolti:** `docs/sessions/session02-03-04-2026.md` (creato), `docs/session-manager.md`, `docs/session-current.md`
- **Tipo operazione:** archiviazione
- **Macroarea:** [global]
- **Descrizione:** La sessione del 03-04-2026 era rimasta aperta. Archiviata come sessione 02, aggiunta la riga in session-manager, session-current reinizializzato.
- **Impatto atteso:** Registro sessioni coerente prima di iniziare nuovo lavoro.

### [02] Correzione discrepanze documentazione/codice
- **File coinvolti:** `docs/areas/autenticazione/{autenticazione,gestione-profili}.md`, `docs/areas/amministrazione/{amministrazione,gestione-permessi}.md`, `docs/areas/infrastruttura/{gestione-database-cache,supabase-ssr-integration}.md`, `docs/areas/architettura-core/{struttura-nextjs,configurazioni-globali,design-tokens}.md`, `docs/areas/interfaccia-utente/{interfaccia-utente,tematizzazione-branding}.md`, `docs/areas/feature-redazione/gestione-contenuti.md`, `docs/areas/feature-onboarding/{feature-onboarding,flusso-wizard-onboarding,configurazione-profilo-iniziale}.md`, `docs/areas/sviluppo-strumenti/{sviluppo-strumenti,scripts-configurazione,pipeline-deploy}.md`, `docs/areas/onboarding/onboarding.md`, `docs/project-index.md`, `.env.example`
- **Tipo operazione:** aggiornamento
- **Macroarea:** [autenticazione, amministrazione, infrastruttura, architettura-core, interfaccia-utente, feature-redazione, feature-onboarding, sviluppo-strumenti, global]
- **Descrizione:** `profiles` → `public.users`; matrice ruoli/rotte e cookie `admin_session`; nomi tabelle reali; `proxy.ts` come middleware Next 16; fasi reali dell'onboarding e salvataggio via API; percorso del logo e font Google; rimossi `dataset/` e `scripts/` inesistenti; variabili d'ambiente mancanti aggiunte a `.env.example`; `onboarding/onboarding.md` trasformato in rimando.
- **Impatto atteso:** Documentazione affidabile come base per il prossimo sviluppo.

### [03] Nuove sezioni (Relatore)
- **File coinvolti:** `docs/areas/infrastruttura/api-routes.md`, `docs/areas/feature-sphere/profilo-utente.md`, `docs/areas/architettura-core/pagine-istituzionali.md`, `docs/areas/feature-redazione/cinema-in-sala.md` (creati); `docs/areas/feature-sphere/{feature-sphere,interazioni-utente-3d}.md`, `docs/areas/infrastruttura/infrastruttura.md`, `docs/areas/architettura-core/architettura-core.md`, `docs/areas/feature-redazione/feature-redazione.md` (indici aggiornati)
- **Tipo operazione:** creazione
- **Macroarea:** [infrastruttura, feature-sphere, architettura-core, feature-redazione]
- **Descrizione:** Documentati gli endpoint `/api/onboarding/*` e `/api/admin/sync-streaming`, il modale profilo e le sue Server Actions, gli overlay della sfera, le pagine Manifesto/Archivio/Contatti/Conferma e la gestione dei film in sala con il carosello.
- **Impatto atteso:** Copertura completa delle parti del codice prima non mappate.

### [04] Audit del sito in produzione
- **File coinvolti:** `docs/audit/audit-sito-26-11-2026.md`, `docs/audit/screenshots/*` (26 schermate)
- **Tipo operazione:** creazione
- **Macroarea:** [global]
- **Descrizione:** Navigazione completa di nozapp.vercel.app da utente loggato (desktop e mobile). Rilevati 7 problemi bloccanti (accesso admin, font bloccati dalla CSP, cover rotte, regista errato, click sui nodi, revalidate della sfera, manifest PWA) più errori visivi, contenuti segnaposto e accessibilità. Pannello admin e onboarding non verificati.
- **Impatto atteso:** Lista di correzioni prioritizzata per la prossima fase.

### [05] Fix audit — Preparazione strumenti
- **File coinvolti:** `package.json` (script `lint` → `eslint .`), `eslint.config.mjs` (creato), `vitest.config.mts` (creato)
- **Tipo operazione:** configurazione
- **Macroarea:** [sviluppo-strumenti]
- **Descrizione:** `next lint` non esiste in Next 16 ed ESLint 9 non legge `.eslintrc.json`: creata la config flat con `eslint-config-next`. Baseline lint: 117 errori preesistenti; a fine lavoro 101 (nessun errore nuovo). Alias `@` per Vitest.
- **Impatto atteso:** `npm run lint` e `npm test` funzionanti.

### [06] Fix audit — Fase 1: bloccanti
- **File coinvolti:** `src/app/layout.tsx`, `src/app/globals.css`, `tailwind.config.ts`, `src/components/sphere.css`, `src/app/(auth)/login/page.tsx`, ~25 componenti/pagine con classi font (`font-cormorant`, `font-fragment`); `src/proxy.ts`; `src/hooks/useSphereEngine.ts`; `src/app/actions/movies.ts`, `src/components/SemanticSphere.tsx`, `src/components/sphere/MovieDetailPanel.tsx`; `src/lib/image-hosts.ts` (+test), `src/components/ui/CoverPlaceholder.tsx`, `src/components/home/EditorialSection.tsx`, `src/app/archivio/page.tsx`, `src/app/redazione/[slug]/page.tsx`, `src/components/admin/ArticleForm.tsx`, `src/app/actions/editorial.ts`, `next.config.mjs`; `scripts/fix-directors.mjs`; `supabase/migrations/20261126000000_fix_article_cover_urls.sql`, `supabase/migrations/20261126000100_align_missing_schema.sql`, `src/types/supabase.ts`
- **Tipo operazione:** correzione
- **Macroarea:** [architettura-core, interfaccia-utente, infrastruttura, feature-sphere, feature-redazione, amministrazione, sviluppo-strumenti]
- **Descrizione:** font via `next/font/google` (CSP invariata); matcher del proxy esclude manifest/robots/sitemap/statici; soglia 5 px tra click e drag (mouse e touch); interazioni film ottimistiche senza `revalidatePath`; placeholder e validazione delle cover, host Supabase Storage e TMDB nei `remotePatterns`; script TMDB per i registi (dry-run di default); migrazioni per cover non valide e schema mancante; tipi Supabase allineati.
- **Impatto atteso:** font corretti ovunque, click affidabile sui nodi, niente ricarichi della sfera, nessun 400 sulle cover.

### [07] Fix audit — Fase 2: sfera e pannello film
- **File coinvolti:** `src/hooks/useSphereEngine.ts`, `src/components/sphere.css`, `src/components/SemanticSphere.tsx`, `src/components/sphere/MovieDetailPanel.tsx`, `src/components/sphere/ShellNavigator.tsx`, `src/components/profile/SphereWithProfile.tsx`
- **Tipo operazione:** correzione
- **Macroarea:** [feature-sphere]
- **Descrizione:** messaggio per gusci vuoti; layout dedicato per ≤ 3 nodi e archi sulla superficie (mai dal centro); etichette più grandi e contrastate, sopra il nodo e dentro il viewport; titolo del pannello a capo, timbro nel flusso, velo sul poster; `aria-label` sui pulsanti dei gusci; `cancelAnimationFrame` nel cleanup.
- **Impatto atteso:** sfera leggibile anche con pochi nodi.

### [08] Fix audit — Fase 2b: onboarding e profilo
- **File coinvolti:** `src/lib/streaming-services.ts` (+test), `src/components/onboarding/{types.ts,OnboardingFlow.tsx,ConfirmPhase.tsx,onboarding.css.ts}`, `src/components/profile/{ProfileStreaming.tsx,ProfileModal.tsx,profile.css}`, `src/lib/actions/profile_actions.ts`, `src/app/api/onboarding/complete/route.ts`
- **Tipo operazione:** correzione
- **Macroarea:** [feature-onboarding, feature-sphere]
- **Descrizione:** lista streaming unica (ID = nomi API, alias per i vecchi ID, Sky con etichetta "Sky / NOW"); riserve oltre i 6 pilastri; paese "Non specificato", etichette collegate, riga privacy; ordine "Quasi finito"/"Ultimo passo"; contatori con spazi e plurali; brand NoZapp; modale profilo opaco, etichette nascoste, caricamento solo da aperto e senza errore durante i redirect.
- **Impatto atteso:** abbonamenti coerenti tra onboarding, profilo e pannello film.

### [09] Fix audit — Fase 2c: pannello admin
- **File coinvolti:** `src/app/actions/editorial_edges.ts`, `src/components/admin/{EdgeEditorForm.tsx,GraphOverview.tsx,PlatformStatus.tsx,CinemaForm.tsx,ArticleForm.tsx}`, `src/lib/edge-label.ts` (+test), `scripts/editorial-edges-labels.sql`, `src/app/admin/{page.tsx,collegamenti/page.tsx,impostazioni/page.tsx,analisi/page.tsx,utenti/page.tsx,redazione/page.tsx}`, `src/app/actions/{admin_analytics.ts,admin_users.ts,cinema.ts,editorial.ts}`, `src/lib/{article-analytics.ts,age.ts,author.ts,slug.ts}` (+test)
- **Tipo operazione:** correzione / nuova funzionalità
- **Macroarea:** [amministrazione, feature-redazione]
- **Descrizione:** join film oggetto/array negli archi; panoramica del grafo (totale, film senza archi, ricerca per label, eliminazione con conferma); validazione label; script SQL per la label offensiva (non eseguito); host immagini validati in ArticleForm/CinemaForm; dashboard con soli dati reali e pulsante Aggiorna; tracciamento letture in `article_analytics`; fascia "Under 18"; impostazioni nascoste e in sola lettura; OTP per eliminare utenti, blocco auto-eliminazione e ultimo admin; ordinamento e autore unificato; prefisso URL reale; anteprima Markdown.
- **Impatto atteso:** la redazione può gestire il grafo e i dati del pannello sono affidabili.

### [10] Fix audit — Fase 3: contenuti, link e pagine
- **File coinvolti:** `src/app/contatti/page.tsx`, `src/lib/site-contacts.ts`, `src/components/layout/Footer.tsx`, `src/app/redazione/page.tsx`, `src/app/privacy/page.tsx`, `src/app/cookie/page.tsx`, `src/components/legal/LegalDraftPage.tsx`, `src/lib/supabase/middleware.ts` (+test), `src/app/{manifesto,archivio}/page.tsx`, `src/app/redazione/[slug]/page.tsx`, `src/app/layout.tsx`
- **Tipo operazione:** correzione / creazione
- **Macroarea:** [architettura-core, feature-redazione, infrastruttura]
- **Descrizione:** D1 pagine pubbliche; D2 email coerenti; D3 social, newsletter e team nascosti con TODO; D4 Privacy/Cookie in bozza con avviso; "© NoZapp"; slug NFD (D5, slug esistenti invariati); `generateMetadata` per gli articoli e metadata statici delle pagine.
- **Impatto atteso:** niente link morti né placeholder, pagine condivisibili.

### [11] Fix audit — Fase 4: accessibilità e layout
- **File coinvolti:** `src/app/layout.tsx` (`lang="it"`), `src/app/(auth)/login/page.tsx`, `src/components/layout/{BackToTop.tsx,Header.tsx,Footer.tsx}`, `src/app/sphere/page.tsx`, `src/components/home/NowShowingCarousel.tsx`
- **Tipo operazione:** correzione
- **Macroarea:** [autenticazione, interfaccia-utente]
- **Descrizione:** login con `htmlFor`/`id`, `aria-label` sui toggle password, schede `role="tab"`, "Password dimenticata?" solo in vista Login, "Reimposta password"; back-to-top in basso a destra sopra la nav mobile; padding con safe area sotto i contenuti della home; nav nascosta sopra il footer (evento `footer-visibility`); id del carosello non più `NaN`.
- **Impatto atteso:** login accessibile da tastiera e screen reader, nessuna sovrapposizione.

### [12] Fix audit — Fase 5: sicurezza e igiene
- **File coinvolti:** `src/lib/supabase/middleware.ts`, `src/lib/admin-session.ts` (+test), `src/app/actions/admin_auth.ts`, `src/lib/config.ts`, `.env.example`, `src/proxy.ts`
- **Tipo operazione:** sicurezza
- **Macroarea:** [infrastruttura, amministrazione]
- **Descrizione:** rimossi i `console.log` con email/ID; errore esplicito se il ruolo non è determinabile (niente fallback silenzioso su `base`); cookie `admin_session` firmato HMAC-SHA256 `userId.scadenza.firma` verificato dal middleware; nuove variabili `ADMIN_SESSION_SECRET` e `NEXT_PUBLIC_SITE_URL`; `_vercel` escluso dal proxy.
- **Impatto atteso:** cookie admin non falsificabile, log senza dati personali.

### [13] Fix audit — Documentazione
- **File coinvolti:** `docs/areas/sviluppo-strumenti/scripts-configurazione.md`, `docs/areas/infrastruttura/supabase-ssr-integration.md`, `docs/areas/amministrazione/{gestione-permessi,pannello-controllo-admin}.md`, `docs/areas/architettura-core/{design-tokens,pagine-istituzionali}.md`, `docs/areas/interfaccia-utente/tematizzazione-branding.md`, `docs/areas/feature-sphere/{interazioni-utente-3d,algoritmo-posizionamento,motore-grafico-threejs,profilo-utente}.md`, `docs/areas/feature-onboarding/flusso-wizard-onboarding.md`, `docs/areas/feature-redazione/gestione-contenuti.md`, `docs/project-index.md`, `docs/audit/audit-sito-26-11-2026.md`
- **Tipo operazione:** aggiornamento
- **Macroarea:** [global]
- **Descrizione:** sezioni allineate alle correzioni; checklist "Stato correzioni" nel file di audit.
- **Impatto atteso:** documentazione coerente con il codice.

### [14] Script registi — fonte Wikidata
- **File coinvolti:** `scripts/fix-directors.mjs`, `docs/areas/sviluppo-strumenti/scripts-configurazione.md`
- **Tipo operazione:** nuova funzionalità
- **Macroarea:** [sviluppo-strumenti]
- **Descrizione:** aggiunta l'opzione `--source=wikidata` (SPARQL, nessuna chiave) in alternativa a TMDB: 25 titoli per query, label en/it/mul, regista P57, esclusione di serie, episodi e videogiochi, confidenza dalla differenza di anno. Provata su film noti (Shawshank, Parasite, Dark Knight, In the Mood for Love, Spirited Away, i due Dune, titoli italiani): registi corretti, titoli inesistenti marcati `nessuna`.
- **Impatto atteso:** correzione dei registi possibile senza account TMDB.

### [15] Punti aperti, lint e revisione UI
- **File coinvolti:** `package.json`/`package-lock.json` (nome `nozapp`, `@tailwindcss/typography`), `tailwind.config.ts`, `src/app/globals.css`, `src/app/not-found.tsx` (creato), `src/hooks/useSphereEngine.ts`, `src/hooks/use-is-mobile.ts`, `src/components/SemanticSphere.tsx`, `src/components/sphere.css`, `src/components/sphere/{SphereUIOverlays,MovieDetailPanel}.tsx`, `src/components/profile/{ProfileModal,ProfileLovedFilms,ProfileStreaming}.tsx`, `src/components/profile/profile.css`, `src/lib/actions/profile_actions.ts`, `src/components/layout/{Footer,RouteProgress}.tsx`, `src/components/home/{NowShowingCarousel,EditorialSection}.tsx`, `src/components/animations/ScrollReveal.tsx`, `src/app/(auth)/login/page.tsx`, `src/app/{manifesto,contatti,archivio,redazione}/page.tsx`, `src/app/redazione/[slug]/page.tsx`, `src/lib/article-analytics.ts`, `src/lib/utils.ts`, ~30 file per i tipi (`any` → tipi reali), `docs/areas/onboarding/` (eliminata)
- **Tipo operazione:** correzione / revisione UI
- **Macroarea:** [feature-sphere, interfaccia-utente, feature-redazione, architettura-core, sviluppo-strumenti]
- **Descrizione:** punti aperti (Manifesto più leggibile, avatar con il nome, niente prefetch verso pagine riservate, nome pacchetto, cartella docs obsoleta); lint da 117 a 0 errori, tra cui un bug reale (hook condizionali nel carosello del profilo); revisione navigata della UI in locale da utente loggato. Correzioni: etichette della sfera (indici al posto degli id, sovrapposizioni, nodi fuori schermo, header, pannello), autorotazione che non si fermava sul primo nodo, contenitore della sfera che scorreva al clic sui gusci, pannello mobile con la linea di strappo sopra i pulsanti, articoli senza stile (plugin typography mancante) e in un font diverso dai titoli, pagina 404, modulo di registrazione tagliato su schermi bassi, contrasto di footer e stati vuoti, "riduci movimento", tracciamento letture disattivato fuori produzione.
- **Impatto atteso:** sfera leggibile e cliccabile, articoli formattati, nessun errore di lint.

## Problemi aperti
- [ ] **Da fare a mano**: applicare le migrazioni `20261126000000_fix_article_cover_urls.sql` e `20261126000100_align_missing_schema.sql`; impostare `ADMIN_SESSION_SECRET` (≥ 32 caratteri) e `NEXT_PUBLIC_SITE_URL` su Vercel; lanciare `scripts/fix-directors.mjs` (prima in dry-run) e `scripts/editorial-edges-labels.sql`.
- [ ] Grafo `editorial_edges` scarno (gusci quasi vuoti): lavoro redazionale, ora supportato dalla panoramica in `/admin/collegamenti`.
- [ ] Temi dei film in inglese sotto "Temi editoriali": dati da trattare a parte.
- [ ] Articolo scaduto su Wes Anderson con il titolo copiato da quello su Wong Kar-wai: da correggere dalla redazione.
- [ ] Privacy e Cookie sono bozze: serve il testo verificato da un professionista.
- [ ] Social, newsletter e team della redazione nascosti finché non ci sono URL, servizio e nomi reali (TODO D3 nel codice).
- [ ] Nomi degli ID streaming verificati solo sul codice: confrontarli con i `name` reali in `films.streaming_providers`.
- [ ] Pannello admin e onboarding non rivisti nel browser (admin: serve `ADMIN_SESSION_SECRET` in `.env.local` e l'OTP; onboarding: account già completato).

## Note
Voci 01–04: solo documentazione e `.env.example`. Voci 05–13: correzioni dell'audit sul codice. Nessuna operazione eseguita sul database di produzione: le correzioni ai dati sono migrazioni e script da lanciare a mano. Verifiche finali: `npx tsc --noEmit` ok, `npm test` 26/26, `npm run build` ok, `npm run lint` senza errori nuovi (101 preesistenti, erano 117).
