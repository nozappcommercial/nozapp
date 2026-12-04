---
titolo: "Sfera Semantica"
tipo: section
data-creazione: 01-12-2026
data-aggiornamento: 04-12-2026
agente: relatore
macroarea: feature-sphere
---

# Sfera Semantica

## Panoramica
La sfera di `/sphere` (nata come "sfera v2" il 01-12-2026, predefinita dal 01-12, **unica dal 04-12-2026**: la v1 e il flag `?sphere=v1` / `NEXT_PUBLIC_SPHERE_VARIANT` sono stati rimossi). Dati da `getPersonalizedGraph()`, interazioni Visto / Mi piace / Ignora. I file mantengono il suffisso `V2`/`sphere-v2` per non rompere la storia di git.

- Solo in sviluppo: `/sphere?mock=300` sostituisce il grafo con un dataset sintetico di 300 film (titoli inventati) per i test di carico.
- Caricata con `next/dynamic` (`ssr: false`) da `SphereWithProfile`. Tipi in `src/types/graph.ts`.
- Stili: `sphere-v2.css`, che in testa contiene la base ex `sphere.css` (variabili colore, intestazione, sezioni della scheda film e pulsanti di feedback).

## Analisi tecnica

### Layout semantico
**Percorso:** `src/lib/sphere-v2/layout.ts` (`computeSphereLayout`, `focusLayout`)

Il layout calcola una **direzione** per ogni film; il raggio dipende solo dal guscio (`SHELL_RADII = [1, 1.55, 2.1]`). Così un film di Affinità sta nella stessa direzione del suo Pilastro e le Scoperte proseguono la stessa linea: allontanandosi da un film si trovano i suoi affini.
- Partenza: spirale di Fibonacci per i Pilastri; gli altri nodi partono dalla direzione media dei vicini nei gusci interni.
- Forze (d3-force-3d): collegamenti editoriali con forza da tipo (`thematic` > `stylistic` > `contrast`) e da `weight` (ora passato al client da `graph.ts`), legami deboli per tag simili (Jaccard ≥ 0.4, max 2 per nodo), repulsione forte nello stesso guscio e debole tra gusci. Dopo ogni passo i punti sono riproiettati sulla sfera.
- Deterministico; con `previous` riparte dalle direzioni attuali (filtri e nuovi dati spostano i nodi invece di farli riapparire).
- `focusLayout` avvicina i collegati al nodo selezionato; con un film aperto i collegati vanno alla sua stessa distanza dal centro.
- `separateDirections` (applicata dal motore a ogni nuovo layout, con il film selezionato fermo) impone una distanza angolare minima tra ogni coppia di nodi, pari alla somma dei loro ingombri (nucleo + anelli), anche tra gusci diversi. Misura con 300 nodi di prova: 0 sovrapposizioni tra i nodi in evidenza con un film aperto (fino a 30 collegati) e in Scoperta; possono restarne rare tra gusci diversi viste di sbieco (dipendono dal punto di vista).

**Rilevanza** (`relevance.ts`): punteggio 0–1 da guscio, collegamenti pesati e interazioni. Decide la dimensione del nodo e quali etichette restano visibili a riposo (al massimo 10 su desktop, 6 su tablet, 4 su telefono).

### Motore di rendering
**Percorso:** `src/lib/sphere-v2/SphereEngineV2.ts`, `shaders.ts`, `labels.ts`

