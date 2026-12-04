import { describe, it, expect } from 'vitest';
import { canonicalSubscriptions, isSubscribedProvider, findStreamingService } from './streaming-services';

describe('streaming services', () => {
    it('riconosce i vecchi ID del profilo come servizi canonici', () => {
        expect(canonicalSubscriptions(['Sky', 'MUBI', 'Apple TV+'])).toEqual(['Now', 'Mubi', 'Apple TV']);
    });

    it('evidenzia il provider del film se l\'utente è abbonato, anche con nomi diversi', () => {
        expect(isSubscribedProvider('Now', ['Sky'])).toBe(true);
        expect(isSubscribedProvider('Apple TV', ['Apple TV+'])).toBe(true);
        expect(isSubscribedProvider('Netflix', ['Prime Video'])).toBe(false);
    });

    it('il logo Sky ha un\'etichetta Sky, non solo "Now"', () => {
        expect(findStreamingService('Now')?.name).toContain('Sky');
    });
});

import { classifyStreamingOffers, formatOfferPrice } from './streaming-services';

describe('classifyStreamingOffers', () => {
    it('un film in abbonamento è incluso solo per chi è abbonato', () => {
        const offers = [{ name: 'Netflix', type: 'subscription', link: 'n' }];
        expect(classifyStreamingOffers(offers, ['Netflix'])[0]).toMatchObject({ subscribed: true, noExtraCost: true, offers: [{ kind: 'included' }] });
        expect(classifyStreamingOffers(offers, [])[0]).toMatchObject({ subscribed: false, noExtraCost: false, offers: [{ kind: 'subscription' }] });
    });

    it('il noleggio resta a pagamento anche con l\'abbonamento al servizio', () => {
        const [prime] = classifyStreamingOffers([{ name: 'Prime Video', type: 'rent', price: '3.99 EUR', link: 'p' }], ['Prime Video']);
        expect(prime).toMatchObject({ subscribed: true, noExtraCost: false, paidDespiteSubscription: true });
        expect(prime.offers[0]).toMatchObject({ kind: 'rent', price: '3.99 EUR' });
    });

    it('raggruppa per servizio, tiene il prezzo più basso e mette prima ciò che è incluso', () => {
        const list = classifyStreamingOffers([
            { name: 'Apple TV', type: 'buy', price: '9.99 EUR', link: 'a1' },
            { name: 'Apple TV', type: 'rent', price: '4.99 EUR', link: 'a2' },
            { name: 'Apple TV', type: 'rent', price: '3.99 EUR', link: 'a3' },
            { name: 'Netflix', type: 'subscription', link: 'n' },
        ], ['Netflix', 'Apple TV+']);
        expect(list.map(g => g.key)).toEqual(['Netflix', 'Apple TV']);
        expect(list[1].offers.map(o => [o.kind, o.price])).toEqual([['rent', '3.99 EUR'], ['buy', '9.99 EUR']]);
        expect(list[1].paidDespiteSubscription).toBe(true);
    });

    it('elenca tutti i canali aggiuntivi dello stesso servizio', () => {
        const [g] = classifyStreamingOffers([
            { name: 'Prime Video', type: 'addon', addon: 'HBO Max', link: 'a' },
            { name: 'Prime Video', type: 'addon', addon: 'Infinity Selection', link: 'b' },
        ], []);
        expect(g.offers).toEqual([{ kind: 'addon', addon: 'HBO Max, Infinity Selection', link: 'a' }]);
    });

    it('un canale aggiuntivo non è incluso nell\'abbonamento base', () => {
        const [g] = classifyStreamingOffers([{ name: 'Prime Video', type: 'addon', addon: 'MUBI', link: 'x' }], ['Prime Video']);
        expect(g.offers[0].kind).toBe('addon');
        expect(g.paidDespiteSubscription).toBe(true);
    });

    it('formatta i prezzi in euro', () => {
        expect(formatOfferPrice('9.99 EUR')).toBe('9,99 €');
        expect(formatOfferPrice('$5')).toBe('$5');
    });
});

import { joinItalian, offerText, streamingSummary } from './streaming-services';

describe('testi dello streaming nella scheda', () => {
    const blackSwan = [
        { name: 'Disney+', type: 'subscription', link: 'd' },
        { name: 'Apple TV', type: 'rent', price: '3.99 EUR', link: 'a' },
        { name: 'Prime Video', type: 'rent', price: '3.99 EUR', link: 'p' },
    ];

    it('dice in quale servizio è incluso, che l\'utente non ha, senza contraddirsi', () => {
        const groups = classifyStreamingOffers([{ name: 'Prime Video', type: 'subscription', link: 'p' }], ['Netflix']);
        expect(streamingSummary(groups, true)?.text).toBe('Incluso in Prime Video, che non hai tra i tuoi abbonamenti.');
        expect(offerText(groups[0].offers[0], groups[0].label)).toBe('Con abbonamento a Prime Video');
    });

    it('unisce più servizi con virgole ed "e" e aggiunge dove è solo a pagamento', () => {
        const groups = classifyStreamingOffers([
            ...blackSwan,
            { name: 'Netflix', type: 'subscription', link: 'n' },
            { name: 'Now', type: 'subscription', link: 's' },
        ], ['Prime Video']);
        expect(streamingSummary(groups, true)?.text).toBe(
            'Incluso in Disney+, Netflix e Sky / NOW, che non hai tra i tuoi abbonamenti. Su Prime Video è solo a pagamento.'
        );
    });

    it('le piattaforme dell\'utente compaiono per prime, anche se a pagamento', () => {
        const groups = classifyStreamingOffers(blackSwan, ['Prime Video']);
        expect(groups.map(g => g.key)).toEqual(['Prime Video', 'Disney+', 'Apple TV']);
    });

    it('con il film incluso nell\'abbonamento dell\'utente lo dice per primo', () => {
        const groups = classifyStreamingOffers(blackSwan, ['Disney+']);
        expect(streamingSummary(groups, true)).toEqual({ text: 'Puoi vederlo con il tuo abbonamento a Disney+.', tone: 'ok' });
        expect(offerText(groups[0].offers[0], groups[0].label)).toBe('✓ Incluso nel tuo abbonamento');
    });

    it('solo noleggi: nessuna frase sugli abbonamenti mancanti', () => {
        const groups = classifyStreamingOffers([{ name: 'Apple TV', type: 'rent', price: '3.99 EUR', link: 'a' }], []);
        expect(streamingSummary(groups, false)).toBeNull();
        expect(streamingSummary(groups, true)?.text).toBe('Non è incluso nei tuoi abbonamenti.');
    });

    it('elenco in italiano', () => {
        expect(joinItalian([])).toBe('');
        expect(joinItalian(['A'])).toBe('A');
        expect(joinItalian(['A', 'B'])).toBe('A e B');
        expect(joinItalian(['A', 'B', 'C'])).toBe('A, B e C');
    });
});
