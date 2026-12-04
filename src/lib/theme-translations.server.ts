import 'server-only';
import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { config } from '@/lib/config';
import type { ThemeTranslations } from './theme-translations';

/**
 * Tutte le traduzioni dei temi (`theme_translations`), lette con il client anonimo
 * (lettura pubblica) e tenute in cache un'ora. Poche centinaia di righe.
 * Un errore non viene messo in cache: prima della migrazione la tabella non esiste
 * e `getThemeTranslations` restituisce un oggetto vuoto (si mostrano i temi originali).
 */
const getCached = unstable_cache(
    async (): Promise<ThemeTranslations> => {
        const supabase = createClient(config.NEXT_PUBLIC_SUPABASE_URL, config.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
            auth: { persistSession: false },
        });
        const out: ThemeTranslations = {};
        const PAGE = 1000;
        for (let from = 0; from < 20 * PAGE; from += PAGE) {
            const { data, error } = await supabase
                .from('theme_translations')
                .select('theme, theme_it')
                .order('theme')
                .range(from, from + PAGE - 1);
            if (error) throw new Error(`theme_translations: ${error.message}`);
            for (const r of (data ?? []) as { theme: string; theme_it: string }[]) out[r.theme] = r.theme_it;
            if (!data || data.length < PAGE) break;
        }
        return out;
    },
    ['theme-translations-v1'],
    { revalidate: 3600, tags: ['theme-translations'] },
);

export async function getThemeTranslations(): Promise<ThemeTranslations> {
    try {
        return await getCached();
    } catch {
        return {};
    }
}
