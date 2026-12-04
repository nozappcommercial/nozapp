import type { MetadataRoute } from 'next';
import { BANNED_BOT_USER_AGENTS } from '@/lib/bots';
import { siteUrl } from '@/lib/site-url';

/**
 * /robots.txt
 * - Pagine pubbliche consentite; aree riservate o senza contenuto da indicizzare escluse.
 * - I bot bloccati dal proxy (src/proxy.ts) non sono ammessi da nessuna parte.
 */
export default function robots(): MetadataRoute.Robots {
    return {
        rules: [
            {
                userAgent: '*',
                allow: '/',
                disallow: ['/admin', '/api', '/sphere', '/onboarding', '/auth'],
            },
            { userAgent: [...BANNED_BOT_USER_AGENTS], disallow: '/' },
        ],
        sitemap: `${siteUrl()}/sitemap.xml`,
    };
}
