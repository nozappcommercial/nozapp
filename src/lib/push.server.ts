import 'server-only';
import { sendNotification, setVapidDetails } from 'web-push';
import { config } from '@/lib/config';

/**
 * Invio delle notifiche Web Push (lista "Da vedere"). Servono NEXT_PUBLIC_VAPID_PUBLIC_KEY,
 * VAPID_PRIVATE_KEY e VAPID_SUBJECT; senza, le notifiche sono disattivate e restano gli
 * avvisi dentro l'app.
 */

let configured: boolean | null = null;

export function pushConfigured(): boolean {
    if (configured !== null) return configured;
    const { NEXT_PUBLIC_VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: subject } = config;
    if (!pub || !priv || !subject) return (configured = false);
    try {
        setVapidDetails(subject, pub, priv);
        configured = true;
    } catch (e) {
        console.error('Chiavi VAPID non valide', e instanceof Error ? e.message : e);
        configured = false;
    }
    return configured;
}

export interface StoredSubscription {
    endpoint: string;
    p256dh: string;
    auth: string;
}

/** 'ok', 'gone' (iscrizione scaduta: va cancellata) o 'error' */
export async function sendPush(sub: StoredSubscription, payload: unknown): Promise<'ok' | 'gone' | 'error'> {
    if (!pushConfigured()) return 'error';
    try {
        await sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            JSON.stringify(payload),
            { TTL: 24 * 60 * 60, urgency: 'normal' },
        );
        return 'ok';
    } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) return 'gone';
        console.error('Notifica push non inviata', status ?? (e instanceof Error ? e.message : e));
        return 'error';
    }
}
