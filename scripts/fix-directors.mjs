#!/usr/bin/env node
/**
 * fix-directors.mjs
 * -----------------
 * Corregge la colonna `films.director`, che per errore di import contiene l'attore
 * protagonista (audit 26-11-2026, P1 n. 4). Per ogni film cerca il regista reale
 * per titolo + anno su una delle due fonti:
 *
 *   --source=tmdb      (default) TMDB: /search/movie + /movie/{id}/credits, job "Director".
 *                      Richiede TMDB_API_KEY.
 *   --source=wikidata  Wikidata SPARQL (nessuna chiave, nessun account): film con label
 *                      uguale al titolo (en, it o mul), anno da P577, regista da P57.
 *                      Stesso metodo usato a suo tempo da title-it.py per i titoli italiani.
 *
 * Modalità:
 *   node scripts/fix-directors.mjs                    → DRY-RUN (default): non scrive nulla
 *   node scripts/fix-directors.mjs --apply            → scrive su Supabase
 *
 * Opzioni:
 *   --source=tmdb|wikidata              fonte dei dati (default: tmdb)
 *   --min-confidence=alta|media|bassa   soglia per l'aggiornamento con --apply (default: media)
 *   --limit=N                           elabora solo i primi N film (utile per una prova)
 *   --out=percorso.csv                  salva il CSV anche su file (oltre che su stdout)
 *   --env=percorso                      file .env da caricare (default: .env.local, poi .env)
 *
 * Variabili d'ambiente:
 *   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   sempre
 *   TMDB_API_KEY                                          solo con --source=tmdb
 *   (chiave v3 oppure "Read Access Token" v4)
 *
 * Output (stdout): CSV `id,titolo,vecchio,nuovo,confidenza`. I log vanno su stderr.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Normalizza un titolo o un nome per i confronti (accenti, maiuscole, punteggiatura) */
export const norm = (s) =>
    (s || '')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/&/g, 'and')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

export const CONFIDENCE_RANK = { alta: 3, media: 2, bassa: 1, nessuna: 0 };

/**
 * Confidenza in base alla differenza di anno tra DB e fonte.
 * Con titolo identico: stesso anno → alta, ±1 → media, anno mancante nel DB → bassa.
 * Oltre ±2 anni è probabilmente un omonimo o un remake → nessuna.
 */
export function confidenceFromYear(dbYear, sourceYear) {
    if (!dbYear) return 'bassa';
    if (!sourceYear) return 'bassa';
    const diff = Math.abs(dbYear - sourceYear);
    if (diff === 0) return 'alta';
    if (diff === 1) return 'media';
    if (diff === 2) return 'bassa';
    return 'nessuna';
}

// ─── TMDB ───────────────────────────────────────────────────────────────────
const TMDB_BASE = 'https://api.themoviedb.org/3';

async function tmdb(endpoint, params = {}) {
    const key = process.env.TMDB_API_KEY;
    const isBearer = key.startsWith('eyJ');
    const url = new URL(TMDB_BASE + endpoint);
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    if (!isBearer) url.searchParams.set('api_key', key);
    const headers = { accept: 'application/json' };
    if (isBearer) headers.authorization = `Bearer ${key}`;

    for (let attempt = 0; attempt < 4; attempt++) {
        const res = await fetch(url, { headers });
        if (res.status === 429) {
            await sleep(Number(res.headers.get('retry-after') || 2) * 1000);
            continue;
        }
        if (!res.ok) throw new Error(`TMDB ${res.status} su ${endpoint}`);
        await sleep(120); // resta sotto i limiti di TMDB
        return res.json();
    }
    throw new Error(`TMDB: troppi 429 su ${endpoint}`);
}

const releaseYear = (m) => (m.release_date ? Number(m.release_date.slice(0, 4)) : null);

