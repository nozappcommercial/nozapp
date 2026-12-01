/**
 * RILEVANZA DEI NODI (sfera v2)
 * -----------------------------
 * Un punteggio in [0, 1] che decide la gerarchia visiva: dimensione del nodo e
 * quali etichette restano visibili a riposo. Pochi nodi grandi, molti piccoli.
 */

export interface RelevanceNode {
    shell: number;
    interaction?: 'seen' | 'liked' | 'ignored' | null;
}

export interface RelevanceEdge {
    from: number;
    to: number;
    weight?: number;
}

const SHELL_BASE = [1, 0.55, 0.3];

export function computeRelevance(nodes: RelevanceNode[], edges: RelevanceEdge[]): Float32Array {
    const n = nodes.length;
    const wdeg = new Float32Array(n);
    edges.forEach(e => {
        if (e.from >= n || e.to >= n) return;
        const w = e.weight ?? 1;
        wdeg[e.from] += w;
        wdeg[e.to] += w;
    });
    let maxDeg = 0;
    wdeg.forEach(d => { if (d > maxDeg) maxDeg = d; });

    const out = new Float32Array(n);
    nodes.forEach((node, i) => {
        const shell = SHELL_BASE[node.shell] ?? 0.25;
        const deg = maxDeg > 0 ? wdeg[i] / maxDeg : 0;
        let r = shell * 0.6 + deg * 0.3;
        if (node.interaction === 'liked') r += 0.1;
        if (node.interaction === 'ignored') r -= 0.25;
        out[i] = Math.min(1, Math.max(0, r));
    });
    return out;
}

/** Dimensione (raggio del nucleo in unità mondo) in funzione della rilevanza */
export function nodeSize(relevance: number): number {
    // Curva convessa: solo i nodi molto rilevanti diventano davvero grandi
    return 0.026 + Math.pow(relevance, 1.6) * 0.044;
}

/** Quante etichette mostrare a riposo (oltre a selezionato, hover, focus, risultati di ricerca) */
export function restingLabelBudget(viewportWidth: number): number {
    if (viewportWidth <= 480) return 4;
    if (viewportWidth <= 768) return 6;
    return 10;
}

/** Soglia minima di rilevanza per un'etichetta a riposo */
export const LABEL_RELEVANCE_THRESHOLD = 0.3;
