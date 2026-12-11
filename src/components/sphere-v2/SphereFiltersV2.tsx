"use client";
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Moon, SlidersHorizontal } from 'lucide-react';
import { EDGE_TYPES, SHELL_DOT, SHELL_NAMES } from './constants';

interface SphereFiltersV2Props {
    activeShell: number;
    onShellChange: (shell: number) => void;
    shellCounts: Record<number, number>;
    edgeTypes: Set<string>;
    onToggleType: (type: string) => void;
    query: string;
    onQueryChange: (q: string) => void;
    matchCount: number | null;
    reducedMotion: boolean;
    isMobile: boolean;
    /** Effetti di profondità (gusci di vetro e foschia) */
    depth: boolean;
    onToggleDepth: () => void;
    /** "Stasera cosa guardo" */
    tonightOpen: boolean;
    onOpenTonight: () => void;
}

/**
 * COMANDI DELLA SFERA (v2)
 * ------------------------
 * Da chiusi sono un pulsante che mostra lo stato: pallino del colore del guscio attivo,
 * su desktop anche nome e numero di film, e un badge se c'è una ricerca o un tipo
 * di collegamento nascosto. Cliccata si allarga (layoutId di Motion) nella barra
 * completa: guscio, tipi di collegamento (fanno anche da legenda) e ricerca.
 * - Mobile: chiusa sta sulla riga della navigazione globale, a destra (la nav si
 *   sposta un po' a sinistra, classe sv2-dock-active sul body); aperta prende il
 *   posto della nav, che viene nascosta.
 * - Si richiude con ×, Esc o toccando fuori; resta aperta mentre c'è una ricerca o
 *   il campo è attivo. Tasto "/" = apre con il cursore nella ricerca.
 * - Su mobile, scelto un guscio, si richiude da sola dopo un attimo.
 */