/** Sceglie il risultato TMDB migliore e assegna una confidenza */
function pickBestTmdb(results, title, year) {
    const t = norm(title);
    let best = null;
    for (const m of results) {
        const titles = [m.title, m.original_title].map(norm);
        const exactTitle = titles.includes(t);
        const partialTitle = !exactTitle && titles.some((x) => x && (x.includes(t) || t.includes(x)));
        const y = releaseYear(m);
        const yearDiff = year && y ? Math.abs(y - year) : null;

        let score = 0;
        if (exactTitle) score += 3;
        else if (partialTitle) score += 1;
        if (yearDiff === 0) score += 3;
        else if (yearDiff === 1) score += 2;
        else if (yearDiff !== null && yearDiff <= 2) score += 1;
        score += Math.min(m.popularity || 0, 100) / 1000; // spareggio

        if (!best || score > best.score) best = { movie: m, score, exactTitle, yearDiff };
    }
    if (!best) return null;

    let confidence = 'bassa';
    if (best.exactTitle && best.yearDiff === 0) confidence = 'alta';
    else if (best.exactTitle && best.yearDiff !== null && best.yearDiff <= 1) confidence = 'media';
    else if (best.score >= 4) confidence = 'media';
    return { movie: best.movie, confidence };
}

async function findDirectorTmdb(film) {
    const search = async (extra) =>
        (await tmdb('/search/movie', { query: film.title, include_adult: false, ...extra })).results || [];

    let results = film.year ? await search({ year: film.year }) : [];
    if (!results.length) results = await search({});
    if (!results.length) return { director: null, confidence: 'nessuna' };

    const best = pickBestTmdb(results, film.title, film.year);
    if (!best) return { director: null, confidence: 'nessuna' };

    const credits = await tmdb(`/movie/${best.movie.id}/credits`);
    const directors = [...new Set((credits.crew || []).filter((c) => c.job === 'Director').map((c) => c.name))];
    if (!directors.length) return { director: null, confidence: 'nessuna' };

    return { director: directors.join(', '), confidence: best.confidence };
}

// ─── WIKIDATA ───────────────────────────────────────────────────────────────
const WIKIDATA_SPARQL = 'https://query.wikidata.org/sparql';
// User-Agent descrittivo richiesto dalla policy di Wikidata (generico, senza dati personali)
const WIKIDATA_UA = 'NoZapp-fix-directors/1.0 (catalog maintenance script; Node.js fetch)';
const WIKIDATA_BATCH = 25;

// Opere con un regista che non sono film
const EXCLUDED_TYPES = [
    'wd:Q5398426',   // serie televisiva
    'wd:Q21191270',  // episodio di serie televisiva
    'wd:Q1259759',   // miniserie
    'wd:Q7889',      // videogioco
    'wd:Q7725634',   // opera letteraria
    'wd:Q25379',     // opera teatrale
    'wd:Q134556',    // singolo musicale
    'wd:Q193977',    // videoclip
];

const sparqlString = (s) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ') + '"';

/** Query per un gruppo di titoli: una riga per (titolo cercato, film, anno, regista) */
export function buildWikidataQuery(titles) {
    const values = titles
        .flatMap((t) => [`${sparqlString(t)}@en`, `${sparqlString(t)}@it`, `${sparqlString(t)}@mul`])
        .join(' ');
    return `
SELECT ?title ?film ?date ?dirLabel WHERE {
  VALUES ?title { ${values} }
  # P57 (regista) esiste quasi solo per film, episodi e serie: esclude già libri e album.
  # Serie TV, episodi e videogiochi vengono scartati qui sotto (filtro leggero, niente P279*).
  ?film rdfs:label ?title ;
        wdt:P57 ?dir .
  FILTER NOT EXISTS { ?film wdt:P31 ?excluded . VALUES ?excluded { ${EXCLUDED_TYPES.join(' ')} } }
  OPTIONAL { ?film wdt:P577 ?date . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul,it". ?dir rdfs:label ?dirLabel . }
}`;
}

async function wikidataQuery(query) {
    const body = new URLSearchParams({ query, format: 'json' });
    for (let attempt = 0; attempt < 5; attempt++) {
        const res = await fetch(WIKIDATA_SPARQL, {
            method: 'POST',
            headers: {
                'user-agent': WIKIDATA_UA,
                accept: 'application/sparql-results+json',
                'content-type': 'application/x-www-form-urlencoded',
            },
            body,
        });
        if (res.status === 429 || res.status === 503) {
            const wait = Number(res.headers.get('retry-after') || 5 * (attempt + 1)) * 1000;
            console.error(`[wikidata] limite raggiunto, attendo ${Math.round(wait / 1000)}s…`);
            await sleep(wait);
            continue;
        }
        if (!res.ok) throw new Error(`Wikidata ${res.status}`);
        await sleep(1000); // una query al secondo: ben sotto i limiti del servizio pubblico
        return (await res.json()).results.bindings;
    }
    throw new Error('Wikidata: troppi tentativi falliti');
}

