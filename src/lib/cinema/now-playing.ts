import 'server-only';
import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { config } from '@/lib/config';
import { candidateYears, matchCatalog, type CatalogFilm, type NowPlayingTitle } from './catalog-match';

/**
 * FILM IN SALA IN ITALIA (TMDB /movie/now_playing?region=IT)
 * ----------------------------------------------------------
 * Lista nazionale delle uscite in sala, usata da /cinema come elenco principale
 * e come ripiego quando non c'è la posizione o non ci sono orari per la sala.
 * Cache di 6 ore: circa 2 chiamate TMDB ogni 6 ore, indipendentemente dal traffico.
 *
 * Termini TMDB: attribuzione obbligatoria (vedi TMDB_NOTICE, mostrata in pagina);
 * la licenza gratuita copre solo l'uso non commerciale.
 */

export const TMDB_NOTICE = 'This product uses the TMDB API but is not endorsed or certified by TMDB.';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const PAGES = 2; // 20 film per pagina
const REVALIDATE_SECONDS = 6 * 60 * 60;
/** Tempo massimo per una chiamata TMDB */
const TMDB_TIMEOUT_MS = 4000;
/** Dopo un errore non si riprova per questo tempo (per istanza): le pagine non pagano ogni volta l'attesa */
const FAILURE_BACKOFF_MS = 5 * 60 * 1000;
let lastFailureAt = 0;

export interface NowPlayingMovie {
    tmdbId: number;
    title: string;
    originalTitle: string;
    year: number | null;
    releaseDate: string | null;
    overview: string | null;
    posterUrl: string | null;
    /** Presente se il film è anche nel catalogo nozapp (e quindi nella sfera) */
    catalog: { id: number; themes: string[] } | null;
}

export interface NowPlayingResult {
    available: boolean;
    movies: NowPlayingMovie[];
    /** Finestra delle uscite considerate da TMDB (YYYY-MM-DD) */
    dates: { from: string; to: string } | null;
}

interface TmdbMovie {
    id: number;
    title?: string;
    original_title?: string;
    release_date?: string;
    overview?: string;
    poster_path?: string | null;
    adult?: boolean;
}

interface TmdbNowPlayingPage {
    results?: TmdbMovie[];
    dates?: { minimum?: string; maximum?: string };
}

async function tmdbNowPlayingPage(key: string, page: number): Promise<TmdbNowPlayingPage> {
    // Le chiavi v4 (token JWT "eyJ…") vanno nell'header, le v3 nella query: stessa logica di fix-directors
    const isBearer = key.startsWith('eyJ');
    const url = new URL(`${TMDB_BASE}/movie/now_playing`);
    url.searchParams.set('language', 'it-IT');
    url.searchParams.set('region', 'IT');
    url.searchParams.set('page', String(page));
    if (!isBearer) url.searchParams.set('api_key', key);

    const res = await fetch(url, {
        headers: { accept: 'application/json', ...(isBearer ? { authorization: `Bearer ${key}` } : {}) },
        cache: 'no-store', // la cache è quella di unstable_cache qui sotto
        signal: AbortSignal.timeout(TMDB_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`TMDB now_playing ${res.status}`);
    return res.json();
}

const yearOf = (date?: string) => (date && /^\d{4}/.test(date) ? Number(date.slice(0, 4)) : null);

/** Film del catalogo negli anni indicati (paginato: PostgREST restituisce al massimo 1000 righe) */
async function catalogFilmsForYears(years: number[]): Promise<CatalogFilm[]> {
    if (years.length === 0) return [];
    const supabase = createClient(config.NEXT_PUBLIC_SUPABASE_URL, config.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
        auth: { persistSession: false },
    });
    const films: CatalogFilm[] = [];
    const PAGE = 1000;
    for (let from = 0; from < 10 * PAGE; from += PAGE) {
        const { data, error } = await supabase
            .from('films')
            .select('id, title, year')
            .in('year', years)
            .order('id')
            .range(from, from + PAGE - 1);
        if (error) throw new Error(`Catalogo films: ${error.message}`);
        films.push(...((data ?? []) as CatalogFilm[]));
        if (!data || data.length < PAGE) break;
    }
    return films;
}

async function themesFor(filmIds: number[]): Promise<Map<number, string[]>> {
    const map = new Map<number, string[]>();
    if (filmIds.length === 0) return map;
    const supabase = createClient(config.NEXT_PUBLIC_SUPABASE_URL, config.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
        auth: { persistSession: false },
    });
    const { data } = await supabase.from('film_themes').select('film_id, theme').in('film_id', filmIds);
    for (const row of (data ?? []) as { film_id: number; theme: string }[]) {
        const list = map.get(row.film_id) ?? [];
        list.push(row.theme);
        map.set(row.film_id, list);
    }
    return map;
}

