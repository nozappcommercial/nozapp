import 'server-only';
import { config } from '@/lib/config';

/**
 * CLIENT TMDB (solo server)
 * -------------------------
 * Le chiavi v4 (token JWT "eyJ…") vanno nell'header, le v3 nella query: stessa logica di fix-directors.
 * Nessuna cache qui: ogni chiamante usa la sua `unstable_cache`.
 */

export const TMDB_BASE = 'https://api.themoviedb.org/3';
/** Tempo massimo per una chiamata TMDB */
export const TMDB_TIMEOUT_MS = 4000;

export class TmdbError extends Error {
    constructor(public status: number, path: string) {
        super(`TMDB ${path} ${status}`);
    }
}

export const hasTmdbKey = () => Boolean(config.TMDB_API_KEY);

export async function tmdbGet<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    const key = config.TMDB_API_KEY;
    if (!key) throw new Error('TMDB_API_KEY mancante');

    const isBearer = key.startsWith('eyJ');
    const url = new URL(`${TMDB_BASE}${path}`);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    if (!isBearer) url.searchParams.set('api_key', key);

    const res = await fetch(url, {
        headers: { accept: 'application/json', ...(isBearer ? { authorization: `Bearer ${key}` } : {}) },
        cache: 'no-store',
        signal: AbortSignal.timeout(TMDB_TIMEOUT_MS),
    });
    if (!res.ok) throw new TmdbError(res.status, path);
    return res.json() as Promise<T>;
}

/** URL di un'immagine TMDB alla larghezza indicata (w342, w500, w780, w1280…) */
export const tmdbImage = (path: string | null | undefined, size: string) =>
    path ? `https://image.tmdb.org/t/p/${size}${path}` : null;
