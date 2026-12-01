"use client";
import React from 'react';
import type { StreamingProvider } from '../SemanticSphere';
import type { InteractionType } from '@/app/actions/movies';
import { classifyStreamingOffers, formatOfferPrice, type ClassifiedOffer, type ServiceAvailability } from '@/lib/streaming-services';

/**
 * Sezioni della scheda film condivise dalla sfera attuale (MovieDetailPanel)
 * e dalla sfera v2 (DetailPanelV2). Stile in sphere.css.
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

function offerText(o: ClassifiedOffer): string {
    const price = formatOfferPrice(o.price);
    switch (o.kind) {
        case 'included': return '✓ Incluso nel tuo abbonamento';
        case 'subscription': return 'Incluso con l’abbonamento';
        case 'free': return 'Gratis';
        case 'addon': return `Con canale aggiuntivo${o.addon ? ` ${o.addon}` : ''}`;
        case 'buy': return `Acquisto${price ? ` ${price}` : ''}`;
        default: return `Noleggio${price ? ` ${price}` : ''}`;
    }
}

const joinNames = (list: ServiceAvailability[]) => {
    const names = list.map(g => g.label);
    return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
};

/** Frase di sintesi: si può vedere con gli abbonamenti dell'utente o no? */
function watchSummary(groups: ServiceAvailability[], hasSubscriptions: boolean): { text: string; tone: 'ok' | 'paid' } | null {
    const included = groups.filter(g => g.subscribed && g.noExtraCost);
    if (included.length) return { text: `Puoi vederlo con il tuo abbonamento a ${joinNames(included)}.`, tone: 'ok' };
    const free = groups.filter(g => g.noExtraCost);
    if (free.length) return { text: `Disponibile gratis su ${joinNames(free)}.`, tone: 'ok' };
    const paid = groups.filter(g => g.paidDespiteSubscription);
    if (paid.length) return { text: `Non è incluso nei tuoi abbonamenti: su ${joinNames(paid)} è solo a pagamento.`, tone: 'paid' };
    if (hasSubscriptions) return { text: 'Non è incluso nei tuoi abbonamenti.', tone: 'paid' };
    return null;
}

/**
 * Dove vedere il film. Per ogni servizio dice se è incluso nell'abbonamento
 * dell'utente, gratuito o a pagamento (noleggio, acquisto, canale aggiuntivo):
 * un abbonamento al servizio non rende gratis un noleggio.
 */
export function StreamingSection({ providers, userSubscriptions, hideTitle = false }: {
    providers?: StreamingProvider[] | null;
    userSubscriptions: string[];
    /** Il titolo "Guarda ora su" lo mostra il contenitore (scheda v2 con area fissa) */
    hideTitle?: boolean;
}) {
    const groups = classifyStreamingOffers(providers, userSubscriptions);
    if (groups.length === 0) return null;
    const summary = watchSummary(groups, userSubscriptions.length > 0);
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
                                    <span key={o.kind} className={`p-watch-offer k-${o.kind}`}>{offerText(o)}</span>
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
