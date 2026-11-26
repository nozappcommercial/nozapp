import { describe, it, expect } from 'vitest';
import { ageFromBirthDate } from './age';

describe('ageFromBirthDate', () => {
    const today = new Date('2026-11-26T12:00:00Z');
    it('calcola l\'età compiuta', () => {
        expect(ageFromBirthDate('2008-11-27', today)).toBe(17);
        expect(ageFromBirthDate('2008-11-26', today)).toBe(18);
    });
    it('restituisce null per date assenti o non valide', () => {
        expect(ageFromBirthDate(null, today)).toBeNull();
        expect(ageFromBirthDate('non-una-data', today)).toBeNull();
    });
});
