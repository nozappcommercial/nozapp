/**
 * COLLEGAMENTO FILM IN SALA ↔ CATALOGO NOZAPP
 * -------------------------------------------
 * `films.id` viene dal dataset del catalogo, non da TMDB: il match si fa per titolo
 * normalizzato (titolo italiano o originale) e anno, con tolleranza di un anno
 * (le uscite italiane arrivano spesso l'anno dopo quella mondiale).
 */

export interface NowPlayingTitle {
    tmdbId: number;
    title: string;
    originalTitle: string;
    year: number | null;
}

export interface CatalogFilm {
    id: number;
    title: string;
    year: number | null;
}

/** Minuscole, senza accenti né punteggiatura, spazi compattati */
export function normalizeTitle(title: string): string {
    return title
        .toLocaleLowerCase('it-IT')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/&/g, ' and ')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

const YEAR_TOLERANCE = 1;

/** tmdbId → film del catalogo, solo per i match per titolo + anno */
export function matchCatalog(movies: NowPlayingTitle[], films: CatalogFilm[]): Map<number, CatalogFilm> {
    const byTitle = new Map<string, CatalogFilm[]>();
    for (const f of films) {
        const key = normalizeTitle(f.title);
        if (!key) continue;
        const list = byTitle.get(key);
        if (list) list.push(f);
        else byTitle.set(key, [f]);
    }

    const result = new Map<number, CatalogFilm>();
    for (const m of movies) {
        const keys = [...new Set([normalizeTitle(m.title), normalizeTitle(m.originalTitle)])].filter(Boolean);
        const candidates = keys.flatMap(k => byTitle.get(k) ?? []);
        // Senza anno da entrambe le parti il titolo da solo è troppo ambiguo (remake, omonimi)
        const match = candidates
            .filter(f => f.year !== null && m.year !== null && Math.abs(f.year - m.year) <= YEAR_TOLERANCE)
            .sort((a, b) => Math.abs((a.year ?? 0) - (m.year ?? 0)) - Math.abs((b.year ?? 0) - (m.year ?? 0)))[0];
        if (match) result.set(m.tmdbId, match);
    }
    return result;
}

/** Anni da cercare nel catalogo (anno di uscita ± tolleranza) */
export function candidateYears(movies: NowPlayingTitle[]): number[] {
    const years = new Set<number>();
    for (const m of movies) {
        if (m.year === null) continue;
        for (let d = -YEAR_TOLERANCE; d <= YEAR_TOLERANCE; d++) years.add(m.year + d);
    }
    return [...years].sort((a, b) => a - b);
}
