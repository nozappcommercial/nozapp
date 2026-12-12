# Review: generazione della Sfera semantica e dei consigli

Stato del codice: branch `onboarding-v2`, 12 dicembre 2026. È solo una review: non ho modificato codice.
I riferimenti `file:riga` puntano al codice di oggi.

---

## 1. Mappa del flusso dei dati

```
ONBOARDING (client)                         API
OnboardingFlow → logic.buildPayload ──POST──▶ /api/onboarding/complete
  reactions {filmId: loved|disliked|unseen}     ├─ DELETE user_pillars (utente)
  pillars [{filmId, rank}] (max 6 lato client)  ├─ INSERT user_pillars (film_id, rank)
                                                ├─ UPSERT user_onboarding_results.result = {pillars, reactions, …}  ← nessuno lo rilegge
                                                └─ UPSERT users (onboarding_complete, abbonamenti, dati anagrafici)

INTERAZIONI NELLA SFERA
  Visto / Mi piace / Ignora → upsertMovieInteraction (app/actions/movies.ts) → user_film_interactions (1 riga per film)
  Da vedere                 → setWatchlist (app/actions/watchlist.ts)       → user_watchlist
  Ordine pilastri (profilo) → reorderPillars (lib/actions/profile_actions.ts) → user_pillars.rank
  Nessuna rivalidazione: la sfera si aggiorna in modo ottimistico e si rigenera al prossimo caricamento.

GENERAZIONE (server, a ogni apertura di /sphere) — app/actions/graph.ts getPersonalizedGraph
  1. in parallelo: rate limit, traduzioni, abbonamenti, interazioni, pilastri, watchlist
  2. archi che toccano i pilastri            → selectShell1 (lib/graph/personalized.ts): max 40
  3. archi che toccano guscio 1 + "Mi piace"  → selectShell2: fino a 100 nodi totali
  4. in parallelo: film, archi che toccano TUTTI i nodi, articoli che li citano
  5. nodi (pilastri per rank, poi guscio 1, poi guscio 2) + archi tra nodi mostrati (1 per coppia)

PAGINA — app/sphere/page.tsx
  edges.slice(0, 150)  →  SphereWithProfile → SemanticSphereV2

CLIENT — components/sphere-v2/SemanticSphereV2.tsx (tutto calcolato sugli archi già tagliati)
  computeJourney (lib/sphere-v2/journey.ts)      → tappe, "Sei qui", prossime tappe
  strongestPath  (lib/graph/traversal.ts)        → "Perché questo film?"
  computeRelevance (lib/sphere-v2/relevance.ts)  → dimensione nodi, etichette, ordine di "Stasera"
  pickTonight    (lib/sphere-v2/tonight.ts)      → "Stasera cosa guardo" (3 film)

ARCHI (fonte unica: editorial_edges)
  scritti dalla redazione + proposti da lib/graph/auto-links.ts (TF‑IDF su temi/generi, peso 0.5–1.5)
```

Il punto chiave: **l'unico segnale di gusto che entra nella generazione sono i pilastri** (più i "Mi piace" dati nella sfera). Il resto dell'onboarding (film amati non scelti come pilastri, "No", "Non visto") viene salvato e mai riletto.

---

## 2. Problemi, in ordine di gravità

### A. Bug (comportamento sbagliato visibile all'utente)

**A1. "Stasera cosa guardo" propone i pilastri, cioè film che l'utente ama e ha già visto.**
`pickTonight` (`src/lib/sphere-v2/tonight.ts:120`) esclude solo i film con interazione `seen`/`liked`/`ignored`. I pilastri non hanno un'interazione (l'onboarding non la scrive), e `computeRelevance` dà al guscio 0 la base più alta (`SHELL_BASE = [1, 0.55, 0.3]`, `relevance.ts:19`). Risultato: con il limite di 2 film per guscio, **fino a 2 delle 3 proposte possono essere pilastri**, e sono anche le più probabili. Il test (`tonight.test.ts:39`) mette apposta un film nel guscio 0 tra i candidati, quindi il comportamento non è coperto.
Correzione: escludere `shell === 0` in `pickTonight` (e, meglio, trattare i pilastri come "visti" ovunque).

