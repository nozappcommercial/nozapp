import { describe, expect, it } from 'vitest';
import { isMasterOtpEnabled, matchesMasterOtp } from './master-otp';

describe('codice master admin', () => {
    it('funziona solo fuori produzione', () => {
        expect(matchesMasterOtp('12345678', '12345678', 'development')).toBe(true);
        expect(matchesMasterOtp('12345678', '12345678', 'test')).toBe(true);
        expect(matchesMasterOtp('12345678', '12345678', 'production')).toBe(false);
        expect(isMasterOtpEnabled('12345678', 'production')).toBe(false);
    });

    it('rifiuta codici diversi, di lunghezza diversa, vuoti o troppo corti', () => {
        expect(matchesMasterOtp('12345679', '12345678', 'development')).toBe(false);
        expect(matchesMasterOtp('1234567', '12345678', 'development')).toBe(false);
        expect(matchesMasterOtp('123456789', '12345678', 'development')).toBe(false);
        expect(matchesMasterOtp('', '12345678', 'development')).toBe(false);
        expect(matchesMasterOtp('1234', '1234', 'development')).toBe(false);
        expect(matchesMasterOtp('12345678', undefined, 'development')).toBe(false);
        expect(matchesMasterOtp('12345678', '', 'development')).toBe(false);
    });
});
