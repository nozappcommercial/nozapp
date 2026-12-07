#!/usr/bin/env node
/**
 * build-comuni.mjs — NON tocca il database
 * ----------------------------------------
 * Elenco dei comuni italiani con il centro (lat/lng) e la sigla della provincia, da
 * OpenStreetMap (confini amministrativi: comuni admin_level=8 con ref:ISTAT, province
 * admin_level=6). Scrive public/data/comuni.json, scaricato dal browser solo quando
 * l'utente cerca un comune su /cinema: nessun geocoder esterno, la ricerca resta nel
 * dispositivo. Dati © OpenStreetMap (ODbL), già citati in /cinema.
 *
 * Uso: node scripts/build-comuni.mjs [--overpass=URL] [--out=percorso]
 * Da rilanciare solo se cambiano i comuni (fusioni, nuovi comuni): qualche volta l'anno.
 */

import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, '').split('=');
    return [k, v.length ? v.join('=') : true];
}));

const URLS = typeof args.overpass === 'string'
    ? [args.overpass]
    : ['https://ovp.dresel.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

const COMUNI_QUERY = `[out:json][timeout:300];
area["ISO3166-1"="IT"][admin_level=2]->.it;
rel(area.it)["boundary"="administrative"]["admin_level"="8"]["ref:ISTAT"];
out center tags;`;

const PROVINCE_QUERY = `[out:json][timeout:180];
area["ISO3166-1"="IT"][admin_level=2]->.it;
rel(area.it)["boundary"="administrative"]["admin_level"="6"];
out tags;`;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Prima istanza che risponde; fino a 3 giri con un'attesa crescente (limiti delle istanze) */
async function overpass(query) {
    const failures = [];
    for (let round = 0; round < 3; round++) {
        if (round > 0) { console.error(`Nuovo tentativo tra ${30 * round} s…`); await wait(30_000 * round); }
        const elements = await tryAll(query, failures);
        if (elements) return elements;
    }
    throw new Error(`Overpass non disponibile: ${failures.join('; ')}`);
}

async function tryAll(query, failures) {
    for (const url of URLS) {
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'nozapp-build-comuni/1.0' },
                body: new URLSearchParams({ data: query }).toString(),
                signal: AbortSignal.timeout(360_000),
            });
            if (!res.ok) { failures.push(`${url}: HTTP ${res.status}`); continue; }
            const text = await res.text();
            // Le istanze sovraccariche rispondono 200 con un messaggio XML/HTML invece del JSON
            if (!text.trimStart().startsWith('{')) { failures.push(`${url}: risposta non JSON`); continue; }
            return JSON.parse(text).elements ?? [];
        } catch (e) {
            failures.push(`${url}: ${e.message}`);
        }
    }
    return null;
}

const round4 = (n) => Math.round(n * 1e4) / 1e4;

console.error('Province…');
const provinces = await overpass(PROVINCE_QUERY);
// Codice ISTAT della provincia (3 cifre) → sigla (es. "015" → "MI")
const sigla = new Map();
for (const p of provinces) {
    const t = p.tags ?? {};
    const code = (t['ref:ISTAT'] ?? '').padStart(3, '0');
    const ref = t.ref ?? t['ISO3166-2']?.replace(/^IT-/, '');
    if (/^\d{3}$/.test(code) && ref && /^[A-Z]{2}$/.test(ref)) sigla.set(code, ref);
}
// Ripieghi: la Valle d'Aosta non ha province; in Sardegna i comuni hanno ancora i codici
// ISTAT delle province precedenti alla riforma, che su OSM hanno codici nuovi
const FALLBACK_SIGLA = {
    '007': 'AO', '090': 'SS', '091': 'NU', '092': 'CA', '095': 'OR',
    '104': 'OT', '105': 'OG', '106': 'VS', '107': 'CI', '111': 'SU',
};
for (const [code, ref] of Object.entries(FALLBACK_SIGLA)) if (!sigla.has(code)) sigla.set(code, ref);
console.error(`Province con sigla: ${sigla.size}`);

console.error('Comuni (può richiedere qualche minuto)…');
const comuni = await overpass(COMUNI_QUERY);
const out = [];
const seen = new Set();
for (const c of comuni) {
    const t = c.tags ?? {};
    const istat = (t['ref:ISTAT'] ?? '').replace(/\D/g, '');
    const name = t['name:it'] ?? t.name;
    if (!name || !c.center || istat.length < 6 || seen.has(istat)) continue;
    seen.add(istat);
    out.push([name, sigla.get(istat.slice(0, 3)) ?? '', round4(c.center.lat), round4(c.center.lon)]);
}
out.sort((a, b) => a[0].localeCompare(b[0], 'it') || a[1].localeCompare(b[1]));
if (out.length < 7000) throw new Error(`Solo ${out.length} comuni: risposta incompleta, nessun file scritto.`);

const file = path.resolve(typeof args.out === 'string' ? args.out : 'public/data/comuni.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify({
    source: '© OpenStreetMap contributors (ODbL)',
    generatedAt: new Date().toISOString().slice(0, 10),
    // [nome, sigla provincia, lat, lng]
    comuni: out,
}));
const noProv = out.filter((c) => !c[1]).length;
console.error(`Scritti ${out.length} comuni in ${path.relative(process.cwd(), file)} (${(fs.statSync(file).size / 1024).toFixed(0)} KB). Senza sigla: ${noProv}.`);