- **2 draw call**: tutti i nodi in un quad instanziato (`InstancedBufferGeometry`), tutti gli archi in un `LineSegments` (20 segmenti per arco, calcolati nello shader).
- Posizioni, stati (enfasi, visibilità, scala) e stile per nodo stanno in **texture float**. Le transizioni sono guidate da due uniform (`uMoveT`, `uStateT`) con un ritardo per nodo (ingresso a cascata): nessun tween per nodo in JavaScript. `posAt` / `stateAt` replicano le formule dello shader per picking ed etichette: vanno tenuti allineati.
- **Un solo loop**: `gsap.ticker` chiama `tick()`; GSAP anima solo uniform, quaternione della sfera e parametri della camera. Il loop salta il disegno quando nulla cambia e si ferma con la sfera fuori schermo (`IntersectionObserver`).
- **Profondità**: nello shader dimensione, opacità e colore (verso il colore della carta) dipendono da quanto il nodo è rivolto verso la camera; i nodi sono ordinati dal più lontano al più vicino (insertion sort, quasi O(n)).
- **Etichette** HTML, **cliccabili** (dal 04-12-2026): il clic apre il film come il clic sul nodo, con la stessa soglia di trascinamento; la pressione su un'etichetta passa al motore (delegazione su `data-sv2-label` e cattura del puntatore sul canvas), quindi trascinare partendo da un'etichetta ruota la sfera; il passaggio del mouse tiene il nodo in evidenza; area di tocco di almeno 44 px su schermi touch (`::after`). Larghezza massima 220 px (170 su mobile), testo a sinistra, titolo su al massimo due righe con i puntini; "Sei qui" / "Prossima tappa" sopra il titolo, allineati a sinistra. Le classi che cambiano la misura (`is-here`, `is-next`, `is-active`) si applicano prima della misura, quindi le collisioni usano la misura reale (con un film aperto al massimo 7 collegati al massimo 7 collegati, 4 su mobile; gli altri al passaggio del mouse; ogni etichetta prova lato esterno rispetto al film, sopra, sotto, destra, sinistra e non copre i nodi in evidenza): candidati per priorità (selezionato, focus da tastiera, hover, collegati, risultati, più rilevanti), opacità/scala/sfocatura per profondità, collisioni per priorità, misure in cache e scritture nel DOM solo se il valore cambia.
- **Rotazione** a quaternioni con inerzia a tempo (uguale a 60 e 120 Hz); autorotazione solo attorno all'asse verticale (la sfera non si capovolge).
- **Focus**: la sfera ruota portando il nodo davanti, la camera si avvicina un po', i collegati si avvicinano (anche dai gusci esterni), gli altri si attenuano. Con la scheda aperta la vista si sposta nell'area libera (`setViewOffset`).
- **Input** con Pointer Events (mouse, touch, penna): soglia di trascinamento, tocco con area più ampia, pizzico per cambiare guscio, `ctrl/⌘ + rotella` (e il pizzico del trackpad) per cambiare guscio; la rotella normale scorre la pagina.

Misura (dataset di prova, 300 nodi e 427 archi): circa 0,17 ms per frame tra proiezione, ordinamento, etichette e render, sincronizzazione GPU inclusa.

### Profondità e concentricità
- **Gusci come sfere di vetro** (`SHELL_VERTEX/FRAGMENT`): per ogni guscio mostrato un quad rivolto alla camera disegna bordo, alone interno e velo leggero nel colore del guscio (rosso, oro, blu). Si vedono fino al guscio attivo e, con un film aperto, fino al più esterno dei suoi collegati (più tenui).
- **Foschia per strati** (`layersAhead` nello shader): per ogni nodo e arco si contano le superfici dei gusci attraversate dal raggio della camera; ogni strato vela il nodo (alpha ×0,68 e colore verso la carta). Il film aperto non viene mai velato, i collegati per metà, "Sei qui" poco.
- Con un film aperto i collegati restano sul proprio guscio (appena spostati verso quello del film): i Scoperta stanno "sopra" gli Affinità, che stanno sopra i Pilastri.
- **Interruttore "Profondità"** nei comandi della sfera: spento toglie gusci e foschia (`setDepthEffects`); preferenza in `localStorage` (`nozapp.sphere.depth`).
- Inquadratura con margine ampio (raggio × 1,55 in verticale, × 1,32 in orizzontale) e zoom leggero (0,97) all'apertura di un film.

### Percorso dell'utente (roadmap)
**Percorso:** `src/lib/sphere-v2/journey.ts` (`computeJourney`, con test)