async function loadNowPlaying(): Promise<Omit<NowPlayingResult, 'available'>> {
    const key = config.TMDB_API_KEY;
    if (!key) throw new Error('TMDB_API_KEY mancante');

    const pages = await Promise.all(Array.from({ length: PAGES }, (_, i) => tmdbNowPlayingPage(key, i + 1)));
    const seen = new Set<number>();
    const raw = pages
        .flatMap(p => p.results ?? [])
        .filter(m => !m.adult && !seen.has(m.id) && seen.add(m.id));

    const titles: NowPlayingTitle[] = raw.map(m => ({
        tmdbId: m.id,
        title: m.title ?? m.original_title ?? '',
        originalTitle: m.original_title ?? m.title ?? '',
        year: yearOf(m.release_date),
    }));

    // Il collegamento al catalogo è un di più: se fallisce la lista resta valida
    let matches = new Map<number, CatalogFilm>();
    let themes = new Map<number, string[]>();
    try {
        matches = matchCatalog(titles, await catalogFilmsForYears(candidateYears(titles)));
        themes = await themesFor([...new Set([...matches.values()].map(f => f.id))]);
    } catch (e) {
        console.error('Collegamento film in sala ↔ catalogo non riuscito', e);
    }

    const movies: NowPlayingMovie[] = raw.map(m => {
        const film = matches.get(m.id);
        return {
            tmdbId: m.id,
            title: m.title ?? m.original_title ?? 'Senza titolo',
            originalTitle: m.original_title ?? m.title ?? '',
            year: yearOf(m.release_date),
            releaseDate: m.release_date || null,
            overview: m.overview?.trim() || null,
            posterUrl: m.poster_path ? `https://image.tmdb.org/t/p/w342${m.poster_path}` : null,
            catalog: film ? { id: film.id, themes: (themes.get(film.id) ?? []).slice(0, 3) } : null,
        };
    });

    // Lista vuota: errore, così non resta in cache per 6 ore
    if (movies.length === 0) throw new Error('TMDB now_playing: nessun film');

    const d = pages[0]?.dates;
    return { movies, dates: d?.minimum && d?.maximum ? { from: d.minimum, to: d.maximum } : null };
}

// Un errore non viene messo in cache: alla richiesta successiva si riprova
const getCachedNowPlaying = unstable_cache(loadNowPlaying, ['cinema-now-playing-it-v2'], {
    revalidate: REVALIDATE_SECONDS,
    tags: ['cinema-now-playing'],
});

const UNAVAILABLE: NowPlayingResult = { available: false, movies: [], dates: null };

/**
 * @param options.waitMs tempo massimo che la pagina aspetta (es. la sfera, dove i film
 *   sono un di più): oltre si rende la pagina senza; il caricamento continua e riempie
 *   la cache per le visite successive.
 */
export async function getNowPlayingItaly(options: { waitMs?: number } = {}): Promise<NowPlayingResult> {
    if (!config.TMDB_API_KEY) return UNAVAILABLE;
    if (Date.now() - lastFailureAt < FAILURE_BACKOFF_MS) return UNAVAILABLE;

    const load = getCachedNowPlaying()
        .then((data): NowPlayingResult => ({ available: data.movies.length > 0, ...data }))
        .catch((e): NowPlayingResult => {
            lastFailureAt = Date.now();
            console.error('Film in sala (TMDB) non disponibili', e instanceof Error ? e.message : e);
            return UNAVAILABLE;
        });

    if (!options.waitMs) return load;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<NowPlayingResult>(resolve => {
        timer = setTimeout(() => resolve(UNAVAILABLE), options.waitMs);
    });
    const result = await Promise.race([load, timeout]);
    clearTimeout(timer);
    return result;
}
