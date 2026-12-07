# Prompt per Claude Code — Miglioramenti e nuove funzioni (04-12-2026)

> Copia tutto il contenuto sotto la riga in Claude Code, aperto nella cartella `nozapp-main`.
> Prima di lanciarlo, controlla la sezione **Decisioni** e cambia i valori se non ti vanno bene.
> Le fasi sono in ordine di priorità: se vuoi una sessione più corta, cancella le fasi che non ti interessano.

---

Sei al lavoro sul progetto **nozapp** (Next.js 16 App Router + Supabase + Three.js), in questa cartella. Il sito è in produzione su `nozapp.vercel.app`. Devi correggere i problemi rimasti dopo l'audit del 26-11-2026, ripulire il codice e implementare tre nuove funzioni.

## Prima di iniziare (obbligatorio)
1. Leggi `docs/project-index.md`, `docs/session-current.md` e le sezioni di `docs/areas/` relative ai file che tocchi. In particolare: `feature-sphere/sfera-v2.md`, `feature-cinema/film-al-cinema.md`, `sviluppo-strumenti/scripts-configurazione.md`, `infrastruttura/api-routes.md`.
2. Segui le regole di documentazione del progetto (`.agents/workflows/relatore.md`, `aggiornatore.md`). Se `docs/session-current.md` contiene ancora la sessione del 26/27-11, archiviala prima come descritto in `aggiornatore.md`, poi apri una nuova sessione. Ogni modifica va registrata in `docs/session-current.md` con file coinvolti, tipo operazione e macroarea.
3. **Git:** la cartella è un repository (remoto GitHub, branch `main`, deploy automatico su Vercel). Crea il branch `miglioramenti-dic-2026` e lavora lì. Fai un commit per ogni punto concluso, nello stile dei commit esistenti (`tipo(area): descrizione in italiano`, es. `fix(sfera-v2): ...`, `feat(cinema): ...`). **Non fare push e non fare merge su `main`**: li farà l'utente.
4. **Non eseguire nulla contro il database di produzione.** Le correzioni ai dati vanno scritte come migrazioni in `supabase/migrations/` o come script in `scripts/`, che l'utente lancerà a mano. Gli script che scrivono dati devono avere `--dry-run` attivo di default e scrivere solo con `--apply`.
5. Non toccare il contenuto di `supabase_reset_users.sql` (puoi solo spostarlo, vedi Fase 2).
6. Prima di cominciare esegui `npm run lint`, `npx tsc --noEmit` e `npm test` e annota il risultato di partenza. Alla fine di ogni fase rieseguili: non devono comparire errori nuovi.

## Decisioni (valori di default, modificabili)
- **D1 Traduzione dei temi:** nuova tabella `theme_translations (theme TEXT PRIMARY KEY, theme_it TEXT NOT NULL)`. Traduci tu i temi in un CSV che l'utente rivede; la migrazione li carica. L'interfaccia mostra `theme_it` e, se manca, il testo originale. I temi originali in `film_themes` restano invariati.
- **D2 Sfera v1:** la v2 è predefinita dal 01-12-2026. **Rimuovi la v1** (componenti, hook, CSS, flag `?sphere=v1` e `NEXT_PUBLIC_SPHERE_VARIANT`). Se preferisci tenerla ancora, cambia in "tieni" e salta il punto 2.3.
- **D3 CSP:** togli `'unsafe-eval'` da `script-src` solo in produzione (in sviluppo serve a Next). Lascia `'unsafe-inline'`: il passaggio ai nonce obbligherebbe tutte le pagine al rendering dinamico, è rimandato.
- **D4 `MASTER_ADMIN_OTP`:** funziona solo fuori produzione (`NODE_ENV !== 'production'`). Il confronto del codice usa `crypto.timingSafeEqual`.
- **D5 "Stasera cosa guardo":** pulsante nei comandi della sfera v2 (accanto a ricerca e guscio). Propone 3 film. Filtri: "Solo sui miei abbonamenti" (attivo di default), durata (fino a 100 min / fino a 130 min / qualsiasi, da `films.minute`). Pulsante "Altri 3" per una nuova proposta.
- **D6 Film non ancora usciti in /cinema:** sezione "Prossimamente" separata, sotto "In sala in Italia". Un film è "in sala" se la data di uscita è oggi o nel passato (fuso `Europe/Rome`).

