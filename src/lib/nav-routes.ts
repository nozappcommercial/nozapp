/**
 * Regole della barra di navigazione: quale tab è attiva e dove la barra esce.
 * La voce resta attiva anche sulle pagine figlie (articolo → Redazione, scheda film → Cinema).
 */
export type NavTab = 'sfera' | 'redazione' | 'cinema';

export function navTabFor(pathname: string | null): NavTab | null {
    if (!pathname) return null;
    if (pathname === '/sphere' || pathname.startsWith('/sphere/')) return 'sfera';
    if (pathname.startsWith('/redazione') || pathname.startsWith('/archivio')) return 'redazione';
    if (pathname.startsWith('/cinema')) return 'cinema';
    return null;
}

/** Pagine "push" (articolo, scheda film), testi e flussi a sé: la barra esce dallo schermo */
export function isNavHidden(pathname: string | null): boolean {
    if (!pathname) return true;
    if (pathname === '/' || pathname === '/login' || pathname.startsWith('/auth') || pathname === '/onboarding') return true;
    if (pathname.startsWith('/admin')) return true;
    if (/^\/redazione\/[^/]+/.test(pathname)) return true;
    if (pathname.startsWith('/cinema/film/')) return true;
    return ['/manifesto', '/contatti', '/privacy', '/cookie'].some(p => pathname === p || pathname.startsWith(`${p}/`));
}

/** Le tre pagine principali della barra: tra loro si passa con una dissolvenza */
const TAB_ROOTS = ['/sphere', '/redazione', '/cinema'];

/** Profondità di una pagina: 0 = tab, 1 = pagina figlia o di testo (si apre "a push") */
export function navDepth(pathname: string): number {
    return TAB_ROOTS.includes(pathname) ? 0 : 1;
}

export type NavKind = 'tab' | 'push' | 'back';

/** Tipo di transizione da una pagina all'altra */
export function navKind(from: string, to: string): NavKind {
    const a = navDepth(from), b = navDepth(to);
    if (b > a) return 'push';
    if (b < a) return 'back';
    return 'tab';
}
