import { expect, test } from '@playwright/test';

/**
 * Sfera da utente autenticato. Servono E2E_EMAIL ed E2E_PASSWORD di un ACCOUNT DI PROVA
 * con l'onboarding completato: senza, le prove vengono saltate. Le prove non segnano
 * film (nessun Visto / Mi piace / Ignora) e non creano account.
 */
const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test.describe('sfera (utente di prova)', () => {
    test.skip(!email || !password, 'E2E_EMAIL ed E2E_PASSWORD non impostate: prove con login saltate');

    test.beforeEach(async ({ page }) => {
        await page.goto('/login');
        await page.getByLabel('Email', { exact: true }).fill(email!);
        await page.locator('#auth-password').fill(password!);
        await page.getByRole('button', { name: 'Entra nella Sfera' }).click();
        await page.waitForURL('**/sphere', { timeout: 30_000 });
    });

    test('la sfera si carica e un film si apre cliccandone l\'etichetta', async ({ page }) => {
        await expect(page.locator('canvas.sv2-canvas')).toBeVisible();
        const label = page.locator('[data-sv2-label][style*="visibility: visible"]').first();
        await expect(label).toBeVisible({ timeout: 20_000 });
        const title = (await label.textContent())?.replace('✓', '').trim();
        // La sfera ruota piano: force evita di aspettare che l'etichetta sia ferma
        await label.click({ force: true });
        await expect(page.getByRole('heading', { level: 2, name: title })).toBeVisible();
        await page.getByRole('button', { name: 'Chiudi scheda film' }).click();
    });

    test('"Stasera cosa guardo" mostra delle proposte o uno stato vuoto', async ({ page }) => {
        await page.getByRole('button', { name: 'Stasera cosa guardo' }).first().click();
        const dialog = page.getByRole('dialog', { name: 'Stasera cosa guardo' });
        await expect(dialog).toBeVisible();
        await expect(dialog.locator('.sv2-tonight-card, .sv2-tonight-empty').first()).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
    });
});
