'use client';

import React, { useEffect, useState } from 'react';
import { Film, Search, X } from 'lucide-react';
import { searchFilms, type EdgeFilm } from '@/app/actions/editorial_edges';

/**
 * FILM CITATI NELL'ARTICOLO
 * -------------------------
 * Ricerca nel catalogo e elenco ordinato dei film di cui parla l'articolo
 * (tabella article_films). Nella pagina dell'articolo diventano link alla sfera;
 * nella scheda del film compare "Ne abbiamo parlato".
 */
export default function ArticleFilmsPicker({ value, onChange }: {
    value: EdgeFilm[];
    onChange: (films: EdgeFilm[]) => void;
}) {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<EdgeFilm[]>([]);

    useEffect(() => {
        const q = query.trim();
        const t = setTimeout(async () => {
            if (q.length < 2) { setResults([]); return; }
            const res = await searchFilms(q);
            setResults((res.data || []).filter(f => !value.some(v => v.id === f.id)));
        }, 250);
        return () => clearTimeout(t);
    }, [query, value]);

    const add = (f: EdgeFilm) => {
        onChange([...value, f]);
        setQuery('');
        setResults([]);
    };

    return (
        <div className="space-y-2">
            <label htmlFor="article-films-search" className="flex items-center gap-2 font-fragment text-[10px] uppercase tracking-widest opacity-40">
                <Film size={12} /> Film citati
            </label>
            {value.length > 0 && (
                <ul className="space-y-1.5">
                    {value.map(f => (
                        <li key={f.id} className="flex items-center justify-between gap-2 bg-white border border-black/5 rounded-lg px-3 py-2 text-[13px]">
                            <span className="min-w-0 break-words">{f.title}{f.year ? <span className="opacity-40"> · {f.year}</span> : null}</span>
                            <button
                                type="button"
                                onClick={() => onChange(value.filter(v => v.id !== f.id))}
                                className="p-1 rounded-full hover:bg-black/5 shrink-0"
                                aria-label={`Togli ${f.title} dai film citati`}
                            >
                                <X size={14} />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-black/30" aria-hidden />
                <input
                    id="article-films-search"
                    type="search"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Cerca un film del catalogo"
                    autoComplete="off"
                    className="w-full bg-white border border-black/5 rounded-lg pl-9 pr-3 py-2 text-[13px] outline-none"
                />
                {results.length > 0 && (
                    <ul className="absolute z-20 mt-1 w-full max-h-60 overflow-y-auto rounded-lg bg-white ring-1 ring-black/10 shadow-lg" role="listbox" aria-label="Film trovati">
                        {results.map(f => (
                            <li key={f.id} role="option" aria-selected={false}>
                                <button type="button" onClick={() => add(f)} className="w-full text-left px-3 py-2 text-[13px] hover:bg-black/5">
                                    {f.title}<span className="opacity-40">{f.year ? ` · ${f.year}` : ''}{f.director ? ` · ${f.director}` : ''}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            <p className="text-[10px] font-fragment opacity-40 leading-relaxed">
                Nella pagina dell&apos;articolo si aprono nella sfera; nella scheda del film compare &quot;Ne abbiamo parlato&quot;.
            </p>
        </div>
    );
}
