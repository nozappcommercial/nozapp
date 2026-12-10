'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RefreshCw } from 'lucide-react';

import { getPlatformStatus, type PlatformStatusData } from '@/app/actions/admin_analytics';

/**
 * PLATFORM STATUS
 * ---------------
 * Riquadro di stato della dashboard admin: mostra solo dati reali letti dal DB
 * (utenti, articoli pubblicati, archi del grafo, film della redazione, film in sala
 * secondo TMDB, sale con la data dell'ultimo import).
 * Un caricamento all'apertura e un pulsante "Aggiorna": niente polling.
 */
export default function PlatformStatus() {
    const [isExpanded, setIsExpanded] = useState(false);
    const [data, setData] = useState<PlatformStatusData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            setData(await getPlatformStatus());
        } catch {
            setError('Dati non disponibili');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        // Un solo caricamento all'apertura della dashboard
        // eslint-disable-next-line react-hooks/set-state-in-effect
        refresh();
    }, [refresh]);

    const fmt = (n: number | undefined) => (data && n !== undefined ? n.toLocaleString('it-IT') : '…');

    const lastImport = data?.lastCinemaImport
        ? new Date(data.lastCinemaImport).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })
        : null;

    const stats: { label: string; value: string; detail?: string }[] = [
        { label: 'Utenti iscritti', value: fmt(data?.totalUsers) },
        { label: 'Articoli pubblicati', value: fmt(data?.publishedArticles) },
        { label: 'Archi del grafo', value: fmt(data?.graphEdges) },
        { label: 'Film scelti dalla redazione', value: fmt(data?.cinemaMovies) },
        {
            label: 'Film in sala (TMDB)',
            value: data && data.nowPlayingMovies === null ? 'n.d.' : fmt(data?.nowPlayingMovies ?? undefined),
        },
        {
            label: 'Sale cinematografiche',
            value: fmt(data?.activeCinemas),
            // L'elenco va aggiornato una volta al mese (docs/areas/feature-cinema/film-al-cinema.md)
            detail: lastImport ? `Ultimo import: ${lastImport}` : undefined,
        },
    ];

    const lastUpdate = data ? new Date(data.fetchedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : null;

    return (
        <div className="md:row-span-2 bg-[#0a0a0a] text-white p-6 rounded-[30px] flex flex-col relative overflow-hidden ring-1 ring-white/10 shadow-2xl transition-all duration-500">
            {/* Header / Toggle */}
            <button
                type="button"
                onClick={() => setIsExpanded(!isExpanded)}
                aria-expanded={isExpanded}
                className="relative z-10 w-full flex items-center justify-between group"
            >
                <div className="space-y-2 text-left">
                     <h4 className="font-mono text-[9px] uppercase tracking-[0.4em] text-[var(--gold)] opacity-80">Stato <span className="opacity-50">piattaforma</span></h4>
                     <div className="h-[2px] w-6 bg-[var(--gold)] group-hover:w-10 transition-all duration-500" />
                </div>
                <div className={`w-2 h-2 rounded-full ${error ? 'bg-red-500' : 'bg-emerald-500'}`} aria-hidden="true" />
            </button>
            
            <AnimatePresence initial={false}>
                <motion.div 
                    initial={false}
                    animate={{ 
                        height: (isExpanded || typeof window !== 'undefined' && window.innerWidth >= 768) ? 'auto' : '0px',
                        opacity: (isExpanded || typeof window !== 'undefined' && window.innerWidth >= 768) ? 1 : 0,
                        marginTop: (isExpanded || typeof window !== 'undefined' && window.innerWidth >= 768) ? '2.5rem' : '0rem'
                    }}
                    transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
                    className="relative z-10 overflow-hidden md:!h-auto md:!opacity-100 md:!mt-10"
                >
                    <div className="space-y-8">
                        {stats.map((stat) => (
                            <div key={stat.label} className="group cursor-default">
                                <div className="text-2xl font-medium tracking-tighter font-mono group-hover:text-[var(--gold)] transition-colors">{stat.value}</div>
                                <div className="text-[10px] font-mono tracking-widest uppercase opacity-40 group-hover:opacity-100 transition-opacity">{stat.label}</div>
                                {stat.detail && <div className="text-[9px] font-mono opacity-30 mt-0.5">{stat.detail}</div>}
                            </div>
                        ))}

                        <div className="pt-2 flex items-center justify-between gap-3">
                            <span className="text-[8px] font-mono uppercase opacity-40" role="status">
                                {error ? error : lastUpdate ? `Aggiornato alle ${lastUpdate}` : 'Caricamento…'}
                            </span>
                            <button
                                type="button"
                                onClick={refresh}
                                disabled={loading}
                                className="inline-flex items-center gap-1.5 text-[9px] font-mono uppercase tracking-widest px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40"
                            >
                                <RefreshCw size={10} className={loading ? 'animate-spin' : ''} /> Aggiorna
                            </button>
                        </div>
                    </div>
                </motion.div>
            </AnimatePresence>

            {/* Abstract light effect */}
            <div className="absolute -bottom-20 -left-20 w-80 h-80 bg-[var(--gold)]/5 blur-[120px] rounded-full pointer-events-none" />
        </div>
    );
}
