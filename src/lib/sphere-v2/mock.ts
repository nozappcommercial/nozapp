import type { FilmEdge, FilmNode } from '@/components/SemanticSphere';

/**
 * Dataset sintetico per provare la sfera v2 con molti nodi (solo sviluppo:
 * /sphere?sphere=v2&mock=300). Titoli inventati, nessun dato reale.
 */

const WORDS_A = ['La notte', 'Il silenzio', 'Ombre', 'Il giardino', 'Lettere', 'Il ritorno', 'La stanza', 'Echi', 'Il fiume', 'Luce'];
const WORDS_B = ['del faro', 'di vetro', 'sul mare', 'd’inverno', 'senza nome', 'nella nebbia', 'di carta', 'lontana', 'del nord', 'sospesa'];
const THEMES = [
    ['memoria', 'lutto', 'famiglia', 'dramma'],
    ['identità', 'città', 'solitudine', 'noir'],
    ['viaggio', 'natura', 'formazione', 'avventura'],
    ['potere', 'guerra', 'storia', 'epico'],
    ['amore', 'desiderio', 'tempo', 'romantico'],
    ['sogno', 'tecnologia', 'futuro', 'fantascienza'],
];
const TYPES = ['thematic', 'stylistic', 'contrast'];
const COLORS = [['#0d1b35', '#1a3a6b', '#2d5a8e'], ['#051a15', '#0d3a28', '#1a5a3a'], ['#1a1d26', '#2a3245', '#3c4866']];

function rng(seed: number) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function generateMockGraph(count: number, seed = 42): { nodes: FilmNode[]; edges: FilmEdge[] } {
    const total = Math.max(6, Math.min(600, Math.round(count)));
    const rand = rng(seed);
    const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
    const pillars = Math.min(8, Math.max(4, Math.round(total * 0.04)));
    const affinity = Math.round((total - pillars) * 0.4);

    const nodes: FilmNode[] = [];
    const cluster: number[] = [];
    for (let i = 0; i < total; i++) {
        const shell = i < pillars ? 0 : i < pillars + affinity ? 1 : 2;
        const c = shell === 0 ? i % THEMES.length : Math.floor(rand() * THEMES.length);
        cluster.push(c);
        const tags = [...THEMES[c]].sort(() => rand() - 0.5).slice(0, 3);
        if (rand() < 0.3) tags.push(pick(pick(THEMES)));
        nodes.push({
            id: 900000 + i,
            title: `${pick(WORDS_A)} ${pick(WORDS_B)}${rand() < 0.3 ? ` ${2 + Math.floor(rand() * 3)}` : ''}`,
            year: 1950 + Math.floor(rand() * 75),
            dir: `Regista ${String.fromCharCode(65 + Math.floor(rand() * 26))}.`,
            shell,
            tags,
            poster: COLORS[shell],
            poster_url: null,
            streaming_providers: null,
        });
    }

    const edges: FilmEdge[] = [];
    const seen = new Set<string>();
    const add = (a: number, b: number) => {
        if (a === b) return;
        const k = a < b ? `${a}-${b}` : `${b}-${a}`;
        if (seen.has(k)) return;
        seen.add(k);
        edges.push({ from: a, to: b, type: pick(TYPES), label: '', weight: 0.5 + rand() * 1.5 });
    };
    const byShell = (s: number) => nodes.map((n, i) => (n.shell === s ? i : -1)).filter(i => i >= 0);
    const inner0 = byShell(0), inner1 = byShell(1);
    nodes.forEach((n, i) => {
        if (n.shell === 0) return;
        const pool = n.shell === 1 ? inner0 : inner1;
        // Preferisce un genitore dello stesso cluster tematico
        const same = pool.filter(j => cluster[j] === cluster[i]);
        add(i, pick(same.length ? same : pool));
        if (rand() < 0.35) add(i, pick(pool));
        if (rand() < 0.15) add(i, pick(byShell(n.shell)));
    });
    return { nodes, edges };
}
