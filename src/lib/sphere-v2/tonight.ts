import { canonicalSubscriptions, classifyStreamingOffers, type StreamingOffer } from '@/lib/streaming-services';

/**
 * "STASERA COSA GUARDO"
 * ---------------------
 * Sceglie 3 film tra i nodi della sfera già caricati, senza query in più.
 * - Esclude i pilastri (guscio 0: film che l'utente ama, quindi già visti) e i film
 *   visti, piaciuti e ignorati.
 * - Con il filtro abbonamenti tiene solo i film inclusi in almeno un servizio dell'utente
 *   (offerte di films.streaming_providers, classificate da classifyStreamingOffers).
 * - Filtra per durata (films.minute): fino a 100 min, fino a 130 min o qualsiasi; con un
 *   limite, i film senza durata nota sono esclusi.
 * - Ordine: rilevanza (relevance.ts), più un bonus per le prossime tappe del percorso, più
 *   una variazione casuale data dal seme ("Altri 3" cambia seme). Al massimo 2 film per
 *   guscio; se non bastano per arrivare a 3, si completa con gli altri.
 * Funzione pura (indici dei nodi come nella sfera).
 */

export type DurationFilter = 'short' | 'medium' | 'any';

export const DURATION_LIMIT: Record<DurationFilter, number | null> = { short: 100, medium: 130, any: null };

export const DURATION_LABEL: Record<DurationFilter, string> = {
    short: 'Fino a 100 min',
    medium: 'Fino a 130 min',
    any: 'Qualsiasi durata',
};

export interface TonightFilm {
    id: number;
    shell: number;
    minutes?: number | null;
    interaction?: 'seen' | 'liked' | 'ignored' | null;
    streaming_providers?: StreamingOffer[] | null;
}

export type WatchKind = 'included' | 'free' | 'subscription' | 'paid' | 'none';

export interface TonightPick {
    index: number;
    watch: { kind: WatchKind; service?: string };
}

export type TonightEmpty =
    /** Filtro abbonamenti attivo ma l'utente non ne ha impostati */
    | 'no-subscriptions'
    /** Ci sono film, ma nessuno è incluso negli abbonamenti dell'utente */
    | 'none-included'
    /** Nessun film non ancora visto (con questa durata) */
    | 'none';

export interface TonightOptions {
    onlySubscriptions: boolean;
    duration: DurationFilter;
    seed: number;
    /** Film già proposti (id): evitati se ne restano abbastanza */
    exclude?: ReadonlySet<number>;
    count?: number;
    maxPerShell?: number;
}

export interface TonightResult {
    picks: TonightPick[];
    empty: TonightEmpty | null;
}

/** Bonus di punteggio per le prossime tappe del percorso */
export const NEXT_STEP_BONUS = 0.35;
/** Ampiezza della variazione casuale */
export const JITTER = 0.25;

/** Generatore pseudo-casuale con seme (mulberry32): stesso seme, stessa proposta */
export function seededRandom(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Dove si vede il film per l'utente: incluso, gratis, con un altro abbonamento, a pagamento */
export function watchInfo(offers: StreamingOffer[] | null | undefined, subscriptions: string[]): TonightPick['watch'] {
    const groups = classifyStreamingOffers(offers, subscriptions);
    const included = groups.find(g => g.offers.some(o => o.kind === 'included'));
    if (included) return { kind: 'included', service: included.label };
    const free = groups.find(g => g.offers.some(o => o.kind === 'free'));
    if (free) return { kind: 'free', service: free.label };
    const sub = groups.find(g => g.offers.some(o => o.kind === 'subscription'));
    if (sub) return { kind: 'subscription', service: sub.label };
    if (groups[0]) return { kind: 'paid', service: groups[0].label };
    return { kind: 'none' };
}

export function watchText(watch: TonightPick['watch']): string {
    switch (watch.kind) {
        case 'included': return `Su ${watch.service}`;
        case 'free': return `Gratis su ${watch.service}`;
        case 'subscription': return `Con abbonamento a ${watch.service}`;
        case 'paid': return `A pagamento su ${watch.service}`;
        default: return 'Non in streaming';
    }
}

export function pickTonight(
    films: TonightFilm[],
    relevance: ArrayLike<number>,
    nextSteps: readonly number[],
    subscriptions: string[],
    options: TonightOptions,
): TonightResult {
    const count = options.count ?? 3;
    const maxPerShell = options.maxPerShell ?? 2;
    const subs = canonicalSubscriptions(subscriptions);
    if (options.onlySubscriptions && subs.length === 0) return { picks: [], empty: 'no-subscriptions' };

    const limit = DURATION_LIMIT[options.duration];
    const unseen: number[] = [];
    films.forEach((f, i) => {
        if (f.shell === 0) return;
        if (f.interaction === 'seen' || f.interaction === 'liked' || f.interaction === 'ignored') return;
        if (limit !== null && !(typeof f.minutes === 'number' && f.minutes > 0 && f.minutes <= limit)) return;
        unseen.push(i);
    });
    if (unseen.length === 0) return { picks: [], empty: 'none' };

    const watch = new Map(unseen.map(i => [i, watchInfo(films[i].streaming_providers, subs)]));
    let pool = options.onlySubscriptions ? unseen.filter(i => watch.get(i)!.kind === 'included') : unseen;
    if (pool.length === 0) return { picks: [], empty: 'none-included' };

    // Evita i film appena proposti, se ne restano abbastanza
    const exclude = options.exclude;
    if (exclude && exclude.size) {
        const fresh = pool.filter(i => !exclude.has(films[i].id));
        if (fresh.length >= Math.min(count, pool.length) && fresh.length > 0) pool = fresh;
    }

    const rand = seededRandom(options.seed);
    const next = new Set(nextSteps);
    const scored = pool
        .map(i => ({ i, score: (relevance[i] ?? 0) + (next.has(i) ? NEXT_STEP_BONUS : 0) + rand() * JITTER }))
        .sort((a, b) => b.score - a.score || a.i - b.i);

    const picked: number[] = [];
    const perShell = new Map<number, number>();
    for (const { i } of scored) {
        if (picked.length >= count) break;
        const s = films[i].shell;
        if ((perShell.get(s) ?? 0) >= maxPerShell) continue;
        picked.push(i);
        perShell.set(s, (perShell.get(s) ?? 0) + 1);
    }
    // Varietà prima di tutto, ma 3 film se ci sono: si completa ignorando il limite per guscio
    for (const { i } of scored) {
        if (picked.length >= count) break;
        if (!picked.includes(i)) picked.push(i);
    }

    return { picks: picked.map(index => ({ index, watch: watch.get(index)! })), empty: null };
}
