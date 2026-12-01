---
titolo: "Scripts e Configurazione"
tipo: section
data-creazione: 03-04-2026
data-aggiornamento: 27-11-2026
agente: relatore
macroarea: sviluppo-strumenti
---

# Scripts e Configurazione

## Panoramica
Strumenti di supporto allo sviluppo che non finiscono nel bundle di produzione. La cartella `scripts/` è stata reintrodotta il 26-11-2026 con gli script di correzione dati dell'audit (vedi sotto). Gli script della prima mappatura (`seed_onboarding.py`, `reset_user.mjs`, `bundle_for_ai.py`, `replace-colors.js`) e la cartella `dataset/` restano assenti.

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
**Storia:** la pipeline originale (`dataset/merge_dataset.py`, `dataset/seed_supabase.py`, `scripts/title-it.py`) è andata persa: `/dataset` e `/scripts` erano nel `.gitignore` e non sono mai stati su GitHub. Anche `/scripts` è ancora ignorata, quindi questo script resta solo in locale finché non si toglie la riga dal `.gitignore`.

### Ri-sincronizzazione delle offerte streaming (`films.streaming_providers`)
**Percorso:** `scripts/resync-streaming.mjs` (estrazione condivisa con la route in `src/lib/streaming-offers.ts`)

`/api/admin/sync-streaming` tratta solo i film senza dati streaming. Lo script aggiorna quelli già sincronizzati con il formato completo: una voce per servizio **e tipo** di offerta (`subscription`, `rent`, `buy`, `free`, `addon`), con il prezzo più basso e il nome del canale aggiuntivo. La scheda film usa questi dati per dire se il film è incluso nell'abbonamento dell'utente o a pagamento (`classifyStreamingOffers` in `src/lib/streaming-services.ts`).

```bash
node scripts/resync-streaming.mjs --limit=3     # dry-run: CSV prima/dopo, nessuna scrittura
node scripts/resync-streaming.mjs --apply       # scrive su Supabase
```

- Variabili: `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RAPIDAPI_KEY` (da `.env.local`).
- Una chiamata RapidAPI per film (pausa 700 ms, ritenta sui 429). Se l'API sbaglia o non trova il film, i dati esistenti restano.
- Richiede Node ≥ 22.18 (importa direttamente il file `.ts`). Come gli altri script, `scripts/` non è versionata (`.gitignore`): il file esiste solo in locale.
- Eseguito il 01-12-2026: 100 film, 99 aggiornati, 1 invariato, nessun errore.

### Collegamenti automatici tra film (`editorial_edges`)
**Percorso:** `scripts/auto-link-films.mjs` (locale), logica in `src/lib/graph/auto-links.ts` (con test)

Crea archi tra film con temi e generi in comune: somiglianza coseno TF-IDF (80% temi, 20% generi; un tema raro pesa più di uno diffuso), al massimo 4 collegamenti per film sopra la soglia 0.3, almeno 2 per film sopra 0.15. Tipo `thematic` (o `stylistic` se in comune ci sono solo generi), peso 0.5–1.5 dalla somiglianza, etichetta "Temi in comune: …". Le coppie già collegate non vengono toccate.

```bash
node scripts/auto-link-films.mjs                           # dry-run: CSV delle proposte e statistiche
node scripts/auto-link-films.mjs --apply                   # inserisce e salva gli id in scripts/auto-links-<data>.json
node scripts/auto-link-films.mjs --rollback=scripts/auto-links-<data>.json   # annulla
node scripts/auto-link-films.mjs --only=ID,ID --apply      # solo per film nuovi
```

Eseguito il 01-12-2026: 186 archi tematici sui 100 film (prima 2), nessun film isolato. Con i 6 pilastri del profilo di prova la sfera passa da 6/2/0 a 6/17/25 film (Pilastri/Affinità/Scoperta). Gli archi si correggono o cancellano da `/admin/collegamenti`.

### Revisione delle label del grafo
**Percorso:** `scripts/editorial-edges-labels.sql`
**Ruolo:** Elenca tutte le `label` di `editorial_edges` con i titoli dei film e azzera (in transazione, con `COMMIT` da confermare a mano) la label offensiva segnalata nell'audit. Da lanciare nel SQL editor di Supabase.

### Migrazioni dell'audit 26-11-2026
**Percorso:** `supabase/migrations/`
- `20261126000000_fix_article_cover_urls.sql` — `cover_image = NULL` per gli URL che non sono immagini dirette (pagine `unsplash.com/photos/...`, host non consentiti).
- `20261126000100_align_missing_schema.sql` — idempotente: `user_film_interactions` (RLS per utente, unico `user_id, film_id`), `films.streaming_providers`, `users.streaming_subscriptions/birth_date/country/gender`, `article_analytics` (una riga per utente/articolo/giorno).

### Script SQL di reset
**Percorso:** `supabase_reset_users.sql`
**Ruolo:** Azzeramento completo degli utenti.
**Descrizione:** esegue `TRUNCATE` di `user_onboarding_results`, `user_pillars`, `users` e `DELETE FROM auth.users`. Va lanciato a mano dall'SQL editor di Supabase.

### Reset onboarding del singolo utente
Non esiste uno script dedicato: si usa l'endpoint `POST /api/onboarding/reset` da utente autenticato (vedi [[areas/infrastruttura/api-routes]]).

### Utility Python
**Percorso:** `utility/`
- **`fix_sphere.py`** e **`implement_shell_nav.py`**: patch applicate a `SemanticSphere.tsx` tramite sostituzione di stringhe (stato del film selezionato, navigazione da tastiera, `ShellNavigator`). Sono già state applicate e aprono `SemanticSphere.tsx` dalla cartella corrente: rilanciarle oggi non avrebbe effetto o corromperebbe il file.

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
- **ESLint**: configurazione flat in `eslint.config.mjs` (`eslint-config-next` core-web-vitals + typescript; ignorati `sandbox/` e `utility/`). Il vecchio `.eslintrc.json` non è più letto da ESLint 9. Dal 27-11-2026 nessun errore (restano ~40 avvisi: variabili inutilizzate, dipendenze degli effect, `<img>`); i tipi `any` sono stati sostituiti con tipi reali e gli errori nei blocchi catch passano da `getErrorMessage()` (`src/lib/utils.ts`). Prettier non è configurato.
- **Vitest**: `vitest.config.mts` con l'alias `@` → `src` (come in `tsconfig.json`).
- **`next.config.mjs`**: `allowedDevOrigins` con IP della LAN, `remotePatterns` per le immagini (`images.unsplash.com`, `a.ltrbxd.com`, `image.tmdb.org/t/p/**`, Supabase Storage ricavato da `NEXT_PUBLIC_SUPABASE_URL`), header di sicurezza (CSP, HSTS, X-Frame-Options). Gli host immagini sono replicati in `src/lib/image-hosts.ts` per la validazione dei form.

## Punti di attenzione
- `supabase_reset_users.sql` cancella **tutti** gli utenti: non eseguirlo mai sul progetto di produzione.
- Il `name` in `package.json` è ancora `tmp_next`.
- `scripts/fix-directors.mjs --apply` e gli `UPDATE` SQL modificano dati di produzione: rivedere sempre l'output del dry-run prima.

## Vedi anche
- [[sviluppo-strumenti]] — torna alla panoramica dell'area
- [[areas/architettura-core/configurazioni-globali]] — parametri z-env usati dagli script