La sfera è una mappa con un itinerario:
- **Partenza:** i Pilastri.
- **Tappe:** i film segnati "Visto" o "Mi piace" (una sola interazione per film; "Mi piace" implica la visione), in ordine di `user_film_interactions.updated_at` (passato da `graph.ts` come `interaction_at`). **Tratti del percorso** (oro, spessi; LineSegments2 di three, larghezza in px): tutti i collegamenti tra una tappa e un altro film già percorso (tappa o pilastro); una nuova tappa li accende tutti insieme. Una tappa senza collegamenti con il percorso apre un nuovo ramo.
- **Sei qui:** l'ultima tappa (o il pilastro al vertice): anello che pulsa con alone, etichetta "Sei qui" e pulsante in alto a sinistra che apre la scheda (titolo su al massimo due righe).
- **Prossime tappe:** fino a 3 film collegati a "Sei qui", non visti né ignorati, per forza del collegamento e preferendo chi va verso l'esterno; tratteggio che scorre da "Sei qui", anello tratteggiato, etichetta "Prossima tappa". In un vicolo cieco si riparte dalle tappe precedenti.
- Segnando "Visto" il film diventa la nuova tappa: il tratto si accende dal film di partenza verso il nuovo (1,4 s), compare l'avviso "Tappa n" con le prossime tappe (annunciato anche allo screen reader), "Sei qui" si sposta.
- Tappe, "Sei qui" e prossime tappe sono visibili in ogni guscio. All'avvio la sfera si apre sul guscio che le contiene e si gira verso "Sei qui"; con un percorso non c'è rotazione automatica.
- **Film visti:** anello e spunta in basso a destra nel colore del guscio del film, almeno ~7px di raggio anche sui nodi piccoli; la stessa spunta colorata compare nell'etichetta. I pilastri non ancora segnati hanno un anello sottile color inchiostro.
- Nella scheda: badge "Sei qui" / "Tappa n" / "Prossima tappa"; nei collegamenti le prossime tappe vengono prima e le tappe compiute mostrano "✓ tappa n".

