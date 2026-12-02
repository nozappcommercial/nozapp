import { describe, expect, it } from 'vitest';
import { computeJourney, type JourneyNode } from './journey';

// 0 = pilastro (Spider-Verse), 1..4 = Affinità, 5 = Scoperta
const nodes = (over: Partial<Record<number, Partial<JourneyNode>>> = {}): JourneyNode[] =>
    [0, 1, 1, 1, 1, 2].map((shell, i) => ({ shell, interaction: null, ...over[i] }));
const edges = [
    { from: 0, to: 1, weight: 1.5 },
    { from: 0, to: 2, weight: 0.8 },
    { from: 0, to: 3, weight: 1.2 },
    { from: 1, to: 5, weight: 1.4 },
    { from: 3, to: 4, weight: 1 },
];

describe('computeJourney', () => {
    it('senza film visti si parte dal pilastro e si suggeriscono i collegati più forti', () => {
        const j = computeJourney(nodes(), edges);
        expect(j.current).toBe(0);
        expect(j.steps).toEqual([]);
        expect(j.next).toEqual([1, 3, 2]);
    });

    it('segnare un film come visto lo rende tappa, illumina il tratto e sposta "Sei qui"', () => {
        const j = computeJourney(nodes({ 1: { interaction: 'seen', interactionAt: 10 } }), edges);
        expect(j.steps).toEqual([1]);
        expect(j.stepOf.get(1)).toBe(1);
        expect(j.segments).toEqual([{ from: 0, to: 1, step: 1 }]);
        expect(j.current).toBe(1);
        expect(j.next).toEqual([5]);
    });

    it('le tappe seguono l\'ordine di tempo e partono dalla tappa precedente collegata', () => {
        const j = computeJourney(nodes({
            3: { interaction: 'liked', interactionAt: 5 },
            4: { interaction: 'seen', interactionAt: 9 },
        }), edges);
        expect(j.steps).toEqual([3, 4]);
        expect(j.segments).toEqual([{ from: 0, to: 3, step: 1 }, { from: 3, to: 4, step: 2 }]);
        expect(j.current).toBe(4);
    });

    it('illumina tutti i collegamenti tra film percorsi, non solo un filo', () => {
        // 1 e 3 visti, entrambi collegati al pilastro; 3 visto dopo 1
        const j = computeJourney(nodes({
            1: { interaction: 'seen', interactionAt: 1 },
            3: { interaction: 'seen', interactionAt: 2 },
            4: { interaction: 'seen', interactionAt: 3 },
        }), [...edges, { from: 1, to: 3, weight: 1 }]);
        expect(j.segments).toEqual([
            { from: 0, to: 1, step: 1 },
            { from: 0, to: 3, step: 2 },
            { from: 1, to: 3, step: 2 },
            { from: 3, to: 4, step: 3 },
        ]);
    });

    it('in un vicolo cieco riparte dalle tappe precedenti; i film ignorati non sono suggeriti', () => {
        const j = computeJourney(nodes({
            3: { interaction: 'seen', interactionAt: 1 },
            4: { interaction: 'seen', interactionAt: 2 },
            1: { interaction: 'ignored' },
        }), edges);
        expect(j.current).toBe(4);
        expect(j.next).toEqual([2]);
    });

    it('un film visto senza collegamenti con il percorso è un nuovo ramo, senza tratto', () => {
        const j = computeJourney(nodes({ 5: { interaction: 'seen', interactionAt: 1 } }), edges);
        expect(j.steps).toEqual([5]);
        expect(j.segments).toEqual([]);
    });
});
