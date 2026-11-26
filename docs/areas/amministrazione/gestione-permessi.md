---
titolo: "Gestione Permessi e MFA"
tipo: section
data-creazione: 03-04-2026
data-aggiornamento: 26-11-2026
agente: relatore
macroarea: amministrazione
---

# Gestione Permessi e MFA

## Panoramica
La sicurezza delle aree sensibili è garantita da un sistema a gerarchie (Ruoli) integrato con una verifica multi-fattore personalizzata.

## Analisi tecnica

### Gerarchia dei Ruoli
Definita nella colonna `role` di `public.users` (check: `base`, `redattore`, `analista`, `admin`; default `base`).

| Ruolo | Accesso `/admin` | Escluso da |
|-------|------------------|-----------|
| `admin` | Completo | — |
| `redattore` | Sì | `/admin/utenti`, `/admin/analisi` |
| `analista` | Sì | `/admin/utenti`, `/admin/collegamenti`, `/admin/redazione`, `/admin/template` |
| `base` | No (redirect) | tutto `/admin` |

Le restrizioni per rotta sono applicate in `src/lib/supabase/middleware.ts`. Lato database le RLS (`20260401000000_unify_roles.sql`) replicano la logica: `articles`, `cinema_movies` e `editorial_edges` scrivibili da admin/redattore; `article_analytics` accessibile da admin/analista/redattore; `security_logs` leggibile solo da admin.

### Flusso MFA (OTP via email)
**Percorso:** `src/app/actions/admin_auth.ts`
**Logica:**
1. Se un utente con ruolo `admin`/`redattore`/`analista` accede a `/admin` senza il cookie `admin_session`, il middleware lo reindirizza a `/admin/verify`.
2. `generateAdminOTP()` verifica il ruolo e invia il codice via `supabase.auth.signInWithOtp` all'email dell'utente.
3. `verifyAdminOTP(code)` valida il codice con Supabase e imposta il cookie HTTP-only **`admin_session`** con un token firmato `userId.scadenza.firma` (HMAC-SHA256 con `ADMIN_SESSION_SECRET`, vedi `src/lib/admin-session.ts`), `maxAge` di 2 ore.
4. Il middleware verifica a ogni richiesta `/admin/*` firma, scadenza e che `userId` coincida con l'utente della sessione Supabase; un cookie non valido (es. il vecchio `verified`) viene cancellato e si torna a `/admin/verify`.
5. Il logout cancella anche `admin_session`.

## Punti di attenzione
- **Master OTP**: `MASTER_ADMIN_OTP` (variabile d'ambiente) permette di bypassare la verifica per utenti con ruolo elevato. Va lasciata vuota in produzione.
- **`ADMIN_SESSION_SECRET` obbligatoria**: almeno 32 caratteri. Se manca, nessun cookie può essere emesso né verificato e nessuno entra in `/admin` (errore esplicito nei log e nella pagina di verifica). Va impostata su Vercel.
- **Utenti (`src/app/actions/admin_users.ts`)**: l'eliminazione richiede l'OTP come il cambio ruolo; il server blocca l'auto-eliminazione e l'eliminazione o il declassamento dell'ultimo `admin`.
- **Impostazioni**: `/admin/impostazioni` mostra solo valori reali in sola lettura (OTP sempre attivo, sessione 2 ore) ed è nascosta dalla dashboard.
- **Log di Sicurezza**: ogni invio, verifica, fallimento e uso del master OTP viene registrato con `logSecurityEvent` (`src/lib/logger.ts`, tabella `security_logs`).

## Vedi anche
- [[amministrazione]] — torna alla panoramica dell'area
- [[areas/infrastruttura/supabase-ssr-integration]] — base auth del sistema
