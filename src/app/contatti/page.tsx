import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowLeft } from 'lucide-react';
import { CONTACT_EMAILS } from '@/lib/site-contacts';
import ScrollReveal from '@/components/animations/ScrollReveal';
import Footer from '@/components/layout/Footer';
import BackToTop from '@/components/layout/BackToTop';

export const metadata: Metadata = {
    title: 'Contatti',
    description: 'Scrivi a NoZapp: collaborazioni commerciali e proposte editoriali per la redazione.',
    alternates: { canonical: '/contatti' },
};

/** Se l'indirizzo non sta su una riga va a capo dopo la "@", non a metà parola (prima: "gmail.c / om") */
function emailWithBreak(email: string) {
    const at = email.indexOf('@');
    if (at < 0) return email;
    return <>{email.slice(0, at + 1)}<wbr />{email.slice(at + 1)}</>;
}

export default function ContattiPage() {
    return (
        <main className="min-h-screen bg-[#faf7f2] font-cormorant selection:bg-gold/20 relative">
            {/* Minimal Header */}
            <header className="pt-[calc(env(safe-area-inset-top)+3rem)] pb-12 px-8 md:px-16 lg:px-24 max-w-7xl mx-auto">
                <Link 
                    href="/sphere"
                    prefetch={false} 
                    className="inline-flex items-center gap-2 text-[10px] font-fragment uppercase tracking-[0.12em] opacity-60 hover:opacity-100 transition-opacity group"
                >
                    <ArrowLeft size={12} className="group-hover:-translate-x-1 transition-transform" /> 
                    Torna alla Sfera
                </Link>
            </header>

            {/* Content Section */}
            <section className="px-8 md:px-16 lg:px-24 max-w-7xl mx-auto py-20 md:py-32 grid grid-cols-1 lg:grid-cols-2 gap-24">
                <div className="space-y-12">
                    <div className="space-y-6">
                        <ScrollReveal delay={0.1}>
                            <h4 className="font-fragment text-[10px] md:text-[12px] uppercase tracking-[0.12em] text-[var(--gold)]">
                                Mettiamoci in <span className="opacity-50 italic">Contatto</span>
                            </h4>
                        </ScrollReveal>
                        <ScrollReveal delay={0.2} y={50}>
                            <h1 className="text-6xl md:text-8xl lg:text-9xl font-light leading-[0.85] tracking-tight text-[#1a1a1a]">
                                Canali di <br /> <em className="italic font-serif">Dialogo.</em>
                            </h1>
                        </ScrollReveal>
                    </div>
                    
                    <ScrollReveal delay={0.4} y={30}>
                        <p className="text-2xl md:text-3xl font-light leading-relaxed text-[#1a1a1a]/60 max-w-xl">
                            Hai un&apos;idea, una proposta di collaborazione o semplicemente vuoi scambiare due parole sul cinema? Siamo qui per ascoltare.
                        </p>
                    </ScrollReveal>

                    <div className="space-y-8 pt-8">
                        <ScrollReveal delay={0.5} y={20} className="group space-y-2">
                            <p className="font-fragment text-[9px] uppercase tracking-[0.12em] opacity-40">Collaborazioni commerciali</p>
                            <a href={`mailto:${CONTACT_EMAILS.commercial}`} className="text-[clamp(1.375rem,6.4vw,1.875rem)] md:text-4xl font-light hover:text-[var(--gold)] transition-colors duration-500 break-words">{emailWithBreak(CONTACT_EMAILS.commercial)}</a>
                        </ScrollReveal>
                        <ScrollReveal delay={0.6} y={20} className="group space-y-2">
                            <p className="font-fragment text-[9px] uppercase tracking-[0.12em] opacity-40">Proposte editoriali · Redazione</p>
                            <a href={`mailto:${CONTACT_EMAILS.editorial}`} className="text-[clamp(1.375rem,6.4vw,1.875rem)] md:text-4xl font-light hover:text-[var(--gold)] transition-colors duration-500 break-words">{emailWithBreak(CONTACT_EMAILS.editorial)}</a>
                        </ScrollReveal>
                    </div>
                </div>

                {/* Right side - Social links / Dummy Form */}
                <ScrollReveal delay={0.4} className="bg-white/40 p-12 md:p-16 rounded-sm ring-1 ring-black/5 flex flex-col justify-between space-y-16">
                    {/* TODO (D3): riattivare il "Social Hub" (Instagram, Letterboxd, Twitter, Substack)
                        quando ci saranno URL reali dei profili. Nascosto per non mostrare link morti. */}
                    <div className="space-y-6">
                        <h3 className="text-2xl font-fragment uppercase tracking-[0.12em] opacity-30">Scrivici</h3>
                        <p className="text-xl font-light leading-relaxed opacity-70">
                            Per proposte di articoli, segnalazioni e candidature scrivi alla redazione.
                            Per partnership e collaborazioni usa l&apos;indirizzo commerciale.
                        </p>
                    </div>

                    <div className="p-8 bg-black/[0.02] border border-black/5 rounded-sm">
                        <p className="text-sm font-light opacity-60 leading-relaxed italic">
                            NoZapp è un progetto indipendente e autogestito. Rispondiamo a ogni singola email e messaggio non appena lo schermo ce lo permette. Grazie per la pazienza e la visione.
                        </p>
                    </div>
                </ScrollReveal>
            </section>

            <Footer />
            <BackToTop />
        </main>
    );
}
