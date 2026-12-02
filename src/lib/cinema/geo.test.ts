import { describe, it, expect } from 'vitest';
import {
    haversineKm, roundCoord, isValidLatLng, cinemasWithin, findNearby, recommendCinema,
    formatDistance, type DirectoryCinema,
} from './geo';

const cinema = (id: string, lat: number, lng: number, extra: Partial<DirectoryCinema> = {}): DirectoryCinema => ({
    id, name: id, lat, lng, address: null, city: null, province: null, website: null, screens: null, ...extra,
});

// Piazza del Duomo (Milano) e Piazza Navona (Roma)
const DUOMO = { lat: 45.4642, lng: 9.19 };
const NAVONA = { lat: 41.8992, lng: 12.4731 };

describe('haversineKm', () => {
    it('misura la distanza Milano–Roma (~477 km in linea d’aria)', () => {
        expect(haversineKm(DUOMO, NAVONA)).toBeGreaterThan(470);
        expect(haversineKm(DUOMO, NAVONA)).toBeLessThan(485);
    });
    it('è zero sullo stesso punto', () => {
        expect(haversineKm(DUOMO, DUOMO)).toBe(0);
    });
});

describe('roundCoord / isValidLatLng', () => {
    it('arrotonda a 2 decimali (~1 km)', () => {
        expect(roundCoord(45.464213)).toBe(45.46);
        expect(roundCoord(9.18951)).toBe(9.19);
    });
    it('rifiuta coordinate fuori scala o non numeriche', () => {
        expect(isValidLatLng({ lat: 45, lng: 9 })).toBe(true);
        expect(isValidLatLng({ lat: 91, lng: 9 })).toBe(false);
        expect(isValidLatLng({ lat: NaN, lng: 9 })).toBe(false);
        expect(isValidLatLng(null)).toBe(false);
    });
});

describe('cinemasWithin / findNearby', () => {
    const near = cinema('vicino', 45.47, 9.19);       // < 1 km dal Duomo
    const mid = cinema('medio', 45.55, 9.19);         // ~9,5 km
    const far = cinema('lontano', 45.8, 9.19);        // ~37 km
    const rome = cinema('roma', NAVONA.lat, NAVONA.lng);
    const all = [far, rome, mid, near];

    it('filtra per raggio e ordina dalla più vicina', () => {
        const res = cinemasWithin(all, DUOMO, 15);
        expect(res.map(r => r.cinema.id)).toEqual(['vicino', 'medio']);
    });

    it('allarga il raggio se quello scelto è vuoto', () => {
        const res = findNearby([far, rome], DUOMO, 5);
        expect(res.widened).toBe(true);
        expect(res.radiusKm).toBe(50);
        expect(res.results.map(r => r.cinema.id)).toEqual(['lontano']);
    });

    it('non allarga se il raggio scelto ha risultati', () => {
        const res = findNearby(all, DUOMO, 5);
        expect(res.widened).toBe(false);
        expect(res.radiusKm).toBe(5);
    });

    it('restituisce vuoto oltre il raggio massimo', () => {
        const res = findNearby([rome], DUOMO, 15);
        expect(res.results).toEqual([]);
        expect(res.radiusKm).toBe(50);
    });
});

describe('recommendCinema', () => {
    it('preferisce una sala con sito web se è poco più lontana', () => {
        const nearby = [
            { cinema: cinema('senza-sito', 0, 0), distanceKm: 1 },
            { cinema: cinema('con-sito', 0, 0, { website: 'https://a.it/' }), distanceKm: 2.5 },
        ];
        expect(recommendCinema(nearby)?.cinema.id).toBe('con-sito');
    });
    it('altrimenti consiglia la più vicina', () => {
        const nearby = [
            { cinema: cinema('senza-sito', 0, 0), distanceKm: 1 },
            { cinema: cinema('con-sito', 0, 0, { website: 'https://a.it/' }), distanceKm: 8 },
        ];
        expect(recommendCinema(nearby)?.cinema.id).toBe('senza-sito');
        expect(recommendCinema([])).toBeNull();
    });
});

describe('formatDistance', () => {
    it('usa metri sotto il km e la virgola decimale', () => {
        expect(formatDistance(0.43)).toBe('400 m');
        expect(formatDistance(0.01)).toBe('100 m');
        expect(formatDistance(3.26)).toBe('3,3 km');
        expect(formatDistance(23.6)).toBe('24 km');
    });
});
