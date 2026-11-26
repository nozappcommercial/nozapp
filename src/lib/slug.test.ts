import { describe, it, expect } from 'vitest';
import { slugify } from './slug';

describe('slugify', () => {
    it('rimuove i diacritici invece di eliminare le lettere accentate', () => {
        expect(slugify('perché è')).toBe('perche-e');
        expect(slugify('Fuori campo: ciò che il cinema non mostra e perché è tutto'))
            .toBe('fuori-campo-cio-che-il-cinema-non-mostra-e-perche-e-tutto');
    });

    it('gestisce apostrofi, spazi multipli e trattini ai bordi', () => {
        expect(slugify("  L'Archivio   di  Wong Kar-wai  ")).toBe('l-archivio-di-wong-kar-wai');
        expect(slugify('--Ciao--mondo--')).toBe('ciao-mondo');
    });
});
