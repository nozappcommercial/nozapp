'use client';

import React, { useEffect, useState } from 'react';
import { getWatchlist, setWatchlist, type WatchlistItem } from '@/app/actions/watchlist';
import PushAlertsToggle from './PushAlertsToggle';

/**
 * LISTA "DA VEDERE" NEL PROFILO
 * Film segnati "Da vedere" nella scheda della sfera, con la disponibilità di oggi:
 * incluso in un abbonamento dell'utente, al cinema, o non ancora.
 */
export default function ProfileWatchlist() {
    const [items, setItems] = useState<WatchlistItem[] | null>(null);
    const [missing, setMissing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        getWatchlist()
            .then(r => { if (!cancelled) { setItems(r.items); setMissing(r.missing); } })
            .catch(() => { if (!cancelled) { setItems([]); setError('Non è stato possibile caricare la lista.'); } });
        return () => { cancelled = true; };
    }, []);

    const remove = async (filmId: number) => {
        const before = items;
        setItems(prev => prev?.filter(i => i.film.id !== filmId) ?? prev);
        const res = await setWatchlist(filmId, false).catch(() => ({ success: false }));
        if (!res.success) { setItems(before); setError('Non è stato possibile togliere il film. Riprova.'); }
    };

    return (
        <section className="pf-section" aria-labelledby="pf-watch-title">
            <h3 id="pf-watch-title" className="pf-section-title">Da vedere</h3>
            <p className="pf-section-hint">I film che hai segnato &ldquo;Da vedere&rdquo; nella sfera. Ti diciamo quando arrivano su un tuo abbonamento o al cinema.</p>

            <PushAlertsToggle />

            {error && <p className="pf-empty" role="alert">{error}</p>}
            {missing ? (
                <p className="pf-empty">La lista &ldquo;Da vedere&rdquo; non è ancora attiva.</p>
            ) : items === null ? (
                <p className="pf-empty" role="status">Caricamento…</p>
            ) : items.length === 0 ? (
                <p className="pf-empty">Nessun film in lista. Apri un film nella sfera e premi &ldquo;Da vedere&rdquo;.</p>
            ) : (
                <ul className="pf-watch-list">
                    {items.map(({ film, availability }) => (
                        <li key={film.id} className="pf-watch-item">
                            {film.poster_url
                                // eslint-disable-next-line @next/next/no-img-element
                                ? <img src={film.poster_url} alt="" className="pf-watch-poster" loading="lazy" />
                                : <span className="pf-watch-poster" aria-hidden="true" />}
                            <div className="pf-watch-text">
                                <a href={`/sphere?film=${film.id}`} className="pf-watch-title">{film.title}</a>
                                <span className="pf-watch-meta">{[film.director, film.year].filter(Boolean).join(' · ')}</span>
                                <span className="pf-watch-status">
                                    {availability.streaming && <span className="pf-badge is-ok">Su {availability.streaming}</span>}
                                    {availability.cinema && <span className="pf-badge is-ok">Al cinema</span>}
                                    {!availability.streaming && !availability.cinema && <span className="pf-badge">Non ancora disponibile</span>}
                                </span>
                            </div>
                            <button type="button" className="pf-watch-remove" onClick={() => remove(film.id)} aria-label={`Togli ${film.title} dalla lista`}>×</button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
