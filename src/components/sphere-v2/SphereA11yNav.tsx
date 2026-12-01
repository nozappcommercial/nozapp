"use client";
import React, { forwardRef } from 'react';
import type { FilmNode } from '../SemanticSphere';
import { SHELL_NAMES } from './constants';

interface SphereA11yNavProps {
    films: FilmNode[];
    /** Indici dei nodi raggiungibili adesso (guscio attivo, collegati, risultati) */
    options: number[];
    focusIndex: number | null;
    selectedIndex: number | null;
    activeShell: number;
    degree: number[];
    onFocusIndex: (i: number | null) => void;
    onSelect: (i: number | null) => void;
    onShellStep: (delta: number) => void;
    /** Nodo nella direzione indicata a schermo (dal motore) */
    findInDirection: (from: number, dx: number, dy: number) => number | null;
}

/**
 * Navigazione da tastiera e screen reader della sfera v2.
 * Un'unica fermata di Tab (listbox con aria-activedescendant): le frecce spostano il
 * focus sul nodo più vicino nella direzione premuta, Invio apre la scheda, Esc la
 * chiude, PagSu/PagGiù cambiano guscio. L'elenco è nascosto alla vista ma non agli
 * screen reader; il nodo attivo è evidenziato nella sfera da un anello e un'etichetta.
 */
const SphereA11yNav = forwardRef<HTMLDivElement, SphereA11yNavProps>(function SphereA11yNav(
    { films, options, focusIndex, selectedIndex, activeShell, degree, onFocusIndex, onSelect, onShellStep, findInDirection },
    ref
) {
    const optionId = (i: number) => `sv2-node-${films[i]?.id ?? i}`;

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (options.length === 0) {
            if (e.key === 'PageDown' || e.key === '+') { e.preventDefault(); onShellStep(1); }
            if (e.key === 'PageUp' || e.key === '-') { e.preventDefault(); onShellStep(-1); }
            return;
        }
        const current = focusIndex ?? options[0];
        const pos = options.indexOf(current);
        const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        if (dirs[e.key]) {
            e.preventDefault();
            const [dx, dy] = dirs[e.key];
            const next = findInDirection(current, dx, dy);
            if (next !== null && options.includes(next)) onFocusIndex(next);
            else {
                // Nessun nodo in quella direzione: si scorre l'elenco
                const step = dx + dy > 0 ? 1 : -1;
                onFocusIndex(options[(Math.max(pos, 0) + step + options.length) % options.length]);
            }
            return;
        }
        switch (e.key) {
            case 'Home': e.preventDefault(); onFocusIndex(options[0]); break;
            case 'End': e.preventDefault(); onFocusIndex(options[options.length - 1]); break;
            case 'Enter':
            case ' ':
                e.preventDefault();
                onSelect(current === selectedIndex ? null : current);
                break;
            case 'Escape':
                if (selectedIndex !== null) { e.preventDefault(); onSelect(null); }
                break;
            case 'PageDown': case '+': e.preventDefault(); onShellStep(1); break;
            case 'PageUp': case '-': e.preventDefault(); onShellStep(-1); break;
        }
    };

    return (
        <div
            ref={ref}
            className="sv2-a11y"
            role="listbox"
            tabIndex={0}
            aria-label={`Film della sfera semantica, guscio ${SHELL_NAMES[activeShell]}. Frecce per muoversi, Invio per aprire la scheda, Pagina su e giù per cambiare guscio.`}
            aria-activedescendant={focusIndex !== null ? optionId(focusIndex) : undefined}
            onFocus={(e) => {
                if (e.target !== e.currentTarget) return;
                if (focusIndex === null && options.length) onFocusIndex(selectedIndex !== null && options.includes(selectedIndex) ? selectedIndex : options[0]);
            }}
            onBlur={(e) => { if (e.target === e.currentTarget) onFocusIndex(null); }}
            onKeyDown={onKeyDown}
        >
            {options.map(i => {
                const f = films[i];
                const extra = f.interaction === 'liked' ? ', ti piace' : f.interaction === 'seen' ? ', visto' : f.interaction === 'ignored' ? ', ignorato' : '';
                return (
                    <div
                        key={f.id}
                        id={optionId(i)}
                        role="option"
                        aria-selected={i === selectedIndex}
                        onClick={() => onSelect(i)}
                    >
                        {`${f.title}${f.year ? ` (${f.year})` : ''}, ${f.dir}. ${SHELL_NAMES[f.shell] ?? ''}, ${degree[i] ?? 0} collegamenti${extra}`}
                    </div>
                );
            })}
        </div>
    );
});

export default SphereA11yNav;