## Lavori da fare

### Fase 1 — Problemi visibili sul sito

**1.1 Registi sbagliati (verifica soltanto)**
In produzione la scheda di *Knives Out* mostra ancora "Daniel Craig" come regista: `scripts/fix-directors.mjs` non è mai stato lanciato con `--apply`. Non lanciarlo. Controlla che funzioni ancora con lo schema attuale e che `--dry-run` stampi il CSV. Nel riepilogo finale ricorda all'utente il comando esatto da lanciare (prima in dry-run).

**1.2 Temi e collegamenti in italiano (D1)**
- Crea `scripts/export-themes.mjs` (sola lettura): estrae l'elenco distinto di `film_themes.theme` con il numero di film e lo salva in un CSV.
- Siccome non puoi leggere il database di produzione, prepara il CSV di traduzione così: se trovi l'elenco dei temi in file locali (dataset, script, JSON in `scripts/`), traducilo tu in `scripts/data/theme-translations.csv` (`theme,theme_it`). Altrimenti lascia solo lo script e spiega all'utente come lanciarlo e rimandarti il CSV.
- Traduzioni brevi, naturali, in minuscolo tranne i nomi propri. Esempio: "Crude humor and satire" → "umorismo crudo e satira".
- Migrazione: crea la tabella `theme_translations` (RLS: lettura pubblica, scrittura solo admin) e il caricamento dal CSV (`INSERT ... ON CONFLICT DO UPDATE`).
- Lato server (`graph.ts`, `movie-details.ts` e dovunque si leggano i temi) restituisci il tema tradotto con il fallback all'originale. Aggiorna i tipi.
- Le etichette dei collegamenti automatici ("Temi in comune: Noir and dark crime dramas") sono già scritte in `editorial_edges.label`. In `src/lib/graph/auto-links.ts` e `scripts/auto-link-films.mjs` usa i temi tradotti. Aggiungi allo script un'opzione per rigenerare **solo le label** degli archi automatici esistenti, sempre in dry-run di default. Non toccare le label scritte a mano dalla redazione: individua come lo script riconosce gli archi automatici e documentalo.

**1.3 Etichetta "Sei qui" tagliata**
Con titoli lunghi l'etichetta "Sei qui" della sfera v2 è tagliata a entrambi i lati ("ord of the Rings: The Fellowship of t"). Stessa cosa per "Prossima tappa" e per il riquadro in alto a sinistra. In `src/lib/sphere-v2/labels.ts` e `sphere-v2.css` imposta una larghezza massima, il testo allineato a sinistra e al massimo due righe con i puntini alla fine. Il calcolo delle collisioni deve usare la misura reale dell'etichetta.

**1.4 Etichette cliccabili**
Oggi un film si apre solo cliccando il pallino: cliccare l'etichetta non fa nulla. Rendi cliccabili le etichette visibili (stesso effetto del clic sul nodo, con la stessa soglia di trascinamento). Le etichette non devono rubare il trascinamento della sfera quando l'utente trascina partendo da un'etichetta. Su mobile l'area di tocco deve essere almeno di 44 px di altezza.

**1.5 Testo dello streaming nella scheda**
In `src/components/sphere/MovieDetailSections.tsx` la scheda dice "Non è incluso nei tuoi abbonamenti." e subito sotto "Prime Video – Incluso con l'abbonamento", che sembra una contraddizione. Riformula:
- riga di sintesi: "Incluso in Prime Video, che non hai tra i tuoi abbonamenti." (con i nomi reali, più servizi separati da virgole e "e");
- nelle righe delle piattaforme che l'utente non ha, cambia "Incluso con l'abbonamento" in "Con abbonamento a <servizio>";
- le piattaforme dell'utente compaiono per prime.
Aggiorna o aggiungi i test.

**1.6 /cinema: film non ancora usciti (D6)**
In `src/lib/cinema/now-playing.ts` / `release-order.ts` separa i film usciti da quelli in uscita. La griglia "In sala in Italia" mostra solo i primi, la sezione "Prossimamente" gli altri, con "Dal 9 dic". Il sottotitolo "Uscite dal … al …" deve riflettere solo i film in sala. Applica la stessa regola al carosello della sfera. Aggiungi test con date a cavallo di oggi.

