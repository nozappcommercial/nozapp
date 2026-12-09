import { describe, expect, it } from 'vitest';
import { isLatinScript } from './script';

describe('isLatinScript', () => {
    it('riconosce i titoli in alfabeto latino, accenti e punteggiatura inclusi', () => {
        expect(isLatinScript('Die unendliche Geschichte')).toBe(true);
        expect(isLatinScript('Amélie – 2001: À bout de souffle!')).toBe(true);
    });

    it('esclude giapponese, tamil e cirillico', () => {
        expect(isLatinScript('君の名は。')).toBe(false);
        expect(isLatinScript('ட்ரெயின்')).toBe(false);
        expect(isLatinScript('Брат')).toBe(false);
    });
});
