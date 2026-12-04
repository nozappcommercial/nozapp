import { defineConfig, devices } from '@playwright/test';

/**
 * PROVE END-TO-END (Playwright)
 * -----------------------------
 * npm run test:e2e → build di produzione e `next start` su E2E_PORT (default 3200),
 * poi le prove in e2e/*.e2e.ts. Con E2E_BASE_URL si prova un server già avviato
 * (nessuna build). Le prove con login leggono E2E_EMAIL ed E2E_PASSWORD e vengono
 * saltate se mancano: usare solo un account di prova, mai un account reale.
 * E2E_CHANNEL=chrome usa il Chrome installato invece del Chromium di Playwright.
 */
const PORT = Number(process.env.E2E_PORT ?? 3200);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
    testDir: './e2e',
    testMatch: '**/*.e2e.ts',
    timeout: 60_000,
    expect: { timeout: 15_000 },
    fullyParallel: false,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
    use: {
        baseURL,
        locale: 'it-IT',
        timezoneId: 'Europe/Rome',
        trace: 'retain-on-failure',
        ...(process.env.E2E_CHANNEL ? { channel: process.env.E2E_CHANNEL } : {}),
    },
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
    webServer: process.env.E2E_BASE_URL
        ? undefined
        : {
            command: `npm run build && npm run start -- -p ${PORT}`,
            url: `${baseURL}/login`,
            timeout: 600_000,
            reuseExistingServer: !process.env.CI,
            stdout: 'ignore',
            stderr: 'pipe',
        },
});
