/**
 * STREAMING SERVICES
 * ------------------
 * Lista unica dei servizi streaming, usata da:
 *  - onboarding (OnboardingFlow, passo "abbonamenti")
 *  - profilo (ProfileStreaming)
 *  - scheda film della sfera (MovieDetailSections) per evidenziare le piattaforme dell'utente
 *
 * `id` è il valore salvato in `users.streaming_subscriptions` ed è il nome del servizio
 * come lo restituisce l'API Streaming Availability (RapidAPI) e come viene salvato in
 * `films.streaming_providers[].name` da /api/admin/sync-streaming.
 * `aliases` copre nomi alternativi dell'API e gli ID salvati in passato dal profilo
 * (es. "Apple TV+", "MUBI", "Sky"), così gli abbonamenti esistenti restano riconosciuti.
 */

export interface StreamingService {
    id: string;
    name: string;
    logo: string;
    aliases?: string[];
}

export const STREAMING_SERVICES: StreamingService[] = [
    { id: 'Netflix', name: 'Netflix', logo: '/logos/Netflix_2015_logo.svg' },
    { id: 'Prime Video', name: 'Prime Video', logo: '/logos/Prime_Video_logo_(2024).svg', aliases: ['Amazon Prime Video', 'Amazon Prime'] },
    { id: 'Disney+', name: 'Disney+', logo: '/logos/Disney+_(black)_logo.svg', aliases: ['Disney Plus'] },
    { id: 'Apple TV', name: 'Apple TV+', logo: '/logos/Apple_TV_Plus_Logo.svg', aliases: ['Apple TV+', 'Apple TV Plus'] },
    // In Italia lo streaming di Sky è NOW: l'API lo chiama "Now". Logo Sky, etichetta "Sky / NOW".
    { id: 'Now', name: 'Sky / NOW', logo: '/logos/Sky_Group_logo_2020.svg', aliases: ['Sky', 'Sky Go', 'NOW', 'Now TV'] },
    { id: 'Paramount+', name: 'Paramount+', logo: '/logos/Paramount_Plus.svg', aliases: ['Paramount Plus'] },
    { id: 'HBO Max', name: 'Max', logo: '/logos/HBO_Max_Logo_(October_2019_Print).svg', aliases: ['Max'] },
    { id: 'Mubi', name: 'MUBI', logo: '/logos/Mubi_logo.svg', aliases: ['MUBI'] },
    { id: 'Crunchyroll', name: 'Crunchyroll', logo: '/logos/Crunchyroll_2024.svg' },
    { id: 'Discovery+', name: 'Discovery+', logo: '/logos/Discovery_Plus_logo.svg', aliases: ['Discovery Plus'] },
    { id: 'Infinity', name: 'Infinity+', logo: '/logos/Infinity+_logo.svg', aliases: ['Infinity+', 'Mediaset Infinity'] },
    { id: 'RaiPlay', name: 'RaiPlay', logo: '/logos/RaiPlay.svg', aliases: ['Rai Play'] },
];

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9+]/g, '');

const lookup = new Map<string, StreamingService>();
for (const service of STREAMING_SERVICES) {
    for (const key of [service.id, service.name, ...(service.aliases || [])]) {
        lookup.set(normalize(key), service);
    }
}

/** Trova il servizio a partire da un ID salvato o da un nome restituito dall'API */
export function findStreamingService(nameOrId: string | null | undefined): StreamingService | undefined {
    if (!nameOrId) return undefined;
    return lookup.get(normalize(nameOrId));
}

/** Converte gli abbonamenti salvati (anche con vecchi ID) negli ID canonici */
export function canonicalSubscriptions(saved: string[] | null | undefined): string[] {
    const out = new Set<string>();
    for (const s of saved || []) {
        const service = findStreamingService(s);
        out.add(service ? service.id : s);
    }
    return Array.from(out);
}

