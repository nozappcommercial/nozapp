---
titolo: "Scripts e Configurazione"
tipo: section
data-creazione: 03-04-2026
data-aggiornamento: 05-12-2026
agente: relatore
macroarea: sviluppo-strumenti
---

# Scripts e Configurazione

## Panoramica
Strumenti di supporto allo sviluppo che non finiscono nel bundle di produzione. La cartella `scripts/` è stata reintrodotta il 26-11-2026 con gli script di correzione dati dell'audit (vedi sotto) ed è **versionata in git dal 04-12-2026**: restano fuori solo gli output generati (`scripts/auto-links-*.json`, `scripts/out/`, i CSV tranne `scripts/data/*.csv`). Gli script della prima mappatura (`seed_onboarding.py`, `reset_user.mjs`, `bundle_for_ai.py`, `replace-colors.js`) e la cartella `dataset/` restano assenti.

**Regola**: gli script che scrivono dati non vengono mai eseguiti dagli agenti; li lancia l'utente a mano. Quelli che scrivono hanno una modalità `--dry-run` attiva di default.

## Analisi tecnica

### Correzione dei registi (`films.director`)
**Percorso:** `scripts/fix-directors.mjs`
**Ruolo:** Sostituisce l'attore protagonista, importato per errore in `films.director`, con il regista reale (audit 26-11-2026, P1 n. 4).
**Fonti (`--source`):**
- **`tmdb`** (default): `/search/movie` con titolo e anno (poi senza anno se non trova nulla) e `/movie/{id}/credits` (crew con `job = "Director"`). Richiede `TMDB_API_KEY`.
- **`wikidata`**: query SPARQL su `query.wikidata.org`, **senza chiave né account**, lo stesso metodo del vecchio `title-it.py`. Cerca le opere con label uguale al titolo in inglese, italiano o `mul`, con un regista (P57). Esclude serie TV, episodi, videogiochi, libri e opere teatrali e legge l'anno da P577. Elabora 25 titoli per query, una query al secondo, con attesa automatica sui limiti (429/503). Misurato: circa 1,5 s per gruppo da 25.

Più registi dello stesso film vengono uniti con virgola. **Confidenza:**
- `alta`: stesso anno (TMDB: anche titolo identico);
- `media`: anno ±1;
- `bassa`: anno ±2, oppure anno assente nel DB con un solo candidato;
- `nessuna`: non trovato, omonimo con anno troppo diverso, o più omonimi senza anno nel DB. In questi casi la colonna `nuovo` resta vuota.

Stampa su stdout un CSV `id,titolo,vecchio,nuovo,confidenza` (i log vanno su stderr).

**Uso:**
```bash
# Dry-run (default): non scrive nulla, salva il CSV per la revisione
node scripts/fix-directors.mjs --source=wikidata --out=registi.csv
# Prova su pochi film
node scripts/fix-directors.mjs --source=wikidata --limit=50
# Scrittura su Supabase (solo righe con confidenza >= media, default)
node scripts/fix-directors.mjs --source=wikidata --apply
node scripts/fix-directors.mjs --source=wikidata --apply --min-confidence=alta
# Con TMDB (serve TMDB_API_KEY)
node scripts/fix-directors.mjs --out=registi.csv
```
**Variabili:** `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`; `TMDB_API_KEY` solo con `--source=tmdb` (chiave v3 o token v4). Vengono lette da `.env.local`, poi `.env`, oppure dal file indicato con `--env=`.
**Note:** controllare il CSV prima di `--apply`, soprattutto le righe `bassa`. Le funzioni di ricerca sono esportate (`findDirectorsWikidata`, `confidenceFromYear`): il `main` parte solo se il file viene lanciato direttamente.
**Storia:** la pipeline originale (`dataset/merge_dataset.py`, `dataset/seed_supabase.py`, `scripts/title-it.py`) è andata persa: `/dataset` e `/scripts` erano nel `.gitignore` e non sono mai stati su GitHub. Dal 04-12-2026 `scripts/` è versionata.
**Verifica 04-12-2026:** funziona con lo schema attuale (`films.id, title, year, director`); provato in dry-run contro un PostgREST finto in locale (3 film, `--source=wikidata`): stampa il CSV (`Knives Out,Daniel Craig,Rian Johnson,alta`) e fa solo letture. **Non è ancora stato lanciato con `--apply` in produzione**: la scheda di *Knives Out* mostra ancora Daniel Craig.

