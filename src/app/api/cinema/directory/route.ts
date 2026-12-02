import { NextResponse } from "next/server";
import { getCinemaDirectory } from "@/lib/cinema/directory";

/**
 * ELENCO PUBBLICO DELLE SALE (dati OpenStreetMap, tabella `cinemas`)
 * -----------------------------------------------------------------
 * GET /api/cinema/directory → { cinemas: DirectoryCinema[], updatedAt }
 *
 * Non riceve alcun parametro: il browser scarica tutto l'elenco (~1.400 sale) e
 * calcola le distanze in locale, così la posizione dell'utente non lascia il dispositivo.
 * Dati in cache lato server per 24 ore (src/lib/cinema/directory.ts) e sulla CDN.
 */

export const dynamic = "force-dynamic";

export async function GET() {
  const directory = await getCinemaDirectory();

  if (!directory) {
    return NextResponse.json(
      { cinemas: [], updatedAt: null, available: false },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { ...directory, available: directory.cinemas.length > 0 },
    {
      headers: {
        // Un'ora sul browser, un giorno sulla CDN, poi ancora una settimana "stale" mentre si rigenera
        "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    },
  );
}