/** true se il provider del film (nome dall'API) è tra gli abbonamenti dell'utente */
export function isSubscribedProvider(providerName: string, subscriptions: string[]): boolean {
    const provider = findStreamingService(providerName);
    const subs = canonicalSubscriptions(subscriptions);
    if (provider) return subs.includes(provider.id);
    return subs.some(s => normalize(s) === normalize(providerName));
}

/* ─── Offerte di un film rispetto agli abbonamenti dell'utente ─────────────────── */

/** Offerta salvata in films.streaming_providers (vedi /api/admin/sync-streaming) */
export interface StreamingOffer {
    name: string;
    type: string; // 'subscription' | 'rent' | 'buy' | 'free' | 'addon'
    price?: string; // es. "3.99 EUR"
    link: string;
    /** Per type 'addon': nome del canale aggiuntivo (es. "MUBI") */
    addon?: string;
}

export type OfferKind = 'included' | 'subscription' | 'free' | 'addon' | 'rent' | 'buy';

export interface ClassifiedOffer {
    kind: OfferKind;
    price?: string;
    addon?: string;
    link: string;
}

export interface ServiceAvailability {
    key: string;
    label: string;
    /** L'utente è abbonato a questo servizio */
    subscribed: boolean;
    /** Si può vedere senza costi aggiuntivi (incluso nell'abbonamento dell'utente o gratis) */
    noExtraCost: boolean;
    /** L'utente è abbonato ma il film su questo servizio è comunque a pagamento */
    paidDespiteSubscription: boolean;
    offers: ClassifiedOffer[];
    link: string;
}

const OFFER_ORDER: Record<OfferKind, number> = { included: 0, free: 1, subscription: 2, addon: 3, rent: 4, buy: 5 };

