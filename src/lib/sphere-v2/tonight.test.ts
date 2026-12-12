import { describe, expect, it } from 'vitest';
import { pickTonight, seededRandom, watchInfo, watchText, type TonightFilm, type TonightOptions } from './tonight';

const netflix = [{ name: 'Netflix', type: 'subscription', link: 'n' }];
const disney = [{ name: 'Disney+', type: 'subscription', link: 'd' }];
const rent = [{ name: 'Apple TV', type: 'rent', price: '3.99 EUR', link: 'a' }];

const film = (id: number, over: Partial<TonightFilm> = {}): TonightFilm => ({ id, shell: 1, minutes: 95, streaming_providers: netflix, ...over });
const opts = (over: Partial<TonightOptions> = {}): TonightOptions => ({ onlySubscriptions: true, duration: 'any', seed: 1, ...over });

describe('pickTonight', () => {
    it('esclude visti, piaciuti e ignorati e propone 3 film', () => {
        const films = [film(1, { interaction: 'seen' }), film(2, { interaction: 'liked' }), film(3, { interaction: 'ignored' }), film(4), film(5), film(6), film(7, { shell: 2 })];
        const rel = [1, 1, 1, 0.5, 0.4, 0.3, 0.2];
        const r = pickTonight(films, rel, [], ['Netflix'], opts({ seed: 0, maxPerShell: 3 }));
        expect(r.empty).toBeNull();
        expect(r.picks).toHaveLength(3);
        expect(r.picks.map(p => p.index).some(i => i <= 2)).toBe(false);
    });

    it('con il filtro abbonamenti tiene solo i film inclusi nei servizi dell\'utente', () => {
        const films = [film(1, { streaming_providers: disney }), film(2), film(3, { streaming_providers: rent })];
        const r = pickTonight(films, [1, 0.1, 1], [], ['Netflix'], opts());
        expect(r.picks.map(p => p.index)).toEqual([1]);
        expect(r.picks[0].watch).toEqual({ kind: 'included', service: 'Netflix' });
        const all = pickTonight(films, [1, 0.1, 1], [], ['Netflix'], opts({ onlySubscriptions: false }));
        expect(all.picks).toHaveLength(3);
    });

    it('filtra per durata; senza durata nota il film è escluso solo con un limite', () => {
        const films = [film(1, { minutes: 95 }), film(2, { minutes: 120 }), film(3, { minutes: 150 }), film(4, { minutes: null })];
        const ids = (d: TonightOptions['duration']) => pickTonight(films, [0.1, 0.2, 0.3, 0.4], [], ['Netflix'], opts({ duration: d, maxPerShell: 4 })).picks.map(p => films[p.index].id).sort();
        expect(ids('short')).toEqual([1]);
        expect(ids('medium')).toEqual([1, 2]);
        expect(ids('any')).toHaveLength(3);
    });

    it('preferisce i film più rilevanti e le prossime tappe del percorso', () => {
        const films = [film(1), film(2, { shell: 2 }), film(3, { shell: 2 }), film(4, { shell: 3 })];
        const rel = [0.9, 0.8, 0.1, 0.05];
        for (const seed of [1, 2, 3, 4, 5]) {
            const r = pickTonight(films, rel, [3], ['Netflix'], opts({ seed }));
            // 0.05 + 0.35 (prossima tappa) supera sempre 0.1 + variazione (al massimo 0.25)
            expect(r.picks.map(p => p.index).sort()).toEqual([0, 1, 3]);
        }
    });

    it('non propone mai i pilastri (guscio 0), anche se sono i più rilevanti', () => {
        const films = [film(1, { shell: 0 }), film(2, { shell: 0 }), film(3), film(4, { shell: 2 })];
        const r = pickTonight(films, [1, 1, 0.1, 0.1], [0, 1], ['Netflix'], opts());
        expect(r.picks.map(p => p.index).sort()).toEqual([2, 3]);
        const onlyPillars = pickTonight(films.slice(0, 2), [1, 1], [], ['Netflix'], opts());
        expect(onlyPillars).toEqual({ picks: [], empty: 'none' });
    });

    it('al massimo 2 film per guscio, finché ce ne sono altri', () => {
        const films = [film(1), film(2), film(3), film(4, { shell: 2 })];
        const r = pickTonight(films, [0.9, 0.9, 0.9, 0.1], [], ['Netflix'], opts());
        expect(r.picks.map(p => films[p.index].shell).sort()).toEqual([1, 1, 2]);
        const onlyOneShell = pickTonight(films.slice(0, 3), [0.9, 0.9, 0.9], [], ['Netflix'], opts());
        expect(onlyOneShell.picks).toHaveLength(3);
    });

    it('"Altri 3": un altro seme e i film già proposti evitati se possibile', () => {
        const films = Array.from({ length: 8 }, (_, k) => film(k + 1, { shell: 1 + (k % 2) }));
        const rel = films.map(() => 0.5);
        const first = pickTonight(films, rel, [], ['Netflix'], opts({ seed: 11 }));
        const shown = new Set(first.picks.map(p => films[p.index].id));
        const second = pickTonight(films, rel, [], ['Netflix'], opts({ seed: 12, exclude: shown }));
        expect(second.picks.some(p => shown.has(films[p.index].id))).toBe(false);
        // Stesso seme, stessa proposta
        expect(pickTonight(films, rel, [], ['Netflix'], opts({ seed: 11 })).picks).toEqual(first.picks);
    });

    it('stati vuoti: nessun abbonamento, nessun film incluso, nessun film', () => {
        expect(pickTonight([film(1)], [1], [], [], opts()).empty).toBe('no-subscriptions');
        expect(pickTonight([film(1, { streaming_providers: rent })], [1], [], ['Netflix'], opts()).empty).toBe('none-included');
        expect(pickTonight([film(1, { interaction: 'seen' })], [1], [], ['Netflix'], opts()).empty).toBe('none');
        expect(pickTonight([film(1, { minutes: 140 })], [1], [], ['Netflix'], opts({ duration: 'medium' })).empty).toBe('none');
    });
});

describe('dove vederlo', () => {
    it('incluso, gratis, altro abbonamento, a pagamento o niente', () => {
        expect(watchText(watchInfo(netflix, ['Netflix']))).toBe('Su Netflix');
        expect(watchText(watchInfo([{ name: 'RaiPlay', type: 'free', link: 'r' }], []))).toBe('Gratis su RaiPlay');
        expect(watchText(watchInfo(disney, ['Netflix']))).toBe('Con abbonamento a Disney+');
        expect(watchText(watchInfo(rent, ['Netflix']))).toBe('A pagamento su Apple TV+');
        expect(watchText(watchInfo(null, ['Netflix']))).toBe('Non in streaming');
    });

    it('il generatore con seme è ripetibile e in [0, 1)', () => {
        const a = seededRandom(42), b = seededRandom(42);
        const xs = Array.from({ length: 5 }, () => a());
        expect(xs).toEqual(Array.from({ length: 5 }, () => b()));
        expect(xs.every(x => x >= 0 && x < 1)).toBe(true);
    });
});
