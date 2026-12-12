export const dynamic = 'force-dynamic';

import { getPersonalizedGraph } from "@/app/actions/graph";
import { getPublishedArticles } from "@/app/actions/editorial";
import { getCinemaMoviesPublic } from "@/app/actions/cinema";
import { getNowPlayingItaly } from "@/lib/cinema/now-playing";
import { buildCarouselMovies } from "@/lib/cinema/carousel";
import { splitByRelease, todayInRome } from "@/lib/cinema/release-order";
import SphereWithProfile from "@/components/profile/SphereWithProfile";
import SectionScrollSnap from "@/components/layout/SectionScrollSnap";
import EditorialSection from "@/components/home/EditorialSection";
import NowShowingCarousel from "@/components/home/NowShowingCarousel";
import Footer from "@/components/layout/Footer";
import { safeImageSrc } from "@/lib/image-hosts";
import { generateMockGraph } from "@/lib/sphere-v2/mock";
import { selectRestingEdges } from "@/lib/sphere-v2/resting-edges";

import { Database } from "@/types/supabase";

type CinemaMovie = Database['public']['Tables']['cinema_movies']['Row'];

type SphereSearchParams = { mock?: string; film?: string };

export default async function Home({ searchParams }: { searchParams: Promise<SphereSearchParams> }) {
  const params = await searchParams;
  // Dataset sintetico per i test di carico: solo in sviluppo (es. ?mock=300)
  const mockCount = process.env.NODE_ENV !== 'production' && params.mock ? Number(params.mock) : 0;

  const [graph, articles, cinemaMoviesData, nowPlaying] = await Promise.all([
    // Un errore (rate limit, Supabase non raggiungibile) è già registrato da
    // getPersonalizedGraph: qui la pagina resta in piedi e lo dice nella sola sezione sfera
    getPersonalizedGraph().catch(() => null),
    getPublishedArticles(),
    getCinemaMoviesPublic(),
    // In cache per 6 ore; se la cache è vuota la sfera non aspetta TMDB più di 1,2 s
    getNowPlayingItaly({ waitMs: 1200 })
  ]);

  const mock = mockCount > 0 ? generateMockGraph(mockCount) : null;
  const nodes = mock ? mock.nodes : graph?.nodes ?? [];
  const edges = mock ? mock.edges : graph?.edges ?? [];
  const subscriptions = graph?.subscriptions ?? [];
  const graphFailed = !mock && graph === null;

  if (!graphFailed && nodes.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#f8f8ee] text-[#78272e]">
        <div className="text-center p-8 border border-[#78272e]/20 rounded-lg max-w-md">
          <h2 className="text-2xl font-bold mb-4">Sfera in preparazione...</h2>
          <p className="mb-6 opacity-80">
            Sembra che tu non abbia ancora completato l&apos;onboarding o che il sistema stia ancora elaborando i tuoi gusti.
          </p>
          <a
            href="/onboarding"
            className="px-6 py-2 bg-[#78272e] text-white rounded-full hover:bg-[#78272e]/90 transition-colors"
          >
            Configura i tuoi Pilastri
          </a>
        </div>
      </div>
    );
  }

  // Tutti i collegamenti arrivano alla sfera (percorso, "Perché", rilevanza, scheda);
  // a riposo se ne disegnano solo una parte: l'ossatura verso l'interno più i più forti
  const resting = mock ? null : selectRestingEdges(nodes, edges);
  const sphereEdges = resting ? edges.map((e, i) => ({ ...e, rest: resting.has(i) })) : edges;

  // 3. CAROSELLO: prima i film della redazione, poi i film in sala in Italia (TMDB)
  const editorialPicks = (cinemaMoviesData || []).map((m: CinemaMovie) => ({
    id: m.id, // uuid: usato come key dal carosello (prima Number(uuid) dava NaN)
    title: m.title,
    director: m.director,
    year: m.year,
    themes: m.themes,
    // Solo URL su host consentiti da next.config.mjs, altrimenti /_next/image risponde 400
    poster: safeImageSrc(m.poster_url, 'cinema') || undefined
  }));
  // Solo i film già in sala (uscita oggi o prima, Europe/Rome), come la griglia di /cinema
  const carouselMovies = buildCarouselMovies(editorialPicks, splitByRelease(nowPlaying.movies, todayInRome()).released);

  return (
    <main className="w-full min-h-screen m-0 p-0 relative">
      <section id="sfera" className="relative w-full h-[100vh] overflow-clip">
        {graphFailed ? (
          <div className="flex items-center justify-center h-full bg-[#f8f8ee] text-[#78272e]">
            <div role="alert" className="text-center p-8 border border-[#78272e]/20 rounded-lg max-w-md">
              <h2 className="text-2xl font-bold mb-4">La sfera non si è caricata</h2>
              <p className="mb-6 opacity-80">
                Non siamo riusciti a preparare la tua sfera in questo momento. Riprova tra qualche istante.
              </p>
              <a
                href="/sphere"
                className="px-6 py-2 bg-[#78272e] text-white rounded-full hover:bg-[#78272e]/90 transition-colors"
              >
                Riprova
              </a>
            </div>
          </div>
        ) : (
          <SphereWithProfile nodes={nodes} edges={sphereEdges} subscriptions={subscriptions} focusFilmId={Number(params.film) || null} />
        )}
      </section>
      {/* Dalla sfera la pagina scatta alla sezione successiva (e ritorno): mai ferma a metà */}
      <SectionScrollSnap sectionId="sfera" />
      {/* Spazio in fondo su mobile: la nav flottante in basso non deve coprire l'ultimo contenuto */}
      <div className="pb-[calc(84px+env(safe-area-inset-bottom))] md:pb-0">
        <EditorialSection articles={articles} />
        <NowShowingCarousel movies={carouselMovies} />
      </div>
      <Footer />
    </main>
  );
}
