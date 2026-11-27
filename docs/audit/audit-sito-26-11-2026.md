---
titolo: "Audit sito in produzione — 26-11-2026"
tipo: audit
data-creazione: 26-11-2026
data-aggiornamento: 26-11-2026
agente: —
---

# Audit sito in produzione — nozapp.vercel.app

Navigazione completa del sito in produzione (desktop 1489×913 e mobile 375×812), con utente loggato.
Schermate in `docs/audit/screenshots/` (riferite come `[NN]`).

Priorità: **P1** = rotto/bloccante · **P2** = errore visibile o rischio · **P3** = rifinitura.

---

## P1 — Bloccanti

### 1. Accesso admin impossibile per l'account in uso
`/admin` reindirizza a `/sphere` [24]. Il middleware legge `users.role` e, se la query fallisce o il ruolo non è `admin`/`redattore`/`analista`, ricade su `base` **senza segnalarlo**.
- Verificare in Supabase il valore di `role` per l'account.
- `src/lib/supabase/middleware.ts`: il fallback silenzioso su `base` nasconde gli errori di query.
- Non esiste un link al pannello admin nell'header (il commento in `sphere/page.tsx` lo prevede).

### 2. Font Google bloccati dalla CSP
Console: lo stylesheet Google Fonts viola `style-src 'self' 'unsafe-inline'`. Cormorant Garamond, Fragment Mono e Playfair ricadono su Times/serif di sistema in **tutte** le pagine [10][16][18][22].
- Fix: caricare i font con `next/font/google` (oppure aggiungere `fonts.googleapis.com` a `style-src` e `fonts.gstatic.com` a `font-src` in `next.config.mjs`).

