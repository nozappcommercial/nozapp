"use client";
import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { FilmNode } from '@/types/graph';

const SHELL_SINGULAR = ['Pilastro', 'Affinità', 'Scoperta'];

/**
 * CARD IN BASSO DELLA SFERA
 * -------------------------
 * Il film su cui si trova la sfera (selezionato, altrimenti "Sei qui"): locandina,
 * guscio, titolo e prossima tappa. Il tocco sulla card apre la scheda completa;
 * il bottone tondo passa alla prossima tappa.
 * Al cambio di film: uscita 140ms (opacità 0, +14px), poi entrata 280ms col nuovo contenuto.
 */
export default function SphereCard({
    film,
    isHere,
    next,
    onOpen,
    onNext,
    hidden,
}: {
    film: FilmNode;
    isHere: boolean;
    next: FilmNode | null;
    onOpen: () => void;
    onNext: () => void;
    hidden: boolean;
}) {
    // Durante l'uscita resta il film vecchio; dopo 140ms entra quello nuovo
    const [shown, setShown] = useState({ film, next, isHere });
    const changing = film.id !== shown.film.id;
    useEffect(() => {
        if (!changing) return;
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const t = window.setTimeout(() => setShown({ film, next, isHere }), reduce ? 0 : 140);
        return () => window.clearTimeout(t);
    }, [changing, film, next, isHere]);
    const view = changing ? shown : { film, next, isHere };
    const shownFilm = view.film, shownNext = view.next, shownHere = view.isHere;
    const eyebrow = [SHELL_SINGULAR[shownFilm.shell], shownHere ? 'Sei qui' : null].filter(Boolean).join(' · ');

    return (
        <div className={`sv2-card ${hidden ? 'is-hidden' : ''}`} inert={hidden || undefined}>
            <button
                type="button"
                key={changing ? 'out' : shownFilm.id}
                className={`sv2-card-body pressable-card ${changing ? 'is-out' : 'is-in'}`}
                onClick={onOpen}
                aria-label={`${shownFilm.title}${shownHere ? ', sei qui' : ''}. Apri la scheda del film`}
            >
                <span className={`sv2-card-poster s${shownFilm.shell}`} aria-hidden="true">
                    {shownFilm.poster_url
                        // eslint-disable-next-line @next/next/no-img-element -- locandine da domini esterni già filtrati
                        ? <img src={shownFilm.poster_url} alt="" />
                        : <span style={{ background: `linear-gradient(160deg, ${(shownFilm.poster ?? ['#ccc', '#aaa']).join(', ')})` }} />}
                </span>
                <span className="sv2-card-text">
                    <span className={`sv2-card-eyebrow s${shownFilm.shell}`}>{eyebrow}</span>
                    <span className="sv2-card-title">{shownFilm.title}</span>
                    {shownNext && <span className="sv2-card-next">Prossima: {shownNext.title}</span>}
                </span>
            </button>
            {shownNext && (
                <button
                    type="button"
                    className="sv2-card-go pressable-icon"
                    onClick={onNext}
                    aria-label={`Vai alla prossima tappa: ${shownNext.title}`}
                >
                    <ArrowRight size={20} strokeWidth={1.8} aria-hidden />
                </button>
            )}
        </div>
    );
}
