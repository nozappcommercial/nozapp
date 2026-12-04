"use server";

import { createClient } from "@/lib/supabase/server";
import { FilmNode, FilmEdge, type StreamingProvider } from "@/components/SemanticSphere";
import { checkRateLimit } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/logger";
import { getThemeTranslations } from "@/lib/theme-translations.server";
import { translateEdgeLabel, translateGenre, translateTheme, type ThemeTranslations } from "@/lib/theme-translations";

const SHELL_POSTER_COLORS = [
    ["#0d1b35", "#1a3a6b", "#2d5a8e"], // Shell 0
    ["#051a15", "#0d3a28", "#1a5a3a"], // Shell 1
    ["#1a1d26", "#2a3245", "#3c4866"], // Shell 2
];

interface FilmWithRelations {
    id: number;
    title: string;
    year: number | null;
    director: string | null;
    poster_url: string | null;
    streaming_providers: StreamingProvider[] | null;
    film_themes: { theme: string }[];
    film_genres: { genre: string }[];
}

/** Etichette del film: temi tradotti (ripiego sull'originale) e generi in italiano, al massimo 4 */
function filmTags(f: FilmWithRelations, tr: ThemeTranslations): string[] {
    return [
        ...(f.film_themes || []).map(t => translateTheme(t.theme, tr)),
        ...(f.film_genres || []).map(g => translateGenre(g.genre)),
    ].slice(0, 4);
}

/**
 * GRAPH GENERATION ACTION
 * -----------------------
 * This server action builds a personalized 3D graph for the user.
 * It follows a "Shell-by-Shell" expansion strategy:
 * - Shell 0: User's selected pillars (top interests).
 * - Shell 1: Editorial connections directly linked to Shell 0.
 * - Shell 2: Secondary connections linked to Shell 1.
 */
