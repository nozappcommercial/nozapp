/**
 * ETICHETTE DELLA SFERA V2
 * ------------------------
 * Etichette HTML (nitide e stilabili) posizionate sopra i nodi. Ogni frame:
 * - si sceglie un piccolo insieme di candidati (selezionato, focus da tastiera, hover,
 *   collegati, risultati di ricerca e i nodi più rilevanti del guscio attivo);
 * - opacità, scala e sfocatura dipendono da quanto il nodo è rivolto verso la camera
 *   (sul retro le etichette sono quasi nascoste);
 * - le collisioni si risolvono per priorità;
 * - le dimensioni sono misurate una sola volta (niente letture di layout per frame),
 *   di nuovo solo quando cambia una classe che ne cambia la misura; si scrive nel DOM
 *   solo se il valore è cambiato. Le etichette hanno una larghezza massima e il titolo va
 *   su al massimo due righe (sphere-v2.css): la misura è quella reale, a capo compreso.
 */

export interface LabelFrame {
    sx: Float32Array;
    sy: Float32Array;
    facing: Float32Array;
    radiusPx: Float32Array;
    vis: Float32Array;
    emph: Float32Array;
}

export interface LabelContext {
    width: number;
    height: number;
    selected: number | null;
    hovered: number | null;
    focused: number | null;
    /** Collegati al nodo selezionato (o, senza selezione, al nodo sotto il mouse) */
    related: ReadonlySet<number>;
    matches: ReadonlySet<number> | null;
    /** Indici candidati a riposo, già filtrati e ordinati per rilevanza decrescente */
    resting: readonly number[];
    relevance: Float32Array;
    budget: number;
    /** Aree coperte dal pannello di dettaglio (px dal bordo destro / inferiore) */
    panelRight: number;
    panelBottom: number;
    headerSafe: number;
    /** Altezza occupata in basso (card, barra): niente etichette lì, tranne quelle importanti */
    bottomSafe?: number;
    /** Percorso: posizione attuale ("Sei qui") e prossime tappe */
    here?: number | null;
    next?: ReadonlySet<number>;
}

interface Candidate {
    i: number;
    prio: number;
    op: number;
}

const smoothstep = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
};

export class LabelLayer {
    private widths = new Float32Array(0);
    private heights = new Float32Array(0);
    private lastTransform: string[] = [];
    private lastOpacity: string[] = [];
    private lastFilter: string[] = [];
    private shown = new Uint8Array(0);
    private candidates: Candidate[] = [];
    private placed: { l: number; r: number; t: number; b: number }[] = [];
    private obstacles: { i: number; x: number; y: number; r: number }[] = [];

    constructor(private getElements: () => (HTMLElement | null)[]) {}

    resize(count: number) {
        this.widths = new Float32Array(count).fill(-1);
        this.heights = new Float32Array(count).fill(-1);
        this.shown = new Uint8Array(count);
        this.lastTransform = new Array(count).fill('');
        this.lastOpacity = new Array(count).fill('');
        this.lastFilter = new Array(count).fill('');
    }

    /** Da chiamare quando cambia la dimensione del testo (resize, media query) */
    invalidateSizes() {
        this.widths.fill(-1);
        this.heights.fill(-1);
    }

    hideAll() {
        const els = this.getElements();
        for (let i = 0; i < this.shown.length; i++) {
            if (this.shown[i]) this.hide(els[i], i);
        }
    }

    private hide(el: HTMLElement | null | undefined, i: number) {
        this.shown[i] = 0;
        if (!el) return;
        el.style.opacity = '0';
        el.style.visibility = 'hidden';
        this.lastOpacity[i] = '0';
    }

