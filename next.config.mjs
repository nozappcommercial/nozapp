/**
 * Host di Supabase Storage ricavato da NEXT_PUBLIC_SUPABASE_URL.
 * Tenere allineato con src/lib/image-hosts.ts (usato dai form admin per validare gli URL).
 */
const supabaseStorageHost = (() => {
    try {
        return process.env.NEXT_PUBLIC_SUPABASE_URL
            ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
            : null;
    } catch {
        return null;
    }
})();

/**
 * Content Security Policy.
 * - 'unsafe-eval' solo in sviluppo: serve al dev server di Next (React Refresh, source map),
 *   non alla build di produzione (three, GSAP, d3-force-3d non usano eval).
 * - In sviluppo @vercel/analytics e speed-insights caricano gli script di debug da
 *   va.vercel-scripts.com; in produzione usano /_vercel/... (stessa origine).
 * - 'unsafe-inline' resta: i nonce obbligherebbero tutte le pagine al rendering dinamico.
 */
const isDev = process.env.NODE_ENV !== 'production';
const scriptSrc = ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'", 'https://va.vercel-scripts.com'] : [])].join(' ');
const contentSecurityPolicy = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data: https:",
    "font-src 'self' data:",
    "connect-src 'self' https: wss: ws:",
    "frame-src 'self' https://www.youtube.com",
].join('; ') + ';';

/** @type {import('next').NextConfig} */
const nextConfig = {
    allowedDevOrigins: ['192.168.1.23', '192.168.1.38', 'localhost', '127.0.0.1'],
    images: {
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 'images.unsplash.com',
            },
            {
                protocol: 'https',
                hostname: 'a.ltrbxd.com',
            },
            {
                // Poster dei film (TMDB)
                protocol: 'https',
                hostname: 'image.tmdb.org',
                pathname: '/t/p/**',
            },
            ...(supabaseStorageHost
                ? [{
                    // Immagini caricate su Supabase Storage (bucket pubblici)
                    protocol: 'https',
                    hostname: supabaseStorageHost,
                    pathname: '/storage/v1/object/public/**',
                }]
                : []),
        ],
    },
    async headers() {
        return [
            {
                source: '/(.*)',
                headers: [
                    {
                        key: 'X-Frame-Options',
                        value: 'DENY',
                    },
                    {
                        key: 'X-Content-Type-Options',
                        value: 'nosniff',
                    },
                    {
                        key: 'Referrer-Policy',
                        value: 'origin-when-cross-origin',
                    },
                    {
                        key: 'Strict-Transport-Security',
                        value: 'max-age=31536000; includeSubDomains; preload',
                    },
                    {
                        key: 'Content-Security-Policy',
                        value: contentSecurityPolicy,
                    },
                ],
            },
        ];
    },
};

export default nextConfig;
