---
titolo: "Profilo Utente"
tipo: section
data-creazione: 26-11-2026
data-aggiornamento: 05-12-2026
agente: relatore
macroarea: feature-sphere
---

# Profilo Utente

## Panoramica
Il profilo è un modale aperto sopra la Sfera: mostra i pilastri (riordinabili), i film amati, le piattaforme streaming e qualche statistica sulla sfera. Tutti i dati arrivano da una sola Server Action.

## Analisi tecnica

### SphereWithProfile
**Percorso:** `src/components/profile/SphereWithProfile.tsx`
**Ruolo:** Wrapper che monta la sfera (`SemanticSphereV2`, caricata solo nel browser con `next/dynamic`) e `ProfileModal` nella pagina `/sphere`.

**Descrizione:**
- Apre/chiude il modale ascoltando l'evento globale `window` **`open-profile`**, emesso dall'Header (funziona come toggle).
- Con il modale aperto blocca lo scroll del `body` e intercetta in fase di *capture* gli eventi `wheel`, così lo zoom della sfera non reagisce mentre si scorre il profilo.

**Props:** `{ nodes, edges, subscriptions }` (passate alla sfera). Tipi in `src/types/graph.ts`.

### ProfileModal (pannello profilo, ristrutturato il 01-12-2026)
**Percorso:** `src/components/profile/ProfileModal.tsx`
**Ruolo:** Pannello del profilo sopra la sfera.

**Descrizione:**
- **Desktop:** pannello a destra largo 440px (la sfera resta visibile, come la scheda film della v2). **Mobile:** pannello dal basso a tutta altezza, da trascinare in giù per chiudere.
- **Intestazione:** avatar con iniziali, nome, email, "Membro da".
- **Riepilogo della sfera:** film per guscio (Pilastri, Affinità, Scoperta), calcolati da `SphereWithProfile` sui nodi mostrati, quindi coincidono con la sfera. Ogni numero è un pulsante: chiude il profilo e invia l'evento `sphere-set-shell` (detail 0/1/2), che `SemanticSphereV2` usa per cambiare guscio.
- **Schede** (`role="tablist"`, frecce ←/→): **Gusti** (pilastri e film amati), **Streaming**, **Account** (dati personali, rifai onboarding, esci).
- **Salvataggi:** tutti in background, con un solo avviso in basso ("Salvataggio…", "… salvati", "Non è stato possibile salvare"). Gli errori non passano più inosservati.
- **Accessibilità:** `role="dialog"` con `aria-modal`, focus iniziale sul pulsante di chiusura, focus bloccato nel pannello (anche nelle conferme, `role="alertdialog"`) e restituito alla chiusura. Esc chiude la conferma o il pannello. Testo minimo 11px e grigi con contrasto ≥ 4.5:1.
- I dati si caricano con `getProfileData()` solo a pannello aperto; se la pagina sta per essere lasciata (logout, rifai onboarding, `pagehide`) gli errori sono ignorati, altrimenti c'è "Riprova".
- Stile in `profile.css` (prefisso `pf-`), con gli stessi valori della sfera v2: Cormorant + Fragment Mono, raggio 18.

### "Condividi la mia sfera" (05-12-2026)
**Percorso:** `src/components/profile/ShareSphereButton.tsx`, `src/app/api/share/my-sphere/route.tsx`, `src/lib/share/my-sphere.ts` (+test)
- Pulsante sotto il riepilogo della sfera nel profilo. `GET /api/share/my-sphere` (solo utente autenticato, RLS sui suoi dati, `Cache-Control: private, no-store`) genera con `next/og` un PNG 1080×1350: tre gusci, pilastri al centro, il percorso dorato con le ultime 14 tappe, l'elenco dei pilastri e delle ultime 5 tappe con "Sei qui", il dominio del sito. Contiene **solo titoli di film**.
- Tappe = film segnati visti o piaciuti (esclusi i pilastri) in ordine di `updated_at`, anche se non sono più nella sfera: il numero può essere più alto delle tappe mostrate dal percorso nella sfera.
- Il pulsante usa il menu di condivisione del dispositivo (Web Share API con file) e, dove non c'è, scarica il file `la-mia-sfera-nozapp.png`.

