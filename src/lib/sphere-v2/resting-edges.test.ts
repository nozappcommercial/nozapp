import { describe, expect, it } from 'vitest';
import { selectRestingEdges, type RestingEdge, type RestingNode } from './resting-edges';

const e = (from: number, to: number, weight = 1, type = 'thematic'): RestingEdge => ({ from, to, weight, type });

describe('selectRestingEdges', () => {
    it('ogni film tiene il collegamento più forte verso un guscio più interno, anche oltre il limite', () => {
        // 0 pilastro, 1-2 guscio 1, 3 guscio 2
        const nodes: RestingNode[] = [{ shell: 0 }, { shell: 1 }, { shell: 1 }, { shell: 2 }];
        const edges = [
            e(1, 2, 1.5),             // 0: guscio 1 ↔ guscio 1, il più forte
            e(0, 1, 0.6),             // 1: 1 → pilastro
            e(0, 2, 0.5),             // 2: 2 → pilastro
            e(2, 3, 0.7),             // 3: 3 → guscio 1 (debole)
            e(1, 3, 0.9),             // 4: 3 → guscio 1 (più forte)
        ];
        const r = selectRestingEdges(nodes, edges, 1);
        expect([...r].sort()).toEqual([1, 2, 4]);
    });

    it('senza collegamenti verso l\'interno usa lo stesso guscio, poi l\'esterno', () => {
        const nodes: RestingNode[] = [{ shell: 0 }, { shell: 1 }, { shell: 1 }, { shell: 2 }];
        const edges = [e(1, 2, 1), e(2, 3, 1.2), e(0, 1, 0.5)];
        // 1 → pilastro (2); 2 → stesso guscio (0); 3 → guscio 1 (1)
        expect([...selectRestingEdges(nodes, edges, 0)].sort()).toEqual([0, 1, 2]);
    });

    it('riempie fino al limite dal più forte; a parità di peso vince il tipo', () => {
        const nodes: RestingNode[] = [{ shell: 0 }, { shell: 0 }, { shell: 0 }, { shell: 0 }];
        const edges = [e(0, 1, 1, 'contrast'), e(1, 2, 1, 'thematic'), e(2, 3, 1.4), e(0, 3, 0.5)];
        expect([...selectRestingEdges(nodes, edges, 2)].sort()).toEqual([1, 2]);
        expect(selectRestingEdges(nodes, edges, 10).size).toBe(4);
    });

    it('ignora archi non validi (stesso nodo o nodo inesistente)', () => {
        const nodes: RestingNode[] = [{ shell: 0 }, { shell: 1 }];
        expect([...selectRestingEdges(nodes, [e(0, 0), e(0, 5), e(0, 1)], 10)]).toEqual([2]);
    });
});
