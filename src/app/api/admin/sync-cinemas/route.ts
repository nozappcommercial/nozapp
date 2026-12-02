import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { config } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/admin";
import { CINEMA_DIRECTORY_TAG } from "@/lib/cinema/directory";
import {
  DEFAULT_OVERPASS_URLS,
  ITALY_CINEMAS_QUERY,
  parseOverpassCinemas,
  type OverpassElement,
} from "@/lib/cinema/osm";

/**
 * SYNC DELLE SALE DA OPENSTREETMAP → tabella `cinemas`
 * ----------------------------------------------------
 * Tutte le chiamate richiedono `Authorization: Bearer CRON_SECRET`; `?dryRun=1` = solo conteggi.
 *
 * GET  /api/admin/sync-cinemas   il server scarica da Overpass e importa.
 * POST /api/admin/sync-cinemas   il body è la risposta JSON di Overpass ({ "elements": [...] }),
 *                                scaricata altrove: serve perché le istanze Overpass pubbliche
 *                                possono rifiutare le richieste dai data center di Vercel
 *                                (comandi in docs/areas/feature-cinema/film-al-cinema.md).
 *
 * Da lanciare a mano o con uno schedule mensile: le sale cambiano di rado e la
 * policy delle istanze Overpass pubbliche chiede richieste poco frequenti.
 * Le sale non più presenti in OSM vengono disattivate (active=false), non cancellate.
 */

export const maxDuration = 300;

/** Sotto questa soglia la risposta è sospetta (Overpass parziale): non si disattiva nulla */
const MIN_EXPECTED_CINEMAS = 200;
const BATCH_SIZE = 500;

/** null se autorizzato, altrimenti la risposta d'errore */
function checkAuth(req: Request): NextResponse | null {
  const CRON_SECRET = config.CRON_SECRET;
  if (!CRON_SECRET) {
    console.error("❌ CRON_SECRET mancante: sync delle sale annullato.");
    return NextResponse.json({ error: "Server configuration error" }, { status: 500 });
  }
  if (req.headers.get("authorization") !== `Bearer ${CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
  }
  return null;
}

const isDryRun = (req: Request) => new URL(req.url).searchParams.get("dryRun") === "1";

export async function GET(req: Request) {
  const denied = checkAuth(req);
  if (denied) return denied;

  const overpassUrls = process.env.OVERPASS_URL ? [process.env.OVERPASS_URL] : [...DEFAULT_OVERPASS_URLS];
  const failures: string[] = [];

  // Overpass: prima istanza che risponde
  for (const url of overpassUrls) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          // Le istanze Overpass chiedono uno User-Agent che identifichi l'applicazione
          "User-Agent": "nozapp-cinema-sync/1.0",
        },
        body: new URLSearchParams({ data: ITALY_CINEMAS_QUERY }).toString(),
        cache: "no-store",
        signal: AbortSignal.timeout(120_000),
      });
      if (!res.ok) {
        failures.push(`${url}: HTTP ${res.status}`);
        continue;
      }
      const json = (await res.json()) as { elements?: OverpassElement[] };
      return importCinemas(json.elements ?? [], url, isDryRun(req));
    } catch (e) {
      failures.push(`${url}: ${e instanceof Error ? e.name : "errore"}`);
    }
  }
  console.error("Nessuna istanza Overpass disponibile", failures);
  return NextResponse.json(
    {
      error: "Nessuna istanza Overpass disponibile",
      failures,
      hint: "Scarica i dati dal tuo computer e inviali con POST (vedi docs/areas/feature-cinema/film-al-cinema.md)",
    },
    { status: 502 },
  );
}

export async function POST(req: Request) {
  const denied = checkAuth(req);
  if (denied) return denied;

  let body: { elements?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body non valido: serve la risposta JSON di Overpass" }, { status: 400 });
  }
  if (!Array.isArray(body.elements)) {
    return NextResponse.json({ error: "Body non valido: manca l'array \"elements\"" }, { status: 400 });
  }
  return importCinemas(body.elements as OverpassElement[], "upload", isDryRun(req));
}

async function importCinemas(elements: OverpassElement[], source: string, dryRun: boolean) {
  const runStartedAt = new Date().toISOString();
  const cinemas = parseOverpassCinemas(elements);
  const summary = {
    overpass: source,
    elements: elements.length,
    cinemas: cinemas.length,
    withWebsite: cinemas.filter(c => c.website).length,
    withCity: cinemas.filter(c => c.city).length,
  };

  if (dryRun) {
    return NextResponse.json({ dryRun: true, ...summary, sample: cinemas.slice(0, 5) });
  }
  if (cinemas.length < MIN_EXPECTED_CINEMAS) {
    return NextResponse.json(
      { error: "Dati Overpass sospetti: troppe poche sale, nessuna modifica", ...summary },
      { status: 502 },
    );
  }

  // 1. Upsert a blocchi
  const supabase = createAdminClient();
  for (let i = 0; i < cinemas.length; i += BATCH_SIZE) {
    const batch = cinemas.slice(i, i + BATCH_SIZE).map(c => ({
      ...c,
      source: "osm",
      active: true,
      last_seen_at: runStartedAt,
    }));
    const { error } = await supabase.from("cinemas").upsert(batch, { onConflict: "id" });
    if (error) {
      console.error("Upsert cinemas fallito", error);
      return NextResponse.json({ error: error.message, ...summary }, { status: 500 });
    }
  }

  // 2. Disattiva le sale che non sono più in OSM
  const { data: deactivated, error: deactivateError } = await supabase
    .from("cinemas")
    .update({ active: false })
    .eq("source", "osm")
    .eq("active", true)
    .lt("last_seen_at", runStartedAt)
    .select("id");
  if (deactivateError) {
    console.error("Disattivazione sale obsolete fallita", deactivateError);
  }

  // L'elenco pubblico (/api/cinema/directory) si rigenera alla prossima richiesta
  revalidateTag(CINEMA_DIRECTORY_TAG, "max");

  return NextResponse.json({
    message: `Importate ${cinemas.length} sale.`,
    ...summary,
    deactivated: deactivated?.length ?? 0,
  });
}
