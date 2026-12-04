---
titolo: "Interazioni Utente 3D"
tipo: section
data-creazione: 03-04-2026
data-aggiornamento: 04-12-2026
agente: relatore
macroarea: feature-sphere
---

# Interazioni Utente 3D

> **In parte storica.** Le sezioni su raycasting, navigazione, HUD e componenti overlay descrivono la sfera v1 (`useSphereEngine.ts`, `MovieDetailPanel`, `ShellNavigator`, `SphereUIOverlays`), rimossa il 04-12-2026: per la sfera attuale vedi [[sfera-v2]]. Restano valide le parti su dati del grafo e scatto di scorrimento.

## Panoramica
La Sfera Semantica non è solo statica; supporta un'ampia gamma di interazioni per permettere all'utente di navigare i dati. Queste includono rotazione, zoom, selezione di nodi e navigazione assistita.

## Analisi tecnica

### Selezione e Raycasting
**Percorso:** `src/hooks/useSphereEngine.ts` (Funzione `getHit`)
**Ruolo:** Conversione coordinate mouse 2D in oggetti 3D.

**Descrizione:**
Utilizza la classe `THREE.Raycaster` per proiettare un raggio dalla camera attraverso la posizione del mouse. Identifica il primo nodo visibile (con opacità > 0) colpito dal raggio. 

**Click vs trascinamento (26-11-2026):** `handleMouseMove` / `handleTouchMove` considerano il gesto un drag solo oltre **5 px** dal punto di pressione (`DRAG_THRESHOLD_PX`, misurato da `downXY`). Sotto soglia il rilascio è un click e apre il nodo, anche con trackpad o micro-movimenti. Alla pressione l'inerzia viene azzerata e l'autorotazione è sospesa (`isDown`), quindi il nodo non si sposta tra pressione e rilascio.

### Navigazione Context-Aware
**Percorso:** `src/lib/graph/traversal.ts` (Funzione `buildNavContext`)
**Ruolo:** Logica di spostamento tra nodi correlati.

**Descrizione:**
Quando un nodo viene selezionato:
1.  Viene generato un `NavContext` che identifica "Genitori", "Fratelli" e "Figli" semantici.
2.  La camera si sposta automaticamente verso il nodo selezionato tramite un'animazione di slerp (rotazione) e lerp (distanza). 
3.  L'interfaccia 2D (Overlay) mostra controlli direzionali per navigare nel grafo senza usare il mouse.

### HUD e Etichette 2D
**Descrizione:**
Per garantire leggibilità, i titoli dei nodi non sono renderizzati in 3D ma sono elementi HTML sovrapposti al canvas. L'engine proietta la posizione 3D nello spazio 2D dello schermo (`project`) e aggiorna le coordinate DOM ad ogni frame.
- L'etichetta è posizionata **sopra il cerchio del nodo** (raggio a schermo calcolato proiettando il bordo dell'alone lungo l'asse "su" della camera) e viene **mantenuta dentro il viewport** (clamp orizzontale e verticale, utile su mobile).
- Testo 11 px (12 px se attiva), fondo quasi opaco e bordo più marcato; opacità di riposo 0.6.
- Con il modale profilo aperto le etichette sono nascoste (`hideLabels` → classe `labels-hidden`).
- **Indici, non id (27-11-2026):** `updateLabels(hov, sel)` riceve indici dei nodi, come `navContext` e gli archi. Prima confrontava `f.id` (id del film nel DB) con l'indice, quindi l'evidenziazione al passaggio del mouse e dei collegamenti del nodo selezionato non funzionava.
- **Sovrapposizioni:** le etichette vengono ordinate per priorità (selezionata, sotto il mouse, poi la più vicina alla camera) e quelle che si sovrappongono a una già posizionata vengono nascoste. Sono nascoste anche le etichette di nodi fuori schermo, quelle che entrerebbero nell'header della sfera (84px) e, con il pannello film aperto, quelle sotto il pannello (desktop) o tutte (mobile).
- **Autorotazione:** si ferma quando il mouse è su un nodo (`hoveredId === null`; prima `!hoveredId` ignorava il nodo con indice 0) ed è disattivata con "riduci movimento" del sistema.
- **Contenitore:** `.main-sphere-wrapper` e la sezione `#sfera` usano `overflow: clip`. Con `hidden` il pannello nascosto (traslato di 120vh) rendeva il contenitore scrollabile e il focus sui pulsanti dei gusci lo faceva scorrere, tagliando l'header.

