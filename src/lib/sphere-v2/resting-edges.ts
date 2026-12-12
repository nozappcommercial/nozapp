/**
 * LINEE A RIPOSO DELLA SFERA
 * --------------------------
 * La sfera riceve tutti i collegamenti tra i film mostrati: percorso, "Perché questo film?",
 * rilevanza, layout e collegamenti della scheda li usano tutti. Disegnarli tutti insieme
 * però confonde, quindi a riposo se ne disegnano al massimo `limit`; gli altri compaiono
 * solo quando uno dei due film è selezionato o sotto il puntatore.
 *
 * Scelta delle linee a riposo:
 * 1. Ossatura: per ogni film fuori dai pilastri, il collegamento più forte verso un guscio
 *    più interno (se non ne ha, verso lo stesso guscio; poi verso l'esterno). Così nessun
 *    film collegato resta senza linee e si vede da dove arriva. L'ossatura è sempre
 *    disegnata, anche oltre `limit` (con 100 nodi al massimo è di 99 linee).
 * 2. Riempimento: gli altri collegamenti, dal più forte, fino a `limit`.
 * Forza: peso maggiore, poi tipo più forte (thematic > stylistic > contrast), poi ordine
 * dell'elenco (risultato stabile).
 * Funzione pura: indici dei nodi come in nodes/edges.
 */

import { typeRank } from '@/lib/graph/personalized';

export interface RestingNode {
    shell: number;
}

export interface RestingEdge {
    from: number;
    to: number;
    type: string;
    weight?: number;
}

/** Linee disegnate a riposo, oltre all'ossatura */
export const MAX_RESTING_EDGES = 150;

/** Indici (in `edges`) dei collegamenti da disegnare a riposo */
export function selectRestingEdges(nodes: RestingNode[], edges: RestingEdge[], limit = MAX_RESTING_EDGES): Set<number> {
    const valid = (e: RestingEdge) => e.from !== e.to && !!nodes[e.from] && !!nodes[e.to];
    const order = edges
        .map((e, i) => i)
        .filter(i => valid(edges[i]))
        .sort((a, b) => stronger(edges[b], edges[a]) || a - b);
    const rankOf = new Map(order.map((i, k) => [i, k]));

    // 1. Ossatura: per ogni film, il collegamento migliore verso l'interno
    const best = new Map<number, { i: number; dir: number; rank: number }>();
    for (const i of order) {
        const e = edges[i];
        for (const [node, other] of [[e.from, e.to], [e.to, e.from]] as const) {
            if (nodes[node].shell === 0) continue;
            // 0 = verso l'interno, 1 = stesso guscio, 2 = verso l'esterno
            const diff = nodes[other].shell - nodes[node].shell;
            const dir = diff < 0 ? 0 : diff === 0 ? 1 : 2;
            const cur = best.get(node);
            const rank = rankOf.get(i)!;
            if (!cur || dir < cur.dir || (dir === cur.dir && rank < cur.rank)) best.set(node, { i, dir, rank });
        }
    }
    const resting = new Set<number>(Array.from(best.values(), b => b.i));

    // 2. Riempimento dal più forte
    for (const i of order) {
        if (resting.size >= limit) break;
        resting.add(i);
    }
    return resting;
}

/** > 0 se `a` è più forte di `b` */
function stronger(a: RestingEdge, b: RestingEdge): number {
    return ((a.weight ?? 1) - (b.weight ?? 1)) || (typeRank(b.type) - typeRank(a.type));
}
