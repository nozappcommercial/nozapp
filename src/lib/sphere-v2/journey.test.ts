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

import { selectShell1, selectShell2, type GraphEdgeRow } from '../graph/personalized';

describe('percorso con i gusci scelti dal server (Fase 3)', () => {
    it('le tappe restano nella sfera e un "Mi piace" del guscio 2 porta nuove prossime tappe', () => {
        // Pilastro 1; guscio 1: 10, 11; 20 nel guscio 2 (piaciuto), 30 collegato solo a 20
        const rows: GraphEdgeRow[] = [
            { from_film_id: 1, to_film_id: 10, type: 'thematic', weight: 1 },
            { from_film_id: 1, to_film_id: 11, type: 'thematic', weight: 0.5 },
            { from_film_id: 10, to_film_id: 20, type: 'thematic', weight: 1 },
            { from_film_id: 20, to_film_id: 30, type: 'stylistic', weight: 1 },
        ];
        const input = { pillars: [1], liked: new Set([20]), ignored: new Set<number>(), visited: new Set([10, 20]) };
        const s1 = selectShell1(input, rows);
        const s2 = selectShell2(input, s1, rows, 10);
        expect(s1).toEqual([10, 11]);
        expect(s2).toEqual([20, 30]);

        const ids = [1, ...s1, ...s2];
        const shellOf = new Map<number, number>([[1, 0], ...s1.map(id => [id, 1] as [number, number]), ...s2.map(id => [id, 2] as [number, number])]);
        const idx = new Map(ids.map((id, i) => [id, i]));
        const j = computeJourney(
            ids.map(id => ({ shell: shellOf.get(id)!, interaction: id === 10 ? 'seen' : id === 20 ? 'liked' : null, interactionAt: id === 10 ? 1 : id === 20 ? 2 : null })),
            rows.map(r => ({ from: idx.get(r.from_film_id)!, to: idx.get(r.to_film_id)!, weight: r.weight ?? 1 })),
        );
        expect(j.steps.map(i => ids[i])).toEqual([10, 20]);
        expect(ids[j.current!]).toBe(20);
        expect(j.next.map(i => ids[i])).toEqual([30]);
    });
});
