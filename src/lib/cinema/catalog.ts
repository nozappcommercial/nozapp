import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { config } from '@/lib/config';
import type { CatalogFilm } from './catalog-match';
import { getThemeTranslations } from '@/lib/theme-translations.server';
import { translateTheme } from '@/lib/theme-translations';

/**
 * LETTURE DEL CATALOGO NOZAPP (client anonimo, senza cookie)
 * ----------------------------------------------------------
 * Senza cookie si possono usare dentro `unstable_cache`.
 */

const anonClient = () =>
    createClient(config.NEXT_PUBLIC_SUPABASE_URL, config.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
        auth: { persistSession: false },
    });

/** Film del catalogo negli anni indicati (paginato: PostgREST restituisce al massimo 1000 righe) */
export async function catalogFilmsForYears(years: number[]): Promise<CatalogFilm[]> {
    if (years.length === 0) return [];
    const supabase = anonClient();
    const films: CatalogFilm[] = [];
    const PAGE = 1000;
    for (let from = 0; from < 10 * PAGE; from += PAGE) {
        const { data, error } = await supabase
            .from('films')
            .select('id, title, year')
            .in('year', years)
            .order('id')
            .range(from, from + PAGE - 1);
        if (error) throw new Error(`Catalogo films: ${error.message}`);
        films.push(...((data ?? []) as CatalogFilm[]));
        if (!data || data.length < PAGE) break;
    }
    return films;
}

/** film_id → temi (film_themes), tradotti in italiano dove c'è la traduzione (theme_translations) */
export async function themesFor(filmIds: number[]): Promise<Map<number, string[]>> {
    const map = new Map<number, string[]>();
    if (filmIds.length === 0) return map;
    const [{ data }, tr] = await Promise.all([
        anonClient().from('film_themes').select('film_id, theme').in('film_id', filmIds),
        getThemeTranslations(),
    ]);
    for (const row of (data ?? []) as { film_id: number; theme: string }[]) {
        const list = map.get(row.film_id) ?? [];
        list.push(translateTheme(row.theme, tr));
        map.set(row.film_id, list);
    }
    return map;
}
