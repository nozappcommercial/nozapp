/**
 * COLLEGAMENTI AUTOMATICI TRA FILM
 * --------------------------------
 * Propone archi per editorial_edges a partire da temi e generi in comune.
 * - Somiglianza: coseno su vettori TF-IDF (un tema raro in comune pesa più di uno
 *   diffuso), 80% temi e 20% generi.
 * - Per ogni film i K più simili sopra una soglia; ogni film riceve comunque almeno
 *   `minPerFilm` collegamenti se ha un vicino sopra `floor`.
 * - Tipo: "thematic" con almeno un tema in comune, altrimenti "stylistic" (solo generi).
 * - Peso 0.5–1.5 dalla somiglianza; etichetta in italiano con i temi o i generi in comune,
 *   tradotti con le funzioni passate in `translateTheme`/`translateGenre` (vedi
 *   src/lib/theme-translations.ts; senza, restano i testi originali).
 * Solo sintassi TS "cancellabile" e nessun import: Node la usa direttamente dagli script.
 *
 * Riconoscere gli archi automatici: le label iniziano con "Temi in comune: " o
 * "Generi in comune: " (AUTO_LABEL_PREFIXES); --apply salva anche gli id inseriti in
 * scripts/auto-links-<data>.json. Le label scritte dalla redazione non hanno questi prefissi.
 */

export interface LinkFilm {
    id: number;
    themes: string[];
    genres: string[];
}

export interface ProposedLink {
    from: number;
    to: number;
    type: 'thematic' | 'stylistic';
    weight: number;
    label: string;
    similarity: number;
    sharedThemes: string[];
    sharedGenres: string[];
}

export interface LabelTranslators {
    translateTheme?: (theme: string) => string;
    translateGenre?: (genre: string) => string;
}

export const AUTO_LABEL_PREFIXES = ['Temi in comune: ', 'Generi in comune: '] as const;

export interface AutoLinkOptions extends LabelTranslators {
    perFilm?: number;
    threshold?: number;
    minPerFilm?: number;
    floor?: number;
    /** Coppie già collegate ("a-b" con a < b): non vengono riproposte */
    existing?: Set<string>;
}

export const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

type Vec = Map<string, number>;

function tfidf(docs: string[][]): { vecs: Vec[]; idf: Map<string, number> } {
    const df = new Map<string, number>();
    docs.forEach(d => new Set(d).forEach(t => df.set(t, (df.get(t) || 0) + 1)));
    const n = docs.length;
    const idf = new Map<string, number>();
    df.forEach((c, t) => idf.set(t, Math.log((n + 1) / (c + 1)) + 1));
    const vecs = docs.map(d => {
        const v: Vec = new Map();
        new Set(d).forEach(t => v.set(t, idf.get(t) || 0));
        let norm = 0;
        v.forEach(x => { norm += x * x; });
        norm = Math.sqrt(norm) || 1;
        v.forEach((x, t) => v.set(t, x / norm));
        return v;
    });
    return { vecs, idf };
}

function cosine(a: Vec, b: Vec): number {
    let s = 0;
    const [small, big] = a.size < b.size ? [a, b] : [b, a];
    small.forEach((x, t) => { const y = big.get(t); if (y) s += x * y; });
    return s;
}

