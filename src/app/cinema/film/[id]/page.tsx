import { cache } from 'react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Clapperboard, MapPin, Play, Sparkles } from 'lucide-react';
import BackLink from '@/components/cinema/BackLink';
import { cinemaThemeVars } from '@/components/cinema/theme';
import SectionScrollSnap from '@/components/layout/SectionScrollSnap';
import Footer from '@/components/layout/Footer';
import CoverPlaceholder from '@/components/ui/CoverPlaceholder';
import { formatRuntime, parseFilmRouteId } from '@/lib/cinema/film-page';
import { getFilmPageData, type FilmPageData } from '@/lib/cinema/movie-details';
import { TMDB_NOTICE } from '@/lib/cinema/now-playing';
import { tmdbImage } from '@/lib/cinema/tmdb';
import { safeImageSrc } from '@/lib/image-hosts';
import { isLatinScript } from '@/lib/cinema/script';

/**
 * PAGINA DEL FILM
 * ---------------
 * Stessa pagina per tutti i film, cambia solo il contenuto (come /redazione/[slug]).
 * - /cinema/film/123        film TMDB (film in sala)
 * - /cinema/film/<uuid>     film scelto dalla redazione, cercato su TMDB per titolo e anno
 * `?da=sfera` / `?da=cinema` dice da dove arriva l'utente, per il link "indietro".
 */

export const dynamic = 'force-dynamic';

interface FilmPageProps {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ da?: string }>;
}

// Una sola lettura per richiesta, condivisa tra generateMetadata e la pagina
const getData = cache(async (id: string): Promise<FilmPageData> => {
    const route = parseFilmRouteId(id);
    return route ? getFilmPageData(route) : { status: 'not_found' };
});

const formatDate = (date: string) => {
    const d = new Date(`${date.slice(0, 10)}T12:00:00`);
    return Number.isNaN(d.getTime())
        ? null
        : new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
};

export async function generateMetadata({ params }: FilmPageProps): Promise<Metadata> {
    const { id } = await params;
    const data = await getData(id);
    if (data.status === 'not_found') return { title: 'Film non trovato' };
    const title = data.details?.title ?? data.pick?.title ?? 'Film';
    const description = (data.details?.overview ?? '').replace(/\s+/g, ' ').slice(0, 160) || undefined;
    return { title, description, alternates: { canonical: `/cinema/film/${id}` } };
}

