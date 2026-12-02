/**
 * SALE CINEMATOGRAFICHE DA OPENSTREETMAP
 * --------------------------------------
 * Query Overpass e conversione della risposta nelle righe della tabella `cinemas`.
 * Usato da /api/admin/sync-cinemas (import mensile, non a ogni richiesta utente).
 *
 * Termini d'uso: i dati OSM sono ODbL, la pagina /cinema mostra "© OpenStreetMap".
 * L'istanza principale overpass-api.de non va usata da siti/app (policy FOSSGIS):
 * si usano istanze comunitarie che lo consentono, in ordine, oppure OVERPASS_URL.
 */

import { haversineKm } from './geo';

/**
 * Istanze provate in ordine (wiki OSM "Overpass API", dic. 2026):
 * - ovp.dresel.systems: gratuita, senza chiave, max 4 query parallele per IP, chiede uno User-Agent;
 * - overpass.private.coffee: gratuita, senza limiti, "avvisare per progetti su larga scala".
 */
export const DEFAULT_OVERPASS_URLS = [
    'https://ovp.dresel.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
] as const;

/** Tutte le sale (nodi, aree e relazioni) dentro i confini italiani, con il centro delle aree */
export const ITALY_CINEMAS_QUERY = `[out:json][timeout:180];
area["ISO3166-1"="IT"][admin_level=2]->.it;
nwr["amenity"="cinema"](area.it);
out center tags;`;

export interface OverpassElement {
    type: 'node' | 'way' | 'relation';
    id: number;
    lat?: number;
    lon?: number;
    center?: { lat: number; lon: number };
    tags?: Record<string, string>;
}

export interface CinemaRow {
    id: string;
    name: string;
    lat: number;
    lng: number;
    address: string | null;
    city: string | null;
    province: string | null;
    postcode: string | null;
    website: string | null;
    screens: number | null;
}

const clean = (v?: string) => {
    const t = v?.trim();
    return t ? t : null;
};

/** Accetta solo URL http(s); aggiunge https:// ai domini scritti senza schema */
export function normalizeWebsite(raw?: string): string | null {
    let v = clean(raw?.split(';')[0]);
    if (!v) return null;
    if (!/^https?:\/\//i.test(v)) {
        if (!/^[\w-]+(\.[\w-]+)+/.test(v)) return null;
        v = `https://${v}`;
    }
    try {
        const url = new URL(v);
        return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
    } catch {
        return null;
    }
}

function parseScreens(raw?: string): number | null {
    const n = Number.parseInt(raw ?? '', 10);
    return Number.isFinite(n) && n > 0 && n < 100 ? n : null;
}

/** Un elemento Overpass → riga `cinemas`; null se senza nome o senza coordinate */
export function elementToCinema(el: OverpassElement): CinemaRow | null {
    const tags = el.tags ?? {};
    // Sale chiuse o dismesse rimaste sulla mappa
    if (tags['disused:amenity'] || tags['abandoned'] === 'yes' || tags['disused'] === 'yes') return null;

    const name = clean(tags.name);
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (!name || typeof lat !== 'number' || typeof lng !== 'number') return null;

    const street = clean(tags['addr:street']);
    // OSM separa più civici con ";" ("30;32"): in pagina diventa "30-32"
    const number = clean(tags['addr:housenumber'])?.replace(/\s*;\s*/g, '-') ?? null;
    const address = street ? (number ? `${street}, ${number}` : street) : clean(tags['addr:full']);

    return {
        id: `${el.type}/${el.id}`,
        name,
        lat,
        lng,
        address,
        city: clean(tags['addr:city']) ?? clean(tags['is_in:city']),
        province: clean(tags['addr:province']),
        postcode: clean(tags['addr:postcode']),
        website: normalizeWebsite(tags.website ?? tags['contact:website'] ?? tags.url),
        screens: parseScreens(tags.screen ?? tags.screens),
    };
}

const normName = (s: string) =>
    s.toLocaleLowerCase('it-IT').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

const filled = (c: CinemaRow) =>
    [c.address, c.city, c.province, c.postcode, c.website, c.screens].filter(v => v !== null).length;

/** Stessa sala mappata due volte (es. nodo dentro l'edificio): stesso nome entro questa distanza */
const DUPLICATE_DISTANCE_KM = 0.15;

/**
 * Converte la risposta Overpass e rimuove i doppioni, tenendo la versione più completa
 * (a parità, l'area/relazione rispetto al nodo).
 */
export function parseOverpassCinemas(elements: OverpassElement[]): CinemaRow[] {
    const rank = (c: CinemaRow) => filled(c) * 10 + (c.id.startsWith('node/') ? 0 : 1);
    const rows = elements
        .map(elementToCinema)
        .filter((c): c is CinemaRow => c !== null)
        .sort((a, b) => rank(b) - rank(a));

    const kept: CinemaRow[] = [];
    for (const row of rows) {
        const key = normName(row.name);
        const dup = kept.find(k => normName(k.name) === key && haversineKm(k, row) <= DUPLICATE_DISTANCE_KM);
        if (!dup) kept.push(row);
    }
    return kept.sort((a, b) => a.id.localeCompare(b.id));
}
