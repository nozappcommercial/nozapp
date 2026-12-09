"use client";
import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

export default function Footer() {
    const footerRef = useRef<HTMLElement>(null);

    // TODO (D3): riattivare le icone social (Instagram, Letterboxd, Twitter) quando ci
    // saranno gli URL reali dei profili. Oggi sono nascoste per non mostrare link a "#".

    const footerLinks = [
        { name: 'Manifesto', href: '/manifesto' },
        { name: 'Redazione', href: '/redazione' },
        { name: 'Archivio', href: '/archivio' },
        { name: 'Contatti', href: '/contatti' },
    ];

    const legalLinks = [
        { name: 'Privacy', href: '/privacy' },
        { name: 'Cookie', href: '/cookie' },
    ];

    // Intersection Observer: segnala all'Header quando il footer scuro è visibile, così la
    // nav (barra in basso su mobile, colonna laterale chiara su desktop) si nasconde e non
    // si sovrappone al footer. Evento dedicato, distinto da hide/show-header dei modali.
    useEffect(() => {
        const observer = new IntersectionObserver(
            ([entry]) => {
                window.dispatchEvent(new CustomEvent('footer-visibility', { detail: entry.isIntersecting }));
            },
            { threshold: 0.05 }
        );

        if (footerRef.current) observer.observe(footerRef.current);
        return () => {
            observer.disconnect();
            window.dispatchEvent(new CustomEvent('footer-visibility', { detail: false }));
        };
    }, []);

    return (
        <footer 
            ref={footerRef}
            // Il fondo scuro prosegue sotto la barra di Safari / home indicator (safe area)
            className="bg-[#1a1a1a] text-white/90 w-full pt-16 md:pt-24 pb-[calc(2rem+env(safe-area-inset-bottom))] md:pb-[calc(3rem+env(safe-area-inset-bottom))] px-6 md:px-16" 
            style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
        >
            <div className="max-w-7xl mx-auto">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 mb-12 md:mb-20">
                    
                    {/* Brand & Mission */}
                    <div className="lg:col-span-5 space-y-6 md:space-y-8">
                        <div className="space-y-3 md:space-y-4">
                            <h2 className="text-3xl md:text-5xl font-light tracking-tight leading-none">
                                NoZapp <em className="text-[var(--gold)] italic">Sphere</em>
                            </h2>
                            <p className="font-fragment text-[10px] md:text-[11px] tracking-[0.12em] uppercase text-white/60">
                                Esplorazione visiva del cinema · Dal 1990 ad oggi
                            </p>
                        </div>
                        <p className="text-lg md:text-2xl font-light italic leading-relaxed opacity-60 max-w-md">
                            Un ecosistema digitale dedicato alla scoperta del linguaggio cinematografico attraverso la visione e l&apos;approfondimento.
                        </p>
                    </div>

                    {/* Navigation Links */}
                    <div className="lg:col-span-3 space-y-6 md:space-y-8">
                        <h4 className="font-fragment text-[10px] uppercase tracking-[0.12em] text-white/55">Navigazione</h4>
                        <nav className="flex flex-col gap-3 md:gap-4" aria-label="Navigazione del sito">
                            {footerLinks.map((link) => (
                                <Link 
                                    key={link.name} 
                                    href={link.href}
                                    // Niente prefetch: per chi non ha fatto login le pagine riservate
                                    // rispondono con un redirect a /login (richieste inutili e abortite)
                                    prefetch={false}
                                    className="text-xl md:text-3xl font-light hover:text-[var(--gold)] transition-colors inline-flex items-center gap-2 group"
                                >
                                    {link.name}
                                    <ArrowUpRight size={16} className="opacity-0 -translate-y-1 translate-x-1 group-hover:opacity-100 group-hover:translate-y-0 group-hover:translate-x-0 transition-all duration-300" />
                                </Link>
                            ))}
                        </nav>
                    </div>

                    {/* Social & Newsletter: nascosti finché non ci sono URL reali e un servizio newsletter.
                        TODO (D3): riattivare il blocco "Seguici" (icone social) e il blocco "Newsletter"
                        (serve un form collegato a un servizio di invio) in questa colonna. */}
                    <div className="lg:col-span-4 space-y-6 md:space-y-8">
                        <h4 className="font-fragment text-[10px] uppercase tracking-[0.12em] text-white/55">Informazioni</h4>
                        <nav className="flex flex-col gap-3 md:gap-4" aria-label="Informazioni legali">
                            {legalLinks.map((link) => (
                                <Link
                                    key={link.name}
                                    href={link.href}
                                    className="text-xl md:text-2xl font-light hover:text-[var(--gold)] transition-colors"
                                >
                                    {link.name}
                                </Link>
                            ))}
                        </nav>
                    </div>
                </div>

                {/* Lower Footer */}
                <div className="pt-8 md:pt-12 border-t border-white/5 flex flex-col md:flex-row justify-between items-center gap-4 md:gap-6 text-center md:text-left">
                    {/* Contrasto leggibile sul fondo scuro (prima opacità 30% su testo da 8px).
                        Privacy e Cookie sono già nella colonna "Informazioni": niente doppioni qui. */}
                    <div className="font-fragment text-[10px] uppercase tracking-[0.12em] text-white/55">
                        © {new Date().getFullYear()} NoZapp. <br className="md:hidden" /> Tutti i diritti riservati.
                    </div>
                    <div className="font-fragment text-[10px] tracking-[0.15em] italic text-white/45">
                        handcrafted by NoZapp
                    </div>
                </div>
            </div>
        </footer>
    );
}
