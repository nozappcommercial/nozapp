#!/usr/bin/env node
/**
 * auto-link-films.mjs
 * -------------------
 * Crea archi in `editorial_edges` tra film con temi e generi in comune
 * (logica in src/lib/graph/auto-links.ts), così la sfera ha Affinità e Scoperta
 * anche senza collegamenti scritti a mano. Le coppie già collegate non vengono toccate.
 *
 * Modalità:
 *   node scripts/auto-link-films.mjs                       → DRY-RUN: CSV delle proposte e statistiche
 *   node scripts/auto-link-films.mjs --propose             → DRY-RUN delle proposte per la redazione
 *   node scripts/auto-link-films.mjs --propose --apply     → scrive le proposte in edge_proposals: la redazione le
 *                                                            approva o rifiuta da /admin/collegamenti (consigliato)
 *   node scripts/auto-link-films.mjs --apply               → inserisce gli archi direttamente e salva gli id in un file JSON
 *   node scripts/auto-link-films.mjs --rollback=FILE.json  → cancella gli archi elencati nel file
 *   node scripts/auto-link-films.mjs --relabel             → DRY-RUN: rigenera SOLO le label degli archi
 *                                                            automatici con i temi tradotti (CSV vecchia/nuova)
 *   node scripts/auto-link-films.mjs --relabel --apply     → scrive le nuove label
 *
 * Le label usano i temi tradotti (tabella theme_translations, se esiste) e i generi in
 * italiano (src/lib/theme-translations.ts).
 *
 * Come --relabel riconosce gli archi automatici (le label della redazione non si toccano):
 *   1. la label inizia con "Temi in comune: " o "Generi in comune: " (prefissi scritti solo
 *      da questo script; una label modificata a mano da /admin/collegamenti di solito non li ha), E
 *   2. l'id dell'arco compare in uno dei file scripts/auto-links-*.json salvati da --apply
 *      (o nei file indicati con --ids-from=FILE,FILE).
 *   Con --match=label basta la condizione 1 (utile se i file JSON sono andati persi).
 *
 * Opzioni: --per-film=4 --threshold=0.3 --min-per-film=2 --floor=0.15
 *          --only=ID,ID   (proposte solo per questi film: utile dopo aver importato film nuovi)
 *          --env=percorso (default .env.local, poi .env)
 * Variabili: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY. Node ≥ 22.18.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { autoLinkLabel, isAutoLinkLabel, pairKey, proposeLinks, sharedFeatures, themeIdf } from '../src/lib/graph/auto-links.ts';
import { translateGenre, translateTheme } from '../src/lib/theme-translations.ts';

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? true];
}));

function loadEnv(file) {
    if (!fs.existsSync(file)) return false;
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
        const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
        if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
    return true;
}
if (args.env) loadEnv(path.resolve(args.env));
else if (!loadEnv(path.resolve('.env.local'))) loadEnv(path.resolve('.env'));

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!url || !key) { console.error('Mancano NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY.'); process.exit(1); }
const supabase = createClient(url, key);

if (args.rollback) {
    const ids = JSON.parse(fs.readFileSync(path.resolve(args.rollback), 'utf8')).ids || [];
    for (let i = 0; i < ids.length; i += 200) {
        const { error } = await supabase.from('editorial_edges').delete().in('id', ids.slice(i, i + 200));
        if (error) { console.error('Cancellazione non riuscita:', error.message); process.exit(1); }
    }
    console.error(`Cancellati ${ids.length} archi.`);
    process.exit(0);
}

const all = async (table, select) => {
    const rows = [];
    for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from(table).select(select).range(from, from + 999);
        if (error) throw error;
        rows.push(...data);
        if (data.length < 1000) break;
    }
    return rows;
};

/** Traduzioni dei temi; prima della migrazione la tabella non esiste e si usano i temi originali */
async function loadThemeTranslations() {
    try {
        const rows = await all('theme_translations', 'theme, theme_it');
        return Object.fromEntries(rows.map((r) => [r.theme, r.theme_it]));
    } catch (e) {
        console.error(`theme_translations non disponibile (${e.message}): temi in inglese.`);
        return {};
    }
}

