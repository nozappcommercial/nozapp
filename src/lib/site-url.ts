/**
 * URL pubblico del sito (senza "/" finale): NEXT_PUBLIC_SITE_URL, poi il dominio di
 * produzione di Vercel, infine nozapp.vercel.app. Usato da metadataBase, robots e sitemap.
 */
export function siteUrl(): string {
    const fromEnv = process.env.NEXT_PUBLIC_SITE_URL
        || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '');
    return (fromEnv || 'https://nozapp.vercel.app').replace(/\/+$/, '');
}