**A2. Il taglio `edges.slice(0, 150)` toglie archi a caso, e con loro collegamenti, percorso e "Perché".**
`src/app/sphere/page.tsx:66`. Gli archi arrivano nell'ordine restituito da Postgres (nessun `order`), quindi il taglio non tiene i più forti né quelli pilastro→guscio 1. Con 100 nodi e i collegamenti automatici (4 per film) gli archi tra nodi mostrati superano facilmente 150. Conseguenze:
- nodi del guscio 1 scelti *perché* collegati a un pilastro che compaiono senza quel collegamento (galleggiano);
- `strongestPath` ("Perché questo film?") restituisce `null` o un percorso più debole di quello reale;
- `computeJourney` perde tratti e prossime tappe; la lista dei collegamenti nel pannello è incompleta;
- `computeRelevance` calcola il grado su un sottoinsieme casuale.
Il commento ("fallback if DB edges are too sparse") non corrisponde a quello che fa.

**A3. Le query sugli archi possono essere troncate in silenzio a 1000 righe.**
`graph.ts:147`, `:155`, `:171` usano `.or(from.in(...),to.in(...))` senza `range`/`limit`. PostgREST di Supabase applica un `max-rows` (1000 di default): la query finale chiede gli archi che toccano *uno qualsiasi* dei 100 nodi, compresi quelli verso film fuori dalla sfera, e poi li filtra in JS. Con ~8 archi per film si è già vicini al limite; oltre, archi e candidati spariscono senza errore. Stesso rischio per `edges2` (40 film del guscio 1 + tutti i "Mi piace").

**A4. Onboarding non atomico: un errore lascia l'utente senza pilastri.**
`route.ts:95-119`: prima `DELETE` di tutti i pilastri (errore solo loggato), poi `INSERT`. Se l'insert fallisce (rete, vincolo `UNIQUE(user_id, film_id)` se il delete non è andato), l'utente resta con zero pilastri → `/sphere` mostra "Sfera in preparazione". Se fallisce l'upsert su `users` dopo aver già scritto i pilastri, `onboarding_complete` resta falso con i pilastri nuovi.
Inoltre `film_id: String(p.filmId)` (`:107`) manda una stringa in una colonna `INTEGER` (funziona per cast implicito, ma `filmId` accetta qualsiasi stringa).

**A5. Il server non valida i pilastri.**
Lo schema (`route.ts:10-14`) accetta qualsiasi numero di pilastri (`MAX_PILLARS = 6` vale solo nel client), rank duplicati o non contigui, film duplicati (→ errore 500 dal vincolo UNIQUE), id di film inesistenti (→ errore FK). `reactions` è `z.any()`. Un client vecchio o modificato può creare una sfera con 40 "pilastri".

**A6. `reorderPillars` ignora gli errori e non controlla l'insieme.**
`profile_actions.ts:220-228`: i risultati di `Promise.all` non vengono letti (un update fallito passa per riuscito); gli id non vengono confrontati con i pilastri dell'utente, quindi un elenco parziale lascia due pilastri con lo stesso rank.

**A7. Un errore di rate limit o di rete rompe l'intera pagina.**
`getPersonalizedGraph` lancia eccezioni (`graph.ts:121`, `:123`, `:148`…) e `page.tsx:33` non le gestisce: con 120 aperture/ora (o un errore temporaneo di Supabase) l'utente vede la pagina d'errore invece della sfera o di un messaggio. Anche le sezioni Redazione e Cinema, che non dipendono dal grafo, spariscono.

### B. Casi limite

