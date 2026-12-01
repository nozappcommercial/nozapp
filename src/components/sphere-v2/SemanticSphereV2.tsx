"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, useReducedMotion } from 'framer-motion';
import '../sphere.css';
import './sphere-v2.css';
import type { FilmEdge, FilmNode } from '../SemanticSphere';
import type { ShellLevel } from '../sphere/ShellNavigator';
import { upsertMovieInteraction, type InteractionType } from '@/app/actions/movies';
import { SphereEngineV2 } from '@/lib/sphere-v2/SphereEngineV2';
import { useIsMobile } from '@/hooks/use-is-mobile';
import SphereFiltersV2 from './SphereFiltersV2';
import SphereA11yNav from './SphereA11yNav';
import DetailPanelV2, { type PanelConnection } from './DetailPanelV2';
import { ALL_EDGE_TYPES, normalizeText, SHELL_NAMES } from './constants';

/**
 * SFERA SEMANTICA V2
 * ------------------
 * Stessi dati e stesse props della sfera attuale (SemanticSphere). Lo stato
 * dell'interfaccia vive qui in React; il motore (SphereEngineV2) disegna e anima.
 * Predefinita su /sphere; la v1 resta disponibile con ?sphere=v1 o NEXT_PUBLIC_SPHERE_VARIANT=v1.
 */

interface SemanticSphereV2Props {
    files?: FilmNode[];
    edges?: FilmEdge[];
    userSubscriptions?: string[];
    hideLabels?: boolean;
}

const EMPTY_SHELL_MESSAGES: Record<ShellLevel, string> = {
    0: 'Nessun pilastro ancora: completa l’onboarding per scegliere i film che ami.',
    1: 'Nessun film in Affinità: segna altri film che ti piacciono o aggiorna i tuoi pilastri dal profilo.',
    2: 'Nessun film in Scoperta: esplora Affinità o segna altri film che ti piacciono.',
};

const DESKTOP_PANEL_INSET = 420; // 380px di pannello + margini

function interactionsFromFiles(files: FilmNode[]): Record<number, InteractionType | undefined> {
    const map: Record<number, InteractionType | undefined> = {};
    files.forEach(f => { if (f.interaction) map[f.id] = f.interaction; });
    return map;
}

