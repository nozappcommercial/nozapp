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
- **Master OTP**: `MASTER_ADMIN_OTP` (variabile d'ambiente, almeno 8 caratteri) permette di bypassare la verifica per utenti con ruolo elevato. **Dal 04-12-2026 funziona solo fuori produzione** (`NODE_ENV !== 'production'`): su Vercel viene ignorata anche se impostata. Il confronto è a tempo costante (`src/lib/master-otp.ts`: hash SHA-256 dei due codici confrontati con `crypto.timingSafeEqual`, poi la lunghezza), con test. Il campo di `/admin/verify` accetta solo **8 cifre**: una master key con lettere o di lunghezza diversa non si può inserire da lì. Per usarla senza ricevere l'email si preme "Ho già un codice".
- **Limite ai tentativi** (03-12-2026, `src/lib/rate-limit.ts`): `verifyAdminOTP` (accesso, cambio ruolo, eliminazione utente) accetta al massimo **10 tentativi ogni 15 minuti per utente**, master key compresa, controllati prima di ogni confronto; `generateAdminOTP` al massimo **5 invii ogni 15 minuti**. Oltre: "Troppi tentativi: riprova tra N minuti" ed evento `rate_limit_block` nei log. Senza Upstash il limite non si applica.
- **`ADMIN_SESSION_SECRET` obbligatoria**: almeno 32 caratteri. Se manca, nessun cookie può essere emesso né verificato e nessuno entra in `/admin` (errore esplicito nei log e nella pagina di verifica). Va impostata su Vercel.
- **Utenti (`src/app/actions/admin_users.ts`)**: l'eliminazione richiede l'OTP come il cambio ruolo; il server blocca l'auto-eliminazione e l'eliminazione o il declassamento dell'ultimo `admin`.
- **Impostazioni**: `/admin/impostazioni` mostra solo valori reali in sola lettura (OTP sempre attivo, sessione 2 ore) ed è nascosta dalla dashboard.
- **Log di Sicurezza**: ogni invio, verifica, fallimento e uso del master OTP viene registrato con `logSecurityEvent` (`src/lib/logger.ts`, tabella `security_logs`).

## Vedi anche
- [[amministrazione]] — torna alla panoramica dell'area
- [[areas/infrastruttura/supabase-ssr-integration]] — base auth del sistema
