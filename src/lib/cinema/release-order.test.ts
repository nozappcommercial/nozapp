import { describe, it, expect } from 'vitest';
import { sortByReleaseDesc } from './release-order';

describe('sortByReleaseDesc', () => {
    it('mette prima le uscite più recenti e in fondo i film senza data', () => {
        const movies = [
            { id: 1, releaseDate: '2026-10-30' },
            { id: 2, releaseDate: null },
            { id: 3, releaseDate: '2026-11-27' },
            { id: 4, releaseDate: '2026-11-06' },
        ];
        expect(sortByReleaseDesc(movies).map(m => m.id)).toEqual([3, 4, 1, 2]);
    });
});

import { releasedRange, splitByRelease, todayInRome } from './release-order';

describe('film in sala e in uscita', () => {
    const movies = [
        { id: 1, releaseDate: '2026-12-09' }, // dopodomani
        { id: 2, releaseDate: '2026-12-04' }, // oggi
        { id: 3, releaseDate: '2026-12-03' }, // ieri
        { id: 4, releaseDate: null },
        { id: 5, releaseDate: '2026-12-05' }, // domani
        { id: 6, releaseDate: '1975-10-01' }, // riedizione
    ];

    it('un film esce oggi o nel passato è in sala; quelli futuri sono in uscita, dal più vicino', () => {
        const { released, upcoming } = splitByRelease(movies, '2026-12-04');
        expect(released.map(m => m.id)).toEqual([2, 3, 4, 6]);
        expect(upcoming.map(m => m.id)).toEqual([5, 1]);
    });

    it('usa la data italiana: alle 23:30 UTC del 4 dicembre a Roma è già il 5', () => {
        expect(todayInRome(new Date('2026-12-04T23:30:00Z'))).toBe('2026-12-05');
        expect(todayInRome(new Date('2026-12-04T22:59:00Z'))).toBe('2026-12-04');
        // ora legale: 30 giugno 22:30 UTC = 1 luglio 00:30 a Roma
        expect(todayInRome(new Date('2026-06-30T22:30:00Z'))).toBe('2026-07-01');
        const { upcoming } = splitByRelease(movies, todayInRome(new Date('2026-12-04T23:30:00Z')));
        expect(upcoming.map(m => m.id)).toEqual([1]);
    });

    it('il periodo delle uscite riguarda solo i film in sala e ignora le riedizioni', () => {
        const { released } = splitByRelease(movies, '2026-12-04');
        expect(releasedRange(released, '2026-11-20')).toEqual({ from: '2026-11-20', to: '2026-12-04' });
        expect(releasedRange(released, null)).toEqual({ from: '1975-10-01', to: '2026-12-04' });
        expect(releasedRange([], '2026-11-20')).toBeNull();
    });
});
