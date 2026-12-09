import * as THREE from 'three';
import gsap from 'gsap';
import { computeSphereLayout, focusLayout, hash01, separateDirections, SHELL_RADII } from './layout';
import { computeRelevance, LABEL_RELEVANCE_THRESHOLD, nodeSize, restingLabelBudget } from './relevance';
import { DELAY_MAX, EDGE_FRAGMENT, EDGE_VERTEX, NODE_FRAGMENT, NODE_VERTEX, SHELL_FRAGMENT, SHELL_VERTEX, TEX_W } from './shaders';
import { LabelLayer, type LabelFrame } from './labels';
import type { Journey } from './journey';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

/**
 * MOTORE DELLA SFERA SEMANTICA V2
 * -------------------------------
 * - Un solo render loop: gsap.ticker chiama tick(); GSAP anima solo valori obiettivo
 *   (uniform di transizione, quaternione della sfera, parametri della camera).
 * - 2 draw call: tutti i nodi in un'unica mesh instanziata, tutti gli archi in un
 *   unico LineSegments. Posizioni e stati per nodo vivono in texture float e sono
 *   interpolati nello shader.
 * - Il JS per frame fa solo ciò che serve a picking ed etichette: proietta i nodi
 *   (O(n), senza allocazioni) e li ordina per profondità.
 * - Nessun id globale nel DOM: più istanze possono convivere.
 */

export type Interaction = 'seen' | 'liked' | 'ignored' | null | undefined;

export interface EngineNode {
    id: number;
    shell: number;
    tags: string[];
    interaction?: Interaction;
}

export interface EngineEdge {
    from: number;
    to: number;
    type: string;
    weight?: number;
}

export interface EngineCallbacks {
    onHover?: (index: number | null) => void;
    /** Click/tap su un nodo (indice) o sullo sfondo (null) */
    onSelect?: (index: number | null) => void;
    /** Pizzico o ctrl+rotella: richiesta di cambiare guscio */
    onShellRequest?: (shell: number) => void;
}

export interface EngineOptions {
    container: HTMLElement;
    canvas: HTMLCanvasElement;
    getLabelElements: () => (HTMLElement | null)[];
    callbacks?: EngineCallbacks;
    reducedMotion?: boolean;
}

const SHELL_RGB: [number, number, number][] = [
    [120 / 255, 39 / 255, 46 / 255],
    [181 / 255, 140 / 255, 42 / 255],
    [59 / 255, 139 / 255, 158 / 255],
];
const IGNORED_RGB: [number, number, number] = [0.6, 0.58, 0.55];
const PAPER = new THREE.Color(0.945, 0.925, 0.88);
const INK = new THREE.Color(22 / 255, 10 / 255, 12 / 255);
const TYPE_INDEX: Record<string, number> = { thematic: 0, stylistic: 1, contrast: 2 };
const GOLD = new THREE.Color(181 / 255, 140 / 255, 42 / 255);
const EMBER = new THREE.Color(120 / 255, 39 / 255, 46 / 255);
const PATH_SEGMENTS = 18;
const EDGE_SEGMENTS = 20;
const FOV = 42;
const ROT_PER_PX = 0.0055;
const INERTIA_DAMPING = 3.2; // 1/s
const AUTO_SPEED = 0.07; // rad/s
const DRAG_THRESHOLD = { mouse: 5, touch: 9, pen: 6 } as const;
const FRONT = new THREE.Vector3(0, 0.07, 1).normalize();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const localT = (T: number, delay: number) => easeInOutCubic(clamp(T * (1 + DELAY_MAX) - delay, 0, 1));

/** Interpolazione sferica di due direzioni unitarie (copia di slerpDir nello shader) */
function slerpDir(ax: number, ay: number, az: number, bx: number, by: number, bz: number, t: number, out: number[]) {
    const d = clamp(ax * bx + ay * by + az * bz, -1, 1);
    const om = Math.acos(d);
    const so = Math.sin(om);
    if (so < 1e-3) {
        if (d > 0) {
            const x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
            const l = Math.hypot(x, y, z) || 1;
            out[0] = x / l; out[1] = y / l; out[2] = z / l;
            return;
        }
        // Direzioni opposte: ruota attorno a un asse perpendicolare qualsiasi
        let px: number, py: number, pz: number;
        if (Math.abs(ay) < 0.9) { px = -az; py = 0; pz = ax; } else { px = 0; py = az; pz = -ay; }
        const pl = Math.hypot(px, py, pz) || 1;
        const ang = t * Math.PI;
        out[0] = ax * Math.cos(ang) + (px / pl) * Math.sin(ang);
        out[1] = ay * Math.cos(ang) + (py / pl) * Math.sin(ang);
        out[2] = az * Math.cos(ang) + (pz / pl) * Math.sin(ang);
        return;
    }
    const k1 = Math.sin((1 - t) * om) / so, k2 = Math.sin(t * om) / so;
    out[0] = ax * k1 + bx * k2; out[1] = ay * k1 + by * k2; out[2] = az * k1 + bz * k2;
}

