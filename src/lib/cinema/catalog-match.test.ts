import { describe, it, expect } from 'vitest';
import { candidateYears, matchCatalog, normalizeTitle } from './catalog-match';

describe('normalizeTitle', () => {
    it('ignora maiuscole, accenti e punteggiatura', () => {
        expect(normalizeTitle('Perché no?!')).toBe('perche no');
        expect(normalizeTitle('  Mission: Impossible – Dead Reckoning ')).toBe('mission impossible dead reckoning');
        expect(normalizeTitle('Tom & Jerry')).toBe('tom and jerry');
    });
});

describe('matchCatalog', () => {
    const films = [
        { id: 1, title: 'Past Lives', year: 2023 },
        { id: 2, title: 'Dune', year: 1984 },
        { id: 3, title: 'Dune', year: 2021 },
        { id: 4, title: 'Senza anno', year: null },
    ];

    it('trova il film per titolo originale e anno con tolleranza di un anno', () => {
        const res = matchCatalog([{ tmdbId: 10, title: 'Past Lives', originalTitle: 'Past Lives', year: 2024 }], films);
        expect(res.get(10)?.id).toBe(1);
    });

    it('distingue gli omonimi per anno', () => {
        const res = matchCatalog([{ tmdbId: 11, title: 'Dune', originalTitle: 'Dune', year: 2021 }], films);
        expect(res.get(11)?.id).toBe(3);
    });

    it('usa anche il titolo italiano', () => {
        const res = matchCatalog(
            [{ tmdbId: 12, title: 'Past Lives', originalTitle: '패스트 라이브즈', year: 2023 }],
            films,
        );
        expect(res.get(12)?.id).toBe(1);
    });

    it('non collega senza anno o con anni troppo distanti', () => {
        const res = matchCatalog([
            { tmdbId: 13, title: 'Senza anno', originalTitle: 'Senza anno', year: 2024 },
            { tmdbId: 14, title: 'Dune', originalTitle: 'Dune', year: 2000 },
            { tmdbId: 15, title: 'Past Lives', originalTitle: 'Past Lives', year: null },
        ], films);
        expect(res.size).toBe(0);
    });
});

describe('candidateYears', () => {
    it('restituisce gli anni ± 1 senza doppioni', () => {
        expect(candidateYears([
            { tmdbId: 1, title: 'a', originalTitle: 'a', year: 2025 },
            { tmdbId: 2, title: 'b', originalTitle: 'b', year: 2026 },
            { tmdbId: 3, title: 'c', originalTitle: 'c', year: null },
        ])).toEqual([2024, 2025, 2026, 2027]);
    });
});
