"use client";
import React from 'react';
import type { StreamingProvider } from '../SemanticSphere';
import type { InteractionType } from '@/app/actions/movies';
import { findStreamingService, isSubscribedProvider } from '@/lib/streaming-services';

/**
 * Sezioni della scheda film condivise dalla sfera attuale (MovieDetailPanel)
 * e dalla sfera v2 (DetailPanelV2). Stile in sphere.css.
 */

export function FilmTagsSection({ tags }: { tags: string[] }) {
    return (
        <>
            <div className="p-section">Temi editoriali</div>
            <div className="p-tags" id="p-tags">
                {tags.map((t: string) => <div key={t} className="p-tag">{t}</div>)}
            </div>
        </>
    );
}

export function StreamingSection({ providers, userSubscriptions }: { providers?: StreamingProvider[] | null; userSubscriptions: string[] }) {
    if (!providers || providers.length === 0) return null;
    return (
        <>
            <div className="p-section">Guarda ora su</div>
            <div className="p-streaming-list">
                {providers.map((p: StreamingProvider) => {
                    const isSubbed = isSubscribedProvider(p.name, userSubscriptions);
                    const label = findStreamingService(p.name)?.name || p.name;
                    return (
                        <a
                            key={`${p.name}-${p.type}`}
                            href={p.link}
                            target="_blank"
                            rel="noreferrer"
                            className={`p-streaming-badge ${isSubbed ? 'subscribed' : ''}`}
                        >
                            <span className="p-streaming-name">{label}</span>
                            {p.type !== 'subscription' && (
                                <span className="p-streaming-price">{p.price ? ` (${p.price})` : ` (${p.type === 'buy' ? 'Acquisto' : 'Noleggio'})`}</span>
                            )}
                        </a>
                    );
                })}
            </div>
        </>
    );
}

const FEEDBACK_BUTTONS = [
    { type: 'seen' as InteractionType, label: 'Visto', title: 'L\'ho visto' },
    { type: 'liked' as InteractionType, label: 'Mi Piace', title: 'Mi è piaciuto' },
    { type: 'ignored' as InteractionType, label: 'Ignora', title: 'Non mi interessa' }
];

export function FeedbackActions({
    filmId,
    active,
    onInteraction,
    error = null,
}: {
    filmId: number;
    active: InteractionType | undefined;
    onInteraction: (filmId: number, type: InteractionType) => void | Promise<void>;
    error?: string | null;
}) {
    return (
        <>
            <div className="p-feedback-actions">
                {FEEDBACK_BUTTONS.map((btn) => {
                    const isActive = active === btn.type;
                    return (
                        <button
                            key={btn.type}
                            type="button"
                            className={`feedback-btn ${isActive ? 'active' : ''}`}
                            title={btn.title}
                            aria-pressed={!!isActive}
                            // Evita che il focus del pulsante faccia scorrere la pagina
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => {
                                e.preventDefault();
                                onInteraction(filmId, btn.type);
                            }}
                        >
                            {btn.label}
                        </button>
                    );
                })}
            </div>
            {error && (
                <div className="p-feedback-error" role="alert">{error}</div>
            )}
        </>
    );
}
