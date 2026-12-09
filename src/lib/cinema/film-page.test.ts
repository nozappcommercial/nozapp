import { describe, it, expect } from 'vitest';
import { filmHref, formatRuntime, parseFilmRouteId, pickSearchResult, toMovieDetails } from './film-page';

describe('parseFilmRouteId', () => {
    it('riconosce id TMDB e UUID della redazione', () => {
        expect(parseFilmRouteId('550')).toEqual({ kind: 'tmdb', tmdbId: 550 });
        expect(parseFilmRouteId('3F2504E0-4F89-41D3-9A0C-0305E82C3301')).toEqual({
            kind: 'pick',
            pickId: '3f2504e0-4f89-41d3-9a0c-0305e82c3301',
        });
    });

    it('rifiuta tutto il resto', () => {
        for (const raw of ['', '0', '012', '-1', '1.5', 'abc', '12345678901', 'tmdb-550', '../etc']) {
            expect(parseFilmRouteId(raw)).toBeNull();
        }
    });
});

describe('filmHref', () => {
    it('trasforma gli id del carosello in link', () => {
        expect(filmHref('tmdb-550')).toBe('/cinema/film/550');
        expect(filmHref('3f2504e0-4f89-41d3-9a0c-0305e82c3301')).toBe('/cinema/film/3f2504e0-4f89-41d3-9a0c-0305e82c3301');
    });
});

describe('toMovieDetails', () => {
    const raw = {
        id: 1,
        title: 'Vite passate',
        original_title: 'Past Lives',
        tagline: '  ',
        overview: ' Una storia. ',
        release_date: '2023-01-21',
        runtime: 106,
        genres: [{ name: 'Dramma' }],
        production_countries: [{ iso_3166_1: 'US', name: 'United States of America' }, { iso_3166_1: 'JP', name: 'Japan' }],
        credits: {
            cast: [
                { name: 'Teo Yoo', character: 'Hae Sung', order: 1 },
                { name: 'Greta Lee', character: 'Nora', order: 0 },
            ],
            crew: [
                { name: 'Celine Song', job: 'Director' },
                { name: 'Celine Song', job: 'Writer' },
            ],
        },
        videos: {
            results: [
                { key: 'teaser-it', site: 'YouTube', type: 'Teaser', iso_639_1: 'it' },
                { key: 'trailer-en', site: 'YouTube', type: 'Trailer', iso_639_1: 'en', official: true },
                { key: 'trailer-it', site: 'YouTube', type: 'Trailer', iso_639_1: 'it' },
                { key: 'vimeo', site: 'Vimeo', type: 'Trailer', iso_639_1: 'it' },
            ],
        },
        release_dates: {
            results: [
                { iso_3166_1: 'US', release_dates: [{ release_date: '2023-06-02T00:00:00.000Z', type: 3, certification: 'PG-13' }] },
                {
                    iso_3166_1: 'IT',
                    release_dates: [
                        { release_date: '2023-09-01T00:00:00.000Z', type: 1, certification: '' },
                        { release_date: '2023-10-12T00:00:00.000Z', type: 3, certification: 'T' },
                    ],
                },
            ],
        },
    };

    it('normalizza i dati per la pagina', () => {
        const d = toMovieDetails(raw);
        expect(d).toMatchObject({
            title: 'Vite passate',
            originalTitle: 'Past Lives',
            tagline: null,
            overview: 'Una storia.',
            year: 2023,
            releaseDate: '2023-10-12',
            releaseIsItalian: true,
            certification: 'T',
            directors: ['Celine Song'],
            genres: ['Dramma'],
            countries: ['Stati Uniti', 'Giappone'],
            trailerKey: 'trailer-it',
        });
        expect(d.cast.map(c => c.name)).toEqual(['Greta Lee', 'Teo Yoo']);
    });

    it('senza uscita italiana usa la data principale; titolo originale nascosto se uguale', () => {
        const d = toMovieDetails({ id: 2, title: 'Dune', original_title: 'Dune', release_date: '2021-09-15' });
        expect(d).toMatchObject({ originalTitle: null, releaseDate: '2021-09-15', releaseIsItalian: false, trailerKey: null, certification: null });
    });
});

describe('pickSearchResult', () => {
    const results = [
        { id: 1, title: 'Il gladiatore', original_title: 'Gladiator', release_date: '2000-05-01' },
        { id: 2, title: 'Il gladiatore II', original_title: 'Gladiator II', release_date: '2024-11-13' },
        { id: 3, title: 'Gladiatore', original_title: 'Gladiator', release_date: '1992-03-06' },
    ];

    it('sceglie il titolo uguale con l’anno più vicino (±1)', () => {
        expect(pickSearchResult(results, 'Il gladiatore II', 2025)).toBe(2);
        expect(pickSearchResult(results, 'Gladiator', 2000)).toBe(1);
        expect(pickSearchResult(results, 'Gladiator', 1992)).toBe(3);
    });

    it('nessuna scelta senza titolo uguale o con anno troppo lontano', () => {
        expect(pickSearchResult(results, 'Il gladiatore III', 2026)).toBeNull();
        expect(pickSearchResult(results, 'Gladiator', 2010)).toBeNull();
    });
});

describe('formatRuntime', () => {
    it('ore e minuti', () => {
        expect(formatRuntime(112)).toBe('1 h 52 min');
        expect(formatRuntime(120)).toBe('2 h');
        expect(formatRuntime(45)).toBe('45 min');
        expect(formatRuntime(null)).toBeNull();
    });
});
