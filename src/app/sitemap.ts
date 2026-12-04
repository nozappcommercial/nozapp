import type { MetadataRoute } from 'next';
import { PUBLIC_PATHS } from '@/lib/supabase/middleware';
import { siteUrl } from '@/lib/site-url';

/**
 * /sitemap.xml: solo le pagine che si aprono senza login (PUBLIC_PATHS del middleware,
 * più la pagina di accesso). Sfera, articoli, archivio e /cinema richiedono l'accesso
 * e rimandano a /login: non vanno nella sitemap finché non diventano pubblici.
 */
export default function sitemap(): MetadataRoute.Sitemap {
    const base = siteUrl();
    const pages: { path: string; priority: number }[] = [
        { path: '/login', priority: 0.6 },
        ...PUBLIC_PATHS.map(path => ({ path, priority: path === '/manifesto' ? 1 : 0.4 })),
    ];
    return pages.map(({ path, priority }) => ({
        url: `${base}${path}`,
        changeFrequency: 'monthly',
        priority,
    }));
}
