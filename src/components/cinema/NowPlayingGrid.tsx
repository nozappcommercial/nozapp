import Image from 'next/image';
import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import type { NowPlayingMovie } from '@/lib/cinema/now-playing';
import CoverPlaceholder from '@/components/ui/CoverPlaceholder';
import { isLatinScript } from '@/lib/cinema/script';

const formatRelease = (date: string | null) => {
    if (!date) return null;
    const d = new Date(`${date}T12:00:00`);
    if (Number.isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' }).format(d);
};

/**
 * Griglia dei film in sala in Italia (TMDB), dalle uscite più recenti, con il segno di quelli
 * presenti nel catalogo nozapp.
 * @param windowFrom inizio della finestra delle uscite (YYYY-MM-DD): le date precedenti sono
 *   riedizioni (es. un classico tornato in sala), che TMDB riporta con la data originale.
 * @param upcoming film non ancora usciti (sezione "Prossimamente"): etichetta "Dal 9 dic".
 */
export default function NowPlayingGrid({ movies, windowFrom, upcoming = false }: { movies: NowPlayingMovie[]; windowFrom?: string | null; upcoming?: boolean }) {
    return (
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-5 gap-y-10">
            {movies.map(movie => {
                const release = formatRelease(movie.releaseDate);
                const isReissue = !upcoming && Boolean(windowFrom && movie.releaseDate && movie.releaseDate < windowFrom);
                const label = upcoming
                    ? (release ? `Dal ${release}` : 'Prossimamente')
                    : isReissue
                    ? `Di nuovo in sala${movie.year ? ` · ${movie.year}` : ''}`
                    : release ? `In sala dal ${release}` : 'In sala';
                const showOriginal = movie.originalTitle && movie.originalTitle !== movie.title;
                return (
                    <li key={movie.tmdbId}>
                        <Link href={`/cinema/film/${movie.tmdbId}?da=cinema`} className="group flex flex-col">
                            <div className="relative w-full aspect-[2/3] mb-3 overflow-hidden rounded border border-black/5 bg-black/5 shadow-[0_4px_12px_rgba(0,0,0,0.08)]">
                                {movie.posterUrl ? (
                                    <Image
                                        src={movie.posterUrl}
                                        alt={`Locandina di ${movie.title}`}
                                        fill
                                        sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                                        className="object-cover"
                                    />
                                ) : (
                                    <CoverPlaceholder />
                                )}
                                {movie.catalog && (
                                    <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-ink/85 text-[var(--gold)] px-2 py-1 font-fragment text-[8px] uppercase tracking-[0.15em]">
                                        <Sparkles size={10} aria-hidden /> Nella sfera
                                    </span>
                                )}
                            </div>
                            <h3 className="text-lg leading-tight group-hover:text-[var(--gold)] transition-colors">{movie.title}</h3>
                            {showOriginal && (
                                <p className={`text-sm opacity-50 leading-tight mt-0.5 ${isLatinScript(movie.originalTitle!) ? 'italic' : ''}`}>{movie.originalTitle}</p>
                            )}
                            <p className="font-fragment text-[9px] uppercase tracking-[0.15em] text-[var(--ember)] opacity-80 mt-1.5">
                                {label}
                            </p>
                            {movie.catalog && movie.catalog.themes.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 mt-2">
                                    {movie.catalog.themes.slice(0, 2).map(theme => (
                                        <span key={theme} className="font-fragment text-[7px] uppercase tracking-widest px-1.5 py-0.5 border border-[var(--cold-dim)] text-[var(--cold)]">
                                            {theme}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}
