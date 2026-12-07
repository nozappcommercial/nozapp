"use client";
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { FilmNode } from '@/types/graph';
import { DURATION_LABEL, pickTonight, watchText, type DurationFilter, type TonightResult } from '@/lib/sphere-v2/tonight';
import { joinItalian } from '@/lib/streaming-services';
import { SHELL_DOT } from './constants';

interface TonightPanelProps {
    films: FilmNode[];
    /** Interazioni attuali (anche quelle appena cambiate, ottimistiche) */
    interactions: Record<number, FilmNode['interaction'] | undefined>;
    relevance: Float32Array;
    nextSteps: number[];
    subscriptions: string[];
    isMobile: boolean;
    reducedMotion: boolean;
    /** Apre il film nella sfera (stesso focus dei collegamenti) */
    onPick: (index: number) => void;
    onClose: () => void;
}

const DURATIONS: DurationFilter[] = ['short', 'medium', 'any'];
const newSeed = () => Math.floor(Math.random() * 2 ** 31);

/**
 * "STASERA COSA GUARDO"
 * ---------------------
 * Tre proposte tra i film della sfera (logica in src/lib/sphere-v2/tonight.ts).
 * Desktop: pannello in vetro sopra i comandi. Mobile: bottom sheet.
 * Focus nel pannello all'apertura, Esc per chiudere, titoli annunciati (aria-live).
 */
