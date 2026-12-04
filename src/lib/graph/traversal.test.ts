import { test, it, expect, describe } from 'vitest';
import { buildNavContext, connectedTo, edgesOf, neighbors, FilmNode, FilmEdge } from './traversal';

describe('Graph Traversal Module', () => {
    const mockFilms: FilmNode[] = [
        { id: 0, title: 'Film A (Pillar)', shell: 0, year: 2000, dir: 'Dir A', tags: [] },
        { id: 1, title: 'Film B (Pillar)', shell: 0, year: 2001, dir: 'Dir B', tags: [] },
        { id: 2, title: 'Film C (Shell 1)', shell: 1, year: 2002, dir: 'Dir C', tags: [] },
        { id: 3, title: 'Film D (Shell 1)', shell: 1, year: 2003, dir: 'Dir D', tags: [] },
        { id: 4, title: 'Film E (Shell 2)', shell: 2, year: 2004, dir: 'Dir E', tags: [] },
    ];

    const mockEdges: FilmEdge[] = [
        { from: 0, to: 2, type: 'thematic', label: 'E1' }, // A <-> C
        { from: 1, to: 3, type: 'stylistic', label: 'E2' }, // B <-> D
        { from: 2, to: 3, type: 'contrast', label: 'E3' }, // C <-> D (lateral)
        { from: 2, to: 4, type: 'thematic', label: 'E4' }, // C <-> E
    ];

    test('connectedTo returns all neighbors', () => {
        const connectedC = connectedTo(2, mockEdges);
        expect(connectedC.has(0)).toBe(true);
        expect(connectedC.has(3)).toBe(true);
        expect(connectedC.has(4)).toBe(true);
        expect(connectedC.has(1)).toBe(false);
    });

    test('edgesOf returns all connected edge indices', () => {
        const edgeIndices = edgesOf(2, mockEdges);
        expect(edgeIndices).toEqual([0, 2, 3]);
    });

    test('neighbors with specified shell filters correctly', () => {
        // Neighbors of C (2) on Shell 1
        const nShell1 = neighbors(2, [1], mockFilms, mockEdges);
        expect(nShell1).toEqual([3]);

        // Neighbors of C (2) on Shell 2
        const nShell2 = neighbors(2, [2], mockFilms, mockEdges);
        expect(nShell2).toEqual([4]);

        // Neighbors of C (2) on any shell
        const nAny = neighbors(2, null, mockFilms, mockEdges);
        expect(nAny.sort()).toEqual([0, 3, 4]);
    });

    test('buildNavContext constructs correct state for Pillar node', () => {
        const ctx = buildNavContext(0, null, null, 0, [], mockFilms, mockEdges);
        
        expect(ctx.current).toBe(0);
        expect(ctx.parent).toBe(null);
        // Siblings should be all Shell 0 nodes + any lateral connections
        expect(ctx.siblings).toEqual([0, 1]); // Node 0 and Node 1 are both Shell 0
        expect(ctx.children).toEqual([2]); // Connected to Node 2 (Shell 1)
        expect(ctx.visible.has(0)).toBe(true);
        expect(ctx.visible.has(1)).toBe(true);
        expect(ctx.visible.has(2)).toBe(true);
    });

    test('buildNavContext constructs correct state for Shell 1 node', () => {
        // Navigating from Pillar A (0) to Shell 1 C (2)
        const parent = 0;
        const previousSiblings = [0, 1];
        const ctx = buildNavContext(2, parent, [2, 3], 0, [{parent: null, siblings: previousSiblings, siblingIndex: 0}], mockFilms, mockEdges);
        
        expect(ctx.current).toBe(2);
        expect(ctx.parent).toBe(0);
        expect(ctx.siblings).toEqual([2, 3]);
        expect(ctx.children).toEqual([4]);
        
        // Visibility should include current, parent, siblings, children, and all direct neighbors
        expect(ctx.visible.has(2)).toBe(true); // Current
        expect(ctx.visible.has(0)).toBe(true); // Parent
        expect(ctx.visible.has(3)).toBe(true); // Sibling
        expect(ctx.visible.has(4)).toBe(true); // Child
    });
});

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
