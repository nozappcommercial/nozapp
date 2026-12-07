import { describe, expect, it } from 'vitest';
import { buildShareModel, MAX_DRAWN_STEPS, shortTitle, stepsLabel } from './my-sphere';

describe('immagine "La mia sfera"', () => {
    it('pilastri al centro, tappe in ordine, "Sei qui" sull\'ultima', () => {
        const m = buildShareModel({ pillars: ['Parasite', 'GoodFellas'], steps: ['The Menu', 'The Lighthouse', 'Joker'] }, 500);
        expect(m.pillars).toEqual(['Parasite', 'GoodFellas']);
        expect(m.here).toBe('Joker');
        expect(m.totalSteps).toBe(3);
        expect(m.points.filter(p => p.kind === 'pillar')).toHaveLength(2);
        expect(m.points.at(-1)).toMatchObject({ title: 'Joker', kind: 'here' });
        expect(m.path).toEqual([0, 2, 3, 4]);
        // Tutti i punti dentro il disegno
        expect(m.points.every(p => p.x >= 0 && p.x <= 500 && p.y >= 0 && p.y <= 500)).toBe(true);
    });

    it('elenca le ultime 5 tappe con il loro numero e disegna al massimo le più recenti', () => {
        const steps = Array.from({ length: 20 }, (_, i) => `Film ${i + 1}`);
        const m = buildShareModel({ pillars: ['A'], steps });
        expect(m.recent.map(r => r.n)).toEqual([16, 17, 18, 19, 20]);
        expect(m.points.filter(p => p.kind !== 'pillar')).toHaveLength(MAX_DRAWN_STEPS);
        expect(m.here).toBe('Film 20');
    });

    it('senza tappe: "Sei qui" è il primo pilastro e non c\'è linea', () => {
        const m = buildShareModel({ pillars: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], steps: [] });
        expect(m.pillars).toHaveLength(6);
        expect(m.here).toBe('A');
        expect(m.path).toEqual([]);
    });

    it('testi', () => {
        expect(stepsLabel(0)).toBe('appena partito');
        expect(stepsLabel(1)).toBe('1 tappa');
        expect(stepsLabel(12)).toBe('12 tappe');
        expect(shortTitle('The Lord of the Rings: The Fellowship of the Ring', 20)).toBe('The Lord of the Rin…');
    });
});
