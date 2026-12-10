'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import Image from 'next/image';
import { Loader2, Search } from 'lucide-react';
import { searchTmdbMovies, type TmdbSearchHit } from '@/app/actions/cinema';
import { getErrorMessage } from '@/lib/utils';

const DEBOUNCE_MS = 350;

/**
 * Ricerca di un film su TMDB per il modulo admin "Aggiungi film".
 * Scrive → dopo 350 ms cerca (in italiano) → l'elenco mostra locandina, titolo e anno.
 * Le risposte arrivate fuori ordine vengono scartate.
 */
export default function TmdbMoviePicker({ onPick, disabled }: { onPick: (hit: TmdbSearchHit) => void; disabled?: boolean }) {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<TmdbSearchHit[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const requestId = useRef(0);
    const listId = useId();

    useEffect(() => {
        const q = query.trim();
        if (q.length < 2) {
            requestId.current++;
            setResults([]);
            setLoading(false);
            setError(null);
            return;
        }
        const id = ++requestId.current;
        setLoading(true);
        const timer = setTimeout(async () => {
            try {
                const hits = await searchTmdbMovies(q);
                if (id !== requestId.current) return;
                setResults(hits);
                setActive(0);
                setError(null);
                setOpen(true);
            } catch (e) {
                if (id !== requestId.current) return;
                setError(getErrorMessage(e) || 'Ricerca non riuscita');
                setResults([]);
            } finally {
                if (id === requestId.current) setLoading(false);
            }
        }, DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [query]);

    const pick = (hit: TmdbSearchHit) => {
        onPick(hit);
        setOpen(false);
        setQuery('');
        setResults([]);
    };

    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (!open || results.length === 0) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, results.length - 1)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
        else if (e.key === 'Enter') { e.preventDefault(); pick(results[active]); }
        else if (e.key === 'Escape') setOpen(false);
    };

    const showList = open && query.trim().length >= 2 && !loading && !error;

    return (
        <div className="relative">
            <label htmlFor="tmdb-search" className="flex items-center gap-2 font-fragment text-[10px] uppercase tracking-widest opacity-40 mb-2">
                <Search size={12} /> Cerca su TMDB
            </label>
            <div className="relative">
                <input
                    id="tmdb-search"
                    type="search"
                    role="combobox"
                    aria-expanded={showList}
                    aria-controls={listId}
                    aria-autocomplete="list"
                    autoComplete="off"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    onFocus={() => results.length > 0 && setOpen(true)}
                    onKeyDown={onKeyDown}
                    disabled={disabled}
                    placeholder="Titolo del film, es. Past Lives"
                    className="w-full pl-4 pr-10 py-3 bg-white rounded-2xl border border-black/10 outline-none focus:border-[var(--gold)]/50 font-fragment text-sm"
                />
                {loading && <Loader2 size={16} className="absolute right-4 top-1/2 -translate-y-1/2 animate-spin opacity-40" aria-label="Ricerca in corso" />}
            </div>
            <p className="mt-2 text-[11px] opacity-40 leading-snug">
                Scegliendo un film si compilano titolo, regista, anno e locandina, e la sua pagina mostra la scheda TMDB esatta. Puoi sempre modificare i campi a mano.
            </p>
            {error && <p className="mt-2 text-xs text-rose-600" role="alert">{error}</p>}

            {showList && (
                <ul
                    id={listId}
                    role="listbox"
                    className="absolute z-20 left-0 right-0 mt-2 max-h-[22rem] overflow-y-auto bg-white rounded-2xl ring-1 ring-black/10 shadow-2xl shadow-black/10 py-2"
                >
                    {results.length === 0 ? (
                        <li className="px-4 py-3 text-sm opacity-50">Nessun film trovato.</li>
                    ) : (
                        results.map((hit, i) => (
                            <li key={hit.tmdbId} role="option" aria-selected={i === active}>
                                <button
                                    type="button"
                                    onMouseEnter={() => setActive(i)}
                                    // mousedown: sceglie prima che il campo perda il focus
                                    onMouseDown={e => { e.preventDefault(); pick(hit); }}
                                    className={`w-full flex items-center gap-3 px-3 py-2 text-left ${i === active ? 'bg-black/5' : ''}`}
                                >
                                    <span className="relative w-9 h-[54px] shrink-0 overflow-hidden rounded bg-black/5">
                                        {hit.thumbUrl && <Image src={hit.thumbUrl} alt="" fill sizes="36px" className="object-cover" />}
                                    </span>
                                    <span className="min-w-0">
                                        <span className="block text-base leading-tight truncate">{hit.title}</span>
                                        <span className="block text-[11px] font-fragment opacity-50 truncate">
                                            {[hit.year, hit.originalTitle].filter(Boolean).join(' · ') || 'Anno sconosciuto'}
                                        </span>
                                    </span>
                                </button>
                            </li>
                        ))
                    )}
                </ul>
            )}
        </div>
    );
}
