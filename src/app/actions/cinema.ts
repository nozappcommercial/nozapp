'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { checkImageUrl } from '@/lib/image-hosts';
import { hasTmdbKey, tmdbGet, tmdbImage } from '@/lib/cinema/tmdb';
import { getMovieDetailsById } from '@/lib/cinema/movie-details';

// Helper to check if user is admin
async function checkAdmin() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) return false;

    const { data: profile } = await supabase
        .from('users')
        .select('role')
        .eq('id', user.id)
        .single();

    return profile?.role === 'admin' || profile?.role === 'redattore';
}

const CinemaMovieSchema = z.object({
    id: z.string().uuid().optional(),
    title: z.string().min(1, 'Il titolo è obbligatorio'),
    director: z.string().min(1, 'Il regista è obbligatorio'),
    year: z.number().int().min(1800).max(2100),
    poster_url: z.string()
        .superRefine((v, ctx) => {
            const res = checkImageUrl(v, 'cinema');
            if (!res.ok) ctx.addIssue({ code: 'custom', message: res.error || 'URL immagine non valido' });
        })
        .optional().nullable(),
    themes: z.array(z.string()).default([]),
    expires_at: z.string().min(1, 'La data di scadenza è obbligatoria'),
    /** Id TMDB, se il film è stato scelto con la ricerca */
    tmdb_id: z.number().int().positive().nullable().optional(),
});

export type CinemaMovieFormData = z.infer<typeof CinemaMovieSchema>;

export async function upsertCinemaMovie(formData: CinemaMovieFormData) {
    const isAdmin = await checkAdmin();
    if (!isAdmin) throw new Error('Non autorizzato');

    const parsed = CinemaMovieSchema.safeParse(formData);
    if (!parsed.success) {
        throw new Error(parsed.error.issues.map(i => i.message).join(' · '));
    }
    const validatedData = parsed.data;
    const supabase = await createClient();

    const movieData = {
        title: validatedData.title,
        director: validatedData.director,
        year: validatedData.year,
        poster_url: validatedData.poster_url || null,
        themes: validatedData.themes,
        expires_at: validatedData.expires_at,
        // Solo se il modulo lo manda: chi modifica un film non tocca un id già salvato
        ...(validatedData.tmdb_id !== undefined ? { tmdb_id: validatedData.tmdb_id } : {}),
    };

    const save = (data: typeof movieData) =>
        validatedData.id
            ? supabase.from('cinema_movies').update(data).eq('id', validatedData.id)
            : supabase.from('cinema_movies').insert(data);

    let { error } = await save(movieData);

    // Migrazione 20261203000000 non ancora applicata: si salva senza tmdb_id
    if (error && 'tmdb_id' in movieData && isMissingColumn(error, 'tmdb_id')) {
        console.warn('cinema_movies.tmdb_id assente: salvataggio senza id TMDB (applicare la migrazione 20261203000000)');
        const { tmdb_id: _omit, ...withoutTmdb } = movieData;
        void _omit;
        ({ error } = await save(withoutTmdb));
    }

    if (error) {
        console.error('Error upserting cinema movie:', error);
        throw new Error('Errore durante il salvataggio del film');
    }

    revalidatePath('/admin/cinema');
    revalidatePath('/sphere');
    return { success: true };
}

/** Colonna mancante: Postgres 42703 o PGRST204 dalla cache dello schema di PostgREST */
function isMissingColumn(error: { code?: string; message?: string }, column: string) {
    return (error.code === '42703' || error.code === 'PGRST204') && (error.message ?? '').includes(column);
}

// ─── Ricerca TMDB per il modulo admin ───────────────────────────────────────

export interface TmdbSearchHit {
    tmdbId: number;
    title: string;
    originalTitle: string | null;
    year: number | null;
    thumbUrl: string | null;
}

/** Ricerca TMDB (in italiano) per il modulo "Aggiungi film": primi 8 risultati */
export async function searchTmdbMovies(query: string): Promise<TmdbSearchHit[]> {
    const isAdmin = await checkAdmin();
    if (!isAdmin) throw new Error('Non autorizzato');
    if (!hasTmdbKey()) throw new Error('TMDB non configurato (manca TMDB_API_KEY)');

    const q = query.trim().slice(0, 100);
    if (q.length < 2) return [];

    const { results = [] } = await tmdbGet<{
        results?: { id: number; title?: string; original_title?: string; release_date?: string; poster_path?: string | null; adult?: boolean }[];
    }>('/search/movie', { query: q, language: 'it-IT', region: 'IT', include_adult: 'false' });

    return results
        .filter(r => !r.adult)
        .slice(0, 8)
        .map(r => ({
            tmdbId: r.id,
            title: r.title || r.original_title || 'Senza titolo',
            originalTitle: r.original_title && r.original_title !== r.title ? r.original_title : null,
            year: r.release_date && /^\d{4}/.test(r.release_date) ? Number(r.release_date.slice(0, 4)) : null,
            thumbUrl: tmdbImage(r.poster_path, 'w92'),
        }));
}

export interface TmdbMovieForForm {
    tmdbId: number;
    title: string;
    director: string;
    year: number | null;
    posterUrl: string | null;
    genres: string[];
}

/** Dati del film scelto per compilare il modulo (stessa cache di 24 ore della pagina del film) */
export async function getTmdbMovieForForm(tmdbId: number): Promise<TmdbMovieForForm | null> {
    const isAdmin = await checkAdmin();
    if (!isAdmin) throw new Error('Non autorizzato');
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) return null;

    const details = await getMovieDetailsById(tmdbId);
    if (!details) return null;
    return {
        tmdbId: details.tmdbId,
        title: details.title,
        director: details.directors.join(', '),
        year: details.year,
        posterUrl: tmdbImage(details.posterPath, 'w500'),
        genres: details.genres,
    };
}

export async function deleteCinemaMovie(id: string) {
    const isAdmin = await checkAdmin();
    if (!isAdmin) throw new Error('Non autorizzato');

    const supabase = await createClient();
    const { error } = await supabase
        .from('cinema_movies')
        .delete()
        .eq('id', id);

    if (error) {
        console.error('Error deleting cinema movie:', error);
        throw new Error('Errore durante l\'eliminazione del film');
    }

    revalidatePath('/admin/cinema');
    revalidatePath('/sphere');
    return { success: true };
}

export async function getCinemaMoviesAdmin() {
    const isAdmin = await checkAdmin();
    if (!isAdmin) throw new Error('Non autorizzato');

    const supabase = await createClient();
    const { data, error } = await supabase
        .from('cinema_movies')
        .select('*')
        .order('expires_at', { ascending: false });

    if (error) {
        console.error('Error fetching cinema movies admin:', error);
        return [];
    }

    return data;
}

export async function getCinemaMovieById(id: string) {
    const isAdmin = await checkAdmin();
    if (!isAdmin) throw new Error('Non autorizzato');

    const supabase = await createClient();
    const { data, error } = await supabase
        .from('cinema_movies')
        .select('*')
        .eq('id', id)
        .single();

    if (error) {
        console.error('Error fetching cinema movie by id:', error);
        return null;
    }

    return data;
}

export async function getCinemaMoviesPublic() {
    const supabase = await createClient();
    const now = new Date().toISOString();
    
    const { data, error } = await supabase
        .from('cinema_movies')
        .select('*')
        .gt('expires_at', now)
        .order('expires_at', { ascending: true });

    if (error) {
        console.error('Error fetching public cinema movies:', error);
        return [];
    }

    return data;
}
