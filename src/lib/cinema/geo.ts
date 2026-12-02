/**
 * GEOGRAFIA DEI CINEMA (solo funzioni pure, usate nel browser e nei test)
 * -----------------------------------------------------------------------
 * La ricerca "cinema vicini" gira interamente sul dispositivo dell'utente:
 * le coordinate restano nel browser e non vengono mai inviate al server.
 */

export interface LatLng {
    lat: number;
    lng: number;
}

/** Sala dell'elenco pubblico (/api/cinema/directory), campi brevi per alleggerire il JSON */
export interface DirectoryCinema {
    id: string;
    name: string;
    lat: number;
    lng: number;
    address: string | null;
    city: string | null;
    province: string | null;
    website: string | null;
    screens: number | null;
}

export interface NearbyCinema {
    cinema: DirectoryCinema;
    distanceKm: number;
}

/** Raggi proposti all'utente (km). Il primo è il default. */
export const RADIUS_OPTIONS_KM = [15, 5, 30, 50] as const;
export const DEFAULT_RADIUS_KM = 15;
/** Se nel raggio scelto non c'è nulla si allarga fino a questo limite */
export const MAX_RADIUS_KM = 50;

const EARTH_RADIUS_KM = 6371;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Distanza in linea d'aria (formula dell'emisenoverso), in km */
export function haversineKm(a: LatLng, b: LatLng): number {
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Arrotonda una coordinata (2 decimali ≈ 1 km): è la precisione massima che
 * l'app conserva, anche solo in memoria. Basta per trovare le sale vicine.
 */
export function roundCoord(value: number, decimals = 2): number {
    const f = 10 ** decimals;
    return Math.round(value * f) / f;
}

export function isValidLatLng(p: Partial<LatLng> | null | undefined): p is LatLng {
    return !!p
        && typeof p.lat === 'number' && typeof p.lng === 'number'
        && Number.isFinite(p.lat) && Number.isFinite(p.lng)
        && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
}

/** Sale entro radiusKm da origin, dalla più vicina */
export function cinemasWithin(cinemas: DirectoryCinema[], origin: LatLng, radiusKm: number): NearbyCinema[] {
    return cinemas
        .map(cinema => ({ cinema, distanceKm: haversineKm(origin, cinema) }))
        .filter(n => n.distanceKm <= radiusKm)
        .sort((a, b) => a.distanceKm - b.distanceKm);
}

/**
 * Cerca nel raggio scelto; se è vuoto allarga ai raggi successivi fino a MAX_RADIUS_KM.
 * radiusKm nel risultato è il raggio effettivamente usato (≥ quello richiesto).
 */
export function findNearby(
    cinemas: DirectoryCinema[],
    origin: LatLng,
    radiusKm: number,
): { radiusKm: number; results: NearbyCinema[]; widened: boolean } {
    const steps = [radiusKm, ...[15, 30, MAX_RADIUS_KM].filter(r => r > radiusKm)];
    for (const r of steps) {
        const results = cinemasWithin(cinemas, origin, r);
        if (results.length > 0) return { radiusKm: r, results, widened: r !== radiusKm };
    }
    return { radiusKm: steps[steps.length - 1], results: [], widened: steps.length > 1 };
}

/** Tolleranza (km) entro cui una sala con sito web batte la più vicina che non ce l'ha */
const WEBSITE_TOLERANCE_KM = 2;

/**
 * Sala consigliata: la più vicina; ma se entro WEBSITE_TOLERANCE_KM in più ce n'è una
 * con un sito web (dove leggere gli orari), si preferisce quella.
 * `nearby` deve essere già ordinato per distanza (come da cinemasWithin/findNearby).
 */
export function recommendCinema(nearby: NearbyCinema[]): NearbyCinema | null {
    if (nearby.length === 0) return null;
    const nearest = nearby[0];
    if (nearest.cinema.website) return nearest;
    const withSite = nearby.find(
        n => n.cinema.website && n.distanceKm - nearest.distanceKm <= WEBSITE_TOLERANCE_KM,
    );
    return withSite ?? nearest;
}

export function formatDistance(km: number): string {
    if (km < 1) return `${Math.max(100, Math.round(km * 10) * 100)} m`;
    if (km < 10) return `${km.toFixed(1).replace('.', ',')} km`;
    return `${Math.round(km)} km`;
}

/** Link a una mappa per l'indicazione stradale: usa nome + indirizzo, non la posizione dell'utente */
export function mapsUrl(c: Pick<DirectoryCinema, 'name' | 'lat' | 'lng' | 'address' | 'city'>): string {
    const q = [c.name, c.address, c.city].filter(Boolean).join(', ');
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q || `${c.lat},${c.lng}`)}`;
}
