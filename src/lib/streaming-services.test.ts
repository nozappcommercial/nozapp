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