### 3. Immagini di copertina degli articoli rotte
`/_next/image` risponde **400** per tutte le cover [10][20][22][26]. Gli URL salvati sono pagine web (`https://unsplash.com/photos/...`), non file immagine, e `unsplash.com` non è tra i `remotePatterns` (c'è solo `images.unsplash.com`).
- Fix dati: sostituire `articles.cover_image` con URL diretti `images.unsplash.com/...` o caricare le immagini su Supabase Storage.
- Fix UI: placeholder quando l'immagine manca; su mobile oggi compare il testo `alt` dentro il riquadro grigio [26].

### 4. Campo "regista" contiene l'attore protagonista
In pannello film e profilo: Shawshank → "Tim Robbins", Parasite → "Song Kang-ho", Dark Knight → "Christian Bale", ecc. [08][13]. Errore nell'import di `films.director`. Va corretto il dataset/script di import e la colonna.

### 5. Click sui nodi della sfera poco affidabile
In `useSphereEngine.ts` `handleMouseMove` imposta `isDragging = true` a **qualsiasi** movimento con tasto premuto, anche di 0 px. Con trackpad o micro-movimenti il click viene scambiato per trascinamento e il nodo non si apre. In più la sfera ruota per inerzia, quindi il nodo si sposta tra pressione e rilascio.
- Fix: soglia minima (es. 4–5 px) prima di considerare il gesto un drag.

### 6. Ogni interazione con un film rigenera tutta la sfera
`upsertMovieInteraction` chiama `revalidatePath('/sphere')` → la pagina riesegue `getPersonalizedGraph()`, che consuma il rate limit **graph (10/ora)**. Con Upstash attivo, dopo ~10 click su Visto/Mi piace/Ignora la sfera va in errore "Troppe richieste". Il click ha anche fatto scorrere la pagina [09].
- Fix: niente `revalidatePath` (aggiornamento ottimistico lato client) o rate limit non applicato ai refresh.

### 7. `/manifest.json` reindirizza al login
Per utenti non loggati il manifest PWA arriva come HTML della pagina di login. Il matcher del proxy deve escludere `manifest.json` (e in generale i file statici di `public/`).

---

## P2 — Errori visibili / rischi

### Sfera
- **Gusci quasi vuoti**: profilo con 6 pilastri → solo 2 film in Affinità e **0 in Scoperta** [13][14]. Il grafo `editorial_edges` è troppo scarso. Scoperta mostra una sfera vuota senza alcun messaggio [14].
- **Linea verticale fissa al centro** [06][15][25]: con 2 nodi in Affinità la distribuzione Fibonacci li mette ai poli e l'arco li unisce passando per il centro. Serve un layout dedicato per N piccoli e archi curvi.
- **Etichette illeggibili**: testo piccolo, basso contrasto, sovrapposto al cerchio del nodo; nodi che si sovrappongono [06][07]. Su mobile le etichette escono dallo schermo [25].
- **Pannello film** [07][08]:
  - titolo troncato ("The Shawshank Red…");
  - timbro "NOZAPP PREMIÈRE" sovrapposto al titolo e ai pulsanti ↓ ×;
  - testo poco leggibile sopra il poster;
  - temi in inglese ("Brutal, violent prison drama") sotto l'etichetta "Temi editoriali" in italiano.
- **Pulsanti dei gusci senza nome accessibile** (solo pallini colorati).

### Contenuti segnaposto e link morti
- **Redazione**: 4 membri "Nome Cognome" con avatar vuoti [18][19].
- **Footer**: Privacy, Cookie e icone social puntano a `#` [12]. Mancano pagine **Privacy e Cookie policy** (obbligatorie per un sito con account e analytics).
- **Newsletter**: il campo email non è in un form e il pulsante "Iscriviti" non fa nulla [12].
- **Contatti**: testo `nozapp.comemrcial@gmail.com` (refuso) con link `mailto:info@nozapp.com`; `nozapp.redazione@gmail.com` → `mailto:redazione@nozapp.com` [23]. Letterboxd/Twitter/Substack senza link.
- **Ora al Cinema** vuoto ("Programmazione in aggiornamento") [11].

### Articoli
- **Slug con accenti persi**: "Fuori campo: ciò che… perché è tutto" → `fuori-campo-ci-che-il-cinema-non-mostra-e-perch-tutto`. Serve normalizzare (NFD + rimozione diacritici) prima di generare lo slug.
- **SEO assente**: titolo pagina sempre "NoZapp", description sempre "Entra nella Sfera Semantica" anche negli articoli. Manca `generateMetadata`.
- Autore "Redazione" / "redazione nozapp" con maiuscole diverse.

### Login e accessibilità
- Etichette dei campi non collegate agli input (`for`/`id` mancanti) [01][02].
- Pulsanti "mostra password" senza nome; schede Login/Registrazione sono `div` non focalizzabili.
- Link "Password dimenticata?" invisibile ma presente e focalizzabile nella scheda Registrazione [03].
- `lang="en"` su un sito in italiano; titolo "Reset Password" in inglese [04].
- Nessuna pagina accessibile senza login (Manifesto, Contatti, Archivio, articoli): da decidere se è voluto, ma limita SEO e condivisione dei link.

### Layout
- **Back-to-top** al centro della pagina sopra il testo [17][19][21][23].
- Su mobile la barra di navigazione in basso copre il contenuto [26].
- Sul desktop la nav laterale chiara si sovrappone al footer scuro [12].
- Footer: "© 2026 Semantic Sphere" mentre il brand è NoZapp.

### Sicurezza / igiene
- Il middleware scrive su `console.log` email e ID utente a ogni richiesta (dati personali nei log Vercel).
- Cookie `admin_session` con valore fisso `verified`, non firmato.
- La password admin è stata condivisa in chat: **cambiarla**.

---

## P3 — Rifiniture
- Body text del Manifesto molto piccolo rispetto ai titoli [17].
- Dati personali nel profilo: "Stato" mostra "Italia" anche se non impostato? (da verificare sul DB).
- Avatar profilo con iniziali dell'email ("PI") invece del nome utente [13].
- Numerose richieste `/login` abortite in pagina di login (prefetch dei link verso pagine protette).

---

## Onboarding (verificato dopo reset dell'account) [27]–[36]
Flusso completo funzionante: 3 gruppi da 5 film → pilastri → streaming → dati personali → `POST /api/onboarding/complete` 200 → sfera. Dati salvati correttamente nel profilo.

**P2**
- **Servizi streaming non allineati tra onboarding e profilo**: l'onboarding ne propone 12 (anche Paramount+, Crunchyroll, Discovery+, Infinity+) [32], il profilo solo 8 [13]. Chi sceglie uno dei 4 in più non può più gestirlo dal profilo.
- **Logo Sky con etichetta "Now"** nell'onboarding [32], mentre nel profilo è "Sky": probabile ID diverso, con il rischio che l'abbonamento non venga riconosciuto nel pannello film.
- **Pilastri limitati a 6 senza dirlo**: amando 9 film ne vengono presi i primi 6 in ordine; gli altri 3 si vedono solo cliccando "sostituisci" [30][31].
- **Paese preimpostato su "Italia"** [33]: viene salvato anche se l'utente non lo sceglie. Serve un'opzione "Non specificato".
- **Nessuna informativa sui dati personali** (data di nascita, genere, paese) nel passaggio "Un tocco di realtà" [33].
- **Ordine dei passaggi incoerente**: "Ultimo passo" (streaming) [32] arriva prima di "Quasi finito" (dati personali) [33].
- **Regista sbagliato** anche nelle card dell'onboarding (vedi P1 n. 4) [28].
- **Errore console** `[Profile] Failed to load: An unexpected response was received from the server` quando il modale profilo resta montato durante un redirect (reset/onboarding).

**P3**
- Contatore "3AMATI · 1SCARTATI" senza spazi [29].
- Titolo del film ripetuto: sovrapposto al poster (che ha già il titolo grafico) e sotto la card [30].
- Brand diverso: "La Sfera Semantica" / "Semantic Sphere · Onboarding" invece di NoZapp [27][28].
- Font dell'onboarding in fallback Georgia (stesso problema CSP, P1 n. 2).

## Altro emerso nel secondo giro
- **Modale profilo**: i cerchi e le etichette della sfera trapelano sopra/attraverso il modale [36]. Problema di z-index o di trasparenza del pannello.
- **Admin**: dopo l'aggiornamento del ruolo nel DB compare il link "Verifica Amministratore" nella nav. Il punto P1 n. 1 è risolto lato dati; resta da fare il giro del pannello (serve l'OTP inserito dall'utente).
- **Gusci**: anche con pilastri diversi Affinità resta a 2 film e Scoperta a 0 [35]: conferma che il grafo `editorial_edges` è troppo scarno.

## Pannello admin [37]–[47]
Visitate tutte le sezioni in sola lettura (nessun dato salvato o cancellato).

**P1**
- **Collegamenti: i film collegati risultano sempre "Film ignorato"** [47]. In `EdgeEditorForm.tsx` il codice controlla `edge.target_film?.length` / `edge.source_film?.length`, ma Supabase restituisce le join molti-a-uno come **oggetto**, non come array. Gli archi esistono ma non si vede verso quale film puntano, quindi la redazione non può gestire il grafo (e il grafo scarno è la causa dei gusci vuoti).
- **Etichetta offensiva in un arco del grafo**: un collegamento di Parasite ha come label "I Negri Sono I Cinesi" [47]. Va rimossa dal DB e conviene controllare tutte le label di `editorial_edges`.
- **URL immagini suggeriti sbagliati**:
  - il form articolo propone `https://unsplash.com/...` come esempio di cover [39][40]: è la causa diretta delle cover rotte (P1 n. 3);
  - il form cinema propone `https://image.tmdb.org/...` [43], ma `image.tmdb.org` non è tra i `remotePatterns`: i poster dei film in sala andrebbero in errore 400 come le cover.

**P2**
- **Dashboard, "System vitals" finti** [37]: "Cache hit rate 98.2%" e "Stato build: Success" sono valori scritti nel codice (`PlatformStatus.tsx`). La "latenza API" misura in realtà la durata dell'intera query di analytics, ripetuta ogni 10 secondi (carico inutile sul DB).
- **Analisi: engagement sempre 0** [44]. Nessun punto del codice scrive in `article_analytics`: il tracciamento delle letture non è implementato. Inoltre gli utenti sotto i 18 anni finiscono nella fascia "18-24", e il plurale è sempre "utenti" ("1 UTENTI").
- **Impostazioni: pagina dimostrativa con valori fuorvianti** [45]: "MFA obbligatorio" appare disattivato (in realtà l'OTP è sempre richiesto), "Session timeout 24 ore" (il cookie admin dura 2 ore). Meglio nasconderla o mostrare i valori reali.
- **Utenti** [41]:
  - l'eliminazione di un utente chiede solo un `confirm()` del browser, mentre il cambio ruolo richiede l'OTP;
  - nessuna protezione contro l'auto-eliminazione o il declassamento dell'ultimo admin;
  - etichetta "Administrator" in inglese tra ruoli in italiano;
  - "N/A anni" quando manca la data di nascita.
- **Redazione** [38]:
  - elenco non ordinato per data;
  - autore "NoZapp" nell'admin e "Redazione" sul sito;
  - l'articolo scaduto su Wes Anderson ha il titolo copiato da quello su Wong Kar-wai ("Sinfonie silenziose…").
- **Editor articolo** [39][40]:
  - slug confermato senza accenti ("Perché è così" → `perch-cos-prova`);
  - prefisso URL mostrato `nozapp.it/redazione/` mentre il sito è su `nozapp.vercel.app`;
  - l'anteprima della cover mostra l'icona di immagine rotta;
  - nessuna anteprima del Markdown.
- **Collegamenti** [46]: manca una panoramica degli archi esistenti (quanti sono, quali film non ne hanno). Serve per riempire il grafo.

**Nota sicurezza (non è un bug)**: oggi 3 account su 5 hanno ruolo Administrator [41]. Verificare che sia voluto.

---

## Stato correzioni (26-11-2026)

Legenda: `[x]` risolto nel codice · `[~]` risolto ma richiede un'azione manuale (migrazione, script, variabile) · `[ ]` aperto.

### P1 — Bloccanti
- [~] 1. Accesso admin: ruolo corretto lato dati; il middleware ora registra esplicitamente l'errore se il ruolo non è leggibile, senza ricadere su `base` — `src/lib/supabase/middleware.ts`. Cookie MFA firmato: serve `ADMIN_SESSION_SECRET` su Vercel.
- [x] 2. Font Google bloccati dalla CSP: `next/font/google` — `src/app/layout.tsx`, `src/app/globals.css`, `tailwind.config.ts`, `src/components/sphere.css`, `src/app/(auth)/login/page.tsx` (CSP invariata).
- [~] 3. Cover degli articoli rotte: placeholder e host validati — `src/components/ui/CoverPlaceholder.tsx`, `src/lib/image-hosts.ts`, `EditorialSection.tsx`, `archivio/page.tsx`, `redazione/[slug]/page.tsx`, `ArticleForm.tsx`, `next.config.mjs`. Dati: migrazione `20261126000000_fix_article_cover_urls.sql`.
- [~] 4. Regista errato: `scripts/fix-directors.mjs` (dry-run, poi `--apply`).
- [x] 5. Click sui nodi: soglia 5 px e inerzia ferma alla pressione — `src/hooks/useSphereEngine.ts`.
- [x] 6. Interazioni che rigenerano la sfera: niente `revalidatePath`, aggiornamento ottimistico con rollback — `src/app/actions/movies.ts`, `SemanticSphere.tsx`, `MovieDetailPanel.tsx`.
- [x] 7. `/manifest.json` reindirizzato: matcher del proxy — `src/proxy.ts`.

### P2 — Sfera
- [x] Guscio vuoto senza messaggio — `SemanticSphere.tsx`, `sphere.css`. (Il grafo scarno resta lavoro redazionale.)
- [x] Linea verticale al centro — `useSphereEngine.ts` (`smallShellPos`, `arcPoints`).
- [x] Etichette illeggibili / fuori schermo su mobile — `useSphereEngine.ts`, `sphere.css`.
- [x] Pannello film: titolo, timbro, leggibilità — `MovieDetailPanel.tsx`, `sphere.css`.
- [ ] Temi in inglese sotto "Temi editoriali": dati, fuori perimetro.
- [x] Pulsanti dei gusci senza nome — `ShellNavigator.tsx`.

### P2 — Contenuti segnaposto e link morti
- [x] Redazione "Nome Cognome": griglia nascosta (TODO D3) — `src/app/redazione/page.tsx`.
- [x] Footer: Privacy/Cookie collegati, social nascosti (TODO D3) — `Footer.tsx`, `src/app/privacy/page.tsx`, `src/app/cookie/page.tsx` (bozze D4).
- [x] Newsletter non funzionante: nascosta (TODO D3) — `Footer.tsx`.
- [x] Contatti incoerenti e refuso — `src/app/contatti/page.tsx`, `src/lib/site-contacts.ts`.
- [ ] "Ora al Cinema" vuoto: contenuto redazionale (il form ora accetta i poster TMDB).

### P2 — Articoli
- [x] Slug senza accenti — `src/lib/slug.ts`, `ArticleForm.tsx` (slug esistenti invariati, D5).
- [x] SEO assente — `src/app/redazione/[slug]/page.tsx` (`generateMetadata`), metadata di Manifesto, Archivio, Contatti, Redazione, `layout.tsx`.
- [x] Autore con nomi diversi — `src/lib/author.ts`, `src/app/actions/editorial.ts`.

### P2 — Login e accessibilità
- [x] Etichette non collegate, toggle password senza nome, schede non focalizzabili, "Password dimenticata?" in Registrazione, "Reset Password" — `src/app/(auth)/login/page.tsx`.
- [x] `lang="en"` — `src/app/layout.tsx`.
- [x] Pagine senza login: Manifesto, Contatti, Privacy, Cookie pubbliche (D1) — `middleware.ts`.

### P2 — Layout
- [x] Back-to-top al centro — `BackToTop.tsx`.
- [x] Nav mobile che copre il contenuto — `src/app/sphere/page.tsx`.
- [x] Nav laterale sopra il footer scuro — `Header.tsx`, `Footer.tsx`.
- [x] "© Semantic Sphere" — `Footer.tsx`.

### P2 — Sicurezza / igiene
- [x] Log con email e ID utente — `middleware.ts`.
- [~] Cookie `admin_session` fisso — `src/lib/admin-session.ts`, `admin_auth.ts`, `middleware.ts`; impostare `ADMIN_SESSION_SECRET`.
- [ ] Cambio della password admin condivisa in chat: a cura dell'utente.

### P3
- [x] Body text del Manifesto piccolo — `src/app/manifesto/page.tsx` (27-11).
- [x] "Stato" a "Italia" di default nel profilo — `ProfileModal.tsx`.
- [x] Avatar con iniziali dell'email — `ProfileModal.tsx`, `profile_actions.ts` (27-11).
- [x] Richieste `/login` abortite — `_vercel` escluso dal proxy, `prefetch={false}` sui link a pagine riservate (`Footer.tsx`, Manifesto, Contatti) (27-11).

### Onboarding
- [x] Servizi streaming non allineati, logo Sky "Now" — `src/lib/streaming-services.ts`, `OnboardingFlow.tsx`, `ProfileStreaming.tsx`, `profile_actions.ts`.
- [x] Pilastri limitati a 6 senza dirlo — `ConfirmPhase.tsx`.
- [x] Paese preimpostato, nessuna informativa, ordine dei passaggi — `OnboardingFlow.tsx`, `api/onboarding/complete/route.ts`.
- [~] Regista sbagliato nelle card: vedi P1 n. 4.
- [x] Errore console `[Profile] Failed to load` — `ProfileModal.tsx`.
- [x] Contatore senza spazi, titolo ripetuto, brand, font in fallback — `OnboardingFlow.tsx`, `ConfirmPhase.tsx`, layout font.
- [x] Modale profilo con la sfera che traspare — `profile.css`, `SemanticSphere.tsx`, `SphereWithProfile.tsx`.

### Pannello admin
- [x] Collegamenti "Film ignorato" — `src/app/actions/editorial_edges.ts`, `EdgeEditorForm.tsx`.
- [~] Label offensiva — `scripts/editorial-edges-labels.sql` (da eseguire), validazione in `src/lib/edge-label.ts`.
- [x] URL immagini suggeriti sbagliati / TMDB non consentito — `ArticleForm.tsx`, `CinemaForm.tsx`, `src/app/actions/cinema.ts`, `next.config.mjs`.
- [x] System vitals finti e polling — `PlatformStatus.tsx`, `admin_analytics.ts`.
- [~] Engagement sempre 0, fascia Under 18, plurale — `src/lib/article-analytics.ts`, `redazione/[slug]/page.tsx`, `admin_analytics.ts`, `analisi/page.tsx`. Serve la migrazione `20261126000100`.
- [x] Impostazioni fuorvianti — `admin/page.tsx`, `admin/impostazioni/page.tsx`.
- [x] Utenti: OTP per eliminare, ultimo admin, etichette — `admin_users.ts`, `admin/utenti/page.tsx`.
- [x] Redazione: ordinamento e autore — `editorial.ts`, `admin/redazione/page.tsx`.
- [ ] Titolo duplicato dell'articolo su Wes Anderson: da correggere a mano dalla redazione.
- [x] Editor: slug, prefisso URL, anteprima cover e Markdown — `ArticleForm.tsx`.
- [x] Panoramica degli archi — `GraphOverview.tsx`, `admin/collegamenti/page.tsx`.

### Revisione UI del 27-11-2026 (navigata in locale da utente loggato)
- [x] Etichette della sfera: id/indice confusi, sovrapposizioni, nodi fuori schermo, header e pannello — `useSphereEngine.ts`.
- [x] Autorotazione che non si fermava sul primo nodo; "riduci movimento" ignorato — `useSphereEngine.ts`, `globals.css`, `ScrollReveal.tsx`.
- [x] Contenitore della sfera che scorreva al clic sui gusci (header tagliato) — `sphere.css`, `SemanticSphere.tsx`, `sphere/page.tsx`.
- [x] Pannello film su mobile: linea di strappo sopra i pulsanti, etichette che spuntavano — `sphere.css`, `useSphereEngine.ts`.
- [x] Articoli senza stile Markdown e in un font diverso dai titoli — `@tailwindcss/typography`, `tailwind.config.ts`, `redazione/[slug]/page.tsx`.
- [x] Pagina 404 predefinita in inglese — `src/app/not-found.tsx`.
- [x] Registrazione tagliata su schermi bassi, logo con riquadro bianco — `(auth)/login/page.tsx`.
- [x] Contrasto di footer, stato vuoto del cinema, link di ritorno; link Privacy/Cookie doppi — `Footer.tsx`, `NowShowingCarousel.tsx`, pagine istituzionali.
- [x] Profilo: blocco "Dati personali" fuori margine, menu senza freccia, "Shell 1/2" — `ProfileModal.tsx`, `profile.css`.
- [ ] Pannello admin e onboarding non navigati (vedi `docs/session-current.md`).
