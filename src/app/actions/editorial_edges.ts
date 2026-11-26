'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAdminProfile } from '@/app/actions/admin_auth';
import { validateEdgeLabel } from '@/lib/edge-label';

export type EdgeType = 'thematic' | 'stylistic' | 'contrast';

export interface EdgeFilm {
    id: number;
    title: string;
    director: string | null;
    year: number | null;
    poster_url: string | null;
}

export interface EdgeWithFilm {
    id: string;
    type: EdgeType;
    label: string | null;
    weight: number | null;
    from_film_id: number;
    to_film_id: number;
    /** Film all'altro capo dell'arco (target per gli uscenti, sorgente per gli entranti) */
    film: EdgeFilm | null;
}

export interface EdgeSearchResult {
    id: string;
    type: EdgeType;
    label: string | null;
    source: EdgeFilm | null;
    target: EdgeFilm | null;
}

/**
 * Supabase restituisce le join molti-a-uno come oggetto, ma a seconda della
 * versione/configurazione può restituire un array: gestiamo entrambi i casi.
 */
function pickJoinedFilm(join: unknown): EdgeFilm | null {
    if (!join) return null;
    const value = Array.isArray(join) ? join[0] : join;
    return value && typeof value === 'object' ? (value as EdgeFilm) : null;
}

async function isEditor() {
    const profile = await getAdminProfile();
    return profile?.role === 'admin' || profile?.role === 'redattore';
}

const FILM_FIELDS = 'id, title, director, year, poster_url';

export async function searchFilms(query: string) {
    if (!query || query.length < 2) return { data: [], error: null };

    if (!(await isEditor())) return { data: null, error: 'Non autorizzato' };

    const supabase = await createClient();
    const { data, error } = await supabase
        .from('films')
        .select(FILM_FIELDS)
        .ilike('title', `%${query}%`)
        .limit(10);

    return { data: data as EdgeFilm[] | null, error: error?.message };
}

export async function getEdgesForFilm(filmId: number) {
    if (!(await isEditor())) return { data: null, error: 'Non autorizzato' };

    const supabase = await createClient();

    const [{ data: edgesAsSource, error: err1 }, { data: edgesAsTarget, error: err2 }] = await Promise.all([
        supabase
            .from('editorial_edges')
            .select(`id, type, label, weight, from_film_id, to_film_id,
                target_film:films!editorial_edges_to_film_id_fkey(${FILM_FIELDS})`)
            .eq('from_film_id', filmId),
        supabase
            .from('editorial_edges')
            .select(`id, type, label, weight, from_film_id, to_film_id,
                source_film:films!editorial_edges_from_film_id_fkey(${FILM_FIELDS})`)
            .eq('to_film_id', filmId),
    ]);

    if (err1 || err2) return { data: null, error: err1?.message || err2?.message };

    const outgoing: EdgeWithFilm[] = (edgesAsSource || []).map(({ target_film, ...e }) => ({
        ...(e as Omit<EdgeWithFilm, 'film'>),
        film: pickJoinedFilm(target_film),
    }));
    const incoming: EdgeWithFilm[] = (edgesAsTarget || []).map(({ source_film, ...e }) => ({
        ...(e as Omit<EdgeWithFilm, 'film'>),
        film: pickJoinedFilm(source_film),
    }));

    return { data: { outgoing, incoming }, error: null };
}

export async function addEditorialEdge(params: {
    from_film_id: number;
    to_film_id: number;
    type: EdgeType;
    label: string;
    weight?: number;
}) {
    if (!(await isEditor())) return { success: false, error: 'Non autorizzato' };

    if (params.from_film_id === params.to_film_id) {
        return { success: false, error: 'Non puoi collegare un film a sé stesso' };
    }

    const labelCheck = validateEdgeLabel(params.label);
    if (!labelCheck.ok) return { success: false, error: labelCheck.error };

    const supabase = await createClient();

    // Check if edge already exists (in entrambe le direzioni)
    const { data: existing } = await supabase
        .from('editorial_edges')
        .select('id')
        .or(`and(from_film_id.eq.${params.from_film_id},to_film_id.eq.${params.to_film_id}),and(from_film_id.eq.${params.to_film_id},to_film_id.eq.${params.from_film_id})`)
        .limit(1);

    if (existing && existing.length > 0) {
        return { success: false, error: 'Questo collegamento esiste già' };
    }

    const { error } = await supabase
        .from('editorial_edges')
        .insert({
            from_film_id: params.from_film_id,
            to_film_id: params.to_film_id,
            type: params.type,
            label: labelCheck.value,
            weight: params.weight || 1.0
        });

    if (error) {
        console.error('[AddEdge] Error:', error.message);
        return { success: false, error: error.message };
    }

    return { success: true };
}

