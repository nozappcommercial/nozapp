import { describe, expect, it } from 'vitest';
import { availabilityFor, evaluateWatch, initialState, pushPayload } from './alerts';

const netflix = [{ name: 'Netflix', type: 'subscription', link: 'n' }];
const rent = [{ name: 'Apple TV', type: 'rent', price: '3.99 EUR', link: 'a' }];
const film = { id: 7, title: 'Knives Out' };
const T0 = '2026-12-01T10:00:00Z', T1 = '2026-12-05T10:00:00Z';

describe('avvisi della lista "Da vedere"', () => {
    it('disponibile in streaming solo se incluso in un abbonamento dell\'utente', () => {
        expect(availabilityFor(netflix, ['Netflix'], false)).toEqual({ streaming: 'Netflix', cinema: false });
        expect(availabilityFor(netflix, ['Disney+'], false).streaming).toBeNull();
        expect(availabilityFor(rent, ['Apple TV'], true)).toEqual({ streaming: null, cinema: true });
    });

    it('ciò che è già disponibile quando si aggiunge il film non genera avvisi', () => {
        const state = initialState({ streaming: 'Netflix', cinema: false }, T0);
        const r = evaluateWatch(film, state, { streaming: 'Netflix', cinema: false }, T1);
        expect(r.alerts).toEqual([]);
        expect(r.changed).toBe(false);
    });

    it('avvisa quando il film arriva su un abbonamento o in sala, una volta sola', () => {
        const state = initialState({ streaming: null, cinema: false }, T0);
        const r = evaluateWatch(film, state, { streaming: 'Netflix', cinema: true }, T1);
        expect(r.alerts.map(a => [a.kind, a.text])).toEqual([
            ['streaming', 'Knives Out ora è su Netflix, nel tuo abbonamento'],
            ['cinema', 'Knives Out è al cinema'],
        ]);
        expect(r.next).toEqual({ alertedStreamingAt: T1, alertedCinemaAt: T1 });
        expect(evaluateWatch(film, r.next, { streaming: 'Netflix', cinema: true }, T1).alerts).toEqual([]);
    });

    it('se la disponibilità finisce lo stato si azzera e un ritorno avvisa di nuovo', () => {
        const gone = evaluateWatch(film, { alertedStreamingAt: T0, alertedCinemaAt: null }, { streaming: null, cinema: false }, T1);
        expect(gone).toMatchObject({ alerts: [], changed: true, next: { alertedStreamingAt: null } });
        expect(evaluateWatch(film, gone.next, { streaming: 'Netflix', cinema: false }, T1).alerts).toHaveLength(1);
    });

    it('notifica: un film apre la sfera su di lui, più film sono riassunti', () => {
        const a = (id: number, title: string) => ({ kind: 'cinema' as const, filmId: id, title, text: `${title} è al cinema` });
        expect(pushPayload([a(7, 'Knives Out')])).toEqual({ title: 'Da vedere', body: 'Knives Out è al cinema', url: '/sphere?film=7' });
        expect(pushPayload([a(1, 'A'), a(2, 'B'), a(3, 'C'), a(4, 'D'), a(5, 'E')])).toEqual({
            title: 'Da vedere: 5 film disponibili', body: 'A, B, C e altri 2', url: '/sphere',
        });
    });
});
