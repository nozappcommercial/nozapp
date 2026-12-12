"use server";

import { createClient } from "@/lib/supabase/server";
import { STREAMING_SERVICES, canonicalSubscriptions } from "@/lib/streaming-services";

/* ─── TYPES ───────────────────────────────────────────────────── */
export interface PillarFilm {
    id: number;
    title: string;
    year: number;
    director: string;
    poster_url: string | null;
    rank: number;
}

export interface LovedFilm {
    id: number;
    title: string;
    year: number;
    director: string;
    poster_url: string | null;
}

export interface ProfileData {
    email: string;
    displayName: string | null;
    memberSince: string;
    birthDate: string | null;
    country: string | null;
    gender: string | null;
    pillars: PillarFilm[];
    lovedFilms: LovedFilm[];
    streamingServices: string[];
}

/* ─── GET PROFILE DATA ────────────────────────────────────────── */
/**
 * Single server action to fetch all profile data in one call.
 * Reads: auth user, user_pillars + films, user_film_interactions (loved),
 * users.streaming_subscriptions. I numeri dei gusci arrivano dalla sfera mostrata
 * (SphereWithProfile → ProfileModal), non da qui.
 */
export async function getProfileData(): Promise<ProfileData> {
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    // Parallel queries to avoid waterfall
    const [pillarsRes, lovedRes, userRes] = await Promise.all([
        // 1. Pillars (films joined)
        supabase
            .from('user_pillars')
            .select('rank, films (id, title, year, director, poster_url)')
            .eq('user_id', user.id)
            .order('rank', { ascending: true }),

        // 2. Loved films (interactions where type = 'liked')
        supabase
            .from('user_film_interactions')
            .select('film_id, films (id, title, year, director, poster_url)')
            .eq('user_id', user.id)
            .eq('interaction_type', 'liked'),

        // 3. User profile (streaming subscriptions, birth_date, country, gender)
        supabase
            .from('users')
            .select('display_name, streaming_subscriptions, birth_date, country, gender')
            .eq('id', user.id)
            .single(),
    ]);

    // Process pillars
    const pillarIds = new Set<number>();
    type FilmRow = { id: number; title: string; year: number | null; director: string | null; poster_url: string | null };
    const pillars: PillarFilm[] = ((pillarsRes.data || []) as unknown as { rank: number; films: FilmRow | null }[]).map((p) => {
        const f = p.films;
        if (f) pillarIds.add(f.id);
        return {
            id: f?.id || 0,
            title: f?.title || '',
            year: f?.year || 0,
            director: f?.director || 'Unknown',
            poster_url: f?.poster_url || null,
            rank: p.rank,
        };
    });

    // Process loved films (exclude pillars)
    const lovedFilms: LovedFilm[] = ((lovedRes.data || []) as unknown as { films: FilmRow | null }[])
        .filter((r): r is { films: FilmRow } => !!r.films && !pillarIds.has(r.films.id))
        .map((r) => ({
            id: r.films.id,
            title: r.films.title,
            year: r.films.year || 0,
            director: r.films.director || 'Unknown',
            poster_url: r.films.poster_url || null,
        }));

    // Streaming subscriptions
    // Normalizza eventuali ID salvati in passato (es. "Sky", "MUBI") negli ID condivisi
    const streamingServices: string[] = canonicalSubscriptions(userRes.data?.streaming_subscriptions || []);

    // Format member since
    const createdAt = user.created_at || new Date().toISOString();

    return {
        email: user.email || '',
        // Nome scelto in registrazione: prima public.users, poi i metadati di Supabase Auth
        displayName: userRes.data?.display_name || (user.user_metadata?.display_name as string | undefined) || null,
        memberSince: createdAt,
        birthDate: userRes.data?.birth_date || null,
        country: userRes.data?.country || null,
        gender: userRes.data?.gender || null,
        pillars,
        lovedFilms,
        streamingServices,
    };
}

/* ─── SAVE PROFILE METADATA ───────────────────────────────────── */
/**
 * Update the user's demographic metadata.
 */
export async function saveProfileMetadata(birthDate: string | null, country: string | null, gender: string | null): Promise<void> {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    const { error } = await supabase
        .from('users')
        .update({ 
            birth_date: birthDate || null, 
            country: country || null,
            gender: gender || null
        })
        .eq('id', user.id);

    if (error) throw error;
}

/* ─── REORDER PILLARS ─────────────────────────────────────────── */
/**
 * Nuovo ordine dei pilastri: ids[0] diventa rank 1, ids[1] rank 2, ecc.
 * In una transazione (reorder_pillars, supabase/migrations/20261212000100_complete_onboarding.sql),
 * solo se gli id sono esattamente i pilastri dell'utente; un errore arriva al chiamante.
 */
import { z } from "zod";

const ReorderSchema = z.array(z.number().int().positive()).min(1);
// ID ammessi: gli stessi dell'onboarding (lista condivisa in src/lib/streaming-services.ts)
const STREAMING_IDS = STREAMING_SERVICES.map(s => s.id) as [string, ...string[]];
const StreamingSchema = z.array(z.enum(STREAMING_IDS));

export async function reorderPillars(ids: number[]): Promise<void> {
    const parsed = ReorderSchema.safeParse(ids);
    if (!parsed.success || new Set(parsed.data).size !== parsed.data.length) throw new Error("Invalid input data");

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    const { error } = await supabase.rpc('reorder_pillars', { p_film_ids: parsed.data });
    if (error) throw error;
}

/* ─── SAVE STREAMING SERVICES ─────────────────────────────────── */
/**
 * Replace the user's streaming subscriptions.
 */
export async function saveStreamingServices(serviceIds: string[]): Promise<void> {
    const parsed = StreamingSchema.safeParse(serviceIds);
    if (!parsed.success) throw new Error("Invalid input data");

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    const { error } = await supabase
        .from('users')
        .update({ streaming_subscriptions: parsed.data })
        .eq('id', user.id);

    if (error) throw error;
}