/**
 * Cerca i registi per un gruppo di film. Restituisce Map filmId → { director, confidence }.
 * Per ogni film tiene il candidato Wikidata con l'anno più vicino; più registi dello stesso
 * film vengono uniti con ", ".
 */
export async function findDirectorsWikidata(films) {
    const titles = [...new Set(films.map((f) => f.title).filter(Boolean))];
    const rows = titles.length ? await wikidataQuery(buildWikidataQuery(titles)) : [];

    // titolo normalizzato → film Wikidata → { years, directors }
    const byTitle = new Map();
    for (const r of rows) {
        const t = norm(r.title.value);
        const filmUri = r.film.value;
        const year = r.date ? Number(r.date.value.slice(0, 4)) : null;
        const dir = r.dirLabel?.value;
        if (!byTitle.has(t)) byTitle.set(t, new Map());
        const films = byTitle.get(t);
        if (!films.has(filmUri)) films.set(filmUri, { years: new Set(), directors: new Set() });
        const entry = films.get(filmUri);
        if (year) entry.years.add(year);
        // Etichette mancanti arrivano come ID (es. "Q123"): non sono nomi utilizzabili
        if (dir && !/^Q\d+$/.test(dir)) entry.directors.add(dir);
    }

    const out = new Map();
    for (const film of films) {
        const candidates = [...(byTitle.get(norm(film.title))?.values() || [])].filter((c) => c.directors.size);
        if (!candidates.length) {
            out.set(film.id, { director: null, confidence: 'nessuna' });
            continue;
        }

        // Candidato con l'anno più vicino a quello del DB (un film può avere più date di uscita)
        let best = null;
        for (const c of candidates) {
            const years = [...c.years];
            const diff = film.year && years.length ? Math.min(...years.map((y) => Math.abs(y - film.year))) : null;
            const closestYear = diff === null ? (years[0] ?? null) : years.find((y) => Math.abs(y - film.year) === diff);
            if (!best || (diff !== null && (best.diff === null || diff < best.diff))) best = { c, diff, closestYear };
        }

        let confidence = confidenceFromYear(film.year, best.closestYear);
        // Senza anno nel DB e con più omonimi su Wikidata non si può scegliere con sicurezza
        if (!film.year && candidates.length > 1) confidence = 'nessuna';

        out.set(film.id, {
            director: confidence === 'nessuna' ? null : [...best.c.directors].sort().join(', '),
            confidence,
        });
    }
    return out;
}

