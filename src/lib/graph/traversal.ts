export interface FilmNode {
    id: number;
    title: string;
    year: number;
    dir: string;
    shell: number;
    tags: string[];
    poster?: string[];
    poster_url?: string | null;
}

export interface FilmEdge {
    from: number;
    to: number;
    type: string;
    label: string;
}

/** Livello precedente della navigazione, per tornare indietro con "giù" */
export interface NavStackEntry {
    parent: number | null;
    siblings: number[];
    siblingIndex: number;
}

export interface NavContext {
    current: number;
    parent: number | null;
    siblings: number[];
    siblingIndex: number;
    children: number[];
    visible: Set<number>;
    stack: NavStackEntry[];
}

export function connectedTo(id: number, edges: FilmEdge[]): Set<number> {
    const s = new Set([id]);
    edges.forEach(e => {
        if (e.from === id) s.add(e.to);
        if (e.to === id) s.add(e.from);
    });
    return s;
}

export function edgesOf(id: number, edges: FilmEdge[]): number[] {
    return edges.reduce((a, e, i) => {
        if (e.from === id || e.to === id) a.push(i);
        return a;
    }, [] as number[]);
}

export function neighbors(id: number, shells: number[] | null, films: FilmNode[], edges: FilmEdge[]): number[] {
    const res: number[] = [];
    edges.forEach(e => {
        if (e.from === id && (shells === null || shells.includes(films[e.to].shell))) res.push(e.to);
        if (e.to === id && (shells === null || shells.includes(films[e.from].shell))) res.push(e.from);
    });
    return Array.from(new Set(res));
}

export function buildNavContext(
    filmIndex: number,
    parent: number | null = null,
    siblings: number[] | null = null,
    sibIdx: number = 0,
    stack: NavStackEntry[] = [],
    films: FilmNode[],
    edges: FilmEdge[]
): NavContext {
    const film = films[filmIndex];
    if (!film) {
        throw new Error(`Film with index ${filmIndex} not found`);
    }
    const shell = film.shell;

    let sibs: number[];
    if (siblings !== null) {
        sibs = siblings;
    } else {
        let baseSibs: number[];
        if (parent !== null) {
            baseSibs = neighbors(parent, [shell], films, edges);
        } else {
            // Find all films mapped directly to shell 0
            baseSibs = [];
            films.forEach((f, i) => {
                if (f.shell === 0) baseSibs.push(i);
            });
        }
        const lateral = neighbors(filmIndex, [shell], films, edges).filter(id => !baseSibs.includes(id));
        sibs = Array.from(new Set([...baseSibs, ...lateral]));
    }
    const idx = siblings !== null ? sibIdx : sibs.indexOf(filmIndex);

    const children = neighbors(filmIndex, null, films, edges).filter(id => films[id] && films[id].shell > shell);
    children.sort((a, b) => films[a].shell - films[b].shell);

    const visible = new Set([filmIndex]);
    if (parent !== null) visible.add(parent);
    sibs.forEach(s => visible.add(s));
    children.forEach(c => visible.add(c));
    connectedTo(filmIndex, edges).forEach(n => visible.add(n));

    return { current: filmIndex, parent, siblings: sibs, siblingIndex: idx, children, visible, stack };
}

/* ─── "Perché questo film?": percorso più forte da un film amato ─────────────────── */

export interface PathEdge {
    from: number;
    to: number;
    type: string;
    label: string;
    weight?: number;
}

export interface StrongestPath {
    /** Film di partenza (pilastro o "Mi piace") */
    source: number;
    /** Nodi dal film di partenza al film scelto, compresi */
    nodes: number[];
    /** Archi tra nodi consecutivi */
    edges: PathEdge[];
    score: number;
}

/** Un percorso di due passaggi vale un po' meno di un collegamento diretto */
export const TWO_HOP_FACTOR = 0.75;
const TYPE_ORDER: Record<string, number> = { thematic: 0, stylistic: 1, contrast: 2 };
const typeOrder = (t: string) => TYPE_ORDER[t] ?? 3;

/**
 * Percorso con il peso maggiore da una delle sorgenti (pilastri con fattore 1, "Mi piace"
 * con fattore ridotto) fino al film, in al massimo `maxHops` passaggi (1 o 2).
 * Punteggio: peso medio degli archi × fattore della sorgente × TWO_HOP_FACTOR se i passaggi
 * sono due. A parità: meno passaggi, tipo più forte, id più piccoli (risultato stabile).
 * Tra due film conta l'arco più forte. `blocked`: film da non attraversare (es. ignorati).
 */
export function strongestPath(
    edges: PathEdge[],
    sources: ReadonlyMap<number, number>,
    target: number,
    options: { maxHops?: 1 | 2; blocked?: ReadonlySet<number> } = {},
): StrongestPath | null {
    if (sources.has(target)) return null;
    const maxHops = options.maxHops ?? 2;
    const blocked = options.blocked ?? new Set<number>();

    // Arco più forte per ogni coppia di film
    const adj = new Map<number, Map<number, PathEdge>>();
    const better = (a: PathEdge, b: PathEdge) =>
        (a.weight ?? 1) - (b.weight ?? 1) || typeOrder(b.type) - typeOrder(a.type);
    for (const e of edges) {
        if (e.from === e.to) continue;
        for (const [x, y] of [[e.from, e.to], [e.to, e.from]]) {
            if (!adj.has(x)) adj.set(x, new Map());
            const cur = adj.get(x)!.get(y);
            if (!cur || better(e, cur) > 0) adj.get(x)!.set(y, e);
        }
    }

    let best: StrongestPath | null = null;
    const consider = (p: StrongestPath) => {
        if (!best) { best = p; return; }
        const b: StrongestPath = best;
        const cmp = p.score - b.score
            || b.edges.length - p.edges.length
            || Math.min(...b.edges.map(e => typeOrder(e.type))) - Math.min(...p.edges.map(e => typeOrder(e.type)))
            || b.source - p.source
            || (b.nodes[1] ?? 0) - (p.nodes[1] ?? 0);
        if (cmp > 0) best = p;
    };
    const avg = (es: PathEdge[]) => es.reduce((s, e) => s + (e.weight ?? 1), 0) / es.length;

    sources.forEach((factor, source) => {
        if (blocked.has(source)) return;
        const fromSource = adj.get(source);
        if (!fromSource) return;
        const direct = fromSource.get(target);
        if (direct) consider({ source, nodes: [source, target], edges: [direct], score: avg([direct]) * factor });
        if (maxHops < 2) return;
        fromSource.forEach((e1, mid) => {
            if (mid === target || blocked.has(mid)) return;
            const e2 = adj.get(mid)?.get(target);
            if (!e2) return;
            consider({ source, nodes: [source, mid, target], edges: [e1, e2], score: avg([e1, e2]) * factor * TWO_HOP_FACTOR });
        });
    });
    return best;
}