export default async function FilmPage({ params, searchParams }: FilmPageProps) {
    const [{ id }, { da }] = await Promise.all([params, searchParams]);
    const data = await getData(id);
    if (data.status === 'not_found') notFound();

    const { details, pick, catalog, tmdbUnavailable } = data;
    const back = da === 'sfera'
        ? { href: '/sphere#cinema', label: 'Torna alla Sfera' }
        : { href: '/cinema', label: 'Film al cinema' };

    const title = details?.title ?? pick?.title ?? 'Film';
    const poster = tmdbImage(details?.posterPath, 'w500') ?? safeImageSrc(pick?.posterUrl, 'cinema');
    const backdrop = tmdbImage(details?.backdropPath, 'w1280');
    const directors = details?.directors.length ? details.directors : pick?.director ? [pick.director] : [];
    const year = details?.year ?? pick?.year ?? null;
    const runtime = formatRuntime(details?.runtime ?? null);
    const release = details?.releaseDate ? formatDate(details.releaseDate) : null;
    // Temi: dal catalogo se il film è nella sfera, altrimenti quelli scelti dalla redazione
    const themes = catalog?.themes.length ? catalog.themes : pick?.themes ?? [];
    const meta = [year, runtime, details?.certification].filter(Boolean).join(' · ');

    return (
        <main style={cinemaThemeVars} className="min-h-screen bg-[#faf7f2] text-[var(--text)] font-cormorant selection:bg-gold/20">
            {/* Titolo a schermo intero: uno scorrimento verso il basso porta alla scheda */}
            <section id="film-titolo" className="relative min-h-[100svh] flex flex-col overflow-hidden">
                {backdrop ? (
                    // Su mobile l'immagine (orizzontale) occupa la parte alta; sizes ampio perché object-cover la ritaglia
                    <div className="absolute inset-x-0 top-0 h-[62%] md:h-full">
                        <Image src={backdrop} alt="" fill priority sizes="(max-width: 768px) 250vw, 100vw" className="object-cover" />
                        <div
                            className="absolute inset-0"
                            style={{ background: 'linear-gradient(to bottom, rgba(0,0,0,0.35) 0%, rgba(250,247,242,0) 30%, rgba(250,247,242,0.82) 62%, #faf7f2 88%)' }}
                        />
                    </div>
                ) : poster ? (
                    // Senza immagine di sfondo: la locandina sfocata
                    <div className="absolute inset-0 opacity-50" aria-hidden>
                        <Image src={poster} alt="" fill sizes="100vw" className="object-cover blur-3xl scale-110" />
                        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#faf7f2]/60 to-[#faf7f2]" />
                    </div>
                ) : null}

                <div className={`relative z-10 w-full max-w-5xl mx-auto px-5 md:px-12 pt-[max(1rem,calc(env(safe-area-inset-top)+0.75rem))] ${backdrop ? 'text-white' : ''}`}>
                    <BackLink href={back.href} label={back.label} fromApp={da === 'sfera' || da === 'cinema'} onImage={Boolean(backdrop)} />
                </div>

                <div className="relative z-10 mt-auto w-full max-w-5xl mx-auto px-5 md:px-12 pb-6 md:pb-10">
                    <div className="grid grid-cols-[minmax(0,7.5rem)_1fr] sm:grid-cols-[minmax(0,11rem)_1fr] md:grid-cols-[16rem_1fr] gap-5 md:gap-10 items-end">
                        <div className="relative w-full aspect-[2/3] overflow-hidden rounded border border-black/5 bg-black/5 shadow-[0_16px_40px_rgba(0,0,0,0.22)]">
                            {poster ? (
                                <Image src={poster} alt={`Locandina di ${title}`} fill priority sizes="(max-width: 640px) 120px, (max-width: 768px) 176px, 256px" className="object-cover" />
                            ) : (
                                <CoverPlaceholder />
                            )}
                        </div>

                        <header className="space-y-3 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 text-[var(--gold)] font-fragment text-[9px] uppercase tracking-[0.12em]">
                                    <Clapperboard size={12} strokeWidth={1.5} aria-hidden />
                                    {pick ? 'Scelto dalla redazione' : 'In sala'}
                                </span>
                                {catalog && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-ink/85 text-[var(--gold)] px-2 py-1 font-fragment text-[8px] uppercase tracking-[0.15em]">
                                        <Sparkles size={10} aria-hidden /> Nella sfera
                                    </span>
                                )}
                            </div>
                            <h1 className="text-4xl sm:text-5xl md:text-7xl font-light leading-[0.9] tracking-tight break-words">{title}</h1>
                            {details?.originalTitle && <p className={`text-lg md:text-xl opacity-55 leading-tight ${isLatinScript(details.originalTitle) ? 'italic' : ''}`}>{details.originalTitle}</p>}
                            {meta && <p className="font-fragment text-[10px] uppercase tracking-[0.12em] opacity-60">{meta}</p>}
                        </header>
                    </div>

                    <div className="mt-6 md:mt-10 opacity-50 motion-safe:animate-bounce">
                        <a href="#scheda" className="inline-block py-3 font-fragment text-[8px] uppercase tracking-[0.12em]">Scopri il film ⇣</a>
                    </div>
                </div>
            </section>
            <SectionScrollSnap sectionId="film-titolo" />

            <div id="scheda" className="relative max-w-5xl mx-auto px-5 md:px-12 pt-[calc(env(safe-area-inset-top)+2.5rem)] md:pt-[calc(env(safe-area-inset-top)+4rem)] pb-24">
                <div className="grid md:grid-cols-[16rem_1fr] gap-10">
                    {/* Colonna laterale: azioni e scheda tecnica (su mobile in testa alla scheda) */}
                    <aside className="space-y-8">
                        <div className="flex flex-col gap-3">
                            <Link
                                href="/cinema"
                                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full bg-[var(--ember)] text-white font-fragment text-[10px] uppercase tracking-[0.12em] hover:opacity-90 transition-opacity"
                            >
                                <MapPin size={14} aria-hidden /> Trova un cinema vicino
                            </Link>
                            {details?.trailerKey && (
                                <a
                                    href={`https://www.youtube.com/watch?v=${details.trailerKey}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full border border-ink/15 font-fragment text-[10px] uppercase tracking-[0.12em] hover:border-[var(--gold)] hover:text-[var(--gold)] transition-colors"
                                >
                                    <Play size={14} aria-hidden /> Guarda il trailer
                                </a>
                            )}
                        </div>

                        <dl className="space-y-4 text-base">
                            {directors.length > 0 && <Fact label={directors.length > 1 ? 'Regia di' : 'Regia'} value={directors.join(', ')} />}
                            {release && <Fact label={details?.releaseIsItalian ? 'Al cinema in Italia dal' : 'Uscita'} value={release} />}
                            {details?.genres.length ? <Fact label="Genere" value={details.genres.join(', ')} /> : null}
                            {details?.countries.length ? <Fact label="Paese" value={details.countries.join(', ')} /> : null}
                        </dl>
                    </aside>

                    <div className="space-y-12 min-w-0">
                        {details?.tagline && (
                            <p className="text-2xl md:text-3xl font-light italic text-[var(--ember)] leading-snug">“{details.tagline}”</p>
                        )}

                        <section aria-labelledby="trama" className="space-y-4">
                            <SectionTitle id="trama">Trama</SectionTitle>
                            {details?.overview ? (
                                <p className="text-xl md:text-2xl font-light leading-relaxed opacity-85">{details.overview}</p>
                            ) : (
                                <p className="text-lg italic opacity-55">
                                    {tmdbUnavailable
                                        ? 'La scheda del film non è disponibile in questo momento. Riprova più tardi.'
                                        : 'Trama non ancora disponibile.'}
                                </p>
                            )}
                        </section>

                        {themes.length > 0 && (
                            <section aria-labelledby="temi" className="space-y-4">
                                <SectionTitle id="temi">{catalog ? 'Temi nella sfera' : 'Temi'}</SectionTitle>
                                <ul className="flex flex-wrap gap-2">
                                    {themes.map(theme => (
                                        <li key={theme} className="font-fragment text-[9px] uppercase tracking-widest px-2.5 py-1 border border-[var(--cold-dim)] text-[var(--cold)]">
                                            {theme}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}

                        {details && details.cast.length > 0 && (
                            <section aria-labelledby="cast" className="space-y-4">
                                <SectionTitle id="cast">Interpreti</SectionTitle>
                                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3">
                                    {details.cast.map(person => (
                                        <li key={`${person.name}-${person.character}`} className="border-b border-black/5 pb-2">
                                            <span className="text-lg">{person.name}</span>
                                            {person.character && <span className="block text-sm italic opacity-55">{person.character}</span>}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                    </div>
                </div>

                <footer className="mt-16 border-t border-black/10 pt-6 text-sm opacity-60 leading-relaxed">
                    Dati e immagini del film:{' '}
                    <a href={details ? `https://www.themoviedb.org/movie/${details.tmdbId}` : 'https://www.themoviedb.org/'} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                        TMDB
                    </a>
                    . {TMDB_NOTICE}
                </footer>
            </div>
            <Footer />
        </main>
    );
}

function SectionTitle({ id, children }: { id: string; children: React.ReactNode }) {
    return (
        <h2 id={id} className="font-fragment text-[10px] uppercase tracking-[0.12em] text-[var(--gold)] border-b border-black/5 pb-3">
            {children}
        </h2>
    );
}

function Fact({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <dt className="font-fragment text-[9px] uppercase tracking-[0.12em] opacity-50">{label}</dt>
            <dd className="leading-snug">{value}</dd>
        </div>
    );
}
