"use client";
import { useEffect } from 'react';

/**
 * SCATTO DI SCORRIMENTO TRA UNA SEZIONE A SCHERMO INTERO E IL CONTENUTO
 * ---------------------------------------------------------------------
 * Usato sotto la sfera (/sphere) e sotto il titolo di articoli (/redazione/[slug])
 * e film (/cinema/film/[id]).
 * La sezione indicata non si ferma mai a metà: appena si scorre verso il basso
 * la pagina va da sola all'inizio della sezione successiva; tornando su dal suo
 * inizio si torna alla sezione intera. Il resto della pagina scorre liberamente.
 *
 * - Rotella/trackpad: l'evento viene intercettato solo dentro la sezione
 *   (o al bordo superiore della sezione successiva, scorrendo in su). L'inerzia del
 *   trackpad dopo lo scatto viene assorbita, così non si va oltre.
 * - Tastiera (PagGiù, PagSu, Spazio) con il focus sulla pagina.
 * - Tutto il resto (touch, barra di scorrimento, frecce): se lo scorrimento si ferma
 *   a metà della sezione, la pagina scatta verso la direzione in cui si stava andando.
 * - Non interviene con un modale aperto (body con overflow hidden), con ctrl/⌘ +
 *   rotella (zoom della sfera) né dentro elementi che scorrono da soli (es. la scheda).
 * - Con "riduci movimento" lo scatto è immediato.
 */

const DURATION = 750; // ms
const EDGE = 2; // px di tolleranza ai bordi
const INERTIA_QUIET = 220; // ms senza eventi wheel prima di sbloccare dopo uno scatto
const SETTLE_DELAY = 140; // ms senza scroll per considerare fermo lo scorrimento

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export default function SectionScrollSnap({ sectionId }: { sectionId: string }) {
    useEffect(() => {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
        let animating = false;
        let rafId = 0;
        let lockUntil = 0;
        let lastY = window.scrollY;
        let lastDir = 0;
        let touching = false;
        let settleTimer: ReturnType<typeof setTimeout> | null = null;

        const bounds = () => {
            const s = document.getElementById(sectionId);
            if (!s) return null;
            const top = s.getBoundingClientRect().top + window.scrollY;
            return { top, bottom: top + s.offsetHeight };
        };

        const blocked = () =>
            document.body.style.overflow === 'hidden' || document.documentElement.style.overflow === 'hidden';

        const jump = (y: number) => window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });

        const stop = () => {
            if (rafId) cancelAnimationFrame(rafId);
            rafId = 0;
            animating = false;
        };

        const animateTo = (target: number) => {
            stop();
            const from = window.scrollY;
            if (reduced.matches || Math.abs(target - from) < 1) { jump(target); lastY = target; return; }
            animating = true;
            const t0 = performance.now();
            const step = (now: number) => {
                const p = Math.min(1, (now - t0) / DURATION);
                jump(from + (target - from) * easeInOutCubic(p));
                if (p < 1) rafId = requestAnimationFrame(step);
                else { rafId = 0; animating = false; lastY = window.scrollY; }
            };
            rafId = requestAnimationFrame(step);
        };

        /** Dove andare scorrendo nella direzione dir (1 giù, -1 su) dalla posizione attuale, o null */
        const snapTarget = (dir: number): number | null => {
            const b = bounds();
            if (!b) return null;
            const y = window.scrollY;
            if (y >= b.top - EDGE && y < b.bottom - EDGE) return dir > 0 ? b.bottom : b.top;
            // Dall'inizio della sezione successiva, scorrendo in su si torna alla sezione intera
            if (dir < 0 && Math.abs(y - b.bottom) <= EDGE) return b.top;
            return null;
        };

        /** true se il target sta dentro un elemento che può ancora scorrere in quella direzione */
        const insideScrollable = (target: EventTarget | null, dir: number) => {
            let el = target instanceof Element ? target : null;
            while (el && el !== document.body && el !== document.documentElement) {
                const style = getComputedStyle(el);
                if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) {
                    // overscroll-behavior contain/none (es. la scheda film): lo scorrimento resta lì anche ai bordi
                    if (style.overscrollBehaviorY !== 'auto') return true;
                    if (dir > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true;
                }
                el = el.parentElement;
            }
            return false;
        };

        const onWheel = (e: WheelEvent) => {
            if (e.defaultPrevented || e.ctrlKey || e.metaKey || blocked()) return;
            if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
            const now = performance.now();
            // Durante lo scatto e finché continua l'inerzia del trackpad: niente scorrimento
            if (animating || now < lockUntil) {
                e.preventDefault();
                lockUntil = Math.max(lockUntil, now + INERTIA_QUIET);
                return;
            }
            if (Math.abs(e.deltaY) < 1) return;
            const dir = Math.sign(e.deltaY);
            if (insideScrollable(e.target, dir)) return;
            const target = snapTarget(dir);
            if (target === null || Math.abs(target - window.scrollY) < 1) return;
            e.preventDefault();
            lockUntil = now + (reduced.matches ? 0 : DURATION) + INERTIA_QUIET;
            animateTo(target);
        };

        const onKeyDown = (e: KeyboardEvent) => {
            if (e.defaultPrevented || blocked() || e.altKey || e.ctrlKey || e.metaKey) return;
            // Solo con il focus sulla pagina, non in campi, pulsanti o nella sfera
            if (e.target !== document.body && e.target !== document.documentElement) return;
            let dir = 0;
            if (e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) dir = 1;
            else if (e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) dir = -1;
            if (!dir) return;
            const target = snapTarget(dir);
            if (target === null) return;
            e.preventDefault();
            animateTo(target);
        };

        const settle = () => {
            settleTimer = null;
            if (animating || touching || blocked()) return;
            const b = bounds();
            if (!b) return;
            const y = window.scrollY;
            if (y > b.top + EDGE && y < b.bottom - EDGE) animateTo(lastDir >= 0 ? b.bottom : b.top);
        };

        const onScroll = () => {
            if (animating) return;
            const y = window.scrollY;
            if (y !== lastY) lastDir = Math.sign(y - lastY);
            lastY = y;
            if (settleTimer) clearTimeout(settleTimer);
            settleTimer = setTimeout(settle, SETTLE_DELAY);
        };

        const onTouchStart = () => { touching = true; if (animating) stop(); };
        const onTouchEnd = (e: TouchEvent) => {
            if (e.touches.length > 0) return;
            touching = false;
            if (settleTimer) clearTimeout(settleTimer);
            settleTimer = setTimeout(settle, SETTLE_DELAY);
        };

        window.addEventListener('wheel', onWheel, { passive: false });
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('touchstart', onTouchStart, { passive: true });
        window.addEventListener('touchend', onTouchEnd, { passive: true });
        window.addEventListener('touchcancel', onTouchEnd, { passive: true });
        return () => {
            stop();
            if (settleTimer) clearTimeout(settleTimer);
            window.removeEventListener('wheel', onWheel);
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('touchstart', onTouchStart);
            window.removeEventListener('touchend', onTouchEnd);
            window.removeEventListener('touchcancel', onTouchEnd);
        };
    }, [sectionId]);

    return null;
}
