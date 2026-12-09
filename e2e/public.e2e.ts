import { expect, test } from '@playwright/test';

/** Pagine e file accessibili senza login (nessun account necessario) */

test('login a ingresso unico: email, poi password con Accedi o Crea account, da tastiera', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'Continua con Google' })).toBeVisible();
    const email = page.getByLabel('Email', { exact: true });
    await expect(email).toBeVisible();

    // Email non valida: resta al primo passo con un messaggio
    await email.fill('non-una-email');
    await email.press('Enter');
    await expect(page.getByText('Formato email non valido')).toBeVisible();

    // Email valida (nessun invio a Supabase): passo 2 con la password già a fuoco
    await email.fill('prova@example.com');
    await email.press('Enter');
    const password = page.getByLabel('Password', { exact: true });
    await expect(password).toBeFocused();
    await expect(page.getByRole('button', { name: 'Accedi', exact: true })).toBeVisible();

    // "Crea account" chiede anche il nome; si torna indietro con "Ho già un account"
    await page.getByRole('button', { name: 'Crea account', exact: true }).click();
    await expect(page.getByLabel('Come ti chiami')).toBeVisible();
    await page.getByRole('button', { name: 'Ho già un account: accedi' }).click();
    await expect(page.getByLabel('Come ti chiami')).toHaveCount(0);

    // "Cambia" riporta al primo passo con l'email conservata
    await page.getByRole('button', { name: 'Cambia' }).click();
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue('prova@example.com');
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