### Fase 2 — Pulizia del repository e del codice

**2.1 Script fuori da git**
`.gitignore` esclude `/scripts`, `/sandbox` e `.agents`: gli script di manutenzione (`fix-directors.mjs`, `auto-link-films.mjs`, `resync-streaming.mjs`, …) e i flussi degli agenti non sono versionati.
- Togli `/scripts` e `.agents` dal `.gitignore`. Ignora invece gli output generati (es. `scripts/auto-links-*.json`, `scripts/out/`).
- Prima di aggiungerli a git, controlla che negli script e nei JSON non ci siano chiavi, token o dati personali. Se ne trovi, fermati e segnalalo.
- `/sandbox` resta come oggi.

**2.2 File fuori posto**
- Sposta `src/app/(auth)/login/add_oauth.py` e `utility/*.py` (patch una tantum già applicate) in `scripts/legacy/` oppure eliminali se il loro effetto è già nel codice. Verifica e motiva la scelta nel riepilogo.
- Sposta `supabase_reset_users.sql` in `scripts/db/` con un commento in testa: "DISTRUTTIVO: cancella tutti gli utenti. Non eseguire in produzione." Aggiorna i riferimenti nella documentazione.
- Valuta `.claude/worktrees/film-al-cinema`: se il branch è già unito in `main`, segnala all'utente che può rimuovere il worktree (`git worktree remove`). Non rimuoverlo tu.

**2.3 Rimozione della sfera v1 (D2)**
- Prima sposta `FilmNode`, `FilmEdge`, `StreamingProvider` e gli altri tipi condivisi da `src/components/SemanticSphere.tsx` a `src/types/graph.ts`. Aggiorna gli import (`graph.ts`, `SphereWithProfile.tsx`, sfera v2, profilo, test).
- Poi rimuovi `SemanticSphere.tsx`, `useSphereEngine.ts`, `sphere.css` (se non ci sono stili condivisi: spostali prima in `sphere-v2.css` o in `globals.css`), `components/sphere/MovieDetailPanel.tsx`, `ShellNavigator.tsx` e `SphereUIOverlays.tsx` se usati solo dalla v1. Rimuovi anche la logica del flag in `SphereWithProfile.tsx` e la variabile in `.env.example`.
- `MovieDetailSections.tsx` è condiviso con la v2: resta.
- Verifica con `grep` che non restino riferimenti. Aggiorna `docs/areas/feature-sphere/` (la v2 diventa "la sfera"; le pagine della v1 vanno segnate come storiche o unite).

**2.4 Dipendenze**
- `animejs`: trova dove è usato. Se è usato in pochi punti, sostituiscilo con Motion (framer-motion) o GSAP, già presenti. Poi rimuovi `animejs` e `@types/animejs`.
- Rimuovi le dipendenze rimaste senza uso dopo la Fase 2.3 (controlla con `grep`, non con strumenti che scaricano pacchetti).
- **Non** aggiornare React, Next o altre dipendenze principali in questa sessione. Segnala però nel riepilogo che `package.json` dichiara React 18 con Next 16.

### Fase 3 — Grafo personalizzato (`src/app/actions/graph.ts`)

**3.1 Guscio 1 ordinato per forza del collegamento**
Oggi `.limit(40)` sul guscio 1 e `.limit(200)` sugli archi del guscio 2 non hanno un ordinamento, quindi i film mostrati sono casuali. Ordina i candidati per peso del collegamento (somma dei `weight` verso i pilastri, poi tipo `thematic` > `stylistic` > `contrast`), poi applica il limite. Stessa logica per il guscio 2 rispetto al guscio 1. Estrai la logica di scelta in una funzione pura in `src/lib/graph/` con i test.

**3.2 Film ignorati**
I film segnati "Ignora" restano nei gusci 1 e 2, solo più tenui. Escludili dai gusci 1 e 2 al momento del calcolo (i pilastri restano sempre) e lascia il posto al candidato successivo. Al clic su "Ignora" la sfera v2 nasconde il nodo con una dissolvenza (aggiornamento ottimistico con rollback, come oggi). Il film viene sostituito al prossimo caricamento della sfera.

