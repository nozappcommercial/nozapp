import { describe, expect, it } from 'vitest';
import { LIKED_FACTOR, pickTop, rankCandidates, selectShell1, selectShell2, type GraphEdgeRow, type ShellInput } from './personalized';

const e = (from: number, to: number, weight: number | null = 1, type = 'thematic'): GraphEdgeRow => ({ from_film_id: from, to_film_id: to, weight, type });
const input = (over: Partial<ShellInput> = {}): ShellInput => ({
    pillars: [1, 2],
    liked: new Set(),
    ignored: new Set(),
    visited: new Set(),
    ...over,
});

describe('rankCandidates', () => {
    it('ordina per somma dei pesi verso le sorgenti, poi per tipo, poi per id', () => {
        const edges = [
            e(1, 10, 0.5), e(2, 10, 0.5), // 10: 1.0 (due pilastri)
            e(1, 11, 1.2),                // 11: 1.2
            e(12, 2, 1, 'contrast'),      // 12: 1.0 contrasto
            e(1, 13, 1, 'stylistic'),     // 13: 1.0 stilistico
        ];
        const ranked = rankCandidates(new Map([[1, 1], [2, 1]]), edges, new Set([1, 2]));
        expect(ranked.map(c => c.id)).toEqual([11, 10, 13, 12]);
        expect(ranked[1].score).toBeCloseTo(1);
    });

    it('il peso mancante vale 1, gli archi tra sorgenti e verso gli esclusi non contano', () => {
        const ranked = rankCandidates(new Map([[1, 1], [2, 1]]), [e(1, 2, 3), e(1, 20, null), e(1, 21, 5)], new Set([21]));
        expect(ranked).toEqual([{ id: 20, score: 1, typeRank: 0 }]);
    });

    it('applica il fattore della sorgente', () => {
        const ranked = rankCandidates(new Map([[1, 1], [5, LIKED_FACTOR]]), [e(1, 30, 0.5), e(5, 31, 1)], new Set());
        expect(ranked.map(c => [c.id, c.score])).toEqual([[31, LIKED_FACTOR], [30, 0.5]]);
    });
});

describe('pickTop', () => {
    it('mette prima i film prioritari e rispetta il limite', () => {
        const ranked = [{ id: 1, score: 3, typeRank: 0 }, { id: 2, score: 2, typeRank: 0 }, { id: 3, score: 1, typeRank: 0 }];
        expect(pickTop(ranked, 2, new Set([3]))).toEqual([3, 1]);
        expect(pickTop(ranked, 0)).toEqual([]);
    });
});

describe('guscio 1', () => {
    it('tiene i collegamenti più forti quando i candidati superano il limite', () => {
        const edges = Array.from({ length: 10 }, (_, k) => e(1, 100 + k, (k + 1) / 10));
        expect(selectShell1(input(), edges, 3)).toEqual([109, 108, 107]);
    });

    it('esclude i film ignorati e lascia il posto al successivo', () => {
        const edges = [e(1, 10, 1.5), e(1, 11, 1.2), e(1, 12, 0.8)];
        expect(selectShell1(input({ ignored: new Set([10]) }), edges, 2)).toEqual([11, 12]);
    });

    it('i pilastri restano anche se ignorati e non diventano candidati', () => {
        const edges = [e(1, 2, 1), e(2, 10, 1)];
        expect(selectShell1(input({ ignored: new Set([2]) }), edges)).toEqual([10]);
    });

    it('le tappe del percorso (film visti) non escono per il limite', () => {
        const edges = [e(1, 10, 1.5), e(1, 11, 1.2), e(1, 12, 0.2)];
        expect(selectShell1(input({ visited: new Set([12]) }), edges, 2)).toEqual([12, 10]);
    });
});

describe('guscio 2 e "Mi piace" come semi', () => {
    const shell1 = [10, 11];
    const edges = [
        e(10, 20, 1), e(11, 21, 0.4), e(10, 21, 0.4), // 20: 1.0, 21: 0.8 (guscio 1)
        e(11, 22, 0.3),                               // 22: 0.3
        e(22, 30, 1), e(22, 31, 0.2),                 // collegamenti di 22
    ];

    it('ordina per forza del collegamento verso il guscio 1', () => {
        expect(selectShell2(input(), shell1, edges, 10)).toEqual([20, 21, 22]);
    });

    it('un "Mi piace" del guscio 2 porta i suoi collegamenti con peso ridotto', () => {
        const got = selectShell2(input({ liked: new Set([22]), visited: new Set([22]) }), shell1, edges, 10);
        expect(got[0]).toBe(22);
        expect(got).toEqual([22, 20, 21, 30, 31]);
    });

    it('rispetta il limite di nodi: i semi restano, poi i più forti', () => {
        const got = selectShell2(input({ liked: new Set([22]), visited: new Set([22]) }), shell1, edges, 3);
        expect(got).toEqual([22, 20, 21]);
        // 30 (0.6) entra solo se ha più forza di 21 (0.8): non qui
    });

    it('un seme piaciuto ma ignorato non porta nulla, e gli ignorati non entrano', () => {
        expect(selectShell2(input({ liked: new Set([22]), ignored: new Set([22, 20]) }), shell1, edges, 10)).toEqual([21]);
    });

    it('i film già nei gusci interni non tornano nel guscio 2', () => {
        expect(selectShell2(input(), shell1, [e(10, 1, 1), e(10, 11, 1), e(10, 40, 1)], 10)).toEqual([40]);
    });

    it('senza posti non aggiunge nulla', () => {
        expect(selectShell2(input(), shell1, edges, 0)).toEqual([]);
    });
});
