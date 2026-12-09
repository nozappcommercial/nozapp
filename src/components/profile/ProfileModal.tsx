"use client";
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useDragControls, useReducedMotion, type PanInfo } from 'framer-motion';
import ShareSphereButton from './ShareSphereButton';
import ProfileWatchlist from './ProfileWatchlist';
import { getProfileData, type ProfileData, type PillarFilm } from '@/lib/actions/profile_actions';
import { createClient } from '@/lib/supabase/client';
import { useIsMobile } from '@/hooks/use-is-mobile';
import ProfilePillars from './ProfilePillars';
import ProfileStreaming from './ProfileStreaming';
import ProfileLovedFilms from './ProfileLovedFilms';
import ProfileAccount from './ProfileAccount';
import './profile.css';

/**
 * PANNELLO PROFILO
 * ----------------
 * Desktop: pannello a destra (la sfera resta visibile, come la scheda film).
 * Mobile: bottom sheet a tutta altezza, trascinabile in giù per chiudere.
 * Contenuto per obiettivo, in tre schede: Gusti (pilastri, film amati),
 * Streaming, Account (dati personali, onboarding, uscita).
 * In alto il riepilogo della sfera: con la sfera v2 i numeri portano al guscio.
 * Dialog accessibile: aria-modal, focus bloccato nel pannello e restituito alla chiusura.
 */

export type ShellCounts = { 0: number; 1: number; 2: number };

interface ProfileModalProps {
    isOpen: boolean;
    onClose: () => void;
    /** Numero di film per guscio nella sfera mostrata (coerenti con ciò che si vede) */
    shellCounts?: ShellCounts | null;
    /** Se presente, i numeri dei gusci sono pulsanti che portano a quel guscio */
    onGoToShell?: (shell: 0 | 1 | 2) => void;
}

type Tab = 'gusti' | 'davedere' | 'streaming' | 'account';
const TABS: { id: Tab; label: string }[] = [
    { id: 'gusti', label: 'Gusti' },
    { id: 'davedere', label: 'Da vedere' },
    { id: 'streaming', label: 'Streaming' },
    { id: 'account', label: 'Account' },
];
const SHELLS = [
    { level: 0 as const, name: 'Pilastri', color: 'var(--ember, #78272e)' },
    { level: 1 as const, name: 'Affinità', color: 'var(--gold, #b58c2a)' },
    { level: 2 as const, name: 'Scoperta', color: 'var(--cold, #3b8b9e)' },
];

type SaveState = { kind: 'idle' | 'saving' | 'saved' | 'error'; message: string };

