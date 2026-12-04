#!/usr/bin/env node
/**
 * theme-translations-sql.mjs — NON tocca il database
 * --------------------------------------------------
 * Trasforma il CSV rivisto delle traduzioni (`theme,theme_it`; un'eventuale colonna
 * film_count viene ignorata) nella migrazione che carica `theme_translations` con
 * INSERT ... ON CONFLICT (theme) DO UPDATE. Le righe con theme_it vuoto sono saltate.
 *
 * Uso:
 *   node scripts/theme-translations-sql.mjs
 *       legge scripts/data/theme-translations.csv
 *       scrive supabase/migrations/20261204000100_theme_translations_data.sql
 *   node scripts/theme-translations-sql.mjs --in=scripts/out/themes.csv --out=percorso.sql
 *
 * La migrazione va applicata a mano DOPO 20261204000000_theme_translations.sql.
 * Rilanciarla aggiorna le traduzioni cambiate (idempotente).
 */

import fs from 'node:fs';
import path from 'node:path';
import { readTranslationsCsv, translationsSql } from '../src/lib/theme-translations.ts';

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, '').split('=');
    return [k, v.length ? v.join('=') : true];
}));

const input = path.resolve(typeof args.in === 'string' ? args.in : 'scripts/data/theme-translations.csv');
const output = path.resolve(typeof args.out === 'string' ? args.out : 'supabase/migrations/20261204000100_theme_translations_data.sql');
if (!fs.existsSync(input)) {
    console.error(`CSV non trovato: ${path.relative(process.cwd(), input)}`);
    console.error('Prima esporta i temi con: node scripts/export-themes.mjs');
    process.exit(1);
}

const rows = readTranslationsCsv(fs.readFileSync(input, 'utf8'));
const header = [
    '-- Traduzioni dei temi (generato da scripts/theme-translations-sql.mjs: non modificare a mano)',
    `-- Fonte: ${path.relative(process.cwd(), input)} · ${rows.length} traduzioni`,
    '-- Richiede 20261204000000_theme_translations.sql. Idempotente.',
    '',
].join('\n');
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, header + translationsSql(rows));
console.error(`Scritte ${rows.length} traduzioni in ${path.relative(process.cwd(), output)}`);
