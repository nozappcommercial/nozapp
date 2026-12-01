"use client";
import React, { useCallback, useRef } from 'react';
import { type LovedFilm } from '@/lib/actions/profile_actions';

/**
 * FILM CHE AMI — CAROSELLO DI BIGLIETTI
 * -------------------------------------
 * Film segnati con "Mi piace" (esclusi i pilastri). Scorrimento orizzontale con
 * scroll snap (touch e trackpad) e trascinamento col mouse. Nascosto se vuoto.
 */

interface ProfileLovedFilmsProps {
    films: LovedFilm[];
}

export default function ProfileLovedFilms({ films }: ProfileLovedFilmsProps) {
    const carouselRef = useRef<HTMLUListElement>(null);
    const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);

    const onMouseDown = useCallback((e: React.MouseEvent) => {
        const el = carouselRef.current;
        if (!el) return;
        drag.current = { x: e.pageX, left: el.scrollLeft, moved: false };
    }, []);
    const onMouseMove = useCallback((e: React.MouseEvent) => {
        const el = carouselRef.current;
        if (!drag.current || !el) return;
        const dx = e.pageX - drag.current.x;
        if (Math.abs(dx) > 3) drag.current.moved = true;
        el.scrollLeft = drag.current.left - dx;
    }, []);
    const onMouseUp = useCallback(() => { drag.current = null; }, []);

    // Il return è dopo gli hook, che vanno chiamati sempre nello stesso ordine
    if (films.length === 0) return null;

    return (
        <section className="pf-section" aria-labelledby="pf-loved-title">
            <h3 id="pf-loved-title" className="pf-section-title">Film che ami</h3>
            <p className="pf-section-hint">I film a cui hai messo “Mi piace” nella sfera.</p>
            <div className="pf-loved-wrap">
                <ul
                    ref={carouselRef}
                    className="pf-loved"
                    onMouseDown={onMouseDown}
                    onMouseMove={onMouseMove}
                    onMouseUp={onMouseUp}
                    onMouseLeave={onMouseUp}
                >
                    {films.map(film => (
                        <li key={film.id} className="pf-ticket">
                            <div
                                className="pf-ticket-poster"
                                aria-hidden="true"
                                style={{
                                    background: film.poster_url
                                        ? `url(${film.poster_url}) center/cover`
                                        : 'linear-gradient(155deg, #1a0a2a 0%, #3a1055 100%)'
                                }}
                            />
                            <div className="pf-ticket-tear" aria-hidden="true"><span /></div>
                            <div className="pf-ticket-body">
                                <div className="pf-ticket-title">{film.title}</div>
                                <div className="pf-ticket-meta">{film.director}{film.year ? ` · ${film.year}` : ''}</div>
                            </div>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}