export default function SemanticSphereV2({ files = [], edges = [], userSubscriptions = [], hideLabels = false }: SemanticSphereV2Props) {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const listboxRef = useRef<HTMLDivElement>(null);
    const engineRef = useRef<SphereEngineV2 | null>(null);
    const labelRefs = useRef<(HTMLDivElement | null)[]>([]);

    const reducedMotion = !!useReducedMotion();
    const isMobile = useIsMobile(768) ?? false;

    const [activeShell, setActiveShell] = useState<ShellLevel>(0);
    const [selected, setSelected] = useState<number | null>(null);
    const [focusIndex, setFocusIndex] = useState<number | null>(null);
    const [edgeTypes, setEdgeTypes] = useState<Set<string>>(() => new Set(ALL_EDGE_TYPES));
    const [query, setQuery] = useState('');
    const [sheetInset, setSheetInset] = useState(0);
    const [announcement, setAnnouncement] = useState('');
    const [interactionError, setInteractionError] = useState<string | null>(null);
    const errorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Interazioni (visto / mi piace / ignora), riallineate quando arrivano nuovi dati
    const [interactions, setInteractions] = useState(() => interactionsFromFiles(files));
    const [dataSource, setDataSource] = useState(files);
    if (files !== dataSource) {
        setDataSource(files);
        setInteractions(interactionsFromFiles(files));
        // Gli indici cambiano con i dati: selezione e focus non sono più validi
        setSelected(null);
        setFocusIndex(null);
    }

    // ── Dati derivati ──
    const adjacency = useMemo(() => {
        const adj = files.map(() => new Set<number>());
        edges.forEach(e => {
            if (adj[e.from] && adj[e.to] && e.from !== e.to) { adj[e.from].add(e.to); adj[e.to].add(e.from); }
        });
        return adj;
    }, [files, edges]);
    const degree = useMemo(() => adjacency.map(s => s.size), [adjacency]);

    const shellCounts = useMemo(() => {
        const counts: Record<ShellLevel, number> = { 0: 0, 1: 0, 2: 0 };
        files.forEach(f => { if (f.shell in counts) counts[f.shell as ShellLevel]++; });
        return counts;
    }, [files]);

    const searchIndex = useMemo(() => files.map(f => normalizeText(`${f.title} ${f.dir} ${f.tags.join(' ')}`)), [files]);
    const matches = useMemo(() => {
        const q = normalizeText(query.trim());
        if (q.length < 2) return null;
        const set = new Set<number>();
        searchIndex.forEach((text, i) => { if (text.includes(q)) set.add(i); });
        return set;
    }, [query, searchIndex]);

    const connections: PanelConnection[] = useMemo(() => {
        if (selected === null) return [];
        return edges
            .filter(e => (e.from === selected || e.to === selected) && edgeTypes.has(e.type))
            .map(e => {
                const other = e.from === selected ? e.to : e.from;
                return { index: other, film: files[other], type: e.type, label: e.label };
            })
            .filter(c => c.film)
            .sort((a, b) => a.film.shell - b.film.shell || (b.film.title < a.film.title ? 1 : -1));
    }, [selected, edges, files, edgeTypes]);

    /** Nodi raggiungibili da tastiera: quelli visibili nella sfera adesso */
    const a11yOptions = useMemo(() => {
        const list: number[] = [];
        files.forEach((f, i) => {
            let ok = f.shell <= activeShell;
            if (matches) ok = matches.has(i);
            if (selected !== null && (i === selected || adjacency[selected]?.has(i))) ok = true;
            if (ok) list.push(i);
        });
        return list.sort((a, b) => files[a].shell - files[b].shell || degree[b] - degree[a]);
    }, [files, activeShell, matches, selected, adjacency, degree]);

    const selectedFilm = selected !== null ? files[selected] ?? null : null;

    // ── Motore: creazione una sola volta ──
    useEffect(() => {
        const container = containerRef.current, canvas = canvasRef.current;
        if (!container || !canvas) return;
        const engine = new SphereEngineV2({
            container,
            canvas,
            getLabelElements: () => labelRefs.current,
            reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
            callbacks: {
                onSelect: i => setSelected(i),
                onShellRequest: s => setActiveShell(Math.max(0, Math.min(2, s)) as ShellLevel),
            },
        });
        engineRef.current = engine;
        // Solo sviluppo: accesso dalla console per misure e debug (window.__sphereV2)
        if (process.env.NODE_ENV !== 'production') (window as unknown as { __sphereV2?: SphereEngineV2 }).__sphereV2 = engine;
        return () => {
            engine.dispose();
            engineRef.current = null;
        };
    }, []);

    // Dati → motore (nuovo layout con partenza dalle posizioni attuali)
    const interactionsRef = useRef(interactions);
    useEffect(() => { interactionsRef.current = interactions; }, [interactions]);
    useEffect(() => {
        labelRefs.current.length = files.length;
        engineRef.current?.setData(
            files.map(f => ({ id: f.id, shell: f.shell, tags: f.tags, interaction: interactionsRef.current[f.id] ?? f.interaction })),
            edges
        );
    }, [files, edges]);

    useEffect(() => { engineRef.current?.setInteractions(interactions); }, [interactions]);
    useEffect(() => { engineRef.current?.setShell(activeShell); }, [activeShell]);
    useEffect(() => { engineRef.current?.select(selected); }, [selected]);
    useEffect(() => { engineRef.current?.setKeyboardFocus(focusIndex); }, [focusIndex]);
    useEffect(() => { engineRef.current?.setQuery(matches); }, [matches]);
    useEffect(() => { engineRef.current?.setReducedMotion(reducedMotion); }, [reducedMotion]);

    const edgeTypesInit = useRef(true);
    useEffect(() => {
        if (edgeTypesInit.current) { edgeTypesInit.current = false; return; }
        engineRef.current?.setEdgeTypes(edgeTypes);
    }, [edgeTypes]);

    useEffect(() => {
        const open = selected !== null;
        engineRef.current?.setPanelInset(open && !isMobile ? DESKTOP_PANEL_INSET : 0, open && isMobile ? sheetInset : 0);
    }, [selected, isMobile, sheetInset]);

    // ── Annunci per screen reader ──
    const announcedShell = useRef<ShellLevel>(activeShell);
    useEffect(() => {
        if (announcedShell.current === activeShell) return;
        announcedShell.current = activeShell;
        setAnnouncement(`Guscio ${SHELL_NAMES[activeShell]}: ${shellCounts[activeShell]} film.`);
    }, [activeShell, shellCounts]);
    useEffect(() => {
        if (selectedFilm) setAnnouncement(`${selectedFilm.title} aperto, ${connections.length} collegamenti.`);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- annuncia solo al cambio di selezione
    }, [selectedFilm]);
    useEffect(() => {
        if (matches) setAnnouncement(matches.size === 1 ? '1 risultato.' : `${matches.size} risultati.`);
    }, [matches]);

    // ── Header globale e scroll (come la sfera attuale) ──
    useEffect(() => {
        const open = selected !== null;
        window.dispatchEvent(new CustomEvent(open ? 'hide-header' : 'show-header'));
        document.querySelector('header[class*="headerVertical"]')?.classList.toggle('header-hidden-right', open);
        document.body.style.overflow = open && window.innerWidth <= 768 ? 'hidden' : '';
        return () => {
            window.dispatchEvent(new CustomEvent('show-header'));
            document.querySelector('header[class*="headerVertical"]')?.classList.remove('header-hidden-right');
            document.body.style.overflow = '';
        };
    }, [selected]);

    // Richiesta di cambio guscio dal pannello profilo (evento 'sphere-set-shell', detail 0|1|2)
    useEffect(() => {
        const onSetShell = (e: Event) => {
            const s = Number((e as CustomEvent).detail);
            if (s !== 0 && s !== 1 && s !== 2) return;
            setSelected(null);
            setActiveShell(s as ShellLevel);
        };
        window.addEventListener('sphere-set-shell', onSetShell);
        return () => window.removeEventListener('sphere-set-shell', onSetShell);
    }, []);

    // Esc chiude la scheda anche se il focus non è nella sfera
    useEffect(() => {
        if (selected === null) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape' || e.defaultPrevented) return;
            const t = e.target as HTMLElement | null;
            if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
            setSelected(null);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [selected]);

    // ── Azioni ──
    const handleInteraction = async (filmId: number, type: InteractionType) => {
        const currentType = interactions[filmId];
        const newType = currentType === type ? null : type;
        setInteractionError(null);
        setInteractions(prev => ({ ...prev, [filmId]: newType || undefined }));
        try {
            await upsertMovieInteraction(filmId, newType);
        } catch (err) {
            console.error('Failed to update interaction', err);
            setInteractions(prev => ({ ...prev, [filmId]: currentType }));
            setInteractionError('Non è stato possibile salvare la tua scelta. Riprova.');
            if (errorTimer.current) clearTimeout(errorTimer.current);
            errorTimer.current = setTimeout(() => setInteractionError(null), 4000);
        }
    };
    useEffect(() => () => { if (errorTimer.current) clearTimeout(errorTimer.current); }, []);

    const toggleType = (type: string) => setEdgeTypes(prev => {
        const next = new Set(prev);
        if (next.has(type)) next.delete(type); else next.add(type);
        return next;
    });

    const closePanel = useCallback((returnFocus: boolean) => {
        setSelected(null);
        if (returnFocus) listboxRef.current?.focus();
    }, []);

    const onSheetInset = useCallback((px: number) => setSheetInset(px), []);
    const findInDirection = useCallback((from: number, dx: number, dy: number) => engineRef.current?.findInDirection(from, dx, dy) ?? null, []);

    const showEmpty = selected === null && !hideLabels && !matches && shellCounts[activeShell] === 0;

    return (
        <div ref={containerRef} className={`sv2 ${selected !== null ? 'has-panel' : ''}`} data-sphere-variant="v2">
            <canvas ref={canvasRef} className="sv2-canvas" aria-hidden="true" />

            <div className={`sv2-labels ${hideLabels ? 'is-hidden' : ''}`} aria-hidden="true">
                {files.map((f, i) => (
                    <div
                        key={f.id}
                        ref={el => { labelRefs.current[i] = el; }}
                        className={`sv2-label sv2-label-s${f.shell}`}
                    >
                        {f.title}
                    </div>
                ))}
            </div>

            <header className="sphere-header sv2-header">
                <div className="sh-left">
                    <div className="sh-logo">SFERA <em>SEMANTICA</em></div>
                    <div className="sh-hint">
                        <span className="sh-hint-desktop">TRASCINA · ruota &nbsp;·&nbsp; CTRL/⌘ + SCROLL · guscio</span>
                        <span className="sh-hint-touch">PIZZICA · cambia guscio</span>
                    </div>
                </div>
                <div className="hints">
                    CLICK · apri un film &nbsp;·&nbsp; TAB · naviga da tastiera<br />
                    PAG ↑↓ · cambia guscio &nbsp;·&nbsp; ESC · chiudi
                </div>
            </header>

            {!hideLabels && (
                <SphereFiltersV2
                    activeShell={activeShell}
                    onShellChange={s => setActiveShell(s as ShellLevel)}
                    shellCounts={shellCounts}
                    edgeTypes={edgeTypes}
                    onToggleType={toggleType}
                    query={query}
                    onQueryChange={setQuery}
                    matchCount={matches ? matches.size : null}
                    reducedMotion={reducedMotion}
                    isMobile={isMobile}
                />
            )}

            <SphereA11yNav
                ref={listboxRef}
                films={files}
                options={a11yOptions}
                focusIndex={focusIndex}
                selectedIndex={selected}
                activeShell={activeShell}
                degree={degree}
                onFocusIndex={setFocusIndex}
                onSelect={setSelected}
                onShellStep={d => setActiveShell(s => Math.max(0, Math.min(2, s + d)) as ShellLevel)}
                findInDirection={findInDirection}
            />
            {focusIndex !== null && (
                <div className="sv2-kbd-hint" aria-hidden="true">
                    ← ↑ → ↓ muoviti · INVIO apri · PAG ↑↓ guscio · ESC chiudi
                </div>
            )}

            <div className="sv2-visually-hidden" aria-live="polite" role="status">{announcement}</div>

            {showEmpty && (
                <div className="shell-empty-overlay" role="status">
                    <div className="se-eyebrow">{SHELL_NAMES[activeShell]}</div>
                    <div className="se-text">{EMPTY_SHELL_MESSAGES[activeShell]}</div>
                </div>
            )}
            {matches && matches.size === 0 && selected === null && (
                <div className="shell-empty-overlay" role="status">
                    <div className="se-eyebrow">Ricerca</div>
                    <div className="se-text">Nessun film corrisponde a “{query.trim()}”.</div>
                </div>
            )}

            <AnimatePresence>
                {selectedFilm && (
                    <DetailPanelV2
                        key="panel"
                        film={selectedFilm}
                        connections={connections}
                        isMobile={isMobile}
                        reducedMotion={reducedMotion}
                        interaction={interactions[selectedFilm.id]}
                        userSubscriptions={userSubscriptions}
                        interactionError={interactionError}
                        onInteraction={handleInteraction}
                        onSelectIndex={setSelected}
                        onClose={closePanel}
                        onSheetInset={onSheetInset}
                    />
                )}
            </AnimatePresence>
        </div>
    );
}
