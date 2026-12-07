/**
 * TRADUZIONE DEI TEMI E DEI GENERI
 * --------------------------------
 * I temi dei film (`film_themes.theme`) sono in inglese e restano invariati nel database:
 * la traduzione sta in `theme_translations (theme, theme_it)` e si applica in lettura,
 * con il testo originale come ripiego. I generi sono un insieme chiuso: la traduzione
 * è qui sotto.
 *
 * Funzioni pure, senza import: le usano il server (graph.ts, catalog.ts), i test e gli
 * script in scripts/ (Node importa direttamente il file .ts, solo sintassi "cancellabile").
 */

/** tema originale → tema in italiano */
export type ThemeTranslations = Record<string, string>;

/** Generi dei film (insieme chiuso, nomi TMDB/Letterboxd) */
export const GENRE_IT: Record<string, string> = {
    Action: 'azione',
    Adventure: 'avventura',
    Animation: 'animazione',
    Comedy: 'commedia',
    Crime: 'poliziesco',
    Documentary: 'documentario',
    Drama: 'drammatico',
    Family: 'per famiglie',
    Fantasy: 'fantasy',
    History: 'storico',
    Horror: 'horror',
    Music: 'musicale',
    Mystery: 'mistero',
    Romance: 'sentimentale',
    'Science Fiction': 'fantascienza',
    Thriller: 'thriller',
    'TV Movie': 'film TV',
    War: 'guerra',
    Western: 'western',
};

/** Tema tradotto; senza traduzione resta il testo originale */
export function translateTheme(theme: string, translations: ThemeTranslations | null | undefined): string {
    const it = translations?.[theme];
    return it && it.trim() ? it : theme;
}

export function translateGenre(genre: string): string {
    return GENRE_IT[genre] ?? genre;
}

// Prefissi delle label dei collegamenti automatici (AUTO_LABEL_PREFIXES in src/lib/graph/auto-links.ts)
const THEMES_PREFIX = 'Temi in comune: ';
const GENRES_PREFIX = 'Generi in comune: ';

/**
 * Traduce, al momento della lettura, le label dei collegamenti automatici già salvate in
 * inglese ("Temi in comune: Noir and dark crime dramas (+1)"). Le label scritte dalla
 * redazione non hanno questi prefissi e restano come sono. Se il tema non ha traduzione
 * (o la label è stata troncata) la label resta invariata.
 */
export function translateEdgeLabel(label: string, translations: ThemeTranslations | null | undefined): string {
    if (label.startsWith(THEMES_PREFIX)) {
        const m = label.slice(THEMES_PREFIX.length).match(/^(.+?)( \(\+\d+\))?$/);
        if (!m) return label;
        const theme = translateTheme(m[1], translations);
        return theme === m[1] ? label : `${THEMES_PREFIX}${theme}${m[2] ?? ''}`;
    }
    if (label.startsWith(GENRES_PREFIX)) {
        const genres = label.slice(GENRES_PREFIX.length).split(', ');
        return `${GENRES_PREFIX}${genres.map(translateGenre).join(', ')}`;
    }
    return label;
}

/* ─── CSV (theme,theme_it) e SQL di caricamento ─────────────────────────────────── */

/** CSV con virgolette doppie (RFC 4180): restituisce le righe come array di celle */
export function parseCsv(text: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quoted) {
            if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
            else if (c === '"') quoted = false;
            else cell += c;
        } else if (c === '"') quoted = true;
        else if (c === ',') { row.push(cell); cell = ''; }
        else if (c === '\n' || c === '\r') {
            if (c === '\r' && text[i + 1] === '\n') i++;
            row.push(cell); cell = '';
            if (row.some(x => x !== '')) rows.push(row);
            row = [];
        } else cell += c;
    }
    row.push(cell);
    if (row.some(x => x !== '')) rows.push(row);
    return rows;
}

export function csvCell(value: unknown): string {
    const s = String(value ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Righe `theme,theme_it` del CSV (intestazione obbligatoria; le righe senza traduzione sono saltate) */
export function readTranslationsCsv(text: string): { theme: string; theme_it: string }[] {
    const [header, ...rows] = parseCsv(text.replace(/^﻿/, ''));
    if (!header) return [];
    const ti = header.indexOf('theme');
    const ii = header.indexOf('theme_it');
    if (ti < 0 || ii < 0) throw new Error('Il CSV deve avere le colonne "theme" e "theme_it".');
    const out = new Map<string, string>();
    for (const r of rows) {
        const theme = (r[ti] ?? '').trim();
        const it = (r[ii] ?? '').trim();
        if (theme && it) out.set(theme, it);
    }
    return Array.from(out, ([theme, theme_it]) => ({ theme, theme_it }));
}

const sqlString = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** INSERT ... ON CONFLICT DO UPDATE per theme_translations */
export function translationsSql(rows: { theme: string; theme_it: string }[]): string {
    if (rows.length === 0) return '-- Nessuna traduzione nel CSV.\n';
    const values = rows.map(r => `    (${sqlString(r.theme)}, ${sqlString(r.theme_it)})`).join(',\n');
    return [
        'INSERT INTO public.theme_translations (theme, theme_it)',
        'VALUES',
        values,
        'ON CONFLICT (theme) DO UPDATE SET theme_it = EXCLUDED.theme_it, updated_at = now();',
        '',
    ].join('\n');
}
