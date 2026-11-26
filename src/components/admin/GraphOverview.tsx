'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw, Search } from 'lucide-react';
import {
    getGraphOverview,
    searchEdgesByLabel,
    deleteEditorialEdge,
    type GraphOverview as GraphOverviewData,
    type EdgeSearchResult,
    type EdgeFilm,
} from '@/app/actions/editorial_edges';
import { DeleteEdgeButton } from './EdgeEditorForm';

const filmText = (f: EdgeFilm | null) => (f ? `${f.title}${f.year ? ` (${f.year})` : ''}` : 'Film non trovato');

/**
 * GRAPH OVERVIEW
 * --------------
 * Panoramica del grafo editoriale per /admin/collegamenti:
 * numero di archi, film senza collegamenti (prima i film-sonda dell'onboarding),
 * ricerca per label ed eliminazione di un arco con conferma.
 */
export default function GraphOverview() {
    const [overview, setOverview] = useState<GraphOverviewData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [query, setQuery] = useState('');
    const [results, setResults] = useState<EdgeSearchResult[]>([]);
    const [searching, setSearching] = useState(false);
    const [confirmId, setConfirmId] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        const res = await getGraphOverview();
        setOverview(res.data);
        setError(res.error);
        setLoading(false);
    }, []);

    useEffect(() => {
        // Caricamento iniziale della panoramica (dati esterni: Server Action)
        // eslint-disable-next-line react-hooks/set-state-in-effect
        load();
    }, [load]);

    useEffect(() => {
        const q = query.trim();
        const timer = setTimeout(async () => {
            if (q.length < 2) { setResults([]); return; }
            setSearching(true);
            const res = await searchEdgesByLabel(q);
            setResults(res.data || []);
            if (res.error) setError(res.error);
            setSearching(false);
        }, 300);
        return () => clearTimeout(timer);
    }, [query]);

    const handleDelete = async (id: string) => {
        if (confirmId !== id) { setConfirmId(id); return; }
        setConfirmId(null);
        const res = await deleteEditorialEdge(id);
        if (res.success) {
            setResults(prev => prev.filter(r => r.id !== id));
            setNotice('Collegamento eliminato.');
            load();
        } else {
            setError(res.error || 'Errore durante l\'eliminazione');
        }
    };

    return (
        <section className="space-y-8" aria-labelledby="graph-overview-title">
            <div className="flex items-center justify-between gap-4">
                <h3 id="graph-overview-title" className="text-2xl font-light">Panoramica del grafo</h3>
                <button
                    type="button"
                    onClick={load}
                    disabled={loading}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-black/5 hover:bg-black/10 text-[10px] font-fragment uppercase tracking-widest disabled:opacity-50"
                >
                    <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Aggiorna
                </button>
            </div>

            {error && <p className="p-3 rounded-xl bg-red-50 text-red-600 text-sm" role="alert">{error}</p>}
            {notice && <p className="p-3 rounded-xl bg-green-50 text-green-700 text-sm" role="status">{notice}</p>}

            {loading && !overview ? (
                <div className="flex items-center gap-2 text-sm opacity-50"><Loader2 size={14} className="animate-spin" /> Caricamento…</div>
            ) : overview && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-6 rounded-2xl bg-white ring-1 ring-black/5">
                        <p className="text-[10px] font-fragment uppercase tracking-widest opacity-40">Archi totali</p>
                        <p className="text-5xl font-light mt-2">{overview.totalEdges}</p>
                    </div>
                    <div className="p-6 rounded-2xl bg-white ring-1 ring-black/5">
                        <p className="text-[10px] font-fragment uppercase tracking-widest opacity-40">Film-sonda senza archi</p>
                        <p className="text-5xl font-light mt-2">
                            {overview.probesWithoutEdges.length}
                            <span className="text-lg opacity-40"> / {overview.probeCount}</span>
                        </p>
                    </div>
                    <div className="p-6 rounded-2xl bg-white ring-1 ring-black/5">
                        <p className="text-[10px] font-fragment uppercase tracking-widest opacity-40">Pilastri utente senza archi</p>
                        <p className="text-5xl font-light mt-2">{overview.pillarsWithoutEdges.length}</p>
                    </div>
                </div>
            )}

            {overview && (overview.probesWithoutEdges.length > 0 || overview.pillarsWithoutEdges.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-3">
                        <h4 className="text-xs font-fragment uppercase tracking-widest opacity-50">Film-sonda dell&apos;onboarding senza collegamenti</h4>
                        <ul className="max-h-72 overflow-y-auto divide-y divide-black/5 rounded-xl bg-white ring-1 ring-black/5">
                            {overview.probesWithoutEdges.length === 0 && <li className="p-3 text-sm opacity-50">Tutti i film-sonda hanno almeno un arco.</li>}
                            {overview.probesWithoutEdges.map(f => (
                                <li key={f.id} className="p-3 text-sm flex justify-between gap-3">
                                    <span>{filmText(f)}</span>
                                    <span className="opacity-40 text-xs">{f.director || ''}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className="space-y-3">
                        <h4 className="text-xs font-fragment uppercase tracking-widest opacity-50">Altri pilastri scelti dagli utenti senza collegamenti</h4>
                        <ul className="max-h-72 overflow-y-auto divide-y divide-black/5 rounded-xl bg-white ring-1 ring-black/5">
                            {overview.pillarsWithoutEdges.length === 0 && <li className="p-3 text-sm opacity-50">Nessuno.</li>}
                            {overview.pillarsWithoutEdges.map(f => (
                                <li key={f.id} className="p-3 text-sm flex justify-between gap-3">
                                    <span>{filmText(f)}</span>
                                    <span className="opacity-40 text-xs whitespace-nowrap">{f.users === 1 ? '1 utente' : `${f.users} utenti`}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            )}

            <div className="space-y-3">
                <label htmlFor="edge-label-search" className="text-xs font-fragment uppercase tracking-widest opacity-50">Cerca per motivazione (label)</label>
                <div className="relative">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-black/30" />
                    <input
                        id="edge-label-search"
                        type="search"
                        value={query}
                        onChange={e => { setQuery(e.target.value); setNotice(null); }}
                        placeholder="Es. tempo, memoria, solitudine…"
                        className="w-full pl-10 pr-4 py-3 rounded-xl ring-1 ring-black/10 bg-white/50 focus:ring-[var(--gold)] focus:outline-none"
                    />
                </div>
                {searching && <p className="text-xs opacity-50">Ricerca…</p>}
                {!searching && query.trim().length >= 2 && results.length === 0 && (
                    <p className="text-xs opacity-50">Nessun arco trovato.</p>
                )}
                {results.length > 0 && (
                    <ul className="divide-y divide-black/5 rounded-xl bg-white ring-1 ring-black/5">
                        {results.map(r => (
                            <li key={r.id} className="p-4 flex items-center justify-between gap-4 group">
                                <div className="min-w-0">
                                    <p className="text-sm font-medium truncate">{filmText(r.source)} → {filmText(r.target)}</p>
                                    <p className="text-xs opacity-50"><span className="capitalize">{r.type}</span> • {r.label || 'Nessuna label'}</p>
                                </div>
                                <DeleteEdgeButton armed={confirmId === r.id} onClick={() => handleDelete(r.id)} onCancel={() => setConfirmId(null)} />
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </section>
    );
}
