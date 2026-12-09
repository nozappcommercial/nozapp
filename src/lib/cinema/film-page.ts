import { normalizeTitle } from './catalog-match';

/**
 * PAGINA DEL FILM (/cinema/film/[id]): logica pura, senza rete
 * -----------------------------------------------------------
 * - id numerico: film TMDB (film in sala)
 * - UUID: film scelto dalla redazione (`cinema_movies`), cercato su TMDB per titolo e anno
 */

export type FilmRouteId = { kind: 'tmdb'; tmdbId: number } | { kind: 'pick'; pickId: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseFilmRouteId(raw: string): FilmRouteId | null {
    if (/^[1-9]\d{0,9}$/.test(raw)) return { kind: 'tmdb', tmdbId: Number(raw) };
    if (UUID_RE.test(raw)) return { kind: 'pick', pickId: raw.toLowerCase() };
    return null;
}

/** Link alla pagina del film per gli id del carosello (`tmdb-123` o UUID della redazione) */
export function filmHref(carouselId: string): string {
    const tmdb = /^tmdb-(\d+)$/.exec(carouselId);
    return `/cinema/film/${tmdb ? tmdb[1] : carouselId}`;
}

// ─── Risposta di TMDB /movie/{id}?append_to_response=credits,videos,release_dates ───

export interface TmdbMovieDetailsRaw {
    id: number;
    title?: string;
    original_title?: string;
    tagline?: string | null;
    overview?: string | null;
    release_date?: string;
    runtime?: number | null;
    adult?: boolean;
    genres?: { name: string }[];
    poster_path?: string | null;
    backdrop_path?: string | null;
    production_countries?: { iso_3166_1: string; name: string }[];
    credits?: {
        cast?: { name: string; character?: string | null; order?: number }[];
        crew?: { name: string; job?: string }[];
    };
    videos?: {
        results?: { key: string; site: string; type: string; official?: boolean; iso_639_1?: string; name?: string }[];
    };
    release_dates?: {
        results?: { iso_3166_1: string; release_dates: { certification?: string; release_date: string; type: number }[] }[];
    };
}

export interface MovieDetails {
    tmdbId: number;
    title: string;
    originalTitle: string | null;
    tagline: string | null;
    overview: string | null;
    year: number | null;
    /** Uscita nelle sale italiane se nota, altrimenti la data di uscita principale (YYYY-MM-DD) */
    releaseDate: string | null;
    releaseIsItalian: boolean;
    runtime: number | null;
    genres: string[];
    countries: string[];
    directors: string[];
    cast: { name: string; character: string | null }[];
    /** Divieto in Italia (es. "VM14"), se indicato */
    certification: string | null;
    posterPath: string | null;
    backdropPath: string | null;
    /** Chiave YouTube del trailer */
    trailerKey: string | null;
}

const MAX_CAST = 8;
// Tipi di uscita TMDB: 2 = limitata, 3 = in sala
const THEATRICAL = new Set([2, 3]);

// TMDB dà il nome del paese in inglese anche con language=it-IT ("Japan"): lo traduciamo dal codice ISO
const REGION_IT = typeof Intl !== 'undefined' && 'DisplayNames' in Intl
    ? new Intl.DisplayNames(['it'], { type: 'region' })
    : null;

function countryNameIt(c: { iso_3166_1: string; name: string }): string {
    try {
        return (c.iso_3166_1 && REGION_IT?.of(c.iso_3166_1.toUpperCase())) || c.name;
    } catch {
        return c.name;
    }
}

const yearOf = (date?: string | null) => (date && /^\d{4}/.test(date) ? Number(date.slice(0, 4)) : null);

function pickTrailer(videos: NonNullable<TmdbMovieDetailsRaw['videos']>['results'] = []): string | null {
    const youtube = videos.filter(v => v.site === 'YouTube' && v.key);
    const score = (v: (typeof youtube)[number]) =>
        (v.type === 'Trailer' ? 4 : v.type === 'Teaser' ? 2 : 0) + (v.iso_639_1 === 'it' ? 2 : 0) + (v.official ? 1 : 0);
    const best = youtube.filter(v => v.type === 'Trailer' || v.type === 'Teaser').sort((a, b) => score(b) - score(a))[0];
    return best?.key ?? null;
}

export function toMovieDetails(raw: TmdbMovieDetailsRaw): MovieDetails {
    const italy = raw.release_dates?.results?.find(r => r.iso_3166_1 === 'IT')?.release_dates ?? [];
    const italianRelease = italy
        .filter(r => THEATRICAL.has(r.type) && r.release_date)
        .map(r => r.release_date.slice(0, 10))
        .sort()[0] ?? null;
    const certification = italy.map(r => r.certification?.trim()).find(Boolean) ?? null;

    const title = raw.title?.trim() || raw.original_title?.trim() || 'Senza titolo';
    const original = raw.original_title?.trim() || null;

    return {
        tmdbId: raw.id,
        title,
        originalTitle: original && normalizeTitle(original) !== normalizeTitle(title) ? original : null,
        tagline: raw.tagline?.trim() || null,
        overview: raw.overview?.trim() || null,
        year: yearOf(raw.release_date) ?? yearOf(italianRelease),
        releaseDate: italianRelease ?? (raw.release_date || null),
        releaseIsItalian: italianRelease !== null,
        runtime: raw.runtime && raw.runtime > 0 ? raw.runtime : null,
        genres: (raw.genres ?? []).map(g => g.name).filter(Boolean),
        countries: (raw.production_countries ?? []).map(countryNameIt).filter(Boolean),
        directors: [...new Set((raw.credits?.crew ?? []).filter(c => c.job === 'Director').map(c => c.name))],
        cast: [...(raw.credits?.cast ?? [])]
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
            .slice(0, MAX_CAST)
            .map(c => ({ name: c.name, character: c.character?.trim() || null })),
        certification,
        posterPath: raw.poster_path ?? null,
        backdropPath: raw.backdrop_path ?? null,
        trailerKey: pickTrailer(raw.videos?.results),
    };
}

// ─── Ricerca TMDB di un film della redazione ───

export interface TmdbSearchResult {
    id: number;
    title?: string;
    original_title?: string;
    release_date?: string;
    adult?: boolean;
}

/**
 * Sceglie il risultato di /search/movie che corrisponde a titolo e anno (±1).
 * Senza un titolo uguale (italiano o originale) non sceglie nulla: meglio nessun dettaglio
 * che il film sbagliato.
 */
export function pickSearchResult(results: TmdbSearchResult[], title: string, year: number | null): number | null {
    const key = normalizeTitle(title);
    const match = results
        .filter(r => !r.adult)
        .filter(r => [r.title, r.original_title].some(t => t && normalizeTitle(t) === key))
        .map(r => ({ r, diff: year !== null && yearOf(r.release_date) !== null ? Math.abs(yearOf(r.release_date)! - year) : 0 }))
        .filter(x => x.diff <= 1)
        .sort((a, b) => a.diff - b.diff)[0];
    return match?.r.id ?? null;
}

/** "1 h 52 min" */
export function formatRuntime(minutes: number | null): string | null {
    if (!minutes) return null;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h > 0 ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}
