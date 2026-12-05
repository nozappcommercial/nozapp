/**
 * "LA MIA SFERA" DA CONDIVIDERE
 * -----------------------------
 * Dati e disegno dell'immagine del percorso dell'utente (route /api/share/my-sphere):
 * pilastri al centro, tappe (film visti o piaciuti, in ordine di tempo) sui gusci esterni,
 * "Sei qui" sull'ultima tappa. Solo titoli di film: nessun nome, email o altro dato.
 * Funzioni pure, con test.
 */

export interface ShareInput {
    /** Titoli dei pilastri, per rank */
    pillars: string[];
    /** Tappe in ordine di tempo (le più vecchie prima), senza i pilastri */
    steps: string[];
}

export interface SharePoint {
    x: number;
    y: number;
    title: string;
    kind: 'pillar' | 'step' | 'here';
}

export interface ShareModel {
    pillars: string[];
    /** Ultime tappe mostrate in elenco, con il numero di tappa */
    recent: { n: number; title: string }[];
    totalSteps: number;
    here: string | null;
    /** Punti del disegno (coordinate in un quadrato size × size) */
    points: SharePoint[];
    /** Linea del percorso: indici in points, in ordine */
    path: number[];
    rings: number[];
}

export const MAX_PILLARS = 6;
export const MAX_RECENT = 5;
/** Tappe disegnate nella sfera (le più recenti) */
export const MAX_DRAWN_STEPS = 14;

export function buildShareModel(input: ShareInput, size = 520): ShareModel {
    const c = size / 2;
    const rings = [size * 0.17, size * 0.32, size * 0.47];
    const pillars = input.pillars.slice(0, MAX_PILLARS);
    const totalSteps = input.steps.length;
    const drawnFrom = Math.max(0, totalSteps - MAX_DRAWN_STEPS);
    const drawn = input.steps.slice(drawnFrom);

    const points: SharePoint[] = [];
    pillars.forEach((title, i) => {
        const a = -Math.PI / 2 + (i / Math.max(pillars.length, 1)) * Math.PI * 2;
        points.push({ x: c + Math.cos(a) * rings[0], y: c + Math.sin(a) * rings[0], title, kind: 'pillar' });
    });

    // Le tappe girano attorno alla sfera allontanandosi dal centro: prima il guscio 2, poi il 3
    const path: number[] = [];
    if (pillars.length && drawn.length) path.push(0);
    drawn.forEach((title, k) => {
        const t = drawn.length === 1 ? 0.5 : k / (drawn.length - 1);
        const r = rings[1] + (rings[2] - rings[1]) * t;
        const a = -Math.PI / 2 + Math.PI * 0.25 + k * ((Math.PI * 2 * 0.85) / Math.max(drawn.length, 1));
        const last = k === drawn.length - 1;
        path.push(points.length);
        points.push({ x: c + Math.cos(a) * r, y: c + Math.sin(a) * r, title, kind: last ? 'here' : 'step' });
    });

    const recent = input.steps
        .map((title, i) => ({ n: i + 1, title }))
        .slice(-MAX_RECENT);

    return {
        pillars,
        recent,
        totalSteps,
        here: totalSteps ? input.steps[totalSteps - 1] : pillars[0] ?? null,
        points: points.map(p => ({ ...p, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 })),
        path,
        rings,
    };
}

/** "1 tappa", "12 tappe", "partenza" */
export function stepsLabel(n: number): string {
    return n === 0 ? 'appena partito' : n === 1 ? '1 tappa' : `${n} tappe`;
}

/** Titolo accorciato per l'immagine */
export function shortTitle(title: string, max = 34): string {
    return title.length <= max ? title : `${title.slice(0, max - 1).trimEnd()}…`;
}
