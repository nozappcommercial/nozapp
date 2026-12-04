/** Dalla data di uscita più recente alla più vecchia (YYYY-MM-DD); senza data in fondo. Ordina sul posto. */
export function sortByReleaseDesc<T extends { releaseDate: string | null }>(movies: T[]): T[] {
    return movies.sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''));
}

/** Data di oggi in Italia (fuso Europe/Rome), YYYY-MM-DD */
export function todayInRome(now: Date = new Date()): string {
    // en-CA formatta le date come YYYY-MM-DD
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/**
 * Film in sala e film in uscita. Un film è "in sala" se la data di uscita è oggi o nel
 * passato (fuso Europe/Rome; senza data si considera in sala). I film in uscita sono
 * ordinati dal più vicino; quelli in sala mantengono l'ordine ricevuto.
 * Va calcolato a ogni richiesta, non dentro la cache dei dati TMDB (6 ore).
 */
export function splitByRelease<T extends { releaseDate: string | null }>(movies: T[], today: string): { released: T[]; upcoming: T[] } {
    const released: T[] = [];
    const upcoming: T[] = [];
    for (const m of movies) (m.releaseDate && m.releaseDate > today ? upcoming : released).push(m);
    upcoming.sort((a, b) => (a.releaseDate ?? '').localeCompare(b.releaseDate ?? ''));
    return { released, upcoming };
}

/**
 * Periodo delle uscite dei film in sala, per il sottotitolo "Uscite dal … al …".
 * Inizio: l'inizio della finestra TMDB (le date precedenti sono riedizioni); se manca, la
 * data più vecchia. Fine: l'uscita più recente tra i film in sala (non la fine della
 * finestra TMDB, che comprende i film non ancora usciti).
 */
export function releasedRange(released: { releaseDate: string | null }[], windowFrom?: string | null): { from: string; to: string } | null {
    const dates = released.map(m => m.releaseDate).filter((d): d is string => !!d).sort();
    if (dates.length === 0) return null;
    const to = dates[dates.length - 1];
    const inWindow = windowFrom ? dates.filter(d => d >= windowFrom) : dates;
    const from = windowFrom && windowFrom <= to ? windowFrom : inWindow[0] ?? dates[0];
    return { from, to };
}
