"use client";
import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useDragControls, type PanInfo } from 'framer-motion';
import type { FilmNode } from '@/types/graph';
import type { StrongestPath, PathEdge } from '@/lib/graph/traversal';
import type { InteractionType } from '@/app/actions/movies';
import { FeedbackActions, FilmTagsSection, StreamingSection } from '../sphere/MovieDetailSections';
import { edgeTypeLabel, SHELL_DOT, SHELL_NAMES } from './constants';

/**
 * Area a misura fissa che scorre all'interno. Segna con data-more quando sotto c'è
 * altro contenuto: il CSS sfuma il bordo inferiore, così il taglio non sembra un errore
 * e si capisce che si può scorrere.
 */
function ScrollArea({ children }: { children: React.ReactNode }) {
    const ref = useRef<HTMLDivElement>(null);
    const [more, setMore] = useState(false);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const update = () => setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 4);
        update();
        el.addEventListener('scroll', update, { passive: true });
        const ro = new ResizeObserver(update);
        ro.observe(el);
        if (el.firstElementChild) ro.observe(el.firstElementChild);
        return () => {
            el.removeEventListener('scroll', update);
            ro.disconnect();
        };
    }, []);

    return (
        <div ref={ref} className="sv2-area-scroll" data-more={more || undefined} tabIndex={0}>
            {children}
        </div>
    );
}

export interface PanelConnection {
    index: number;
    film: FilmNode;
    type: string;
    label: string;
}

interface DetailPanelV2Props {
    film: FilmNode;
    connections: PanelConnection[];
    isMobile: boolean;
    reducedMotion: boolean;
    interaction: InteractionType | undefined;
    userSubscriptions: string[];
    interactionError: string | null;
    onInteraction: (filmId: number, type: InteractionType) => void | Promise<void>;
    onSelectIndex: (index: number) => void;
    /** returnFocus: il focus era nel pannello e va riportato alla sfera */
    onClose: (returnFocus: boolean) => void;
    /** Altezza visibile del bottom sheet su mobile (px), per spostare la sfera */
    onSheetInset: (px: number) => void;
    /** Percorso: numero di tappa del film (se visto), "Sei qui", prossima tappa */
    journeyStep?: number | null;
    isHere?: boolean;
    isNextStep?: boolean;
    nextSteps?: number[];
    visited?: ReadonlyMap<number, number>;
    /** "Perché questo film?": percorso più forte da un pilastro o da un "Mi piace" (null per i pilastri) */
    why?: { path: StrongestPath; sourceLiked: boolean } | null;
    /** Tutti i film della sfera (titoli dei film del percorso) */
    films?: FilmNode[];
    /** Lista "Da vedere" */
    inWatchlist?: boolean;
    onToggleWatchlist?: (filmId: number) => void;
}

/** Testo del collegamento nel percorso: tema o genere in comune, label della redazione o tipo */
function linkText(e: PathEdge): string {
    const theme = e.label.match(/^Temi in comune: (.+?)(?: \(\+\d+\))?$/);
    if (theme) return `stesso tema: ${theme[1]}`;
    const genres = e.label.match(/^Generi in comune: (.+)$/);
    if (genres) return `${genres[1].includes(',') ? 'stessi generi' : 'stesso genere'}: ${genres[1]}`;
    if (e.label.trim()) return e.label.trim();
    return `collegamento ${edgeTypeLabel(e.type)}`;
}

function WhyThisFilm({ why, films, onSelectIndex }: {
    why: { path: StrongestPath; sourceLiked: boolean };
    films: FilmNode[];
    onSelectIndex: (index: number) => void;
}) {
    const { nodes, edges } = why.path;
    const filmButton = (index: number) => (
        <button type="button" className="sv2-why-film" onClick={() => onSelectIndex(index)}>
            {films[index]?.title}
        </button>
    );
    return (
        <section className="sv2-why" aria-label="Perché questo film?">
            <div className="p-section">Perché questo film?</div>
            <p className="sv2-why-path">
                <span>{why.sourceLiked ? 'Ti è piaciuto' : 'Ami'}</span>{' '}
                {filmButton(nodes[0])}
                {edges.map((e, k) => (
                    <React.Fragment key={k}>
                        <span className="sv2-why-arrow" aria-hidden="true"> → </span>
                        <span className="sv2-visually-hidden">, </span>
                        <span className="sv2-why-link">{linkText(e)}</span>
                        <span className="sv2-why-arrow" aria-hidden="true"> → </span>
                        <span className="sv2-visually-hidden">, </span>
                        {k < edges.length - 1
                            ? filmButton(nodes[k + 1])
                            : <em className="sv2-why-target">{films[nodes[k + 1]]?.title}</em>}
                    </React.Fragment>
                ))}
            </p>
        </section>
    );
}

const EASE = [0.2, 0, 0.2, 1] as const;

