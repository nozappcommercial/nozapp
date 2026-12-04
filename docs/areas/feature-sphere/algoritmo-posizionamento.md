---
titolo: "Algoritmo di Posizionamento (storico, sfera v1)"
tipo: section
data-creazione: 03-04-2026
data-aggiornamento: 04-12-2026
agente: relatore
macroarea: feature-sphere
---

# Algoritmo di Posizionamento

> **Pagina storica (sfera v1, rimossa il 04-12-2026).** Descrive `SemanticSphere.tsx` e `useSphereEngine.ts`, che non esistono più: la sfera attuale è in [[sfera-v2]]. Resta come riferimento per la storia del progetto.

## Panoramica
Per evitare sovrapposizioni e garantire una distribuzione equa dei contenuti sulla superficie della sfera, nozapp utilizza un algoritmo di distribuzione basato sulla spirale di Fibonacci (Fibonacci Sphere).

## Analisi tecnica

### Fibonacci Distribution
**Percorso:** `src/hooks/useSphereEngine.ts` (Funzione `fibPos`)
**Ruolo:** Calcolo coordinate 3D dei nodi.

**Descrizione:**
L'algoritmo distribuisce `N` punti su una sfera di raggio `R`. Utilizza il "rapporto aureo" per determinare l'angolo di rotazione tra i punti successivi, garantendo una densità uniforme indipendentemente dal numero di elementi.

**Gusci con pochi nodi (≤ 3, `SMALL_SHELL_MAX`):** si usa `smallShellPos`, che dispone i nodi vicini su una calotta (apertura ~30°) attorno a una direzione diversa per ogni guscio. Con Fibonacci 2 nodi finivano ai poli opposti e l'arco tra loro creava la "linea verticale" al centro (audit 26-11-2026).

### Struttura a Gusci (Shells)
I contenuti sono suddivisi su tre livelli di profondità semantica:
1.  **Pilastri (Shell 0)**: I contenuti core dell'utente, posizionati sul raggio interno.
2.  **Affinità (Shell 1)**: Contenuti correlati ai pilastri, posizionati sul guscio intermedio.
3.  **Scoperta (Shell 2)**: Contenuti nuovi o meno affini, posizionati sul guscio esterno.

### Connessioni (Edges)
Le relazioni tra i nodi sono archi calcolati da `arcPoints(a, b)`: la direzione è interpolata sfericamente (rotazione attorno all'asse `a × b`), il raggio linearmente tra i due gusci, con un leggero rigonfiamento verso l'esterno. L'arco segue la superficie e **non attraversa mai il centro**, anche per nodi quasi opposti (in quel caso si sceglie un asse perpendicolare qualsiasi). Prima erano curve di Bezier con punto di controllo sul punto medio, che per nodi opposti coincideva con il centro.

## Punti di attenzione
- **Ordinamento Semantico**: L'ordine dei nodi nell'array determina la loro posizione sulla spirale; contenuti simili dovrebbero essere vicini nell'array per apparire vicini nella sfera.

## Vedi anche
- [[feature-sphere]] — torna alla panoramica dell'area
- [[motore-grafico-threejs]] — rendering fisico delle posizioni