**Rotazione attorno al film selezionato:** con un film aperto, trascinando la sfera il centro di rotazione è il film (resta fermo, la sfera gli gira attorno: `applyRotation` compensa con la posizione del gruppo). Chiudendo la scheda o scegliendo un altro film la sfera torna al centro. Il film aperto e i suoi collegati restano sempre nitidi e disegnati sopra gli altri, anche quando la rotazione sposta il centro della sfera davanti a loro (shader e `updateFrame` forzano l'orientamento a ≥ 0.8; ordinamento con priorità).

### Componenti React
**Percorso:** `src/components/sphere-v2/`
- `SemanticSphereV2.tsx`: stato dell'interfaccia (guscio, selezione, focus, filtri, ricerca, interazioni ottimistiche) e collegamento al motore. Nessun id globale nel DOM.
- `SphereFiltersV2.tsx`: comandi della sfera. Da chiusi sono un pulsante con un pallino del colore del guscio attivo (su desktop con "Guscio · n film", badge se c'è una ricerca o un tipo di collegamento nascosto); cliccata si allarga (layoutId di Motion) nella barra con guscio, tipi di collegamento (anche legenda) e ricerca. Su mobile chiusa sta sulla riga della navigazione globale (che si sposta a sinistra: classe `sv2-dock-active` sul body), aperta ne prende il posto (la nav viene nascosta). Si chiude con ×, Esc o toccando fuori; resta aperta durante una ricerca; tasto `/` = apre con il cursore nella ricerca; su mobile si richiude da sola dopo aver scelto un guscio.
- `SphereA11yNav.tsx`: listbox con `aria-activedescendant`, una sola fermata di Tab. Frecce = nodo più vicino in quella direzione a schermo, Invio = apri, Esc = chiudi, PagSu/PagGiù = guscio. Annunci in una regione `aria-live`.
- `DetailPanelV2.tsx` (Motion): pannello laterale su desktop; su mobile bottom sheet con maniglia (metà schermo / quasi tutto, trascina in giù per chiudere). I collegamenti sono pulsanti che spostano il focus della sfera. Ogni scheda ha la stessa misura (desktop 380×680 al massimo, testata alta 128px con titolo su due righe): temi, collegamenti e "Guarda ora su" stanno in aree di altezza fissa che scorrono all'interno.
- `src/components/sphere/MovieDetailSections.tsx`: temi, piattaforme e pulsanti di feedback della scheda. "Guarda ora su": prima le piattaforme dell'utente; la sintesi dice "Incluso in Prime Video, che non hai tra i tuoi abbonamenti." quando il film è in un abbonamento che l'utente non ha, e le righe di quei servizi dicono "Con abbonamento a <servizio>" (testi in `streaming-services.ts`: `streamingSummary`, `offerText`, con test).

### "Stasera cosa guardo" (04-12-2026)
**Percorso:** `src/lib/sphere-v2/tonight.ts` (logica pura, con test), `src/components/sphere-v2/TonightPanel.tsx`
- **Apertura**: pulsante "Stasera" accanto ai comandi chiusi (desktop) e chip "Stasera cosa guardo" nella barra aperta (anche su mobile).
- **Scelta** (nessuna query: solo i nodi già caricati): esclude visti, piaciuti e ignorati; "Solo sui miei abbonamenti" (attivo di default) tiene i film con un'offerta inclusa in un abbonamento dell'utente (`classifyStreamingOffers`); durata da `films.minute` (`minutes` nei nodi): fino a 100, fino a 130 o qualsiasi (con un limite i film senza durata sono esclusi). Punteggio = rilevanza (`computeRelevance` con le interazioni attuali) + 0,35 se è una prossima tappa + variazione casuale con seme (mulberry32, ampiezza 0,25). Al massimo 2 film per guscio, poi si completa fino a 3. "Altri 3" cambia seme ed evita i film appena proposti, se ne restano abbastanza.
- **Schede**: poster, titolo (2 righe), anno · durata, dove vederlo ("Su Netflix", "Gratis su …", "Con abbonamento a …", "A pagamento su …"). Il clic apre il film nella sfera (`setSelected`, come i collegamenti) e chiude il pannello.
- **Stati vuoti**: "Nessun abbonamento impostato" (pulsante che apre il profilo con l'evento `open-profile`, oppure "Mostra tutti i film"); "Nessun film della tua sfera è incluso nei tuoi abbonamenti" con "Mostra anche a noleggio"; nessun film con la durata scelta ("Qualsiasi durata").
- **Accessibilità**: `role="dialog"`, focus nel pannello all'apertura (`preventScroll`, altrimenti lo scatto di sezione porta alla redazione), Esc chiude e riporta il focus al pulsante (o alla sfera), filtri come `switch` e `radiogroup`, titoli proposti annunciati in `aria-live`, transizioni brevi con "riduci movimento". Su mobile è un bottom sheet sopra la navigazione.

### "Perché questo film?" (04-12-2026)
Nella scheda dei film dei gusci 1 e 2, sopra i temi: il percorso più forte da un pilastro (o da un "Mi piace", peso 0,6) al film, in al massimo due passaggi (`strongestPath` in `src/lib/graph/traversal.ts`, con test: peso medio degli archi × fattore della sorgente × 0,75 se i passaggi sono due). Testo: "Ami *Parasite* → stesso tema: … → *Knives Out*" ("Ti è piaciuto" per i "Mi piace"); il collegamento mostra il tema o i generi in comune delle label automatiche (tradotte), la label della redazione o il tipo. I film del percorso sono pulsanti che spostano la sfera su quel film; i film ignorati non si attraversano. Per i pilastri il blocco non compare.

### Film ignorati
Il clic su "Ignora" (ottimistico, con rollback se il salvataggio fallisce) dissolve il nodo dei gusci 1 e 2 (`computeStateTargets`: visibilità 0): non è più cliccabile, cercabile, raggiungibile da tastiera, né elencato tra i collegamenti e nei conteggi. La scheda aperta resta, così si può annullare. I pilastri ignorati restano, attenuati. Al caricamento successivo il server non lo include più e mette al suo posto il candidato seguente.

### Accessibilità e movimento
- `prefers-reduced-motion`: niente autorotazione, inerzia, voli o cascate; restano solo dissolvenze brevi (≤ 150 ms).
- Focus visibile su tutti i controlli della v2.
- Etichette con testo scuro su fondo quasi opaco.

## Punti di attenzione
- **Indici, non id**: selezione e focus usano gli indici dei nodi; quando cambiano i dati vengono azzerati.
- **Pizzico su mobile**: il canvas usa `touch-action: none` (come la v1), quindi sulla sfera il dito ruota e non scorre la pagina.
- **`window.__sphereV2`**: riferimento al motore esposto solo in sviluppo, per misure dalla console.

## Vedi anche
- [[feature-sphere]] — torna alla panoramica dell'area
- [[algoritmo-posizionamento]] — storico: layout della sfera v1
- [[motore-grafico-threejs]] — storico: motore della sfera v1