/** Coppie già proposte (in attesa, approvate o rifiutate): non vanno riproposte */
async function loadProposalPairs() {
    try {
        const rows = await all('edge_proposals', 'from_film_id, to_film_id, status');
        return rows;
    } catch (e) {
        if (args.propose) {
            console.error(`edge_proposals non disponibile (${e.message}): applica la migrazione 20261205000000_edge_proposals.sql.`);
            process.exit(1);
        }
        return [];
    }
}

const [films, themes, genres, edges, themeTr, proposals] = await Promise.all([
    all('films', 'id, title, year'),
    all('film_themes', 'film_id, theme'),
    all('film_genres', 'film_id, genre'),
    all('editorial_edges', 'id, from_film_id, to_film_id, type, label'),
    loadThemeTranslations(),
    loadProposalPairs(),
]);
const translators = {
    translateTheme: (t) => translateTheme(t, themeTr),
    translateGenre,
};

const byFilm = new Map(films.map((f) => [f.id, { id: f.id, themes: [], genres: [] }]));
themes.forEach((t) => byFilm.get(t.film_id)?.themes.push(t.theme));
genres.forEach((g) => byFilm.get(g.film_id)?.genres.push(g.genre));
const existing = new Set([
    ...edges.map((e) => pairKey(e.from_film_id, e.to_film_id)),
    // Le coppie già proposte (comprese le rifiutate) non tornano
    ...proposals.map((p) => pairKey(p.from_film_id, p.to_film_id)),
]);
const title = new Map(films.map((f) => [f.id, `${f.title}${f.year ? ` (${f.year})` : ''}`]));
const csv = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;

if (args.relabel) {
    let autoIds = null;
    if (args.match !== 'label') {
        const files = typeof args['ids-from'] === 'string'
            ? String(args['ids-from']).split(',').map((f) => path.resolve(f))
            : fs.readdirSync(path.resolve('scripts')).filter((f) => /^auto-links-.*\.json$/.test(f)).map((f) => path.resolve('scripts', f));
        if (files.length === 0) {
            console.error('Nessun file scripts/auto-links-*.json: impossibile sapere quali archi sono automatici.');
            console.error('Indica i file con --ids-from=FILE,FILE oppure usa --match=label (solo il prefisso della label).');
            process.exit(1);
        }
        autoIds = new Set(files.flatMap((f) => JSON.parse(fs.readFileSync(f, 'utf8')).ids || []));
        console.error(`Archi automatici dai file: ${autoIds.size} (${files.map((f) => path.relative(process.cwd(), f)).join(', ')})`);
    }
    const idf = themeIdf(Array.from(byFilm.values()));
    const changes = [];
    let skippedManual = 0;
    for (const e of edges) {
        if (!isAutoLinkLabel(e.label)) { if (autoIds?.has(e.id)) skippedManual++; continue; }
        if (autoIds && !autoIds.has(e.id)) { skippedManual++; continue; }
        const a = byFilm.get(e.from_film_id), b = byFilm.get(e.to_film_id);
        if (!a || !b) continue;
        const { sharedThemes, sharedGenres } = sharedFeatures(a, b, idf);
        const label = autoLinkLabel(e.type, sharedThemes, sharedGenres, translators);
        if (label !== e.label) changes.push({ id: e.id, from: e.from_film_id, to: e.to_film_id, old: e.label, label });
    }
    console.log('id,da,a,vecchia,nuova');
    changes.forEach((c) => console.log([c.id, csv(title.get(c.from)), csv(title.get(c.to)), csv(c.old), csv(c.label)].join(',')));
    console.error(`Label da aggiornare: ${changes.length}. Archi non automatici o modificati a mano, lasciati invariati: ${skippedManual}.`);
    if (!args.apply) { console.error('Dry-run: nessuna scrittura. Usa --relabel --apply per aggiornare le label.'); process.exit(0); }
    let updated = 0;
    for (const c of changes) {
        const { error } = await supabase.from('editorial_edges').update({ label: c.label }).eq('id', c.id);
        if (error) { console.error(`Aggiornamento di ${c.id} non riuscito: ${error.message}`); continue; }
        updated++;
    }
    console.error(`Label aggiornate: ${updated}/${changes.length}.`);
    process.exit(0);
}

