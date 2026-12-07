---
titolo: "Film al cinema"
tipo: section
data-creazione: 02-12-2026
data-aggiornamento: 05-12-2026
agente: relatore
macroarea: feature-cinema
---

# Film al cinema

## Panoramica
`/cinema` risponde a due domande:
- "cosa c'è in sala in Italia?", con TMDB;
- "qual è il cinema più vicino?", con le sale di OpenStreetMap salvate in Supabase.

La pagina è riservata agli utenti autenticati, come la sfera. La nav ad ancore della home è nascosta: la pagina ha il suo link "Torna alla Sfera".

## Flusso

1. L'utente preme **"Usa la mia posizione"**. La posizione non viene mai chiesta al caricamento della pagina.
2. Il browser chiede il permesso (`navigator.geolocation.getCurrentPosition`, bassa precisione, timeout 12 s).
3. Le coordinate vengono arrotondate a 2 decimali (~1 km) e tenute solo nello stato React.
4. In parallelo il client scarica `GET /api/cinema/directory`, che è senza parametri e contiene tutte le sale attive.
5. `findNearby` calcola le distanze nel browser.
   - Raggio di default: 15 km; si può scegliere tra 5, 15, 30 e 50 km.
   - Se il raggio scelto è vuoto, la ricerca si allarga a 15, 30 e 50 km e lo dice.