// ─── CSV ────────────────────────────────────────────────────────────────────
const csvCell = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// ─── Main ───────────────────────────────────────────────────────────────────
async function main() {
    const args = Object.fromEntries(
        process.argv.slice(2).map((a) => {
            const [k, v] = a.replace(/^--/, '').split('=');
            return [k, v ?? true];
        })
    );

    const APPLY = args.apply === true;
    const LIMIT = args.limit ? Number(args.limit) : Infinity;
    const OUT = typeof args.out === 'string' ? args.out : null;
    const SOURCE = typeof args.source === 'string' ? args.source : 'tmdb';
    const MIN_CONFIDENCE = typeof args['min-confidence'] === 'string' ? args['min-confidence'] : 'media';

    if (!['tmdb', 'wikidata'].includes(SOURCE)) {
        console.error(`--source non valido: ${SOURCE} (usa tmdb oppure wikidata)`);
        process.exit(1);
    }
    if (!(MIN_CONFIDENCE in CONFIDENCE_RANK) || MIN_CONFIDENCE === 'nessuna') {
        console.error(`--min-confidence non valido: ${MIN_CONFIDENCE} (usa alta|media|bassa)`);
        process.exit(1);
    }

    // Env
    const envFiles = typeof args.env === 'string' ? [args.env] : ['.env.local', '.env'];
    for (const f of envFiles) {
        const p = path.resolve(process.cwd(), f);
        if (fs.existsSync(p)) {
            process.loadEnvFile(p);
            console.error(`[env] caricato ${f}`);
            break;
        }
    }

    const required = ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', ...(SOURCE === 'tmdb' ? ['TMDB_API_KEY'] : [])];
    const missing = required.filter((k) => !process.env[k]);
    if (missing.length) {
        console.error(`Variabili mancanti: ${missing.join(', ')}`);
        if (missing.includes('TMDB_API_KEY')) console.error('Senza chiave TMDB puoi usare: --source=wikidata');
        process.exit(1);
    }

    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false },
    });

    const csvLines = ['id,titolo,vecchio,nuovo,confidenza'];
    const emit = (row) => {
        const line = row.map(csvCell).join(',');
        csvLines.push(line);
        process.stdout.write(line + '\n');
    };

    // Tutti i film, a pagine da 1000
    const films = [];
    for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
            .from('films')
            .select('id, title, year, director')
            .order('id', { ascending: true })
            .range(from, from + 999);
        if (error) throw error;
        films.push(...data);
        if (data.length < 1000 || films.length >= LIMIT) break;
    }
    const todo = films.slice(0, LIMIT);

    console.error(`[fix-directors] fonte: ${SOURCE} · modalità: ${APPLY ? 'APPLY (scrive su Supabase)' : 'DRY-RUN (nessuna scrittura)'}`);
    if (APPLY) console.error(`[fix-directors] aggiorna solo con confidenza >= ${MIN_CONFIDENCE}`);
    console.error(`[fix-directors] film da elaborare: ${todo.length}`);
    process.stdout.write(csvLines[0] + '\n');

    const stats = { changed: 0, same: 0, notFound: 0, updated: 0, skippedLowConfidence: 0, errors: 0 };

    async function handle(film, result) {
        const { director, confidence } = result;
        emit([film.id, film.title, film.director, director, confidence]);
        if (!director) { stats.notFound++; return; }
        if (norm(director) === norm(film.director)) { stats.same++; return; }
        stats.changed++;
        if (!APPLY) return;
        if (CONFIDENCE_RANK[confidence] < CONFIDENCE_RANK[MIN_CONFIDENCE]) { stats.skippedLowConfidence++; return; }
        const { error } = await supabase.from('films').update({ director }).eq('id', film.id);
        if (error) throw error;
        stats.updated++;
    }

    const step = SOURCE === 'wikidata' ? WIKIDATA_BATCH : 1;
    for (let i = 0; i < todo.length; i += step) {
        const chunk = todo.slice(i, i + step);
        let results;
        try {
            results = SOURCE === 'wikidata'
                ? await findDirectorsWikidata(chunk)
                : new Map([[chunk[0].id, await findDirectorTmdb(chunk[0])]]);
        } catch (err) {
            for (const film of chunk) {
                stats.errors++;
                console.error(`[fix-directors] errore su ${film.id} "${film.title}": ${err.message}`);
                emit([film.id, film.title, film.director, '', 'errore']);
            }
            continue;
        }
        for (const film of chunk) {
            try {
                await handle(film, results.get(film.id) || { director: null, confidence: 'nessuna' });
            } catch (err) {
                stats.errors++;
                console.error(`[fix-directors] errore in scrittura su ${film.id}: ${err.message}`);
            }
        }
        const done = Math.min(i + step, todo.length);
        if (done % 25 === 0 || done === todo.length) console.error(`[fix-directors] ${done}/${todo.length}`);
    }

    if (OUT) {
        fs.writeFileSync(OUT, csvLines.join('\n') + '\n');
        console.error(`[fix-directors] CSV salvato in ${OUT}`);
    }
    console.error('[fix-directors] riepilogo:', JSON.stringify(stats));
    if (!APPLY) console.error('[fix-directors] DRY-RUN: nessuna modifica scritta. Rilancia con --apply per aggiornare.');
}

// Esegue main solo se lanciato direttamente (le funzioni sopra sono importabili per i test)
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
    main().catch((err) => {
        console.error('[fix-directors] errore fatale:', err);
        process.exit(1);
    });
}
