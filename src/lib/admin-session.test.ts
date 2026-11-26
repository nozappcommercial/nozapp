import { describe, it, expect } from 'vitest';
import { createAdminSessionToken, verifyAdminSessionToken } from './admin-session';

const secret = 'x'.repeat(48);
const user = '11111111-2222-3333-4444-555555555555';

describe('admin session token', () => {
    it('accetta un token valido per lo stesso utente', async () => {
        const token = await createAdminSessionToken(user, { secret, now: 1000 });
        const res = await verifyAdminSessionToken(token, user, { secret, now: 1001 });
        expect(res.valid).toBe(true);
    });

    it('rifiuta il vecchio valore fisso "verified"', async () => {
        const res = await verifyAdminSessionToken('verified', user, { secret });
        expect(res).toEqual({ valid: false, reason: 'malformed' });
    });

    it('rifiuta token scaduti, di altri utenti o con firma alterata', async () => {
        const token = await createAdminSessionToken(user, { secret, now: 1000, maxAgeSeconds: 10 });
        expect((await verifyAdminSessionToken(token, user, { secret, now: 2000 })).valid).toBe(false);
        expect((await verifyAdminSessionToken(token, 'altro-utente', { secret, now: 1001 })).valid).toBe(false);
        const tampered = token.replace(/\.(\d+)\./, (_, exp) => `.${Number(exp) + 9999}.`);
        expect(await verifyAdminSessionToken(tampered, user, { secret, now: 1001 })).toEqual({ valid: false, reason: 'bad_signature' });
    });

    it('senza segreto non valida nulla', async () => {
        const token = await createAdminSessionToken(user, { secret, now: 1000 });
        expect(await verifyAdminSessionToken(token, user, { secret: '', now: 1001 })).toEqual({ valid: false, reason: 'no_secret' });
    });
});
