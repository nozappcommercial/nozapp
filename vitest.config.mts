import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
    resolve: {
        // Stesso alias di tsconfig.json ("@/*" → "src/*")
        alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    test: {
        include: ['src/**/*.test.ts'],
    },
});