export async function deleteEditorialEdge(edgeId: string) {
    if (!(await isEditor())) return { success: false, error: 'Non autorizzato' };

    const supabase = await createClient();
    const { error } = await supabase
        .from('editorial_edges')
        .delete()
        .eq('id', edgeId);

    if (error) {
        console.error('[DeleteEdge] Error:', error.message);
        return { success: false, error: error.message };
    }

    return { success: true };
}

/** Ricerca degli archi per testo della label */
export async function searchEdgesByLabel(query: string): Promise<{ data: EdgeSearchResult[] | null; error: string | null }> {
    if (!(await isEditor())) return { data: null, error: 'Non autorizzato' };

    const q = (query || '').trim();
    if (q.length < 2) return { data: [], error: null };

    const supabase = await createClient();
    const { data, error } = await supabase
        .from('editorial_edges')
        .select(`id, type, label,
            source_film:films!editorial_edges_from_film_id_fkey(${FILM_FIELDS}),
            target_film:films!editorial_edges_to_film_id_fkey(${FILM_FIELDS})`)
        .ilike('label', `%${q.replace(/[%_]/g, '\\$&')}%`)
        .limit(50);

    if (error) return { data: null, error: error.message };

    return {
        data: (data || []).map(e => ({
            id: e.id as string,
            type: e.type as EdgeType,
            label: e.label as string | null,
            source: pickJoinedFilm(e.source_film),
            target: pickJoinedFilm(e.target_film),
        })),
        error: null,
    };
}

export interface GraphOverview {
    totalEdges: number;
    /** Film-sonda dell'onboarding senza alcun arco (causano gusci vuoti) */
    probesWithoutEdges: EdgeFilm[];
    /** Film scelti come pilastro da almeno un utente ma senza archi */
    pillarsWithoutEdges: (EdgeFilm & { users: number })[];
    probeCount: number;
}

/**
 * Panoramica del grafo per /admin/collegamenti.
 * Usa il client admin (service role) dopo il controllo del ruolo, perché
 * user_pillars è leggibile solo dal singolo utente via RLS.
 */
export async function getGraphOverview(): Promise<{ data: GraphOverview | null; error: string | null }> {
    if (!(await isEditor())) return { data: null, error: 'Non autorizzato' };

    const admin = createAdminClient();

    const { count: totalEdges, error: countErr } = await admin
        .from('editorial_edges')
        .select('*', { count: 'exact', head: true });
    if (countErr) return { data: null, error: countErr.message };

    // Insieme dei film che compaiono in almeno un arco (paginato)
    const connected = new Set<number>();
    const pageSize = 1000;
    for (let from = 0; ; from += pageSize) {
        const { data, error } = await admin
            .from('editorial_edges')
            .select('from_film_id, to_film_id')
            .range(from, from + pageSize - 1);
        if (error) return { data: null, error: error.message };
        (data || []).forEach(e => { connected.add(e.from_film_id); connected.add(e.to_film_id); });
        if (!data || data.length < pageSize) break;
    }

    const { data: probes, error: probeErr } = await admin
        .from('films')
        .select(FILM_FIELDS)
        .eq('is_onboarding_probe', true)
        .order('title');
    if (probeErr) return { data: null, error: probeErr.message };

    const { data: pillarRows } = await admin
        .from('user_pillars')
        .select(`film_id, films(${FILM_FIELDS})`);

    const pillarMap = new Map<number, EdgeFilm & { users: number }>();
    (pillarRows || []).forEach(r => {
        if (connected.has(r.film_id)) return;
        const film = pickJoinedFilm(r.films);
        if (!film) return;
        const prev = pillarMap.get(film.id);
        pillarMap.set(film.id, { ...film, users: (prev?.users || 0) + 1 });
    });

    const probeList = (probes || []) as EdgeFilm[];

    return {
        data: {
            totalEdges: totalEdges || 0,
            probeCount: probeList.length,
            probesWithoutEdges: probeList.filter(f => !connected.has(f.id)),
            pillarsWithoutEdges: Array.from(pillarMap.values()).sort((a, b) => b.users - a.users),
        },
        error: null,
    };
}
