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
Sezione "in programmazione" della pagina `/sphere`: un carosello di film in sala gestiti a mano dalla redazione nel pannello admin, con scadenza automatica.

## Analisi tecnica

### Tabella `cinema_movies`
**Definita in:** `supabase/migrations/20260327000100_cinema_movies.sql`
**Colonne:** `id` (UUID), `title`, `director`, `year`, `poster_url`, `themes` (text[]), `expires_at`, `created_at`, `updated_at`.
**RLS:** lettura pubblica solo per righe con `expires_at > now()`; scrittura per `admin` e `redattore`.

### Server Actions
**Percorso:** `src/app/actions/cinema.ts`
- `getCinemaMoviesPublic()` — film non scaduti, per la pagina pubblica.
- `getCinemaMoviesAdmin()`, `getCinemaMovieById(id)` — liste e dettaglio per l'admin.
- `upsertCinemaMovie(formData)`, `deleteCinemaMovie(id)` — verificano il ruolo su `users` prima di scrivere.

UI admin: `src/app/admin/cinema/` (lista, `nuovo`, `[id]`) con il form `src/components/admin/CinemaForm.tsx`.

### NowShowingCarousel
**Percorso:** `src/components/home/NowShowingCarousel.tsx`
**Ruolo:** Carosello orizzontale a scorrimento automatico.

**Descrizione:** i contenuti vengono triplicati e lo scroll avanza di 0,5 px per frame con `requestAnimationFrame`; superato un terzo della larghezza torna indietro di un terzo, creando un loop infinito. Lo scroll si ferma al passaggio del mouse.

**Link a `/cinema`:** l'intestazione del carosello ha il link "Trova un cinema vicino ⇢" verso la pagina [[areas/feature-cinema/film-al-cinema]], dove gli stessi film compaiono come "Scelti dalla redazione".

**Props:** `movies: { id: number; title; director; year; themes: string[]; poster?: string }[]` (in `/sphere/page.tsx` vengono passati al massimo 3 temi per film).

## Punti di attenzione
- **ID non validi**: in `src/app/sphere/page.tsx` l'id numerico è calcolato come `Number(m.id.split('-')[0])` da un UUID: per la maggior parte degli UUID (che contengono lettere) il risultato è `NaN`, con chiavi React duplicate. Meglio passare l'UUID come stringa.
- **Animazione continua**: il loop `requestAnimationFrame` gira anche fuori viewport e non rispetta `prefers-reduced-motion`.

## Vedi anche
- [[areas/feature-cinema/feature-cinema]] — pagina "Film al cinema" (sale vicine e film in sala in Italia)
- [[feature-redazione]] — torna alla panoramica dell'area
- [[visualizzazione-articoli]] — l'altra sezione della home (`EditorialSection`)
- [[areas/amministrazione/pannello-controllo-admin]] — gestione dal pannello
