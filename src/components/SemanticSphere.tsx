"use client";
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ShellLevel } from './sphere/ShellNavigator';
import './sphere.css';
import { upsertMovieInteraction, InteractionType } from '@/app/actions/movies';
import { useSphereEngine } from '../hooks/useSphereEngine';
import MovieDetailPanel from './sphere/MovieDetailPanel';
import SphereUIOverlays from './sphere/SphereUIOverlays';

/**
 * SEMANTIC SPHERE COMPONENT
 * -------------------------
 * Orchestrator for the 3D semantic sphere. 
 * Coordinates state between the Three.js engine and React UI components.
 */

export interface FilmNode {
    id: number;
    title: string;
    year: number;
    dir: string;
    shell: number;
    tags: string[];
    poster?: string[];
    poster_url?: string | null;
    interaction?: 'seen' | 'liked' | 'ignored';
    /** Data dell'interazione (ISO): ordine delle tappe del percorso nella sfera v2 */
    interaction_at?: string | null;
    streaming_providers?: StreamingProvider[] | null;
}

/** Piattaforma restituita da /api/admin/sync-streaming (films.streaming_providers) */
export interface StreamingProvider {
    name: string;
    type: 'subscription' | 'rent' | 'buy' | 'free' | 'addon' | string;
    price?: string;
    link: string;
    /** Per type 'addon': canale aggiuntivo richiesto (es. "MUBI" su Prime Video Channels) */
    addon?: string;
}

/** Collegamento mostrato nel pannello film */
export interface SelectedEdge {
    id: string;
    type: string;
    film: FilmNode;
}

export interface FilmEdge {
    from: number;
    to: number;
    type: string;
    label: string;
    /** editorial_edges.weight (default 1): usato dalla sfera v2 per il layout */
    weight?: number;
}

interface SemanticSphereProps {
    files?: FilmNode[];
    edges?: FilmEdge[];
    userSubscriptions?: string[];
    /** Nasconde le etichette HTML (es. quando il modale profilo è aperto) */
    hideLabels?: boolean;
}

function interactionsFromFiles(files: FilmNode[]): Record<number, InteractionType | undefined> {
    const map: Record<number, InteractionType | undefined> = {};
    files.forEach(f => { if (f.interaction) map[f.id] = f.interaction; });
    return map;
}

const EMPTY_SHELL_MESSAGES: Record<ShellLevel, { title: string; text: string }> = {
    0: { title: 'Pilastri', text: 'Nessun pilastro ancora: completa l’onboarding per scegliere i film che ami.' },
    1: { title: 'Affinità', text: 'Nessun film in Affinità: segna altri film che ti piacciono o aggiorna i tuoi pilastri dal profilo.' },
    2: { title: 'Scoperta', text: 'Nessun film in Scoperta: esplora Affinità o segna altri film che ti piacciono.' },
};

