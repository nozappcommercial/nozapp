/**
 * STREAMING SERVICES
 * ------------------
 * Lista unica dei servizi streaming, usata da:
 *  - onboarding (OnboardingFlow, passo "abbonamenti")
 *  - profilo (ProfileStreaming)
 *  - pannello film (MovieDetailPanel) per evidenziare le piattaforme dell'utente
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
