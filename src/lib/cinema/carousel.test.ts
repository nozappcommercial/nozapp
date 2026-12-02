import { describe, it, expect } from 'vitest';
import { buildCarouselMovies, type NowPlayingForCarousel } from './carousel';

const tmdb = (id: number, title: string, extra: Partial<NowPlayingForCarousel> = {}): NowPlayingForCarousel => ({
    tmdbId: id, title, originalTitle: title, year: 2026, posterUrl: `https://image.tmdb.org/t/p/w342/${id}.jpg`, catalog: null, ...extra,
});

describe('buildCarouselMovies', () => {
    it('mette prima la redazione e poi i film TMDB', () => {
        const res = buildCarouselMovies(
            [{ id: 'u1', title: 'Scelto', director: 'Regista', year: 2026, themes: ['a', 'b', 'c', 'd'] }],
            [tmdb(1, 'Primo'), tmdb(2, 'Secondo', { catalog: { themes: ['memoria'] } })],
        );
        expect(res.map(m => m.id)).toEqual(['u1', 'tmdb-1', 'tmdb-2']);
        expect(res[0].themes).toEqual(['a', 'b', 'c']);
        expect(res[2]).toMatchObject({ inSphere: true, themes: ['memoria'] });
        expect(res[1].inSphere).toBe(false);
    });

    it('senza film della redazione mostra solo TMDB', () => {
        expect(buildCarouselMovies([], [tmdb(1, 'Primo')]).map(m => m.id)).toEqual(['tmdb-1']);
    });

    it('salta i doppioni (anche per titolo originale) e i film senza locandina', () => {
        const res = buildCarouselMovies(
            [{ id: 'u1', title: 'Past Lives', director: 'Song', year: 2023, themes: [] }],
            [
                tmdb(1, 'Vite passate', { originalTitle: 'Past Lives' }),
                tmdb(2, 'Senza poster', { posterUrl: null }),
                tmdb(3, 'Ok'),
                tmdb(4, 'OK'),
            ],
        );
        expect(res.map(m => m.id)).toEqual(['u1', 'tmdb-3']);
    });

    it('rispetta il massimo', () => {
        const many = Array.from({ length: 30 }, (_, i) => tmdb(i, `Film ${i}`));
        expect(buildCarouselMovies([], many, 5)).toHaveLength(5);
    });
});
