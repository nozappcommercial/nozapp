import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowLeft, Sparkles } from 'lucide-react';
import ScrollReveal from '@/components/animations/ScrollReveal';
import Footer from '@/components/layout/Footer';
import BackToTop from '@/components/layout/BackToTop';

// TODO (D3): riattivare la griglia del team quando ci saranno nomi, ruoli e foto reali.
// Struttura prevista per ogni membro: { name, role, bio, email?, url? }.
// Finché la lista è vuota la sezione non viene mostrata (niente placeholder "Nome Cognome").
const teamMembers: { name: string; role: string; bio: string }[] = [];

export const metadata: Metadata = {
    title: 'Redazione',
    description: 'La redazione di NoZapp: critici e curatori che costruiscono il grafo editoriale dei film.',
    alternates: { canonical: '/redazione' },
};

export default function RedazionePage() {
    return (
        <main className="min-h-screen bg-[#faf7f2] font-cormorant selection:bg-[var(--gold)]/20 relative">
            {/* Minimal Header */}
            <header className="pt-[calc(env(safe-area-inset-top)+3rem)] pb-12 px-8 md:px-16 lg:px-24 max-w-7xl mx-auto">
                <Link 
                    href="/sphere" 
                    className="inline-flex items-center gap-2 text-[10px] font-fragment uppercase tracking-[0.4em] opacity-60 hover:opacity-100 transition-opacity group"
                >
                    <ArrowLeft size={12} className="group-hover:-translate-x-1 transition-transform" /> 
                    Torna alla Sfera
                </Link>
            </header>

            {/* Intro Hero */}
            <section className="px-8 md:px-16 lg:px-24 max-w-7xl mx-auto py-20 md:py-32 space-y-12">
                <div className="space-y-6">
                    <ScrollReveal delay={0.1}>
                        <h4 className="font-fragment text-[10px] md:text-[12px] uppercase tracking-[0.5em] text-[var(--gold)]">
                            Dietro lo <span className="opacity-50 italic">Schermo</span>
                        </h4>
                    </ScrollReveal>
                    <ScrollReveal delay={0.2} y={50}>
                        <h1 className="text-6xl md:text-8xl lg:text-9xl font-light leading-[0.85] tracking-tight text-[#1a1a1a]">
                            La nostra <br /> <em className="italic font-serif">Redazione.</em>
                        </h1>
                    </ScrollReveal>
                </div>
                <ScrollReveal delay={0.4} y={40}>
                    <p className="text-2xl md:text-4xl font-light leading-relaxed text-[#1a1a1a]/60 max-w-4xl">
                        Un collettivo di sognatori, critici e designer uniti da un&apos;unica missione: restituire al cinema la sua dignità visiva.
                    </p>
                </ScrollReveal>
            </section>

            {/* Team Grid (nascosta finché teamMembers è vuoto, vedi TODO sopra) */}
            {teamMembers.length > 0 && (
                <section className="px-8 md:px-16 lg:px-24 max-w-7xl mx-auto py-20 md:py-32 grid grid-cols-1 md:grid-cols-2 gap-x-16 gap-y-24">
                    {teamMembers.map((member, i) => (
                        <ScrollReveal key={member.name} delay={0.2 + (i * 0.1)} y={60}>
                            <div className="space-y-4">
                                <h3 className="text-3xl md:text-5xl font-light">{member.name}</h3>
                                <p className="font-fragment text-[10px] uppercase tracking-[0.3em] opacity-40">{member.role}</p>
                                <p className="text-xl leading-relaxed text-[#1a1a1a]/70 max-w-md">{member.bio}</p>
                            </div>
                        </ScrollReveal>
                    ))}
                </section>
            )}

            {/* Call to action */}
            <ScrollReveal className="px-8 md:px-16 lg:px-24 max-w-7xl mx-auto py-20 mb-20 text-center space-y-12">
                <div className="flex justify-center">
                    <Sparkles className="text-[var(--gold)] opacity-40" size={32} strokeWidth={1} />
                </div>
                <h2 className="text-3xl md:text-5xl font-light">Vuoi unirti alla nostra visione?</h2>
                <div className="flex justify-center">
                    <Link 
                        href="/contatti" 
                        className="px-12 py-4 bg-black text-white text-[10px] font-fragment uppercase tracking-[0.4em] rounded-full hover:bg-[var(--gold)] transition-all duration-500"
                    >
                        Invia la tua candidatura
                    </Link>
                </div>
            </ScrollReveal>

            <Footer />
            <BackToTop />
        </main>
    );
}
