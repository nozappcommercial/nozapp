---
titolo: "Integrazione Supabase SSR"
tipo: section
data-creazione: 03-04-2026
data-aggiornamento: 26-11-2026
agente: relatore
macroarea: infrastruttura
---

# Integrazione Supabase SSR

## Panoramica
nozapp utilizza il pacchetto `@supabase/ssr` per gestire l'autenticazione e l'accesso ai dati in modo sicuro sia dal client che dal server (Server Components, Server Actions, Middleware).

## Analisi tecnica

### Configurazione Client/Server
**Percorso:** `src/lib/supabase/`
- **`client.ts`**: Crea un client per il browser utilizzando le variabili d'ambiente pubbliche.
- **`server.ts`**: Crea un client lato server che gestisce automaticamente la persistenza della sessione tramite i cookie di Next.js. Include logica di gestione errori per i casi in cui i cookie non possono essere scritti (es. durante il rendering di un Server Component).

### Middleware e Sincronizzazione
**Percorso:** `src/lib/supabase/middleware.ts`
**Ruolo:** Refresh della sessione e protezione rotte.
**Invocato da:** `src/proxy.ts` (convenzione Next.js 16: `proxy.ts` sostituisce `middleware.ts`), dopo il filtro bot e il rate limiting.
**Descrizione:**
Il middleware intercetta ogni richiesta per assicurarsi che il token di autenticazione sia valido. Se il token sta per scadere, il client Supabase SSR tenta di rinfrescarlo e aggiorna i cookie di risposta. In caso di fallimento, l'utente viene reindirizzato alla pagina di login.

**Pagine pubbliche (D1, 26-11-2026):** `/manifesto`, `/contatti`, `/privacy`, `/cookie` sono accessibili senza login (`isPublicPath()`); per gli utenti autenticati non scatta nemmeno il redirect all'onboarding. Sfera, archivio, redazione e articoli restano riservati.

Per gli utenti autenticati legge `onboarding_complete` e `role` da `public.users` e applica:
- onboarding non completo → redirect a `/onboarding` (escluse rotte auth, pagine pubbliche e `/admin`);
- onboarding completo su `/`, `/login` o `/onboarding` → redirect a `/sphere`;
- regole per ruolo e MFA su `/admin` (vedi [[areas/amministrazione/gestione-permessi]]).

**Ruolo non determinabile:** se la query su `users` fallisce (diversa da "nessuna riga"), il ruolo resta `null` e l'errore viene registrato esplicitamente (`[Middleware] Role lookup failed…`); su `/admin` l'accesso viene negato con un secondo log. Non c'è più il ripiego silenzioso su `base`.

**Log:** solo errori, con codice e messaggio Supabase; nessuna email o ID utente nei log (prima venivano scritti a ogni richiesta).

**Matcher del proxy** (`src/proxy.ts`): esclude `_next/static`, `_next/image`, `_vercel`, `favicon.ico`, `manifest.json`, `robots.txt`, `sitemap.xml`, le immagini Open Graph generate (`…/opengraph-image`, `…/twitter-image`, dal 04-12-2026) e i file statici con estensione `svg|png|jpg|jpeg|gif|webp|ico|json|txt|xml|webmanifest|woff|woff2`. Prima `/manifest.json` veniva reindirizzato al login.

## Punti di attenzione
- **Server Actions**: Tutte le Server Actions che interagiscono con il DB devono utilizzare il client creato da `server.ts` per garantire che l'identità dell'utente sia verificata correttamente.
- **Performance**: Poiché il middleware viene eseguito su ogni richiesta, è fondamentale mantenerlo snello per non aumentare la latenza TTFB.

## Vedi anche
- [[infrastruttura]] — torna alla panoramica dell'area
- [[areas/autenticazione/integrazione-supabase-auth]] — configurazione dei provider
