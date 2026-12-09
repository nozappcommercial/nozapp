'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, MapPin, Share } from 'lucide-react';
import { sharePage, useBack } from './useBack';
import styles from './FilmChrome.module.css';

/** Avanzamento 0..1 della barra tra 190 e 240px di scroll (la barra diventa carta piena) */
const SOLID_FROM = 190;
const SOLID_TO = 240;

/**
 * Barra e CTA delle pagine con immagine (scheda film).
 * In cima: due bottoni tondi flottanti sopra la foto, niente testo.
 * Dopo ~230px: bottoni senza capsula, barra di carta con il titolo al centro.
 * In basso: la CTA "Trova un cinema vicino", sopra l'home indicator e la toolbar di Safari.
 */
export default function FilmChrome({ title, parent, ctaHref }: { title: string; parent: string; ctaHref: string }) {
    const ref = useRef<HTMLElement>(null);
    const back = useBack(parent);
    const [copied, setCopied] = useState(false);
    const [footerOn, setFooterOn] = useState(false);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        let frame = 0;
        const update = () => {
            frame = 0;
            const p = Math.min(1, Math.max(0, (window.scrollY - SOLID_FROM) / (SOLID_TO - SOLID_FROM)));
            el.style.setProperty('--p', p.toFixed(3));
        };
        const onScroll = () => {
            if (!frame) frame = requestAnimationFrame(update);
        };
        const onFooter = (e: Event) => setFooterOn(Boolean((e as CustomEvent<boolean>).detail));
        update();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('footer-visibility', onFooter);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('footer-visibility', onFooter);
        };
    }, []);

    return (
        <>
            <header ref={ref} className={styles.bar}>
                <div className={styles.row}>
                    <button type="button" onClick={back} className={`${styles.round} pressable-icon`} aria-label="Indietro">
                        <ArrowLeft size={20} strokeWidth={1.6} aria-hidden />
                    </button>
                    <span className={styles.title}>{title}</span>
                    <button
                        type="button"
                        className={`${styles.round} pressable-icon`}
                        aria-label={copied ? 'Link copiato' : 'Condividi'}
                        onClick={async () => {
                            if ((await sharePage(title)) === 'copied') {
                                setCopied(true);
                                window.setTimeout(() => setCopied(false), 1800);
                            }
                        }}
                    >
                        <Share size={18} strokeWidth={1.6} aria-hidden />
                        {copied && <span className={styles.toast} role="status">Link copiato</span>}
                    </button>
                </div>
            </header>

            <Link
                href={ctaHref}
                className={`${styles.cta} ${footerOn ? styles.ctaHidden : ''} pressable`}
                aria-hidden={footerOn || undefined}
                tabIndex={footerOn ? -1 : undefined}
            >
                <MapPin size={16} aria-hidden /> Trova un cinema vicino
            </Link>
        </>
    );
}

/** Immagine hero con parallasse: trasla di scrollY × 0.4 finché è in vista */
export function ParallaxHero({ children, className }: { children: React.ReactNode; className?: string }) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const el = ref.current;
        if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        let frame = 0;
        const update = () => {
            frame = 0;
            const y = window.scrollY;
            if (y > window.innerHeight * 1.2) return;
            el.style.transform = `translate3d(0, ${(y * 0.4).toFixed(1)}px, 0)`;
        };
        const onScroll = () => {
            if (!frame) frame = requestAnimationFrame(update);
        };
        update();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('scroll', onScroll);
        };
    }, []);
    return (
        <div ref={ref} className={className} style={{ willChange: 'transform' }}>
            {children}
        </div>
    );
}
