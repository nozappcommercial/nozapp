#!/usr/bin/env node
/**
 * export-themes.mjs — SOLA LETTURA
 * --------------------------------
 * Estrae l'elenco distinto dei temi (`film_themes.theme`) con il numero di film per tema
 * e lo salva in un CSV `theme,film_count,theme_it`, ordinato dal tema più diffuso.
 * La colonna theme_it è già compilata con le traduzioni presenti in
 * scripts/data/theme-translations.csv (se esiste): restano da tradurre le righe vuote.
 *
 * Uso:
 *   node scripts/export-themes.mjs                         → scripts/out/themes.csv
 *   node scripts/export-themes.mjs --out=temi.csv
 *   node scripts/export-themes.mjs --translations=altro.csv
 *   node scripts/export-themes.mjs --env=.env.production.local
 *
 * Variabili: NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY (film_themes ha
 * lettura pubblica: basta la chiave anonima). Lette da .env.local, poi .env, oppure --env.
 * Node ≥ 22.18 (importa direttamente src/lib/theme-translations.ts).
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { csvCell, readTranslationsCsv } from '../src/lib/theme-translations.ts';

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, '').split('=');
    return [k, v.length ? v.join('=') : true];
}));

for (const f of typeof args.env === 'string' ? [args.env] : ['.env.local', '.env']) {
    const p = path.resolve(f);
    if (fs.existsSync(p)) { process.loadEnvFile(p); console.error(`[env] caricato ${f}`); break; }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) { console.error('Mancano NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY.'); process.exit(1); }
const supabase = createClient(url, key, { auth: { persistSession: false } });

const counts = new Map();
for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('film_themes').select('film_id, theme').order('film_id').order('theme').range(from, from + 999);
    if (error) { console.error('Lettura di film_themes non riuscita:', error.message); process.exit(1); }
    for (const r of data) counts.set(r.theme, (counts.get(r.theme) || 0) + 1);
    if (data.length < 1000) break;
}

const trFile = path.resolve(typeof args.translations === 'string' ? args.translations : 'scripts/data/theme-translations.csv');
const known = new Map(fs.existsSync(trFile) ? readTranslationsCsv(fs.readFileSync(trFile, 'utf8')).map((r) => [r.theme, r.theme_it]) : []);

const rows = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
const csv = ['theme,film_count,theme_it', ...rows.map(([t, n]) => [csvCell(t), n, csvCell(known.get(t) ?? '')].join(','))].join('\n') + '\n';

const out = path.resolve(typeof args.out === 'string' ? args.out : 'scripts/out/themes.csv');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, csv);
const missing = rows.filter(([t]) => !known.has(t)).length;
console.error(`Temi distinti: ${rows.length}. Già tradotti: ${rows.length - missing}. Da tradurre: ${missing}.`);
console.error(`CSV salvato in ${path.relative(process.cwd(), out)}`);