**3.3 La sfera cresce con i "Mi piace"**
I film segnati "Mi piace" diventano semi aggiuntivi: i loro collegamenti alimentano il guscio successivo a quello del film, come se fossero pilastri, ma con un peso ridotto (es. 0,6) nell'ordinamento del punto 3.1.
- Limite massimo di nodi invariato (100).
- I semi aggiuntivi non diventano pilastri e non cambiano `user_pillars`.
- Controlla che `journey.ts` (il percorso) continui a funzionare e aggiorna i test.

**3.4 (Facoltativo, solo se il resto è finito) Funzione Postgres**
Scrivi una migrazione con una funzione `get_personalized_graph(p_user_id uuid)` (`SECURITY INVOKER`, rispetta le RLS) che restituisce nodi e archi in una sola chiamata, con la stessa logica dei punti 3.1–3.3. In `graph.ts` usala tramite `supabase.rpc` se esiste, altrimenti usa il codice attuale. Così funziona anche prima che l'utente applichi la migrazione. Documenta la misura dei tempi prima e dopo, se puoi misurarli in locale.

### Fase 4 — Sicurezza
- **CSP (D3):** in `next.config.mjs` costruisci `script-src` in base all'ambiente: `'unsafe-eval'` solo in sviluppo. Verifica con `npm run build && npm start` in locale che sfera (three, GSAP, d3-force-3d), onboarding e admin funzionino senza errori CSP in console.
- **OTP master (D4):** in `src/app/actions/admin_auth.ts` il bypass si attiva solo fuori produzione e il confronto usa `timingSafeEqual` (gestendo lunghezze diverse). Aggiorna il commento in `.env.example` e la documentazione in `docs/areas/amministrazione/gestione-permessi.md`.

### Fase 5 — SEO e condivisione
Oggi `/robots.txt` e `/sitemap.xml` rispondono 404 e nessuna pagina ha `og:image`.
- `src/app/robots.ts`: consenti le pagine pubbliche e blocca `/admin`, `/api`, `/sphere`, `/onboarding`. Mantieni la coerenza con i bot bloccati in `src/proxy.ts`.
- `src/app/sitemap.ts`: solo le pagine accessibili senza login. Controlla `PUBLIC_PATHS` in `src/lib/supabase/middleware.ts` e includi `/cinema` e `/cinema/film/[id]` solo se sono davvero pubbliche (verifica nel codice e in locale da utente non loggato). Se servono articoli o pagine dei film, leggili lato server con il client anonimo.
- `opengraph-image.tsx` (con `next/og`): una generale per il sito (logo NoZapp, colori del tema) e una per gli articoli con titolo e cover. Una per `/cinema/film/[id]` con poster e titolo, se la pagina è pubblica.
- Il matcher di `src/proxy.ts` deve lasciar passare le route delle immagini OG, `robots.txt` e `sitemap.xml` senza redirect al login.

### Fase 6 — Nuove funzioni

**6.1 "Stasera cosa guardo" (D5)**
- Logica pura in `src/lib/sphere-v2/tonight.ts` (con test): sceglie 3 film dai nodi della sfera già caricati, senza query in più.
  - Esclude i film visti, piaciuti e ignorati.
  - Con il filtro abbonamenti, tiene solo i film inclusi in almeno un servizio dell'utente (stessa estrazione delle offerte di `src/lib/streaming-offers.ts`).
  - Filtra per durata (`films.minute`: aggiungilo ai dati passati dal grafo se manca).
  - Ordine: rilevanza (`relevance.ts`), poi preferenza per le "prossime tappe" del percorso, con un po' di varietà (al massimo 2 film per guscio, un seme casuale per "Altri 3").
- Interfaccia: pannello in stile vetro come i comandi della sfera v2, con 3 schede compatte (poster, titolo, anno, durata, "Su Netflix"). Clic su una scheda = apre il film nella sfera (stesso focus dei collegamenti). Su mobile è un bottom sheet.
- Stati vuoti chiari: "Nessun film della tua sfera è incluso nei tuoi abbonamenti" con il pulsante "Mostra anche a noleggio"; "Nessun abbonamento impostato" con il link al profilo.
- Accessibile: focus nel pannello all'apertura, Esc per chiudere, annuncio `aria-live` dei titoli proposti, `prefers-reduced-motion` rispettato.