### Lista "Da vedere" e notifiche (05-12-2026)
**Percorso:** migrazione `20261205000200_watchlist_push.sql` (`user_watchlist`, `push_subscriptions`, RLS sulle proprie righe), `src/lib/watchlist/alerts.ts` (+test), `src/app/actions/watchlist.ts`, `src/components/profile/{ProfileWatchlist,PushAlertsToggle}.tsx`, `public/sw.js`, `src/lib/push.server.ts`
- **Lista**: pulsante "Da vedere" nella scheda del film (ottimistico, con rollback; nodi con `watchlisted` da `getPersonalizedGraph`); scheda "Da vedere" nel profilo con poster, regista e disponibilità di oggi ("Su Netflix", "Al cinema", "Non ancora disponibile"), link `/sphere?film=<id>` e rimozione.
- **Avvisi**: un film avvisa quando *diventa* incluso in un abbonamento dell'utente o in sala (TMDB, film del catalogo già usciti). Al momento dell'aggiunta ciò che è già disponibile viene segnato come avvisato; se la disponibilità finisce lo stato si azzera e un ritorno avvisa di nuovo (`evaluateWatch`).
- **Nell'app**: all'apertura della sfera `takeWatchlistAlerts()` mostra un avviso ("Da vedere: Knives Out ora è su Netflix, nel tuo abbonamento.") e segna gli avvisi.
- **Notifiche push** (PWA): "Attiva le notifiche" nella scheda del profilo registra `/sw.js` (solo notifiche, nessuna cache), chiede il permesso e salva l'iscrizione; il controllo giornaliero `/api/cron/watchlist-alerts` le invia. Il clic sulla notifica apre la sfera sul film. Su iPhone/iPad funzionano solo con l'app aggiunta alla schermata Home. Servono `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`npx web-push generate-vapid-keys`); senza, restano gli avvisi nell'app.
- `sw.js` è escluso dal matcher del proxy (niente redirect al login per il service worker).

### Sottocomponenti
- **`ProfilePillars.tsx`**: lista ordinata dei pilastri (il primo è il vertice). Si riordina trascinando la maniglia (Reorder di Motion, mouse e touch) o con i pulsanti ↑/↓, che funzionano da tastiera e annunciano la nuova posizione. Al cambio chiama `reorderPillars`.
- **`ProfileLovedFilms.tsx`**: carosello orizzontale a biglietti dei film con interazione `liked`, esclusi i pilastri. Nascosto se vuoto (il `return null` è dopo gli hook).
- **`ProfileStreaming.tsx`**: griglia di interruttori dalla lista condivisa `src/lib/streaming-services.ts`, con spunta e logo a colori sui servizi attivi; salvataggio raggruppato dopo 800 ms con `saveStreamingServices`. I vecchi ID salvati sono normalizzati con `canonicalSubscriptions`.
- **`ProfileAccount.tsx`**: data di nascita, genere e paese (salvati a ogni modifica con `saveProfileMetadata`), poi le azioni "Rifai l'onboarding" ed "Esci", entrambe con conferma.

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
`upsertMovieInteraction(filmId, type)` con `type` = `seen` | `liked` | `ignored` | `null` (null cancella). È chiamata dalla sfera tramite i pulsanti della scheda (`FeedbackActions` in `MovieDetailSections.tsx`, montati da `DetailPanelV2`). Alimenta la lista "film amati" del profilo.

## Punti di attenzione
- **Comunicazione via evento globale**: Header e profilo non condividono stato React, solo l'evento `open-profile`. Rinominarlo da una parte rompe l'apertura.
- **Statistiche costose**: `sphereStats` esegue fino a 2 query aggiuntive su `editorial_edges` con filtri `in (...)` costruiti a stringa: con molti pilastri la query cresce.
- **Schema**: `user_film_interactions` è definita dalla migrazione `20261126000100_align_missing_schema.sql` (da applicare).

## Vedi anche
- [[feature-sphere]] — torna alla panoramica dell'area
- [[interazioni-utente-3d]] — pannello di dettaglio film e navigazione
- [[areas/autenticazione/gestione-profili]] — tabella `users`
