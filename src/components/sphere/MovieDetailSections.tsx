"use client";
import React from 'react';
import type { StreamingProvider } from '@/types/graph';
import type { InteractionType } from '@/app/actions/movies';
import { classifyStreamingOffers, offerText, streamingSummary } from '@/lib/streaming-services';

/**
 * Sezioni della scheda film della sfera (DetailPanelV2): temi, "Guarda ora su" e
 * pulsanti di feedback. Stile nella base di sphere-v2.css.
 */

export function FilmTagsSection({ tags, hideTitle = false }: { tags: string[]; hideTitle?: boolean }) {
    return (
        <>
            {!hideTitle && <div className="p-section">Temi editoriali</div>}
            <div className="p-tags" id="p-tags">
                {tags.map((t: string) => <div key={t} className="p-tag">{t}</div>)}
            </div>
        </>
    );
}

/**
 * Dove vedere il film. Per ogni servizio dice se è incluso nell'abbonamento
 * dell'utente, gratuito o a pagamento (noleggio, acquisto, canale aggiuntivo):
 * un abbonamento al servizio non rende gratis un noleggio. Le piattaforme
 * dell'utente vengono per prime (classifyStreamingOffers).
 */
export function StreamingSection({ providers, userSubscriptions, hideTitle = false }: {
    providers?: StreamingProvider[] | null;
    userSubscriptions: string[];
    /** Il titolo "Guarda ora su" lo mostra il contenitore (scheda v2 con area fissa) */
    hideTitle?: boolean;
}) {
    const groups = classifyStreamingOffers(providers, userSubscriptions);
    if (groups.length === 0) return null;
    const summary = streamingSummary(groups, userSubscriptions.length > 0);
    return (
        <>
            {!hideTitle && <div className="p-section">Guarda ora su</div>}
            {summary && <p className={`p-watch-summary is-${summary.tone}`}>{summary.text}</p>}
            <ul className="p-watch-list">
                {groups.map(g => (
                    <li key={g.key}>
                        <a
                            href={g.link}
                            target="_blank"
                            rel="noreferrer"
                            className={`p-watch ${g.noExtraCost ? 'is-free' : ''} ${g.paidDespiteSubscription ? 'is-paid-sub' : ''}`}
                        >
                            <span className="p-watch-head">
                                <span className="p-watch-name">{g.label}</span>
                                {g.subscribed && <span className="p-watch-tag">Il tuo abbonamento</span>}
                                <span className="p-watch-arrow" aria-hidden="true">↗</span>
                            </span>
                            <span className="p-watch-offers">
                                {g.offers.map(o => (
                                    <span key={o.kind} className={`p-watch-offer k-${o.kind}`}>{offerText(o, g.label)}</span>
                                ))}
                            </span>
                            {g.paidDespiteSubscription && (
                                <span className="p-watch-note">A pagamento anche con il tuo abbonamento</span>
                            )}
                            <span className="sr-only"> (si apre in una nuova scheda)</span>
                        </a>
                    </li>
                ))}
            </ul>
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
