import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { extractItalianOffers } from "@/lib/streaming-offers";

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
      
      // Tutte le offerte per servizio e tipo (vedi src/lib/streaming-offers.ts)
      const providersArray = extractItalianOffers(result, movie.year) ?? [];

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
