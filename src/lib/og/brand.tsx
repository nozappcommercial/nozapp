import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Elementi condivisi delle immagini Open Graph (next/og): colori del tema e logo.
 * Il logo viene letto da public/ e passato come data URL (nessuna richiesta di rete).
 */

export const OG_SIZE = { width: 1200, height: 630 };

export const OG_COLORS = {
    paper: '#f2ede3',
    paperDeep: '#e4ddd0',
    ink: '#160a0c',
    ember: '#78272e',
    gold: '#b58c2a',
    cold: '#3b8b9e',
};

let logoCache: string | null = null;

export async function logoDataUrl(): Promise<string> {
    if (!logoCache) {
        const file = await readFile(path.join(process.cwd(), 'public', 'logo.png'));
        logoCache = `data:image/png;base64,${file.toString('base64')}`;
    }
    return logoCache;
}

/** Tre anelli concentrici nei colori dei gusci, come la sfera */
export function ShellRings({ size, left, top }: { size: number; left: number; top: number }) {
    const ring = (k: number, color: string) => (
        <div
            key={k}
            style={{
                position: 'absolute',
                width: size * (1 - k * 0.22),
                height: size * (1 - k * 0.22),
                left: left + (size * k * 0.22) / 2,
                top: top + (size * k * 0.22) / 2,
                borderRadius: '50%',
                border: `3px solid ${color}`,
                opacity: 0.55,
            }}
        />
    );
    return <>{[ring(0, OG_COLORS.cold), ring(1, OG_COLORS.gold), ring(2, OG_COLORS.ember)]}</>;
}