    update(frame: LabelFrame, ctx: LabelContext) {
        const els = this.getElements();
        const cands = this.candidates;
        cands.length = 0;
        const seen = new Set<number>();
        const add = (i: number | null, prio: number) => {
            if (i === null || i < 0 || seen.has(i) || i >= this.shown.length) return;
            const vis = frame.vis[i];
            if (vis < 0.4) return;
            const f = frame.facing[i];
            let op = smoothstep(-0.15, 0.5, f) * Math.min(1, vis) * (frame.emph[i] < 0.5 ? 0.55 : 1);
            if (prio >= 4) op = Math.max(op, 0.95 * Math.min(1, vis));
            if (op < 0.08) return;
            seen.add(i);
            cands.push({ i, prio, op });
        };

        add(ctx.selected, 5);
        add(ctx.focused, 4.5);
        add(ctx.here ?? null, 4.2);
        add(ctx.hovered, 4);
        ctx.next?.forEach(i => add(i, 3.2 + ctx.relevance[i] * 0.2));
        // Collegati: con un film aperto solo i più rilevanti (gli altri al passaggio del mouse),
        // così le etichette non coprono il gruppo di nodi attorno al film
        const relatedCap = ctx.selected !== null ? (ctx.width <= 768 ? 4 : 7) : 12;
        Array.from(ctx.related)
            .sort((a, b) => ctx.relevance[b] - ctx.relevance[a])
            .slice(0, relatedCap)
            .forEach(i => add(i, 2.5 + ctx.relevance[i] * 0.4));
        if (ctx.matches) {
            let k = 0;
            for (const i of Array.from(ctx.matches).sort((a, b) => ctx.relevance[b] - ctx.relevance[a])) {
                if (k++ >= 14) break;
                add(i, 2 + ctx.relevance[i] * 0.4);
            }
        }
        // A riposo (nessuna selezione né ricerca): i nodi più rilevanti rivolti verso di noi
        if (ctx.selected === null && !ctx.matches) {
            let k = 0;
            for (const i of ctx.resting) {
                if (k >= ctx.budget) break;
                if (frame.facing[i] < 0.2) continue;
                add(i, 1 + ctx.relevance[i]);
                k++;
            }
        }

        cands.sort((a, b) => (b.prio - a.prio) || (frame.facing[b.i] - frame.facing[a.i]));

        const placed = this.placed;
        placed.length = 0;
        const W = ctx.width, H = ctx.height;
        const margin = 8, pad = 3;
        const nowShown = new Set<number>();

        // Ostacoli: i nodi visibili ed evidenziati. Un'etichetta non deve coprirli, altrimenti
        // non si vede (né si centra col dito) il nodo che sta sotto
        const obstacles = this.obstacles;
        obstacles.length = 0;
        for (let i = 0; i < frame.sx.length; i++) {
            if (frame.vis[i] < 0.5 || frame.emph[i] < 0.5 || frame.facing[i] < -0.2) continue;
            const x = frame.sx[i], y = frame.sy[i];
            if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue;
            obstacles.push({ i, x, y, r: Math.max(frame.radiusPx[i], 4) * 1.45 + 2 });
        }
        const hitsNode = (l: number, t: number, r: number, b: number, own: number) => obstacles.some(o => {
            if (o.i === own) return false;
            const cx = Math.max(l, Math.min(o.x, r)), cy = Math.max(t, Math.min(o.y, b));
            return (o.x - cx) * (o.x - cx) + (o.y - cy) * (o.y - cy) < o.r * o.r;
        });
        const hitsLabel = (l: number, t: number, r: number, b: number) =>
            placed.some(o => l < o.r && r > o.l && t < o.b && b > o.t);
        const selX = ctx.selected !== null ? frame.sx[ctx.selected] : 0;
        const selY = ctx.selected !== null ? frame.sy[ctx.selected] : 0;

        for (const c of cands) {
            const el = els[c.i];
            if (!el) continue;
            // Percorso ("Sei qui", "Prossima tappa") ed evidenza cambiano la misura dell'etichetta:
            // le classi si applicano PRIMA di misurare, così le collisioni usano la misura reale
            const here = c.i === ctx.here, next = !here && !!ctx.next?.has(c.i), active = c.prio >= 4;
            if (el.classList.contains('is-here') !== here || el.classList.contains('is-next') !== next
                || el.classList.contains('is-active') !== active) {
                el.classList.toggle('is-here', here);
                el.classList.toggle('is-next', next);
                el.classList.toggle('is-active', active);
                this.widths[c.i] = -1;
            }
            if (this.widths[c.i] < 0) {
                this.widths[c.i] = el.offsetWidth;
                this.heights[c.i] = el.offsetHeight;
            }
            const f = frame.facing[c.i];
            const scale = 0.86 + 0.14 * smoothstep(-0.2, 0.8, f);
            const w = this.widths[c.i] * scale, h = this.heights[c.i] * scale;
            const sx = frame.sx[c.i], sy = frame.sy[c.i];
            if (c.prio < 5 && (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20)) continue;
            const R = Math.min(frame.radiusPx[c.i], 60) * 1.3 + 6;

            // Posizioni possibili (centro dell'etichetta). Attorno a un film aperto si parte
            // dal lato esterno, lontano dal film; altrimenti sopra, sotto, a destra, a sinistra
            const options: [number, number][] = [];
            if (ctx.selected !== null && c.i !== ctx.selected) {
                let dx = sx - selX, dy = sy - selY;
                const dl = Math.hypot(dx, dy);
                if (dl > 1) {
                    dx /= dl; dy /= dl;
                    options.push([sx + dx * (R + w / 2), sy + dy * (R + h / 2)]);
                }
            }
            options.push([sx, sy - R - h / 2], [sx, sy + R + h / 2], [sx + R + w / 2, sy], [sx - R - w / 2, sy]);
            // Etichette importanti (film aperto, "Sei qui"…): se il gruppo attorno è fitto,
            // si allontanano sopra o sotto finché trovano spazio libero
            if (c.prio >= 4) {
                for (let k = 1; k <= 6; k++) {
                    options.push([sx, sy - R - h / 2 - k * 16], [sx, sy + R + h / 2 + k * 16]);
                }
            }

            type Box = { cx: number; cy: number; l: number; t: number; r: number; b: number };
            let chosen: Box | null = null;
            let fallback: Box | null = null;
            for (const [ox, oy] of options) {
                const cx = Math.min(Math.max(ox, w / 2 + margin), W - w / 2 - margin);
                const cy = oy;
                const l = cx - w / 2, r = cx + w / 2, t = cy - h / 2, b = cy + h / 2;
                if (t < margin || b > H - margin) continue;
                if (c.prio < 4 && t < ctx.headerSafe) continue;
                if (c.prio < 4 && ctx.bottomSafe && b > H - ctx.bottomSafe) continue;
                if (c.prio < 5 && ctx.panelRight > 0 && r > W - ctx.panelRight) continue;
                // Scheda dal basso (mobile): nessuna etichetta sotto o sopra la scheda, nemmeno del selezionato
                if (ctx.panelBottom > 0 && (b > H - ctx.panelBottom || t < 0)) continue;
                const box: Box = { cx, cy, l, t, r, b };
                if (!fallback) fallback = box;
                if (hitsLabel(l - pad, t - pad, r + pad, b + pad)) continue;
                if (hitsNode(l, t, r, b, c.i)) continue;
                chosen = box;
                break;
            }
            // Le etichette importanti (selezionato, focus, "Sei qui", hover) si mostrano comunque
            if (!chosen && c.prio >= 4) chosen = fallback;
            if (!chosen) continue;
            placed.push({ l: chosen.l - pad, r: chosen.r + pad, t: chosen.t - pad, b: chosen.b + pad });
            nowShown.add(c.i);

            const blur = c.prio >= 4 || f > 0.3 ? 0 : Math.min(2, Math.round((0.3 - f) * 8) / 2);
            const transform = `translate3d(${chosen.cx.toFixed(1)}px, ${chosen.cy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
            const opacity = c.op.toFixed(2);
            const filter = blur > 0 ? `blur(${blur}px)` : 'none';
            if (this.lastTransform[c.i] !== transform) { el.style.transform = transform; this.lastTransform[c.i] = transform; }
            if (this.lastOpacity[c.i] !== opacity) { el.style.opacity = opacity; this.lastOpacity[c.i] = opacity; }
            if (this.lastFilter[c.i] !== filter) { el.style.filter = filter; this.lastFilter[c.i] = filter; }
            if (!this.shown[c.i]) { el.style.visibility = 'visible'; this.shown[c.i] = 1; }
        }

        for (let i = 0; i < this.shown.length; i++) {
            if (this.shown[i] && !nowShown.has(i)) this.hide(els[i], i);
        }
    }
}