export async function getPersonalizedGraph() {
    try {
    const supabase = await createClient();

    // 1. AUTHENTICATION & PROFILE SETTINGS
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    // 2. RATE LIMIT + LETTURE INDIPENDENTI, IN PARALLELO
    // Controllo del limite (Upstash), abbonamenti streaming, interazioni (visto/piaciuto/ignorato,
    // per colorare i nodi) e pilastri (Shell 0) non dipendono l'uno dall'altro: in fila
    // costavano quattro viaggi di rete, ora uno.
    const [rateLimit, themeTr, { data: userProfile }, { data: interactionRecords }, { data: pillars, error: pillarErr }] = await Promise.all([
        checkRateLimit(user.id, 'graph'),
        getThemeTranslations(),
        supabase
            .from('users')
            .select('streaming_subscriptions')
            .eq('id', user.id)
            .single(),
        supabase
            .from('user_film_interactions')
            .select('film_id, interaction_type, updated_at')
            .eq('user_id', user.id),
        supabase
            .from('user_pillars')
            .select(`
                rank,
                films (
                    id, title, year, director, poster_url, streaming_providers,
                    film_themes (theme),
                    film_genres (genre)
                )
            `)
            .eq('user_id', user.id)
            .order('rank', { ascending: true }),
    ]);

    const { success, limit, remaining, reset } = rateLimit;
    if (!success && process.env.NODE_ENV === 'production') {
        await logSecurityEvent('rate_limit_block', {
            userId: user.id,
            path: 'action:getPersonalizedGraph',
            level: 'warn',
            metadata: { limitType: 'graph', limit, remaining, reset }
        });
        throw new Error("Troppe richieste di generazione. Per favore attendi un momento.");
    }

    const userSubscriptions: string[] = userProfile?.streaming_subscriptions || [];

    const interactionsMap = new Map<number, string>();
    // Quando è stata registrata l'interazione: serve a ricostruire l'ordine del percorso nella sfera
    const interactionAtMap = new Map<number, string>();
    interactionRecords?.forEach(rec => {
        interactionsMap.set(rec.film_id, rec.interaction_type);
        if (rec.updated_at) interactionAtMap.set(rec.film_id, rec.updated_at);
    });

    // 3. SHELL 0 (Pillars): i nodi al centro della sfera
    if (pillarErr) throw pillarErr;

    const nodes: FilmNode[] = [];
    const edgeSet = new Set<string>(); // Map pair ids to prevent overlapping lines
    const filmIdToIndex = new Map<number, number>(); // Map DB IDs to local array indices

    // Process Shell 0
    const pillarIds = (pillars || []).map(p => {
        const f = (p.films as unknown as FilmWithRelations);
        if (!f) return null;

        const idx = nodes.length;
        filmIdToIndex.set(f.id, idx);

        const tags = filmTags(f, themeTr);

        nodes.push({
            id: f.id,
            title: f.title,
            year: f.year || 0,
            dir: f.director || "Unknown",
            shell: 0,
            tags,
            poster_url: f.poster_url,
            poster: SHELL_POSTER_COLORS[0],
            interaction: interactionsMap.get(f.id) as FilmNode['interaction'],
            interaction_at: interactionAtMap.get(f.id) ?? null,
            streaming_providers: f.streaming_providers
        });
        return f.id;
    }).filter(Boolean) as number[];

    // 4. FETCH SHELL 1 (Primary Affinity)
    // Expand the graph to nodes directly connected to the user's pillars.
    if (pillarIds.length > 0) {
        const { data: edges1 } = await supabase
            .from('editorial_edges')
            .select('type, weight, label, from_film_id, to_film_id')
            .or(`from_film_id.in.(${pillarIds.join(',')}),to_film_id.in.(${pillarIds.join(',')})`);

        const shell1Ids = new Set<number>();
        if (edges1) {
            for (const e of edges1) {
                const otherId = pillarIds.includes(e.from_film_id) ? e.to_film_id : e.from_film_id;
                if (!filmIdToIndex.has(otherId)) shell1Ids.add(otherId);
            }
        }

        if (shell1Ids.size > 0) {
            const { data: nodes1 } = await supabase
                .from('films')
                .select(`id, title, year, director, poster_url, streaming_providers, film_themes (theme), film_genres (genre)`)
                .in('id', Array.from(shell1Ids))
                .limit(40); // Cap Shell 1 to maintain performance

            if (nodes1) {
                for (const f_raw of nodes1) {
                    const f = f_raw as unknown as FilmWithRelations;
                    const idx = nodes.length;
                    filmIdToIndex.set(f.id, idx);
                    const tags = filmTags(f, themeTr);

                    nodes.push({
                        id: f.id,
                        title: f.title,
                        year: f.year || 0,
                        dir: f.director || "Unknown",
                        shell: 1,
                        tags,
                        poster_url: f.poster_url,
                        poster: SHELL_POSTER_COLORS[1],
                        interaction: interactionsMap.get(f.id) as FilmNode['interaction'],
            interaction_at: interactionAtMap.get(f.id) ?? null,
                        streaming_providers: f.streaming_providers
                    });
                }
            }
        }

        // 5. FETCH SHELL 2 (Discovery / Serendipity)
        // Further expansion into loosely connected nodes.
        const currentShell1Ids = Array.from(shell1Ids);
        if (currentShell1Ids.length > 0 && nodes.length < 90) {
            const { data: edges2 } = await supabase
                .from('editorial_edges')
                .select('from_film_id, to_film_id')
                .or(`from_film_id.in.(${currentShell1Ids.join(',')}),to_film_id.in.(${currentShell1Ids.join(',')})`)
                .limit(200);

            const shell2Ids = new Set<number>();
            if (edges2) {
                for (const e of edges2) {
                    const otherId = currentShell1Ids.includes(e.from_film_id) ? e.to_film_id : e.from_film_id;
                    if (!filmIdToIndex.has(otherId)) shell2Ids.add(otherId);
                }
            }

            if (shell2Ids.size > 0) {
                const { data: nodes2 } = await supabase
                    .from('films')
                    .select(`id, title, year, director, poster_url, streaming_providers, film_themes (theme), film_genres (genre)`)
                    .in('id', Array.from(shell2Ids))
                    .limit(100 - nodes.length); // Stay under 100 total nodes for 3D stability

                if (nodes2) {
                    for (const f_raw of nodes2) {
                        const f = f_raw as unknown as FilmWithRelations;
                        const idx = nodes.length;
                        filmIdToIndex.set(f.id, idx);
                        const tags = filmTags(f, themeTr);

                        nodes.push({
                            id: f.id,
                            title: f.title,
                            year: f.year || 0,
                            dir: f.director || "Unknown",
                            shell: 2,
                            tags,
                            poster_url: f.poster_url,
                            poster: SHELL_POSTER_COLORS[2],
                            interaction: interactionsMap.get(f.id) as FilmNode['interaction'],
            interaction_at: interactionAtMap.get(f.id) ?? null,
                            streaming_providers: f.streaming_providers
                        });
                    }
                }
            }
        }
    }

    // 6. FINAL EDGE CONSTRUCTION
    // Re-scans all editorial_edges to build the line segments between existing nodes.
    const allNodeIds = Array.from(filmIdToIndex.keys());
    const edges: FilmEdge[] = [];

    if (allNodeIds.length > 0) {
        const { data: dbEdges } = await supabase
            .from('editorial_edges')
            .select('from_film_id, to_film_id, type, label, weight')
            .or(`from_film_id.in.(${allNodeIds.join(',')}),to_film_id.in.(${allNodeIds.join(',')})`);

        if (dbEdges) {
            for (const e of dbEdges) {
                const fromIdx = filmIdToIndex.get(e.from_film_id);
                const toIdx = filmIdToIndex.get(e.to_film_id);

                if (fromIdx !== undefined && toIdx !== undefined) {
                    const pairKey = [fromIdx, toIdx].sort().join('-');
                    if (!edgeSet.has(pairKey)) {
                        edgeSet.add(pairKey);
                        edges.push({ from: fromIdx, to: toIdx, type: e.type, label: translateEdgeLabel(e.label || "", themeTr), weight: e.weight ?? 1 });
                    }
                }
            }
        }
    }

    return { nodes, edges, subscriptions: userSubscriptions };
} catch (err) {
    await logSecurityEvent('api_error', {
        path: 'action:getPersonalizedGraph',
        level: 'error',
        metadata: { error: err instanceof Error ? err.message : 'Unknown error' }
    });
    throw err;
}
}

