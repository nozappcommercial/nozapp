'use server';

import { createClient } from '@/lib/supabase/server';
import type { StreamingOffer } from '@/lib/streaming-services';
import { availabilityFor, evaluateWatch, initialState, type Availability, type WatchAlert } from '@/lib/watchlist/alerts';
import { catalogIdsInCinema } from '@/lib/watchlist/cinema.server';

/**
 * LISTA "DA VEDERE" (user_watchlist)
 * Prima della migrazione 20261205000200_watchlist_push.sql la tabella non esiste:
 * le azioni restituiscono `missing: true` e l'interfaccia lo dice.
 */

const isMissingTable = (code?: string) => code === '42P01' || code === 'PGRST205';

interface FilmRow {
    id: number;
    title: string;
    year: number | null;
    director: string | null;
    poster_url: string | null;
    streaming_providers: StreamingOffer[] | null;
}

async function userContext() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const { data: profile } = await supabase.from('users').select('streaming_subscriptions').eq('id', user.id).single();
    return { supabase, userId: user.id, subscriptions: (profile?.streaming_subscriptions as string[] | null) ?? [] };
}

/** Aggiunge o toglie un film dalla lista. Ciò che è già disponibile non verrà annunciato. */
export async function setWatchlist(filmId: number, on: boolean): Promise<{ success: boolean; missing?: boolean; error?: string }> {
    const ctx = await userContext();
    if (!ctx) return { success: false, error: 'Non autorizzato' };
    const { supabase, userId } = ctx;
    if (!Number.isInteger(filmId) || filmId <= 0) return { success: false, error: 'Film non valido' };

    if (!on) {
        const { error } = await supabase.from('user_watchlist').delete().eq('user_id', userId).eq('film_id', filmId);
        if (error) return { success: false, missing: isMissingTable(error.code), error: error.message };
        return { success: true };
    }

    const [{ data: film }, cinema] = await Promise.all([
        supabase.from('films').select('id, streaming_providers').eq('id', filmId).maybeSingle(),
        catalogIdsInCinema(),
    ]);
    if (!film) return { success: false, error: 'Film non trovato' };
    const avail = availabilityFor(film.streaming_providers as StreamingOffer[] | null, ctx.subscriptions, cinema.has(filmId));
    const state = initialState(avail, new Date().toISOString());
    const { error } = await supabase.from('user_watchlist').upsert({
        user_id: userId,
        film_id: filmId,
        alerted_streaming_at: state.alertedStreamingAt,
        alerted_cinema_at: state.alertedCinemaAt,
    }, { onConflict: 'user_id,film_id', ignoreDuplicates: true });
    if (error) return { success: false, missing: isMissingTable(error.code), error: error.message };
    return { success: true };
}

export interface WatchlistItem {
    film: Omit<FilmRow, 'streaming_providers'>;
    addedAt: string;
    availability: Availability;
}

/** La lista dell'utente con la disponibilità di oggi, dal film aggiunto più di recente */
export async function getWatchlist(): Promise<{ items: WatchlistItem[]; missing: boolean }> {
    const ctx = await userContext();
    if (!ctx) return { items: [], missing: false };
    const [{ data, error }, cinema] = await Promise.all([
        ctx.supabase
            .from('user_watchlist')
            .select('created_at, films(id, title, year, director, poster_url, streaming_providers)')
            .eq('user_id', ctx.userId)
            .order('created_at', { ascending: false }),
        catalogIdsInCinema(),
    ]);
    if (error) return { items: [], missing: isMissingTable(error.code) };
    const items = (data ?? []).flatMap(r => {
        const f = (Array.isArray(r.films) ? r.films[0] : r.films) as FilmRow | null;
        if (!f) return [];
        const { streaming_providers, ...film } = f;
        return [{ film, addedAt: r.created_at as string, availability: availabilityFor(streaming_providers, ctx.subscriptions, cinema.has(f.id)) }];
    });
    return { items, missing: false };
}

/**
 * Avvisi nell'app: i film della lista appena diventati disponibili (una volta sola).
 * Aggiorna lo stato, così il controllo giornaliero non li rimanda come notifica.
 */
export async function takeWatchlistAlerts(): Promise<WatchAlert[]> {
    const ctx = await userContext();
    if (!ctx) return [];
    const { data, error } = await ctx.supabase
        .from('user_watchlist')
        .select('film_id, alerted_streaming_at, alerted_cinema_at, films(id, title, streaming_providers)')
        .eq('user_id', ctx.userId);
    if (error || !data || data.length === 0) return [];
    const cinema = await catalogIdsInCinema();
    const now = new Date().toISOString();
    const alerts: WatchAlert[] = [];
    for (const row of data) {
        const f = (Array.isArray(row.films) ? row.films[0] : row.films) as Pick<FilmRow, 'id' | 'title' | 'streaming_providers'> | null;
        if (!f) continue;
        const r = evaluateWatch(
            f,
            { alertedStreamingAt: row.alerted_streaming_at as string | null, alertedCinemaAt: row.alerted_cinema_at as string | null },
            availabilityFor(f.streaming_providers, ctx.subscriptions, cinema.has(f.id)),
            now,
        );
        if (!r.changed) continue;
        const { error: updErr } = await ctx.supabase
            .from('user_watchlist')
            .update({ alerted_streaming_at: r.next.alertedStreamingAt, alerted_cinema_at: r.next.alertedCinemaAt })
            .eq('user_id', ctx.userId)
            .eq('film_id', f.id);
        if (!updErr) alerts.push(...r.alerts);
    }
    return alerts;
}
