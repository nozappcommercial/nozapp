import { normalizeTitle } from './catalog-match';

/**
 * FILM DEL CAROSELLO "ORA AL CINEMA" (pagina /sphere)
 * ---------------------------------------------------
 * Prima i film scelti dalla redazione (cinema_movies), poi i film in sala in Italia
 * da TMDB, senza doppioni: il carosello non resta vuoto quando la redazione non ha
 * film attivi, e la redazione decide comunque cosa sta in testa.
 */

export interface CarouselMovie {
    id: string;
    title: string;
    director?: string;
    year: number | null;
    themes: string[];
    poster?: string;
    /** Film in sala presente anche nel catalogo nozapp */
    inSphere?: boolean;
}

export interface EditorialPick {
    id: string;
    title: string;
    director: string;
    year: number;
    themes: string[];
    poster?: string;
}

export interface NowPlayingForCarousel {
    tmdbId: number;
    title: string;
    originalTitle: string;
    year: number | null;
    posterUrl: string | null;
    catalog: { themes: string[] } | null;
}

export const MAX_CAROUSEL_MOVIES = 18;

export function buildCarouselMovies(
    picks: EditorialPick[],
    nowPlaying: NowPlayingForCarousel[],
    max = MAX_CAROUSEL_MOVIES,
): CarouselMovie[] {
    const seen = new Set<string>();
    const out: CarouselMovie[] = [];

    for (const p of picks) {
        seen.add(normalizeTitle(p.title));
        out.push({ id: p.id, title: p.title, director: p.director, year: p.year, themes: p.themes.slice(0, 3), poster: p.poster });
    }

    for (const m of nowPlaying) {
        if (out.length >= max) break;
        const keys = [normalizeTitle(m.title), normalizeTitle(m.originalTitle)].filter(Boolean);
        // Senza locandina il carosello mostrerebbe un riquadro vuoto
        if (!m.posterUrl || keys.some(k => seen.has(k))) continue;
        keys.forEach(k => seen.add(k));
        out.push({
            id: `tmdb-${m.tmdbId}`,
            title: m.title,
            year: m.year,
            themes: (m.catalog?.themes ?? []).slice(0, 3),
            poster: m.posterUrl,
            inSphere: m.catalog !== null,
        });
    }
    return out;
}
