/**
 * Validazione di base delle label degli archi editoriali (editorial_edges.label).
 * Usata sia dal form admin sia dalla Server Action, così le regole coincidono.
 */
export const EDGE_LABEL_MAX = 120;

export function validateEdgeLabel(raw: string | null | undefined): { ok: true; value: string } | { ok: false; error: string } {
    const value = (raw || '').replace(/\s+/g, ' ').trim();
    if (!value) return { ok: false, error: 'La motivazione del collegamento non può essere vuota.' };
    if (value.length > EDGE_LABEL_MAX) {
        return { ok: false, error: `La motivazione può avere al massimo ${EDGE_LABEL_MAX} caratteri (ora ${value.length}).` };
    }
    return { ok: true, value };
}
