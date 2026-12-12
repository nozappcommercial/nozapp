/**
 * SCELTA DEI FILM DEI GUSCI DELLA SFERA
 * -------------------------------------
 * Logica pura usata da getPersonalizedGraph() (src/app/actions/graph.ts), con i test.
 * Lavora solo sugli id dei film e sugli archi di editorial_edges.
 *
 * - Guscio 0: i pilastri dell'utente (sempre presenti, anche se segnati "Ignora").
 * - Guscio 1: i film collegati ai pilastri.
 * - Guscio 2: i film collegati al guscio 1 e ai "Mi piace" del guscio 2.
 *
 * Ordinamento dei candidati (prima del limite): forza del collegamento = somma dei
 * `weight` degli archi verso le sorgenti, ciascuno moltiplicato per il fattore della
 * sorgente (1 per pilastri e guscio 1, LIKED_FACTOR per i "Mi piace"); a parità, il tipo
 * di collegamento più forte (thematic > stylistic > contrast), poi l'id (risultato stabile).
 *
 * - I film ignorati non entrano nei gusci 1 e 2: il posto va al candidato successivo.
 * - I film già visti o piaciuti (le tappe del percorso) passano prima degli altri, così il
 *   percorso non perde tappe quando cambiano i candidati.
 * - "Mi piace" come semi aggiuntivi: i collegamenti di un film piaciuto alimentano il guscio
 *   successivo al suo (dal guscio 2 restano nel guscio 2, l'ultimo), con peso ridotto.
 *   Un "Mi piace" del guscio 1 è già una sorgente piena del guscio 2. I semi non diventano
 *   pilastri e non cambiano user_pillars.
 */

export interface GraphEdgeRow {
    from_film_id: number;
    to_film_id: number;
    type: string;
    weight: number | null;
}

export interface RankedCandidate {
    id: number;
    score: number;
    /** Tipo di collegamento più forte verso le sorgenti (0 thematic, 1 stylistic, 2 contrast) */
    typeRank: number;
}

/** Peso dei collegamenti dei film "Mi piace" rispetto a quelli dei pilastri */
export const LIKED_FACTOR = 0.6;
export const SHELL1_LIMIT = 40;
export const MAX_NODES = 100;

const TYPE_RANK: Record<string, number> = { thematic: 0, stylistic: 1, contrast: 2 };
export const typeRank = (type: string) => TYPE_RANK[type] ?? 3;

/**
 * Candidati collegati alle sorgenti, ordinati per forza del collegamento.
 * @param sources id sorgente → fattore (1 = pieno, LIKED_FACTOR per i "Mi piace")
 * @param exclude film da non proporre (già nei gusci interni, ignorati)
 */
export function rankCandidates(sources: Map<number, number>, edges: GraphEdgeRow[], exclude: ReadonlySet<number>): RankedCandidate[] {
    const acc = new Map<number, RankedCandidate>();
    const seenPair = new Set<string>();
    for (const e of edges) {
        const a = e.from_film_id, b = e.to_film_id;
        if (a === b) continue;
        for (const [src, other] of [[a, b], [b, a]] as const) {
            const factor = sources.get(src);
            if (factor === undefined || sources.has(other) || exclude.has(other)) continue;
            // Lo stesso arco letto due volte (o in entrambe le direzioni) conta una volta sola;
            // due archi di tipo diverso tra la stessa coppia si sommano
            const key = `${src}-${other}-${e.type}`;
            if (seenPair.has(key)) continue;
            seenPair.add(key);
            const w = (e.weight ?? 1) * factor;
            const c = acc.get(other);
            if (c) { c.score += w; c.typeRank = Math.min(c.typeRank, typeRank(e.type)); }
            else acc.set(other, { id: other, score: w, typeRank: typeRank(e.type) });
        }
    }
    return Array.from(acc.values()).sort((x, y) => y.score - x.score || x.typeRank - y.typeRank || x.id - y.id);
}

/** I primi `limit` candidati, con i film prioritari (tappe del percorso) prima degli altri */
export function pickTop(ranked: RankedCandidate[], limit: number, priority: ReadonlySet<number> = new Set()): number[] {
    if (limit <= 0) return [];
    const first = ranked.filter(c => priority.has(c.id));
    const rest = ranked.filter(c => !priority.has(c.id));
    return [...first, ...rest].slice(0, limit).map(c => c.id);
}

export interface ShellInput {
    pillars: number[];
    /** Film segnati "Mi piace" (semi aggiuntivi) */
    liked: ReadonlySet<number>;
    /** Film segnati "Ignora": fuori dai gusci 1 e 2 */
    ignored: ReadonlySet<number>;
    /** Film visti o piaciuti: tappe del percorso, scelti per primi */
    visited: ReadonlySet<number>;
}

/** Guscio 1: i film collegati ai pilastri (edges = archi che toccano i pilastri) */
export function selectShell1(input: ShellInput, edges: GraphEdgeRow[], limit = SHELL1_LIMIT): number[] {
    const sources = new Map(input.pillars.map(id => [id, 1]));
    const exclude = new Set([...input.pillars, ...input.ignored]);
    return pickTop(rankCandidates(sources, edges, exclude), limit, input.visited);
}

/**
 * Guscio 2: i film collegati al guscio 1 (fattore 1) e ai "Mi piace" del guscio 2
 * (fattore LIKED_FACTOR). edges = archi che toccano il guscio 1 o i film piaciuti.
 * @param limit posti rimasti (MAX_NODES − pilastri − guscio 1)
 */
export function selectShell2(input: ShellInput, shell1: number[], edges: GraphEdgeRow[], limit: number): number[] {
    if (limit <= 0) return [];
    const placed = new Set([...input.pillars, ...shell1]);
    const exclude = new Set([...placed, ...input.ignored]);
    const sources = new Map(shell1.map(id => [id, 1]));
    // 1) candidati dal guscio 1
    const base = pickTop(rankCandidates(sources, edges, exclude), limit, input.visited);
    // 2) i "Mi piace" finiti nel guscio 2 diventano sorgenti con peso ridotto
    const likedSeeds = base.filter(id => input.liked.has(id));
    if (likedSeeds.length === 0) return base;
    likedSeeds.forEach(id => sources.set(id, LIKED_FACTOR));
    const ranked = rankCandidates(sources, edges, exclude);
    // I semi stessi restano nel guscio 2 (sono sorgenti, quindi non compaiono tra i candidati)
    const others = pickTop(ranked, limit - likedSeeds.length, input.visited);
    return [...likedSeeds, ...others];
}
