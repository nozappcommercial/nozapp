import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { config } from "@/lib/config";

const RAPIDAPI_URL = "https://streaming-availability.p.rapidapi.com/shows/search/title";

export async function GET(req: Request) {
  const RAPIDAPI_KEY = config.RAPIDAPI_KEY;
  const CRON_SECRET = config.CRON_SECRET;

  if (!RAPIDAPI_KEY || !CRON_SECRET) {
      console.error("❌ Missing critical configuration (RAPIDAPI_KEY or CRON_SECRET). Sync aborted.");
      return NextResponse.json({ error: "Server configuration error" }, { status: 500 });
  }

  const authHeader = req.headers.get('authorization');
  if (authHeader !== `Bearer ${CRON_SECRET}`) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
  }

  const supabaseUrl = config.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = config.SUPABASE_SERVICE_ROLE_KEY;
  
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // 1. Fetch movies that don't have streaming_providers set yet.
  // Since you are running this locally, we can increase the limit to process up to 100 movies at once.
  const { data: movies, error: fetchError } = await supabase
    .from('films')
    .select('id, title, year')
    .is('streaming_providers', null)
    .limit(100);

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 });
  }

  if (!movies || movies.length === 0) {
    return NextResponse.json({ message: "No movies need syncing right now." });
  }

  const updatedMovies = [];

  // 2. Loop and hit RapidAPI
  for (const movie of movies) {
    try {
      // Small delay between calls to respect rate limits
      await new Promise(r => setTimeout(r, 600));

      const response = await fetch(`${RAPIDAPI_URL}?title=${encodeURIComponent(movie.title)}&country=it&show_type=movie`, {
        method: 'GET',
        headers: {
          'x-rapidapi-key': RAPIDAPI_KEY,
          'x-rapidapi-host': 'streaming-availability.p.rapidapi.com'
        }
      });

      if (!response.ok) {
        console.error(`Failed to fetch API for ${movie.title}: ${response.status}`);
        continue;
      }

      const result = await response.json();
      
      // Una voce per servizio E tipo di offerta (abbonamento, noleggio, acquisto, gratis,
      // canale aggiuntivo): la scheda film deve poter dire se il film è incluso
      // nell'abbonamento dell'utente o se, pur abbonato, deve pagare (vedi
      // classifyStreamingOffers in src/lib/streaming-services.ts). Per ogni tipo si tiene il prezzo più basso.
      type Offer = { name: string; type: string; price?: string; link: string; addon?: string };
      const providersMap = new Map<string, Offer>();
      const amount = (o?: { price?: string }) => {
        const m = o?.price?.match(/(\d+(?:[.,]\d+)?)/);
        return m ? Number(m[1].replace(',', '.')) : Infinity;
      };

      // Extract streaming info for Italy ('it').
      // We check the first match that roughly matches the year.
      if (result && result.length > 0) {
        const bestMatch = result.find((item: { releaseYear?: number }) => Math.abs((item.releaseYear || 0) - Number(movie.year)) <= 2) || result[0];

        if (bestMatch && bestMatch.streamingOptions && bestMatch.streamingOptions.it) {
            const itProviders = bestMatch.streamingOptions.it;
            for (const p of itProviders) {
               if (!p.service || !p.service.name) continue;
               // p.service = { id: "netflix", name: "Netflix" }; p.type = 'subscription' | 'rent' | 'buy' | 'free' | 'addon'
               const offer: Offer = {
                   name: p.service.name,
                   type: p.type,
                   link: p.link,
                   ...(p.type !== 'subscription' && p.type !== 'free' && p.price?.formatted ? { price: p.price.formatted } : {}),
                   ...(p.type === 'addon' && p.addon?.name ? { addon: p.addon.name } : {}),
               };
               const key = `${offer.name}|${offer.type}|${offer.addon ?? ''}`;
               const prev = providersMap.get(key);
               if (!prev || amount(offer) < amount(prev)) providersMap.set(key, offer);
            }
        }
      }

      const providersArray = Array.from(providersMap.values());

      // 3. Update Supabase
      const { error: updateError } = await supabase
        .from('films')
        .update({ streaming_providers: providersArray })
        .eq('id', movie.id);

      if (updateError) {
         console.error(`DB Update failed for ${movie.title}`, updateError);
      } else {
         updatedMovies.push({ title: movie.title, providers: providersArray });
      }

    } catch (e) {
      console.error(`Error processing ${movie.title}`, e);
    }
  }

  return NextResponse.json({
    message: `Processed ${updatedMovies.length} movies.`,
    updated: updatedMovies
  });
}
