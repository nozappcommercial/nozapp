import { forceLink, forceSimulation, type SimulationNodeDatum } from 'd3-force-3d';

/**
 * LAYOUT DELLA SFERA SEMANTICA V2
 * -------------------------------
 * Calcola una DIREZIONE (vettore unitario) per ogni film. Il raggio dipende solo
 * dal guscio (SHELL_RADII), quindi un film di Affinità "sboccia" nella stessa
 * direzione del Pilastro a cui è collegato e le Scoperte proseguono la stessa linea.
 *
 * - Partenza: spirale di Fibonacci per i Pilastri; gli altri nodi partono dalla
 *   direzione media dei vicini nei gusci più interni (o dalla posizione precedente,
 *   per transizioni morbide quando cambiano filtri o dati).
 * - Forze (d3-force-3d): collegamenti editoriali (forza da tipo e peso), affinità
 *   dei tag (Jaccard) e una repulsione forte dentro lo stesso guscio, debole tra
 *   gusci diversi. Dopo ogni passo le posizioni vengono riproiettate sulla sfera.
 * - Deterministico: niente Math.random, stesso input → stesso output.
 */

export const SHELL_RADII = [1, 1.55, 2.1] as const;

export interface LayoutNodeInput {
    id: number;
    shell: number;
    tags: string[];
}

export interface LayoutEdgeInput {
    from: number;
    to: number;
    type: string;
    weight?: number;
}

export interface LayoutOptions {
    /** Direzioni precedenti per id film: partenza "a caldo" (i nodi si spostano, non saltano) */
    previous?: Map<number, [number, number, number]>;
    /** Tipi di collegamento da considerare (default: tutti) */
    edgeTypes?: ReadonlySet<string>;
    /** Passi di simulazione (default 300 a freddo, 120 a caldo) */
    iterations?: number;
}

/** Raggio di lavoro della simulazione (le forze di d3 sono tarate su unità "pixel") */
const R = 100;

const LINK_CFG: Record<string, { distance: number; strength: number }> = {
    thematic: { distance: 26, strength: 0.9 },
    stylistic: { distance: 38, strength: 0.6 },
    contrast: { distance: 70, strength: 0.15 },
};
const DEFAULT_LINK = { distance: 45, strength: 0.4 };

/** Carica della repulsione per guscio (i Pilastri si allontanano di più: fanno da ancore) */
const SHELL_CHARGE = [-140, -45, -32];
const CROSS_SHELL_FACTOR = 0.12;

interface SimNode extends SimulationNodeDatum {
    i: number;
    shell: number;
}

interface SimLink {
    source: number | SimNode;
    target: number | SimNode;
    distance: number;
    strength: number;
}

