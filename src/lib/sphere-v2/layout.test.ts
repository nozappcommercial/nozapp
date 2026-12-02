import { describe, expect, it } from 'vitest';
import { angleBetween, computeSphereLayout, focusLayout, jaccard } from './layout';
import { computeRelevance, nodeSize } from './relevance';
import { generateMockGraph } from './mock';

function clusteredGraph() {
    // 4 pilastri, ognuno con 6 film di Affinità collegati solo a lui
    const nodes: { id: number; shell: number; tags: string[] }[] = [];
    const edges: { from: number; to: number; type: string; weight?: number }[] = [];
    for (let p = 0; p < 4; p++) nodes.push({ id: p + 1, shell: 0, tags: [] });
    for (let p = 0; p < 4; p++) {
        for (let k = 0; k < 6; k++) {
            const idx = nodes.length;
            nodes.push({ id: 100 + idx, shell: 1, tags: [] });
            edges.push({ from: p, to: idx, type: 'thematic', weight: 1 });
        }
    }
    return { nodes, edges };
}

describe('computeSphereLayout', () => {
    it('restituisce direzioni unitarie', () => {
        const { nodes, edges } = clusteredGraph();
        const dirs = computeSphereLayout(nodes, edges);
        for (let i = 0; i < nodes.length; i++) {
            const l = Math.hypot(dirs[i * 3], dirs[i * 3 + 1], dirs[i * 3 + 2]);
            expect(l).toBeCloseTo(1, 4);
        }
    });

    it('è deterministico', () => {
        const { nodes, edges } = clusteredGraph();
        expect(Array.from(computeSphereLayout(nodes, edges))).toEqual(Array.from(computeSphereLayout(nodes, edges)));
    });

    it('avvicina i film collegati e allontana i cluster', () => {
        const { nodes, edges } = clusteredGraph();
        const dirs = computeSphereLayout(nodes, edges);
        const linked = edges.map(e => angleBetween(dirs, e.from, e.to));
        const meanLinked = linked.reduce((a, b) => a + b, 0) / linked.length;
        // Coppie di Affinità che appartengono a pilastri diversi
        const cross: number[] = [];
        for (let a = 4; a < nodes.length; a++) {
            for (let b = a + 1; b < nodes.length; b++) {
                if (Math.floor((a - 4) / 6) !== Math.floor((b - 4) / 6)) cross.push(angleBetween(dirs, a, b));
            }
        }
        const meanCross = cross.reduce((x, y) => x + y, 0) / cross.length;
        expect(meanLinked).toBeLessThan(meanCross * 0.5);
    });

    it('con partenza a caldo sposta poco i nodi', () => {
        const { nodes, edges } = clusteredGraph();
        const first = computeSphereLayout(nodes, edges);
        const previous = new Map<number, [number, number, number]>();
        nodes.forEach((n, i) => previous.set(n.id, [first[i * 3], first[i * 3 + 1], first[i * 3 + 2]]));
        const second = computeSphereLayout(nodes, edges, { previous });
        let total = 0;
        nodes.forEach((_, i) => {
            const dot = first[i * 3] * second[i * 3] + first[i * 3 + 1] * second[i * 3 + 1] + first[i * 3 + 2] * second[i * 3 + 2];
            total += Math.acos(Math.min(1, Math.max(-1, dot)));
        });
        expect(total / nodes.length).toBeLessThan(0.15);
    });

    it('regge 300 nodi in tempi ragionevoli', () => {
        const { nodes, edges } = generateMockGraph(300);
        const t0 = performance.now();
        const dirs = computeSphereLayout(nodes, edges);
        const ms = performance.now() - t0;
        expect(dirs.length).toBe(900);
        expect(ms).toBeLessThan(2000);
    });
});

describe('focusLayout', () => {
    it('avvicina i correlati al nodo selezionato e lascia fermi gli altri', () => {
        const { nodes, edges } = clusteredGraph();
        const dirs = computeSphereLayout(nodes, edges);
        const focused = focusLayout(dirs, 0, [4, 5, 6]);
        [4, 5, 6].forEach(i => {
            expect(angleBetween(focused, 0, i)).toBeLessThanOrEqual(angleBetween(dirs, 0, i) + 1e-6);
        });
        expect(Array.from(focused.slice(10 * 3, 10 * 3 + 3))).toEqual(Array.from(dirs.slice(10 * 3, 10 * 3 + 3)));
    });
});

describe('jaccard', () => {
    it('misura la sovrapposizione dei tag ignorando maiuscole', () => {
        expect(jaccard(['Memoria', 'lutto'], ['memoria', 'famiglia'])).toBeCloseTo(1 / 3);
        expect(jaccard([], ['a'])).toBe(0);
    });
});

describe('computeRelevance', () => {
    it('dà più peso ai pilastri e meno ai film ignorati', () => {
        const r = computeRelevance(
            [{ shell: 0 }, { shell: 1 }, { shell: 2 }, { shell: 1, interaction: 'ignored' }],
            [{ from: 0, to: 1 }, { from: 1, to: 2 }]
        );
        expect(r[0]).toBeGreaterThan(r[1]);
        expect(r[1]).toBeGreaterThan(r[2]);
        expect(r[3]).toBeLessThan(r[1]);
        expect(nodeSize(1)).toBeGreaterThan(nodeSize(0));
    });
});

import { separateDirections } from './layout';

describe('separateDirections', () => {
    it('allontana i nodi troppo vicini fino alla distanza minima e lascia fermo quello bloccato', () => {
        // 30 nodi tutti quasi nella stessa direzione
        const n = 30;
        const dirs = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
            const x = (i % 6) * 0.01, y = Math.floor(i / 6) * 0.01;
            const l = Math.hypot(x, y, 1);
            dirs.set([x / l, y / l, 1 / l], i * 3);
        }
        const ang = new Float32Array(n).fill(0.06);
        const out = separateDirections(dirs, ang, { pinned: 0, iterations: 80 });
        let worst = Infinity;
        for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) worst = Math.min(worst, angleBetween(out, a, b));
        expect(worst).toBeGreaterThan(0.12 * 0.97);
        expect(Array.from(out.slice(0, 3))).toEqual(Array.from(dirs.slice(0, 3)));
        for (let i = 0; i < n; i++) expect(Math.hypot(out[i * 3], out[i * 3 + 1], out[i * 3 + 2])).toBeCloseTo(1, 5);
    });

    it('non tocca nodi già distanti', () => {
        const dirs = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
        expect(Array.from(separateDirections(dirs, [0.1, 0.1, 0.1]))).toEqual(Array.from(dirs));
    });
});
