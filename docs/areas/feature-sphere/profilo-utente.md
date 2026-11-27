---
titolo: "Profilo Utente"
tipo: section
data-creazione: 26-11-2026
data-aggiornamento: 27-11-2026
agente: relatore
macroarea: feature-sphere
---

# Profilo Utente

## Panoramica
Il profilo è un modale aperto sopra la Sfera: mostra i pilastri (riordinabili), i film amati, le piattaforme streaming e qualche statistica sulla sfera. Tutti i dati arrivano da una sola Server Action.

## Analisi tecnica

### SphereWithProfile
**Percorso:** `src/components/profile/SphereWithProfile.tsx`
**Ruolo:** Wrapper che monta `SemanticSphere` e `ProfileModal` nella pagina `/sphere`.

**Descrizione:**
- Apre/chiude il modale ascoltando l'evento globale `window` **`open-profile`**, emesso dall'Header (funziona come toggle).
- Con il modale aperto blocca lo scroll del `body` e intercetta in fase di *capture* gli eventi `wheel`, così lo zoom della sfera non reagisce mentre si scorre il profilo.

**Props:** `{ nodes, edges, subscriptions }` (passate a `SemanticSphere`).

### ProfileModal
**Percorso:** `src/components/profile/ProfileModal.tsx`
**Ruolo:** Contenitore del profilo (bottom-sheet trascinabile con Framer Motion).

**Descrizione:** carica i dati con `getProfileData()` **solo quando il modale è aperto** (mai da chiuso). Se la pagina sta per essere lasciata (logout, "Rifai l'onboarding", `pagehide`) gli errori della Server Action vengono ignorati; altrimenti mostra un messaggio con "Riprova" invece dell'errore `[Profile] Failed to load` in console. Gestisce chiusura con `Esc`, logout e passa i dati ai sottocomponenti. Gli stili sono in `profile.css`: fondo del modale quasi opaco (0.97) e backdrop più coprente, così la sfera non traspare; le etichette della sfera sono nascoste mentre il modale è aperto. Paese con opzione "Non specificato" (non più "Italia" di default) ed etichette collegate agli input. L'avatar mostra le iniziali del nome (`displayName` da `users.display_name` o dai metadati di Supabase Auth), con l'email solo come ripiego; il nome compare sopra l'email. Il blocco "Dati personali" usa le classi `prf-demo-*` con i margini delle altre sezioni e una freccia visibile sui menu a tendina.

### Sottocomponenti
- **`ProfilePillars.tsx`** — card dei pilastri riordinabili con drag & drop (desktop) o tap per scambiare (mobile); al cambio chiama `reorderPillars` e mostra un flash di conferma.
- **`ProfileLovedFilms.tsx`** — carosello orizzontale trascinabile dei film con interazione `liked`, esclusi i pilastri. Il `return null` senza film è dopo gli hook: prima gli `useCallback` erano condizionali e React andava in errore quando la lista passava da vuota a piena.
- **`ProfileStreaming.tsx`** — toggle delle piattaforme dalla lista condivisa `src/lib/streaming-services.ts` (stessa dell'onboarding); al cambio chiama `saveStreamingServices`. I vecchi ID salvati (`Sky`, `MUBI`, `Apple TV+`) vengono normalizzati con `canonicalSubscriptions`.

### Server Actions del profilo
**Percorso:** `src/lib/actions/profile_actions.ts`

| Funzione | Cosa fa |
|----------|---------|
| `getProfileData()` | In parallelo legge `user_pillars` (+ `films`), `user_film_interactions` (`liked`), `users` (streaming e dati anagrafici); poi calcola `sphereStats` contando i film a 1 e 2 salti dai pilastri in `editorial_edges`. |
| `saveProfileMetadata(birthDate, country, gender)` | Aggiorna i dati anagrafici in `users`. |
| `reorderPillars(ids)` | Riassegna i `rank` (ids[0] → rank 1). Input validato con Zod. |
| `saveStreamingServices(serviceIds)` | Aggiorna `users.streaming_subscriptions`. Input validato con Zod contro gli ID di `STREAMING_SERVICES`. |

### Interazioni con i film
**Percorso:** `src/app/actions/movies.ts`
`upsertMovieInteraction(filmId, type)` con `type` = `seen` | `liked` | `ignored` | `null` (null cancella). È chiamata da `SemanticSphere` tramite i pulsanti di `MovieDetailPanel`. Alimenta la lista "film amati" del profilo.

## Punti di attenzione
- **Comunicazione via evento globale**: Header e profilo non condividono stato React, solo l'evento `open-profile`. Rinominarlo da una parte rompe l'apertura.
- **Statistiche costose**: `sphereStats` esegue fino a 2 query aggiuntive su `editorial_edges` con filtri `in (...)` costruiti a stringa: con molti pilastri la query cresce.
- **Schema**: `user_film_interactions` è definita dalla migrazione `20261126000100_align_missing_schema.sql` (da applicare).

## Vedi anche
- [[feature-sphere]] — torna alla panoramica dell'area
- [[interazioni-utente-3d]] — pannello di dettaglio film e navigazione
- [[areas/autenticazione/gestione-profili]] — tabella `users`