export default function SemanticSphere({ files = [], edges = [], userSubscriptions = [], hideLabels = false }: SemanticSphereProps) {
    // UI State
    const [selectedFilm, setSelectedFilm] = useState<FilmNode | null>(null);
    const [lastFilm, setLastFilm] = useState<FilmNode | null>(null);
    const [selectedEdges, setSelectedEdges] = useState<SelectedEdge[]>([]);
    const [panelMinimized, setPanelMinimized] = useState(false);
    
    // Feedback state (Seen, Liked, Ignored)
    const [nodeInteractions, setNodeInteractions] = useState<Record<number, InteractionType | undefined>>(() => interactionsFromFiles(files));

    // Navigation State
    const [activeShell, setActiveShell] = useState<ShellLevel>(0);
    const [isAnimating, setIsAnimating] = useState(false);

    // Numero di nodi per guscio (per il messaggio "guscio vuoto")
    const shellCounts = useMemo(() => {
        const counts: Record<ShellLevel, number> = { 0: 0, 1: 0, 2: 0 };
        files.forEach(f => { if (f.shell in counts) counts[f.shell as ShellLevel]++; });
        return counts;
    }, [files]);

    // Refs for 2D labels (DOM-based)
    const labelRefs = useRef<(HTMLDivElement | null)[]>([]);
    const titleRefs = useRef<(HTMLDivElement | null)[]>([]);

    // Ultimo film selezionato, tenuto anche dopo la chiusura per l'animazione di uscita.
    // Stato derivato aggiornato durante il render (pattern React), non in un effect.
    if (selectedFilm && selectedFilm !== lastFilm) setLastFilm(selectedFilm);

    // Interazioni riallineate quando arrivano nuovi dati dal server
    const [interactionsSource, setInteractionsSource] = useState(files);
    if (files !== interactionsSource) {
        setInteractionsSource(files);
        setNodeInteractions(interactionsFromFiles(files));
    }

    // Global Header visibility toggle & Body Scroll Lock
    useEffect(() => {
        if (selectedFilm) {
            window.dispatchEvent(new CustomEvent('hide-header'));
            if (window.innerWidth <= 768) {
                document.body.style.overflow = 'hidden';
            }
        } else {
            window.dispatchEvent(new CustomEvent('show-header'));
            document.body.style.overflow = '';
        }
        return () => {
            window.dispatchEvent(new CustomEvent('show-header'));
            document.body.style.overflow = '';
        };
    }, [selectedFilm]);

    const [interactionError, setInteractionError] = useState<string | null>(null);
    const errorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const handleInteraction = async (filmId: number, type: InteractionType) => {
        const currentType = nodeInteractions[filmId];
        const newType = currentType === type ? null : type;

        // Aggiornamento ottimistico: lo stato cambia subito, senza ricaricare la sfera
        setInteractionError(null);
        setNodeInteractions(prev => ({
            ...prev,
            [filmId]: newType || undefined
        }));

        try {
            await upsertMovieInteraction(filmId, newType);
        } catch (err) {
            console.error("Failed to update interaction", err);
            // Rollback allo stato precedente + messaggio visibile
            setNodeInteractions(prev => ({
                ...prev,
                [filmId]: currentType
            }));
            setInteractionError("Non è stato possibile salvare la tua scelta. Riprova.");
            if (errorTimer.current) clearTimeout(errorTimer.current);
            errorTimer.current = setTimeout(() => setInteractionError(null), 4000);
        }
    };

    useEffect(() => () => { if (errorTimer.current) clearTimeout(errorTimer.current); }, []);

    // Initialize the Three.js Engine Hook
    useSphereEngine({
        files,
        edges,
        activeShell,
        setActiveShell,
        setSelectedFilm,
        setSelectedEdges,
        setPanelMinimized,
        setIsAnimating,
        labelRefs,
        titleRefs
    });

    return (
        <div id="sphere-canvas-container" className="main-sphere-wrapper" style={{ overflow: 'clip', height: '100%', width: '100%', position: 'absolute', top: 0, left: 0, background: 'radial-gradient(ellipse 80% 70% at 50% 50%, #faf7f2 0%, #f0ebe0 30%, #e4ddd0 55%, #d8cfc0 75%, #ccc2b0 100%)' }}>
            <canvas id="c" style={{ position: 'absolute', inset: 0, zIndex: 0 }} />

            {/* 2D Labels Layer */}
            <div
                id="labels"
                className={hideLabels ? 'labels-hidden' : undefined}
                aria-hidden={hideLabels || undefined}
                style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 5 }}
            >
                {files.map((f, i) => (
                    <div
                        key={f.id}
                        ref={(el) => { labelRefs.current[i] = el; }}
                        className={`node-label label-${['pillar', 'primary', 'secondary'][f.shell]}`}
                    >
                        <div
                            className="label-title"
                            id={`lt-${i}`}
                            ref={(el) => { titleRefs.current[i] = el; }}
                        >
                            {f.title}
                        </div>
                    </div>
                ))}
            </div>

            {/* Guscio vuoto: messaggio in sovrimpressione */}
            {!selectedFilm && !hideLabels && shellCounts[activeShell] === 0 && (
                <div className="shell-empty-overlay" role="status">
                    <div className="se-eyebrow">{EMPTY_SHELL_MESSAGES[activeShell].title}</div>
                    <div className="se-text">{EMPTY_SHELL_MESSAGES[activeShell].text}</div>
                </div>
            )}

            {/* UI Overlays (Header, Breadcrumb, Nav Buttons) */}
            <SphereUIOverlays 
                activeShell={activeShell}
                setActiveShell={setActiveShell}
                isAnimating={isAnimating}
            />

            {/* Movie Detail Panel */}
            {lastFilm && (
                <MovieDetailPanel 
                    selectedFilm={selectedFilm}
                    lastFilm={lastFilm}
                    panelMinimized={panelMinimized}
                    nodeInteractions={nodeInteractions}
                    userSubscriptions={userSubscriptions}
                    selectedEdges={selectedEdges}
                    setPanelMinimized={setPanelMinimized}
                    setSelectedFilm={setSelectedFilm}
                    handleInteraction={handleInteraction}
                    interactionError={interactionError}
                />
            )}
        </div>
    );
}