let links = proposeLinks(Array.from(byFilm.values()), {
    perFilm: args['per-film'] ? Number(args['per-film']) : undefined,
    threshold: args.threshold ? Number(args.threshold) : undefined,
    minPerFilm: args['min-per-film'] ? Number(args['min-per-film']) : undefined,
    floor: args.floor ? Number(args.floor) : undefined,
    existing,
    ...translators,
});
if (args.only) {
    const only = new Set(String(args.only).split(',').map(Number));
    links = links.filter((l) => only.has(l.from) || only.has(l.to));
}

console.log('da,a,tipo,peso,somiglianza,etichetta');
links.forEach((l) => console.log([csv(title.get(l.from)), csv(title.get(l.to)), l.type, l.weight, l.similarity, csv(l.label)].join(',')));

const degree = new Map(films.map((f) => [f.id, 0]));
[...edges.map((e) => [e.from_film_id, e.to_film_id]), ...links.map((l) => [l.from, l.to])].forEach(([a, b]) => {
    degree.set(a, (degree.get(a) || 0) + 1); degree.set(b, (degree.get(b) || 0) + 1);
});
const isolated = films.filter((f) => !degree.get(f.id));
const types = links.reduce((acc, l) => ({ ...acc, [l.type]: (acc[l.type] || 0) + 1 }), {});
console.error(`Proposte: ${links.length} ${JSON.stringify(types)}. Archi esistenti: ${edges.length}. Film ancora isolati: ${isolated.length}${isolated.length ? ` (${isolated.map((f) => f.title).join(', ')})` : ''}.`);

if (!args.apply) {
    console.error(args.propose
        ? 'Dry-run: nessuna scrittura. Usa --propose --apply per salvare le proposte.'
        : 'Dry-run: nessuna scrittura. Usa --propose --apply (proposte da approvare) o --apply (archi diretti).');
    process.exit(0);
}

if (args.propose) {
    let saved = 0;
    for (let i = 0; i < links.length; i += 200) {
        const rows = links.slice(i, i + 200).map((l) => ({
            from_film_id: l.from, to_film_id: l.to, type: l.type, weight: l.weight, label: l.label, similarity: l.similarity,
        }));
        const { error } = await supabase.from('edge_proposals').insert(rows);
        if (error) { console.error('Inserimento delle proposte non riuscito:', error.message, `(già salvate: ${saved})`); process.exit(1); }
        saved += rows.length;
    }
    console.error(`Salvate ${saved} proposte: approvale o rifiutale da /admin/collegamenti.`);
    process.exit(0);
}

const ids = [];
for (let i = 0; i < links.length; i += 200) {
    const rows = links.slice(i, i + 200).map((l) => ({ from_film_id: l.from, to_film_id: l.to, type: l.type, weight: l.weight, label: l.label }));
    const { data, error } = await supabase.from('editorial_edges').insert(rows).select('id');
    if (error) { console.error('Inserimento non riuscito:', error.message, `(già inseriti: ${ids.length})`); break; }
    ids.push(...data.map((d) => d.id));
}
const out = path.resolve(args.out || `scripts/auto-links-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`);
fs.writeFileSync(out, JSON.stringify({ createdAt: new Date().toISOString(), ids }, null, 2));
console.error(`Inseriti ${ids.length} archi. Per annullare: node scripts/auto-link-films.mjs --rollback=${path.relative(process.cwd(), out)}`);