**B1. Utente con pilastri senza collegamenti.** Se nessun arco tocca i pilastri, `shell1 = []` e quindi anche `shell2 = []` (`graph.ts:154`: le sorgenti sono solo guscio 1 + "Mi piace"). La sfera mostra 1–6 punti isolati, senza "Stasera" utile e senza percorso. Nessun ripiego (es. vicini per temi/generi calcolati al volo, o film popolari dello stesso genere).

**B2. Utente senza pilastri** (onboarding saltato o fallito, vedi A4): grafo vuoto anche se ha dei "Mi piace" (`graph.ts:146`). Il messaggio parla di "sistema che sta elaborando i tuoi gusti", che non è vero: non c'è nessuna elaborazione in corso.

**B3. Un solo pilastro molto collegato domina.** `selectShell1` ordina tutti i candidati per punteggio unico: se il pilastro 3 ha 30 archi forti e il pilastro 1 (il vertice) ne ha 3, il guscio 1 è quasi tutto del pilastro 3. Non c'è una quota per pilastro né diversità.

**B4. Film "Mi piace" che escono dalla sfera.** Un film piaciuto resta nella sfera solo se è ancora candidato del guscio 1 o 2 (la priorità `visited` lo mette davanti, ma solo se compare tra i candidati). Se cambia il guscio 1 (nuovo ordine dei pilastri, nuovi archi, il genitore ignorato), il film piaciuto e la sua tappa del percorso spariscono, e con lui la sua funzione di seme. Il "Mi piace" non ha mai un posto garantito.

**B5. Ordine del percorso instabile.** Le tappe sono ordinate per `updated_at` (`journey.ts:67`), che cambia a ogni modifica dell'interazione: passare da "Visto" a "Mi piace" sposta il film in fondo al percorso e cambia "Sei qui". Togliere e rimettere "Visto" fa lo stesso. Manca la data della *prima* visione.

**B6. Pilastri ignorati.** I pilastri restano nel guscio 0 anche se segnati "Ignora" (scelta voluta), ma il client li conta e li mostra comunque; "Ignora" su un pilastro non ha effetto visibile e non c'è un modo di togliere un pilastro dalla sfera.

**B7. `?film=<id>` per un film collegato ma fuori dai 100.** Il messaggio "segna altri film che ti piacciono per arrivarci" è corretto solo in parte: con il taglio a 100 nodi e la priorità per forza, il film può non arrivarci mai.

### C. Query lente o ripetute

**C1. Tre round trip in serie sugli archi, che si sovrappongono.** Archi dei pilastri → archi del guscio 1 → archi di tutti i nodi. La terza query rilegge quasi tutto quello che le prime due hanno già letto: gli unici archi nuovi sono quelli tra due film del guscio 2. Si possono riusare `edges1 ∪ edges2` e chiedere solo `from.in(shell2) AND to.in(shell2)`, oppure fare tutto in una funzione SQL (vedi proposta P5).

**C2. Nessun indice su `editorial_edges(from_film_id)` e `(to_film_id)`.** Nelle migrazioni non ce n'è nessuno (né un vincolo di unicità sulla coppia). Ogni `.or(from.in, to.in)` è una scansione completa; con migliaia di archi automatici diventa il costo dominante di ogni apertura della sfera.

**C3. Si scaricano archi che poi si buttano.** La query finale (`graph.ts:171`) riporta tutti gli archi incidenti ai 100 nodi, anche verso film esterni; servono solo quelli *tra* i nodi. Con `.in('from_film_id', ids).in('to_film_id', ids)` si scaricano solo quelli utili (e si evita A3).

**C4. Il grafo si ricalcola da zero a ogni apertura**, sempre identico finché pilastri, interazioni e archi non cambiano. Nessuna cache per utente.

**C5. `getProfileData` rifà una versione diversa del calcolo dei gusci.** `profile_actions.ts:121-158`: due query di archi in serie per contare "Affinità" e "Scoperta", senza limiti a 40/100, senza escludere gli ignorati. Quando il profilo è aperto dalla sfera i conteggi arrivano già da `shellCounts` e questo calcolo è sprecato; quando non arrivano, i numeri non coincidono con la sfera (possono essere centinaia contro i 40/60 mostrati). Nello stesso `Promise.all` ci sono una query duplicata dei pilastri (`shell1Res`) e un placeholder (`shell2Res`) mai usati.

