import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * CODICE MASTER DELL'ACCESSO ADMIN (MASTER_ADMIN_OTP)
 * ---------------------------------------------------
 * Bypass della verifica via email, per lo sviluppo. In produzione
 * (NODE_ENV === 'production') non funziona mai, anche se la variabile è impostata.
 * Il confronto è a tempo costante: si confrontano gli hash SHA-256 (stessa lunghezza
 * per qualsiasi input) con timingSafeEqual, poi le lunghezze.
 */

export const MASTER_OTP_MIN_LENGTH = 8;

export function isMasterOtpEnabled(masterOtp: string | undefined, nodeEnv: string | undefined = process.env.NODE_ENV): masterOtp is string {
    return nodeEnv !== 'production' && !!masterOtp && masterOtp.length >= MASTER_OTP_MIN_LENGTH;
}

export function matchesMasterOtp(
    code: string,
    masterOtp: string | undefined = process.env.MASTER_ADMIN_OTP,
    nodeEnv: string | undefined = process.env.NODE_ENV,
): boolean {
    if (!isMasterOtpEnabled(masterOtp, nodeEnv) || typeof code !== 'string') return false;
    const a = createHash('sha256').update(code, 'utf8').digest();
    const b = createHash('sha256').update(masterOtp, 'utf8').digest();
    // Lunghezze diverse: il confronto degli hash avviene comunque (tempo costante), poi si scarta
    return timingSafeEqual(a, b) && code.length === masterOtp.length;
}
