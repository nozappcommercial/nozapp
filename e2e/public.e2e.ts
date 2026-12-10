import { expect, test } from '@playwright/test';

/** Pagine e file accessibili senza login (nessun account necessario) */

test('la pagina di login si carica e le schede Login/Registrazione funzionano da tastiera', async ({ page }) => {
    await page.goto('/login');
    const login = page.getByRole('tab', { name: 'Login' });
    const register = page.getByRole('tab', { name: 'Registrazione' });
    await expect(login).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByLabel('Email', { exact: true })).toBeVisible();

    await login.focus();
    await page.keyboard.press('ArrowRight');
    await expect(register).toHaveAttribute('aria-selected', 'true');
    await expect(register).toBeFocused();
    await expect(page.getByLabel('Nome Utente')).toBeVisible();

    await page.keyboard.press('ArrowLeft');
    await expect(login).toHaveAttribute('aria-selected', 'true');
    await expect(login).toBeFocused();
});

for (const path of ['/manifesto', '/contatti', '/privacy', '/cookie', '/login']) {
    test(`${path} risponde senza redirect`, async ({ request }) => {
        const res = await request.get(path, { maxRedirects: 0 });
        expect(res.status()).toBe(200);
        expect(res.headers()['content-type']).toContain('text/html');
    });
}

test('le pagine riservate rimandano al login', async ({ request }) => {
    const res = await request.get('/sphere', { maxRedirects: 0 });
    expect([302, 303, 307, 308]).toContain(res.status());
    expect(res.headers()['location']).toContain('/login');
});

test('/robots.txt, /sitemap.xml e /manifest.json rispondono con il tipo giusto', async ({ request }) => {
    const robots = await request.get('/robots.txt', { maxRedirects: 0 });
    expect(robots.status()).toBe(200);
    expect(robots.headers()['content-type']).toContain('text/plain');
    const robotsText = await robots.text();
    expect(robotsText).toContain('Disallow: /admin');
    expect(robotsText).toContain('Sitemap:');

    const sitemap = await request.get('/sitemap.xml', { maxRedirects: 0 });
    expect(sitemap.status()).toBe(200);
    expect(sitemap.headers()['content-type']).toContain('xml');
    const xml = await sitemap.text();
    expect(xml).toContain('/manifesto</loc>');
    expect(xml).not.toContain('/sphere</loc>');

    const manifest = await request.get('/manifest.json', { maxRedirects: 0 });
    expect(manifest.status()).toBe(200);
    expect(manifest.headers()['content-type']).toContain('json');
    expect((await manifest.json()).start_url).toBe('/sphere');
});

test('le immagini Open Graph si leggono senza login', async ({ request }) => {
    const res = await request.get('/opengraph-image', { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toBe('image/png');
});
