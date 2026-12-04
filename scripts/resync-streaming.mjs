#!/usr/bin/env node
/**
 * resync-streaming.mjs
 * --------------------
 * Ri-sincronizza `films.streaming_providers` per i film GIÀ sincronizzati, con il
 * formato completo (una voce per servizio e tipo di offerta, prezzo e canale
 * aggiuntivo), così la scheda film può dire se il film è incluso nell'abbonamento
 * dell'utente o a pagamento. /api/admin/sync-streaming tratta solo i film senza dati.
 *
 * Usa la stessa estrazione della route: src/lib/streaming-offers.ts (Node la importa
 * direttamente, servono Node ≥ 22.18 per i file .ts).
 *
 * Modalità:
 *   node scripts/resync-streaming.mjs             → DRY-RUN (default): non scrive nulla
 *   node scripts/resync-streaming.mjs --apply     → scrive su Supabase
 *
 * Opzioni:
 *   --limit=N        elabora solo i primi N film (ordinati per id)
 *   --delay=MS       pausa tra le chiamate all'API (default 700)
 *   --env=percorso   file .env da caricare (default: .env.local, poi .env)
 *
 * Sicurezza dei dati: se l'API risponde con un errore o non trova il film, i dati
 * esistenti restano come sono. Ogni chiamata conta sulla quota RapidAPI.
 *
 * Variabili: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RAPIDAPI_KEY
 * Output (stdout): CSV `id,titolo,offerte_prima,offerte_dopo,esito`. I log vanno su stderr.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { extractItalianOffers } from '../src/lib/streaming-offers.ts';

const RAPIDAPI_URL = 'https://streaming-availability.p.rapidapi.com/shows/search/title';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? true];
}));
const APPLY = !!args.apply;
const LIMIT = args.limit ? Number(args.limit) : Infinity;
const DELAY = args.delay ? Number(args.delay) : 700;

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

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, RAPIDAPI_KEY: rapidKey } = process.env;
if (!url || !key || !rapidKey) {
    console.error('Mancano NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o RAPIDAPI_KEY.');
    process.exit(1);
}

const supabase = createClient(url, key);
const csv = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
const summary = (offers) => (offers || []).map((o) => `${o.name}:${o.type}${o.price ? ` ${o.price}` : ''}${o.addon ? ` (${o.addon})` : ''}`).sort().join(' | ');
const signature = (offers) => JSON.stringify((offers || []).map((o) => [o.name, o.type, o.price ?? '', o.addon ?? '', o.link]).sort());

async function fetchShow(title) {
    const u = `${RAPIDAPI_URL}?title=${encodeURIComponent(title)}&country=it&show_type=movie`;
    for (let attempt = 0; attempt < 3; attempt++) {
        const res = await fetch(u, { headers: { 'x-rapidapi-key': rapidKey, 'x-rapidapi-host': 'streaming-availability.p.rapidapi.com' } });
        if (res.status === 429) { await sleep(5000 * (attempt + 1)); continue; }
        if (!res.ok) return { error: `HTTP ${res.status}` };
        return { data: await res.json() };
    }
    return { error: 'HTTP 429 (troppe richieste)' };
}

const { data: films, error } = await supabase
    .from('films')
    .select('id, title, year, streaming_providers')
    .not('streaming_providers', 'is', null)
    .order('id', { ascending: true });
if (error) { console.error('Lettura dei film non riuscita:', error.message); process.exit(1); }

const list = films.slice(0, LIMIT);
console.error(`${APPLY ? 'APPLY' : 'DRY-RUN'}: ${list.length} film da controllare (pausa ${DELAY} ms).`);
console.log('id,titolo,offerte_prima,offerte_dopo,esito');

const counts = { aggiornato: 0, invariato: 0, non_trovato: 0, errore: 0 };
for (const [i, film] of list.entries()) {
    if (i > 0) await sleep(DELAY);
    const { data, error: apiError } = await fetchShow(film.title);
    let outcome, next = null;
    if (apiError) outcome = 'errore';
    else {
        next = extractItalianOffers(data, film.year);
        if (next === null) outcome = 'non_trovato';
        else if (signature(next) === signature(film.streaming_providers)) outcome = 'invariato';
        else outcome = 'aggiornato';
    }
    if (outcome === 'aggiornato' && APPLY) {
        const { error: upErr } = await supabase.from('films').update({ streaming_providers: next }).eq('id', film.id);
        if (upErr) { outcome = 'errore'; console.error(`  ${film.title}: scrittura non riuscita (${upErr.message})`); }
    }
    counts[outcome]++;
    console.log([film.id, csv(film.title), csv(summary(film.streaming_providers)), csv(next ? summary(next) : ''), apiError ? `${outcome} ${apiError}` : outcome].join(','));
    if ((i + 1) % 10 === 0) console.error(`  ${i + 1}/${list.length}…`);
}

console.error(`Fatto. ${JSON.stringify(counts)}${APPLY ? '' : ' (dry-run: nessuna scrittura)'}`);
