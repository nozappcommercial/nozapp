import { describe, expect, it } from 'vitest';
import { isNavHidden, navTabFor } from './nav-routes';

describe('navTabFor', () => {
    it('tiene attiva la sezione anche sulle pagine figlie', () => {
        expect(navTabFor('/sphere')).toBe('sfera');
        expect(navTabFor('/redazione')).toBe('redazione');
        expect(navTabFor('/redazione/un-articolo')).toBe('redazione');
        expect(navTabFor('/archivio')).toBe('redazione');
        expect(navTabFor('/cinema/film/372058')).toBe('cinema');
        expect(navTabFor('/manifesto')).toBeNull();
    });
});

describe('isNavHidden', () => {
    it('mostra la barra sulle tab', () => {
        for (const p of ['/sphere', '/redazione', '/cinema', '/archivio']) expect(isNavHidden(p)).toBe(false);
    });
    it('la nasconde su pagine push, testi, login e admin', () => {
        for (const p of ['/redazione/un-articolo', '/cinema/film/1', '/manifesto', '/privacy', '/cookie', '/contatti', '/login', '/onboarding', '/admin/utenti', '/'])
            expect(isNavHidden(p)).toBe(true);
    });
});
