'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { navKind, type NavKind } from '@/lib/nav-routes';

/**
 * TRANSIZIONI TRA PAGINE (View Transitions API)
 * ---------------------------------------------
 * - Tab (Sfera, Redazione, Cinema): dissolvenza sul posto, la nuova pagina sale di 10px.
 * - Push (lista → articolo, cinema → scheda film): la nuova entra da destra, la vecchia
 *   arretra a sinistra (-22%, opacità .55). L'indietro fa l'inverso.
 * Le animazioni sono in globals.css (::view-transition-*), scelte da html[data-nav].
 * Dove l'API non c'è (o con "riduci movimento" solo dissolvenza, vedi CSS) si naviga come prima.
 * Lo scroll di ogni tab si conserva; le pagine push si aprono dall'alto.
 */

type Router = ReturnType<typeof useRouter>;
type StartVT = (cb: () => Promise<void>) => { finished: Promise<void>; ready: Promise<void>; updateCallbackDone: Promise<void> };

let pending: (() => void) | null = null;
let pendingKind: NavKind | null = null;
const tabScroll = new Map<string, number>();

function supported() {
    return typeof document !== 'undefined' && 'startViewTransition' in document;
}

function run(kind: NavKind, navigate: () => void) {
    const doc = document as Document & { startViewTransition?: StartVT };
    if (!doc.startViewTransition) { navigate(); return; }
    // Lo scroll del tab che si lascia, per ritrovarlo tornando
    tabScroll.set(window.location.pathname, window.scrollY);
    document.documentElement.dataset.nav = kind;
    pending?.();
    const transition = doc.startViewTransition(() => new Promise<void>(resolve => {
        pending = resolve;
        pendingKind = kind;
        navigate();
        // Sicurezza: se la pagina non cambia (stesso indirizzo, errore) la transizione finisce comunque
        window.setTimeout(() => { if (pending === resolve) { pending = null; resolve(); } }, 1500);
    }));
    // Una transizione saltata (ne parte un'altra) o scaduta non è un errore: la navigazione avviene comunque
    const ignore = () => {};
    transition.ready.catch(ignore);
    transition.updateCallbackDone.catch(ignore);
    transition.finished.catch(ignore).finally(() => {
        if (document.documentElement.dataset.nav === kind) delete document.documentElement.dataset.nav;
    });
}

/** Indietro con l'animazione inversa del push */
export function transitionBack(router: Router) {
    run('back', () => router.back());
}

export function transitionPush(router: Router, href: string) {
    const from = window.location.pathname;
    const to = new URL(href, window.location.href).pathname;
    const kind = navKind(from, to);
    run(kind, () => router.push(href, { scroll: kind !== 'tab' }));
}

/** Da montare una volta nel layout: intercetta i clic sui link interni */
export default function PageTransitions() {
    const router = useRouter();
    const pathname = usePathname();

    // Pagina nuova renderizzata: scroll a posto e via all'animazione
    useEffect(() => {
        if (!pending) return;
        const resolve = pending;
        pending = null;
        if (pendingKind === 'tab') window.scrollTo(0, tabScroll.get(pathname) ?? 0);
        requestAnimationFrame(() => resolve());
    }, [pathname]);

    useEffect(() => {
        if (!supported()) return;
        const onClick = (e: MouseEvent) => {
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
            if (!a || a.target && a.target !== '_self' || a.hasAttribute('download') || a.dataset.noTransition !== undefined) return;
            const url = new URL(a.href, window.location.href);
            if (url.origin !== window.location.origin) return;
            // Stessa pagina (ancore, parametri): niente transizione
            if (url.pathname === window.location.pathname) return;
            // API, file e aree che non passano dal router dell'app
            if (url.pathname.startsWith('/api') || url.pathname.startsWith('/auth') || /\.[a-z0-9]+$/i.test(url.pathname)) return;
            e.preventDefault();
            transitionPush(router, url.pathname + url.search + url.hash);
        };
        // Fase di cattura: prima del Link di Next, che vedendo defaultPrevented non naviga
        document.addEventListener('click', onClick, true);
        return () => document.removeEventListener('click', onClick, true);
    }, [router]);

    return null;
}
