import 'server-only';
import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { config } from '@/lib/config';
import type { DirectoryCinema } from './geo';

/**
 * ELENCO DELLE SALE ATTIVE (tabella `cinemas`), in cache per 24 ore.
 * Invalidato da /api/admin/sync-cinemas con revalidateTag(CINEMA_DIRECTORY_TAG).
 */

export const CINEMA_DIRECTORY_TAG = 'cinema-directory';

const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

async function loadDirectory(): Promise<{ cinemas: DirectoryCinema[]; updatedAt: string | null }> {
    const supabase = createClient(config.NEXT_PUBLIC_SUPABASE_URL, config.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
        auth: { persistSession: false },
    });

    const cinemas: DirectoryCinema[] = [];
    let updatedAt: string | null = null;
    const PAGE = 1000; // PostgREST restituisce al massimo 1000 righe per richiesta
    for (let from = 0; from < 10 * PAGE; from += PAGE) {
        const { data, error } = await supabase
            .from('cinemas')
            .select('id, name, lat, lng, address, city, province, website, screens, updated_at')
            .eq('active', true)
            .order('id')
            .range(from, from + PAGE - 1);
        // Errore = niente cache: alla richiesta successiva si riprova
        if (error) throw new Error(`cinemas: ${error.code ?? ''} ${error.message}`);

        for (const row of data ?? []) {
            cinemas.push({
                id: row.id,
                name: row.name,
                lat: round5(row.lat),
                lng: round5(row.lng),
                address: row.address,
                city: row.city,
                province: row.province,
                website: row.website,
                screens: row.screens,
            });
            if (!updatedAt || row.updated_at > updatedAt) updatedAt = row.updated_at;
        }
        if (!data || data.length < PAGE) break;
    }
    // Elenco vuoto (import non ancora fatto): errore, così non resta in cache per 24 ore
    if (cinemas.length === 0) throw new Error('cinemas: tabella vuota');
    return { cinemas, updatedAt };
}

const getCachedDirectory = unstable_cache(loadDirectory, ['cinema-directory-v2'], {
    revalidate: 86400,
    tags: [CINEMA_DIRECTORY_TAG],
});

/** null se l'elenco non è disponibile (tabella non migrata o vuota, Supabase irraggiungibile) */
export async function getCinemaDirectory(): Promise<{ cinemas: DirectoryCinema[]; updatedAt: string | null } | null> {
    try {
        return await getCachedDirectory();
    } catch (e) {
        console.error('Elenco sale non disponibile', e instanceof Error ? e.message : e);
        return null;
    }
}
