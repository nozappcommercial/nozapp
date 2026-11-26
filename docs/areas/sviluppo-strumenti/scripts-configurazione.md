---
titolo: "Scripts e Configurazione"
tipo: section
data-creazione: 03-04-2026
data-aggiornamento: 26-11-2026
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
**Ruolo:** Sostituisce l'attore protagonista, importato per errore in `films.director`, con il regista reale preso da TMDB (audit 26-11-2026, P1 n. 4).
**Descrizione:** per ogni film cerca su TMDB (`/search/movie` con titolo e anno, poi senza anno se non trova nulla) e legge `/movie/{id}/credits` (crew con `job = "Director"`; più registi vengono uniti con virgola). Assegna una confidenza:
- `alta`: titolo identico (titolo o titolo originale, normalizzati) e stesso anno;
- `media`: titolo identico e anno ±1, oppure buona corrispondenza complessiva;
- `bassa`: miglior risultato disponibile ma incerto; `nessuna`: non trovato.

Stampa su stdout un CSV `id,titolo,vecchio,nuovo,confidenza` (i log vanno su stderr).

**Uso:**
```bash
# Dry-run (default): non scrive nulla, salva il CSV per la revisione
node scripts/fix-directors.mjs --out=registi.csv
# Prova su pochi film
node scripts/fix-directors.mjs --limit=20
# Scrittura su Supabase (solo righe con confidenza >= media, default)
node scripts/fix-directors.mjs --apply
node scripts/fix-directors.mjs --apply --min-confidence=alta
```
**Variabili:** `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TMDB_API_KEY` (chiave v3 o token v4). Lette da `.env.local`, poi `.env`, oppure dal file indicato con `--env=`.
**Note:** rispetta i limiti di TMDB (pausa tra le richieste e retry sui 429). Controllare il CSV prima di `--apply`, soprattutto le righe `bassa`.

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
- **ESLint**: configurazione flat in `eslint.config.mjs` (`eslint-config-next` core-web-vitals + typescript; ignorati `sandbox/` e `utility/`). Il vecchio `.eslintrc.json` non è più letto da ESLint 9. Al 26-11-2026 restano ~100 errori preesistenti (soprattutto `no-explicit-any`). Prettier non è configurato.
- **Vitest**: `vitest.config.mts` con l'alias `@` → `src` (come in `tsconfig.json`).
- **`next.config.mjs`**: `allowedDevOrigins` con IP della LAN, `remotePatterns` per le immagini (`images.unsplash.com`, `a.ltrbxd.com`, `image.tmdb.org/t/p/**`, Supabase Storage ricavato da `NEXT_PUBLIC_SUPABASE_URL`), header di sicurezza (CSP, HSTS, X-Frame-Options). Gli host immagini sono replicati in `src/lib/image-hosts.ts` per la validazione dei form.

## Punti di attenzione
- `supabase_reset_users.sql` cancella **tutti** gli utenti: non eseguirlo mai sul progetto di produzione.
- Il `name` in `package.json` è ancora `tmp_next`.
- `scripts/fix-directors.mjs --apply` e gli `UPDATE` SQL modificano dati di produzione: rivedere sempre l'output del dry-run prima.

## Vedi anche
- [[sviluppo-strumenti]] — torna alla panoramica dell'area
- [[areas/architettura-core/configurazioni-globali]] — parametri z-env usati dagli script
