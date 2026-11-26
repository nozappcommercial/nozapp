import { describe, it, expect } from 'vitest';
import { validateEdgeLabel, EDGE_LABEL_MAX } from './edge-label';

describe('validateEdgeLabel', () => {
    it('rifiuta testo vuoto o solo spazi', () => {
        expect(validateEdgeLabel('   ').ok).toBe(false);
        expect(validateEdgeLabel(undefined).ok).toBe(false);
    });
    it('rifiuta label troppo lunghe', () => {
        expect(validateEdgeLabel('a'.repeat(EDGE_LABEL_MAX + 1)).ok).toBe(false);
    });
    it('normalizza gli spazi', () => {
        const res = validateEdgeLabel('  Stessa   ossessione  per il tempo ');
        expect(res).toEqual({ ok: true, value: 'Stessa ossessione per il tempo' });
    });
});
