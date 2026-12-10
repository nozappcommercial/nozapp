'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

/**
 * Link "indietro" della pagina del film.
 * Se l'utente è arrivato cliccando dentro l'app (`?da=…`) torna indietro nella cronologia:
 * la sfera o /cinema riappaiono come le aveva lasciate, senza ricaricare il grafo.
 * Aperta da un link esterno o da un segnalibro, la pagina va all'indirizzo di ripiego.
 * Serve soprattutto nella PWA, che non ha il pulsante indietro del browser.
 */
export default function BackLink({ href, label, fromApp }: { href: string; label: string; fromApp: boolean }) {
    const router = useRouter();
    return (
        <Link
            href={href}
            onClick={e => {
                if (fromApp && window.history.length > 1) {
                    e.preventDefault();
                    router.back();
                }
            }}
            className="inline-flex items-center gap-2 min-h-[44px] text-[10px] font-fragment uppercase tracking-[0.4em] opacity-70 hover:opacity-100 transition-opacity"
        >
            ⇠ {label}
        </Link>
    );
}
