---
titolo: "Index — Feature Cinema"
tipo: index
data-creazione: 02-12-2026
data-aggiornamento: 02-12-2026
agente: relatore
macroarea: feature-cinema
---

# Feature - Cinema

## Scopo e responsabilità
Pagina `/cinema`, "Film al cinema". Mostra due cose:
- i film in sala in Italia;
- il cinema più vicino all'utente, con un raggio a scelta.

La posizione viene chiesta solo con il consenso esplicito e non lascia mai il dispositivo.

Gli orari delle singole sale non sono ancora integrati (Fase 2, servono un fornitore e un budget): intanto ogni sala rimanda al proprio sito.

## File che compongono questa area
- `src/app/cinema/page.tsx` — pagina (RSC): sala più vicina, "Scelti dalla redazione", "In sala in Italia", attribuzioni
- `src/components/cinema/CinemaFinder.tsx` — ricerca della sala (client): consenso, raggio, sala consigliata, ripieghi
- `src/components/cinema/NowPlayingGrid.tsx` — griglia dei film in sala
- `src/lib/cinema/geo.ts` — distanze, raggio, sala consigliata (funzioni pure, con test)
- `src/lib/cinema/cities.ts` — città italiane con coordinate per il ripiego "scegli la città"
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
- 02-12-2026 — Creata l'area (Fase 1: sale da OSM, film in sala da TMDB, nessun orario).
