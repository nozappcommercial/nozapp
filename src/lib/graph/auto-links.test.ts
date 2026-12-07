import { describe, expect, it } from 'vitest';
import { pairKey, proposeLinks, type LinkFilm } from './auto-links';

const films: LinkFilm[] = [
    { id: 1, themes: ['heist', 'crime family', 'common'], genres: ['Crime', 'Drama'] },
    { id: 2, themes: ['heist', 'crime family', 'common'], genres: ['Crime'] },
    { id: 3, themes: ['space', 'aliens', 'common'], genres: ['Science Fiction'] },
    { id: 4, themes: ['space', 'aliens'], genres: ['Science Fiction', 'Adventure'] },
    { id: 5, themes: ['common'], genres: ['Drama'] },
    { id: 6, themes: ['lonely'], genres: ['Western'] },
];

describe('proposeLinks', () => {
    it('collega i film con temi rari in comune, con tipo, peso ed etichetta', () => {
        const links = proposeLinks(films);
        const heist = links.find(l => l.from === 1 && l.to === 2)!;
        expect(heist.type).toBe('thematic');
        expect(heist.sharedThemes[0]).not.toBe('common'); // i temi rari vengono prima
        expect(heist.label.startsWith('Temi in comune:')).toBe(true);
        expect(heist.weight).toBeGreaterThanOrEqual(0.5);
        expect(heist.weight).toBeLessThanOrEqual(1.5);
        expect(links.some(l => l.from === 3 && l.to === 4)).toBe(true);
    });

    it('non ripropone coppie già collegate e non crea archi verso sé stessi', () => {
        const links = proposeLinks(films, { existing: new Set([pairKey(2, 1)]) });
        expect(links.some(l => pairKey(l.from, l.to) === '1-2')).toBe(false);
        expect(links.every(l => l.from !== l.to)).toBe(true);
    });

    it('rispetta il numero massimo di collegamenti per film nella prima fase', () => {
        const many: LinkFilm[] = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, themes: ['x', 'y'], genres: ['Drama'] }));
        const links = proposeLinks(many, { perFilm: 3, minPerFilm: 0 });
        const deg = new Map<number, number>();
        links.forEach(l => { deg.set(l.from, (deg.get(l.from) || 0) + 1); deg.set(l.to, (deg.get(l.to) || 0) + 1); });
        expect(Math.max(...deg.values())).toBeLessThanOrEqual(3);
    });

    it('un film senza nulla in comune resta senza collegamenti', () => {
        expect(proposeLinks(films).some(l => l.from === 6 || l.to === 6)).toBe(false);
    });
});

import { autoLinkLabel, isAutoLinkLabel } from './auto-links';

describe('label dei collegamenti automatici', () => {
    it('usa i temi e i generi tradotti', () => {
        const tr = { translateTheme: (t: string) => (t === 'heist' ? 'colpo grosso' : t), translateGenre: (g: string) => (g === 'Crime' ? 'poliziesco' : g) };
        expect(autoLinkLabel('thematic', ['heist', 'common'], ['Crime'], tr)).toBe('Temi in comune: colpo grosso (+1)');
        expect(autoLinkLabel('stylistic', [], ['Crime', 'Drama'], tr)).toBe('Generi in comune: poliziesco, Drama');
        const links = proposeLinks(films, tr);
        expect(links.find(l => l.from === 1 && l.to === 2)!.label).toMatch(/colpo grosso|crime family/);
    });

    it('riconosce solo le label scritte dallo script', () => {
        expect(isAutoLinkLabel('Temi in comune: x')).toBe(true);
        expect(isAutoLinkLabel('Generi in comune: Drama')).toBe(true);
        expect(isAutoLinkLabel('Due sguardi sulla solitudine')).toBe(false);
        expect(isAutoLinkLabel(null)).toBe(false);
    });
});
