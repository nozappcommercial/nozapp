---
titolo: "Cinema in Sala"
tipo: section
data-creazione: 26-11-2026
data-aggiornamento: 02-12-2026
agente: relatore
macroarea: feature-redazione
---

# Cinema in Sala

## Panoramica
Sezione "in programmazione" della pagina `/sphere`: un carosello di film in sala.
- **In testa** ci sono i film scelti a mano dalla redazione nel pannello admin, con scadenza automatica.
- **Dopo** ci sono i film in sala in Italia presi da TMDB (dal 02-12-2026), senza doppioni e solo con la locandina. Così il carosello non resta vuoto quando la redazione non ha film attivi.
- I film TMDB presenti anche nel catalogo hanno il badge "Nella sfera".
- L'unione si fa in `buildCarouselMovies` (`src/lib/cinema/carousel.ts`, con test), al massimo 18 film. Vedi [[areas/feature-cinema/film-al-cinema]].

## Analisi tecnica

### Tabella `cinema_movies`
**Definita in:** `supabase/migrations/20260327000100_cinema_movies.sql`
**Colonne:** `id` (UUID), `title`, `director`, `year`, `poster_url`, `themes` (text[]), `expires_at`, `created_at`, `updated_at`, `tmdb_id` (facoltativa, migrazione `20261203000000_cinema_movies_tmdb_id.sql`).
**RLS:** lettura pubblica solo per righe con `expires_at > now()`; scrittura per `admin` e `redattore`.

### Server Actions
**Percorso:** `src/app/actions/cinema.ts`
- `getCinemaMoviesPublic()` — film non scaduti, per la pagina pubblica.
- `getCinemaMoviesAdmin()`, `getCinemaMovieById(id)` — liste e dettaglio per l'admin.
- `upsertCinemaMovie(formData)`, `deleteCinemaMovie(id)` — verificano il ruolo su `users` prima di scrivere. `upsertCinemaMovie` salva `tmdb_id` se il modulo lo manda; senza la colonna (migrazione non applicata) riprova senza.
- `searchTmdbMovies(query)`, `getTmdbMovieForForm(tmdbId)` — ricerca TMDB e dati per compilare il modulo (solo admin e redattori).

UI admin: `src/app/admin/cinema/` (lista, `nuovo`, `[id]`) con il form `src/components/admin/CinemaForm.tsx`.

### NowShowingCarousel
**Percorso:** `src/components/home/NowShowingCarousel.tsx`
**Ruolo:** Carosello orizzontale a scorrimento automatico.

**Descrizione:**
- I contenuti vengono triplicati e la posizione resta nella copia centrale: si scorre a mano in entrambe le direzioni e il giro infinito non si vede. La larghezza di una copia si misura tra la prima card e la sua ripetizione.
- L'autoscroll avanza di 30 px al secondo con `requestAnimationFrame`, a velocità indipendente dai frame: gli schermi a 120 Hz non lo raddoppiano.
- Si ferma:
  - al passaggio del mouse (solo mouse vero: su iOS un tocco simula `mouseenter` senza `mouseleave`);
  - mentre il dito tocca il carosello;
  - per 2,5 s dopo l'ultimo scorrimento fatto dall'utente, inerzia compresa;
  - quando il carosello è fuori schermo;
  - del tutto con `prefers-reduced-motion`.
- Gli scroll dell'utente si distinguono da quelli dell'autoscroll confrontando `scrollLeft` con l'ultimo valore scritto.
- Fino al 03-12-2026 l'autoscroll ripartiva appena si staccava il dito, mentre l'inerzia di iOS continuava a muovere il carosello: le due spinte si contendevano la posizione e il carosello tremava.

**Pagina del film:** ogni card apre `/cinema/film/[id]?da=sfera` (`filmHref`): id TMDB per i film in sala, UUID per quelli della redazione. Le copie ripetute per il giro infinito sono fuori dal tab e dagli screen reader. Vedi [[areas/feature-cinema/film-al-cinema]].

**Link a `/cinema`:** l'intestazione del carosello ha il link "Trova un cinema vicino ⇢" verso la pagina [[areas/feature-cinema/film-al-cinema]], dove gli stessi film compaiono come "Scelti dalla redazione".

**Props:** `movies: CarouselMovie[]` (`src/lib/cinema/carousel.ts`): `id`, `title`, `director?` (assente per i film TMDB, che mostrano "In sala"), `year`, `themes` (al massimo 3), `poster?`, `inSphere?`.

## Punti di attenzione
- **ID non validi**: in `src/app/sphere/page.tsx` l'id numerico è calcolato come `Number(m.id.split('-')[0])` da un UUID: per la maggior parte degli UUID (che contengono lettere) il risultato è `NaN`, con chiavi React duplicate. Meglio passare l'UUID come stringa.

## Vedi anche
- [[areas/feature-cinema/feature-cinema]] — pagina "Film al cinema" (sale vicine e film in sala in Italia)
- [[feature-redazione]] — torna alla panoramica dell'area
- [[visualizzazione-articoli]] — l'altra sezione della home (`EditorialSection`)
- [[areas/amministrazione/pannello-controllo-admin]] — gestione dal pannello
