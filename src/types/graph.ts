/**
 * TIPI DEL GRAFO DELLA SFERA
 * --------------------------
 * Dati prodotti da getPersonalizedGraph() (src/app/actions/graph.ts) e usati dalla
 * sfera (src/components/sphere-v2), dal profilo e dai test.
 */

/** Guscio della sfera: 0 Pilastri, 1 Affinità, 2 Scoperta */
export type ShellLevel = 0 | 1 | 2;

export interface FilmNode {
    id: number;
    title: string;
    year: number;
    dir: string;
    shell: number;
    tags: string[];
    poster?: string[];
    poster_url?: string | null;
    /** Durata in minuti (films.minute), se nota */
    minutes?: number | null;
    interaction?: 'seen' | 'liked' | 'ignored';
    /** Data dell'interazione (ISO): ordine delle tappe del percorso nella sfera */
    interaction_at?: string | null;
    streaming_providers?: StreamingProvider[] | null;
    /** Articoli della redazione che citano il film (article_films), dal più recente */
    articles?: { slug: string; title: string }[];
    /** Nella lista "Da vedere" dell'utente */
    watchlisted?: boolean;
}

/** Piattaforma restituita da /api/admin/sync-streaming (films.streaming_providers) */
export interface StreamingProvider {
    name: string;
    type: 'subscription' | 'rent' | 'buy' | 'free' | 'addon' | string;
    price?: string;
    link: string;
    /** Per type 'addon': canale aggiuntivo richiesto (es. "MUBI" su Prime Video Channels) */
    addon?: string;
}

export interface FilmEdge {
    /** Indici dei nodi nell'array dei film (non id del database) */
    from: number;
    to: number;
    type: string;
    label: string;
    /** editorial_edges.weight (default 1): layout della sfera e forza del collegamento */
    weight?: number;
    /**
     * Linea disegnata anche a riposo (default sì). false: il collegamento conta per percorso,
     * "Perché", rilevanza e scheda, ma la linea compare solo con uno dei due film selezionato
     * o sotto il puntatore (scelta in src/lib/sphere-v2/resting-edges.ts)
     */
    rest?: boolean;
}
