---
titolo: "API Routes"
tipo: section
data-creazione: 26-11-2026
data-aggiornamento: 05-12-2026
agente: relatore
macroarea: infrastruttura
---

# API Routes

## Panoramica
Le Route Handler in `src/app/api/` coprono le operazioni che non passano dalle Server Actions: chiusura e reset dell'onboarding, e sincronizzazione delle disponibilità streaming. Tutte le rotte `/api/*` passano prima da `src/proxy.ts` (filtro bot + rate limit 60/min per IP).

## Analisi tecnica

### `POST /api/onboarding/complete`
**Percorso:** `src/app/api/onboarding/complete/route.ts`
**Ruolo:** Salvataggio finale del profilo di gusto.

**Descrizione:**
1. Rate limit aggiuntivo (tipo `api`, applicato solo in produzione).
2. Verifica sessione con `supabase.auth.getUser()`; in assenza → 401 e `logSecurityEvent('auth_failure')`.
3. Validazione Zod del payload.
4. `delete` + `insert` su `user_pillars` (idempotente).
5. `upsert` su `user_onboarding_results` del JSON `{ pillars, reactions, timestamp, userId }`.
6. Con il **client admin** (`createAdminClient`, service role) `upsert` su `users`: `onboarding_complete = true`, `streaming_subscriptions`, `birth_date`, `country`, `gender`.

Ogni operazione è avvolta da `fetchWithRetry` (3 tentativi, 1,5 s) per gli errori di rete.

**Payload:**
```typescript
{
  pillars: { filmId: string | number; rank: number }[]; // min 1
  reactions?: Record<string, any>;
  streaming_subscriptions?: string[];
  birth_date?: string; country?: string; gender?: string;
  timestamp?: string;
}
```

### `POST /api/onboarding/reset`
**Percorso:** `src/app/api/onboarding/reset/route.ts`
**Ruolo:** Riporta l'utente corrente allo stato "nuovo".

**Descrizione:** cancella `user_pillars` e `user_onboarding_results` dell'utente e imposta `onboarding_complete = false`. Al successivo accesso il middleware lo rimanda a `/onboarding`.

### `GET /api/admin/sync-streaming`
**Percorso:** `src/app/api/admin/sync-streaming/route.ts`
**Ruolo:** Popola `films.streaming_providers` per l'Italia.

**Descrizione:**
- Richiede l'header `Authorization: Bearer <CRON_SECRET>` e la variabile `RAPIDAPI_KEY`; senza → 500/401.
- Prende fino a 100 film con `streaming_providers IS NULL` e per ciascuno interroga la Streaming Availability API (RapidAPI), con 600 ms di pausa tra le chiamate.
- Sceglie il risultato con anno di uscita entro ±2 anni, estrae le offerte `it` e salva un array `{ name, type, price?, link }` deduplicato per servizio (l'abbonamento ha la precedenza).
- Usa un client Supabase con service role creato al volo.

### `GET /api/share/my-sphere` (05-12-2026)
Immagine PNG "La mia sfera" dell'utente autenticato (vedi [[areas/feature-sphere/profilo-utente]]). 401 senza sessione, `Cache-Control: private, no-store`.

### `POST` / `DELETE /api/push/subscription` (05-12-2026)
Iscrizione Web Push del browser per gli avvisi della lista "Da vedere": corpo `PushSubscription.toJSON()` (endpoint `https://`, chiavi `p256dh` e `auth`), validato con zod; `DELETE` con `{ endpoint }`. Solo utente autenticato, RLS sulle proprie righe di `push_subscriptions`. 503 prima della migrazione.

### `GET /api/cron/watchlist-alerts` (05-12-2026)
Controllo giornaliero della lista "Da vedere" (vercel.json → `schedules.watchlist-alerts`, ogni giorno alle 17:00 Europe/Rome). `Authorization: Bearer <CRON_SECRET>` confrontato a tempo costante; `?dryRun=1` calcola senza inviare né scrivere. Con la service role legge iscrizioni, liste, abbonamenti e film; per ogni utente calcola gli avvisi (`evaluateWatch`), manda una notifica che li raccoglie (`pushPayload`) e segna gli avvisi solo se almeno un invio è riuscito (altrimenti restano per l'avviso nell'app); cancella le iscrizioni scadute (404/410); azzera lo stato dei film non più disponibili. Senza chiavi VAPID non invia nulla.
**Nota:** è un target `path` (pubblico, protetto da `CRON_SECRET`). La guida di Vercel consiglia una funzione privata (`handleSchedule` di `@vercel/schedules` e trigger `schedule/v1beta`): da fare dopo aver verificato con `vercel build` il percorso della funzione nell'output di Next.js, mantenendo lo stesso nome `watchlist-alerts`.

## Punti di attenzione
- **Durata**: 100 film × ~0,6 s supera i limiti di esecuzione delle funzioni serverless su piani base; il commento nel codice indica che è pensata per l'uso in locale.
- **Nessun cron configurato**: non c'è `vercel.json`; la sync va lanciata a mano o da scheduler esterno.
- **Film senza match**: vengono salvati con array vuoto `[]` e quindi non vengono più ritentati (il filtro è `IS NULL`).
- **Reset senza conferma**: `/api/onboarding/reset` è una POST semplice protetta solo dalla sessione.
- **Schema**: `streaming_providers` e le colonne anagrafiche di `users` non sono nelle migrazioni (vedi [[gestione-database-cache]]).

## Vedi anche
- [[infrastruttura]] — torna alla panoramica dell'area
- [[areas/feature-onboarding/configurazione-profilo-iniziale]] — chi chiama `/complete`
- [[areas/architettura-core/configurazioni-globali]] — `CRON_SECRET`, `RAPIDAPI_KEY`

<!-- Aggiunto il 02-12-2026 -->
## Rotte di "Film al cinema"
- **`GET /api/cinema/directory`** (`src/app/api/cinema/directory/route.ts`): elenco pubblico delle sale attive, senza parametri. Il browser calcola da sé le distanze, quindi la posizione dell'utente non arriva al server. Cache di 24 h, lato server e CDN.
- **`GET` / `POST /api/admin/sync-cinemas`** (`src/app/api/admin/sync-cinemas/route.ts`): import delle sale italiane da OpenStreetMap nella tabella `cinemas`. Con `GET` scarica il server; con `POST` riceve nel body i dati Overpass già scaricati.
  - Richiede `Authorization: Bearer CRON_SECRET`.
  - `?dryRun=1` restituisce solo i conteggi.

Dettagli in [[areas/feature-cinema/film-al-cinema]].

