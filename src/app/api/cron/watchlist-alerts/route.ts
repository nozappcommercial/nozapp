import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { config } from '@/lib/config';
import { createAdminClient } from '@/lib/supabase/admin';
import type { StreamingOffer } from '@/lib/streaming-services';
import { availabilityFor, evaluateWatch, pushPayload, type WatchAlert, type WatchState } from '@/lib/watchlist/alerts';
import { catalogIdsInCinema } from '@/lib/watchlist/cinema.server';
import { pushConfigured, sendPush, type StoredSubscription } from '@/lib/push.server';

/**
 * CONTROLLO GIORNALIERO DELLA LISTA "DA VEDERE"
 * ---------------------------------------------
 * Pianificato in vercel.json (schedules → watchlist-alerts). Richiede
 * `Authorization: Bearer <CRON_SECRET>`. Per ogni utente con notifiche attive:
 * film della lista appena inclusi in un suo abbonamento o arrivati in sala → una
 * notifica push; lo stato si aggiorna solo se almeno un invio è riuscito (altrimenti
 * l'avviso resta per l'app). Le disponibilità finite azzerano lo stato.
 * Le iscrizioni scadute (404/410) vengono cancellate.
 * `?dryRun=1`: calcola e restituisce i conteggi senza inviare né scrivere.
 */

export const maxDuration = 300;

function authorized(req: Request): boolean {
    const secret = config.CRON_SECRET;
    const header = req.headers.get('authorization') ?? '';
    if (!secret) return false;
    const a = Buffer.from(header), b = Buffer.from(`Bearer ${secret}`);
    return a.length === b.length && timingSafeEqual(a, b);
}

interface Row {
    user_id: string;
    film_id: number;
    alerted_streaming_at: string | null;
    alerted_cinema_at: string | null;
    films: { id: number; title: string; streaming_providers: StreamingOffer[] | null } | { id: number; title: string; streaming_providers: StreamingOffer[] | null }[] | null;
}

export async function GET(req: Request) {
    if (!config.CRON_SECRET) return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    if (!authorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const dryRun = new URL(req.url).searchParams.get('dryRun') === '1';
    const admin = createAdminClient();

    // Iscrizioni per utente: senza notifiche configurate o senza iscritti non c'è nulla da inviare
    const subsByUser = new Map<string, StoredSubscription[]>();
    for (let from = 0; ; from += 1000) {
        const { data, error } = await admin.from('push_subscriptions').select('user_id, endpoint, p256dh, auth').range(from, from + 999);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        for (const s of data ?? []) {
            const list = subsByUser.get(s.user_id) ?? [];
            list.push({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth });
            subsByUser.set(s.user_id, list);
        }
        if (!data || data.length < 1000) break;
    }

    const rows: Row[] = [];
    for (let from = 0; ; from += 1000) {
        const { data, error } = await admin
            .from('user_watchlist')
            .select('user_id, film_id, alerted_streaming_at, alerted_cinema_at, films(id, title, streaming_providers)')
            .order('user_id')
            .range(from, from + 999);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        rows.push(...((data ?? []) as Row[]));
        if (!data || data.length < 1000) break;
    }

    const userIds = Array.from(new Set(rows.map(r => r.user_id)));
    const subsOf = new Map<string, string[]>();
    for (let i = 0; i < userIds.length; i += 200) {
        const { data } = await admin.from('users').select('id, streaming_subscriptions').in('id', userIds.slice(i, i + 200));
        for (const u of data ?? []) subsOf.set(u.id as string, (u.streaming_subscriptions as string[] | null) ?? []);
    }
    const cinema = await catalogIdsInCinema(5000);
    const now = new Date().toISOString();
    const stats = { users: userIds.length, alerts: 0, notified: 0, resets: 0, goneSubscriptions: 0, pushEnabled: pushConfigured() };

    for (const userId of userIds) {
        const updates: { filmId: number; next: WatchState }[] = [];
        const alerts: WatchAlert[] = [];
        for (const r of rows.filter(x => x.user_id === userId)) {
            const f = Array.isArray(r.films) ? r.films[0] : r.films;
            if (!f) continue;
            const ev = evaluateWatch(
                f,
                { alertedStreamingAt: r.alerted_streaming_at, alertedCinemaAt: r.alerted_cinema_at },
                availabilityFor(f.streaming_providers, subsOf.get(userId) ?? [], cinema.has(f.id)),
                now,
            );
            if (!ev.changed) continue;
            if (ev.alerts.length === 0) { stats.resets++; updates.push({ filmId: f.id, next: ev.next }); continue; }
            alerts.push(...ev.alerts);
            stats.alerts += ev.alerts.length;
            // Gli avvisi si segnano come inviati solo dopo una notifica riuscita (sotto)
            updates.push({ filmId: f.id, next: ev.next });
        }
        if (dryRun) continue;

        let delivered = false;
        const subs = subsByUser.get(userId) ?? [];
        if (alerts.length && stats.pushEnabled && subs.length) {
            const payload = pushPayload(alerts);
            for (const s of subs) {
                const result = await sendPush(s, payload);
                if (result === 'ok') delivered = true;
                if (result === 'gone') {
                    stats.goneSubscriptions++;
                    await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
                }
            }
            if (delivered) stats.notified++;
        }
        const alertedFilms = new Set(alerts.map(a => a.filmId));
        for (const u of updates) {
            // Senza notifica consegnata gli avvisi restano per l'app (takeWatchlistAlerts)
            if (alertedFilms.has(u.filmId) && !delivered) continue;
            await admin.from('user_watchlist')
                .update({ alerted_streaming_at: u.next.alertedStreamingAt, alerted_cinema_at: u.next.alertedCinemaAt })
                .eq('user_id', userId)
                .eq('film_id', u.filmId);
        }
    }

    return NextResponse.json({ ok: true, dryRun, ...stats });
}
