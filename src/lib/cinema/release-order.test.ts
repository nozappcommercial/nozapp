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
