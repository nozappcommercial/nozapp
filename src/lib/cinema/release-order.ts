/** Dalla data di uscita più recente alla più vecchia (YYYY-MM-DD); senza data in fondo. Ordina sul posto. */
export function sortByReleaseDesc<T extends { releaseDate: string | null }>(movies: T[]): T[] {
    return movies.sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''));
}
