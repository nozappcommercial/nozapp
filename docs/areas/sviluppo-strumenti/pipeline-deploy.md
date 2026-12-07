---
titolo: "Pipeline e Deploy"
tipo: section
data-creazione: 03-04-2026
data-aggiornamento: 05-12-2026
agente: relatore
macroarea: sviluppo-strumenti
---

# Pipeline e Deploy

## Panoramica
Il deploy di nozapp è ottimizzato per l'ecosistema Vercel, sfruttando le funzionalità native di Next.js per il rendering lato server e la distribuzione edge degli asset.

## Analisi tecnica

### Piattaforma di Hosting (Vercel)
**Configurazione:**
- **Build Step**: Esegue `npm run build` che compila i Server Components e genera le route statiche.
- **Analytics & Speed Insights**: Integrati tramite i pacchetti vercel ufficiali (`package.json`) per monitorare le performance reali nel tempo.
- **Environment Variables**: Gestite tramite la dashboard di Vercel, caricate separatamente per ambienti `production`, `preview` e `development`.

### CI/CD
Il deploy è gestito dall'integrazione diretta Git-to-Vercel: ogni push su `main` va in produzione, i push sui branch di feature generano delle "Preview Deploy".

**GitHub Actions** (`.github/workflows/ci.yml`, dal 04-12-2026), a ogni push e pull request:
- avvio: a ogni push e pull request, oppure a mano da Actions → CI → Run workflow;
- job `checks`: `npm ci`, `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build` (Node 24);
- job `e2e` (dopo `checks`): `npx playwright install --with-deps chromium` e `npm run test:e2e`, **solo se** sono impostati i secret di Supabase; le prove con login girano solo con `E2E_EMAIL` ed `E2E_PASSWORD`, altrimenti vengono saltate. In caso di errore il report di Playwright è un artefatto (7 giorni).
- **Secret da impostare su GitHub** (Settings → Secrets and variables → Actions): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (servono anche alla build: `src/lib/config.ts` li richiede), facoltativi `TMDB_API_KEY`, `E2E_EMAIL`, `E2E_PASSWORD` (account di prova). Meglio un progetto Supabase di prova che quello di produzione.

### Prove end-to-end (Playwright)
`playwright.config.ts`, prove in `e2e/*.e2e.ts` (estensione diversa da `*.test.ts`, così Vitest non le prende). `npm run test:e2e` fa la build e avvia `next start` sulla porta 3200 (`E2E_PORT`); con `E2E_BASE_URL` prova un server già avviato. `E2E_CHANNEL=chrome` usa il Chrome installato invece di scaricare Chromium.
- `e2e/public.e2e.ts`: login e schede Login/Registrazione da tastiera; `/manifesto`, `/contatti`, `/privacy`, `/cookie`, `/login` senza redirect; `/sphere` rimanda al login; `/robots.txt`, `/sitemap.xml`, `/manifest.json` con il tipo giusto; immagine Open Graph senza login.
- `e2e/sphere.e2e.ts` (con `E2E_EMAIL`/`E2E_PASSWORD`, account di prova con onboarding completato): la sfera si carica, un film si apre cliccandone l'etichetta, "Stasera cosa guardo" mostra proposte o uno stato vuoto. Non segna film e non crea account.
- Prova del 04-12-2026 in locale: 9 superate, 2 saltate (nessun account di prova).

### Pianificazioni (Vercel Schedules)
`vercel.json` → `schedules.watchlist-alerts`: ogni giorno alle 17:00 (Europe/Rome), `GET /api/cron/watchlist-alerts` con `CRON_SECRET` (vedi [[areas/infrastruttura/api-routes]]). Le pianificazioni statiche partono attive in produzione e spente nelle Preview. Su Hobby la finestra di jitter è 15 minuti.

## Punti di attenzione
- **Database Migrations**: le migrazioni in `supabase/migrations/` vanno applicate a mano (Supabase CLI o SQL editor) prima del deploy del codice che dipende dai nuovi schemi. Non c'è automazione in pipeline.
- **Cron sync streaming**: `/api/admin/sync-streaming` richiede `Authorization: Bearer <CRON_SECRET>`; non esiste un `vercel.json` con cron, quindi va invocato manualmente o da uno scheduler esterno.
- **Cold Start**: Monitorare i tempi di caricamento del motore 3D in produzione per verificare l'efficacia del caching delle Server Actions.

## Vedi anche
- [[sviluppo-strumenti]] — torna alla panoramica dell'area
- [[areas/infrastruttura/gestione-database-cache]] — infrastruttura DB collegata
