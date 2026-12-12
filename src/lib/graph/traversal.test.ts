import { expect, describe, it } from 'vitest';
import { strongestPath, TWO_HOP_FACTOR, type PathEdge } from './traversal';

describe('strongestPath ("Perché questo film?")', () => {
    const e = (from: number, to: number, weight = 1, type = 'thematic', label = ''): PathEdge => ({ from, to, weight, type, label });
    const pillars = new Map([[0, 1], [1, 1]]);

    it('preferisce il collegamento diretto più forte da un pilastro', () => {
        const p = strongestPath([e(0, 5, 0.8), e(1, 5, 1.2), e(0, 9, 1.5), e(9, 5, 1.5)], pillars, 5)!;
        expect(p.nodes).toEqual([1, 5]);
        expect(p.score).toBeCloseTo(1.2);
    });

    it('usa due passaggi quando non c\'è un collegamento diretto, scegliendo il più forte', () => {
        const p = strongestPath([e(0, 3, 0.5), e(3, 7, 0.5), e(1, 4, 1.4), e(4, 7, 1.2)], pillars, 7)!;
        expect(p.nodes).toEqual([1, 4, 7]);
        expect(p.edges.map(x => [x.from, x.to])).toEqual([[1, 4], [4, 7]]);
        expect(p.score).toBeCloseTo(1.3 * TWO_HOP_FACTOR);
    });

    it('un "Mi piace" vale meno di un pilastro', () => {
        const sources = new Map([[0, 1], [6, 0.6]]);
        const p = strongestPath([e(0, 8, 1), e(6, 8, 1.5)], sources, 8)!;
        expect(p.source).toBe(0); // 1 × 1 > 1.5 × 0.6
    });

    it('non attraversa i film bloccati, non supera 2 passaggi, niente percorso per i pilastri', () => {
        const edges = [e(0, 2), e(2, 3), e(3, 4)];
        expect(strongestPath(edges, pillars, 3, { blocked: new Set([2]) })).toBeNull();
        expect(strongestPath(edges, pillars, 4)).toBeNull();
        expect(strongestPath(edges, pillars, 0)).toBeNull();
        expect(strongestPath(edges, pillars, 3, { maxHops: 1 })).toBeNull();
    });

    it('a parità di punteggio vince il tipo più forte; tra due film conta l\'arco più forte', () => {
        const p = strongestPath([e(0, 5, 1, 'contrast'), e(1, 5, 1, 'thematic')], pillars, 5)!;
        expect(p.source).toBe(1);
        const q = strongestPath([e(0, 5, 0.5, 'thematic', 'debole'), e(5, 0, 1.4, 'stylistic', 'forte')], new Map([[0, 1]]), 5)!;
        expect(q.edges[0].label).toBe('forte');
    });
});
