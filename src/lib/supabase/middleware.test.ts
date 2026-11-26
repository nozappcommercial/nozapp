import { describe, it, expect } from 'vitest';
import { isPublicPath } from './middleware';

describe('isPublicPath (D1)', () => {
    it('apre le pagine istituzionali senza login', () => {
        for (const p of ['/manifesto', '/contatti', '/privacy', '/cookie']) expect(isPublicPath(p)).toBe(true);
    });
    it('mantiene riservati sfera, archivio e articoli', () => {
        for (const p of ['/sphere', '/archivio', '/redazione', '/redazione/un-articolo', '/admin', '/manifesto-falso']) {
            expect(isPublicPath(p)).toBe(false);
        }
    });
});