### Ri-sincronizzazione delle offerte streaming (`films.streaming_providers`)
**Percorso:** `scripts/resync-streaming.mjs` (estrazione condivisa con la route in `src/lib/streaming-offers.ts`)

`/api/admin/sync-streaming` tratta solo i film senza dati streaming. Lo script aggiorna quelli già sincronizzati con il formato completo: una voce per servizio **e tipo** di offerta (`subscription`, `rent`, `buy`, `free`, `addon`), con il prezzo più basso e il nome del canale aggiuntivo. La scheda film usa questi dati per dire se il film è incluso nell'abbonamento dell'utente o a pagamento (`classifyStreamingOffers` in `src/lib/streaming-services.ts`).

```bash
node scripts/resync-streaming.mjs --limit=3     # dry-run: CSV prima/dopo, nessuna scrittura
node scripts/resync-streaming.mjs --apply       # scrive su Supabase
```

- Variabili: `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RAPIDAPI_KEY` (da `.env.local`).
- Una chiamata RapidAPI per film (pausa 700 ms, ritenta sui 429). Se l'API sbaglia o non trova il film, i dati esistenti restano.
- Richiede Node ≥ 22.18 (importa direttamente il file `.ts`).
- Eseguito il 01-12-2026: 100 film, 99 aggiornati, 1 invariato, nessun errore.

### Collegamenti automatici tra film (`editorial_edges`)
**Percorso:** `scripts/auto-link-films.mjs`, logica in `src/lib/graph/auto-links.ts` (con test)

Crea archi tra film con temi e generi in comune: somiglianza coseno TF-IDF (80% temi, 20% generi; un tema raro pesa più di uno diffuso), al massimo 4 collegamenti per film sopra la soglia 0.3, almeno 2 per film sopra 0.15. Tipo `thematic` (o `stylistic` se in comune ci sono solo generi), peso 0.5–1.5 dalla somiglianza, etichetta "Temi in comune: …". Le coppie già collegate non vengono toccate.

```bash
node scripts/auto-link-films.mjs                           # dry-run: CSV delle proposte e statistiche
node scripts/auto-link-films.mjs --apply                   # inserisce e salva gli id in scripts/auto-links-<data>.json
node scripts/auto-link-films.mjs --rollback=scripts/auto-links-<data>.json   # annulla
node scripts/auto-link-films.mjs --only=ID,ID --apply      # solo per film nuovi
node scripts/auto-link-films.mjs --propose                 # dry-run delle proposte per la redazione
node scripts/auto-link-films.mjs --propose --apply         # salva le proposte in edge_proposals (consigliato)
node scripts/auto-link-films.mjs --relabel                 # dry-run: CSV id,da,a,vecchia,nuova delle label da tradurre
node scripts/auto-link-films.mjs --relabel --apply         # scrive solo le label
```

**Proposte (dal 05-12-2026):** con `--propose` gli archi non entrano direttamente nella sfera ma in `edge_proposals`, da approvare o rifiutare in `/admin/collegamenti`. Le coppie già proposte (anche rifiutate) sono escluse come quelle già collegate. `--apply` senza `--propose` inserisce ancora gli archi direttamente.

