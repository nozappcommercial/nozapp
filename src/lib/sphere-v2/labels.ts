/**
 * ETICHETTE DELLA SFERA V2
 * ------------------------
 * Etichette HTML (nitide e stilabili) posizionate sopra i nodi. Ogni frame:
 * - si sceglie un piccolo insieme di candidati (selezionato, focus da tastiera, hover,
 *   collegati, risultati di ricerca e i nodi più rilevanti del guscio attivo);
 * - opacità, scala e sfocatura dipendono da quanto il nodo è rivolto verso la camera
 *   (sul retro le etichette sono quasi nascoste);
 * - le collisioni si risolvono per priorità;
 * - le dimensioni sono misurate una sola volta (niente letture di layout per frame)
 *   e si scrive nel DOM solo se il valore è cambiato.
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
        ctx.related.forEach(i => add(i, 2.5 + ctx.relevance[i] * 0.4));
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

        for (const c of cands) {
            const el = els[c.i];
            if (!el) continue;
            // Percorso: "Sei qui" e "Prossima tappa" cambiano la misura dell'etichetta
            const here = c.i === ctx.here, next = !here && !!ctx.next?.has(c.i);
            if (el.classList.contains('is-here') !== here || el.classList.contains('is-next') !== next) {
                el.classList.toggle('is-here', here);
                el.classList.toggle('is-next', next);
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

            const x = Math.min(Math.max(sx, w / 2 + margin), W - w / 2 - margin);
            const bottom = Math.max(sy - Math.min(frame.radiusPx[c.i], 60) - 6, h + margin);
            const top = bottom - h;
            if (c.prio < 4 && top < ctx.headerSafe) continue;
            if (c.prio < 5 && ctx.panelRight > 0 && x + w / 2 > W - ctx.panelRight) continue;
            // Scheda dal basso (mobile): nessuna etichetta sotto o sopra la scheda, nemmeno del selezionato
            if (ctx.panelBottom > 0 && (bottom > H - ctx.panelBottom || top < 0)) continue;

            const rect = { l: x - w / 2 - pad, r: x + w / 2 + pad, t: top - pad, b: bottom + pad };
            if (c.prio < 4 && placed.some(o => rect.l < o.r && rect.r > o.l && rect.t < o.b && rect.b > o.t)) continue;
            placed.push(rect);
            nowShown.add(c.i);

            const blur = c.prio >= 4 || f > 0.3 ? 0 : Math.min(2, Math.round((0.3 - f) * 8) / 2);
            const transform = `translate3d(${x.toFixed(1)}px, ${bottom.toFixed(1)}px, 0) translate(-50%, -100%) scale(${scale.toFixed(3)})`;
            const opacity = c.op.toFixed(2);
            const filter = blur > 0 ? `blur(${blur}px)` : 'none';
            if (this.lastTransform[c.i] !== transform) { el.style.transform = transform; this.lastTransform[c.i] = transform; }
            if (this.lastOpacity[c.i] !== opacity) { el.style.opacity = opacity; this.lastOpacity[c.i] = opacity; }
            if (this.lastFilter[c.i] !== filter) { el.style.filter = filter; this.lastFilter[c.i] = filter; }
            if (!this.shown[c.i]) { el.style.visibility = 'visible'; this.shown[c.i] = 1; }
            el.classList.toggle('is-active', c.prio >= 4);
        }

        for (let i = 0; i < this.shown.length; i++) {
            if (this.shown[i] && !nowShown.has(i)) this.hide(els[i], i);
        }
    }
}