6. `recommendCinema` sceglie la sala consigliata: la più vicina, ma se una sala con sito web è al massimo 2 km più lontana si preferisce quella, perché lì si leggono gli orari. Le altre sale (fino a 12) sono selezionabili.
7. Scheda della sala:
   - pulsanti "Orari sul sito del cinema" (o "Cerca gli orari") e "Indicazioni" (link a Google Maps costruito con nome e indirizzo della sala, mai con la posizione dell'utente);
   - un riquadro dice che gli orari non sono ancora integrati.

### Ripieghi
| Situazione | Cosa vede l'utente |
|---|---|
| Permesso negato | Messaggio + "Cerca un comune" (elenco statico di tutti i comuni, nessun geocoder) |
| Geolocalizzazione assente, errore o timeout | Stesso messaggio, con il testo "non riesco a determinare la posizione" |
| Nessuna sala entro 50 km | "Nessuna sala entro 50 km" + lista nazionale sotto |
| Elenco sale non disponibile (tabella vuota, Supabase giù) | Messaggio + lista nazionale |
| TMDB non configurato o in errore | Riquadro "programmazione nazionale non disponibile"; "Scelti dalla redazione" resta |

La lista **"In sala in Italia"** (TMDB) e **"Scelti dalla redazione"** (`cinema_movies`) sono sempre visibili, con o senza posizione. Ogni film apre la sua pagina (vedi sotto).

## Pagina del film: `/cinema/film/[id]`
Stessa pagina per tutti i film, cambia solo il contenuto (come `/redazione/[slug]`).

- **Id accettati** (`parseFilmRouteId`):
  - numero: id TMDB, usato dai film in sala;
  - UUID: film della redazione (`cinema_movies`, solo se non scaduto). Se ha `tmdb_id` (scelto con la ricerca TMDB del modulo admin) si usa quello; altrimenti viene cercato su TMDB per titolo e anno (`/search/movie`, cache 7 giorni) e serve un titolo uguale, italiano o originale, con anno ±1: meglio nessuna scheda che quella di un altro film. Se TMDB non lo trova, la pagina mostra i dati inseriti dalla redazione.
  - Qualsiasi altro valore, o un film inesistente: 404.
- **Dati** (TMDB `/movie/{id}?append_to_response=credits,videos,release_dates`, cache 24 ore per film, gli errori non vanno in cache):
  - locandina, immagine di sfondo, titolo e titolo originale (se diverso), anno, durata, divieto in Italia;
  - regia, generi, paese, data di uscita **nelle sale italiane** se TMDB la conosce, altrimenti quella principale;
  - frase di lancio, trama, primi 8 interpreti;
  - trailer: il migliore tra i video YouTube (trailer prima dei teaser, italiano prima dell'inglese). È un **link** a YouTube, non un video incorporato: niente cookie di terze parti in pagina.
- **Catalogo**: se il film è anche nel catalogo nozapp (stesso collegamento per titolo e anno dei film in sala) compaiono il badge "Nella sfera" e i suoi temi; altrimenti i temi scelti dalla redazione.
- **Titolo a schermo intero**: la sezione `#film-titolo` (immagine di sfondo, locandina, titolo, anno, durata) occupa tutto lo schermo. Con `SectionScrollSnap` (lo stesso della sfera) il primo scorrimento verso il basso porta alla scheda (`#scheda`), che poi scorre liberamente; in su dall'inizio della scheda si torna al titolo. Su mobile l'immagine di sfondo, orizzontale, occupa il 62% in alto; senza immagine di sfondo si usa la locandina sfocata.
- **Azioni**: "Trova un cinema vicino" (porta a `/cinema`) e "Guarda il trailer", in testa alla scheda.
- **Link "indietro"**: i link interni aggiungono `?da=sfera` o `?da=cinema`. In quel caso il link torna indietro nella cronologia, così la sfera non ricarica il grafo; aperta da fuori, la pagina porta a `/sphere#cinema` o `/cinema`. Serve soprattutto nella PWA, che non ha il pulsante indietro.
- **TMDB non disponibile** (chiave mancante, timeout, errore): la pagina resta visibile, con i dati della redazione se ci sono, e dice che la scheda non è disponibile.
- Riservata agli utenti autenticati come il resto di `/cinema`; la nav della home è nascosta.

## Ricerca di un comune (05-12-2026)
La casella "Cerca un comune" (`ComuneSearch.tsx`, combobox ARIA: frecce, Invio, Esc) sostituisce il menu dei capoluoghi.
- **Dati**: `public/data/comuni.json` (281 KB, ~100 KB compresso), `[nome, sigla, lat, lng]` per 7892 comuni, generato con `node scripts/build-comuni.mjs` da OpenStreetMap (confini `admin_level=8` con `ref:ISTAT`, centro della relazione; sigla dalla provincia `admin_level=6`, con ripieghi per la Valle d'Aosta e per i codici delle vecchie province sarde). Da rigenerare quando cambiano i comuni.
- **Caricamento**: il file si scarica solo al primo focus sulla casella; nel frattempo i suggerimenti vengono dai capoluoghi di `cities.ts`. La ricerca avviene nel browser (`searchComuni`: nome uguale, poi inizio, poi parola interna; senza accenti né apostrofi; "castro le" o "Castro (LE)" filtra per provincia). Nessun dato inviato al server.
- Provato: "San Giovanni Rotondo" da tastiera, "Livigno" → Cinelux a 2,5 km.

## Privacy
- Il server non riceve mai le coordinate: nessuna richiesta porta lat/lng, né in URL né nel body.
- Fuori dal browser escono solo:
  - la richiesta dell'elenco completo delle sale;
  - i link che l'utente clicca: sito del cinema, Google Maps con nome e indirizzo della sala, ricerca orari.
- Nessuna persistenza: niente `localStorage`, `sessionStorage` o cookie per la posizione.
- La bozza in `/privacy` elenca la posizione approssimativa e le fonti dati (TMDB, OSM).

## Dati e cache

### Sale: tabella `cinemas`
- Definita in `supabase/migrations/20261202000000_cinemas.sql`.
- Colonne:
  - `id`: id OSM, es. `node/123`;
  - `name`, `lat`, `lng`, `address`, `city`, `province`, `postcode`, `website`, `screens`;
  - `source`, `provider_ids` (jsonb, per la Fase 2), `active`, `last_seen_at`.
- RLS: lettura pubblica delle sole sale `active`; scrive solo il service role.
- Import: `/api/admin/sync-cinemas` con `Authorization: Bearer CRON_SECRET`.
  - `GET`: il server scarica da Overpass; `POST`: riceve i dati Overpass già scaricati (vedi sotto).
  - `?dryRun=1` restituisce solo i conteggi.
  - Prova in ordine le istanze Overpass comunitarie `ovp.dresel.systems` e `overpass.private.coffee`, oppure `OVERPASS_URL`.
  - Scarta le sale senza nome o dismesse e rimuove i doppioni (stesso nome entro 150 m).
  - Fa l'upsert e poi disattiva le sale non più presenti.
  - Sotto le 200 sale si ferma senza modificare nulla, perché la risposta è sospetta.
  - A fine import invalida la cache dell'elenco (`revalidateTag('cinema-directory', 'max')`).
- Ordine di grandezza (prova del 02-12-2026): 1.465 elementi OSM → **1.360 sale**, di cui 483 con sito web. Solo ~37% ha `addr:city`, per questo il ripiego usa le coordinate delle città e non il campo città.
- **Non usare** `overpass-api.de`: la sua policy vieta l'uso da siti e app.
- Frequenza consigliata: una volta al mese.

### Elenco pubblico: `GET /api/cinema/directory`
- `unstable_cache` per 24 h (tag `cinema-directory`).
- `Cache-Control: public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800`.
- ~250 KB di JSON non compresso (~1.400 sale).
- In caso di errore risponde `available: false` con `no-store`, così l'errore non resta in cache.

### Film in sala: `src/lib/cinema/now-playing.ts`
- TMDB `/movie/now_playing?region=IT&language=it-IT`, 2 pagine (~40 film).
- **Ordine**: dalla data di uscita più recente (`sortByReleaseDesc`), sia nella griglia sia nel carosello della sfera; i film della redazione restano in testa al carosello. Con `region=IT` la data è quella dell'uscita italiana.
- **In sala e Prossimamente** (dal 04-12-2026, `release-order.ts`): TMDB comprende anche film che escono nei giorni successivi. Un film è "in sala" se esce oggi o prima, con la data di oggi nel fuso `Europe/Rome` (`todayInRome`, `splitByRelease`); senza data si considera in sala. La divisione si fa a ogni richiesta, non dentro la cache di 6 ore. "In sala in Italia" mostra solo i film usciti; sotto, la sezione **Prossimamente** elenca gli altri dal più vicino, con l'etichetta "Dal 9 dic". Il sottotitolo "Uscite dal … al …" va dall'inizio della finestra TMDB all'uscita più recente tra i film in sala (`releasedRange`). Il carosello della sfera usa solo i film in sala.
- **Riedizioni**: TMDB include classici tornati in sala con la data di uscita originale (es. "2001: Odissea nello spazio", 1968). Nella griglia le date precedenti alla finestra delle uscite diventano "Di nuovo in sala · anno"; nell'ordine finiscono in fondo.
- `unstable_cache` per 6 h: circa 2 chiamate TMDB ogni 6 ore, a prescindere dal traffico. Gli errori non vengono messi in cache.
- Collegamento al catalogo: `films.id` non è un id TMDB, quindi il match si fa per titolo normalizzato (italiano o originale) e anno ±1 (`catalog-match.ts`). I film collegati mostrano il badge "Nella sfera" e fino a 2 temi (`film_themes`, tradotti con `theme_translations`: vedi [[areas/feature-redazione/grafo-editoriale]]).
- Richiede `TMDB_API_KEY`, chiave v3 o token v4 `eyJ…`. Senza chiave la sezione mostra il ripiego.

## Termini d'uso delle fonti
- **OpenStreetMap (ODbL)**: in fondo alla pagina "Elenco delle sale © OpenStreetMap", con link a /copyright.
- **TMDB**:
  - attribuzione e frase obbligatoria (`TMDB_NOTICE`) in fondo alla pagina;
  - **la licenza gratuita è solo non commerciale**: se NoZapp genera ricavi serve un accordo scritto con TMDB.
- **Scraping di MYmovies/ComingSoon/circuiti escluso**:
  - MYmovies lo vieta in modo esplicito (riserva TDM, art. 70-quater L. 633/1941);
  - per gli altri vale il diritto sui generis sulle banche dati (art. 102-bis).

## Messa in produzione e aggiornamento mensile
1. Migrazione `20261202000000_cinemas.sql` applicata (02-12-2026). Migrazione `20261203000000_cinema_movies_tmdb_id.sql` (colonna facoltativa `tmdb_id`) applicata (03-12-2026).
2. `TMDB_API_KEY` e `CRON_SECRET` impostate su Vercel (Production) (02-12-2026).
3. Primo import fatto il 02-12-2026: 1.360 sale.

**Aggiornare le sale (una volta al mese).** Le istanze Overpass pubbliche possono rifiutare le richieste che partono da Vercel: il 02-12-2026 la `GET` ha risposto "Nessuna istanza Overpass disponibile". La strada affidabile è scaricare i dati dal proprio computer e inviarli alla rotta con `POST`.

```bash
# CRON_SECRET in una variabile della shell (non resta nella cronologia)
read -s "SECRET?Incolla CRON_SECRET: "
# 1. scarica le sale italiane da OpenStreetMap (~450 KB, 30-90 s)
curl -s -A "nozapp-cinema-sync/1.0" -o cinema-osm.json --data-urlencode 'data=[out:json][timeout:180];area["ISO3166-1"="IT"][admin_level=2]->.it;nwr["amenity"="cinema"](area.it);out center tags;' https://ovp.dresel.systems/api/interpreter
# 2. prova (solo conteggi), poi import vero
curl -X POST -H "Authorization: Bearer $SECRET" -H "Content-Type: application/json" --data-binary @cinema-osm.json "https://nozapp.vercel.app/api/admin/sync-cinemas?dryRun=1"
curl -X POST -H "Authorization: Bearer $SECRET" -H "Content-Type: application/json" --data-binary @cinema-osm.json "https://nozapp.vercel.app/api/admin/sync-cinemas"
```

Resta disponibile anche la `GET` della stessa rotta: il server scarica da solo, se le istanze Overpass rispondono a Vercel. In caso di errore, nella risposta `failures` dice quale istanza ha fallito e perché.

**Cache:** un elenco vuoto (import non ancora fatto) o una lista TMDB vuota **non** vengono messi in cache, così si vedono i dati appena l'import è fatto.

## Fase 2: orari (non implementata)
- Interfaccia `ShowtimesProvider` e una rotta `GET /api/cinema/[cinemaId]/showtimes?date=YYYY-MM-DD`: solo l'id della sala, mai le coordinate. Cache di 30–60 minuti per sala e giorno.
- Candidato principale: **International Showtimes**. Ha una prova gratuita di 7 giorni per verificare la copertura italiana con `GET /v5/countries`; poi Basic 149 €/mese e Business 299 €/mese per mercato. Il caching è permesso.
- Alternativa: **MovieGlu**, su preventivo. `cinemasNearby` richiede la posizione e non è cacheabile: usare la nostra `cinemas` e solo `cinemaShowTimes` per id.
- Le sale del fornitore si collegano a quelle OSM in `cinemas.provider_ids`, per distanza (< 150 m) e somiglianza del nome.

## Punti di attenzione
- La lista TMDB indica le uscite recenti in Italia, non la programmazione effettiva delle sale vicine.
- I dati OSM possono essere incompleti: sale mancanti o siti web vecchi.
- `unstable_cache` è deprecato in Next 16 a favore di `use cache` (Cache Components, non attivo nel progetto): migrare insieme al resto del progetto.

## Vedi anche
- [[feature-cinema]] — panoramica dell'area
- [[areas/feature-redazione/cinema-in-sala]] — selezione manuale della redazione
- [[areas/infrastruttura/api-routes]] — le altre rotte API
