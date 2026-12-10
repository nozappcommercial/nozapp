"use client";
import { useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";

import type { CarouselMovie } from "@/lib/cinema/carousel";
import { filmHref } from "@/lib/cinema/film-page";

interface NowShowingCarouselProps {
    movies: CarouselMovie[];
}

export default function NowShowingCarousel({ movies = [] }: NowShowingCarouselProps) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const cardsRef = useRef<(HTMLDivElement | null)[]>([]);

    // Assign refs to each card
    const setCardRef = useCallback((el: HTMLDivElement | null, index: number) => {
        cardsRef.current[index] = el;
    }, []);

    // ─── Autoscroll ────────────────────────────────────────────
    // L'elenco è ripetuto 3 volte e la posizione resta nella copia centrale, così si
    // scorre a mano in entrambe le direzioni e il giro infinito non si vede.
    // Mentre l'utente tocca o scorre (anche per inerzia, su iOS dura dopo aver staccato
    // il dito) l'autoscroll non scrive scrollLeft: prima le due spinte si contendevano
    // la posizione a ogni frame e il carosello tremava.
    useEffect(() => {
        const el = scrollRef.current;
        if (!el || movies.length === 0) return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        // px al secondo, indipendente dai frame (gli iPhone Pro vanno a 120 Hz)
        const SPEED_PX_PER_S = 30;
        const RESUME_AFTER_MS = 2500; // pausa dopo l'ultimo scorrimento a mano

        let animationId = 0;
        let hovering = false;
        let touching = false;
        let visible = true;
        let lastUserScrollAt = 0;
        let scrollPos = 0;
        let lastFrameAt = 0;
        // Ultimo valore scritto dall'autoscroll (-1 = in pausa): uno scroll diverso è dell'utente
        let written = -1;

        // Larghezza di una copia dell'elenco: distanza tra la prima card e la sua ripetizione
        const period = () => {
            const first = cardsRef.current[0];
            const repeat = cardsRef.current[movies.length];
            return first && repeat ? repeat.offsetLeft - first.offsetLeft : 0;
        };
        const wrap = (pos: number) => {
            const p = period();
            if (p <= 0) return pos;
            while (pos >= 2 * p) pos -= p;
            while (pos < p) pos += p;
            return pos;
        };

        // Posizione iniziale nella copia centrale; segnata come nostra, così non conta come scroll dell'utente
        el.scrollLeft = wrap(el.scrollLeft);
        scrollPos = el.scrollLeft;
        written = scrollPos;

        const step = (now: number) => {
            // Dopo una pausa lunga (scheda in background) non si recupera tutto in un colpo
            const dt = lastFrameAt ? Math.min(now - lastFrameAt, 50) : 0;
            lastFrameAt = now;
            const paused = hovering || touching || !visible || now - lastUserScrollAt < RESUME_AFTER_MS;
            if (paused) {
                written = -1;
            } else {
                // Alla ripresa si parte da dove l'utente ha lasciato
                scrollPos = wrap((written < 0 ? el.scrollLeft : scrollPos) + (SPEED_PX_PER_S * dt) / 1000);
                el.scrollLeft = scrollPos;
                written = el.scrollLeft;
            }
            animationId = requestAnimationFrame(step);
        };
        animationId = requestAnimationFrame(step);

        const onScroll = () => {
            if (written >= 0 && Math.abs(el.scrollLeft - written) <= 2) return; // scroll nostro
            lastUserScrollAt = performance.now();
            written = -1;
        };
        // Solo il mouse vero: su iOS un tocco simula mouseenter senza mai il mouseleave
        const onPointerEnter = (e: PointerEvent) => { if (e.pointerType === "mouse") hovering = true; };
        const onPointerLeave = (e: PointerEvent) => { if (e.pointerType === "mouse") hovering = false; };
        const onTouchStart = () => { touching = true; };
        const onTouchEnd = () => {
            touching = false;
            lastUserScrollAt = performance.now();
        };

        // Fuori schermo non serve scorrere (e non si disturba lo scorrimento della pagina)
        const visibility = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
        visibility.observe(el);

        el.addEventListener("scroll", onScroll, { passive: true });
        el.addEventListener("pointerenter", onPointerEnter);
        el.addEventListener("pointerleave", onPointerLeave);
        el.addEventListener("touchstart", onTouchStart, { passive: true });
        el.addEventListener("touchend", onTouchEnd, { passive: true });
        el.addEventListener("touchcancel", onTouchEnd, { passive: true });

        return () => {
            cancelAnimationFrame(animationId);
            visibility.disconnect();
            el.removeEventListener("scroll", onScroll);
            el.removeEventListener("pointerenter", onPointerEnter);
            el.removeEventListener("pointerleave", onPointerLeave);
            el.removeEventListener("touchstart", onTouchStart);
            el.removeEventListener("touchend", onTouchEnd);
            el.removeEventListener("touchcancel", onTouchEnd);
        };
    }, [movies]);

    // ─── Intersection Observer for entry/exit animations ──────
    useEffect(() => {
        const el = scrollRef.current;
        if (!el || movies.length === 0) return;

        // Apply initial "off-screen" state to all cards
        cardsRef.current.forEach((card) => {
            if (card) {
                card.style.opacity = "0";
                card.style.transform = "translateY(20px) scale(0.95)";
                card.style.filter = "blur(3px)";
            }
        });

        // Generate 40 fine-grained thresholds for ultra-smooth interpolation
        const thresholds = Array.from({ length: 41 }, (_, i) => i / 40);

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    const card = entry.target as HTMLElement;
                    const ratio = entry.intersectionRatio;

                    // Use an easeOutQuad curve for more natural feel
                    const easeOut = (t: number) => t * (2 - t);

                    if (ratio > 0.05) {
                        // Smoothly interpolate across full visibility range
                        const raw = Math.min(1, (ratio - 0.05) / 0.45); // 0→1 as ratio 0.05→0.50
                        const progress = easeOut(raw);

                        const translateY = 20 * (1 - progress);
                        const scale = 0.95 + 0.05 * progress;
                        const opacity = Math.min(1, progress * 1.2);
                        const blur = 3 * (1 - progress);

                        card.style.opacity = String(opacity);
                        card.style.transform = `translateY(${translateY.toFixed(2)}px) scale(${scale.toFixed(4)})`;
                        card.style.filter = blur < 0.1 ? 'none' : `blur(${blur.toFixed(2)}px)`;
                    } else {
                        // Fully exited
                        card.style.opacity = "0";
                        card.style.transform = "translateY(20px) scale(0.95)";
                        card.style.filter = "blur(3px)";
                    }
                });
            },
            {
                root: el,
                threshold: thresholds,
            }
        );

        cardsRef.current.forEach((card) => {
            if (card) observer.observe(card);
        });

        return () => {
            observer.disconnect();
        };
    }, [movies]);

    return (
        <section id="cinema" className="bg-[var(--bg)] text-[var(--text)] w-full py-20 px-8 md:px-16" style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}>
            <div className="max-w-6xl mx-auto">
                <header className="mb-12 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-black/5 pb-6">
                    <div>
                        <h2 className="text-3xl md:text-4xl font-light mb-2">Ora al <em className="text-[var(--gold)] italic">Cinema</em></h2>
                        <p className="font-fragment text-[9px] tracking-widest uppercase opacity-60">
                            Proiezioni in sala · Uscite recenti
                        </p>
                    </div>
                    <Link
                        href="/cinema"
                        className="self-start sm:self-auto inline-flex items-center gap-2 min-h-[44px] font-fragment text-[10px] uppercase tracking-[0.25em] text-[var(--ember)] hover:text-[var(--gold)] transition-colors"
                    >
                        Trova un cinema vicino ⇢
                    </Link>
                </header>

                {movies.length === 0 ? (
                    <div className="py-24 bg-white/40 rounded-[40px] border border-dashed border-black/10 flex flex-col items-center justify-center text-center px-8">
                        <Clapperboard size={48} className="text-black/10 mb-6" strokeWidth={1} />
                        <p className="text-xl md:text-2xl font-light italic text-[#1a1a1a]/65 max-w-md leading-relaxed">
                            Programmazione in aggiornamento. <br />
                            Torna presto per scoprire le nuove proiezioni selezionate.
                        </p>
                        <div className="font-fragment text-[10px] uppercase tracking-[0.3em] text-[#1a1a1a]/50 mt-8">
                            Selezione della redazione
                        </div>
                    </div>
                ) : (
                    <div className="relative w-full overflow-hidden">
                        {/* Fade edges for smooth visual entry/exit */}
                        <div className="pointer-events-none absolute left-0 top-0 bottom-0 w-16 z-10"
                            style={{ background: 'linear-gradient(to right, var(--surface), transparent)' }} />
                        <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-16 z-10"
                            style={{ background: 'linear-gradient(to left, var(--surface), transparent)' }} />

                        <div
                            ref={scrollRef}
                            className="flex overflow-x-auto gap-6 pb-10 pt-4 px-8"
                            // overscroll contain: lo scorrimento orizzontale non attiva il "torna indietro" di iOS
                            style={{ msOverflowStyle: 'none', scrollbarWidth: 'none', overscrollBehaviorX: 'contain' }}
                        >
                            {[...movies, ...movies, ...movies].map((movie, idx) => (
                                <div
                                    key={`${movie.id}-${idx}`}
                                    ref={(el) => setCardRef(el, idx)}
                                    className="flex-shrink-0 w-[140px] md:w-[170px] group cursor-pointer"
                                    style={{
                                        transition: 'opacity 0.9s cubic-bezier(0.22, 1, 0.36, 1), transform 0.9s cubic-bezier(0.22, 1, 0.36, 1), filter 0.7s cubic-bezier(0.22, 1, 0.36, 1)',
                                        willChange: 'opacity, transform, filter'
                                    }}
                                >
                                    <Link
                                        href={`${filmHref(movie.id)}?da=sfera`}
                                        // Le copie ripetute per il giro infinito non vanno lette due volte
                                        tabIndex={idx < movies.length ? undefined : -1}
                                        aria-hidden={idx < movies.length ? undefined : true}
                                        className="block"
                                    >
                                        {/* Poster Image */}
                                        <div
                                            className="relative w-full aspect-[2/3] mb-4 overflow-hidden rounded shadow-[0_4px_12px_rgba(0,0,0,0.08)] group-hover:shadow-[0_16px_32px_rgba(0,0,0,0.18)] border border-black/5 bg-black/5 transition-all duration-500"
                                            style={{ transition: 'box-shadow 0.5s ease' }}
                                        >
                                            {movie.poster && (
                                                <Image
                                                    src={movie.poster}
                                                    alt={movie.title}
                                                    fill
                                                    sizes="(max-width: 768px) 140px, 170px"
                                                    className="object-cover transition-transform duration-700 group-hover:scale-110"
                                                />
                                            )}
                                            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-50 group-hover:opacity-90 transition-opacity duration-400" />
                                            {movie.inSphere && (
                                                <span className="absolute top-2 left-2 rounded-full bg-[var(--text)]/85 text-[var(--gold)] px-2 py-1 font-fragment text-[7px] uppercase tracking-[0.15em]">
                                                    Nella sfera
                                                </span>
                                            )}
                                        </div>

                                        {/* Info */}
                                        <div className="flex flex-col">
                                            <h3 className="text-base leading-tight mb-1.5 group-hover:text-[var(--gold)] transition-colors duration-300">
                                                {movie.title}
                                            </h3>
                                            <div className="font-fragment text-[9px] tracking-wider text-[var(--ember)] opacity-80 mb-2">
                                                {movie.director
                                                    ? <>{movie.director}{movie.year && <span className="text-[var(--text)] opacity-40 ml-1">· {movie.year}</span>}</>
                                                    : <>In sala{movie.year && <span className="text-[var(--text)] opacity-40 ml-1">· {movie.year}</span>}</>}
                                            </div>

                                            {/* Themes tags */}
                                            <div className="flex flex-wrap gap-1.5">
                                                {movie.themes.slice(0, 2).map((theme, i) => (
                                                    <span key={i} className="font-fragment text-[7px] uppercase tracking-widest px-1.5 py-0.5 border border-[var(--cold-dim)] text-[var(--cold)] bg-[#3b8b9e08]">
                                                        {theme}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    </Link>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}

const Clapperboard = ({ size, className, strokeWidth }: { size: number, className?: string, strokeWidth?: number }) => (
    <svg 
        width={size} 
        height={size} 
        viewBox="0 0 24 24" 
        fill="none" 
        stroke="currentColor" 
        strokeWidth={strokeWidth || 1.5} 
        strokeLinecap="round" 
        strokeLinejoin="round" 
        className={className}
    >
        <path d="M4 11v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
        <path d="m4 11 16-3" />
        <path d="m7 10 1-2" />
        <path d="m11 9 1-2" />
        <path d="m15 8 1-2" />
        <path d="m19 7 1-2" />
        <path d="M20 11V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v4" />
    </svg>
);
