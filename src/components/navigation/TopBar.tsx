'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Share } from 'lucide-react';
import { sharePage, useBack } from './useBack';
import styles from './TopBar.module.css';

/**
 * TOP BAR delle pagine di testo (articolo, manifesto, contatti, privacy, cookie, archivio).
 * Indietro a sinistra; al centro il nome della sezione che, scorrendo, lascia il posto al
 * titolo della pagina; a destra la condivisione. Sul bordo inferiore la linea di lettura.
 * Lo scroll scrive solo due variabili CSS (--p e --read): niente re-render di React.
 */
export default function TopBar({
    section,
    title,
    parent,
    share = true,
}: {
    /** Sezione di provenienza, es. "Redazione" */
    section: string;
    /** Titolo della pagina, compare dopo ~110px di scroll */
    title: string;
    /** Dove andare se non c'è una pagina precedente nell'app */
    parent: string;
    share?: boolean;
}) {
    const ref = useRef<HTMLElement>(null);
    const back = useBack(parent);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        let frame = 0;
        const update = () => {
            frame = 0;
            const y = window.scrollY;
            const max = document.documentElement.scrollHeight - window.innerHeight;
            const p = Math.min(1, Math.max(0, (y - 70) / 80));
            el.style.setProperty('--p', p.toFixed(3));
            el.style.setProperty('--read', max > 0 ? Math.min(1, y / max).toFixed(4) : '0');
        };
        const onScroll = () => {
            if (!frame) frame = requestAnimationFrame(update);
        };
        update();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll, { passive: true });
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onScroll);
        };
    }, []);

    return (
        <header ref={ref} className={styles.bar}>
            <div className={styles.row}>
                <button type="button" onClick={back} className={`${styles.icon} pressable-icon`} aria-label="Indietro">
                    <ArrowLeft size={20} strokeWidth={1.6} aria-hidden />
                </button>
                <div className={styles.center}>
                    <span className={styles.section} aria-hidden>{section}</span>
                    <span className={styles.title}>{title}</span>
                </div>
                {share ? (
                    <button
                        type="button"
                        className={`${styles.icon} pressable-icon`}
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
                ) : (
                    <span />
                )}
            </div>
            <span className={styles.progress} aria-hidden />
        </header>
    );
}