/** "3.99 EUR" → "3,99 €" (altri formati restano come sono) */
export function formatOfferPrice(price?: string): string | undefined {
    if (!price) return undefined;
    const m = price.trim().match(/^(\d+(?:[.,]\d+)?)\s*(EUR|€)$/i);
    if (!m) return price;
    const n = Number(m[1].replace(',', '.'));
    return `${n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

const priceValue = (price?: string) => {
    const m = price?.match(/(\d+(?:[.,]\d+)?)/);
    return m ? Number(m[1].replace(',', '.')) : Infinity;
};

/**
 * Raggruppa le offerte per servizio e dice, per ognuna, se per l'utente è inclusa,
 * gratuita o a pagamento. Un abbonamento al servizio NON rende gratis un noleggio,
 * un acquisto o un canale aggiuntivo (addon): in quel caso paidDespiteSubscription.
 * Ordine: prima ciò che si vede senza costi, poi gli abbonamenti, poi a pagamento.
 */
export function classifyStreamingOffers(offers: StreamingOffer[] | null | undefined, subscriptions: string[]): ServiceAvailability[] {
    const groups = new Map<string, ServiceAvailability>();
    for (const o of offers || []) {
        if (!o?.name) continue;
        const service = findStreamingService(o.name);
        const key = service?.id ?? normalize(o.name);
        let g = groups.get(key);
        if (!g) {
            const subscribed = isSubscribedProvider(o.name, subscriptions);
            g = { key, label: service?.name ?? o.name, subscribed, noExtraCost: false, paidDespiteSubscription: false, offers: [], link: o.link };
            groups.set(key, g);
        }
        let kind: OfferKind;
        switch (o.type) {
            case 'subscription': kind = g.subscribed ? 'included' : 'subscription'; break;
            case 'free': kind = 'free'; break;
            case 'addon': kind = 'addon'; break;
            case 'buy': kind = 'buy'; break;
            default: kind = 'rent';
        }
        const offer: ClassifiedOffer = { kind, price: o.price, addon: o.addon, link: o.link };
        // Una sola offerta per tipo: tiene il prezzo più basso; i canali aggiuntivi si elencano tutti
        const existing = g.offers.findIndex(x => x.kind === kind);
        if (existing === -1) g.offers.push(offer);
        else if (kind === 'addon') {
            const names = new Set([...(g.offers[existing].addon?.split(', ') ?? []), ...(offer.addon ? [offer.addon] : [])]);
            g.offers[existing] = { ...g.offers[existing], addon: Array.from(names).filter(Boolean).join(', ') || undefined };
        } else if (priceValue(offer.price) < priceValue(g.offers[existing].price)) g.offers[existing] = offer;
    }

    const result = Array.from(groups.values());
    for (const g of result) {
        g.offers.sort((a, b) => OFFER_ORDER[a.kind] - OFFER_ORDER[b.kind]);
        g.noExtraCost = g.offers.some(o => o.kind === 'included' || o.kind === 'free');
        g.paidDespiteSubscription = g.subscribed && !g.noExtraCost;
        g.link = g.offers[0]?.link ?? g.link;
    }
    // Prima le piattaforme dell'utente (incluse, poi a pagamento), poi gratis, in abbonamento, a pagamento
    const rank = (g: ServiceAvailability) => (g.noExtraCost ? (g.subscribed ? 0 : 1) : g.offers.some(o => o.kind === 'subscription') ? 2 : 3);
    return result.sort((a, b) => Number(b.subscribed) - Number(a.subscribed) || rank(a) - rank(b) || a.label.localeCompare(b.label, 'it'));
}

/* ─── Testi della scheda film ─────────────────────────────────────────────────── */

/** "A", "A e B", "A, B e C" */
export function joinItalian(names: string[]): string {
    return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
}

/** Testo di un'offerta nella riga della piattaforma (serviceLabel: nome del servizio della riga) */
export function offerText(o: ClassifiedOffer, serviceLabel: string): string {
    const price = formatOfferPrice(o.price);
    switch (o.kind) {
        case 'included': return '✓ Incluso nel tuo abbonamento';
        case 'subscription': return `Con abbonamento a ${serviceLabel}`;
        case 'free': return 'Gratis';
        case 'addon': return `Con canale aggiuntivo${o.addon ? ` ${o.addon}` : ''}`;
        case 'buy': return `Acquisto${price ? ` ${price}` : ''}`;
        default: return `Noleggio${price ? ` ${price}` : ''}`;
    }
}

/**
 * Frase di sintesi: si può vedere con gli abbonamenti dell'utente? Se no, dice in quali
 * servizi è incluso (che l'utente non ha) e dove, pur abbonato, è solo a pagamento.
 */
export function streamingSummary(groups: ServiceAvailability[], hasSubscriptions: boolean): { text: string; tone: 'ok' | 'paid' } | null {
    const names = (list: ServiceAvailability[]) => joinItalian(list.map(g => g.label));
    const included = groups.filter(g => g.subscribed && g.noExtraCost);
    if (included.length) return { text: `Puoi vederlo con il tuo abbonamento a ${names(included)}.`, tone: 'ok' };
    const free = groups.filter(g => g.noExtraCost);
    if (free.length) return { text: `Disponibile gratis su ${names(free)}.`, tone: 'ok' };
    const otherSubs = groups.filter(g => !g.subscribed && g.offers.some(o => o.kind === 'subscription'));
    const paid = groups.filter(g => g.paidDespiteSubscription);
    const paidText = paid.length ? `su ${names(paid)} è solo a pagamento.` : '';
    if (otherSubs.length) {
        const text = `Incluso in ${names(otherSubs)}, che non hai tra i tuoi abbonamenti.`;
        return { text: paidText ? `${text} ${paidText[0].toUpperCase()}${paidText.slice(1)}` : text, tone: 'paid' };
    }
    if (paid.length) return { text: `Non è incluso nei tuoi abbonamenti: ${paidText}`, tone: 'paid' };
    if (hasSubscriptions) return { text: 'Non è incluso nei tuoi abbonamenti.', tone: 'paid' };
    return null;
}
