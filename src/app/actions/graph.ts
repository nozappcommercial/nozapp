"use server";

import { createClient } from "@/lib/supabase/server";
import type { FilmNode, FilmEdge, StreamingProvider } from "@/types/graph";
import { checkRateLimit } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/logger";
import { getThemeTranslations } from "@/lib/theme-translations.server";
import { translateEdgeLabel, translateGenre, translateTheme, type ThemeTranslations } from "@/lib/theme-translations";
import { MAX_NODES, selectShell1, selectShell2, typeRank, type GraphEdgeRow, type ShellInput } from "@/lib/graph/personalized";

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
    minute: number | null;
    streaming_providers: StreamingProvider[] | null;
    film_themes: { theme: string }[];
    film_genres: { genre: string }[];
}

const FILM_SELECT = 'id, title, year, director, poster_url, minute, streaming_providers, film_themes (theme), film_genres (genre)';
const EDGE_SELECT = 'from_film_id, to_film_id, type, label, weight';

type EdgeRow = GraphEdgeRow & { label: string | null };

/** Etichette del film: temi tradotti (ripiego sull'originale) e generi in italiano, al massimo 4 */
function filmTags(f: FilmWithRelations, tr: ThemeTranslations): string[] {
    return [
        ...(f.film_themes || []).map(t => translateTheme(t.theme, tr)),
        ...(f.film_genres || []).map(g => translateGenre(g.genre)),
    ].slice(0, 4);
}

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * "Ne abbiamo parlato": articoli pubblicati che citano i film (article_films). Le RLS
 * di articles nascondono bozze e articoli scaduti. Prima della migrazione: nessun articolo.
 */
async function citingArticles(supabase: ServerClient, filmIds: number[]): Promise<Map<number, { slug: string; title: string }[]>> {
    const map = new Map<number, { slug: string; title: string }[]>();
    const { data, error } = await supabase
        .from('article_films')
        .select('film_id, articles(slug, title, published_at)')
        .in('film_id', filmIds);
    if (error || !data) return map;
    const rows = data
        .map(r => ({ filmId: r.film_id as number, a: (Array.isArray(r.articles) ? r.articles[0] : r.articles) as { slug: string; title: string; published_at: string | null } | null }))
        .filter((r): r is { filmId: number; a: { slug: string; title: string; published_at: string | null } } => !!r.a)
        .sort((x, y) => (y.a.published_at ?? '').localeCompare(x.a.published_at ?? ''));
    for (const { filmId, a } of rows) {
        const list = map.get(filmId) ?? [];
        list.push({ slug: a.slug, title: a.title });
        map.set(filmId, list);
    }
    return map;
}

/** Filtro PostgREST: archi che toccano almeno uno dei film */
const touching = (ids: number[]) => `from_film_id.in.(${ids.join(',')}),to_film_id.in.(${ids.join(',')})`;

/**
 * Righe per pagina nelle letture degli archi. Supabase restituisce al massimo `max-rows`
 * righe per richiesta (1000 di default) e tronca senza errore: si legge a pagine, in
 * ordine di id, finché una pagina non torna incompleta. PAGE non deve superare max-rows.
 */
const EDGE_PAGE = 1000;
const edgeQuery = (supabase: ServerClient) => supabase.from('editorial_edges').select(EDGE_SELECT);
type EdgeQuery = ReturnType<typeof edgeQuery>;

/** Tutti gli archi che soddisfano il filtro, a pagine (vedi EDGE_PAGE) */
async function fetchAllEdges(supabase: ServerClient, filter: (q: EdgeQuery) => EdgeQuery): Promise<EdgeRow[]> {
    const rows: EdgeRow[] = [];
    for (let from = 0; ; from += EDGE_PAGE) {
        const { data, error } = await filter(edgeQuery(supabase)).order('id').range(from, from + EDGE_PAGE - 1);
        if (error) throw error;
        rows.push(...((data ?? []) as EdgeRow[]));
        if (!data || data.length < EDGE_PAGE) return rows;
    }
}