function truncate(s: string, max: number) {
    return s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`;
}

/** Peso di rarità di ogni tema (IDF) sull'insieme dei film: i temi rari vengono prima nelle label */
export function themeIdf(films: LinkFilm[]): Map<string, number> {
    return tfidf(films.map(f => f.themes)).idf;
}

/** Temi in comune (dal più raro) e generi in comune tra due film */
export function sharedFeatures(a: LinkFilm, b: LinkFilm, idf: Map<string, number>) {
    const gSet = new Set(b.genres);
    const sharedThemes = Array.from(new Set(a.themes.filter(t => b.themes.includes(t))))
        .sort((x, y) => (idf.get(y) || 0) - (idf.get(x) || 0));
    const sharedGenres = Array.from(new Set(a.genres.filter(g => gSet.has(g))));
    return { sharedThemes, sharedGenres };
}

/** Label di un collegamento automatico, con i temi e i generi tradotti */
export function autoLinkLabel(
    type: 'thematic' | 'stylistic' | string,
    sharedThemes: string[],
    sharedGenres: string[],
    tr: LabelTranslators = {},
): string {
    const theme = tr.translateTheme ?? ((t: string) => t);
    const genre = tr.translateGenre ?? ((g: string) => g);
    return type === 'thematic' && sharedThemes.length > 0
        ? truncate(`${AUTO_LABEL_PREFIXES[0]}${theme(sharedThemes[0])}${sharedThemes.length > 1 ? ` (+${sharedThemes.length - 1})` : ''}`, 120)
        : truncate(`${AUTO_LABEL_PREFIXES[1]}${sharedGenres.map(genre).join(', ') || '—'}`, 120);
}

export function isAutoLinkLabel(label: string | null | undefined): boolean {
    return !!label && AUTO_LABEL_PREFIXES.some(p => label.startsWith(p));
}

export function proposeLinks(films: LinkFilm[], options: AutoLinkOptions = {}): ProposedLink[] {
    const perFilm = options.perFilm ?? 4;
    const threshold = options.threshold ?? 0.3;
    const minPerFilm = options.minPerFilm ?? 2;
    const floor = options.floor ?? 0.15;
    const existing = options.existing ?? new Set<string>();

    const T = tfidf(films.map(f => f.themes));
    const G = tfidf(films.map(f => f.genres));
    const n = films.length;

    // Matrice delle somiglianze (n ≤ qualche migliaio: O(n²) va bene)
    const sim: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
            const s = 0.8 * cosine(T.vecs[i], T.vecs[j]) + 0.2 * cosine(G.vecs[i], G.vecs[j]);
            sim[i][j] = sim[j][i] = s;
        }
    }

    const chosen = new Map<string, [number, number]>();
    const degree = new Array(n).fill(0);
    existing.forEach(k => {
        const [a, b] = k.split('-').map(Number);
        const ia = films.findIndex(f => f.id === a), ib = films.findIndex(f => f.id === b);
        if (ia >= 0) degree[ia]++;
        if (ib >= 0) degree[ib]++;
    });
    const ranked = films.map((_, i) => films.map((__, j) => j).filter(j => j !== i).sort((a, b) => sim[i][b] - sim[i][a]));
    const add = (i: number, j: number) => {
        const k = pairKey(films[i].id, films[j].id);
        if (existing.has(k) || chosen.has(k)) return false;
        chosen.set(k, [i, j]);
        degree[i]++; degree[j]++;
        return true;
    };

    // 1) i più simili sopra la soglia, al massimo perFilm per film (contando entrambi i capi)
    const pairs: [number, number, number][] = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (sim[i][j] >= threshold) pairs.push([i, j, sim[i][j]]);
    pairs.sort((a, b) => b[2] - a[2]);
    for (const [i, j] of pairs) if (degree[i] < perFilm && degree[j] < perFilm) add(i, j);

    // 2) nessun film resta isolato: almeno minPerFilm collegamenti se c'è un vicino sopra floor
    for (let i = 0; i < n; i++) {
        for (const j of ranked[i]) {
            if (degree[i] >= minPerFilm || sim[i][j] < floor) break;
            add(i, j);
        }
    }

    const result: ProposedLink[] = [];
    chosen.forEach(([i, j]) => {
        const a = films[i], b = films[j];
        const { sharedThemes, sharedGenres } = sharedFeatures(a, b, T.idf);
        const type = sharedThemes.length > 0 ? 'thematic' : 'stylistic';
        const s = sim[i][j];
        const label = autoLinkLabel(type, sharedThemes, sharedGenres, options);
        result.push({
            from: Math.min(a.id, b.id),
            to: Math.max(a.id, b.id),
            type,
            weight: Math.round(Math.min(1.5, Math.max(0.5, 0.5 + s * 1.4)) * 100) / 100,
            label,
            similarity: Math.round(s * 1000) / 1000,
            sharedThemes,
            sharedGenres,
        });
    });
    return result.sort((x, y) => y.similarity - x.similarity);
}
