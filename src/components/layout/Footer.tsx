"use client";
import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useIsStandalone } from '@/lib/use-standalone';

/**
 * FOOTER DEL SITO
 * ---------------
 * Nel browser chiude la pagina come il manifesto: una frase, un solo invito ("Entra nella
 * sfera") e una riga di servizio. Nell'app installata (PWA) non c'è: manifesto, contatti e
 * privacy stanno nel Profilo.
 * Segnala quando è visibile (evento 'footer-visibility'): barra e CTA fisse si fanno da parte.
 */

const SERVICE_LINKS = [
    { name: 'Redazione', href: '/redazione' },
    { name: 'Archivio', href: '/archivio' },
    { name: 'Contatti', href: '/contatti' },
    { name: 'Privacy', href: '/privacy' },
    { name: 'Cookie', href: '/cookie' },
];

export default function Footer() {
    const standalone = useIsStandalone();
    const footerRef = useRef<HTMLElement>(null);

    useEffect(() => {
        const el = footerRef.current;
        if (!el) return;
        const observer = new IntersectionObserver(
            ([entry]) => window.dispatchEvent(new CustomEvent('footer-visibility', { detail: entry.isIntersecting })),
            { threshold: 0.05 }
        );
        observer.observe(el);
        return () => {
            observer.disconnect();
            window.dispatchEvent(new CustomEvent('footer-visibility', { detail: false }));
        };
    }, [standalone]);

    if (standalone) return null;

    return (
        <footer
            ref={footerRef}
            // Il fondo scuro prosegue sotto la barra di Safari / home indicator (safe area)
            className="bg-[#1B1817] text-[#F8F6F1] w-full px-6 md:px-16 pt-20 md:pt-28 pb-[calc(2rem+env(safe-area-inset-bottom))]"
        >
            <div className="max-w-5xl mx-auto">
                <p className="font-fragment text-[11px] uppercase tracking-[0.12em] text-[#C9A54A]">Manifesto</p>
                <p className="mt-5 font-cormorant italic font-light text-[38px] leading-[1.1] max-w-3xl">
                    NoZapp nasce dal desiderio di rallentare. Noi scegliamo la profondità.
                </p>
                <Link
                    href="/sphere"
                    prefetch={false}
                    className="pressable mt-10 inline-flex items-center gap-2 min-h-[54px] px-7 rounded-full bg-[#F8F6F1] text-[#1E1514] font-fragment text-[13px] tracking-[0.06em]"
                >
                    Entra nella sfera <span aria-hidden>→</span>
                </Link>

                <nav
                    aria-label="Link di servizio"
                    className="mt-20 pt-6 border-t border-white/10 flex flex-wrap items-center gap-x-1 gap-y-1 font-fragment text-[11px] text-white/70"
                >
                    {SERVICE_LINKS.map((link, i) => (
                        <React.Fragment key={link.href}>
                            {i > 0 && <span aria-hidden className="text-white/30">·</span>}
                            <Link
                                href={link.href}
                                // Niente prefetch: per chi non ha fatto login alcune pagine rispondono con un redirect
                                prefetch={false}
                                className="inline-flex items-center min-h-[44px] px-1.5 hover:text-white transition-colors"
                            >
                                {link.name}
                            </Link>
                        </React.Fragment>
                    ))}
                    <span aria-hidden className="text-white/30">·</span>
                    <span className="px-1.5">© {new Date().getFullYear()}</span>
                </nav>
            </div>
        </footer>
    );
}