### Componenti overlay
**Percorso:** `src/components/sphere/`
- **`MovieDetailPanel.tsx`** — pannello del film selezionato: poster con velo (`.panel-poster-overlay`) per la leggibilità, titolo che va a capo, timbro "NoZapp Première" nel flusso (non copre titolo e pulsanti), piattaforme streaming (evidenziate con `isSubscribedProvider` da `src/lib/streaming-services.ts`) e pulsanti `seen` / `liked` / `ignored`. L'interazione è **ottimistica**: lo stato cambia subito, `upsertMovieInteraction` salva in background e in caso di errore c'è rollback con messaggio. Nessun `revalidatePath`, quindi la sfera non si ricarica e il rate limit `graph` non viene consumato; i pulsanti non fanno scorrere la pagina.
- **`ShellNavigator.tsx`** — selettore del guscio attivo (`ShellLevel = 0 | 1 | 2`), pulsanti con `aria-label` (Pilastri, Affinità, Scoperta) e `aria-pressed`; durante la transizione la navigazione è bloccata per circa 1 s.
- **Guscio vuoto** — `SemanticSphere` mostra un messaggio in sovrimpressione (`.shell-empty-overlay`) quando il guscio attivo non ha nodi, es. "Nessun film in Scoperta: esplora Affinità o segna altri film che ti piacciono".
- **`SphereUIOverlays.tsx`** — elementi HUD fissi, inclusa la versione mobile del navigatore.

Il grafo mostrato è costruito da `getPersonalizedGraph()` (`src/app/actions/graph.ts`): shell 0 dai pilastri, shell 1 e 2 espandendo `editorial_edges`, con rate limit `graph` (120/h per utente in produzione), consumato solo da un vero caricamento di `/sphere`. Il controllo del limite, gli abbonamenti streaming, le interazioni, i pilastri e le traduzioni dei temi si leggono in parallelo; poi gli archi dei pilastri, poi quelli del guscio 1 e dei "Mi piace", infine film e archi finali in parallelo (4 viaggi di rete in sequenza). La pagina `/sphere` limita gli edge a 150.

**Scelta dei film (dal 04-12-2026, `src/lib/graph/personalized.ts`, con test):**
- **Ordinamento prima del limite** (guscio 1: 40 film; totale: 100 nodi): forza del collegamento = somma dei `weight` degli archi verso le sorgenti (pilastri per il guscio 1, guscio 1 per il guscio 2), poi il tipo più forte (`thematic` > `stylistic` > `contrast`), poi l'id. Prima i limiti erano applicati senza ordine (film casuali).
- **Tappe prima**: i film visti o piaciuti passano davanti agli altri candidati, così il percorso non perde tappe.
- **Ignorati**: esclusi dai gusci 1 e 2 al momento del calcolo (il posto va al successivo); i pilastri restano sempre. Nella sfera il clic su "Ignora" dissolve subito il nodo (vedi [[sfera-v2]]).
- **"Mi piace" come semi**: i collegamenti di un film piaciuto del guscio 2 portano candidati nel guscio 2 con peso 0,6 (`LIKED_FACTOR`); un "Mi piace" del guscio 1 è già una sorgente piena del guscio 2. Non diventano pilastri e `user_pillars` non cambia. Un film piaciuto non raggiungibile dai pilastri non compare (come prima).
- Ogni nodo porta anche `minutes` (`films.minute`).

### Scatto di scorrimento sotto la sfera (01-12-2026)
**Percorso:** `src/components/layout/SectionScrollSnap.tsx` (`sectionId="sfera"`), montato in `src/app/sphere/page.tsx`. Dal 03-12-2026 lo stesso componente fa lo scatto sotto il titolo di articoli e film.
La pagina non si ferma mai a metà della sezione `#sfera`: al primo scorrimento verso il basso va da sola all'inizio della sezione successiva (Redazione), e scorrendo in su da lì torna alla sfera intera. Più in basso la pagina scorre liberamente.
- **Rotella/trackpad**: intercettata solo nella zona della sfera (o all'inizio della sezione successiva verso l'alto); animazione di 750 ms e inerzia del trackpad assorbita finché non si ferma (220 ms senza eventi), così non si va oltre.
- **Tastiera**: PagGiù, PagSu e Spazio con il focus sulla pagina.
- **Touch, barra di scorrimento, frecce**: se lo scorrimento si ferma a metà della sfera, la pagina scatta nella direzione in cui si stava andando.
- **Non interviene** con il body bloccato (modale profilo, scheda film su mobile), con ctrl/⌘ + rotella (cambio di guscio nella v2) né dentro elementi che scorrono da soli o con `overscroll-behavior: contain` (es. la scheda film). I pulsanti della navigazione globale (`smoothScrollTo`) non vengono disturbati.
- Con "riduci movimento" lo scatto è immediato.

## Punti di attenzione
- **Pinch Zoom**: Supportato su dispositivi touch per cambiare shell (livello di navigazione).
- **Inerzia**: La rotazione della sfera ha un sistema di inerzia che continua il movimento dopo il rilascio del cursore.

## Vedi anche
- [[feature-sphere]] — torna alla panoramica dell'area
- [[areas/feature-redazione/grafo-editoriale]] — come i legami vengono definiti
