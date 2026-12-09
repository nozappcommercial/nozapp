/** Iniziali dal nome utente; l'email si usa solo se il nome manca */
export function initials(displayName: string | null | undefined, email: string): string {
    const name = (displayName || '').trim();
    if (name) {
        const words = name.split(/\s+/).filter(Boolean);
        return (words.length >= 2 ? words[0][0] + words[1][0] : name.slice(0, 2)).toUpperCase();
    }
    const local = email.split('@')[0];
    const parts = local.split(/[._-]/).filter(Boolean);
    return (parts.length >= 2 ? parts[0][0] + parts[1][0] : local.slice(0, 2)).toUpperCase();
}
