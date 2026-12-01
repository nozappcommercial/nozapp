/**
 * OFFERTE STREAMING DALL'API "STREAMING AVAILABILITY" (RapidAPI)
 * ---------------------------------------------------------------
 * Converte la risposta di /shows/search/title nelle voci salvate in
 * films.streaming_providers. Usato da /api/admin/sync-streaming e da
 * scripts/resync-streaming.mjs (Node lo importa direttamente: solo sintassi TS
 * "cancellabile", nessun import).
 *
 * Una voce per servizio E tipo di offerta (abbonamento, noleggio, acquisto, gratis,
 * canale aggiuntivo), con il prezzo più basso per tipo: la scheda film deve poter
 * dire se il film è incluso nell'abbonamento dell'utente o se, pur abbonato, deve
 * pagare (classifyStreamingOffers in src/lib/streaming-services.ts).
 */

export interface StoredStreamingOffer {
    name: string;
    type: string; // 'subscription' | 'rent' | 'buy' | 'free' | 'addon'
    price?: string;
    link: string;
    addon?: string;
}

interface ApiOption {
    service?: { name?: string };
    type?: string;
    link?: string;
    price?: { formatted?: string };
    addon?: { name?: string };
}

interface ApiShow {
    releaseYear?: number;
    streamingOptions?: Record<string, ApiOption[]>;
}

const amount = (o?: { price?: string }) => {
    const m = o?.price?.match(/(\d+(?:[.,]\d+)?)/);
    return m ? Number(m[1].replace(',', '.')) : Infinity;
};

/**
 * @returns le offerte per l'Italia; [] se il film è stato trovato ma non è disponibile
 *          in Italia; null se l'API non ha trovato nessun film con quel titolo.
 */
export function extractItalianOffers(results: unknown, year: number | null | undefined): StoredStreamingOffer[] | null {
    if (!Array.isArray(results) || results.length === 0) return null;
    const shows = results as ApiShow[];
    // Il primo risultato con anno compatibile (±2), altrimenti il primo
    const best = shows.find(s => Math.abs((s.releaseYear || 0) - Number(year)) <= 2) || shows[0];
    const options = best?.streamingOptions?.it;
    if (!Array.isArray(options)) return [];

    const map = new Map<string, StoredStreamingOffer>();
    for (const p of options) {
        const name = p?.service?.name;
        if (!name || !p.type || !p.link) continue;
        const offer: StoredStreamingOffer = { name, type: p.type, link: p.link };
        if (p.type !== 'subscription' && p.type !== 'free' && p.price?.formatted) offer.price = p.price.formatted;
        if (p.type === 'addon' && p.addon?.name) offer.addon = p.addon.name;
        const key = `${name}|${p.type}|${offer.addon ?? ''}`;
        const prev = map.get(key);
        if (!prev || amount(offer) < amount(prev)) map.set(key, offer);
    }
    return Array.from(map.values());
}