export default function SphereFiltersV2({
    activeShell, onShellChange, shellCounts, edgeTypes, onToggleType,
    query, onQueryChange, matchCount, reducedMotion, isMobile, depth, onToggleDepth,
    tonightOpen, onOpenTonight,
}: SphereFiltersV2Props) {
    const [open, setOpen] = useState(false);
    // Su mobile i comandi sono fissi sullo schermo: visibili solo con la sfera in vista
    const [sphereInView, setSphereInView] = useState(true);
    const dockRef = useRef<HTMLDivElement>(null);
    const toggleRef = useRef<HTMLButtonElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const focusOnOpen = useRef<'shell' | 'search' | null>(null);
    const autoClose = useRef<ReturnType<typeof setTimeout> | null>(null);

    const searching = query.trim().length >= 2;
    const hiddenTypes = EDGE_TYPES.filter(t => !edgeTypes.has(t.type)).length;
    const modifiers = hiddenTypes + (searching ? 1 : 0);
    const shellName = SHELL_NAMES[activeShell] ?? '';
    const count = shellCounts[activeShell] ?? 0;

    const openDock = useCallback((focus: 'shell' | 'search') => {
        focusOnOpen.current = focus;
        setOpen(true);
    }, []);

    const close = useCallback((returnFocus: boolean) => {
        if (autoClose.current) clearTimeout(autoClose.current);
        setOpen(false);
        if (returnFocus) requestAnimationFrame(() => toggleRef.current?.focus());
    }, []);

    // All'apertura il focus va al guscio attivo (o alla ricerca con "/")
    useEffect(() => {
        if (!open) return;
        const target = focusOnOpen.current;
        focusOnOpen.current = null;
        const t = setTimeout(() => {
            if (target === 'search') inputRef.current?.focus();
            else if (target === 'shell') dockRef.current?.querySelector<HTMLButtonElement>('.sv2-shell.is-on')?.focus();
        }, reducedMotion ? 0 : 160);
        return () => clearTimeout(t);
    }, [open, reducedMotion]);

    // Tocco fuori, Esc e scorciatoia "/"
    useEffect(() => {
        const onPointerDown = (e: PointerEvent) => {
            if (!open || dockRef.current?.contains(e.target as Node)) return;
            if (searching || document.activeElement === inputRef.current) return;
            close(false);
        };
        const onKeyDown = (e: KeyboardEvent) => {
            const t = e.target as HTMLElement | null;
            const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
            if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
                e.preventDefault();
                if (open) inputRef.current?.focus(); else openDock('search');
            } else if (e.key === 'Escape' && open && dockRef.current?.contains(document.activeElement)) {
                e.preventDefault();
                close(true);
            }
        };
        window.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('keydown', onKeyDown);
        return () => {
            window.removeEventListener('pointerdown', onPointerDown);
            window.removeEventListener('keydown', onKeyDown);
        };
    }, [open, searching, close, openDock]);

    // Mobile: aperta prende il posto della navigazione globale
    useEffect(() => {
        if (!isMobile || !open) return;
        window.dispatchEvent(new CustomEvent('hide-header'));
        return () => { window.dispatchEvent(new CustomEvent('show-header')); };
    }, [isMobile, open]);

    // Mobile: con la sfera in vista la navigazione lascia spazio al pulsante dei comandi;
    // scorrendo alle altre sezioni il pulsante sparisce e la navigazione torna al centro
    useEffect(() => {
        const sphere = dockRef.current?.closest('.sv2');
        if (!sphere || !isMobile) return;
        const io = new IntersectionObserver(([entry]) => {
            const visible = entry.intersectionRatio >= 0.5;
            setSphereInView(visible);
            document.body.classList.toggle('sv2-dock-active', visible);
            if (!visible) setOpen(false);
        }, { threshold: [0, 0.5, 1] });
        io.observe(sphere);
        return () => { io.disconnect(); document.body.classList.remove('sv2-dock-active'); };
    }, [isMobile]);

    useEffect(() => () => { if (autoClose.current) clearTimeout(autoClose.current); }, []);

    const chooseShell = (level: number) => {
        onShellChange(level);
        if (isMobile && !searching) {
            if (autoClose.current) clearTimeout(autoClose.current);
            autoClose.current = setTimeout(() => close(false), 900);
        }
    };

    const morph = reducedMotion ? { duration: 0 } : { type: 'spring' as const, stiffness: 420, damping: 38 };
    const toggleLabel = `Comandi della sfera: guscio ${shellName}, ${count} film`
        + (searching ? ', ricerca attiva' : '')
        + (hiddenTypes ? `, ${hiddenTypes} ${hiddenTypes === 1 ? 'tipo di collegamento nascosto' : 'tipi di collegamento nascosti'}` : '');

    return (
        <div ref={dockRef} className={`sv2-dock ${open ? 'is-open' : 'is-closed'} ${isMobile && !sphereInView ? 'is-away' : ''}`}>
            <AnimatePresence initial={false} mode="popLayout">
                {open ? (
                    <motion.div
                        key="bar"
                        layoutId="sv2-dock"
                        id="sv2-dock-panel"
                        className="sv2-filters"
                        role="group"
                        aria-label="Comandi della sfera"
                        transition={morph}
                        style={{ borderRadius: isMobile ? 18 : 999 }}
                    >
                        <motion.div
                            className="sv2-filters-inner"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1, transition: { duration: reducedMotion ? 0.1 : 0.18, delay: reducedMotion ? 0 : 0.1 } }}
                            exit={{ opacity: 0, transition: { duration: 0.08 } }}
                        >
                            <div className="sv2-shells" role="group" aria-label="Guscio">
                                {SHELL_NAMES.map((name, level) => {
                                    const on = activeShell === level;
                                    return (
                                        <button
                                            key={name}
                                            type="button"
                                            className={`sv2-shell ${on ? 'is-on' : ''}`}
                                            aria-pressed={on}
                                            title={`${name}: ${shellCounts[level] ?? 0} film`}
                                            onClick={() => chooseShell(level)}
                                            style={{ ['--shell-color' as string]: SHELL_DOT[level] }}
                                        >
                                            {on && (
                                                <motion.span
                                                    layoutId="sv2-shell-pill"
                                                    className="sv2-shell-pill"
                                                    transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 40 }}
                                                />
                                            )}
                                            <span className="sv2-shell-dot" aria-hidden="true" />
                                            <span className="sv2-shell-name">{name}</span>
                                        </button>
                                    );
                                })}
                            </div>
                            <button
                                type="button"
                                className="sv2-dock-close"
                                aria-label="Chiudi i comandi della sfera"
                                onClick={() => close(true)}
                            >×</button>
                            <span className="sv2-divider" aria-hidden="true" />
                            <div className="sv2-chips" role="group" aria-label="Tipi di collegamento">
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
                                <button
                                    type="button"
                                    className={`sv2-chip sv2-depth-chip ${depth ? 'is-on' : ''}`}
                                    aria-pressed={depth}
                                    title={depth ? 'Disattiva la profondità (gusci e velature)' : 'Attiva la profondità (gusci e velature)'}
                                    onClick={onToggleDepth}
                                >
                                    <span className="sv2-depth-icon" aria-hidden="true" />
                                    Profondità
                                </button>
                                <button
                                    type="button"
                                    className="sv2-chip sv2-tonight-chip"
                                    aria-haspopup="dialog"
                                    aria-expanded={tonightOpen}
                                    onClick={() => { close(false); onOpenTonight(); }}
                                >
                                    <Moon size={12} aria-hidden="true" />
                                    Stasera cosa guardo
                                </button>
                            </div>
                            <div className={`sv2-search ${matchCount !== null ? 'has-count' : ''}`}>
                                <label htmlFor="sv2-search-input" className="sv2-visually-hidden">Cerca nella sfera</label>
                                <input
                                    ref={inputRef}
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
                    </motion.div>
                ) : (
                    <motion.button
                        key="orb"
                        ref={toggleRef}
                        layoutId="sv2-dock"
                        type="button"
                        className="sv2-dock-toggle"
                        aria-expanded={false}
                        aria-controls="sv2-dock-panel"
                        aria-label={toggleLabel}
                        title="Comandi della sfera (/)"
                        onClick={() => openDock('shell')}
                        transition={morph}
                        style={{ borderRadius: 999, ['--shell-color' as string]: SHELL_DOT[activeShell] }}
                    >
                        <motion.span
                            className="sv2-dock-content"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1, transition: { duration: 0.15, delay: reducedMotion ? 0 : 0.08 } }}
                            exit={{ opacity: 0, transition: { duration: 0.05 } }}
                        >
                            {isMobile ? (
                                // Su mobile non c'è spazio per l'etichetta: un'icona di comandi dice cos'è,
                                // il puntino nel colore del guscio dice quale guscio è attivo
                                <span className="sv2-dock-icon" aria-hidden="true">
                                    <SlidersHorizontal size={16} strokeWidth={1.4} />
                                    <span className="sv2-dock-orb is-pip" />
                                </span>
                            ) : (
                                <>
                                    <span className="sv2-dock-orb" aria-hidden="true" />
                                    <span className="sv2-dock-label">{shellName} · {count}</span>
                                </>
                            )}
                            {modifiers > 0 && <span className="sv2-dock-badge" aria-hidden="true">{modifiers}</span>}
                        </motion.span>
                    </motion.button>
                )}
            </AnimatePresence>
            {/* Desktop, comandi chiusi: "Stasera" accanto al pulsante dei comandi (su mobile è nella barra aperta) */}
            {!open && !isMobile && (
                <button
                    type="button"
                    className="sv2-tonight-toggle"
                    aria-label="Stasera cosa guardo"
                    aria-haspopup="dialog"
                    aria-expanded={tonightOpen}
                    onClick={onOpenTonight}
                    title="Stasera cosa guardo"
                >
                    <Moon size={14} aria-hidden="true" />
                    <span>Stasera</span>
                </button>
            )}
        </div>
    );
}
