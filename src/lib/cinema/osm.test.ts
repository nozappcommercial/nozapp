import { describe, it, expect } from 'vitest';
import { elementToCinema, normalizeWebsite, parseOverpassCinemas, type OverpassElement } from './osm';

describe('normalizeWebsite', () => {
    it('aggiunge https ai domini senza schema e tiene il primo di più valori', () => {
        expect(normalizeWebsite('www.cinema.it')).toBe('https://www.cinema.it/');
        expect(normalizeWebsite('https://a.it/orari;https://b.it')).toBe('https://a.it/orari');
    });
    it('scarta valori che non sono URL web', () => {
        expect(normalizeWebsite('javascript:alert(1)')).toBeNull();
        expect(normalizeWebsite('ftp://a.it')).toBeNull();
        expect(normalizeWebsite('  ')).toBeNull();
        expect(normalizeWebsite(undefined)).toBeNull();
    });
});

describe('elementToCinema', () => {
    it('converte un nodo con indirizzo, città, schermi e sito', () => {
        const el: OverpassElement = {
            type: 'node', id: 1, lat: 45.1, lon: 9.2,
            tags: {
                amenity: 'cinema', name: 'Cinema Odeon', 'addr:street': 'Via Roma', 'addr:housenumber': '3',
                'addr:city': 'Milano', 'addr:province': 'MI', 'addr:postcode': '20121', screen: '5',
                'contact:website': 'odeon.it',
            },
        };
        expect(elementToCinema(el)).toEqual({
            id: 'node/1', name: 'Cinema Odeon', lat: 45.1, lng: 9.2, address: 'Via Roma, 3', city: 'Milano',
            province: 'MI', postcode: '20121', website: 'https://odeon.it/', screens: 5,
        });
    });
    it('unisce più numeri civici separati da ";"', () => {
        const el: OverpassElement = {
            type: 'node', id: 6, lat: 1, lon: 1,
            tags: { name: 'Centrale', 'addr:street': 'Via Torino', 'addr:housenumber': '30;32' },
        };
        expect(elementToCinema(el)?.address).toBe('Via Torino, 30-32');
    });
    it('usa il centro per aree e relazioni', () => {
        const el: OverpassElement = { type: 'way', id: 2, center: { lat: 41.9, lon: 12.5 }, tags: { name: 'Multisala' } };
        expect(elementToCinema(el)).toMatchObject({ id: 'way/2', lat: 41.9, lng: 12.5, screens: null });
    });
    it('scarta sale senza nome, senza coordinate o dismesse', () => {
        expect(elementToCinema({ type: 'node', id: 3, lat: 1, lon: 1, tags: {} })).toBeNull();
        expect(elementToCinema({ type: 'way', id: 4, tags: { name: 'X' } })).toBeNull();
        expect(elementToCinema({ type: 'node', id: 5, lat: 1, lon: 1, tags: { name: 'X', 'disused:amenity': 'cinema' } })).toBeNull();
    });
});

describe('parseOverpassCinemas', () => {
    it('elimina i doppioni vicini con lo stesso nome tenendo la versione più completa', () => {
        const elements: OverpassElement[] = [
            { type: 'node', id: 10, lat: 45.0, lon: 9.0, tags: { name: 'Cinema Lux' } },
            { type: 'way', id: 11, center: { lat: 45.0005, lon: 9.0005 }, tags: { name: 'CINEMA LUX', 'addr:city': 'Pavia' } },
            // stesso nome ma in un'altra città: non è un doppione
            { type: 'node', id: 12, lat: 41.0, lon: 14.0, tags: { name: 'Cinema Lux' } },
        ];
        const res = parseOverpassCinemas(elements);
        expect(res.map(c => c.id)).toEqual(['node/12', 'way/11']);
        expect(res.find(c => c.id === 'way/11')?.city).toBe('Pavia');
    });
});
