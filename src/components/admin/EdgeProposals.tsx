'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, RefreshCw, X } from 'lucide-react';
import {
    approveEdgeProposal,
    getEdgeProposals,
    rejectEdgeProposal,
    type EdgeFilm,
    type EdgeProposal,
} from '@/app/actions/editorial_edges';
import { EDGE_LABEL_MAX } from '@/lib/edge-label';

const filmText = (f: EdgeFilm | null) => (f ? `${f.title}${f.year ? ` (${f.year})` : ''}` : 'Film non trovato');
const TYPE_LABEL: Record<string, string> = { thematic: 'Tematico', stylistic: 'Stilistico', contrast: 'Contrasto' };

/**
 * PROPOSTE DI COLLEGAMENTO
 * ------------------------
 * Collegamenti suggeriti da scripts/auto-link-films.mjs --propose (temi e generi in comune).
 * La redazione può correggere la motivazione, poi approvare (l'arco entra nella sfera)
 * o rifiutare (la proposta non torna più).
 */
export default function EdgeProposals() {
    const [items, setItems] = useState<EdgeProposal[]>([]);
    const [pending, setPending] = useState(0);
    const [missing, setMissing] = useState(false);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState<string | null>(null);
    const [labels, setLabels] = useState<Record<string, string>>({});
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        const res = await getEdgeProposals(50);
        setItems(res.data || []);
        setPending(res.pending);
        setMissing(res.missing);
        setError(res.error);
        setLoading(false);
    }, []);

    useEffect(() => {
        // Caricamento iniziale (Server Action)
        // eslint-disable-next-line react-hooks/set-state-in-effect
        load();
    }, [load]);

    const remove = (id: string) => {
        setItems(prev => prev.filter(p => p.id !== id));
        setPending(n => Math.max(0, n - 1));
    };

    const approve = async (p: EdgeProposal) => {
        setBusy(p.id); setError(null); setNotice(null);
        const res = await approveEdgeProposal(p.id, labels[p.id] ?? p.label ?? '');
        setBusy(null);
        if (!res.success) { setError(res.error || 'Approvazione non riuscita'); return; }
        remove(p.id);
        setNotice(res.alreadyLinked
            ? `${filmText(p.source)} e ${filmText(p.target)} erano già collegati: proposta chiusa.`
            : `Collegamento approvato: ${filmText(p.source)} → ${filmText(p.target)}.`);
    };

    const reject = async (p: EdgeProposal) => {
        setBusy(p.id); setError(null); setNotice(null);
        const res = await rejectEdgeProposal(p.id);
        setBusy(null);
        if (!res.success) { setError(res.error || 'Rifiuto non riuscito'); return; }
        remove(p.id);
        setNotice('Proposta rifiutata: non verrà riproposta.');
    };

    return (
        <section className="space-y-6" aria-labelledby="edge-proposals-title">
            <div className="flex items-center justify-between gap-4">
                <div>
                    <h3 id="edge-proposals-title" className="text-2xl font-light">
                        Proposte da approvare {!missing && <span className="opacity-40">({pending})</span>}
                    </h3>
                    <p className="text-sm text-black/50 mt-1 max-w-xl">
                        Collegamenti suggeriti da temi e generi in comune. Correggi la motivazione se serve, poi approva o rifiuta.
                    </p>
                </div>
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

            {missing ? (
                <p className="p-4 rounded-xl bg-white ring-1 ring-black/5 text-sm opacity-70">
                    Le proposte non sono ancora attive: va applicata la migrazione <code>20261205000000_edge_proposals.sql</code>.
                </p>
            ) : loading && items.length === 0 ? (
                <div className="flex items-center gap-2 text-sm opacity-50"><Loader2 size={14} className="animate-spin" /> Caricamento…</div>
            ) : items.length === 0 ? (
                <p className="p-4 rounded-xl bg-white ring-1 ring-black/5 text-sm opacity-60">
                    Nessuna proposta in attesa. Se ne creano di nuove con <code>node scripts/auto-link-films.mjs --propose --apply</code>.
                </p>
            ) : (
                <ul className="divide-y divide-black/5 rounded-2xl bg-white ring-1 ring-black/5">
                    {items.map(p => (
                        <li key={p.id} className="p-4 md:p-5 space-y-3">
                            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                                <p className="font-medium leading-snug break-words">
                                    {filmText(p.source)} <span className="opacity-40">↔</span> {filmText(p.target)}
                                </p>
                                <p className="text-[10px] font-fragment uppercase tracking-widest opacity-50 whitespace-nowrap">
                                    {TYPE_LABEL[p.type] ?? p.type} · peso {p.weight.toFixed(2)}
                                    {p.similarity !== null && ` · somiglianza ${Math.round(p.similarity * 100)}%`}
                                </p>
                            </div>
                            <div className="flex flex-col md:flex-row gap-3 md:items-center">
                                <label className="sr-only" htmlFor={`proposal-label-${p.id}`}>Motivazione del collegamento</label>
                                <input
                                    id={`proposal-label-${p.id}`}
                                    type="text"
                                    maxLength={EDGE_LABEL_MAX}
                                    value={labels[p.id] ?? p.label ?? ''}
                                    onChange={e => setLabels(prev => ({ ...prev, [p.id]: e.target.value }))}
                                    className="flex-1 px-3 py-2 rounded-xl ring-1 ring-black/10 bg-white/60 text-sm focus:ring-[var(--gold)] focus:outline-none"
                                />
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => approve(p)}
                                        disabled={busy === p.id}
                                        className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-[var(--text)] text-white text-[10px] font-fragment uppercase tracking-widest disabled:opacity-50"
                                    >
                                        <Check size={12} aria-hidden /> Approva
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => reject(p)}
                                        disabled={busy === p.id}
                                        className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-black/5 hover:bg-black/10 text-[10px] font-fragment uppercase tracking-widest disabled:opacity-50"
                                    >
                                        <X size={12} aria-hidden /> Rifiuta
                                    </button>
                                </div>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
