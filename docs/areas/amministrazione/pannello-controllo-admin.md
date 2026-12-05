---
titolo: "Pannello Controllo Admin"
tipo: section
data-creazione: 03-04-2026
data-aggiornamento: 05-12-2026
agente: relatore
macroarea: amministrazione
---

# Pannello Controllo Admin

## Panoramica
La dashboard amministrativa di nozapp è lo strumento centralizzato per la gestione dei contenuti, degli utenti e delle impostazioni globali del sistema. È protetta da un doppio livello di sicurezza: ruoli DB e MFA (Multi-Factor Authentication).

## Analisi tecnica

### Struttura della Dashboard
**Percorso:** `src/app/admin/`
**Sezioni principali:**
- **Stato piattaforma** (`PlatformStatus.tsx`): solo dati reali da `getPlatformStatus()`: utenti, articoli pubblicati, archi del grafo, film scelti dalla redazione (`cinema_movies` attivi), film in sala secondo TMDB (dalla cache di 6 ore, "n.d." se TMDB non risponde) e sale attive con la data dell'ultimo import (per ricordarsi l'aggiornamento mensile). Un caricamento all'apertura e pulsante "Aggiorna", niente polling.
- **Analisi**: utenti per fascia d'età (inclusa "Under 18", età calcolata con `src/lib/age.ts`), genere e paese; letture degli articoli da `article_analytics`, ora alimentata da `/redazione/[slug]` (una riga per utente/articolo/giorno, lato server con `after()`, `src/lib/article-analytics.ts`). Singolare/plurale corretti ("1 utente").
- **Redazione**: articoli ordinati per data di pubblicazione decrescente; firma autore unificata con il sito (`getAuthorName`, nomi letti con service role perché la RLS di `users` li nasconde ai lettori). Editor con prefisso URL reale (`NEXT_PUBLIC_SITE_URL` o `window.location.origin`), slug normalizzato (`src/lib/slug.ts`, NFD senza diacritici; gli slug esistenti non vengono rinominati), anteprima Markdown (Scrivi / Anteprima / Affiancata), validazione della cover (`src/lib/image-hosts.ts`) con messaggio chiaro in anteprima. Il titolo è un'area di testo che cresce con il contenuto (niente a capo): i titoli lunghi si leggono per intero. Sotto `sm` il prefisso dell'URL sta sopra il campo dello slug, che così occupa tutta la riga.
- **Cinema**: gestione dei film in programmazione. In testa al modulo, **"Cerca su TMDB"** (`TmdbMoviePicker.tsx`, azioni `searchTmdbMovies` e `getTmdbMovieForForm` in `src/app/actions/cinema.ts`): scelto un film, titolo, regista, anno e locandina si compilano e viene salvato `tmdb_id` ("Collegato a TMDB", con link alla scheda e "Scollega"). Su TMDB esistono film omonimi: locandina, anno e regista compilato aiutano a riconoscere quello giusto. I campi restano modificabili a mano. Il titolo cresce con il testo come negli articoli; il poster deve essere su `image.tmdb.org` (o altro host consentito), validato nel form e nella Server Action.
- **Collegamenti**: panoramica del grafo (`GraphOverview.tsx`: archi totali, film-sonda e pilastri senza archi, ricerca per label, eliminazione con conferma) ed editor degli archi. Le join `target_film`/`source_film` sono gestite sia come oggetto sia come array (niente più "Film ignorato"); la label è obbligatoria, max 120 caratteri (`src/lib/edge-label.ts`).
- **Proposte da approvare** (05-12-2026, `EdgeProposals.tsx`, tabella `edge_proposals`): i collegamenti automatici creati con `scripts/auto-link-films.mjs --propose --apply` compaiono in cima a `/admin/collegamenti`, dalla più simile, con tipo, peso e somiglianza. La motivazione si può correggere; **Approva** inserisce l'arco in `editorial_edges` (se la coppia è già collegata chiude solo la proposta), **Rifiuta** la tiene come `rejected`, così lo script non la ripropone. Azioni `getEdgeProposals`, `approveEdgeProposal`, `rejectEdgeProposal` (solo admin e redattori, anche via RLS). Prima della migrazione `20261205000000_edge_proposals.sql` la sezione lo dice e il resto della pagina funziona come prima.
- **Utenti**: cambio ruolo ed eliminazione richiedono l'OTP; il server blocca auto-eliminazione e rimozione/declassamento dell'ultimo admin. Etichette in italiano ("Amministratore", età "—" se assente). Su mobile (sotto `md`) ogni utente è una scheda con ruolo ed eliminazione sempre visibili; da `md` in su resta la tabella.
- **Impostazioni**: nascosta dalla dashboard; la pagina mostra solo valori reali in sola lettura.

### Navigazione e Accessibilità
L'intestazione (`AdminHeader.tsx`) mostra il nome della sezione ricavato dal percorso `/admin/<sezione>` (Redazione, Utenti, Cinema, Analisi, Collegamenti, Impostazioni, Verifica); la radice è "Dashboard".

La dashboard utilizza un layout dedicato (Sidebar) per facilitare lo switch tra contesti amministrativi differenti, mantenendo la coerenza visiva con il brand nozapp ma virando verso uno stile più funzionale e informativo.

## Punti di attenzione
- **Redirect loop**: Un errore nelle politiche MFA nel middleware potrebbe bloccare l'accesso; la pagina di `/admin/verify` deve essere sempre accessibile agli amministratori autenticati in Supabase.

## Vedi anche
- [[amministrazione]] — torna alla panoramica dell'area
- [[gestione-permessi]] — chi può accedere a cosa
