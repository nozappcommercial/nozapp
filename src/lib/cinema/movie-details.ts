import 'server-only';
import { unstable_cache } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { candidateYears, matchCatalog } from './catalog-match';
import { catalogFilmsForYears, themesFor } from './catalog';
import { hasTmdbKey, tmdbGet, TmdbError } from './tmdb';
import {
    pickSearchResult,
    toMovieDetails,
    type FilmRouteId,
    type MovieDetails,
    type TmdbMovieDetailsRaw,
    type TmdbSearchResult,
} from './film-page';

/**
 * DATI DELLA PAGINA DEL FILM (/cinema/film/[id])
 * ----------------------------------------------
 * TMDB /movie/{id} con crediti, video e date di uscita, in cache 24 ore per film:
 * una chiamata TMDB per film al giorno, a prescindere dalle visite.
 * Gli errori non vengono messi in cache; un 404 sì (il film non esiste).
 */

const DAY = 24 * 60 * 60;

type DetailsLookup = { status: 'ok'; details: MovieDetails } | { status: 'not_found' };

const getCachedDetails = unstable_cache(
    async (tmdbId: number): Promise<DetailsLookup> => {
        try {
            const raw = await tmdbGet<TmdbMovieDetailsRaw>(`/movie/${tmdbId}`, {
                language: 'it-IT',
                append_to_response: 'credits,videos,release_dates',
                include_video_language: 'it,en',
            });
            if (raw.adult) return { status: 'not_found' };
            return { status: 'ok', details: toMovieDetails(raw) };
        } catch (e) {
            if (e instanceof TmdbError && e.status === 404) return { status: 'not_found' };
            throw e;
        }
    },
    ['cinema-movie-details-v1'],
    { revalidate: DAY, tags: ['cinema-movie-details'] },
);

/** Film della redazione → id TMDB (ricerca per titolo e anno), in cache 7 giorni */
const getCachedPickTmdbId = unstable_cache(
    async (title: string, year: number | null): Promise<number | null> => {
        const params: Record<string, string> = { query: title, language: 'it-IT', region: 'IT', include_adult: 'false' };
        const { results = [] } = await tmdbGet<{ results?: TmdbSearchResult[] }>('/search/movie', params);
        return pickSearchResult(results, title, year);
    },
    ['cinema-pick-tmdb-id-v1'],
    { revalidate: 7 * DAY, tags: ['cinema-movie-details'] },
);

/** Temi del film se è anche nel catalogo nozapp (stesso collegamento per titolo e anno dei film in sala) */
const getCachedCatalogLink = unstable_cache(
    async (tmdbId: number, title: string, originalTitle: string, year: number | null) => {
        const titles = [{ tmdbId, title, originalTitle, year }];
        const film = matchCatalog(titles, await catalogFilmsForYears(candidateYears(titles))).get(tmdbId);
        if (!film) return null;
        const themes = (await themesFor([film.id])).get(film.id) ?? [];
        return { id: film.id, themes: themes.slice(0, 5) };
    },
    ['cinema-movie-catalog-v2'],
    { revalidate: DAY, tags: ['cinema-movie-details', 'theme-translations'] },
);

/** Dettagli di un film TMDB (cache 24 ore); null se non esiste. Gli errori di rete risalgono. */
export async function getMovieDetailsById(tmdbId: number): Promise<MovieDetails | null> {
    const lookup = await getCachedDetails(tmdbId);
    return lookup.status === 'ok' ? lookup.details : null;
}

export interface EditorialPickInfo {
    title: string;
    director: string;
    year: number;
    themes: string[];
    posterUrl: string | null;
}

export type FilmPageData =
    | { status: 'not_found' }
    | {
          status: 'ok';
          /** null se TMDB non è configurato, non risponde o non trova il film della redazione */
          details: MovieDetails | null;
          tmdbUnavailable: boolean;
          pick: EditorialPickInfo | null;
          catalog: { id: number; themes: string[] } | null;
      };

export async function getFilmPageData(route: FilmRouteId): Promise<FilmPageData> {
    let pick: EditorialPickInfo | null = null;
    let tmdbId: number | null = route.kind === 'tmdb' ? route.tmdbId : null;
    let tmdbUnavailable = !hasTmdbKey();

    if (route.kind === 'pick') {
        // Solo i film ancora in programmazione, come nel carosello
        const supabase = await createClient();
        // select('*'): funziona anche prima della migrazione che aggiunge tmdb_id
        const { data } = await supabase
            .from('cinema_movies')
            .select('*')
            .eq('id', route.pickId)
            .gt('expires_at', new Date().toISOString())
            .maybeSingle();
        if (!data) return { status: 'not_found' };
        pick = { title: data.title, director: data.director, year: data.year, themes: data.themes ?? [], posterUrl: data.poster_url };

        // Scelto con la ricerca TMDB del modulo admin: id già noto
        const savedTmdbId = (data as { tmdb_id?: number | null }).tmdb_id ?? null;
        if (savedTmdbId) {
            tmdbId = savedTmdbId;
        } else if (!tmdbUnavailable) {
            // Inserito a mano: si cerca per titolo e anno
            try {
                tmdbId = await getCachedPickTmdbId(pick.title, pick.year);
            } catch (e) {
                tmdbUnavailable = true;
                console.error('Ricerca TMDB del film della redazione non riuscita', e instanceof Error ? e.message : e);
            }
        }
    }

    let details: MovieDetails | null = null;
    if (tmdbId !== null && !tmdbUnavailable) {
        try {
            const lookup = await getCachedDetails(tmdbId);
            if (lookup.status === 'ok') details = lookup.details;
            else if (route.kind === 'tmdb') return { status: 'not_found' };
        } catch (e) {
            tmdbUnavailable = true;
            console.error('Dettagli TMDB del film non disponibili', e instanceof Error ? e.message : e);
        }
    }

    let catalog: { id: number; themes: string[] } | null = null;
    if (details) {
        try {
            catalog = await getCachedCatalogLink(details.tmdbId, details.title, details.originalTitle ?? details.title, details.year);
        } catch (e) {
            console.error('Collegamento film ↔ catalogo non riuscito', e instanceof Error ? e.message : e);
        }
    }

    return { status: 'ok', details, tmdbUnavailable, pick, catalog };
}
