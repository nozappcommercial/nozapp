/**
 * Età compiuta a partire da una data di nascita (YYYY-MM-DD).
 * Tiene conto di mese e giorno, non solo dell'anno. null se la data manca o non è valida.
 */
export function ageFromBirthDate(birthDate: string | null | undefined, today: Date = new Date()): number | null {
    if (!birthDate) return null;
    const birth = new Date(birthDate);
    if (Number.isNaN(birth.getTime())) return null;
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
    return age >= 0 && age < 130 ? age : null;
}