/**
 * Scheda del film selezionato (sfera v2).
 * Desktop: pannello laterale a destra. Mobile: bottom sheet trascinabile dalla
 * maniglia, con due altezze (metà schermo / quasi tutto) e chiusura trascinando in giù.
 */
export default function DetailPanelV2(props: DetailPanelV2Props) {
    const { film, connections, isMobile, reducedMotion, onClose, onSheetInset } = props;
    const dragControls = useDragControls();
    // Si apre per intero: tutte le informazioni del film sono subito visibili.
    // Trascinando in giù si riduce a metà (per vedere la sfera) o si chiude.
    const [sheet, setSheet] = useState<'peek' | 'full'>('full');
    const [viewport, setViewport] = useState(() => ({ vh: typeof window !== 'undefined' ? window.innerHeight : 800, safeTop: 0 }));

    useEffect(() => {
        // env(safe-area-inset-top) non si legge da JS: si misura con un elemento sonda
        const probe = document.createElement('div');
        probe.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top)';
        document.body.appendChild(probe);
        const measure = () => setViewport({ vh: window.innerHeight, safeTop: parseFloat(getComputedStyle(probe).paddingTop) || 0 });
        measure();
        window.addEventListener('resize', measure);
        return () => { window.removeEventListener('resize', measure); probe.remove(); };
    }, []);

    const { vh } = viewport;
    // Da aperta la scheda arriva fin sotto la barra di stato (ora e batteria), non oltre
    const sheetH = Math.round(vh - Math.max(viewport.safeTop, 16) - 10);
    const peekVisible = Math.round(vh * 0.5);
    const yFor = (s: 'peek' | 'full') => (s === 'full' ? 0 : sheetH - peekVisible);

    useEffect(() => {
        if (isMobile) onSheetInset(sheet === 'full' ? sheetH : peekVisible);
    }, [isMobile, sheet, sheetH, peekVisible, onSheetInset]);

    const onDragEnd = (_: unknown, info: PanInfo) => {
        const down = info.offset.y > 90 || info.velocity.y > 600;
        const up = info.offset.y < -70 || info.velocity.y < -600;
        if (down) {
            if (sheet === 'full') setSheet('peek');
            else onClose(false);
        } else if (up) setSheet('full');
    };

    const shellColor = SHELL_DOT[film.shell] ?? SHELL_DOT[2];
    const fade = reducedMotion ? { duration: 0.15 } : { duration: 0.45, ease: EASE };

    const motionProps = isMobile
        ? {
            initial: reducedMotion ? { opacity: 0, y: yFor('peek') } : { y: sheetH },
            animate: { opacity: 1, y: yFor(sheet) },
            exit: reducedMotion ? { opacity: 0 } : { y: sheetH },
            transition: reducedMotion ? { duration: 0.15 } : { type: 'spring' as const, stiffness: 380, damping: 38 },
            drag: 'y' as const,
            dragListener: false,
            dragControls,
            dragConstraints: { top: 0, bottom: sheetH },
            dragElastic: 0.06,
            dragMomentum: false,
            onDragEnd,
        }
        : {
            initial: reducedMotion ? { opacity: 0 } : { opacity: 0, x: 32 },
            animate: { opacity: 1, x: 0 },
            exit: reducedMotion ? { opacity: 0 } : { opacity: 0, x: 32 },
            transition: fade,
        };

    return (
        <motion.aside
            className={`sv2-panel ${isMobile ? 'is-sheet' : ''}`}
            aria-label={`Scheda film: ${film.title}`}
            {...motionProps}
            style={{ ['--shell-color' as string]: shellColor, ...(isMobile ? { height: sheetH } : null) }}
        >
            {isMobile && (
                <button
                    type="button"
                    className="sv2-sheet-handle"
                    aria-label={sheet === 'full' ? 'Riduci la scheda' : 'Espandi la scheda'}
                    onPointerDown={e => dragControls.start(e)}
                    onClick={() => setSheet(s => (s === 'full' ? 'peek' : 'full'))}
                >
                    <span aria-hidden="true" />
                </button>
            )}

            <AnimatePresence mode="wait" initial={false}>
                <motion.div
                    key={film.id}
                    className="sv2-panel-inner"
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    transition={{ duration: reducedMotion ? 0.12 : 0.25, ease: EASE }}
                >
                    <header className="sv2-panel-head">
                        <div className="sv2-poster" aria-hidden="true">
                            {film.poster_url
                                // eslint-disable-next-line @next/next/no-img-element
                                ? <img src={film.poster_url} alt="" />
                                : <div className="sv2-poster-fallback" style={{ background: `linear-gradient(160deg, ${(film.poster ?? ['#ccc', '#aaa']).join(', ')})` }} />}
                        </div>
                        <div className="sv2-panel-titles">
                            <div className="sv2-eyebrow">
                                <span className="sv2-dot" />{SHELL_NAMES[film.shell] ?? ''}
                                {props.isHere && <span className="sv2-journey-badge is-here">Sei qui</span>}
                                {!props.isHere && props.journeyStep ? <span className="sv2-journey-badge">Tappa {props.journeyStep}</span> : null}
                                {props.isNextStep && <span className="sv2-journey-badge is-next">Prossima tappa</span>}
                            </div>
                            <h2 className="sv2-title" title={film.title}>{film.title}</h2>
                            <div className="sv2-meta">{film.dir}{film.year ? ` · ${film.year}` : ''}</div>
                        </div>
                        <button
                            type="button"
                            className="sv2-close"
                            aria-label="Chiudi scheda film"
                            // detail === 0: attivato da tastiera → il focus torna alla sfera
                            onClick={e => onClose(e.detail === 0)}
                        >×</button>
                    </header>

                    {/* Misura fissa per tutti i film: temi, collegamenti e streaming hanno aree
                        di altezza fissa che scorrono all'interno (vedi .sv2-area in sphere-v2.css) */}
                    <div className="sv2-panel-body">
                        {props.why && props.films && (
                            <WhyThisFilm why={props.why} films={props.films} onSelectIndex={props.onSelectIndex} />
                        )}
                        {film.articles && film.articles.length > 0 && (
                            <section className="sv2-talked" aria-label="Ne abbiamo parlato">
                                <div className="p-section">Ne abbiamo parlato</div>
                                <ul>
                                    {film.articles.slice(0, 2).map(a => (
                                        <li key={a.slug}>
                                            <a href={`/redazione/${a.slug}`} className="sv2-talked-link">{a.title}</a>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                        <section className="sv2-area sv2-area-tags" aria-label="Temi editoriali">
                            <div className="p-section">Temi editoriali</div>
                            <ScrollArea>
                                {film.tags.length > 0
                                    ? <FilmTagsSection tags={film.tags} hideTitle />
                                    : <p className="sv2-area-empty">Nessun tema indicato.</p>}
                            </ScrollArea>
                        </section>

                        <section className="sv2-area sv2-area-conns" aria-label={`Collegamenti (${connections.length})`}>
                            <div className="p-section">Collegamenti ({connections.length})</div>
                            <ScrollArea>
                                {connections.length > 0 ? (
                                    <ul className="sv2-conns">
                                        {connections.map(c => (
                                            <li key={`${c.index}-${c.type}`}>
                                                <button type="button" className="sv2-conn" onClick={() => props.onSelectIndex(c.index)}>
                                                    <span className="sv2-conn-dot" style={{ background: SHELL_DOT[c.film.shell] ?? SHELL_DOT[2] }} aria-hidden="true" />
                                                    <span className="sv2-conn-title">{c.film.title}</span>
                                                    {props.nextSteps?.includes(c.index)
                                                        ? <span className="sv2-conn-type is-next">prossima tappa</span>
                                                        : props.visited?.has(c.index)
                                                            ? <span className="sv2-conn-type is-visited">✓ tappa {props.visited.get(c.index)}</span>
                                                            : <span className={`sv2-conn-type t-${c.type}`}>{edgeTypeLabel(c.type)}</span>}
                                                    {c.label && <span className="sv2-conn-label">{c.label}</span>}
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <p className="sv2-area-empty">Nessun collegamento con i film della tua sfera.</p>
                                )}
                            </ScrollArea>
                        </section>

                        <section className="sv2-area sv2-area-watch" aria-label="Guarda ora su">
                            <div className="p-section">Guarda ora su</div>
                            <ScrollArea>
                                {film.streaming_providers && film.streaming_providers.length > 0
                                    ? <StreamingSection providers={film.streaming_providers} userSubscriptions={props.userSubscriptions} hideTitle />
                                    : <p className="sv2-area-empty">Non risulta disponibile in streaming in Italia.</p>}
                            </ScrollArea>
                        </section>

                        <div className="sv2-feedback">
                            {props.onToggleWatchlist && (
                                <button
                                    type="button"
                                    className={`sv2-watchlist ${props.inWatchlist ? 'is-on' : ''}`}
                                    aria-pressed={!!props.inWatchlist}
                                    onMouseDown={e => e.preventDefault()}
                                    onClick={() => props.onToggleWatchlist!(film.id)}
                                    title={props.inWatchlist ? 'Togli dalla lista Da vedere' : 'Ti avvisiamo quando arriva su un tuo abbonamento o al cinema'}
                                >
                                    <span aria-hidden="true">{props.inWatchlist ? '✓' : '+'}</span>
                                    {props.inWatchlist ? 'Nella lista Da vedere' : 'Da vedere'}
                                </button>
                            )}
                            <FeedbackActions
                                filmId={film.id}
                                active={props.interaction}
                                onInteraction={props.onInteraction}
                                error={props.interactionError}
                            />
                        </div>
                    </div>
                </motion.div>
            </AnimatePresence>
        </motion.aside>
    );
}