const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const memberSince = (iso: string) => { const d = new Date(iso); return `Membro da ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };

/** Iniziali dal nome utente; l'email si usa solo se il nome manca */
function initials(displayName: string | null, email: string): string {
    const name = (displayName || '').trim();
    if (name) {
        const words = name.split(/\s+/).filter(Boolean);
        return (words.length >= 2 ? words[0][0] + words[1][0] : name.slice(0, 2)).toUpperCase();
    }
    const local = email.split('@')[0];
    const parts = local.split(/[._-]/).filter(Boolean);
    return (parts.length >= 2 ? parts[0][0] + parts[1][0] : local.slice(0, 2)).toUpperCase();
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function ProfileModal({ isOpen, onClose, shellCounts = null, onGoToShell }: ProfileModalProps) {
    const isMobile = useIsMobile(768) ?? false;
    const reduced = !!useReducedMotion();
    const dragControls = useDragControls();
    const panelRef = useRef<HTMLElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    const returnFocus = useRef<HTMLElement | null>(null);
    const titleId = useId();

    const [data, setData] = useState<ProfileData | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [reloadKey, setReloadKey] = useState(0);
    const [tab, setTab] = useState<Tab>('gusti');
    // Statistiche e "Condividi" scorrono con il contenuto; resta fissa solo la riga delle schede
    const scrollRef = useRef<HTMLDivElement>(null);
    const tabsBarRef = useRef<HTMLDivElement>(null);
    // Cambiando scheda, se le statistiche sono già scorse via il nuovo contenuto parte da sotto le schede
    useLayoutEffect(() => {
        const scroller = scrollRef.current;
        const above = tabsBarRef.current?.previousElementSibling as HTMLElement | null;
        if (!scroller || !above) return;
        // Posizione "naturale" della barra (sotto "Condividi"): l'offsetTop della barra sticky
        // cambierebbe mentre è agganciata. .pf-scroll è position: relative, quindi è il riferimento.
        const barTop = above.offsetTop + above.offsetHeight;
        if (scroller.scrollTop > barTop) scroller.scrollTop = barTop;
    }, [tab]);
    const [confirm, setConfirm] = useState<'onboarding' | 'logout' | null>(null);
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const [save, setSave] = useState<SaveState>({ kind: 'idle', message: '' });
    const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pending = useRef(0);
    // true quando la pagina sta per essere lasciata (logout, rifai onboarding): un errore è atteso
    const navigatingAway = useRef(false);

    useEffect(() => {
        const leaving = () => { navigatingAway.current = true; };
        window.addEventListener('pagehide', leaving);
        window.addEventListener('beforeunload', leaving);
        return () => {
            window.removeEventListener('pagehide', leaving);
            window.removeEventListener('beforeunload', leaving);
            if (saveTimer.current) clearTimeout(saveTimer.current);
        };
    }, []);

    // I dati si caricano solo quando il pannello è aperto (mai da chiuso)
    useEffect(() => {
        if (!isOpen || data) return;
        let cancelled = false;
        getProfileData()
            .then(res => { if (!cancelled) setData(res); })
            .catch(err => {
                if (cancelled || navigatingAway.current) return;
                console.warn('[Profile] Profilo non disponibile:', err instanceof Error ? err.message : err);
                setLoadError('Non è stato possibile caricare il profilo. Controlla la connessione o accedi di nuovo.');
            });
        return () => { cancelled = true; };
    }, [isOpen, data, reloadKey]);

    // A ogni apertura si riparte senza conferme aperte (stato derivato, non effect)
    const [wasOpen, setWasOpen] = useState(isOpen);
    if (isOpen !== wasOpen) {
        setWasOpen(isOpen);
        if (isOpen) setConfirm(null);
    }

    // Apertura/chiusura: header globale, focus iniziale e restituzione del focus
    useEffect(() => {
        if (isOpen) {
            returnFocus.current = document.activeElement as HTMLElement | null;
            window.dispatchEvent(new Event('hide-header'));
            const t = setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 60);
            return () => clearTimeout(t);
        }
        window.dispatchEvent(new Event('show-header'));
        const el = returnFocus.current;
        returnFocus.current = null;
        if (el && document.contains(el)) el.focus({ preventScroll: true });
    }, [isOpen]);

    /** Mostra l'esito di un salvataggio in background (uno stato unico per tutto il pannello) */
    const track = useCallback((task: Promise<unknown>, label = 'Modifiche salvate') => {
        pending.current++;
        if (saveTimer.current) clearTimeout(saveTimer.current);
        setSave({ kind: 'saving', message: 'Salvataggio…' });
        task.then(() => {
            pending.current--;
            if (pending.current > 0) return;
            setSave({ kind: 'saved', message: label });
            saveTimer.current = setTimeout(() => setSave({ kind: 'idle', message: '' }), 2200);
        }).catch(err => {
            pending.current--;
            console.error('[Profile] Salvataggio non riuscito:', err);
            setSave({ kind: 'error', message: 'Non è stato possibile salvare. Riprova.' });
            saveTimer.current = setTimeout(() => setSave({ kind: 'idle', message: '' }), 5000);
        });
    }, []);

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape') {
            e.stopPropagation();
            if (confirm) setConfirm(null); else onClose();
            return;
        }
        if (e.key !== 'Tab' || !panelRef.current) return;
        // Focus bloccato nel pannello (o nella conferma aperta)
        const scope = panelRef.current.querySelector<HTMLElement>('.pf-confirm') ?? panelRef.current;
        const items = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => el.offsetParent !== null);
        if (items.length === 0) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };

    const onTabKey = (e: React.KeyboardEvent, index: number) => {
        let next = -1;
        if (e.key === 'ArrowRight') next = (index + 1) % TABS.length;
        if (e.key === 'ArrowLeft') next = (index - 1 + TABS.length) % TABS.length;
        if (e.key === 'Home') next = 0;
        if (e.key === 'End') next = TABS.length - 1;
        if (next < 0) return;
        e.preventDefault();
        setTab(TABS[next].id);
        document.getElementById(`pf-tab-${TABS[next].id}`)?.focus();
    };

    const onDragEnd = (_e: unknown, info: PanInfo) => {
        if (info.offset.y > 110 || info.velocity.y > 600) onClose();
    };

    const confirmLogout = async () => {
        if (isLoggingOut) return;
        setIsLoggingOut(true);
        try {
            navigatingAway.current = true;
            await createClient().auth.signOut();
            window.location.href = '/login';
        } catch (err) {
            console.error('[Profile] Logout failed:', err);
            navigatingAway.current = false;
            setIsLoggingOut(false);
        }
    };

    const redoOnboarding = () => {
        navigatingAway.current = true;
        window.location.href = '/onboarding?rifai=1';
    };

    const handlePillarReorder = useCallback((pillars: PillarFilm[]) => {
        setData(prev => (prev ? { ...prev, pillars } : prev));
    }, []);

    const counts: ShellCounts | null = shellCounts ?? (data ? { 0: data.pillars.length, 1: data.sphereStats.affinita, 2: data.sphereStats.scoperta } : null);

    const panelMotion = isMobile
        ? {
            initial: reduced ? { opacity: 0 } : { y: '100%' },
            animate: { opacity: 1, y: 0 },
            exit: reduced ? { opacity: 0 } : { y: '100%' },
            transition: reduced ? { duration: 0.15 } : { type: 'spring' as const, stiffness: 340, damping: 36 },
            drag: 'y' as const,
            dragListener: false,
            dragControls,
            dragConstraints: { top: 0, bottom: 0 },
            dragElastic: { top: 0, bottom: 0.7 },
            onDragEnd,
        }
        : {
            initial: reduced ? { opacity: 0 } : { x: '105%' },
            animate: { opacity: 1, x: 0 },
            exit: reduced ? { opacity: 0 } : { x: '105%' },
            transition: reduced ? { duration: 0.15 } : { type: 'spring' as const, stiffness: 300, damping: 34 },
        };

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    <motion.div
                        key="pf-backdrop"
                        className="pf-backdrop"
                        onClick={onClose}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: reduced ? 0.1 : 0.3 }}
                    />
                    <motion.aside
                        key="pf-panel"
                        ref={panelRef}
                        className={`pf-panel ${isMobile ? 'is-sheet' : ''}`}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby={titleId}
                        onKeyDown={onKeyDown}
                        {...panelMotion}
                    >
                        {isMobile && (
                            <div className="pf-handle" onPointerDown={e => dragControls.start(e)} aria-hidden="true">
                                <span />
                            </div>
                        )}

                        <header
                            className="pf-head"
                            onPointerDown={isMobile ? e => { if (!(e.target as HTMLElement).closest('button')) dragControls.start(e); } : undefined}
                        >
                            <div className="pf-avatar" aria-hidden="true">{data ? initials(data.displayName, data.email) : ''}</div>
                            <div className="pf-id">
                                <h2 id={titleId} className="pf-name">{data?.displayName || 'Il tuo profilo'}</h2>
                                {data && <div className="pf-email">{data.email}</div>}
                                {data && <div className="pf-since">{memberSince(data.memberSince)}</div>}
                            </div>
                            <button ref={closeRef} type="button" className="pf-close" aria-label="Chiudi profilo" onClick={onClose}>×</button>
                        </header>

                        {loadError && !data ? (
                            <div className="pf-state" role="alert">
                                <p>{loadError}</p>
                                <button type="button" className="pf-btn" onClick={() => { setLoadError(null); setReloadKey(k => k + 1); }}>Riprova</button>
                            </div>
                        ) : !data ? (
                            <div className="pf-state" role="status">
                                <div className="pf-skeleton" />
                                <div className="pf-skeleton short" />
                                <p>Caricamento profilo…</p>
                            </div>
                        ) : (
                            <motion.div ref={scrollRef} layoutScroll className="pf-scroll">
                                {counts && (
                                    <nav className="pf-summary" aria-label="La tua sfera">
                                        {SHELLS.map(s => {
                                            const content = (
                                                <>
                                                    <span className="pf-summary-num">{counts[s.level]}</span>
                                                    <span className="pf-summary-label"><span className="pf-dot" style={{ background: s.color }} />{s.name}</span>
                                                </>
                                            );
                                            return onGoToShell ? (
                                                <button
                                                    key={s.level}
                                                    type="button"
                                                    className="pf-summary-item is-link"
                                                    aria-label={`${s.name}: ${counts[s.level]} film. Mostra nella sfera`}
                                                    onClick={() => onGoToShell(s.level)}
                                                >
                                                    {content}
                                                    <span className="pf-summary-arrow" aria-hidden="true">→</span>
                                                </button>
                                            ) : (
                                                <div key={s.level} className="pf-summary-item">{content}</div>
                                            );
                                        })}
                                    </nav>
                                )}

                                <ShareSphereButton />

                                <div ref={tabsBarRef} className="pf-tabs-bar">
                                <div className="pf-tabs" role="tablist" aria-label="Sezioni del profilo">
                                    {TABS.map((t, i) => (
                                        <button
                                            key={t.id}
                                            id={`pf-tab-${t.id}`}
                                            type="button"
                                            role="tab"
                                            className={`pf-tab ${tab === t.id ? 'is-on' : ''}`}
                                            aria-selected={tab === t.id}
                                            aria-controls={`pf-panel-${t.id}`}
                                            tabIndex={tab === t.id ? 0 : -1}
                                            onClick={() => setTab(t.id)}
                                            onKeyDown={e => onTabKey(e, i)}
                                        >
                                            {tab === t.id && (
                                                <motion.span
                                                    layoutId="pf-tab-pill"
                                                    className="pf-tab-pill"
                                                    transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 40 }}
                                                />
                                            )}
                                            <span className="pf-tab-label">{t.label}</span>
                                        </button>
                                    ))}
                                </div>

                                </div>

                                <div
                                    className="pf-body"
                                    role="tabpanel"
                                    id={`pf-panel-${tab}`}
                                    aria-labelledby={`pf-tab-${tab}`}
                                >
                                    {tab === 'gusti' && (
                                        <>
                                            <ProfilePillars pillars={data.pillars} onReorder={handlePillarReorder} onSave={track} />
                                            <ProfileLovedFilms films={data.lovedFilms} />
                                        </>
                                    )}
                                    {tab === 'davedere' && <ProfileWatchlist />}
                                    {tab === 'streaming' && (
                                        <ProfileStreaming
                                            activeServices={data.streamingServices}
                                            onChange={services => setData(prev => (prev ? { ...prev, streamingServices: services } : prev))}
                                            onSave={track}
                                        />
                                    )}
                                    {tab === 'account' && (
                                        <ProfileAccount
                                            birthDate={data.birthDate}
                                            country={data.country}
                                            gender={data.gender}
                                            onChange={patch => setData(prev => (prev ? { ...prev, ...patch } : prev))}
                                            onSave={track}
                                            onRedoOnboarding={() => setConfirm('onboarding')}
                                            onLogout={() => setConfirm('logout')}
                                        />
                                    )}
                                </div>
                            </motion.div>
                        )}

                        <div className={`pf-status is-${save.kind}`} role="status" aria-live="polite">
                            {save.kind !== 'idle' && <><span className="pf-status-dot" aria-hidden="true" />{save.message}</>}
                        </div>

                        <AnimatePresence>
                            {confirm && (
                                <motion.div
                                    key={confirm}
                                    className="pf-confirm"
                                    role="alertdialog"
                                    aria-modal="true"
                                    aria-labelledby="pf-confirm-title"
                                    aria-describedby="pf-confirm-desc"
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    exit={{ opacity: 0 }}
                                    transition={{ duration: 0.15 }}
                                    onAnimationComplete={() => panelRef.current?.querySelector<HTMLButtonElement>('.pf-confirm .pf-btn')?.focus()}
                                >
                                    <div className="pf-confirm-card">
                                        <h3 id="pf-confirm-title" className="pf-confirm-title">
                                            {confirm === 'onboarding' ? <>Rifare l’<em>onboarding</em>?</> : 'Vuoi uscire?'}
                                        </h3>
                                        <p id="pf-confirm-desc" className="pf-confirm-desc">
                                            {confirm === 'onboarding'
                                                ? 'Scegli di nuovo i tuoi pilastri. Quelli attuali restano finché non confermi i nuovi alla fine.'
                                                : 'Dovrai accedere di nuovo per entrare in NoZapp.'}
                                        </p>
                                        <div className="pf-confirm-row">
                                            <button type="button" className="pf-btn" onClick={() => setConfirm(null)}>Annulla</button>
                                            {confirm === 'onboarding' ? (
                                                <button type="button" className="pf-btn pf-btn-primary" onClick={redoOnboarding}>Sì, ricomincia</button>
                                            ) : (
                                                <button type="button" className="pf-btn pf-btn-primary" onClick={confirmLogout} disabled={isLoggingOut}>
                                                    {isLoggingOut ? 'Uscita…' : 'Sì, esci'}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </motion.aside>
                </>
            )}
        </AnimatePresence>
    );
}