**Label in italiano (dal 04-12-2026):** le nuove label usano i temi tradotti (`theme_translations`, se la tabella esiste) e i generi in italiano; la logica è in `autoLinkLabel` (`auto-links.ts`). `--relabel` rigenera **solo** la label degli archi automatici già esistenti, ricalcolando i temi in comune (dal più raro) con le traduzioni attuali; tipo e peso restano. Come riconosce gli archi automatici, per non toccare le label della redazione:
1. la label inizia con `Temi in comune: ` o `Generi in comune: ` (`AUTO_LABEL_PREFIXES`, scritti solo da questo script), **e**
2. l'id dell'arco è in uno dei file `scripts/auto-links-*.json` salvati da `--apply` (o in quelli passati con `--ids-from=FILE,FILE`).
Con `--match=label` basta la condizione 1 (se i file JSON sono andati persi). Un arco automatico la cui label è stata cambiata a mano da `/admin/collegamenti` perde il prefisso e viene lasciato com'è. Il file `scripts/auto-links-2026-12-01-17-54-03.json` (186 id) è solo in locale: i JSON sono output e restano fuori da git. Anche prima del `--relabel`, la sfera traduce in lettura le label automatiche in inglese (`translateEdgeLabel`).

Eseguito il 01-12-2026: 186 archi tematici sui 100 film (prima 2), nessun film isolato. Con i 6 pilastri del profilo di prova la sfera passa da 6/2/0 a 6/17/25 film (Pilastri/Affinità/Scoperta). Gli archi si correggono o cancellano da `/admin/collegamenti`.

### Traduzione dei temi (`theme_translations`)
**Percorso:** `scripts/export-themes.mjs` (sola lettura), `scripts/theme-translations-sql.mjs` (nessun accesso al database), dati in `scripts/data/theme-translations.csv`

```bash
node scripts/export-themes.mjs                 # scripts/out/themes.csv: theme,film_count,theme_it (chiave anonima)
# tradurre la colonna theme_it e salvare come scripts/data/theme-translations.csv
node scripts/theme-translations-sql.mjs        # → supabase/migrations/20261204000100_theme_translations_data.sql
```
L'export compila `theme_it` con le traduzioni già presenti in `scripts/data/theme-translations.csv`, così a ogni nuovo import restano da tradurre solo i temi nuovi. Il generatore salta le righe senza traduzione e scrive `INSERT … ON CONFLICT (theme) DO UPDATE` (idempotente). Regole di traduzione: brevi, naturali, minuscolo tranne i nomi propri ("Crude humor and satire" → "umorismo crudo e satira"). Schema e uso lato server in [[areas/feature-redazione/grafo-editoriale]].

### Revisione delle label del grafo
**Percorso:** `scripts/editorial-edges-labels.sql`
**Ruolo:** Elenca tutte le `label` di `editorial_edges` con i titoli dei film e azzera (in transazione, con `COMMIT` da confermare a mano) la label offensiva segnalata nell'audit. Da lanciare nel SQL editor di Supabase.

### Migrazioni dell'audit 26-11-2026
**Percorso:** `supabase/migrations/`
- `20261126000000_fix_article_cover_urls.sql` — `cover_image = NULL` per gli URL che non sono immagini dirette (pagine `unsplash.com/photos/...`, host non consentiti).
- `20261126000100_align_missing_schema.sql` — idempotente: `user_film_interactions` (RLS per utente, unico `user_id, film_id`), `films.streaming_providers`, `users.streaming_subscriptions/birth_date/country/gender`, `article_analytics` (una riga per utente/articolo/giorno).

