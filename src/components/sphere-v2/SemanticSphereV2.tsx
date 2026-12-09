"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import './sphere-v2.css';
import type { FilmEdge, FilmNode, ShellLevel } from '@/types/graph';
import { upsertMovieInteraction, type InteractionType } from '@/app/actions/movies';
import { setWatchlist, takeWatchlistAlerts } from '@/app/actions/watchlist';
import { SphereEngineV2 } from '@/lib/sphere-v2/SphereEngineV2';
import { computeJourney } from '@/lib/sphere-v2/journey';
import { useIsMobile } from '@/hooks/use-is-mobile';
import SphereFiltersV2 from './SphereFiltersV2';
import SphereA11yNav from './SphereA11yNav';
import DetailPanelV2, { type PanelConnection } from './DetailPanelV2';
import TonightPanel from './TonightPanel';
import SphereCard from './SphereCard';
import SphereCoachmark, { SPHERE_ONBOARDING_EVENT, shouldShowSphereOnboarding, type Spot } from './SphereCoachmark';
import { SlidersHorizontal } from 'lucide-react';
import { computeRelevance } from '@/lib/sphere-v2/relevance';
import { strongestPath } from '@/lib/graph/traversal';
import { LIKED_FACTOR } from '@/lib/graph/personalized';
import { ALL_EDGE_TYPES, normalizeText, SHELL_DOT, SHELL_NAMES } from './constants';

/**
 * SFERA SEMANTICA
 * ---------------
 * Dati da getPersonalizedGraph(). Lo stato dell'interfaccia vive qui in React;
 * il motore (SphereEngineV2) disegna e anima. Unica sfera dal 04-12-2026 (la v1 è stata rimossa).
 */

interface SemanticSphereV2Props {
    files?: FilmNode[];
    edges?: FilmEdge[];
    userSubscriptions?: string[];
    hideLabels?: boolean;
    /** Film da aprire all'arrivo (/sphere?film=<id>) */
    focusFilmId?: number | null;
}

const EMPTY_SHELL_MESSAGES: Record<ShellLevel, string> = {
    0: 'Nessun pilastro ancora: completa l’onboarding per scegliere i film che ami.',
    1: 'Nessun film in Affinità: segna altri film che ti piacciono o aggiorna i tuoi pilastri dal profilo.',
    2: 'Nessun film in Scoperta: esplora Affinità o segna altri film che ti piacciono.',
};

const DESKTOP_PANEL_INSET = 420; // 380px di pannello + margini
/** Spazio in basso occupato da card (≈84px) e barra di navigazione (≈96px) */
const BOTTOM_UI = 196;

function interactionsFromFiles(files: FilmNode[]): Record<number, InteractionType | undefined> {
    const map: Record<number, InteractionType | undefined> = {};
    files.forEach(f => { if (f.interaction) map[f.id] = f.interaction; });
    return map;
}

/** Quando è stata registrata ogni interazione (ms): ordine delle tappe del percorso */
function interactionTimesFromFiles(files: FilmNode[]): Record<number, number> {
    const map: Record<number, number> = {};
    files.forEach(f => { if (f.interaction_at) map[f.id] = Date.parse(f.interaction_at) || 0; });
    return map;
}

