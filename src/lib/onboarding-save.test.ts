import { describe, expect, it } from 'vitest';
import { checkPillars, reactionInteractions } from './onboarding-save';

describe('checkPillars', () => {
    const p = (filmId: number, rank: number) => ({ filmId, rank });

    it('accetta da 1 a 6 pilastri con rank 1..n in qualsiasi ordine', () => {
        expect(checkPillars([p(10, 1)])).toBeNull();
        expect(checkPillars([p(10, 2), p(11, 1), p(12, 3)])).toBeNull();
    });

    it('rifiuta zero o più di 6 pilastri, film doppi, rank con buchi o doppi', () => {
        expect(checkPillars([])).not.toBeNull();
        expect(checkPillars([1, 2, 3, 4, 5, 6, 7].map(i => p(i, i)))).not.toBeNull();
        expect(checkPillars([p(10, 1), p(10, 2)])).not.toBeNull();
        expect(checkPillars([p(10, 1), p(11, 3)])).not.toBeNull();
        expect(checkPillars([p(10, 1), p(11, 1)])).not.toBeNull();
    });
});

describe('reactionInteractions', () => {
    it('amati non pilastri → liked, visti → seen, "No" → ignored, non visti → niente', () => {
        const r = reactionInteractions({ 1: 'loved', 2: 'loved', 3: 'disliked', 4: 'unseen', 5: 'seen' }, [1]);
        expect(r).toEqual([
            { film_id: 2, type: 'liked' },
            { film_id: 3, type: 'ignored' },
            { film_id: 5, type: 'seen' },
        ]);
    });

    it('ignora chiavi non numeriche, valori sconosciuti e reazioni assenti', () => {
        expect(reactionInteractions({ abc: 'loved', 7: 42, 8: 'boh', '-3': 'loved' }, [])).toEqual([]);
        expect(reactionInteractions(undefined, [])).toEqual([]);
    });
});