### Script SQL di reset
**Percorso:** `scripts/db/supabase_reset_users.sql` (spostato dalla radice il 04-12-2026, con l'avviso "DISTRUTTIVO" in testa)
**Ruolo:** Azzeramento completo degli utenti.
**Descrizione:** esegue `TRUNCATE` di `user_onboarding_results`, `user_pillars`, `users` e `DELETE FROM auth.users`. Va lanciato a mano dall'SQL editor di Supabase.

### Reset onboarding del singolo utente
Non esiste uno script dedicato: si usa l'endpoint `POST /api/onboarding/reset` da utente autenticato (vedi [[areas/infrastruttura/api-routes]]).

### Patch Python una tantum (rimosse il 04-12-2026)
`utility/fix_sphere.py`, `utility/implement_shell_nav.py` e `src/app/(auth)/login/add_oauth.py` erano patch a sostituzione di stringhe già applicate (stato del pannello e navigazione dei gusci nella sfera v1; pulsante OAuth nel login, oggi solo Google). L'effetto è nel codice, la sfera v1 è stata rimossa e rilanciarle avrebbe corrotto i file: eliminate. Restano nella storia di git.

### Sandbox
**Percorso:** `sandbox/`
- `onboarding/` — prototipo JSX e **specifica di prodotto dell'onboarding** (`utils/relation.md`).
- `data-visualizzation/` — prototipi HTML/JSX della sfera e link utili (Fibonacci sphere, API Streaming Availability).
- `button-test/` — test di stile dei pulsanti.

### Agenti di documentazione
**Percorso:** `.agents/workflows/`
- `relatore.md` — produce le sezioni in `docs/areas/`.
- `aggiornatore.md` — archivia `session-current.md` e aggiorna `session-manager.md`.

### Configurazione Progetto
- **Script npm** (`package.json`): `dev` (con `--max-old-space-size=8192` e host `0.0.0.0` per test da rete locale), `build`, `start`, `lint` (`eslint .`: `next lint` non esiste più in Next 16), `test` (Vitest, test in `src/**/*.test.ts`).
- **ESLint**: configurazione flat in `eslint.config.mjs` (`eslint-config-next` core-web-vitals + typescript; ignorati `sandbox/` e `.claude/`, dove stanno i worktree). Il vecchio `.eslintrc.json` non è più letto da ESLint 9. Dal 27-11-2026 nessun errore (restano ~40 avvisi: variabili inutilizzate, dipendenze degli effect, `<img>`); i tipi `any` sono stati sostituiti con tipi reali e gli errori nei blocchi catch passano da `getErrorMessage()` (`src/lib/utils.ts`). Prettier non è configurato.
- **Vitest**: `vitest.config.mts` con l'alias `@` → `src` (come in `tsconfig.json`).
- **Playwright**: `npm run test:e2e` (vedi [[pipeline-deploy]]).
- **`next.config.mjs`**: `allowedDevOrigins` con IP della LAN, `remotePatterns` per le immagini (`images.unsplash.com`, `a.ltrbxd.com`, `image.tmdb.org/t/p/**`, Supabase Storage ricavato da `NEXT_PUBLIC_SUPABASE_URL`), header di sicurezza (CSP, HSTS, X-Frame-Options). **CSP per ambiente** (04-12-2026): `script-src 'self' 'unsafe-inline'` in produzione; in sviluppo anche `'unsafe-eval'` (serve al dev server di Next) e `https://va.vercel-scripts.com` (script di debug di Analytics e Speed Insights). Verificato con `npm run build && npm start`: sfera (three, GSAP, d3-force-3d), `/onboarding` e `/admin/verify` senza violazioni; nei chunk di produzione non c'è `eval` né `new Function`. `'unsafe-inline'` resta (i nonce renderebbero dinamiche tutte le pagine). Gli host immagini sono replicati in `src/lib/image-hosts.ts` per la validazione dei form.

## Punti di attenzione
- `scripts/db/supabase_reset_users.sql` cancella **tutti** gli utenti: non eseguirlo mai sul progetto di produzione.
- Il `name` in `package.json` è ancora `tmp_next`.
- `scripts/fix-directors.mjs --apply` e gli `UPDATE` SQL modificano dati di produzione: rivedere sempre l'output del dry-run prima.

## Vedi anche
- [[sviluppo-strumenti]] — torna alla panoramica dell'area
- [[areas/architettura-core/configurazioni-globali]] — parametri z-env usati dagli script