/** Hash deterministico in [0, 1) */
export function hash01(n: number, salt = 0): number {
    let h = (n * 374761393 + salt * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
}

/** PRNG deterministico (mulberry32) */
function seededRandom(seed: number) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function fibonacciDir(idx: number, total: number): [number, number, number] {
    if (total <= 1) return [0, 0, 1];
    const golden = Math.PI * (3 - Math.sqrt(5));
    const y = 1 - (idx / (total - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = golden * idx;
    // z verso la camera per il primo nodo, così i Pilastri partono davanti
    return [Math.cos(th) * r, y, Math.sin(th) * r];
}

function normalize3(v: [number, number, number]): [number, number, number] {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
}

/** Similarità di Jaccard tra due insiemi di tag (case insensitive) */
export function jaccard(a: string[], b: string[]): number {
    if (a.length === 0 || b.length === 0) return 0;
    const sa = new Set(a.map(t => t.toLowerCase()));
    let inter = 0;
    const sb = new Set(b.map(t => t.toLowerCase()));
    sb.forEach(t => { if (sa.has(t)) inter++; });
    return inter / (sa.size + sb.size - inter);
}

/** Repulsione O(n²) con fattore per coppia (stesso guscio / gusci diversi). n ≤ ~300. */
function shellRepulsion() {
    let nodes: SimNode[] = [];
    const force = (alpha: number) => {
        const n = nodes.length;
        for (let a = 0; a < n; a++) {
            const na = nodes[a];
            for (let b = a + 1; b < n; b++) {
                const nb = nodes[b];
                let dx = nb.x! - na.x!, dy = nb.y! - na.y!, dz = nb.z! - na.z!;
                let l2 = dx * dx + dy * dy + dz * dz;
                if (l2 < 1e-6) {
                    // Nodi coincidenti: piccola spinta deterministica
                    dx = hash01(na.i, nb.i) - 0.5; dy = hash01(nb.i, na.i) - 0.5; dz = 0.1;
                    l2 = dx * dx + dy * dy + dz * dz;
                }
                if (l2 < 1) l2 = 1;
                const charge = na.shell === nb.shell
                    ? SHELL_CHARGE[na.shell] ?? SHELL_CHARGE[2]
                    : Math.min(SHELL_CHARGE[na.shell] ?? -30, SHELL_CHARGE[nb.shell] ?? -30) * CROSS_SHELL_FACTOR;
                const w = (charge * alpha) / l2;
                na.vx! += dx * w; na.vy! += dy * w; na.vz! += dz * w;
                nb.vx! -= dx * w; nb.vy! -= dy * w; nb.vz! -= dz * w;
            }
        }
    };
    force.initialize = (n: SimNode[]) => { nodes = n; };
    return force;
}

function projectToSphere(nodes: SimNode[]) {
    for (const n of nodes) {
        const l = Math.hypot(n.x!, n.y!, n.z!) || 1;
        const nx = n.x! / l, ny = n.y! / l, nz = n.z! / l;
        n.x = nx * R; n.y = ny * R; n.z = nz * R;
        // Toglie la componente radiale della velocità: il moto resta tangente alla sfera
        const vr = n.vx! * nx + n.vy! * ny + n.vz! * nz;
        n.vx! -= vr * nx; n.vy! -= vr * ny; n.vz! -= vr * nz;
    }
}

/** Direzioni iniziali: precedenti, Fibonacci per i Pilastri, media dei vicini interni per gli altri */
export function seedDirections(
    nodes: LayoutNodeInput[],
    edges: LayoutEdgeInput[],
    previous?: Map<number, [number, number, number]>
): [number, number, number][] {
    const dirs: ([number, number, number] | null)[] = nodes.map(n => previous?.get(n.id) ?? null);
    const adj: number[][] = nodes.map(() => []);
    edges.forEach(e => {
        if (adj[e.from] && adj[e.to]) { adj[e.from].push(e.to); adj[e.to].push(e.from); }
    });

    const shells = Array.from(new Set(nodes.map(n => n.shell))).sort((a, b) => a - b);
    const pillars = nodes.map((n, i) => (n.shell === shells[0] ? i : -1)).filter(i => i >= 0);
    pillars.forEach((i, k) => {
        if (!dirs[i]) dirs[i] = fibonacciDir(k, pillars.length);
    });

    for (const s of shells) {
        nodes.forEach((n, i) => {
            if (n.shell !== s || dirs[i]) return;
            const sum: [number, number, number] = [0, 0, 0];
            let count = 0;
            adj[i].forEach(j => {
                const d = dirs[j];
                if (d && nodes[j].shell < s) { sum[0] += d[0]; sum[1] += d[1]; sum[2] += d[2]; count++; }
            });
            let base: [number, number, number];
            if (count > 0 && Math.hypot(sum[0], sum[1], sum[2]) > 1e-3) base = normalize3(sum);
            else base = fibonacciDir(i, nodes.length);
            // Piccolo scarto deterministico, così i figli di uno stesso nodo non coincidono
            const j = 0.35;
            dirs[i] = normalize3([
                base[0] + (hash01(n.id, 1) - 0.5) * j,
                base[1] + (hash01(n.id, 2) - 0.5) * j,
                base[2] + (hash01(n.id, 3) - 0.5) * j,
            ]);
        });
    }
    return dirs.map((d, i) => d ?? fibonacciDir(i, nodes.length));
}

/**
 * Calcola le direzioni unitarie dei nodi. Restituisce Float32Array di lunghezza 3n.
 */
export function computeSphereLayout(
    nodes: LayoutNodeInput[],
    edges: LayoutEdgeInput[],
    options: LayoutOptions = {}
): Float32Array {
    const n = nodes.length;
    const out = new Float32Array(n * 3);
    if (n === 0) return out;

    const activeEdges = edges.filter(e =>
        e.from !== e.to && nodes[e.from] && nodes[e.to] && (!options.edgeTypes || options.edgeTypes.has(e.type))
    );
    const seeds = seedDirections(nodes, activeEdges, options.previous);
    const warm = !!options.previous && options.previous.size > 0;

    const simNodes: SimNode[] = nodes.map((node, i) => ({
        i,
        shell: node.shell,
        x: seeds[i][0] * R, y: seeds[i][1] * R, z: seeds[i][2] * R,
        vx: 0, vy: 0, vz: 0,
    }));

    // Grado per normalizzare la forza dei collegamenti (come fa d3 di default)
    const degree = new Array(n).fill(0);
    activeEdges.forEach(e => { degree[e.from]++; degree[e.to]++; });

    const links: SimLink[] = activeEdges.map(e => {
        const cfg = LINK_CFG[e.type] ?? DEFAULT_LINK;
        const w = Math.min(2, Math.max(0.2, e.weight ?? 1));
        return {
            source: e.from,
            target: e.to,
            distance: cfg.distance / Math.sqrt(w),
            strength: (cfg.strength * w) / Math.max(1, Math.min(degree[e.from], degree[e.to])),
        };
    });

    // Affinità dei tag tra nodi non collegati: al massimo 2 legami deboli per nodo
    const linked = new Set(activeEdges.map(e => (e.from < e.to ? `${e.from}-${e.to}` : `${e.to}-${e.from}`)));
    const tagCount = new Array(n).fill(0);
    const candidates: { a: number; b: number; j: number }[] = [];
    for (let a = 0; a < n; a++) {
        if (nodes[a].tags.length === 0) continue;
        for (let b = a + 1; b < n; b++) {
            if (linked.has(`${a}-${b}`)) continue;
            const j = jaccard(nodes[a].tags, nodes[b].tags);
            if (j >= 0.4) candidates.push({ a, b, j });
        }
    }
    candidates.sort((x, y) => y.j - x.j);
    for (const c of candidates) {
        if (tagCount[c.a] >= 2 || tagCount[c.b] >= 2) continue;
        tagCount[c.a]++; tagCount[c.b]++;
        links.push({ source: c.a, target: c.b, distance: 48, strength: 0.08 * c.j });
    }

    const sim = forceSimulation<SimNode>(simNodes, 3)
        .randomSource(seededRandom(n * 7919 + activeEdges.length))
        .velocityDecay(0.35)
        .alpha(warm ? 0.35 : 1)
        .alphaDecay(warm ? 0.03 : 0.0228)
        .force('link', forceLink<SimNode, SimLink>(links)
            .id(d => d.i)
            .distance(l => l.distance)
            .strength(l => l.strength))
        .force('repel', shellRepulsion())
        .stop();

    const iterations = options.iterations ?? (warm ? 120 : 300);
    for (let k = 0; k < iterations; k++) {
        sim.tick();
        projectToSphere(simNodes);
    }

    simNodes.forEach((node, i) => {
        const l = Math.hypot(node.x!, node.y!, node.z!) || 1;
        out[i * 3] = node.x! / l;
        out[i * 3 + 1] = node.y! / l;
        out[i * 3 + 2] = node.z! / l;
    });
    return out;
}

/** Angolo (radianti) tra due direzioni unitarie in un Float32Array 3n */
export function angleBetween(dirs: Float32Array, a: number, b: number): number {
    const dot = dirs[a * 3] * dirs[b * 3] + dirs[a * 3 + 1] * dirs[b * 3 + 1] + dirs[a * 3 + 2] * dirs[b * 3 + 2];
    return Math.acos(Math.min(1, Math.max(-1, dot)));
}

/**
 * Focus: i nodi collegati a `selected` si avvicinano alla sua direzione
 * (interpolazione sferica di una frazione `pull`). Gli altri restano dove sono.
 */
export function focusLayout(dirs: Float32Array, selected: number, neighbors: Iterable<number>, pull = 0.4): Float32Array {
    const out = new Float32Array(dirs);
    const sx = dirs[selected * 3], sy = dirs[selected * 3 + 1], sz = dirs[selected * 3 + 2];
    for (const i of neighbors) {
        if (i === selected) continue;
        const ax = dirs[i * 3], ay = dirs[i * 3 + 1], az = dirs[i * 3 + 2];
        const dot = Math.min(1, Math.max(-1, ax * sx + ay * sy + az * sz));
        const omega = Math.acos(dot);
        // Mantiene una distanza minima, così i correlati non coprono il nodo selezionato
        const target = Math.max(omega * (1 - pull), Math.min(omega, 0.22));
        const t = omega < 1e-4 ? 0 : 1 - target / omega;
        let x: number, y: number, z: number;
        const so = Math.sin(omega);
        if (so < 1e-3) {
            x = ax; y = ay; z = az;
        } else {
            const k1 = Math.sin((1 - t) * omega) / so, k2 = Math.sin(t * omega) / so;
            x = ax * k1 + sx * k2; y = ay * k1 + sy * k2; z = az * k1 + sz * k2;
        }
        const l = Math.hypot(x, y, z) || 1;
        out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
    }
    return out;
}

/**
 * Separazione minima tra i nodi: ogni coppia deve distare (in angolo, visto dal centro
 * della sfera) almeno angRadius[i] + angRadius[j]. Le coppie troppo vicine si allontanano
 * lungo la superficie, metà spostamento a testa (tutto sull'altro se uno è fermo).
 * Vale anche tra gusci diversi: visti di fronte, due nodi nella stessa direzione si
 * coprono. `pinned` non si muove (es. il film selezionato). O(n²) per iterazione.
 */
export function separateDirections(
    dirs: Float32Array,
    angRadius: ArrayLike<number>,
    options: { pinned?: number | null; iterations?: number; active?: (i: number) => boolean } = {}
): Float32Array {
    const out = new Float32Array(dirs);
    const n = out.length / 3;
    const iterations = options.iterations ?? 30;
    const pinned = options.pinned ?? null;
    const idx: number[] = [];
    for (let i = 0; i < n; i++) if (!options.active || options.active(i)) idx.push(i);

    const push = (i: number, ox: number, oy: number, oz: number, amount: number) => {
        // Sposta i lontano dalla direzione o, lungo il cerchio massimo
        const ax = out[i * 3], ay = out[i * 3 + 1], az = out[i * 3 + 2];
        const dot = ax * ox + ay * oy + az * oz;
        let tx = ax * dot - ox, ty = ay * dot - oy, tz = az * dot - oz;
        let tl = Math.hypot(tx, ty, tz);
        if (tl < 1e-6) {
            // Direzioni coincidenti: verso deterministico perpendicolare
            tx = hash01(i, 21) - 0.5; ty = hash01(i, 22) - 0.5; tz = hash01(i, 23) - 0.5;
            const d2 = tx * ax + ty * ay + tz * az;
            tx -= ax * d2; ty -= ay * d2; tz -= az * d2;
            tl = Math.hypot(tx, ty, tz) || 1;
        }
        tx /= tl; ty /= tl; tz /= tl;
        const c = Math.cos(amount), s = Math.sin(amount);
        let nx = ax * c + tx * s, ny = ay * c + ty * s, nz = az * c + tz * s;
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
        out[i * 3] = nx; out[i * 3 + 1] = ny; out[i * 3 + 2] = nz;
    };

    for (let it = 0; it < iterations; it++) {
        let moved = false;
        for (let a = 0; a < idx.length; a++) {
            const i = idx[a];
            for (let b = a + 1; b < idx.length; b++) {
                const j = idx[b];
                const min = angRadius[i] + angRadius[j];
                const dot = out[i * 3] * out[j * 3] + out[i * 3 + 1] * out[j * 3 + 1] + out[i * 3 + 2] * out[j * 3 + 2];
                if (dot < Math.cos(min)) continue; // già abbastanza lontani
                const ang = Math.acos(Math.min(1, Math.max(-1, dot)));
                const deficit = (min - ang) * 1.02;
                if (deficit <= 1e-6) continue;
                const ix = out[i * 3], iy = out[i * 3 + 1], iz = out[i * 3 + 2];
                const jx = out[j * 3], jy = out[j * 3 + 1], jz = out[j * 3 + 2];
                if (i === pinned) push(j, ix, iy, iz, deficit);
                else if (j === pinned) push(i, jx, jy, jz, deficit);
                else { push(i, jx, jy, jz, deficit / 2); push(j, ix, iy, iz, deficit / 2); }
                moved = true;
            }
        }
        if (!moved) break;
    }
    return out;
}
