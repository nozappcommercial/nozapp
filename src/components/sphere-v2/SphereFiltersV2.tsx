"use client";
import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { EDGE_TYPES } from './constants';

interface SphereFiltersV2Props {
    edgeTypes: Set<string>;
    onToggleType: (type: string) => void;
    query: string;
    onQueryChange: (q: string) => void;
    matchCount: number | null;
    reducedMotion: boolean;
}

/**
 * Filtri della sfera v2: tipi di collegamento (fanno anche da legenda) e ricerca.
 * Cambiare un filtro non ricrea la sfera: i nodi si spostano o si attenuano.
 */
export default function SphereFiltersV2({ edgeTypes, onToggleType, query, onQueryChange, matchCount, reducedMotion }: SphereFiltersV2Props) {
    return (
        <motion.div
            className="sv2-filters"
            role="group"
            aria-label="Filtri della sfera"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reducedMotion ? 0.15 : 0.5, delay: reducedMotion ? 0 : 0.6, ease: [0.2, 0, 0.2, 1] }}
        >
            <div className="sv2-chips">
                {EDGE_TYPES.map(t => {
                    const on = edgeTypes.has(t.type);
                    return (
                        <button
                            key={t.type}
                            type="button"
                            className={`sv2-chip ${on ? 'is-on' : ''}`}
                            aria-pressed={on}
                            title={on ? `Nascondi i collegamenti di tipo ${t.label.toLowerCase()}` : `Mostra i collegamenti di tipo ${t.label.toLowerCase()}`}
                            onClick={() => onToggleType(t.type)}
                            style={{ ['--chip-color' as string]: t.color }}
                        >
                            <span className="sv2-chip-line" aria-hidden="true" />
                            {t.label}
                        </button>
                    );
                })}
            </div>
            <div className="sv2-search">
                <label htmlFor="sv2-search-input" className="sv2-visually-hidden">Cerca nella sfera</label>
                <input
                    id="sv2-search-input"
                    type="search"
                    placeholder="Cerca film, regista o tema"
                    value={query}
                    onChange={e => onQueryChange(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Escape' && query) { e.stopPropagation(); onQueryChange(''); } }}
                    autoComplete="off"
                    spellCheck={false}
                />
                <AnimatePresence>
                    {matchCount !== null && (
                        <motion.span
                            className="sv2-search-count"
                            key="count"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.15 }}
                        >
                            {matchCount}
                        </motion.span>
                    )}
                </AnimatePresence>
            </div>
        </motion.div>
    );
}