export default function TonightPanel({ films, interactions, relevance, nextSteps, subscriptions, isMobile, reducedMotion, onPick, onClose }: TonightPanelProps) {
    const panelRef = useRef<HTMLElement>(null);
    const [onlySubscriptions, setOnlySubscriptions] = useState(true);
    const [duration, setDuration] = useState<DurationFilter>('any');
    const [seed, setSeed] = useState(newSeed);
    const [shown, setShown] = useState<Set<number>>(() => new Set());

    const result: TonightResult = useMemo(() => pickTonight(
        films.map(f => ({ id: f.id, shell: f.shell, minutes: f.minutes, interaction: interactions[f.id] ?? null, streaming_providers: f.streaming_providers })),
        relevance,
        nextSteps,
        subscriptions,
        { onlySubscriptions, duration, seed, exclude: shown },
    ), [films, interactions, relevance, nextSteps, subscriptions, onlySubscriptions, duration, seed, shown]);

    // Focus nel pannello all'apertura
    useEffect(() => {
        // preventScroll: la pagina non deve scorrere (lo scatto di sezione porterebbe alla redazione)
        const t = setTimeout(() => panelRef.current?.focus({ preventScroll: true }), reducedMotion ? 0 : 120);
        return () => clearTimeout(t);
    }, [reducedMotion]);

    const titles = result.picks.map(p => films[p.index]?.title).filter(Boolean) as string[];
    const announcement = result.empty ? emptyText(result.empty).title : `Proposte per stasera: ${joinItalian(titles)}.`;

    const another = () => {
        setShown(new Set(result.picks.map(p => films[p.index].id)));
        setSeed(newSeed());
    };

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape') {
            e.preventDefault(); // la sfera non chiude anche la scheda del film
            e.stopPropagation();
            onClose();
        }
    };

    const motionProps = isMobile
        ? {
            initial: reducedMotion ? { opacity: 0 } : { y: '100%' },
            animate: { opacity: 1, y: 0 },
            exit: reducedMotion ? { opacity: 0 } : { y: '100%' },
            transition: reducedMotion ? { duration: 0.15 } : { type: 'spring' as const, stiffness: 380, damping: 38 },
        }
        : {
            initial: reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 },
            animate: { opacity: 1, y: 0 },
            exit: reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 },
            transition: { duration: reducedMotion ? 0.15 : 0.28, ease: [0.2, 0, 0.2, 1] as const },
        };

    return (
        <motion.section
            ref={panelRef}
            className={`sv2-tonight ${isMobile ? 'is-sheet' : ''}`}
            role="dialog"
            aria-labelledby="sv2-tonight-title"
            tabIndex={-1}
            onKeyDown={onKeyDown}
            {...motionProps}
        >
            <header className="sv2-tonight-head">
                <h2 id="sv2-tonight-title" className="sv2-tonight-title">Stasera cosa guardo</h2>
                <button type="button" className="sv2-close" aria-label="Chiudi Stasera cosa guardo" onClick={onClose}>×</button>
            </header>

            <div className="sv2-tonight-filters">
                <button
                    type="button"
                    role="switch"
                    aria-checked={onlySubscriptions}
                    className={`sv2-chip ${onlySubscriptions ? 'is-on' : ''}`}
                    onClick={() => setOnlySubscriptions(v => !v)}
                >
                    <span className="sv2-tonight-switch" aria-hidden="true" />
                    Solo sui miei abbonamenti
                </button>
                <div className="sv2-tonight-durations" role="radiogroup" aria-label="Durata">
                    {DURATIONS.map(d => (
                        <button
                            key={d}
                            type="button"
                            role="radio"
                            aria-checked={duration === d}
                            className={`sv2-chip ${duration === d ? 'is-on' : ''}`}
                            onClick={() => setDuration(d)}
                        >
                            {DURATION_LABEL[d]}
                        </button>
                    ))}
                </div>
            </div>

            <div className="sv2-visually-hidden" aria-live="polite" role="status">{announcement}</div>

            {result.empty ? (
                <EmptyState
                    kind={result.empty}
                    onShowAll={() => setOnlySubscriptions(false)}
                    onAnyDuration={duration !== 'any' ? () => setDuration('any') : undefined}
                    onOpenProfile={() => { onClose(); window.dispatchEvent(new CustomEvent('open-profile')); }}
                />
            ) : (
                <ul className="sv2-tonight-cards">
                    {result.picks.map(p => {
                        const f = films[p.index];
                        const meta = [f.year ? String(f.year) : null, f.minutes ? `${f.minutes} min` : null].filter(Boolean).join(' · ');
                        const watch = watchText(p.watch);
                        return (
                            <li key={f.id}>
                                <button
                                    type="button"
                                    className="sv2-tonight-card"
                                    onClick={() => onPick(p.index)}
                                    aria-label={`${f.title}${meta ? `, ${meta}` : ''}. ${watch}. Apri nella sfera`}
                                    style={{ ['--shell-color' as string]: SHELL_DOT[f.shell] ?? SHELL_DOT[2] }}
                                >
                                    <span className="sv2-tonight-poster" aria-hidden="true">
                                        {f.poster_url
                                            // eslint-disable-next-line @next/next/no-img-element
                                            ? <img src={f.poster_url} alt="" loading="lazy" />
                                            : <span className="sv2-poster-fallback" style={{ background: `linear-gradient(160deg, ${(f.poster ?? ['#ccc', '#aaa']).join(', ')})` }} />}
                                    </span>
                                    <span className="sv2-tonight-text">
                                        <span className="sv2-tonight-film">{f.title}</span>
                                        {meta && <span className="sv2-tonight-meta">{meta}</span>}
                                        <span className={`sv2-tonight-watch k-${p.watch.kind}`}>{watch}</span>
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}

            {!result.empty && (
                <footer className="sv2-tonight-foot">
                    <button type="button" className="sv2-tonight-more" onClick={another}>Altri 3</button>
                </footer>
            )}
        </motion.section>
    );
}

function emptyText(kind: NonNullable<TonightResult['empty']>): { title: string; text: string } {
    switch (kind) {
        case 'no-subscriptions':
            return { title: 'Nessun abbonamento impostato.', text: 'Indica i servizi che usi per avere proposte che puoi guardare subito.' };
        case 'none-included':
            return { title: 'Nessun film della tua sfera è incluso nei tuoi abbonamenti.', text: 'Puoi vedere anche i film a noleggio o con altri abbonamenti.' };
        default:
            return { title: 'Nessun film da proporre.', text: 'Hai già visto i film della tua sfera con questa durata: prova un’altra durata o esplora Scoperta.' };
    }
}

function EmptyState({ kind, onShowAll, onAnyDuration, onOpenProfile }: {
    kind: NonNullable<TonightResult['empty']>;
    onShowAll: () => void;
    onAnyDuration?: () => void;
    onOpenProfile: () => void;
}) {
    const { title, text } = emptyText(kind);
    return (
        <div className="sv2-tonight-empty">
            <p className="sv2-tonight-empty-title">{title}</p>
            <p className="sv2-tonight-empty-text">{text}</p>
            <div className="sv2-tonight-empty-actions">
                {kind === 'no-subscriptions' && (
                    <>
                        <button type="button" className="sv2-tonight-more" onClick={onOpenProfile}>Imposta gli abbonamenti nel profilo</button>
                        <button type="button" className="sv2-chip" onClick={onShowAll}>Mostra tutti i film</button>
                    </>
                )}
                {kind === 'none-included' && (
                    <button type="button" className="sv2-tonight-more" onClick={onShowAll}>Mostra anche a noleggio</button>
                )}
                {kind === 'none' && onAnyDuration && (
                    <button type="button" className="sv2-tonight-more" onClick={onAnyDuration}>Qualsiasi durata</button>
                )}
            </div>
        </div>
    );
}