function makeTexture(rows: number) {
    const data = new Float32Array(TEX_W * rows * 4);
    const tex = new THREE.DataTexture(data, TEX_W, rows, THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return { tex, data };
}

type Tex = ReturnType<typeof makeTexture>;

interface CameraState {
    dist: number;
    zoomMul: number;
    focusMul: number;
    /** Spostamento della vista (px) per lasciare spazio al pannello di dettaglio */
    shiftX: number;
    shiftY: number;
}

export class SphereEngineV2 {
    private container: HTMLElement;
    private canvas: HTMLCanvasElement;
    private callbacks: EngineCallbacks;
    private renderer: THREE.WebGLRenderer;
    private scene = new THREE.Scene();
    private camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 100);
    private group = new THREE.Group();
    private labels: LabelLayer;

    private width = 1;
    private height = 1;
    private reducedMotion: boolean;
    private disposed = false;
    private inView = true;
    private dirty = true;
    private animUntil = 0;

    // Dati
    private nodes: EngineNode[] = [];
    private edges: EngineEdge[] = [];
    private n = 0;
    private adjacency: Set<number>[] = [];
    private relevance: Float32Array = new Float32Array(0);
    private sizes: Float32Array = new Float32Array(0);
    private restingOrder: number[] = [];
    private baseDirs: Float32Array = new Float32Array(0);
    private targetPos: Float32Array = new Float32Array(0);
    private stateTarget: Float32Array = new Float32Array(0);

    // Stato
    private activeShell = 0;
    private selected: number | null = null;
    private isolated: number | null = null;
    private bottomSafe = 0;
    private selectedNeighbors = new Set<number>();
    private hovered: number | null = null;
    private hoverNeighbors = new Set<number>();
    private focused: number | null = null;
    private matches: Set<number> | null = null;
    private edgeTypes: Set<string> = new Set(['thematic', 'stylistic', 'contrast']);
    private panelRight = 0;
    private panelBottom = 0;

    // GPU
    private texPosFrom: Tex | null = null;
    private texPosTo: Tex | null = null;
    private texStyle: Tex | null = null;
    private texStateFrom: Tex | null = null;
    private texStateTo: Tex | null = null;
    private texJourney: Tex | null = null;
    private nodeGeometry: THREE.InstancedBufferGeometry | null = null;
    private nodeOrder: THREE.InstancedBufferAttribute | null = null;
    private nodeMesh: THREE.Mesh | null = null;
    private edgeGeometry: THREE.BufferGeometry | null = null;
    private edgeMesh: THREE.LineSegments | null = null;
    private nodeMaterial: THREE.ShaderMaterial;
    private edgeMaterial: THREE.ShaderMaterial;
    private uniforms: Record<string, THREE.IUniform>;

    // Buffer per frame (nessuna allocazione nel loop)
    private localPos: Float32Array = new Float32Array(0);
    private curState: Float32Array = new Float32Array(0);
    private frame: LabelFrame = {
        sx: new Float32Array(0), sy: new Float32Array(0), facing: new Float32Array(0),
        radiusPx: new Float32Array(0), vis: new Float32Array(0), emph: new Float32Array(0),
    };
    private worldZ: Float32Array = new Float32Array(0);
    /** Chiave di ordinamento: profondità, con film aperto e collegati sempre per ultimi (sopra) */
    private sortZ: Float32Array = new Float32Array(0);
    private order: number[] = [];
    private tmp3 = [0, 0, 0];
    private v = new THREE.Vector3();
    private q = new THREE.Quaternion();
    private axis = new THREE.Vector3();
    private pivotLocal = new THREE.Vector3();
    private pivotWorld = new THREE.Vector3();
    private recenterTween: gsap.core.Tween | null = null;

    // Percorso dell'utente
    private journey: Journey | null = null;
    private journeyNodes = new Set<number>();
    private journeyNext = new Set<number>();
    private journeyOriented = false;
    private reveal = { step: -1, t: 1 };
    private revealTween: gsap.core.Tween | null = null;
    private pathMesh: LineSegments2;
    private pathGeometry: LineSegmentsGeometry;
    private pathMaterial: LineMaterial;
    private nextMesh: LineSegments2;
    private nextGeometry: LineSegmentsGeometry;
    private nextMaterial: LineMaterial;
    private arcTmp = [0, 0, 0];

    // Gusci come sfere di vetro concentriche (bordo nel colore del guscio)
    private shellMeshes: THREE.Mesh[] = [];
    private shellAlpha: { value: number }[] = [];
    private shellTween: gsap.core.Tween | null = null;
    /** Effetti di profondità (gusci di vetro e foschia per strati): disattivabili dall'utente */
    private depthOn = true;

    // Movimento della sfera e camera
    private angularVel = new THREE.Vector3();
    private autoFactor = 0;
    private lastInteraction = 0;
    private cam: CameraState = { dist: 3.4, zoomMul: 1, focusMul: 1, shiftX: 0, shiftY: 0 };
    private rotTween: gsap.core.Tween | null = null;
    private moveTween: gsap.core.Tween | null = null;
    private stateTween: gsap.core.Tween | null = null;
    private hoverTween: gsap.core.Tween | null = null;
    private camTween: gsap.core.Tween | null = null;
    private zoomTween: gsap.core.Tween | null = null;
    private maskTween: gsap.core.Tween | null = null;

    // Input
    private pointers = new Map<number, { x: number; y: number }>();
    private down: { x: number; y: number; type: string; t: number; label: number | null } | null = null;
    /** Etichetta sotto il mouse (il nodo corrispondente resta in hover anche fuori dal canvas) */
    private labelHover: number | null = null;
    private dragging = false;
    private lastMove = { x: 0, y: 0, t: 0 };
    private pinchStart = 0;
    private pinchRatio = 1;
    private wasPinch = false;
    private hoverPoint: { x: number; y: number } | null = null;
    private wheelAcc = 0;
    private wheelTimer: ReturnType<typeof setTimeout> | null = null;

    private resizeObserver: ResizeObserver;
    private intersectionObserver: IntersectionObserver;

    constructor(opts: EngineOptions) {
        this.container = opts.container;
        this.canvas = opts.canvas;
        this.callbacks = opts.callbacks ?? {};
        this.reducedMotion = !!opts.reducedMotion;
        this.labels = new LabelLayer(opts.getLabelElements);

        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.setClearColor(0x000000, 0);
        this.scene.add(this.group);

        this.uniforms = {
            tPosFrom: { value: null },
            tPosTo: { value: null },
            tStyle: { value: null },
            tStateFrom: { value: null },
            tStateTo: { value: null },
            uMoveT: { value: 1 },
            uStateT: { value: 1 },
            uHover: { value: -1 },
            uHoverT: { value: 0 },
            uSelected: { value: -1 },
            uFocus: { value: -1 },
            uPaper: { value: PAPER },
            uInk: { value: INK },
            uTypeMask: { value: new THREE.Vector3(1, 1, 1) },
            uTypeColor: { value: SHELL_RGB.map(c => new THREE.Color(c[0], c[1], c[2])) },
            tJourney: { value: null },
            uGold: { value: GOLD },
            uEmber: { value: EMBER },
            uTime: { value: 0 },
            uPulse: { value: this.reducedMotion ? 0 : 1 },
            uViewH: { value: 800 },
            uShellR: { value: new THREE.Vector3(SHELL_RADII[0], SHELL_RADII[1], SHELL_RADII[2]) },
            uShellVis: { value: new THREE.Vector3(1, 0, 0) },
        };
        this.nodeMaterial = new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: NODE_VERTEX,
            fragmentShader: NODE_FRAGMENT,
            transparent: true,
            depthWrite: false,
            depthTest: false,
        });
        this.edgeMaterial = new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: EDGE_VERTEX,
            fragmentShader: EDGE_FRAGMENT,
            transparent: true,
            depthWrite: false,
            depthTest: false,
        });

        // Tratti del percorso (linee spesse in px) e verso le prossime tappe (tratteggiate)
        this.pathGeometry = new LineSegmentsGeometry();
        this.pathMaterial = new LineMaterial({ linewidth: 3.5, vertexColors: true, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
        this.pathMesh = new LineSegments2(this.pathGeometry, this.pathMaterial);
        this.pathMesh.frustumCulled = false;
        this.pathMesh.renderOrder = 1.5;
        this.pathMesh.visible = false;
        this.group.add(this.pathMesh);
        this.nextGeometry = new LineSegmentsGeometry();
        this.nextMaterial = new LineMaterial({ linewidth: 2, vertexColors: true, transparent: true, opacity: 0.9, dashed: true, dashSize: 0.045, gapSize: 0.035, depthTest: false, depthWrite: false });
        this.nextMesh = new LineSegments2(this.nextGeometry, this.nextMaterial);
        this.nextMesh.frustumCulled = false;
        this.nextMesh.renderOrder = 1.6;
        this.nextMesh.visible = false;
        this.group.add(this.nextMesh);

        SHELL_RADII.forEach((r, s) => {
            const alpha = { value: s === 0 ? 1 : 0 };
            const mat = new THREE.ShaderMaterial({
                uniforms: { uR: { value: r }, uColor: { value: new THREE.Color(...SHELL_RGB[s]) }, uAlpha: alpha },
                vertexShader: SHELL_VERTEX,
                fragmentShader: SHELL_FRAGMENT,
                transparent: true,
                depthTest: false,
                depthWrite: false,
            });
            const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
            mesh.frustumCulled = false;
            mesh.renderOrder = 0.5 - s * 0.01; // il guscio esterno sotto quelli interni
            this.group.add(mesh);
            this.shellMeshes.push(mesh);
            this.shellAlpha.push(alpha);
        });

        this.canvas.style.touchAction = 'none';
        this.canvas.addEventListener('pointerdown', this.onPointerDown);
        this.canvas.addEventListener('pointermove', this.onPointerMove);
        this.canvas.addEventListener('pointerup', this.onPointerUp);
        this.canvas.addEventListener('pointercancel', this.onPointerUp);
        this.canvas.addEventListener('pointerleave', this.onPointerLeave);
        this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
        // Etichette cliccabili (delegazione sul contenitore): stessa logica del canvas
        this.container.addEventListener('pointerdown', this.onLabelPointerDown);
        this.container.addEventListener('pointerover', this.onLabelPointerOver);
        this.container.addEventListener('pointerout', this.onLabelPointerOut);

        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(this.container);
        this.intersectionObserver = new IntersectionObserver(entries => {
            this.inView = entries.some(e => e.isIntersecting);
            if (this.inView) this.dirty = true;
        });
        this.intersectionObserver.observe(this.container);
        this.resize();

        gsap.ticker.add(this.tick);
    }

    // ───────────────────────────── API pubblica ─────────────────────────────

    setData(nodes: EngineNode[], edges: EngineEdge[]) {
        const first = this.n === 0;
        // Posizioni e stati attuali per id, così i nodi già presenti si spostano invece di riapparire
        const prevPos = new Map<number, [number, number, number]>();
        const prevState = new Map<number, [number, number, number]>();
        const prevDirs = new Map<number, [number, number, number]>();
        for (let i = 0; i < this.n; i++) {
            this.posAt(i, this.tmp3);
            prevPos.set(this.nodes[i].id, [this.tmp3[0], this.tmp3[1], this.tmp3[2]]);
            this.stateAt(i, this.tmp3);
            prevState.set(this.nodes[i].id, [this.tmp3[0], this.tmp3[1], this.tmp3[2]]);
            prevDirs.set(this.nodes[i].id, [this.baseDirs[i * 3], this.baseDirs[i * 3 + 1], this.baseDirs[i * 3 + 2]]);
        }

        this.nodes = nodes;
        this.edges = edges.filter(e => nodes[e.from] && nodes[e.to] && e.from !== e.to);
        this.allocate(nodes.length);
        this.adjacency = nodes.map(() => new Set<number>());
        this.edges.forEach(e => { this.adjacency[e.from].add(e.to); this.adjacency[e.to].add(e.from); });
        if (this.selected !== null && this.selected >= this.n) this.selected = null;
        this.selectedNeighbors = this.selected !== null ? this.adjacency[this.selected] : new Set();
        this.hovered = null;
        this.uniforms.uHover.value = -1;
        this.uniforms.uHoverT.value = 0;

        this.updateStyle();
        this.baseDirs = computeSphereLayout(nodes, this.edges, { previous: prevDirs.size ? prevDirs : undefined, edgeTypes: this.edgeTypes });
        this.buildEdges();

        if (first) this.orientTowardPillars();
        this.computeTargets();
        this.computeStateTargets();

        // Partenza delle transizioni: posizioni precedenti o, per i nodi nuovi, dal centro
        const posFrom = this.texPosFrom!.data, stateFrom = this.texStateFrom!.data;
        for (let i = 0; i < this.n; i++) {
            const id = nodes[i].id;
            const p = prevPos.get(id);
            const s = prevState.get(id);
            const o = i * 4;
            if (p) { posFrom[o] = p[0]; posFrom[o + 1] = p[1]; posFrom[o + 2] = p[2]; }
            else {
                posFrom[o] = this.targetPos[i * 3] * 0.12;
                posFrom[o + 1] = this.targetPos[i * 3 + 1] * 0.12;
                posFrom[o + 2] = this.targetPos[i * 3 + 2] * 0.12;
            }
            if (s) { stateFrom[o] = s[0]; stateFrom[o + 1] = s[1]; stateFrom[o + 2] = s[2]; }
            else { stateFrom[o] = 0; stateFrom[o + 1] = 0; stateFrom[o + 2] = 0.4; }
        }
        // Ingresso a cascata: prima i Pilastri, poi i nodi rivolti verso la camera
        const cascade = (i: number) => {
            if (prevPos.has(nodes[i].id) && !first) return 0;
            this.v.fromArray(this.targetPos, i * 3).normalize().applyQuaternion(this.group.quaternion);
            const front = this.v.z * 0.5 + 0.5;
            return clamp(nodes[i].shell * 0.14 + (1 - front) * 0.2 + hash01(nodes[i].id, 7) * 0.1, 0, DELAY_MAX);
        };
        this.startMove(first ? 1.8 : 1.1, cascade, true);
        this.startState(first ? 1.5 : 0.8, cascade, true);
        this.uniforms.uSelected.value = this.selected ?? -1;
        this.cam.dist = this.shellDistance(this.activeShell);
        this.updateShellLayers(first ? 1.2 : 0.5);
        this.dirty = true;
    }

    setInteractions(map: Record<number, Interaction>) {
        let changed = false;
        this.nodes.forEach(n => {
            const next = map[n.id] ?? undefined;
            if (n.interaction !== next) { n.interaction = next; changed = true; }
        });
        if (!changed) return;
        this.updateStyle();
        this.computeStateTargets();
        this.startState(0.5);
    }

    /**
     * Percorso dell'utente: tappe compiute, "Sei qui" e prossime tappe.
     * revealStep: la tappa appena raggiunta, il cui tratto si "accende" con un'animazione.
     */
    setJourney(journey: Journey | null, opts: { revealStep?: number } = {}) {
        this.journey = journey;
        this.journeyNodes = new Set(journey ? [...journey.origins, ...journey.steps, ...(journey.current !== null ? [journey.current] : [])] : []);
        this.journeyNext = new Set(journey?.next ?? []);
        if (this.texJourney) {
            const d = this.texJourney.data;
            for (let i = 0; i < this.n; i++) {
                // 1 = film visto (anche un pilastro segnato come visto), 0.5 = pilastro di partenza
                const it = this.nodes[i]?.interaction;
                d[i * 4] = it === 'seen' || it === 'liked' || journey?.stepOf.has(i) ? 1 : journey?.origins.includes(i) ? 0.5 : 0;
                d[i * 4 + 1] = journey && journey.current === i ? 1 : 0;
                d[i * 4 + 2] = this.journeyNext.has(i) ? 1 : 0;
                d[i * 4 + 3] = 0;
            }
            this.texJourney.tex.needsUpdate = true;
        }
        this.revealTween?.kill();
        if (opts.revealStep && !this.reducedMotion) {
            this.reveal = { step: opts.revealStep, t: 0 };
            this.revealTween = gsap.to(this.reveal, { t: 1, duration: 1.4, ease: 'power2.inOut', delay: 0.15 });
            this.extendAnim(1.6);
        } else {
            this.reveal = { step: -1, t: 1 };
        }
        if (this.n) {
            this.computeStateTargets();
            this.startState(0.5);
        }
        // La prima volta la sfera si gira verso "Sei qui": l'utente vede subito dove si trova
        if (!this.journeyOriented && journey?.current != null && this.selected === null && this.n) {
            this.journeyOriented = true;
            this.rotateToFront(journey.current, this.reducedMotion ? 0 : 1.6);
        }
        this.dirty = true;
    }

    /** Legenda: isola un guscio (gli altri anelli e nodi a opacità .15); null = tutti */
    setIsolatedShell(shell: number | null) {
        if (shell === this.isolated) return;
        this.isolated = shell;
        this.computeStateTargets();
        this.startState(0.24);
        this.updateShellLayers(0.24);
    }

    /** Spazio occupato in basso da card e barra: le etichette non ci finiscono sotto */
    setBottomSafe(px: number) {
        this.bottomSafe = px;
        this.dirty = true;
    }

    setShell(shell: number) {
        const s = clamp(Math.round(shell), 0, SHELL_RADII.length - 1);
        if (s === this.activeShell) return;
        this.activeShell = s;
        this.computeStateTargets();
        // I nodi che compaiono o scompaiono lo fanno a cascata, dal davanti verso il retro
        this.startState(1.0, i => {
            const changes = Math.abs(this.curState[i * 3 + 1] - this.stateTarget[i * 3 + 1]) > 0.5;
            if (!changes) return 0;
            return clamp((1 - (this.frame.facing[i] * 0.5 + 0.5)) * 0.3 + hash01(this.nodes[i].id, 3) * 0.15, 0, DELAY_MAX);
        });
        this.tweenCamera({ dist: this.shellDistance(s) }, 1.0);
        this.updateShellLayers(1.0);
        this.restingOrder = this.computeRestingOrder();
    }

    select(index: number | null) {
        const i = index !== null && index >= 0 && index < this.n ? index : null;
        if (i === this.selected) return;
        this.selected = i;
        this.selectedNeighbors = i !== null ? this.adjacency[i] : new Set();
        this.uniforms.uSelected.value = i ?? -1;
        this.computeTargets();
        this.computeStateTargets();
        // I correlati si avvicinano uno dopo l'altro, dal più vicino al più lontano
        const sel = i;
        this.startMove(1.1, sel === null ? undefined : j => {
            if (!this.selectedNeighbors.has(j)) return 0;
            const d = this.baseDirs[j * 3] * this.baseDirs[sel * 3] + this.baseDirs[j * 3 + 1] * this.baseDirs[sel * 3 + 1] + this.baseDirs[j * 3 + 2] * this.baseDirs[sel * 3 + 2];
            return clamp((1 - d) * 0.25, 0, DELAY_MAX * 0.6);
        });
        this.startState(0.6);
        this.updateShellLayers(0.6);
        if (i !== null) {
            this.recenter(1.2);
            this.rotateToFront(i, 1.2);
            this.tweenCamera({ focusMul: 0.97 }, 1.2);
        } else {
            this.recenter(1.0);
            this.tweenCamera({ focusMul: 1 }, 1.0);
        }
        this.touch();
    }

    /** Nodo con il focus da tastiera: anello visibile, etichetta e rotazione se è sul retro */
    setKeyboardFocus(index: number | null) {
        const i = index !== null && index >= 0 && index < this.n ? index : null;
        if (i === this.focused) return;
        this.focused = i;
        this.uniforms.uFocus.value = i ?? -1;
        if (i !== null && this.frame.facing[i] < 0.45) this.rotateToFront(i, 0.7);
        this.touch();
    }

    setQuery(matches: Set<number> | null) {
        if (matches === this.matches) return; // es. null → null al montaggio: non interrompe l'ingresso
        this.matches = matches;
        this.computeStateTargets();
        this.startState(0.45);
    }

    setEdgeTypes(types: Set<string>) {
        this.edgeTypes = new Set(types);
        const mask = this.uniforms.uTypeMask.value as THREE.Vector3;
        this.maskTween?.kill();
        const target = { x: types.has('thematic') ? 1 : 0, y: types.has('stylistic') ? 1 : 0, z: types.has('contrast') ? 1 : 0 };
        if (this.reducedMotion) { mask.set(target.x, target.y, target.z); }
        else this.maskTween = gsap.to(mask, { ...target, duration: 0.5, ease: 'power2.out', onUpdate: () => { this.dirty = true; } });

        // Nuovo layout partendo dalle direzioni attuali: i nodi scivolano nelle nuove posizioni
        const previous = new Map<number, [number, number, number]>();
        this.nodes.forEach((nd, i) => previous.set(nd.id, [this.baseDirs[i * 3], this.baseDirs[i * 3 + 1], this.baseDirs[i * 3 + 2]]));
        this.baseDirs = computeSphereLayout(this.nodes, this.edges, { previous, edgeTypes: this.edgeTypes });
        this.computeTargets();
        this.startMove(1.3, i => clamp(hash01(this.nodes[i].id, 11) * 0.25, 0, DELAY_MAX));
        this.extendAnim(0.6);
    }

    /** Spazio occupato dal pannello di dettaglio: la sfera si sposta nell'area libera */
    setPanelInset(right: number, bottom: number) {
        if (right === this.panelRight && bottom === this.panelBottom) return;
        this.panelRight = right;
        this.panelBottom = bottom;
        this.tweenCamera({ shiftX: right / 2, shiftY: bottom / 2 }, 0.8);
    }

    setReducedMotion(reduced: boolean) {
        this.reducedMotion = reduced;
        if (reduced) { this.angularVel.set(0, 0, 0); this.autoFactor = 0; }
        this.uniforms.uPulse.value = reduced ? 0 : 1;
        this.dirty = true;
    }

    getShell() { return this.activeShell; }

    /** Attiva o disattiva gusci di vetro e foschia per strati */
    setDepthEffects(on: boolean) {
        if (on === this.depthOn) return;
        this.depthOn = on;
        this.updateShellLayers(0.4);
    }

    /** Da chiamare quando cambia il testo delle etichette (es. spunta dei film visti) */
    invalidateLabelSizes() {
        this.labels.invalidateSizes();
        this.dirty = true;
    }

    /** Posizione a schermo (px nel contenitore) e visibilità di un nodo, per la navigazione da tastiera */
    getScreenInfo(i: number) {
        return { x: this.frame.sx[i], y: this.frame.sy[i], facing: this.frame.facing[i], visible: this.frame.vis[i] > 0.5 };
    }

    /**
     * Navigazione spaziale: il nodo visibile più vicino nella direzione (dx, dy) a schermo.
     * Preferisce i nodi rivolti verso la camera.
     */
    findInDirection(from: number, dx: number, dy: number): number | null {
        const fx = this.frame.sx[from], fy = this.frame.sy[from];
        let best: number | null = null, bestScore = Infinity;
        for (let j = 0; j < this.n; j++) {
            if (j === from || this.frame.vis[j] < 0.5 || this.frame.facing[j] < -0.1) continue;
            const ox = this.frame.sx[j] - fx, oy = this.frame.sy[j] - fy;
            const dist = Math.hypot(ox, oy);
            if (dist < 1) continue;
            const cos = (ox * dx + oy * dy) / dist;
            if (cos < 0.35) continue;
            const score = dist * (1 + (1 - cos) * 2.5) * (1.4 - this.frame.facing[j] * 0.4);
            if (score < bestScore) { bestScore = score; best = j; }
        }
        return best;
    }

    dispose() {
        this.disposed = true;
        gsap.ticker.remove(this.tick);
        [this.rotTween, this.moveTween, this.stateTween, this.hoverTween, this.camTween, this.zoomTween, this.maskTween, this.recenterTween].forEach(t => t?.kill());
        if (this.wheelTimer) clearTimeout(this.wheelTimer);
        this.resizeObserver.disconnect();
        this.intersectionObserver.disconnect();
        this.canvas.removeEventListener('pointerdown', this.onPointerDown);
        this.canvas.removeEventListener('pointermove', this.onPointerMove);
        this.canvas.removeEventListener('pointerup', this.onPointerUp);
        this.canvas.removeEventListener('pointercancel', this.onPointerUp);
        this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
        this.canvas.removeEventListener('wheel', this.onWheel);
        this.container.removeEventListener('pointerdown', this.onLabelPointerDown);
        this.container.removeEventListener('pointerover', this.onLabelPointerOver);
        this.container.removeEventListener('pointerout', this.onLabelPointerOut);
        document.body.classList.remove('dragging');
        this.disposeGpuData();
        this.shellTween?.kill();
        this.shellMeshes.forEach(m => { m.geometry.dispose(); (m.material as THREE.Material).dispose(); });
        this.pathGeometry.dispose();
        this.pathMaterial.dispose();
        this.nextGeometry.dispose();
        this.nextMaterial.dispose();
        this.revealTween?.kill();
        this.nodeMaterial.dispose();
        this.edgeMaterial.dispose();
        this.renderer.dispose();
    }

    // ───────────────────────────── Dati e GPU ─────────────────────────────

    private allocate(n: number) {
        const sameSize = n === this.n && this.texPosFrom;
        this.n = n;
        if (!sameSize) {
            this.disposeGpuData();
            const rows = Math.max(1, Math.ceil(n / TEX_W));
            this.texPosFrom = makeTexture(rows);
            this.texPosTo = makeTexture(rows);
            this.texStyle = makeTexture(rows);
            this.texStateFrom = makeTexture(rows);
            this.texStateTo = makeTexture(rows);
            this.texJourney = makeTexture(rows);
            this.uniforms.tPosFrom.value = this.texPosFrom.tex;
            this.uniforms.tPosTo.value = this.texPosTo.tex;
            this.uniforms.tStyle.value = this.texStyle.tex;
            this.uniforms.tStateFrom.value = this.texStateFrom.tex;
            this.uniforms.tStateTo.value = this.texStateTo.tex;
            this.uniforms.tJourney.value = this.texJourney.tex;

            this.localPos = new Float32Array(n * 3);
            this.curState = new Float32Array(n * 3);
            this.targetPos = new Float32Array(n * 3);
            this.stateTarget = new Float32Array(n * 3);
            this.worldZ = new Float32Array(n);
            this.sortZ = new Float32Array(n);
            this.frame = {
                sx: new Float32Array(n), sy: new Float32Array(n), facing: new Float32Array(n),
                radiusPx: new Float32Array(n), vis: new Float32Array(n), emph: new Float32Array(n),
            };
            this.order = Array.from({ length: n }, (_, i) => i);
            this.labels.resize(n);

            // Un quad per nodo, disegnato con instancing; aNode = indice del nodo in quello slot
            const geo = new THREE.InstancedBufferGeometry();
            geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
            geo.setIndex([0, 1, 2, 0, 2, 3]);
            this.nodeOrder = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
            this.nodeOrder.setUsage(THREE.DynamicDrawUsage);
            geo.setAttribute('aNode', this.nodeOrder);
            geo.instanceCount = n;
            this.nodeGeometry = geo;
            this.nodeMesh = new THREE.Mesh(geo, this.nodeMaterial);
            this.nodeMesh.frustumCulled = false;
            this.nodeMesh.renderOrder = 2;
            this.group.add(this.nodeMesh);
        }
    }

    private disposeGpuData() {
        [this.texPosFrom, this.texPosTo, this.texStyle, this.texStateFrom, this.texStateTo, this.texJourney].forEach(t => t?.tex.dispose());
        if (this.nodeMesh) this.group.remove(this.nodeMesh);
        this.nodeGeometry?.dispose();
        if (this.edgeMesh) this.group.remove(this.edgeMesh);
        this.edgeGeometry?.dispose();
        this.nodeMesh = null;
        this.edgeMesh = null;
        this.nodeGeometry = null;
        this.edgeGeometry = null;
    }

    private buildEdges() {
        if (this.edgeMesh) this.group.remove(this.edgeMesh);
        this.edgeGeometry?.dispose();
        const E = this.edges.length;
        const verts = E * EDGE_SEGMENTS * 2;
        const pos = new Float32Array(verts * 3);
        const meta = new Float32Array(verts * 2);
        let k = 0;
        this.edges.forEach(e => {
            const type = TYPE_INDEX[e.type] ?? 1;
            const w = e.weight ?? 1;
            for (let s = 0; s < EDGE_SEGMENTS; s++) {
                for (const t of [s / EDGE_SEGMENTS, (s + 1) / EDGE_SEGMENTS]) {
                    pos[k * 3] = e.from; pos[k * 3 + 1] = e.to; pos[k * 3 + 2] = t;
                    meta[k * 2] = type; meta[k * 2 + 1] = w;
                    k++;
                }
            }
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('aMeta', new THREE.BufferAttribute(meta, 2));
        this.edgeGeometry = geo;
        this.edgeMesh = new THREE.LineSegments(geo, this.edgeMaterial);
        this.edgeMesh.frustumCulled = false;
        this.edgeMesh.renderOrder = 1;
        this.group.add(this.edgeMesh);
    }

    private updateStyle() {
        this.relevance = computeRelevance(this.nodes, this.edges);
        this.sizes = new Float32Array(this.n);
        const style = this.texStyle!.data;
        this.nodes.forEach((nd, i) => {
            const base = SHELL_RGB[nd.shell] ?? SHELL_RGB[2];
            const c = nd.interaction === 'ignored'
                ? base.map((v, k) => v + (IGNORED_RGB[k] - v) * 0.6)
                : base;
            this.sizes[i] = nodeSize(this.relevance[i]);
            style[i * 4] = c[0]; style[i * 4 + 1] = c[1]; style[i * 4 + 2] = c[2];
            style[i * 4 + 3] = this.sizes[i];
        });
        this.texStyle!.tex.needsUpdate = true;
        this.restingOrder = this.computeRestingOrder();
    }

    private computeRestingOrder() {
        return this.nodes
            .map((nd, i) => i)
            .filter(i => this.nodes[i].shell === this.activeShell && this.relevance[i] >= LABEL_RELEVANCE_THRESHOLD * (this.activeShell === 0 ? 1 : 0.6))
            .sort((a, b) => this.relevance[b] - this.relevance[a]);
    }

    private orientTowardPillars() {
        const c = new THREE.Vector3();
        this.nodes.forEach((nd, i) => {
            if (nd.shell === 0) c.add(this.v.fromArray(this.baseDirs, i * 3));
        });
        this.group.quaternion.identity();
        if (c.length() > 0.2) this.group.quaternion.setFromUnitVectors(c.normalize(), FRONT);
        // Leggera inclinazione: la sfera si legge meglio vista un po' dall'alto
        this.group.quaternion.premultiply(this.q.setFromAxisAngle(this.axis.set(1, 0, 0), 0.18));
    }

    /**
     * Posizioni di arrivo: layout di base (con i correlati del nodo selezionato avvicinati),
     * poi separazione minima tra i nodi perché non si sovrappongano, né nello stesso guscio
     * né tra gusci diversi visti di fronte. Il film selezionato resta fermo.
     */
    private computeTargets() {
        const sel = this.selected;
        const focused = sel !== null ? focusLayout(this.baseDirs, sel, this.selectedNeighbors, 0.42) : this.baseDirs;
        const rSel = sel !== null ? SHELL_RADII[this.nodes[sel].shell] ?? 1 : 0;
        const radii = new Float32Array(this.n);
        const angRadius = new Float32Array(this.n);
        for (let i = 0; i < this.n; i++) {
            let r: number = SHELL_RADII[this.nodes[i].shell] ?? SHELL_RADII[2];
            // Con un film aperto i collegati si avvicinano nella direzione ma restano sul proprio
            // guscio (appena un po' verso quello del film): la concentricità resta leggibile,
            // i Scoperta stanno "sopra" gli Affinità che stanno sopra i Pilastri
            if (sel !== null && this.selectedNeighbors.has(i)) r = r + (rSel - r) * 0.15;
            radii[i] = r;
            // Ingombro del nodo visto dal centro: nucleo + anelli (visto, prossima tappa, selezione)
            angRadius[i] = ((this.sizes[i] || 0.03) * (i === sel ? 1.9 : 1.55)) / r;
        }
        const dirs = separateDirections(focused, angRadius, { pinned: sel, iterations: 40 });
        for (let i = 0; i < this.n; i++) {
            const r = radii[i];
            this.targetPos[i * 3] = dirs[i * 3] * r;
            this.targetPos[i * 3 + 1] = dirs[i * 3 + 1] * r;
            this.targetPos[i * 3 + 2] = dirs[i * 3 + 2] * r;
        }
    }

    /** Enfasi, visibilità e scala di arrivo di ogni nodo */
    private computeStateTargets() {
        const active = this.activeShell;
        for (let i = 0; i < this.n; i++) {
            const shell = this.nodes[i].shell;
            let vis = shell <= active ? 1 : 0;
            let emph = shell === active ? 1 : 0.5;
            let scale = shell === active ? 1 : 0.72;
            if (this.selected !== null) {
                if (i === this.selected || this.selectedNeighbors.has(i)) {
                    vis = 1; emph = 1; scale = Math.max(scale, 0.9);
                } else {
                    emph = 0.12;
                }
            } else if (this.matches) {
                if (this.matches.has(i)) { vis = 1; emph = 1; scale = Math.max(scale, 0.85); }
                else emph = 0.15;
            }
            // Il percorso resta sempre leggibile: tappe, "Sei qui" e prossime tappe sono visibili
            // in ogni guscio (senza selezione né ricerca anche ben evidenti)
            if (this.journeyNodes.has(i) || this.journeyNext.has(i)) {
                vis = 1;
                scale = Math.max(scale, 0.85);
                if (this.selected === null && !this.matches) emph = Math.max(emph, 0.9);
            }
            if (this.nodes[i].interaction === 'ignored') {
                // "Ignora": il film esce dalla sfera con una dissolvenza (startState); al prossimo
                // caricamento il server lo sostituisce. I pilastri restano, solo attenuati.
                if (shell === 0) emph *= 0.6;
                else { vis = 0; emph = 0; }
            }
            // Legenda: guscio isolato, gli altri restano sullo sfondo
            if (this.isolated !== null && shell !== this.isolated && i !== this.selected) emph = Math.min(emph, 0.15);
            if (vis === 0) scale = 0.3;
            this.stateTarget[i * 3] = emph;
            this.stateTarget[i * 3 + 1] = vis;
            this.stateTarget[i * 3 + 2] = scale;
        }
    }

    // ───────────────────────────── Transizioni ─────────────────────────────

    /** Posizione locale (nel gruppo) del nodo i adesso: copia di nodePos() nello shader */
    private posAt(i: number, out: number[]) {
        const f = this.texPosFrom!.data, t = this.texPosTo!.data;
        const o = i * 4;
        const lt = localT(this.uniforms.uMoveT.value, f[o + 3]);
        const rf = Math.hypot(f[o], f[o + 1], f[o + 2]) || 1e-5;
        const rt = Math.hypot(t[o], t[o + 1], t[o + 2]) || 1e-5;
        slerpDir(f[o] / rf, f[o + 1] / rf, f[o + 2] / rf, t[o] / rt, t[o + 1] / rt, t[o + 2] / rt, lt, out);
        const r = rf + (rt - rf) * lt;
        out[0] *= r; out[1] *= r; out[2] *= r;
    }

    /** Stato del nodo i adesso: copia di nodeState() nello shader */
    private stateAt(i: number, out: number[]) {
        const f = this.texStateFrom!.data, t = this.texStateTo!.data;
        const o = i * 4;
        const lt = localT(this.uniforms.uStateT.value, f[o + 3]);
        out[0] = f[o] + (t[o] - f[o]) * lt;
        out[1] = f[o + 1] + (t[o + 1] - f[o + 1]) * lt;
        out[2] = f[o + 2] + (t[o + 2] - f[o + 2]) * lt;
    }

    private startMove(duration: number, delay?: (i: number) => number, fromPrepared = false) {
        const from = this.texPosFrom!.data, to = this.texPosTo!.data;
        for (let i = 0; i < this.n; i++) {
            const o = i * 4;
            if (!fromPrepared) {
                this.posAt(i, this.tmp3);
                from[o] = this.tmp3[0]; from[o + 1] = this.tmp3[1]; from[o + 2] = this.tmp3[2];
            }
            from[o + 3] = delay ? clamp(delay(i), 0, DELAY_MAX) : 0;
        }
        for (let i = 0; i < this.n; i++) {
            const o = i * 4;
            to[o] = this.targetPos[i * 3]; to[o + 1] = this.targetPos[i * 3 + 1]; to[o + 2] = this.targetPos[i * 3 + 2];
        }
        this.texPosFrom!.tex.needsUpdate = true;
        this.texPosTo!.tex.needsUpdate = true;
        this.moveTween?.kill();
        const u = this.uniforms.uMoveT;
        u.value = 0;
        if (this.reducedMotion || duration <= 0) { u.value = 1; this.dirty = true; return; }
        this.moveTween = gsap.to(u, { value: 1, duration, ease: 'none' });
        this.extendAnim(duration);
    }

    private startState(duration: number, delay?: (i: number) => number, fromPrepared = false) {
        const from = this.texStateFrom!.data, to = this.texStateTo!.data;
        for (let i = 0; i < this.n; i++) {
            const o = i * 4;
            if (!fromPrepared) {
                this.stateAt(i, this.tmp3);
                from[o] = this.tmp3[0]; from[o + 1] = this.tmp3[1]; from[o + 2] = this.tmp3[2];
            }
        }
        // Il ritardo può dipendere dallo stato corrente: si calcola dopo lo snapshot
        for (let i = 0; i < this.n; i++) {
            const o = i * 4;
            from[o + 3] = delay && !this.reducedMotion ? clamp(delay(i), 0, DELAY_MAX) : 0;
            to[o] = this.stateTarget[i * 3]; to[o + 1] = this.stateTarget[i * 3 + 1]; to[o + 2] = this.stateTarget[i * 3 + 2];
        }
        this.texStateFrom!.tex.needsUpdate = true;
        this.texStateTo!.tex.needsUpdate = true;
        this.stateTween?.kill();
        const u = this.uniforms.uStateT;
        u.value = 0;
        // Con "riduci movimento" restano solo brevi dissolvenze
        const d = this.reducedMotion ? Math.min(duration, 0.15) : duration;
        if (d <= 0) { u.value = 1; this.dirty = true; return; }
        this.stateTween = gsap.to(u, { value: 1, duration: d, ease: 'none' });
        this.extendAnim(d);
    }

    private rotateToFront(i: number, duration: number) {
        this.v.fromArray(this.targetPos, i * 3).normalize().applyQuaternion(this.group.quaternion);
        const start = this.group.quaternion.clone();
        const target = new THREE.Quaternion().setFromUnitVectors(this.v, FRONT).multiply(start);
        this.angularVel.set(0, 0, 0);
        this.rotTween?.kill();
        if (this.reducedMotion) { this.group.quaternion.copy(target); this.dirty = true; return; }
        const proxy = { t: 0 };
        this.rotTween = gsap.to(proxy, {
            t: 1, duration, ease: 'power3.inOut',
            onUpdate: () => { this.group.quaternion.slerpQuaternions(start, target, proxy.t); },
            onComplete: () => { this.rotTween = null; },
        });
        this.extendAnim(duration);
    }

    private tweenCamera(vars: Partial<CameraState>, duration: number) {
        if (this.reducedMotion) { Object.assign(this.cam, vars); this.dirty = true; return; }
        gsap.to(this.cam, { ...vars, duration, ease: 'power2.inOut', overwrite: 'auto' });
        this.extendAnim(duration);
    }

    private setHovered(i: number | null) {
        if (i === this.hovered) return;
        this.hovered = i;
        this.callbacks.onHover?.(i);
        this.canvas.style.cursor = i !== null ? 'pointer' : '';
        this.hoverTween?.kill();
        const u = this.uniforms.uHoverT;
        if (i !== null) {
            this.hoverNeighbors = this.adjacency[i];
            const to = this.texPosTo!.data;
            for (let j = 0; j < this.n; j++) to[j * 4 + 3] = j === i || this.hoverNeighbors.has(j) ? 1 : 0;
            this.texPosTo!.tex.needsUpdate = true;
            this.uniforms.uHover.value = i;
            this.hoverTween = gsap.to(u, { value: 1, duration: this.reducedMotion ? 0.1 : 0.25, ease: 'power2.out' });
        } else {
            this.hoverNeighbors = new Set();
            this.hoverTween = gsap.to(u, {
                value: 0, duration: this.reducedMotion ? 0.1 : 0.35, ease: 'power2.out',
                onComplete: () => { if (this.hovered === null) this.uniforms.uHover.value = -1; },
            });
        }
        this.extendAnim(0.4);
        this.touch();
    }

    private extendAnim(seconds: number) {
        this.animUntil = Math.max(this.animUntil, performance.now() + seconds * 1000 + 80);
        this.dirty = true;
    }

    private touch() {
        this.lastInteraction = performance.now();
        this.dirty = true;
    }

    // ───────────────────────────── Camera e dimensioni ─────────────────────────────

    private shellDistance(shell: number) {
        const r = SHELL_RADII[shell] ?? SHELL_RADII[2];
        const tanH = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
        const aspect = this.width / this.height;
        // Margine verticale per header e pannelli; in verticale (mobile) conta la larghezza
        // Margine generoso: la sfera intera (anche il bordo del guscio) resta nello schermo
        return Math.max((r * 1.55) / tanH, (r * 1.32) / (tanH * aspect));
    }

    private resize() {
        const rect = this.container.getBoundingClientRect();
        const w = Math.max(1, Math.round(rect.width)), h = Math.max(1, Math.round(rect.height));
        if (w === this.width && h === this.height) return;
        this.width = w;
        this.height = h;
        this.renderer.setSize(w, h, false);
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.pathMaterial?.resolution.set(w, h);
        if (this.uniforms) this.uniforms.uViewH.value = h;
        this.nextMaterial?.resolution.set(w, h);
        this.labels.invalidateSizes();
        if (this.n) gsap.set(this.cam, { dist: this.shellDistance(this.activeShell) });
        this.restingOrder = this.computeRestingOrder();
        this.dirty = true;
    }

    // ───────────────────────────── Input ─────────────────────────────

    private localXY(e: { clientX: number; clientY: number }) {
        const r = this.canvas.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    /** Indice del nodo dell'etichetta sotto l'evento (attributo data-sv2-label), o null */
    private labelIndexOf(e: Event): number | null {
        const el = (e.target as Element | null)?.closest?.('[data-sv2-label]');
        if (!el || !this.container.contains(el)) return null;
        const i = Number(el.getAttribute('data-sv2-label'));
        return Number.isInteger(i) && i >= 0 && i < this.n ? i : null;
    }

    /**
     * Pressione su un'etichetta: è una pressione sulla sfera (stessa soglia di trascinamento,
     * il trascinamento ruota la sfera); se non diventa un trascinamento apre il film
     * dell'etichetta, come il clic sul nodo. La cattura passa al canvas, che riceve il resto.
     */
    private onLabelPointerDown = (e: PointerEvent) => {
        const i = this.labelIndexOf(e);
        if (i === null) return;
        e.preventDefault(); // niente selezione del testo né focus
        this.onPointerDown(e, i);
    };

    private onLabelPointerOver = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse' || this.pointers.size) return;
        const i = this.labelIndexOf(e);
        if (i === null) return;
        this.labelHover = i;
        this.hoverPoint = null;
        this.setHovered(i);
    };

    private onLabelPointerOut = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse' || this.labelHover === null) return;
        const to = (e.relatedTarget as Element | null)?.closest?.('[data-sv2-label]');
        if (to && Number(to.getAttribute('data-sv2-label')) === this.labelHover) return;
        this.labelHover = null;
        if (e.relatedTarget !== this.canvas) this.setHovered(null);
    };

    private onPointerDown = (e: PointerEvent, label: number | null = null) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        try { this.canvas.setPointerCapture(e.pointerId); } catch { /* puntatore già rilasciato: si prosegue senza cattura */ }
        const p = this.localXY(e);
        this.pointers.set(e.pointerId, p);
        if (this.pointers.size === 1) {
            this.down = { x: p.x, y: p.y, type: e.pointerType, t: e.timeStamp, label };
            this.lastMove = { x: p.x, y: p.y, t: e.timeStamp };
            this.dragging = false;
            this.wasPinch = false;
            // La pressione ferma inerzia e rotazioni in corso: il nodo resta dov'è
            this.angularVel.set(0, 0, 0);
        } else if (this.pointers.size === 2) {
            const [a, b] = Array.from(this.pointers.values());
            this.pinchStart = Math.hypot(a.x - b.x, a.y - b.y) || 1;
            this.pinchRatio = 1;
            this.wasPinch = true;
            this.dragging = false;
        }
        this.touch();
    };

    private onPointerMove = (e: PointerEvent) => {
        const p = this.localXY(e);
        if (!this.pointers.has(e.pointerId)) {
            if (e.pointerType === 'mouse') this.hoverPoint = p;
            this.dirty = true;
            return;
        }
        this.pointers.set(e.pointerId, p);

        if (this.pointers.size >= 2) {
            const [a, b] = Array.from(this.pointers.values());
            this.pinchRatio = (Math.hypot(a.x - b.x, a.y - b.y) || 1) / this.pinchStart;
            this.zoomTween?.kill();
            this.cam.zoomMul = clamp(1 / this.pinchRatio, 0.65, 1.5);
            this.touch();
            return;
        }
        if (!this.down || this.wasPinch) return;
        if (!this.dragging) {
            const threshold = DRAG_THRESHOLD[this.down.type as keyof typeof DRAG_THRESHOLD] ?? 6;
            if (Math.hypot(p.x - this.down.x, p.y - this.down.y) <= threshold) return;
            this.dragging = true;
            this.rotTween?.kill();
            this.rotTween = null;
            document.body.classList.add('dragging');
            if (this.hovered !== null) this.setHovered(null);
        }
        const dx = p.x - this.lastMove.x, dy = p.y - this.lastMove.y;
        const dt = Math.max((e.timeStamp - this.lastMove.t) / 1000, 1 / 240);
        this.rotateBy(dx, dy, dt);
        this.lastMove = { x: p.x, y: p.y, t: e.timeStamp };
        this.touch();
    };

    private onPointerUp = (e: PointerEvent) => {
        if (!this.pointers.has(e.pointerId)) return;
        const p = this.localXY(e);
        this.pointers.delete(e.pointerId);
        if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);

        if (this.wasPinch) {
            if (this.pointers.size === 0) this.endZoomGesture(this.pinchRatio > 1.25 ? -1 : this.pinchRatio < 0.8 ? 1 : 0);
            this.down = null;
            return;
        }
        if (this.pointers.size > 0) return;
        const wasDragging = this.dragging;
        this.dragging = false;
        document.body.classList.remove('dragging');
        if (wasDragging) {
            // Inerzia solo se il dito/mouse si muoveva al momento del rilascio
            if (e.timeStamp - this.lastMove.t > 90 || this.reducedMotion) this.angularVel.set(0, 0, 0);
        } else if (this.down && e.type === 'pointerup') {
            this.callbacks.onSelect?.(this.down.label ?? this.pick(p.x, p.y, this.down.type));
        }
        this.down = null;
        this.touch();
    };

    private onPointerLeave = (e: PointerEvent) => {
        if (e.pointerType === 'mouse' && !this.pointers.size) {
            this.hoverPoint = null;
            this.setHovered(null);
        }
    };

    private onWheel = (e: WheelEvent) => {
        // La rotella normale scorre la pagina; ctrl/⌘ + rotella (o il pizzico del trackpad) cambia guscio
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();
        this.wheelAcc += e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0025);
        this.zoomTween?.kill();
        this.cam.zoomMul = clamp(1 + this.wheelAcc * 0.35, 0.65, 1.5);
        this.touch();
        if (this.wheelTimer) clearTimeout(this.wheelTimer);
        if (Math.abs(this.wheelAcc) > 1) {
            this.endZoomGesture(this.wheelAcc > 0 ? 1 : -1);
            return;
        }
        this.wheelTimer = setTimeout(() => this.endZoomGesture(0), 180);
    };

    /** Fine di pizzico/rotella: eventuale cambio di guscio e ritorno morbido dello zoom */
    private endZoomGesture(direction: number) {
        this.wheelAcc = 0;
        if (this.wheelTimer) { clearTimeout(this.wheelTimer); this.wheelTimer = null; }
        const next = clamp(this.activeShell + direction, 0, SHELL_RADII.length - 1);
        if (direction !== 0 && next !== this.activeShell) this.callbacks.onShellRequest?.(next);
        this.zoomTween?.kill();
        if (this.reducedMotion) { this.cam.zoomMul = 1; this.dirty = true; return; }
        this.zoomTween = gsap.to(this.cam, { zoomMul: 1, duration: 0.6, ease: 'power3.out' });
        this.extendAnim(0.6);
    }

    private rotateBy(dx: number, dy: number, dt: number) {
        const len = Math.hypot(dx, dy);
        if (len < 1e-3) return;
        const angle = len * ROT_PER_PX;
        this.axis.set(dy / len, dx / len, 0);
        this.q.setFromAxisAngle(this.axis, angle);
        this.applyRotation(this.q);
        // Velocità angolare (rad/s) per l'inerzia, con un po' di smorzamento del rumore
        const speed = angle / dt;
        this.angularVel.lerp(this.v.copy(this.axis).multiplyScalar(speed), 0.5);
        if (this.angularVel.length() > 9) this.angularVel.setLength(9);
    }

    /**
     * Ruota la sfera. Con un film selezionato il centro di rotazione è il film: resta
     * fermo dov'è e il resto della sfera gli gira attorno (la posizione del gruppo
     * compensa la rotazione). Senza selezione si ruota attorno al centro della sfera.
     */
    private applyRotation(q: THREE.Quaternion) {
        const pivot = this.selected;
        if (pivot === null) {
            this.group.quaternion.premultiply(q);
            return;
        }
        const local = this.pivotLocal.fromArray(this.localPos, pivot * 3);
        const world = this.pivotWorld.copy(local).applyQuaternion(this.group.quaternion).add(this.group.position);
        this.group.quaternion.premultiply(q);
        this.group.position.copy(world).sub(local.applyQuaternion(this.group.quaternion));
    }

    /**
     * Gusci visibili come sfere di vetro (fino a quello attivo) e foschia per strati.
     * Con un film aperto i gusci si attenuano un po' per non disturbare il gruppo.
     */
    private updateShellLayers(duration: number) {
        // Gusci mostrati: fino a quello attivo e, con un film aperto, fino al più esterno dei suoi collegati
        let outer = this.activeShell;
        if (this.selected !== null) {
            outer = Math.max(outer, this.nodes[this.selected]?.shell ?? 0);
            this.selectedNeighbors.forEach(j => { outer = Math.max(outer, this.nodes[j]?.shell ?? 0); });
        }
        const target = SHELL_RADII.map((_, s) => {
            const base = this.depthOn && s <= outer ? (this.selected !== null ? 0.55 : 1) : 0;
            return this.isolated !== null && s !== this.isolated ? base * 0.15 : base;
        });
        const vis = this.uniforms.uShellVis.value as THREE.Vector3;
        this.shellTween?.kill();
        const proxy = { a0: this.shellAlpha[0].value, a1: this.shellAlpha[1].value, a2: this.shellAlpha[2].value };
        const apply = () => {
            this.shellAlpha[0].value = proxy.a0; this.shellAlpha[1].value = proxy.a1; this.shellAlpha[2].value = proxy.a2;
            vis.set(proxy.a0, proxy.a1, proxy.a2);
            this.dirty = true;
        };
        if (this.reducedMotion || duration <= 0) {
            proxy.a0 = target[0]; proxy.a1 = target[1]; proxy.a2 = target[2];
            apply();
            return;
        }
        this.shellTween = gsap.to(proxy, { a0: target[0], a1: target[1], a2: target[2], duration, ease: 'power2.inOut', onUpdate: apply });
        this.extendAnim(duration);
    }

    /** Riporta il centro della sfera al centro della scena (dopo una rotazione attorno a un film) */
    private recenter(duration: number) {
        this.recenterTween?.kill();
        if (this.reducedMotion || duration <= 0) { this.group.position.set(0, 0, 0); this.dirty = true; return; }
        this.recenterTween = gsap.to(this.group.position, { x: 0, y: 0, z: 0, duration, ease: 'power3.inOut' });
        this.extendAnim(duration);
    }

    /** Nodo più vicino al punto (px), tra quelli visibili e rivolti verso la camera */
    private pick(x: number, y: number, pointerType: string): number | null {
        const touch = pointerType === 'touch';
        let best: number | null = null, bestScore = Infinity;
        for (let i = 0; i < this.n; i++) {
            if (this.frame.vis[i] < 0.5 || this.frame.facing[i] < -0.3) continue;
            if (this.isolated !== null && this.nodes[i].shell !== this.isolated && i !== this.selected) continue;
            const d = Math.hypot(this.frame.sx[i] - x, this.frame.sy[i] - y);
            // Area di tocco invisibile di almeno 44×44 px attorno al pallino (raggio 22)
            const r = touch ? Math.max(this.frame.radiusPx[i] + 8, 22) : Math.max(this.frame.radiusPx[i], 5) + 6;
            if (d > r) continue;
            // A parità di distanza vince il nodo più vicino alla camera
            const score = d / r - this.frame.facing[i] * 0.15;
            if (score < bestScore) { bestScore = score; best = i; }
        }
        return best;
    }

    // ───────────────────────────── Loop ─────────────────────────────

    private tick = (_time: number, deltaMs: number) => {
        if (this.disposed || !this.inView || this.n === 0) return;
        const now = performance.now();
        const dt = Math.min(deltaMs / 1000, 0.05);

        // Inerzia e rotazione automatica (dipendono dal tempo, non dai frame: uguali a 60 e 120 Hz)
        if (!this.dragging && !this.rotTween) {
            const speed = this.angularVel.length();
            if (speed > 0.002 && !this.reducedMotion) {
                this.axis.copy(this.angularVel).divideScalar(speed);
                this.applyRotation(this.q.setFromAxisAngle(this.axis, speed * dt));
                this.angularVel.multiplyScalar(Math.exp(-dt * INERTIA_DAMPING));
                this.dirty = true;
            } else {
                this.angularVel.set(0, 0, 0);
            }
        }
        // Con un percorso la sfera è una mappa: resta ferma su "Sei qui" invece di girare da sola
        const wantAuto = !this.reducedMotion && this.selected === null && this.hovered === null && this.focused === null
            && this.pointers.size === 0 && !this.rotTween && now - this.lastInteraction > 1800
            && (this.journey?.current ?? null) === null;
        this.autoFactor += ((wantAuto ? 1 : 0) - this.autoFactor) * Math.min(1, dt * 1.2);
        if (this.autoFactor > 0.002) {
            this.group.quaternion.premultiply(this.q.setFromAxisAngle(Y_AXIS, AUTO_SPEED * this.autoFactor * dt));
            this.dirty = true;
        }

        // Percorso animato: "Sei qui" pulsa, il tratteggio verso le prossime tappe scorre
        if (!this.reducedMotion && this.journey && (this.journey.current !== null || this.journeyNext.size)) {
            this.uniforms.uTime.value += dt;
            this.nextMaterial.dashOffset -= dt * 0.08;
            this.dirty = true;
        }

        if (!this.dirty && now > this.animUntil) return;
        this.dirty = false;

        this.updateCamera();
        this.updateFrame();
        this.updatePath();
        if (this.hoverPoint && this.pointers.size === 0 && this.labelHover === null) {
            this.setHovered(this.pick(this.hoverPoint.x, this.hoverPoint.y, 'mouse'));
        }
        this.sortByDepth();
        this.labels.update(this.frame, {
            width: this.width,
            height: this.height,
            selected: this.selected,
            hovered: this.hovered,
            focused: this.focused,
            related: this.selected !== null ? this.selectedNeighbors : this.hoverNeighbors,
            matches: this.matches,
            resting: this.restingOrder,
            relevance: this.relevance,
            budget: restingLabelBudget(this.width),
            panelRight: this.panelRight,
            panelBottom: this.panelBottom,
            headerSafe: this.width <= 768 ? 64 : 84,
            bottomSafe: this.bottomSafe,
            here: this.journey?.current ?? null,
            next: this.journeyNext,
        });
        this.renderer.render(this.scene, this.camera);
    };

    private updateCamera() {
        const c = this.cam;
        this.camera.position.set(0, 0, c.dist * c.zoomMul * c.focusMul);
        if (Math.abs(c.shiftX) > 0.5 || Math.abs(c.shiftY) > 0.5) {
            this.camera.setViewOffset(this.width, this.height, c.shiftX, c.shiftY, this.width, this.height);
        } else if (this.camera.view?.enabled) {
            this.camera.clearViewOffset();
        }
        this.camera.updateMatrixWorld();
    }

    /** Proietta i nodi: posizione a schermo, orientamento, raggio in px, stato corrente */
    private updateFrame() {
        const moving = this.uniforms.uMoveT.value < 1;
        const changing = this.uniforms.uStateT.value < 1;
        const qx = this.group.quaternion;
        const camZ = this.camera.position.z;
        const proj = this.camera.projectionMatrix.elements;
        const halfH = this.height / 2;
        for (let i = 0; i < this.n; i++) {
            if (moving) {
                this.posAt(i, this.tmp3);
                this.localPos[i * 3] = this.tmp3[0]; this.localPos[i * 3 + 1] = this.tmp3[1]; this.localPos[i * 3 + 2] = this.tmp3[2];
            } else {
                const t = this.texPosTo!.data;
                this.localPos[i * 3] = t[i * 4]; this.localPos[i * 3 + 1] = t[i * 4 + 1]; this.localPos[i * 3 + 2] = t[i * 4 + 2];
            }
            if (changing) {
                this.stateAt(i, this.tmp3);
                this.curState[i * 3] = this.tmp3[0]; this.curState[i * 3 + 1] = this.tmp3[1]; this.curState[i * 3 + 2] = this.tmp3[2];
            } else {
                this.curState[i * 3] = this.stateTarget[i * 3];
                this.curState[i * 3 + 1] = this.stateTarget[i * 3 + 1];
                this.curState[i * 3 + 2] = this.stateTarget[i * 3 + 2];
            }
            const v = this.v.fromArray(this.localPos, i * 3);
            const r = v.length() || 1e-5;
            v.applyQuaternion(qx);
            let facing = clamp(v.z / r, -1, 1); // rispetto al centro della sfera
            // Film aperto e collegati: sempre nitidi e sopra gli altri (come nello shader)
            const focus = this.selected !== null && this.stateTarget[i * 3] > 0.6;
            // Come nello shader: il film aperto è sempre "davanti"; i collegati mostrano la
            // profondità ma restano cliccabili e con l'etichetta leggibile
            if (i === this.selected) facing = Math.max(facing, 0.8);
            else if (focus) facing = Math.max(facing, 0.35);
            this.frame.facing[i] = facing;
            v.add(this.group.position);
            this.worldZ[i] = v.z;
            this.sortZ[i] = v.z + (focus ? 1000 : 0) + (i === this.selected ? 1000 : 0);
            v.project(this.camera);
            this.frame.sx[i] = (v.x * 0.5 + 0.5) * this.width;
            this.frame.sy[i] = (-v.y * 0.5 + 0.5) * this.height;
            const depth = this.frame.facing[i] * 0.5 + 0.5;
            const worldSize = this.sizes[i] * this.curState[i * 3 + 2] * (0.7 + 0.38 * depth);
            this.frame.radiusPx[i] = (worldSize * proj[5] * halfH) / Math.max(camZ - this.worldZ[i], 0.05);
            this.frame.vis[i] = this.curState[i * 3 + 1];
            this.frame.emph[i] = this.curState[i * 3];
        }
    }

    /** Punto t (0–1) dell'arco tra i nodi a e b, in coordinate del gruppo (come nello shader degli archi) */
    private arcPoint(a: number, b: number, t: number, out: number[]) {
        const L = this.localPos;
        const ra = Math.hypot(L[a * 3], L[a * 3 + 1], L[a * 3 + 2]) || 1e-5;
        const rb = Math.hypot(L[b * 3], L[b * 3 + 1], L[b * 3 + 2]) || 1e-5;
        const ax = L[a * 3] / ra, ay = L[a * 3 + 1] / ra, az = L[a * 3 + 2] / ra;
        const bx = L[b * 3] / rb, by = L[b * 3 + 1] / rb, bz = L[b * 3 + 2] / rb;
        const ang = Math.acos(clamp(ax * bx + ay * by + az * bz, -1, 1));
        const bulge = Math.min(0.16, 0.03 + ang * 0.05);
        slerpDir(ax, ay, az, bx, by, bz, t, out);
        const r = (ra + (rb - ra) * t) * (1 + Math.sin(Math.PI * t) * bulge) * 1.004;
        out[0] *= r; out[1] *= r; out[2] *= r;
    }

    /** Colore di un punto del percorso: sul retro della sfera sfuma verso la carta */
    private pathColor(x: number, y: number, z: number, base: THREE.Color, out: number[], k: number) {
        const v = this.v.set(x, y, z);
        const r = v.length() || 1e-5;
        v.applyQuaternion(this.group.quaternion);
        const facing = clamp(v.z / r, -1, 1);
        const f = Math.min(1, Math.max(0, (facing + 0.7) / 1.2));
        const m = 0.25 + 0.75 * f * f * (3 - 2 * f);
        out[k] = PAPER.r + (base.r - PAPER.r) * m;
        out[k + 1] = PAPER.g + (base.g - PAPER.g) * m;
        out[k + 2] = PAPER.b + (base.b - PAPER.b) * m;
    }

    /** Ricostruisce le linee del percorso (poche decine di segmenti: costo trascurabile) */
    private updatePath() {
        const j = this.journey;
        const segs = j?.segments.filter(s => s.from < this.n && s.to < this.n) ?? [];
        const pos: number[] = [], col: number[] = [];
        const p0 = [0, 0, 0], p1 = [0, 0, 0];
        for (const s of segs) {
            // La tappa appena raggiunta si "accende" dal film di partenza verso il nuovo
            const limit = s.step === this.reveal.step ? this.reveal.t : 1;
            const pieces = Math.max(1, Math.ceil(PATH_SEGMENTS * limit));
            for (let k = 0; k < pieces; k++) {
                const t0 = k / PATH_SEGMENTS, t1 = Math.min((k + 1) / PATH_SEGMENTS, limit);
                if (t1 <= t0) break;
                this.arcPoint(s.from, s.to, t0, p0);
                this.arcPoint(s.from, s.to, t1, p1);
                pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
                const c = col.length;
                col.push(0, 0, 0, 0, 0, 0);
                this.pathColor(p0[0], p0[1], p0[2], GOLD, col, c);
                this.pathColor(p1[0], p1[1], p1[2], GOLD, col, c + 3);
            }
        }
        this.pathMesh.visible = pos.length > 0;
        if (pos.length) {
            this.pathGeometry.setPositions(pos);
            this.pathGeometry.setColors(col);
        }

        // Verso le prossime tappe: tratteggio da "Sei qui"
        const npos: number[] = [], ncol: number[] = [];
        const cur = j?.current ?? null;
        if (cur !== null && cur < this.n) {
            this.journeyNext.forEach(nx => {
                if (nx >= this.n || !this.adjacency[cur]?.has(nx)) return;
                for (let k = 0; k < PATH_SEGMENTS; k++) {
                    this.arcPoint(cur, nx, k / PATH_SEGMENTS, p0);
                    this.arcPoint(cur, nx, (k + 1) / PATH_SEGMENTS, p1);
                    npos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
                    const c = ncol.length;
                    ncol.push(0, 0, 0, 0, 0, 0);
                    this.pathColor(p0[0], p0[1], p0[2], EMBER, ncol, c);
                    this.pathColor(p1[0], p1[1], p1[2], EMBER, ncol, c + 3);
                }
            });
        }
        this.nextMesh.visible = npos.length > 0;
        if (npos.length) {
            this.nextGeometry.setPositions(npos);
            this.nextGeometry.setColors(ncol);
            this.nextMesh.computeLineDistances();
        }
    }

    /** Ordina i nodi dal più lontano al più vicino (le trasparenze si sovrappongono bene) */
    private sortByDepth() {
        const ord = this.order, z = this.sortZ;
        // Insertion sort: tra un frame e l'altro l'ordine cambia poco, quindi è quasi O(n)
        for (let i = 1; i < ord.length; i++) {
            const cur = ord[i];
            let j = i - 1;
            while (j >= 0 && z[ord[j]] > z[cur]) { ord[j + 1] = ord[j]; j--; }
            ord[j + 1] = cur;
        }
        const arr = this.nodeOrder!.array as Float32Array;
        let changed = false;
        for (let i = 0; i < ord.length; i++) {
            if (arr[i] !== ord[i]) { arr[i] = ord[i]; changed = true; }
        }
        if (changed) this.nodeOrder!.needsUpdate = true;
    }
}
