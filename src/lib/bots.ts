/**
 * Crawler e scraper bloccati: il proxy (src/proxy.ts) risponde 403 su /api e /login,
 * robots.txt (src/app/robots.ts) non li ammette da nessuna parte.
 */
export const BANNED_BOT_USER_AGENTS = [
    'GPTBot',
    'CCBot',
    'ChatGPT-User',
    'Google-Extended',
    'SemrushBot',
    'AhrefsBot',
    'Baiduspider',
    'DotBot',
    'YandexBot',
    'bytespider',
    'claudebot',
] as const;
