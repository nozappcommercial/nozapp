export const SHELL_NAMES = ['Pilastri', 'Affinità', 'Scoperta'] as const;

export const EDGE_TYPES = [
    { type: 'thematic', label: 'Tematico', color: 'var(--ember)' },
    { type: 'stylistic', label: 'Stilistico', color: 'var(--gold)' },
    { type: 'contrast', label: 'Contrasto', color: 'var(--cold)' },
] as const;

export const ALL_EDGE_TYPES = EDGE_TYPES.map(t => t.type);

export function edgeTypeLabel(type: string): string {
    return EDGE_TYPES.find(t => t.type === type)?.label.toLowerCase() ?? type;
}

/** Minuscolo e senza accenti, per la ricerca */
export function normalizeText(s: string): string {
    return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

export const SHELL_DOT = ['var(--ember)', 'var(--gold)', 'var(--cold)'];