export default function SemanticSphereV2({ files = [], edges = [], userSubscriptions = [], hideLabels = false, focusFilmId = null }: SemanticSphereV2Props) {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const listboxRef = useRef<HTMLDivElement>(null);
    const engineRef = useRef<SphereEngineV2 | null>(null);
    const labelRefs = useRef<(HTMLDivElement | null)[]>([]);

    const reducedMotion = !!useReducedMotion();
    const isMobile = useIsMobile(768) ?? false;

    const [activeShell, setActiveShell] = useState<ShellLevel>(0);
    const [selected, setSelected] = useState<number | null>(null);
    // La scheda completa si apre dalla card in basso (il tocco su un nodo lo seleziona soltanto)
    const [panelOpen, setPanelOpen] = useState(false);
    // Legenda: guscio isolato (gli altri restano sullo sfondo)
    const [isolated, setIsolated] = useState<ShellLevel | null>(null);
    // Guida al primo accesso (localStorage nozapp.sphereOnboarding=done)
    const [coachOpen, setCoachOpen] = useState(false);
    // Card fissa in basso: solo con la sfera in vista (sotto ci sono le altre sezioni della home)
    const [sphereInView, setSphereInView] = useState(true);
    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const io = new IntersectionObserver(([entry]) => setSphereInView(entry.intersectionRatio >= 0.5), { threshold: [0, 0.5, 1] });
        io.observe(el);
        return () => io.disconnect();
    }, []);
    const [focusIndex, setFocusIndex] = useState<number | null>(null);
    const [edgeTypes, setEdgeTypes] = useState<Set<string>>(() => new Set(ALL_EDGE_TYPES));
    const [query, setQuery] = useState('');
    // Profondità (gusci di vetro e velature): preferenza ricordata su questo dispositivo
    const [depth, setDepth] = useState(() => {
        try { return localStorage.getItem('nozapp.sphere.depth') !== 'off'; } catch { return true; }
    });
    const [sheetInset, setSheetInset] = useState(0);
    // "Stasera cosa guardo": pannello aperto e dove riportare il focus alla chiusura
    const [tonightOpen, setTonightOpen] = useState(false);
    const tonightReturn = useRef<HTMLElement | null>(null);
    const [announcement, setAnnouncement] = useState('');
    const [interactionError, setInteractionError] = useState<string | null>(null);
    const errorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Interazioni (visto / mi piace / ignora), riallineate quando arrivano nuovi dati
    const [interactions, setInteractions] = useState(() => interactionsFromFiles(files));
    const [interactionTimes, setInteractionTimes] = useState(() => interactionTimesFromFiles(files));
    const [watchlist, setWatchlistState] = useState(() => new Set(files.filter(f => f.watchlisted).map(f => f.id)));
    const [dataSource, setDataSource] = useState(files);
    if (files !== dataSource) {
        setDataSource(files);
        setWatchlistState(new Set(files.filter(f => f.watchlisted).map(f => f.id)));
        setInteractions(interactionsFromFiles(files));
        setInteractionTimes(interactionTimesFromFiles(files));
        // Gli indici cambiano con i dati: selezione e focus non sono più validi
        setSelected(null);
        setPanelOpen(false);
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

    /** Film ignorati fuori dai pilastri: nascosti nella sfera (il server li sostituisce al prossimo caricamento) */
    const hiddenIgnored = useMemo(() => {
        const set = new Set<number>();
        files.forEach((f, i) => { if (f.shell !== 0 && interactions[f.id] === 'ignored') set.add(i); });
        return set;
    }, [files, interactions]);

    const shellCounts = useMemo(() => {
        const counts: Record<ShellLevel, number> = { 0: 0, 1: 0, 2: 0 };
        files.forEach((f, i) => { if (f.shell in counts && !hiddenIgnored.has(i)) counts[f.shell as ShellLevel]++; });
        return counts;
    }, [files, hiddenIgnored]);

    const searchIndex = useMemo(() => files.map(f => normalizeText(`${f.title} ${f.dir} ${f.tags.join(' ')}`)), [files]);
    const matches = useMemo(() => {
        const q = normalizeText(query.trim());
        if (q.length < 2) return null;
        const set = new Set<number>();
        searchIndex.forEach((text, i) => { if (text.includes(q) && !hiddenIgnored.has(i)) set.add(i); });
        return set;
    }, [query, searchIndex, hiddenIgnored]);

    // ── Percorso: tappe (film visti), "Sei qui", prossime tappe ──
    const journey = useMemo(() => computeJourney(
        files.map(f => ({ shell: f.shell, interaction: interactions[f.id] ?? null, interactionAt: interactionTimes[f.id] ?? null })),
        edges
    ), [files, edges, interactions, interactionTimes]);
    const [journeyToast, setJourneyToast] = useState<{ step: number; title: string; next: string[] } | null>(null);
    // All'avvio la sfera si apre sul guscio che contiene "Sei qui" e le prossime tappe,
    // così il percorso è inquadrato (stato derivato durante il render, una volta sola)
    const [journeyFramed, setJourneyFramed] = useState(false);
    if (!journeyFramed && journey.current !== null && files[journey.current]) {
        setJourneyFramed(true);
        const target = Math.max(files[journey.current].shell, ...journey.next.map(i => files[i]?.shell ?? 0));
        if (target !== activeShell) setActiveShell(Math.min(2, target) as ShellLevel);
    }
    const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    // /sphere?film=<id>: il film si apre all'arrivo (una volta sola); se non è nella sfera lo si dice
    const [focusHandled, setFocusHandled] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    if (!focusHandled && focusFilmId && files.length > 0) {
        setFocusHandled(true);
        const i = files.findIndex(f => f.id === focusFilmId);
        if (i >= 0 && !(files[i].shell !== 0 && interactions[files[i].id] === 'ignored')) { setSelected(i); setPanelOpen(true); }
        else setNotice('Questo film non è ancora nella tua sfera: segna altri film che ti piacciono per arrivarci.');
    }
    useEffect(() => {
        if (!focusHandled || !focusFilmId) return;
        // Il parametro non serve più: ricaricando la pagina non si riapre il film
        const url = new URL(window.location.href);
        if (url.searchParams.has('film')) { url.searchParams.delete('film'); window.history.replaceState(null, '', url.toString()); }
    }, [focusHandled, focusFilmId]);
    // Avvisi della lista "Da vedere": film appena arrivati su un abbonamento o in sala (una volta sola)
    useEffect(() => {
        let cancelled = false;
        takeWatchlistAlerts()
            .then(alerts => {
                if (cancelled || alerts.length === 0) return;
                setNotice(alerts.length === 1
                    ? `Da vedere: ${alerts[0].text}.`
                    : `Da vedere: ${alerts.length} film della tua lista sono disponibili (${alerts.map(a => a.title).slice(0, 3).join(', ')}${alerts.length > 3 ? '…' : ''}).`);
            })
            .catch(() => { /* senza avvisi la sfera funziona come sempre */ });
        return () => { cancelled = true; };
    }, []);
    useEffect(() => {
        if (!notice) return;
        const t = setTimeout(() => setNotice(null), 6000);
        return () => clearTimeout(t);
    }, [notice]);

    const connections: PanelConnection[] = useMemo(() => {
        if (selected === null) return [];
        return edges
            .filter(e => (e.from === selected || e.to === selected) && edgeTypes.has(e.type))
            .map(e => {
                const other = e.from === selected ? e.to : e.from;
                return { index: other, film: files[other], type: e.type, label: e.label };
            })
            .filter(c => c.film && !hiddenIgnored.has(c.index))
            // Prima le prossime tappe del percorso, poi per guscio e titolo
            .sort((a, b) => Number(journey.next.includes(b.index)) - Number(journey.next.includes(a.index))
                || a.film.shell - b.film.shell || (b.film.title < a.film.title ? 1 : -1));
    }, [selected, edges, files, edgeTypes, journey, hiddenIgnored]);

    /** Nodi raggiungibili da tastiera: quelli visibili nella sfera adesso */
    const a11yOptions = useMemo(() => {
        const list: number[] = [];
        files.forEach((f, i) => {
            let ok = f.shell <= activeShell;
            if (matches) ok = matches.has(i);
            if (selected !== null && (i === selected || adjacency[selected]?.has(i))) ok = true;
            if (hiddenIgnored.has(i) && i !== selected) ok = false;
            if (ok) list.push(i);
        });
        return list.sort((a, b) => files[a].shell - files[b].shell || degree[b] - degree[a]);
    }, [files, activeShell, matches, selected, adjacency, degree, hiddenIgnored]);

    const selectedFilm = selected !== null ? files[selected] ?? null : null;

    // "Perché questo film?": percorso più forte da un pilastro o da un "Mi piace" (gusci 1 e 2)
    const why = useMemo(() => {
        if (selected === null || !files[selected] || files[selected].shell === 0) return null;
        const sources = new Map<number, number>();
        files.forEach((f, i) => {
            if (f.shell === 0) sources.set(i, 1);
            else if (interactions[f.id] === 'liked' && i !== selected && !hiddenIgnored.has(i)) sources.set(i, LIKED_FACTOR);
        });
        const path = strongestPath(edges, sources, selected, { blocked: hiddenIgnored });
        return path ? { path, sourceLiked: files[path.source].shell !== 0 } : null;
    }, [selected, files, edges, interactions, hiddenIgnored]);

    // Rilevanza con le interazioni attuali: ordina le proposte di "Stasera cosa guardo"
    const tonightRelevance = useMemo(
        () => (tonightOpen ? computeRelevance(files.map(f => ({ shell: f.shell, interaction: interactions[f.id] ?? null })), edges) : new Float32Array(0)),
        [tonightOpen, files, edges, interactions],
    );
    const openTonight = useCallback(() => {
        tonightReturn.current = document.activeElement as HTMLElement | null;
        setSelected(null);
        setPanelOpen(false);
        setTonightOpen(true);
    }, []);
    const closeTonight = useCallback(() => {
        setTonightOpen(false);
        const back = tonightReturn.current;
        requestAnimationFrame(() => {
            if (back && back !== document.body && document.contains(back)) back.focus({ preventScroll: true });
            else listboxRef.current?.focus({ preventScroll: true });
        });
    }, []);
    // Scelta una proposta: il film si apre nella sfera, come dai collegamenti
    const pickTonightFilm = useCallback((index: number) => {
        setTonightOpen(false);
        setSelected(index);
        setPanelOpen(true);
    }, []);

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
                onSelect: i => {
                    setSelected(i);
                    if (i === null) setPanelOpen(false);
                },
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

    useEffect(() => {
        engineRef.current?.setInteractions(interactions);
        // La spunta dei film visti cambia la larghezza delle etichette
        engineRef.current?.invalidateLabelSizes();
    }, [interactions]);

    // Percorso → motore. Una tappa nuova "accende" il suo tratto e lo si annuncia
    const prevSteps = useRef<number | null>(null);
    useEffect(() => {
        const before = prevSteps.current;
        prevSteps.current = journey.steps.length;
        const grew = before !== null && journey.steps.length > before;
        engineRef.current?.setJourney(journey, grew ? { revealStep: journey.steps.length } : {});
        if (!grew || journey.current === null) return;
        const title = files[journey.current]?.title ?? '';
        const next = journey.next.map(i => files[i]?.title).filter(Boolean) as string[];
        setJourneyToast({ step: journey.steps.length, title, next });
        setAnnouncement(`Tappa ${journey.steps.length} raggiunta: ${title}.${next.length ? ` Prossime tappe: ${next.join(', ')}.` : ''}`);
        if (toastTimer.current) clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setJourneyToast(null), 5000);
    }, [journey, files]);
    useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);
    useEffect(() => { engineRef.current?.setShell(activeShell); }, [activeShell]);
    useEffect(() => { engineRef.current?.select(selected); }, [selected]);
    useEffect(() => { engineRef.current?.setKeyboardFocus(focusIndex); }, [focusIndex]);
    useEffect(() => { engineRef.current?.setQuery(matches); }, [matches]);
    useEffect(() => { engineRef.current?.setReducedMotion(reducedMotion); }, [reducedMotion]);
    useEffect(() => {
        engineRef.current?.setDepthEffects(depth);
        try { localStorage.setItem('nozapp.sphere.depth', depth ? 'on' : 'off'); } catch { /* storage non disponibile */ }
    }, [depth]);

    const edgeTypesInit = useRef(true);
    useEffect(() => {
        if (edgeTypesInit.current) { edgeTypesInit.current = false; return; }
        engineRef.current?.setEdgeTypes(edgeTypes);
    }, [edgeTypes]);

    useEffect(() => {
        const open = panelOpen && selected !== null;
        // Senza scheda: la sfera sta nello spazio libero sopra card e barra
        const bottom = open ? (isMobile ? sheetInset : 0) : hideLabels ? 0 : BOTTOM_UI;
        engineRef.current?.setPanelInset(open && !isMobile ? DESKTOP_PANEL_INSET : 0, bottom);
        engineRef.current?.setBottomSafe(open || hideLabels ? 0 : BOTTOM_UI);
    }, [panelOpen, selected, isMobile, sheetInset, hideLabels]);
    useEffect(() => { engineRef.current?.setIsolatedShell(isolated); }, [isolated]);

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
        const open = panelOpen && selected !== null;
        window.dispatchEvent(new CustomEvent(open ? 'hide-header' : 'show-header'));
        document.querySelector('header[class*="headerVertical"]')?.classList.toggle('header-hidden-right', open);
        document.body.style.overflow = open && window.innerWidth <= 768 ? 'hidden' : '';
        return () => {
            window.dispatchEvent(new CustomEvent('show-header'));
            document.querySelector('header[class*="headerVertical"]')?.classList.remove('header-hidden-right');
            document.body.style.overflow = '';
        };
    }, [panelOpen, selected]);

    // Richiesta di cambio guscio dal pannello profilo (evento 'sphere-set-shell', detail 0|1|2)
    useEffect(() => {
        const onSetShell = (e: Event) => {
            const s = Number((e as CustomEvent).detail);
            if (s !== 0 && s !== 1 && s !== 2) return;
            setSelected(null);
            setPanelOpen(false);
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
            if (panelOpen) setPanelOpen(false); else setSelected(null);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [selected, panelOpen]);

    // ── Azioni ──
    const handleInteraction = async (filmId: number, type: InteractionType) => {
        const currentType = interactions[filmId];
        const newType = currentType === type ? null : type;
        setInteractionError(null);
        setInteractions(prev => ({ ...prev, [filmId]: newType || undefined }));
        const previousTime = interactionTimes[filmId];
        setInteractionTimes(prev => ({ ...prev, [filmId]: Date.now() }));
        try {
            await upsertMovieInteraction(filmId, newType);
        } catch (err) {
            console.error('Failed to update interaction', err);
            setInteractions(prev => ({ ...prev, [filmId]: currentType }));
            setInteractionTimes(prev => ({ ...prev, [filmId]: previousTime }));
            setInteractionError('Non è stato possibile salvare la tua scelta. Riprova.');
            if (errorTimer.current) clearTimeout(errorTimer.current);
            errorTimer.current = setTimeout(() => setInteractionError(null), 4000);
        }
    };
    useEffect(() => () => { if (errorTimer.current) clearTimeout(errorTimer.current); }, []);

    // "Da vedere": ottimistico, con rollback e messaggio se il salvataggio non riesce
    const toggleWatchlist = async (filmId: number) => {
        const on = !watchlist.has(filmId);
        const apply = (value: boolean) => setWatchlistState(prev => {
            const next = new Set(prev);
            if (value) next.add(filmId); else next.delete(filmId);
            return next;
        });
        apply(on);
        setInteractionError(null);
        const res = await setWatchlist(filmId, on).catch(() => ({ success: false, missing: false }));
        if (!res.success) {
            apply(!on);
            setInteractionError(res.missing ? 'La lista "Da vedere" non è ancora attiva.' : 'Non è stato possibile aggiornare la lista. Riprova.');
            if (errorTimer.current) clearTimeout(errorTimer.current);
            errorTimer.current = setTimeout(() => setInteractionError(null), 4000);
        }
    };

    const toggleType = (type: string) => setEdgeTypes(prev => {
        const next = new Set(prev);
        if (next.has(type)) next.delete(type); else next.add(type);
        return next;
    });

    const closePanel = useCallback((returnFocus: boolean) => {
        setPanelOpen(false);
        if (returnFocus) listboxRef.current?.focus();
    }, []);

    const onSheetInset = useCallback((px: number) => setSheetInset(px), []);
    const findInDirection = useCallback((from: number, dx: number, dy: number) => engineRef.current?.findInDirection(from, dx, dy) ?? null, []);

    // ── Legenda, card in basso e guida ──
    const toggleIsolate = (s: ShellLevel) => {
        setIsolated(cur => (cur === s ? null : s));
        // Il guscio isolato deve essere visibile
        if (s > activeShell) setActiveShell(s);
    };
    const cardIndex = selected ?? journey.current;
    const cardFilm = cardIndex !== null ? files[cardIndex] ?? null : null;
    const cardNextIndex = useMemo(() => {
        if (cardIndex === null) return null;
        const fromJourney = journey.next.find(i => i !== cardIndex && !hiddenIgnored.has(i));
        if (cardIndex === journey.current && fromJourney !== undefined) return fromJourney;
        // Altrimenti il collegamento più vicino al percorso (o il primo)
        const linked = [...(adjacency[cardIndex] ?? [])].filter(i => !hiddenIgnored.has(i) && !journey.stepOf.has(i) && i !== journey.current);
        linked.sort((a, b) => Number(journey.next.includes(b)) - Number(journey.next.includes(a)) || files[a].shell - files[b].shell || degree[b] - degree[a]);
        return linked[0] ?? fromJourney ?? null;
    }, [cardIndex, journey, adjacency, hiddenIgnored, files, degree]);
    const openCard = () => {
        if (cardIndex === null) return;
        setSelected(cardIndex);
        setPanelOpen(true);
    };

    // Guida: al primo accesso, o riaperta dal Profilo
    useEffect(() => {
        const t = window.setTimeout(() => { if (shouldShowSphereOnboarding()) setCoachOpen(true); }, 900);
        const reopen = () => { setSelected(null); setPanelOpen(false); setCoachOpen(true); };
        window.addEventListener(SPHERE_ONBOARDING_EVENT, reopen);
        return () => { window.clearTimeout(t); window.removeEventListener(SPHERE_ONBOARDING_EVENT, reopen); };
    }, []);
    // Durante la guida il tocco su un nodo la chiude (passo 3: "Tocca un film")
    const coachSelected = useRef(selected);
    useEffect(() => {
        if (coachOpen && selected !== null && coachSelected.current !== selected) {
            try { localStorage.setItem('nozapp.sphereOnboarding', 'done'); } catch { /* storage non disponibile */ }
            setCoachOpen(false);
        }
        coachSelected.current = selected;
    }, [coachOpen, selected]);
    const getSpot = useCallback((step: number): Spot => {
        const el = containerRef.current;
        const w = el?.clientWidth ?? window.innerWidth, h = el?.clientHeight ?? window.innerHeight;
        // Centro della sfera: spostato in alto quanto metà dello spazio di card e barra
        const cx = w / 2, cy = (h - BOTTOM_UI) / 2;
        const size = Math.min(w, h - BOTTOM_UI);
        if (step === 0) return { x: cx, y: cy, r: size * 0.2 };
        if (step === 1) return { x: cx, y: cy, r: size * 0.47 };
        const here = journey.current ?? 0;
        const info = engineRef.current?.getScreenInfo(here);
        return info && info.visible ? { x: info.x, y: info.y, r: 34 } : { x: cx, y: cy, r: 34 };
    }, [journey]);

    const showEmpty = selected === null && !hideLabels && !matches && shellCounts[activeShell] === 0;

    return (
        <div ref={containerRef} className={`sv2 ${panelOpen && selected !== null ? 'has-panel' : ''}`} data-sphere-variant="v2">
            <canvas ref={canvasRef} className="sv2-canvas" aria-hidden="true" />

            <div className={`sv2-labels ${hideLabels ? 'is-hidden' : ''}`} aria-hidden="true">
                {files.map((f, i) => (
                    <div
                        key={f.id}
                        ref={el => { labelRefs.current[i] = el; }}
                        className={`sv2-label sv2-label-s${f.shell}`}
                        // Il motore riconosce l'etichetta e apre il film (stessa soglia di trascinamento del nodo)
                        data-sv2-label={i}
                    >
                        <span className="sv2-label-title">
                            {(interactions[f.id] === 'seen' || interactions[f.id] === 'liked') && (
                                <span className="sv2-label-check" aria-hidden="true">✓</span>
                            )}
                            {f.title}
                        </span>
                    </div>
                ))}
            </div>

            <header className="sphere-header sv2-header sv2-legend-head">
                <div className="sv2-title-row">
                    <h1 className="sv2-title">La tua <em>sfera</em></h1>
                    <button
                        type="button"
                        className="sv2-legend-more pressable-icon"
                        aria-label="Cerca e filtra i collegamenti"
                        onClick={() => window.dispatchEvent(new CustomEvent('sphere-filters-open'))}
                    >
                        <SlidersHorizontal size={16} strokeWidth={1.7} aria-hidden />
                    </button>
                </div>
                <div className="sv2-legend" role="group" aria-label="Isola un guscio">
                    {([0, 1, 2] as ShellLevel[]).map(s => (
                        <button
                            key={s}
                            type="button"
                            className={`sv2-legend-chip pressable ${isolated === s ? 'is-on' : ''} ${isolated !== null && isolated !== s ? 'is-off' : ''}`}
                            aria-pressed={isolated === s}
                            onClick={() => toggleIsolate(s)}
                            style={{ ['--chip' as string]: SHELL_DOT[s] }}
                        >
                            <span className="sv2-legend-dot" aria-hidden="true" />
                            {SHELL_NAMES[s]} <span className="sv2-legend-n">{shellCounts[s]}</span>
                        </button>
                    ))}
                </div>
            </header>


            <AnimatePresence>
                {journeyToast && (
                    <motion.div
                        key={`toast-${journeyToast.step}`}
                        className="sv2-journey-toast"
                        role="status"
                        initial={{ opacity: 0, y: reducedMotion ? 0 : -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: reducedMotion ? 0.12 : 0.35 }}
                    >
                        <span className="sv2-journey-toast-step">Tappa {journeyToast.step}</span>
                        <span className="sv2-journey-toast-title">{journeyToast.title}</span>
                        {journeyToast.next.length > 0 && (
                            <span className="sv2-journey-toast-next">Prossime: {journeyToast.next.join(' · ')}</span>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>

            <AnimatePresence>
                {notice && (
                    <motion.div
                        key="notice"
                        className="sv2-journey-toast"
                        role="status"
                        initial={{ opacity: 0, y: reducedMotion ? 0 : -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: reducedMotion ? 0.12 : 0.35 }}
                    >
                        <span className="sv2-journey-toast-title">{notice}</span>
                    </motion.div>
                )}
            </AnimatePresence>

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
                    depth={depth}
                    onToggleDepth={() => setDepth(d => !d)}
                    tonightOpen={tonightOpen}
                    onOpenTonight={openTonight}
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

            {cardFilm && !hideLabels && (
                <SphereCard
                    film={cardFilm}
                    isHere={cardIndex === journey.current}
                    next={cardNextIndex !== null ? files[cardNextIndex] ?? null : null}
                    onOpen={openCard}
                    onNext={() => { if (cardNextIndex !== null) setSelected(cardNextIndex); }}
                    hidden={(panelOpen && selected !== null) || tonightOpen || coachOpen || !sphereInView}
                />
            )}

            {coachOpen && !hideLabels && (
                <SphereCoachmark getSpot={getSpot} onDone={() => setCoachOpen(false)} />
            )}

            <AnimatePresence>
                {tonightOpen && !hideLabels && (
                    <TonightPanel
                        key="tonight"
                        films={files}
                        interactions={interactions}
                        relevance={tonightRelevance}
                        nextSteps={journey.next}
                        subscriptions={userSubscriptions}
                        isMobile={isMobile}
                        reducedMotion={reducedMotion}
                        onPick={pickTonightFilm}
                        onClose={closeTonight}
                    />
                )}
            </AnimatePresence>

            <AnimatePresence>
                {selectedFilm && panelOpen && (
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
                        journeyStep={journey.stepOf.get(selected!) ?? null}
                        isHere={journey.current === selected}
                        isNextStep={journey.next.includes(selected!)}
                        nextSteps={journey.next}
                        visited={journey.stepOf}
                        why={why}
                        films={files}
                        inWatchlist={watchlist.has(selectedFilm.id)}
                        onToggleWatchlist={toggleWatchlist}
                    />
                )}
            </AnimatePresence>
        </div>
    );
}
