/**
 * ADMIN SESSION TOKEN
 * -------------------
 * Valore del cookie `admin_session`, emesso dopo la verifica OTP e controllato dal
 * middleware. Formato: `userId.scadenza.firma`
 *   - userId   UUID dell'utente Supabase che ha superato l'OTP
 *   - scadenza timestamp Unix in secondi
 *   - firma    HMAC-SHA256(`userId.scadenza`, ADMIN_SESSION_SECRET) in base64url
 *
 * Usa Web Crypto (globalThis.crypto.subtle): funziona sia nel runtime Node sia in Edge,
 * quindi può essere importato dal proxy/middleware e dalle Server Actions.
 */

export const ADMIN_SESSION_COOKIE = 'admin_session';
/** Durata della sessione admin dopo l'OTP: 2 ore */
export const ADMIN_SESSION_MAX_AGE_SECONDS = 60 * 60 * 2;

const encoder = new TextEncoder();

function toBase64Url(bytes: ArrayBuffer): string {
    const bin = String.fromCharCode(...new Uint8Array(bytes));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmac(message: string, secret: string): Promise<string> {
    const key = await crypto.subtle.importKey(
        'raw',
        encoder.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    );
    return toBase64Url(await crypto.subtle.sign('HMAC', key, encoder.encode(message)));
}

/** Confronto a tempo costante tra due stringhe */
function safeEqual(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
}

function getSecret(explicit?: string): string | null {
    const secret = explicit ?? process.env.ADMIN_SESSION_SECRET;
    return secret && secret.length >= 32 ? secret : null;
}

export async function createAdminSessionToken(
    userId: string,
    options: { secret?: string; now?: number; maxAgeSeconds?: number } = {}
): Promise<string> {
    const secret = getSecret(options.secret);
    if (!secret) throw new Error('ADMIN_SESSION_SECRET mancante o troppo corto (minimo 32 caratteri)');
    const now = options.now ?? Math.floor(Date.now() / 1000);
    const exp = now + (options.maxAgeSeconds ?? ADMIN_SESSION_MAX_AGE_SECONDS);
    const payload = `${userId}.${exp}`;
    return `${payload}.${await hmac(payload, secret)}`;
}

export type AdminSessionCheck =
    | { valid: true; userId: string; expiresAt: number }
    | { valid: false; reason: 'missing' | 'malformed' | 'bad_signature' | 'expired' | 'wrong_user' | 'no_secret' };

/**
 * Verifica firma, scadenza e che il token appartenga a `expectedUserId`
 * (l'utente della sessione Supabase corrente).
 */
export async function verifyAdminSessionToken(
    token: string | undefined | null,
    expectedUserId: string,
    options: { secret?: string; now?: number } = {}
): Promise<AdminSessionCheck> {
    if (!token) return { valid: false, reason: 'missing' };
    const secret = getSecret(options.secret);
    if (!secret) return { valid: false, reason: 'no_secret' };

    const parts = token.split('.');
    if (parts.length !== 3) return { valid: false, reason: 'malformed' };
    const [userId, expRaw, signature] = parts;
    const exp = Number(expRaw);
    if (!userId || !Number.isInteger(exp) || !signature) return { valid: false, reason: 'malformed' };

    const expected = await hmac(`${userId}.${expRaw}`, secret);
    if (!safeEqual(signature, expected)) return { valid: false, reason: 'bad_signature' };

    const now = options.now ?? Math.floor(Date.now() / 1000);
    if (exp <= now) return { valid: false, reason: 'expired' };
    if (userId !== expectedUserId) return { valid: false, reason: 'wrong_user' };

    return { valid: true, userId, expiresAt: exp };
}