### D. Logica di punteggio discutibile

**D1. Il rank dei pilastri non conta.** L'onboarding chiede un ordine ("vertice = rank 1"), ma `selectShell1` dà fattore 1 a tutti i pilastri (`personalized.ts:94`), e `strongestPath` pure (`SemanticSphereV2.tsx:218`). Il rank decide solo l'ordine dei nodi e il "Sei qui" iniziale.

**D2. La somma dei pesi premia i film "hub".** Il punteggio di un candidato è la somma dei pesi verso le sorgenti. Nel guscio 2, con 40 sorgenti a fattore 1, vincono i film con più archi in assoluto, che sono gli stessi per quasi tutti gli utenti: la "Scoperta" tende a essere uguale per tutti. Manca una normalizzazione per grado (es. dividere per `log(1 + grado)` o usare un random walk con restart, vedi P2).

**D3. Il guscio 2 non eredita la forza del guscio 1.** Un film del guscio 1 entrato per un pelo vale come sorgente quanto il più forte (`selectShell2`, fattore 1 per tutti). Il punteggio dovrebbe propagarsi (punteggio del genitore × peso dell'arco).

**D4. Gli archi "contrast" contano come affinità.** Un arco di contrasto ha lo stesso peso di uno tematico nella somma; il tipo serve solo come spareggio. Un film collegato a un pilastro "per contrasto" con peso 1.5 batte uno tematico a 1.0. Per la scoperta può avere senso, ma non per l'affinità del guscio 1.

**D5. Archi doppi sommati.** `rankCandidates` deduplica per `src-other-type` (`personalized.ts:62`): due archi tra la stessa coppia con tipo diverso (es. uno redazionale tematico e uno automatico stilistico) si sommano. Il commento dice il contrario ("il più forte vince"). Nella costruzione finale degli archi (`graph.ts:211`) invece vince il *primo* arrivato, non il più forte: label e tipo mostrati dipendono dall'ordine del DB.

**D6. I segnali negativi non si propagano.** "Ignora" toglie il singolo film ma non penalizza i suoi vicini; i "No" dell'onboarding non esistono per la generazione. Chi ignora cinque horror continua a ricevere horror.

**D7. La rilevanza di "Stasera" dipende dal guscio più che dal gusto.** `computeRelevance` pesa il guscio al 60% e il grado al 30%: tra i film non visti, il guscio 1 batte quasi sempre il guscio 2 a prescindere dal collegamento con ciò che l'utente ama. Il bonus "Da vedere" (watchlist) non c'è: un film che l'utente ha messo in lista non è favorito stasera.

**D8. Il peso del guscio nelle prossime tappe è fisso.** `journey.ts:88`: `+0.5` se il candidato non torna verso l'interno, `+0.25` se va al guscio successivo. Con pesi degli archi tra 0.5 e 1.5, questi bonus contano più del collegamento stesso: un arco debole verso l'esterno batte un arco forte nello stesso guscio. È una scelta di design, ma andrebbe esplicitata e tarata.

### E. Codice morto o fuorviante

- `src/lib/graph/traversal.ts:1-105`: `FilmNode`/`FilmEdge` locali (diversi da `src/types/graph.ts`), `connectedTo`, `edgesOf`, `neighbors`, `buildNavContext` sono usati solo dai test; la sfera v2 non li importa.
- `profile_actions.ts:72-80`: `shell1Res` e `shell2Res` mai letti; tutto il calcolo `sphereStats` (vedi C5).
- `user_onboarding_results.result.reactions`: salvato e mai riletto (vedi P1: è il dato più utile che non usiamo).
- `page.tsx:65`: commento sul taglio a 150 che non corrisponde al comportamento.
- `route.ts:159-161`: due `console.log` di successo, uno con l'intero record utente nei log.
- `personalized.ts:62`: commento sulla deduplica che non corrisponde al codice (D5).
- `TYPE_RANK` / `TYPE_ORDER` duplicati in `personalized.ts` e `traversal.ts`; `LIKED_FACTOR` importato nel client per replicare la logica del server (stesso numero, due posti in cui può divergere).

---

## 3. Proposte di miglioramento

Costo: **S** = qualche ora, **M** = 1–2 giorni, **L** = più giorni / richiede migrazioni o dati nuovi.

### Correzioni rapide (da fare per prime)

| # | Proposta | Guadagno atteso | Costo |
|---|---|---|---|
| Q1 | Escludere i pilastri da "Stasera" (`shell === 0`), test compreso (A1). | Elimina il bug più visibile dei consigli. | S |
| Q2 | Sostituire `slice(0, 150)` con un taglio ragionato: prima l'arco più forte che collega ogni nodo al guscio interno (albero di copertura), poi gli altri per peso decrescente. Passare al client anche l'elenco completo (o almeno quello) per percorso e "Perché"; il taglio serve solo al disegno (A2). | Niente nodi galleggianti, "Perché" e percorso corretti. | S–M |
| Q3 | Query finale con `.in(from, ids).in(to, ids)`; riuso di `edges1`/`edges2`; `order` esplicito. Indici `editorial_edges(from_film_id)`, `(to_film_id)` e unicità `(least, greatest, type)` (A3, C1–C3). | Meno dati scaricati, niente troncamento silenzioso, 1 query in meno, query indicizzate. | S |
| Q4 | Onboarding in una funzione SQL (RPC) transazionale: valida max 6 pilastri, rank 1..n, film esistenti e distinti; sostituisce i pilastri in un'unica transazione (A4, A5). `reorderPillars` nella stessa RPC o con controllo degli errori (A6). | Nessun utente lasciato senza sfera; dati coerenti. | S–M |
| Q5 | In `page.tsx`, gestire l'errore di `getPersonalizedGraph` (es. `Promise.allSettled`) e mostrare un messaggio nella sola sezione sfera (A7). | La pagina non cade per un rate limit. | S |
| Q6 | Rimuovere il codice morto (sezione E) e il calcolo `sphereStats` doppio; i conteggi del profilo vengono dalla sfera o da una funzione condivisa (C5). | Meno query, numeri coerenti. | S |

### Rilevanza dei film proposti

| # | Proposta | Guadagno atteso | Costo |
|---|---|---|---|
| P1 | **Usare tutto l'onboarding.** Al salvataggio, scrivere i film amati non scelti come pilastri come "Mi piace" (semi a fattore ridotto), i pilastri come "visti", i "No" come segnale negativo (nuovo tipo `disliked` o tabella di preferenze). Retroattivo per chi ha già fatto l'onboarding, leggendo `user_onboarding_results`. | Sfera più ricca da subito (fino a 15 segnali invece di ≤6), meno casi B1. Risolve A1 alla radice. | M |
| P2 | **Punteggio unico per propagazione** invece di due gusci con regole diverse: personalized PageRank (random walk con restart) dai pilastri, con restart pesato per rank (es. 1, 0.85, 0.72…), "Mi piace" a fattore ridotto, archi `contrast` scontati, e normalizzazione per grado per ridurre gli hub. I gusci diventano fasce di distanza/punteggio. Risolve D1–D4 insieme; resta testabile come funzione pura in `personalized.ts`. | Consigli più personali (meno hub uguali per tutti), il vertice conta davvero, il guscio 2 eredita la forza del guscio 1. | M |
| P3 | **Diversità**: quota minima per pilastro nel guscio 1 (es. round-robin pesato per rank) e MMR (massima rilevanza marginale) su temi/generi nel guscio 2 e in "Stasera". | Ogni pilastro "parla" nella sfera; meno doppioni tematici. | S–M |
| P4 | **Segnali negativi**: "Ignora" e i "No" penalizzano i vicini (es. −0.3 × peso arco) nel punteggio di P2, senza escluderli. | La sfera impara cosa non piace. | S (con P2) |
| P5 | **Posto garantito ai "Mi piace"** e alle tappe del percorso: entrano sempre (fino a un tetto), con il loro guscio calcolato dalla distanza. Data della prima visione (`created_at` o colonna nuova) per l'ordine delle tappe (B4, B5). | Il percorso non perde tappe; "Sei qui" stabile. | S |
| P6 | **Ripiego per pilastri isolati** (B1): se un pilastro ha meno di N archi, completare con i vicini per somiglianza di temi/generi calcolati al volo con la stessa funzione di `auto-links.ts` (o da una tabella di vicini precalcolata). | Nessuna sfera vuota o quasi vuota. | M |
| P7 | **"Stasera" basato sul gusto**: ordinare per punteggio di P2 (affinità con ciò che si ama) invece che per guscio/grado; bonus per i film in "Da vedere"; penalità per durata molto diversa dall'abitudine dell'utente. | Proposte più convincenti, uso reale della watchlist. | S (con P2), M senza |

### Collegamenti tra film

| # | Proposta | Guadagno atteso | Costo |
|---|---|---|---|
| L1 | Un solo arco per coppia nel DB (vincolo di unicità + regola su redazionale vs automatico: vince la redazione) e scelta dell'arco più forte nel grafo finale (D5). | Etichette e tipi stabili, punteggi non gonfiati. | S |
| L2 | Ampliare le feature dei collegamenti automatici: regista, attori principali (`film_actors` esiste già), decennio/paese, oltre a temi e generi. Etichetta che dice il motivo più raro ("Stesso regista", "Temi in comune: …"). | Collegamenti più leggibili e meno generici; meno archi "Generi in comune: Dramma". | M |
| L3 | Embedding di trama/temi (una volta per film, salvati in pgvector) per proporre archi e per il ripiego P6. | Collegamenti semantici veri, non solo per parole chiave in comune. | L |
| L4 | Usare i comportamenti aggregati (co-"Mi piace" tra utenti) come peso aggiuntivo, quando gli utenti saranno abbastanza. | Consigli che migliorano con l'uso. | L (e servono dati) |

### Prestazioni

| # | Proposta | Guadagno atteso | Costo |
|---|---|---|---|
| R1 | Spostare la selezione dei gusci in una funzione SQL (o RPC che restituisce gli archi del vicinato a 2 passi in una chiamata), mantenendo la logica di punteggio in TS sui dati restituiti. | Da 4 round trip sequenziali a 1–2; meno dati in transito. | M |
| R2 | Cache del grafo per utente (es. `unstable_cache`/Runtime Cache con tag `graph:<userId>`), invalidata da onboarding, interazioni, riordino pilastri e modifiche agli archi. Il rate limit `graph` diventa quasi inutile. | Apertura della sfera molto più rapida; meno carico su Supabase. | M |
| R3 | Calcolare relevance/journey/why una volta sola sul grafo completo, non sugli archi tagliati, e tenere il taglio solo per il disegno (vedi Q2). | Coerenza tra quello che si vede e quello che si consiglia. | S |

---

## Ordine consigliato

1. **Q1, Q3, Q5, Q6** (mezza giornata): bug evidenti e query, senza cambiare la logica dei consigli.
2. **Q2 + R3**: taglio degli archi ragionato, percorso e "Perché" sul grafo completo.
3. **Q4 + P1**: onboarding transazionale che usa tutte le reazioni (insieme, perché toccano la stessa route).
4. **P2 + P3 + P4 + P7**: nuovo punteggio unico, con test di regressione sui casi limite di questa review (pochi pilastri, nessun arco, nessun "Mi piace", utente nuovo, pilastro hub).
5. **L1–L2, R1–R2**, poi L3–L4 quando i dati lo permettono.
