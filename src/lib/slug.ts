/**
 * Genera uno slug URL-safe da un titolo.
 * Normalizza in NFD e rimuove i diacritici prima di filtrare i caratteri,
 * così "Perché è così" diventa "perche-e-cosi" (e non "perch-cos").
 * Nota: gli slug già pubblicati non vengono rinominati (decisione D5).
 */
export function slugify(input: string): string {
    return input
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/['’`]/g, '-')
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/[\s-]+/g, '-')
        .replace(/^-+|-+$/g, '');
}
