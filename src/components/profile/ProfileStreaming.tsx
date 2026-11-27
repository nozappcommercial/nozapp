"use client";
import React, { useState, useRef, useCallback, useEffect } from 'react';
import Image from 'next/image';
import { saveStreamingServices } from '@/lib/actions/profile_actions';
import { STREAMING_SERVICES, canonicalSubscriptions } from '@/lib/streaming-services';

/**
 * PROFILE STREAMING
 * ─────────────────
 * 4-column grid of streaming service chips with toggle interaction.
 * Services come from the shared list in src/lib/streaming-services.ts (same as onboarding).
 * Uses real platform logos from /public/logos/.
 * Optimistic local state + debounced server save (800ms).
 */

interface ProfileStreamingProps {
    activeServices: string[];
    onChange: (services: string[]) => void;
}



export default function ProfileStreaming({ activeServices: initialServices, onChange }: ProfileStreamingProps) {
    const [active, setActive] = useState<Set<string>>(new Set(canonicalSubscriptions(initialServices)));
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const onChangeRef = useRef(onChange);

    useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

    // Riallinea la selezione quando cambiano i dati in ingresso (stato derivato, non effect)
    const [source, setSource] = useState(initialServices);
    if (initialServices !== source) {
        setSource(initialServices);
        setActive(new Set(canonicalSubscriptions(initialServices)));
    }

    const handleToggle = useCallback((id: string) => {
        setActive(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);

            const arr = Array.from(next);
            queueMicrotask(() => onChangeRef.current(arr));

            if (debounceRef.current) clearTimeout(debounceRef.current);
            debounceRef.current = setTimeout(() => {
                saveStreamingServices(arr).catch(err =>
                    console.error('[ProfileStreaming] Save failed:', err)
                );
            }, 800);

            return next;
        });
    }, []);

    return (
        <>
            <div className="prf-stream-hint prf-anim-3">
                Seleziona i servizi a cui sei abbonato
            </div>
            <div className="prf-streaming-grid prf-anim-3">
                {STREAMING_SERVICES.map(s => (
                    <button
                        type="button"
                        key={s.id}
                        className={`prf-stream-chip ${active.has(s.id) ? 'active' : ''}`}
                        aria-pressed={active.has(s.id)}
                        onClick={() => handleToggle(s.id)}
                    >
                        <div className="prf-stream-logo">
                            <Image
                                src={s.logo}
                                alt={s.name}
                                width={44}
                                height={26}
                                className="prf-stream-logo-img"
                            />
                        </div>
                        <div className="prf-stream-name">{s.name}</div>
                    </button>
                ))}
            </div>
        </>
    );
}
