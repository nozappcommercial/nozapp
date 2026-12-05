---
titolo: "Index — Feature Cinema"
tipo: index
data-creazione: 02-12-2026
data-aggiornamento: 05-12-2026
agente: relatore
macroarea: feature-cinema
---

# Feature - Cinema

## Scopo e responsabilità
Pagina `/cinema`, "Film al cinema". Mostra due cose:
- i film in sala in Italia, dalle uscite più recenti;
- il cinema più vicino all'utente, con un raggio a scelta.

Ogni film (nel carosello della sfera e in `/cinema`) apre la sua pagina `/cinema/film/[id]` con la scheda di TMDB.

La posizione viene chiesta solo con il consenso esplicito e non lascia mai il dispositivo.

Gli orari delle singole sale non sono ancora integrati (Fase 2, servono un fornitore e un budget): intanto ogni sala rimanda al proprio sito.

## File che compongono questa area
- `src/app/cinema/page.tsx` — pagina (RSC): sala più vicina, "Scelti dalla redazione", "In sala in Italia", attribuzioni
- `src/components/cinema/CinemaFinder.tsx` — ricerca della sala (client): consenso, raggio, sala consigliata, ripieghi
- `src/components/cinema/NowPlayingGrid.tsx` — griglia dei film in sala
- `src/app/cinema/film/[id]/page.tsx` — pagina del film (RSC), stessa pagina per tutti i film
- `src/components/cinema/BackLink.tsx` — link "indietro" della pagina del film (client)
- `src/components/cinema/theme.ts` — colori del tema delle pagine `/cinema`
- `src/lib/cinema/film-page.ts` — id della pagina, normalizzazione dei dati TMDB, ricerca dei film della redazione (funzioni pure, con test)
- `src/lib/cinema/movie-details.ts` — dati della pagina del film, in cache (24 h)
- `src/lib/cinema/tmdb.ts` — client TMDB condiviso (chiave v3 o token v4, timeout 4 s)
- `src/lib/cinema/catalog.ts` — letture del catalogo `films` / `film_themes` senza cookie
- `src/lib/cinema/release-order.ts` — ordine per data di uscita (con test)
- `src/lib/cinema/geo.ts` — distanze, raggio, sala consigliata (funzioni pure, con test)
- `src/lib/cinema/cities.ts` — capoluoghi con coordinate (suggerimenti immediati)
- `src/lib/cinema/comuni.ts` (+test), `src/components/cinema/ComuneSearch.tsx`, `public/data/comuni.json` — ricerca di qualsiasi comune (7892, da `scripts/build-comuni.mjs`)
- `src/lib/cinema/osm.ts` — query Overpass e conversione in righe `cinemas` (con test)
- `src/lib/cinema/directory.ts` — elenco delle sale in cache (24 h)
- `src/lib/cinema/now-playing.ts` — TMDB `now_playing` IT in cache (6 h)
- `src/lib/cinema/catalog-match.ts` — collegamento dei film in sala al catalogo (con test)
- `src/app/api/cinema/directory/route.ts` — `GET` elenco pubblico delle sale
- `src/app/api/admin/sync-cinemas/route.ts` — import da OpenStreetMap (protetto da `CRON_SECRET`)
- `supabase/migrations/20261202000000_cinemas.sql` — tabella `cinemas`

## Sezioni di approfondimento
- [[film-al-cinema]] — flusso, privacy, cache, fonti dati e termini d'uso, messa in produzione

## Dipendenze da altre macroaree
- [[areas/feature-redazione/cinema-in-sala]] — `cinema_movies` diventa "Scelti dalla redazione"; il carosello della sfera porta a `/cinema`
- [[areas/feature-sphere/feature-sphere]] — badge "Nella sfera" per i film in sala presenti nel catalogo
- [[areas/infrastruttura/api-routes]] — nuove rotte `/api/cinema/directory` e `/api/admin/sync-cinemas`

## Cronologia modifiche
- 03-12-2026 — Pagina del film `/cinema/film/[id]`; film in sala ordinati per data di uscita; riedizioni segnalate nella griglia.
- 02-12-2026 — Creata l'area (Fase 1: sale da OSM, film in sala da TMDB, nessun orario).
