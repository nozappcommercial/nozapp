/**
 * Nome autore mostrato ovunque (sito e pannello admin), così resta coerente.
 * Se l'autore non ha un display_name si usa la firma collettiva.
 */
export const DEFAULT_AUTHOR_NAME = 'Redazione NoZapp';

export function getAuthorName(author?: { display_name?: string | null } | null): string {
    const name = author?.display_name?.trim();
    return name ? name : DEFAULT_AUTHOR_NAME;
}