/** L'arco più forte tra due: peso maggiore, poi tipo più forte (thematic > stylistic > contrast) */
const strongerEdge = (a: EdgeRow, b: EdgeRow) =>
    ((a.weight ?? 1) - (b.weight ?? 1)) || (typeRank(b.type) - typeRank(a.type));

/**
 * GRAPH GENERATION ACTION
 * -----------------------
 * Grafo personalizzato della sfera, a gusci:
 * - Guscio 0: i pilastri dell'utente.
 * - Guscio 1: i film collegati ai pilastri.
 * - Guscio 2: i film collegati al guscio 1 e ai "Mi piace" del guscio 2.
 * La scelta (ordinamento per forza del collegamento, film ignorati esclusi, "Mi piace"
 * come semi a peso ridotto, al massimo 100 nodi) è in src/lib/graph/personalized.ts.
 * Letture: in parallelo limite/profilo/interazioni/pilastri/traduzioni, poi gli archi
 * dei pilastri, poi quelli del guscio 1 e dei "Mi piace", infine in parallelo i film e
 * gli archi che mancano (quelli tra due film del guscio 2): gli altri archi tra i film
 * mostrati sono già tra quelli letti per scegliere i gusci.
 */
export async function getPersonalizedGraph() {
    try {
    const supabase = await createClient();

    // 1. AUTHENTICATION & PROFILE SETTINGS
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    // 2. RATE LIMIT + LETTURE INDIPENDENTI, IN PARALLELO
    const [rateLimit, themeTr, { data: userProfile }, { data: interactionRecords }, { data: pillars, error: pillarErr }, { data: watchRows }] = await Promise.all([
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
            .select('rank, film_id')
            .eq('user_id', user.id)
            .order('rank', { ascending: true }),
        // Lista "Da vedere" (prima della migrazione: errore ignorato, nessun film in lista)
        supabase.from('user_watchlist').select('film_id').eq('user_id', user.id),
    ]);
    const watchlist = new Set((watchRows ?? []).map(r => r.film_id as number));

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
    if (pillarErr) throw pillarErr;

    const userSubscriptions: string[] = userProfile?.streaming_subscriptions || [];

    const interactionsMap = new Map<number, string>();
    // Quando è stata registrata l'interazione: serve a ricostruire l'ordine del percorso nella sfera
    const interactionAtMap = new Map<number, string>();
    interactionRecords?.forEach(rec => {
        interactionsMap.set(rec.film_id, rec.interaction_type);
        if (rec.updated_at) interactionAtMap.set(rec.film_id, rec.updated_at);
    });
    const idsWith = (type: string) => new Set([...interactionsMap].filter(([, t]) => t === type).map(([id]) => id));
    const pillarIds = Array.from(new Set((pillars || []).map(p => p.film_id as number).filter(Boolean)));
    const shellInput: ShellInput = {
        pillars: pillarIds,
        liked: idsWith('liked'),
        ignored: idsWith('ignored'),
        visited: new Set([...idsWith('seen'), ...idsWith('liked')]),
    };

    // 3. GUSCIO 1: collegati ai pilastri, per forza del collegamento
    let shell1: number[] = [];
    let shell2: number[] = [];
    // Archi già letti, e i film di cui sono stati letti tutti gli archi
    const readEdges: EdgeRow[] = [];
    const covered = new Set<number>();
    if (pillarIds.length > 0) {
        const edges1 = await fetchAllEdges(supabase, q => q.or(touching(pillarIds)));
        readEdges.push(...edges1);
        pillarIds.forEach(id => covered.add(id));
        shell1 = selectShell1(shellInput, edges1);

        // 4. GUSCIO 2: collegati al guscio 1 e ai "Mi piace" (semi a peso ridotto)
        const room = MAX_NODES - pillarIds.length - shell1.length;
        const sources = Array.from(new Set([...shell1, ...shellInput.liked])).filter(id => !shellInput.ignored.has(id));
        if (room > 0 && sources.length > 0) {
            const edges2 = await fetchAllEdges(supabase, q => q.or(touching(sources)));
            readEdges.push(...edges2);
            sources.forEach(id => covered.add(id));
            shell2 = selectShell2(shellInput, shell1, edges2, room);
        }
    }

    // 5. FILM E ARCHI MANCANTI, IN PARALLELO
    const shellOf = new Map<number, number>();
    pillarIds.forEach(id => shellOf.set(id, 0));
    shell1.forEach(id => shellOf.set(id, 1));
    shell2.forEach(id => shellOf.set(id, 2));
    const allIds = Array.from(shellOf.keys());
    if (allIds.length === 0) return { nodes: [], edges: [], subscriptions: userSubscriptions };

    // Un arco tra due film mostrati manca solo se nessuno dei due capi è già coperto
    const uncovered = allIds.filter(id => !covered.has(id));
    const [{ data: filmRows, error: filmErr }, missingEdges, articlesByFilm] = await Promise.all([
        supabase.from('films').select(FILM_SELECT).in('id', allIds),
        uncovered.length >= 2
            ? fetchAllEdges(supabase, q => q.in('from_film_id', uncovered).in('to_film_id', uncovered))
            : Promise.resolve([] as EdgeRow[]),
        citingArticles(supabase, allIds),
    ]);
    if (filmErr) throw filmErr;

    // Ordine dei nodi: pilastri (per rank), guscio 1 e guscio 2 nell'ordine di scelta
    const filmById = new Map(((filmRows ?? []) as unknown as FilmWithRelations[]).map(f => [f.id, f]));
    const nodes: FilmNode[] = [];
    const filmIdToIndex = new Map<number, number>();
    for (const id of allIds) {
        const f = filmById.get(id);
        if (!f) continue;
        const shell = shellOf.get(id)!;
        filmIdToIndex.set(id, nodes.length);
        nodes.push({
            id: f.id,
            title: f.title,
            year: f.year || 0,
            dir: f.director || "Unknown",
            shell,
            tags: filmTags(f, themeTr),
            poster_url: f.poster_url,
            poster: SHELL_POSTER_COLORS[shell],
            minutes: f.minute ?? null,
            interaction: interactionsMap.get(f.id) as FilmNode['interaction'],
            interaction_at: interactionAtMap.get(f.id) ?? null,
            streaming_providers: f.streaming_providers,
            articles: articlesByFilm.get(f.id),
            watchlisted: watchlist.has(f.id),
        });
    }

    // 6. ARCHI tra i film mostrati: una sola linea per coppia, la più forte
    const bestByPair = new Map<string, { fromIdx: number; toIdx: number; e: EdgeRow }>();
    for (const e of [...readEdges, ...missingEdges]) {
        const fromIdx = filmIdToIndex.get(e.from_film_id);
        const toIdx = filmIdToIndex.get(e.to_film_id);
        if (fromIdx === undefined || toIdx === undefined || fromIdx === toIdx) continue;
        const pairKey = fromIdx < toIdx ? `${fromIdx}-${toIdx}` : `${toIdx}-${fromIdx}`;
        const cur = bestByPair.get(pairKey);
        if (!cur || strongerEdge(e, cur.e) > 0) bestByPair.set(pairKey, { fromIdx, toIdx, e });
    }
    // Dal più forte: chi taglia l'elenco (src/app/sphere/page.tsx) tiene i collegamenti migliori
    const edges: FilmEdge[] = Array.from(bestByPair.values())
        .sort((a, b) => strongerEdge(b.e, a.e) || a.fromIdx - b.fromIdx || a.toIdx - b.toIdx)
        .map(({ fromIdx, toIdx, e }) => ({ from: fromIdx, to: toIdx, type: e.type, label: translateEdgeLabel(e.label || "", themeTr), weight: e.weight ?? 1 }));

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
