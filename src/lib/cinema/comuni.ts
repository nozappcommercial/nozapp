/**
 * RICERCA DI UN COMUNE (/cinema)
 * ------------------------------
 * Elenco statico in public/data/comuni.json (scripts/build-comuni.mjs, dati OpenStreetMap):
 * il browser lo scarica solo quando l'utente scrive nella casella, e la ricerca avviene
 * nel dispositivo. Nessun geocoder esterno, nessun dato inviato.
 */

export interface Comune {
    name: string;
    /** Sigla della provincia (es. "MI"); vuota se sconosciuta */
    province: string;
    lat: number;
    lng: number;
}

/** Formato compatto del file: [nome, sigla, lat, lng] */
export type ComuneRow = [string, string, number, number];

export const COMUNI_URL = '/data/comuni.json';

export const comuneFromRow = ([name, province, lat, lng]: ComuneRow): Comune => ({ name, province, lat, lng });

/** Minuscolo, senza accenti né apostrofi, spazi normalizzati: "Sant'Agata" ~ "santagata" ~ "sant agata" */
export function normalizeName(s: string): string {
    return s
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/['’`\-.]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

const compact = (s: string) => s.replace(/ /g, '');

export function comuneLabel(c: Comune): string {
    return c.province ? `${c.name} (${c.province})` : c.name;
}

/**
 * Comuni che corrispondono al testo: prima i nomi uguali, poi quelli che iniziano con il
 * testo, poi quelli che lo contengono; a parità, i nomi più corti e in ordine alfabetico.
 * Un "(MI)" o "MI" finale filtra per provincia.
 */
export function searchComuni(list: readonly Comune[], query: string, limit = 8): Comune[] {
    let q = normalizeName(query.replace(/[()]/g, ' '));
    let province: string | null = null;
    const prov = q.match(/^(.*\S)\s+([a-z]{2})$/);
    if (prov && list.some(c => c.province.toLowerCase() === prov[2])) {
        q = prov[1];
        province = prov[2].toUpperCase();
    }
    if (q.length < 2) return [];
    const qc = compact(q);
    const scored: { c: Comune; rank: number }[] = [];
    for (const c of list) {
        if (province && c.province !== province) continue;
        const n = normalizeName(c.name);
        const nc = compact(n);
        let rank: number;
        if (n === q || nc === qc) rank = 0;
        else if (n.startsWith(q) || nc.startsWith(qc)) rank = 1;
        else if (n.includes(` ${q}`)) rank = 2;
        else if (nc.includes(qc)) rank = 3;
        else continue;
        scored.push({ c, rank });
    }
    scored.sort((a, b) => a.rank - b.rank || a.c.name.length - b.c.name.length || a.c.name.localeCompare(b.c.name, 'it') || a.c.province.localeCompare(b.c.province));
    return scored.slice(0, limit).map(s => s.c);
}
