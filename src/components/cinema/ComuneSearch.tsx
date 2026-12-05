'use client';

import React, { useId, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { ITALIAN_CITIES } from '@/lib/cinema/cities';
import { COMUNI_URL, comuneFromRow, comuneLabel, searchComuni, type Comune, type ComuneRow } from '@/lib/cinema/comuni';

/** Capoluoghi (già nel bundle): suggerimenti immediati finché l'elenco completo non è arrivato */
const CAPOLUOGHI: Comune[] = ITALIAN_CITIES.map(c => ({ name: c.name, province: '', lat: c.lat, lng: c.lng }));

let comuniPromise: Promise<Comune[]> | null = null;
/** Elenco completo dei comuni, scaricato una volta sola e solo quando serve */
function loadComuni(): Promise<Comune[]> {
    if (!comuniPromise) {
        comuniPromise = fetch(COMUNI_URL)
            .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
            .then((d: { comuni: ComuneRow[] }) => d.comuni.map(comuneFromRow))
            .catch(() => { comuniPromise = null; return CAPOLUOGHI; });
    }
    return comuniPromise;
}

/**
 * Casella "Cerca un comune" con suggerimenti (combobox ARIA): frecce per scegliere,
 * Invio per confermare, Esc per chiudere. La ricerca avviene nel browser.
 */
export default function ComuneSearch({ onChoose }: { onChoose: (c: Comune) => void }) {
    const id = useId();
    const listId = `${id}-list`;
    const [query, setQuery] = useState('');
    const [comuni, setComuni] = useState<Comune[]>(CAPOLUOGHI);
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);

    const results = useMemo(() => searchComuni(comuni, query, 8), [comuni, query]);

    const ensureLoaded = () => { void loadComuni().then(setComuni); };

    const choose = (c: Comune) => {
        setQuery(comuneLabel(c));
        setOpen(false);
        onChoose(c);
    };

    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive(a => Math.min(a + 1, Math.max(results.length - 1, 0))); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
        else if (e.key === 'Enter') { if (open && results[active]) { e.preventDefault(); choose(results[active]); } }
        else if (e.key === 'Escape') { setOpen(false); }
    };

    const expanded = open && results.length > 0;

    return (
        <div className="relative w-full md:w-80">
            <Search size={16} strokeWidth={1.5} className="absolute left-4 top-1/2 -translate-y-1/2 opacity-40 pointer-events-none" aria-hidden />
            <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-label="Cerca un comune"
                aria-autocomplete="list"
                aria-expanded={expanded}
                aria-controls={listId}
                aria-activedescendant={expanded ? `${id}-opt-${active}` : undefined}
                value={query}
                placeholder="Cerca un comune…"
                autoComplete="off"
                spellCheck={false}
                onFocus={() => { ensureLoaded(); setOpen(true); }}
                onChange={e => { setQuery(e.target.value); setActive(0); setOpen(true); ensureLoaded(); }}
                onKeyDown={onKeyDown}
                onBlur={() => setTimeout(() => setOpen(false), 120)}
                className="w-full min-h-[48px] rounded-full border border-black/15 bg-white/80 pl-11 pr-5 font-cormorant text-lg normal-case tracking-normal"
            />
            <ul
                id={listId}
                role="listbox"
                aria-label="Comuni trovati"
                hidden={!expanded}
                className="absolute z-20 mt-2 w-full max-h-80 overflow-y-auto rounded-2xl bg-white ring-1 ring-black/10 shadow-[0_12px_40px_rgba(0,0,0,0.12)] py-1"
            >
                {results.map((c, i) => (
                    <li
                        key={`${c.name}-${c.province}-${c.lat}`}
                        id={`${id}-opt-${i}`}
                        role="option"
                        aria-selected={i === active}
                        // mousedown: sceglie prima che il blur chiuda l'elenco
                        onMouseDown={e => { e.preventDefault(); choose(c); }}
                        onMouseEnter={() => setActive(i)}
                        className={`px-5 py-2.5 cursor-pointer font-cormorant text-lg normal-case tracking-normal ${i === active ? 'bg-black/5' : ''}`}
                    >
                        {c.name}
                        {c.province && <span className="ml-2 font-fragment text-[10px] tracking-widest opacity-50">{c.province}</span>}
                    </li>
                ))}
            </ul>
        </div>
    );
}
