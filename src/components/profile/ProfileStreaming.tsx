"use client";
import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { saveStreamingServices } from '@/lib/actions/profile_actions';
import { STREAMING_SERVICES, canonicalSubscriptions } from '@/lib/streaming-services';

/**
 * SERVIZI STREAMING DEL PROFILO
 * -----------------------------
 * Griglia di interruttori (stessa lista dell'onboarding, src/lib/streaming-services.ts).
 * Stato ottimistico, salvataggio raggruppato dopo 800 ms; l'esito lo mostra il pannello.
 */

interface ProfileStreamingProps {
    activeServices: string[];
    onChange: (services: string[]) => void;
    onSave: (task: Promise<unknown>, label?: string) => void;
}

export default function ProfileStreaming({ activeServices: initialServices, onChange, onSave }: ProfileStreamingProps) {
    const [active, setActive] = useState<Set<string>>(new Set(canonicalSubscriptions(initialServices)));
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Riallinea la selezione quando cambiano i dati in ingresso (stato derivato, non effect)
    const [source, setSource] = useState(initialServices);
    if (initialServices !== source) {
        setSource(initialServices);
        setActive(new Set(canonicalSubscriptions(initialServices)));
    }

    useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current); }, []);

    const toggle = (id: string) => {
        const next = new Set(active);
        if (next.has(id)) next.delete(id); else next.add(id);
        setActive(next);
        const arr = Array.from(next);
        onChange(arr);
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => onSave(saveStreamingServices(arr), 'Servizi streaming salvati'), 800);
    };

    return (
        <section className="pf-section" aria-labelledby="pf-streaming-title">
            <h3 id="pf-streaming-title" className="pf-section-title">I tuoi servizi streaming</h3>
            <p className="pf-section-hint">
                Seleziona quelli a cui sei abbonato: nelle schede dei film li vedrai evidenziati.
                {active.size > 0 && <> <strong>{active.size} {active.size === 1 ? 'selezionato' : 'selezionati'}.</strong></>}
            </p>
            <div className="pf-streaming" role="group" aria-label="Servizi streaming">
                {STREAMING_SERVICES.map(s => {
                    const on = active.has(s.id);
                    return (
                        <button
                            type="button"
                            key={s.id}
                            className={`pf-stream ${on ? 'is-on' : ''}`}
                            aria-pressed={on}
                            onClick={() => toggle(s.id)}
                        >
                            <span className="pf-stream-check" aria-hidden="true">✓</span>
                            <span className="pf-stream-logo">
                                <Image src={s.logo} alt="" width={56} height={28} className="pf-stream-logo-img" />
                            </span>
                            <span className="pf-stream-name">{s.name}</span>
                        </button>
                    );
                })}
            </div>
        </section>
    );
}
