"use client";
import React, { useRef } from 'react';
import { FilmNode, type SelectedEdge } from '../SemanticSphere';
import { InteractionType } from '@/app/actions/movies';
import { FeedbackActions, FilmTagsSection, StreamingSection } from './MovieDetailSections';

interface MovieDetailPanelProps {
    selectedFilm: FilmNode | null;
    lastFilm: FilmNode | null;
    panelMinimized: boolean;
    nodeInteractions: Record<number, InteractionType | undefined>;
    userSubscriptions: string[];
    selectedEdges: SelectedEdge[];
    setPanelMinimized: React.Dispatch<React.SetStateAction<boolean>>;
    setSelectedFilm: React.Dispatch<React.SetStateAction<FilmNode | null>>;
    handleInteraction: (filmId: number, type: InteractionType) => Promise<void>;
    interactionError?: string | null;
}

export default function MovieDetailPanel({
    selectedFilm,
    lastFilm,
    panelMinimized,
    nodeInteractions,
    userSubscriptions,
    selectedEdges,
    setPanelMinimized,
    setSelectedFilm,
    handleInteraction,
    interactionError = null
}: MovieDetailPanelProps) {
    const panelRef = useRef<HTMLDivElement>(null);
    const panelTouchStartX = useRef(0);
    const isSwiping = useRef(false);

    if (!lastFilm) return null;

    return (
        <div 
            id="panel" 
            ref={panelRef}
            className={[
                selectedFilm ? 'visible' : '',
                panelMinimized ? 'minimized' : '',
                ['panel-shell-pillar', 'panel-shell-primary', 'panel-shell-secondary'][lastFilm.shell],
                nodeInteractions[lastFilm.id] ? 'is-torn' : ''
            ].filter(Boolean).join(' ')}
            style={{ position: 'absolute' }}
            onTouchStart={(e) => {
                panelTouchStartX.current = e.touches[0].clientX;
                isSwiping.current = true;
                if (panelRef.current) {
                    panelRef.current.style.transition = 'none';
                }
            }}
            onTouchMove={(e) => {
                if (!isSwiping.current || !panelRef.current || panelMinimized) return;
                const currentX = e.touches[0].clientX;
                const deltaX = currentX - panelTouchStartX.current;
                
                // Limit vertical movement to avoid interference
                const rotate = deltaX * 0.05;
                panelRef.current.style.transform = `translate(-50%, -50%) translateX(${deltaX}px) rotate(${rotate}deg)`;
            }}
            onTouchEnd={(e) => {
                if (!isSwiping.current || !panelRef.current) return;
                isSwiping.current = false;
                const deltaX = e.changedTouches[0].clientX - panelTouchStartX.current;
                
                // Restore transition for smooth snap or exit
                panelRef.current.style.transition = 'transform 0.4s cubic-bezier(0.2, 0, 0.2, 1), opacity 0.4s ease';

                if (Math.abs(deltaX) > 100) {
                    // Trigger navigation based on direction
                    if (deltaX > 0) document.getElementById('btn-right')?.click();
                    else document.getElementById('btn-left')?.click();
                    
                    // Exit animation handled by state change, but clear inline transform
                    setTimeout(() => {
                        if (panelRef.current) panelRef.current.style.transform = '';
                    }, 50);
                } else {
                    // Snap back to center
                    panelRef.current.style.transform = '';
                }
            }}
        >
            {/* Full Card Poster Background */}
            <img id="panel-poster-full"
                src={lastFilm.poster_url || '/placeholder.jpg'}
                alt=""
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', zIndex: 0 }}
            />
            {/* Velo sul poster per la leggibilità del testo */}
            <div className="panel-poster-overlay" aria-hidden="true" />
            
            {/* Frosted Glass Content Overlay */}
            <div className="panel-glass-content">
                <div className="ticket-serial">№ {lastFilm.id.toString().slice(-6).toUpperCase()}</div>
                <div className="panel-top-row">
                    <h2 className="poster-film-title" id="poster-title">{lastFilm.title}</h2>
                    <button
                        type="button"
                        id="panel-minimize"
                        aria-label={panelMinimized ? 'Espandi scheda film' : 'Riduci scheda film'}
                        onClick={() => setPanelMinimized(prev => !prev)}
                    >{panelMinimized ? '↑' : '↓'}</button>
                    <button
                        type="button"
                        id="panel-close"
                        aria-label="Chiudi scheda film"
                        onClick={() => { setPanelMinimized(false); setSelectedFilm(null); window.dispatchEvent(new Event('closeSpherePanel')); }}
                    >×</button>
                </div>
                
                <div className="poster-film-meta" id="poster-meta">
                    <span className="p-meta-dir">{lastFilm.dir}</span>
                    <span className="p-meta-divider">|</span>
                    <span className="p-meta-year">{lastFilm.year}</span>
                </div>

                {/* Timbro decorativo nel flusso: non copre titolo né pulsanti */}
                <div className="ticket-stamp" aria-hidden="true">NoZapp Première</div>

                <div className="pg-body">
                    <FilmTagsSection tags={lastFilm.tags} />
                    <StreamingSection providers={lastFilm.streaming_providers} userSubscriptions={userSubscriptions} />

                    {selectedEdges.length > 0 && (
                        <>
                            <div className="p-section">Connessioni editoriali</div>
                            <div className="p-conns">
                                {selectedEdges.map((e) => (
                                    <div key={e.id} className="p-conn">
                                        <div className="p-conn-dot" style={{ background: ['var(--ember)', 'var(--gold)', 'var(--cold)'][e.film.shell] }}></div>
                                        <span>{e.film.title}</span>
                                        <span className="p-conn-type">· {e.type}</span>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                    
                    
                    {/* Actions (The Stub) - Aligned with notches */}
                    <div className="ticket-tear">
                        <div className="ticket-tear-line" />
                    </div>
                    <FeedbackActions
                        filmId={lastFilm.id}
                        active={nodeInteractions[lastFilm.id]}
                        onInteraction={handleInteraction}
                        error={interactionError}
                    />
                </div>
            </div>
        </div>
    );
}
