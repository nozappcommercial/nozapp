/**
 * PERCORSO DELL'UTENTE NELLA SFERA
 * --------------------------------
 * Trasforma la sfera da "punti sparsi" a una mappa con un itinerario:
 * - Partenza: i Pilastri (i film che l'utente ama, al centro della sfera).
 * - Tappe: i film segnati come visti (o "mi piace", che implica la visione), in
 *   ordine di tempo. Tratti del percorso (illuminati): tutti i collegamenti tra una
 *   tappa e un altro film già percorso (un'altra tappa o un pilastro).
 * - "Sei qui": l'ultima tappa (o il pilastro al vertice, se non c'è ancora nessuna tappa).
 * - Prossime tappe: i film collegati a "Sei qui" non ancora visti né ignorati,
 *   ordinati per forza del collegamento e preferendo chi porta verso l'esterno
 *   (Pilastri → Affinità → Scoperta).
 * Funzione pura: indici dei nodi come in films/edges.
 */

export interface JourneyNode {
    shell: number;
    interaction?: 'seen' | 'liked' | 'ignored' | null;
    /** Quando è stata registrata l'interazione (ms) */
    interactionAt?: number | null;
}

export interface JourneyEdge {
    from: number;
    to: number;
    weight?: number;
}

export interface JourneySegment {
    from: number;
    to: number;
    /** Tappa che ha acceso il tratto (la più recente dei due capi; 1 = prima tappa) */
    step: number;
}

export interface Journey {
    /** Pilastri (partenza) */
    origins: number[];
    /** Film visti in ordine di tempo */
    steps: number[];
    /** indice nodo → numero di tappa (1-based) */
    stepOf: Map<number, number>;
    /** Tratti percorsi: collegamenti tra una tappa e un altro film percorso */
    segments: JourneySegment[];
    /** Posizione attuale ("Sei qui") */
    current: number | null;
    /** Prossime tappe suggerite da "Sei qui" */
    next: number[];
}

const isVisitedType = (t: JourneyNode['interaction']) => t === 'seen' || t === 'liked';

export function computeJourney(nodes: JourneyNode[], edges: JourneyEdge[], maxNext = 3): Journey {
    const n = nodes.length;
    const adj: Map<number, number>[] = nodes.map(() => new Map());
    edges.forEach(e => {
        if (e.from === e.to || !nodes[e.from] || !nodes[e.to]) return;
        const w = e.weight ?? 1;
        adj[e.from].set(e.to, Math.max(adj[e.from].get(e.to) ?? 0, w));
        adj[e.to].set(e.from, Math.max(adj[e.to].get(e.from) ?? 0, w));
    });

    const origins = nodes.map((nd, i) => (nd.shell === 0 ? i : -1)).filter(i => i >= 0);
    const steps = nodes
        .map((nd, i) => ({ i, nd }))
        .filter(({ nd }) => nd.shell !== 0 && isVisitedType(nd.interaction))
        .sort((a, b) => (a.nd.interactionAt ?? 0) - (b.nd.interactionAt ?? 0) || a.i - b.i)
        .map(({ i }) => i);

    const stepOf = new Map<number, number>();
    const reached = new Set<number>(origins);
    const segments: JourneySegment[] = [];

    // Ogni nuova tappa accende tutti i suoi collegamenti con ciò che è già percorso
    // (tappe precedenti e pilastri); senza collegamenti è un nuovo ramo
    steps.forEach((s, k) => {
        stepOf.set(s, k + 1);
        Array.from(adj[s].keys()).sort((a, b) => a - b).forEach(j => {
            if (reached.has(j)) segments.push({ from: j, to: s, step: k + 1 });
        });
        reached.add(s);
    });

    const current = steps.length ? steps[steps.length - 1] : (origins[0] ?? null);

    const candidates = (from: number) => Array.from(adj[from].entries())
        .filter(([j]) => !reached.has(j) && nodes[j].interaction !== 'ignored')
        .map(([j, w]) => ({ j, score: w + (nodes[j].shell >= nodes[from].shell ? 0.5 : 0) + (nodes[j].shell === nodes[from].shell + 1 ? 0.25 : 0) }))
        .sort((a, b) => b.score - a.score || a.j - b.j)
        .map(c => c.j);

    let next: number[] = current !== null ? candidates(current).slice(0, maxNext) : [];
    // Vicolo cieco: si riparte dalle tappe più recenti, poi dai pilastri
    if (next.length === 0 && n > 0) {
        const fallback = [...steps].reverse().concat(origins);
        for (const f of fallback) {
            for (const j of candidates(f)) if (!next.includes(j)) next.push(j);
            if (next.length >= maxNext) break;
        }
        next = next.slice(0, maxNext);
    }

    return { origins, steps, stepOf, segments, current, next };
}