**6.2 "Perché questo film?" nella scheda**
- Nella scheda di un film dei gusci 1 e 2 aggiungi un blocco compatto con il percorso più forte da un pilastro (o da un "Mi piace", vedi 3.3) fino al film. Esempio: "Ami *Parasite* → stesso tema: disuguaglianza sociale → *Knives Out*".
- Usa le funzioni già presenti in `src/lib/graph/traversal.ts` (il percorso con il peso maggiore, al massimo 2 passaggi) e le label degli archi tradotte (1.2).
- Ogni film del percorso è un pulsante che sposta il focus della sfera su quel film.
- Per i pilastri il blocco non compare.
- Aggiungi i test per la scelta del percorso.

### Fase 7 — Test end-to-end
- Aggiungi Playwright come dipendenza di sviluppo, con `playwright.config.ts` e lo script `npm run test:e2e`. Le prove partono contro `npm run build && npm start` in locale.
- Prove minime:
  1. la pagina di login si carica e le schede Login/Registrazione funzionano da tastiera;
  2. le pagine pubbliche (`/manifesto`, `/contatti`, `/privacy`, `/cookie`, più quelle della Fase 5) rispondono senza redirect;
  3. `/robots.txt`, `/sitemap.xml` e `/manifest.json` rispondono con il tipo giusto;
  4. con un utente di prova: la sfera si carica, si apre un film cliccandone l'etichetta, "Stasera cosa guardo" mostra un risultato o uno stato vuoto.
- Le prove con login leggono `E2E_EMAIL` ed `E2E_PASSWORD` dall'ambiente e vengono **saltate** se mancano. Non inventare credenziali e non creare account sul database di produzione. Aggiungi le due variabili a `.env.example` con un commento: "account di prova, mai un account reale".
- Aggiungi `.github/workflows/ci.yml`: a ogni push e pull request esegue lint, `tsc --noEmit`, `npm test` e `npm run build`. Le prove Playwright girano solo se sono configurati i secret necessari. Le variabili Supabase arrivano dai secret del repository: elenca nel riepilogo quali secret l'utente deve impostare su GitHub.

## Fuori dal tuo perimetro (non fare)
- Non scrivere collegamenti nuovi in `editorial_edges` e non modificare le label scritte dalla redazione.
- Non lanciare script con `--apply` e non applicare migrazioni.
- Non cambiare ruoli, utenti o dati degli articoli.
- Non aggiornare Next, React o Supabase.
- Non fare push né merge.

## Idee per una sessione successiva (non implementare ora)
Riportale nel riepilogo finale, con una stima di difficoltà (bassa/media/alta) per ciascuna:
- Lista "Da vedere" con avviso (notifica della PWA) quando il film arriva su una piattaforma dell'utente o esce al cinema.
- Redazione e sfera collegate: "Ne abbiamo parlato" nella scheda del film; i film citati in un articolo che si aprono nella sfera.
- `/cinema`: ricerca per qualsiasi comune, non solo i capoluoghi.
- Admin: i collegamenti automatici come proposte da approvare o rifiutare in `/admin/collegamenti`.
- "La mia sfera" da condividere: immagine del percorso dell'utente per i social.

## Al termine
1. Esegui `npm run lint`, `npx tsc --noEmit`, `npm test` e `npm run build`: devono passare senza errori nuovi rispetto all'inizio.
2. Aggiorna `docs/session-current.md` con una voce per fase e le sezioni di `docs/areas/` dei file modificati. Aggiorna `docs/project-index.md` se cambiano file o cartelle (sfera v1 rimossa, `scripts/` versionata, `src/types/graph.ts`, test e2e, CI).
3. Riepiloga in chat:
   - cosa hai cambiato, per fase, con l'elenco dei commit del branch;
   - cosa l'utente deve fare a mano, con i comandi esatti e nell'ordine giusto: migrazioni da applicare (`theme_translations`, eventuale funzione del grafo), revisione del CSV delle traduzioni, `scripts/fix-directors.mjs` e la rigenerazione delle label (prima in dry-run), secret su GitHub, push e merge del branch;
   - i punti rimasti aperti e le idee per la sessione successiva.
