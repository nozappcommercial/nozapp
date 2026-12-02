import type { CSSProperties } from 'react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Clapperboard, Film } from 'lucide-react';
import CinemaFinder from '@/components/cinema/CinemaFinder';
import NowPlayingGrid from '@/components/cinema/NowPlayingGrid';
import Footer from '@/components/layout/Footer';
import CoverPlaceholder from '@/components/ui/CoverPlaceholder';
import { getCinemaMoviesPublic } from '@/app/actions/cinema';
import { getNowPlayingItaly, TMDB_NOTICE } from '@/lib/cinema/now-playing';
import { safeImageSrc } from '@/lib/image-hosts';
import type { Database } from '@/types/supabase';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: 'Film al cinema',
    description: 'I film in sala in Italia e il cinema più vicino a te.',
    alternates: { canonical: '/cinema' },
};

type CinemaMovie = Database['public']['Tables']['cinema_movies']['Row'];

// Colori del tema (definiti anche in sphere.css, che qui non viene caricato)
const themeVars = {
    '--ember': 'rgb(120, 39, 46)',
    '--gold': 'rgb(181, 140, 42)',
    '--cold': 'rgb(59, 139, 158)',
    '--cold-dim': 'rgba(59, 139, 158, 0.3)',
    '--text': 'rgb(22, 10, 12)',
} as CSSProperties;

const formatDay = (date: string) =>
    new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long' }).format(new Date(`${date}T12:00:00`));

export default async function CinemaPage() {
    const [nowPlaying, picksData] = await Promise.all([
        getNowPlayingItaly(),
        getCinemaMoviesPublic(),
    ]);
    const picks = (picksData ?? []) as CinemaMovie[];

    return (
        <main
            style={themeVars}
            className="min-h-screen bg-[#faf7f2] text-[var(--text)] font-cormorant selection:bg-[var(--gold)]/20"
        >
            <div className="max-w-6xl mx-auto px-5 md:px-12 pt-[max(2.5rem,calc(env(safe-area-inset-top)+1.25rem))] pb-24 space-y-16 md:space-y-24">
                <header className="space-y-8">
                    <Link
                        href="/sphere"
                        className="inline-flex items-center gap-2 min-h-[44px] text-[10px] font-fragment uppercase tracking-[0.4em] opacity-60 hover:opacity-100 transition-opacity"
                    >
                        ⇠ Torna alla Sfera
                    </Link>
                    <div className="space-y-5">
                        <div className="flex items-center gap-3 text-[var(--gold)]">
                            <Clapperboard size={16} strokeWidth={1.5} />
                            <span className="font-fragment text-[10px] uppercase tracking-[0.3em]">In sala ora</span>
                        </div>
                        <h1 className="text-6xl md:text-8xl font-light leading-[0.85] tracking-tighter">
                            Film al <em className="italic text-[var(--gold)]">cinema</em>
                        </h1>
                        <p className="text-xl md:text-3xl font-light opacity-60 max-w-2xl leading-snug">
                            Cosa c’è in sala in Italia e qual è il cinema più vicino a te.
                        </p>
                    </div>
                </header>

                <CinemaFinder />

                {picks.length > 0 && (
                    <section aria-labelledby="scelti-title" className="space-y-8">
                        <SectionTitle id="scelti-title" eyebrow="Selezione della redazione" title={<>Scelti dalla <em className="italic text-[var(--gold)]">redazione</em></>} />
                        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-5 gap-y-10">
                            {picks.map(m => {
                                const poster = safeImageSrc(m.poster_url, 'cinema');
                                return (
                                    <li key={m.id} className="flex flex-col">
                                        <div className="relative w-full aspect-[2/3] mb-3 overflow-hidden rounded border border-black/5 bg-black/5">
                                            {poster ? (
                                                <Image src={poster} alt={`Locandina di ${m.title}`} fill sizes="(max-width: 640px) 50vw, 20vw" className="object-cover" />
                                            ) : (
                                                <CoverPlaceholder />
                                            )}
                                        </div>
                                        <h3 className="text-lg leading-tight">{m.title}</h3>
                                        <p className="font-fragment text-[9px] tracking-wider text-[var(--ember)] opacity-80 mt-1.5">
                                            {m.director} <span className="text-[var(--text)] opacity-40">· {m.year}</span>
                                        </p>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                )}

                <section aria-labelledby="in-sala-title" className="space-y-8">
                    <SectionTitle
                        id="in-sala-title"
                        eyebrow={nowPlaying.dates ? `Uscite dal ${formatDay(nowPlaying.dates.from)} al ${formatDay(nowPlaying.dates.to)}` : 'Uscite recenti'}
                        title={<>In sala in <em className="italic text-[var(--gold)]">Italia</em></>}
                    />
                    {nowPlaying.available ? (
                        <NowPlayingGrid movies={nowPlaying.movies} />
                    ) : (
                        <div className="py-16 rounded-[32px] border border-dashed border-black/10 bg-white/40 flex flex-col items-center text-center px-8">
                            <Film size={40} strokeWidth={1} className="opacity-20 mb-5" />
                            <p className="text-xl md:text-2xl font-light italic opacity-70 max-w-md leading-relaxed">
                                La programmazione nazionale non è disponibile in questo momento. Riprova più tardi.
                            </p>
                        </div>
                    )}
                </section>

                <footer className="border-t border-black/10 pt-6 space-y-2 text-sm opacity-60 leading-relaxed">
                    <p>
                        Elenco delle sale ©{' '}
                        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                            OpenStreetMap
                        </a>{' '}
                        (ODbL). Le sale vengono aggiornate una volta al mese e potrebbero non essere complete.
                    </p>
                    <p>
                        Dati e locandine dei film:{' '}
                        <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                            TMDB
                        </a>
                        . {TMDB_NOTICE}
                    </p>
                </footer>
            </div>
            <Footer />
        </main>
    );
}

function SectionTitle({ id, eyebrow, title }: { id: string; eyebrow: string; title: React.ReactNode }) {
    return (
        <div className="flex items-end justify-between border-b border-black/5 pb-5">
            <div>
                <h2 id={id} className="text-4xl md:text-5xl font-light leading-none mb-2">{title}</h2>
                <p className="font-fragment text-[9px] tracking-widest uppercase opacity-60">{eyebrow}</p>
            </div>
        </div>
    );
}
