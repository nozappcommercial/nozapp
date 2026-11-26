---
titolo: "Gestione Profili"
tipo: section
data-creazione: 03-04-2026
data-aggiornamento: 26-11-2026
agente: relatore
macroarea: autenticazione
---

# Gestione Profili

## Panoramica
Oltre all'identità gestita da Supabase Auth (`auth.users`), nozapp mantiene i dati estesi dell'utente nella tabella **`public.users`** (non esiste una tabella `profiles`). Questa sezione descrive come viene creato e sincronizzato quel record e quali dati contiene.

## Analisi tecnica

### Tabella `public.users`
**Definita in:** `supabase/migrations/20260304000000_initial_schema.sql` + migrazioni successive
**Colonne principali:**
- `id` (UUID, FK → `auth.users.id`, `ON DELETE CASCADE`)
- `display_name`, `email`, `created_at`
- `onboarding_complete` (boolean, default `false`) — usato dal middleware per i redirect
- `role` (`base` | `redattore` | `analista` | `admin`, default `base`) — vedi [[areas/amministrazione/gestione-permessi]]
- `admin_verified_at`
- `streaming_subscriptions`, `birth_date`, `country`, `gender` — scritti a fine onboarding e dal modale profilo (⚠️ non presenti nelle migrazioni, vedi Punti di attenzione)

### Creazione del record
Il record viene creato in due punti:
1. **Trigger DB** `on_auth_user_created` → funzione `handle_new_user()`: all'inserimento in `auth.users` crea la riga in `public.users` copiando `display_name` da `raw_user_meta_data`.
2. **Callback OAuth** `src/app/auth/callback/route.ts`: dopo `exchangeCodeForSession` esegue un `upsert` su `users` (id + email) per garantire l'esistenza della riga anche per i login Google.

Durante il signup il `display_name` viene passato come metadato:
```typescript
await supabase.auth.signUp({
  email,
  password,
  options: { data: { display_name: username } }
});
```

### Verifica Ownership
**Percorso:** `src/lib/auth-utils.ts`
**Ruolo:** Funzione `verifyOwnership`.
**Descrizione:**
Garantisce che un utente possa modificare solo i propri dati, confrontando il campo `user_id` della risorsa con l'ID dell'utente in sessione.

### Profilo lato utente
La lettura/modifica dei dati di profilo da parte dell'utente (pilastri, streaming, dati anagrafici) è documentata in [[areas/feature-sphere/profilo-utente]].

## Punti di attenzione
- **Data Privacy**: email e password restano nello schema `auth`; in `public.users` vanno solo i dati applicativi. Le RLS consentono a ciascun utente di leggere/aggiornare solo la propria riga; `admin` e `analista` possono leggere tutte le righe.
- **Ruoli**: il campo `role` vive in `public.users` (introdotto in `20260331000000_rbac_roles.sql`; la vecchia colonna `is_admin` è stata rimossa in `20260401000000_unify_roles.sql`).
- **Schema non migrato**: le colonne `streaming_subscriptions`, `birth_date`, `country`, `gender` sono usate dal codice ma non compaiono in nessuna migrazione né in `src/types/supabase.ts`. Un database ricreato dalle sole migrazioni romperebbe onboarding e profilo.

## Vedi anche
- [[autenticazione]] — torna alla panoramica dell'area
- [[flusso-registrazione]] — entry point dei dati profilo
