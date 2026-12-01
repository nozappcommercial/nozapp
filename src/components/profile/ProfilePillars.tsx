"use client";
import React, { useState } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import { reorderPillars, type PillarFilm } from '@/lib/actions/profile_actions';

/**
 * PILASTRI DEL PROFILO
 * --------------------
 * Lista ordinata dei pilastri: il primo è il vertice, al centro della sfera.
 * - Trascinamento dalla maniglia (mouse e touch) con Reorder di Motion.
 * - Pulsanti ↑ ↓ per tastiera e screen reader.
 * Ogni riordino aggiorna subito la lista (ottimistico) e salva in background;
 * l'esito del salvataggio è mostrato dal pannello tramite onSave.
 */

interface ProfilePillarsProps {
    pillars: PillarFilm[];
    onReorder: (pillars: PillarFilm[]) => void;
    onSave: (task: Promise<unknown>, label?: string) => void;
}

const sameOrder = (a: PillarFilm[], b: PillarFilm[]) => a.length === b.length && a.every((p, i) => p.id === b[i].id);

export default function ProfilePillars({ pillars: initial, onReorder, onSave }: ProfilePillarsProps) {
    const [pillars, setPillars] = useState(initial);
    const [saved, setSaved] = useState(initial);
    const [announce, setAnnounce] = useState('');

    // Riallinea se i dati arrivano di nuovo dal server (stato derivato, non effect)
    const [source, setSource] = useState(initial);
    if (initial !== source) {
        setSource(initial);
        if (!sameOrder(initial, pillars)) setPillars(initial);
        setSaved(initial);
    }

    const commit = (next: PillarFilm[]) => {
        if (sameOrder(next, saved)) return;
        setSaved(next);
        onReorder(next);
        onSave(reorderPillars(next.map(p => p.id)), 'Ordine dei pilastri salvato');
    };

    const move = (index: number, delta: number) => {
        const target = index + delta;
        if (target < 0 || target >= pillars.length) return;
        const next = [...pillars];
        [next[index], next[target]] = [next[target], next[index]];
        setPillars(next);
        commit(next);
        setAnnounce(`${next[target].title}: posizione ${target + 1} di ${next.length}.`);
        // Il focus segue il pulsante dello stesso film nella nuova posizione
        requestAnimationFrame(() => {
            const sel = `[data-pillar="${next[target].id}"] [data-move="${delta < 0 ? 'up' : 'down'}"]`;
            const btn = document.querySelector<HTMLButtonElement>(sel);
            (btn && !btn.disabled ? btn : document.querySelector<HTMLButtonElement>(`[data-pillar="${next[target].id}"] button:not(:disabled)`))?.focus();
        });
    };

    if (pillars.length === 0) {
        return <p className="pf-empty">Non hai ancora scelto i tuoi pilastri. Puoi farlo rifacendo l’onboarding dalla scheda Account.</p>;
    }

    return (
        <section className="pf-section" aria-labelledby="pf-pillars-title">
            <h3 id="pf-pillars-title" className="pf-section-title">I tuoi pilastri</h3>
            <p className="pf-section-hint">
                L’ordine conta: il primo è il <strong>vertice</strong>, al centro della tua sfera. Trascina dalla maniglia o usa le frecce.
            </p>
            <Reorder.Group
                axis="y"
                values={pillars}
                onReorder={setPillars}
                className="pf-pillars"
                as="ol"
            >
                {pillars.map((film, i) => (
                    <PillarRow
                        key={film.id}
                        film={film}
                        index={i}
                        total={pillars.length}
                        onMove={move}
                        onDragEnd={() => commit(pillars)}
                    />
                ))}
            </Reorder.Group>
            <div className="pf-visually-hidden" aria-live="polite">{announce}</div>
        </section>
    );
}

function PillarRow({ film, index, total, onMove, onDragEnd }: {
    film: PillarFilm;
    index: number;
    total: number;
    onMove: (index: number, delta: number) => void;
    onDragEnd: () => void;
}) {
    const controls = useDragControls();
    const isVertex = index === 0;
    return (
        <Reorder.Item
            value={film}
            dragListener={false}
            dragControls={controls}
            onDragEnd={onDragEnd}
            className={`pf-pillar ${isVertex ? 'is-vertex' : ''}`}
            data-pillar={film.id}
            whileDrag={{ scale: 1.02, boxShadow: '0 12px 30px rgba(22,10,12,0.16)' }}
        >
            <span className="pf-pillar-rank" aria-hidden="true">{index + 1}</span>
            <span className="pf-pillar-poster" aria-hidden="true">
                {film.poster_url
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={film.poster_url} alt="" loading="lazy" />
                    : <span className="pf-pillar-poster-fallback" />}
            </span>
            <span className="pf-pillar-text">
                {isVertex && <span className="pf-pillar-vertex">Vertice</span>}
                <span className="pf-pillar-title">{film.title}</span>
                <span className="pf-pillar-meta">{film.director}{film.year ? ` · ${film.year}` : ''}</span>
            </span>
            <span className="pf-pillar-actions">
                <button
                    type="button"
                    className="pf-icon-btn"
                    data-move="up"
                    aria-label={`Sposta ${film.title} più in alto`}
                    disabled={index === 0}
                    onClick={() => onMove(index, -1)}
                >↑</button>
                <button
                    type="button"
                    className="pf-icon-btn"
                    data-move="down"
                    aria-label={`Sposta ${film.title} più in basso`}
                    disabled={index === total - 1}
                    onClick={() => onMove(index, 1)}
                >↓</button>
                <span
                    className="pf-grip"
                    aria-hidden="true"
                    title="Trascina per riordinare"
                    onPointerDown={e => { e.preventDefault(); controls.start(e); }}
                >
                    <svg width="14" height="14" viewBox="0 0 14 14"><g fill="currentColor"><circle cx="4" cy="3" r="1.3" /><circle cx="10" cy="3" r="1.3" /><circle cx="4" cy="7" r="1.3" /><circle cx="10" cy="7" r="1.3" /><circle cx="4" cy="11" r="1.3" /><circle cx="10" cy="11" r="1.3" /></g></svg>
                </span>
            </span>
        </Reorder.Item>
    );
}
