import { classifyStreamingOffers, type StreamingOffer } from '@/lib/streaming-services';

/**
 * AVVISI DELLA LISTA "DA VEDERE"
 * ------------------------------
 * Un film genera un avviso quando DIVENTA disponibile per l'utente:
 * - streaming: incluso in uno dei suoi abbonamenti (offerta "included");
 * - cinema: in sala in Italia (TMDB now_playing, già uscito).
 * Se era già disponibile quando è stato aggiunto alla lista, nessun avviso. Se la
 * disponibilità finisce, lo stato si azzera: un ritorno genera un nuovo avviso.
 * Funzioni pure, con test; le usano l'avviso nell'app e il controllo giornaliero (push).
 */

export interface Availability {
    /** Servizio dell'utente su cui il film è incluso (es. "Netflix"), o null */
    streaming: string | null;
    cinema: boolean;
}

export interface WatchState {
    alertedStreamingAt: string | null;
    alertedCinemaAt: string | null;
}

export type AlertKind = 'streaming' | 'cinema';

export interface WatchAlert {
    kind: AlertKind;
    filmId: number;
    title: string;
    text: string;
}

export function availabilityFor(
    offers: StreamingOffer[] | null | undefined,
    subscriptions: string[],
    inCinema: boolean,
): Availability {
    const included = classifyStreamingOffers(offers, subscriptions).find(g => g.offers.some(o => o.kind === 'included'));
    return { streaming: included?.label ?? null, cinema: inCinema };
}

export function alertText(kind: AlertKind, title: string, service?: string | null): string {
    return kind === 'streaming' ? `${title} ora è su ${service}, nel tuo abbonamento` : `${title} è al cinema`;
}

/** Stato iniziale quando il film entra nella lista: ciò che è già disponibile non va annunciato */
export function initialState(avail: Availability, now: string): WatchState {
    return {
        alertedStreamingAt: avail.streaming ? now : null,
        alertedCinemaAt: avail.cinema ? now : null,
    };
}

/** Nuovi avvisi e stato aggiornato per un film della lista */
export function evaluateWatch(
    film: { id: number; title: string },
    state: WatchState,
    avail: Availability,
    now: string,
): { alerts: WatchAlert[]; next: WatchState; changed: boolean } {
    const alerts: WatchAlert[] = [];
    const next: WatchState = { ...state };
    if (avail.streaming && !state.alertedStreamingAt) {
        alerts.push({ kind: 'streaming', filmId: film.id, title: film.title, text: alertText('streaming', film.title, avail.streaming) });
        next.alertedStreamingAt = now;
    } else if (!avail.streaming && state.alertedStreamingAt) {
        next.alertedStreamingAt = null;
    }
    if (avail.cinema && !state.alertedCinemaAt) {
        alerts.push({ kind: 'cinema', filmId: film.id, title: film.title, text: alertText('cinema', film.title) });
        next.alertedCinemaAt = now;
    } else if (!avail.cinema && state.alertedCinemaAt) {
        next.alertedCinemaAt = null;
    }
    const changed = next.alertedStreamingAt !== state.alertedStreamingAt || next.alertedCinemaAt !== state.alertedCinemaAt;
    return { alerts, next, changed };
}

/** Testo di una notifica che raccoglie più avvisi */
export function pushPayload(alerts: WatchAlert[]): { title: string; body: string; url: string } {
    if (alerts.length === 1) {
        const a = alerts[0];
        return { title: 'Da vedere', body: a.text, url: `/sphere?film=${a.filmId}` };
    }
    const titles = alerts.map(a => a.title);
    return {
        title: `Da vedere: ${alerts.length} film disponibili`,
        body: titles.length > 3 ? `${titles.slice(0, 3).join(', ')} e altri ${titles.length - 3}` : titles.join(', '),
        url: '/sphere',
    };
}
