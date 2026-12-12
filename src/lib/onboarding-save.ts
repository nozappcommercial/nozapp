/**
 * SALVATAGGIO DELL'ONBOARDING (logica pura, usata da /api/onboarding/complete)
 * ----------------------------------------------------------------------------
 * - checkPillars: da 1 a MAX_PILLARS, film distinti, rank esattamente 1..n. La funzione
 *   SQL complete_onboarding() ripete gli stessi controlli (e verifica che i film esistano).
 * - reactionInteractions: le reazioni ai 15 film diventano interazioni della sfera, così
 *   la generazione le usa (src/lib/graph/personalized.ts):
 *   amato non pilastro → liked (seme a peso ridotto), visto → seen, "No" → ignored
 *   (escluso dalle proposte), non visto → niente. I pilastri non diventano interazioni.
 */

export const MAX_PILLARS = 6;

export interface PillarInput {
    filmId: number;
    rank: number;
}

export type InteractionKind = 'seen' | 'liked' | 'ignored';

export interface ReactionInteraction {
    film_id: number;
    type: InteractionKind;
}

const REACTION_TO_INTERACTION: Record<string, InteractionKind> = {
    loved: 'liked',
    seen: 'seen',
    disliked: 'ignored',
};

/** null se i pilastri sono validi, altrimenti il motivo */
export function checkPillars(pillars: PillarInput[]): string | null {
    if (pillars.length < 1 || pillars.length > MAX_PILLARS) return `Servono da 1 a ${MAX_PILLARS} pilastri`;
    if (new Set(pillars.map(p => p.filmId)).size !== pillars.length) return 'Pilastri duplicati';
    const ranks = pillars.map(p => p.rank).sort((a, b) => a - b);
    if (ranks.some((r, i) => r !== i + 1)) return 'Ordine dei pilastri non valido';
    return null;
}

/** Interazioni dalle reazioni dell'onboarding (chiavi = id dei film), pilastri esclusi */
export function reactionInteractions(reactions: Record<string, unknown> | undefined, pillarIds: Iterable<number>): ReactionInteraction[] {
    const pillars = new Set(pillarIds);
    const out: ReactionInteraction[] = [];
    for (const [key, value] of Object.entries(reactions ?? {})) {
        if (!/^\d{1,9}$/.test(key) || typeof value !== 'string') continue;
        const filmId = Number(key);
        const type = REACTION_TO_INTERACTION[value];
        if (!type || filmId <= 0 || pillars.has(filmId)) continue;
        out.push({ film_id: filmId, type });
    }
    return out.sort((a, b) => a.film_id - b.film_id);
}
