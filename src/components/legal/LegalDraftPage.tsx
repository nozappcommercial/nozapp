import React from 'react';
import Link from 'next/link';
import { ArrowLeft, AlertTriangle } from 'lucide-react';
import Footer from '@/components/layout/Footer';
import BackToTop from '@/components/layout/BackToTop';

export interface LegalSection {
    id: string;
    title: string;
    /** Indicazioni su cosa scrivere: NON è testo legale */
    notes: string[];
}

/**
 * LEGAL DRAFT PAGE
 * ----------------
 * Struttura comune per Privacy e Cookie policy (decisione D4).
 * Contiene solo i titoli delle sezioni e note su cosa andrà scritto, con un avviso
 * visibile "Bozza — testo da far verificare". Il testo legale definitivo va redatto
 * e verificato da un professionista prima di rimuovere l'avviso.
 */
export default function LegalDraftPage({
    eyebrow,
    title,
    intro,
    sections,
    lastUpdate,
}: {
    eyebrow: string;
    title: React.ReactNode;
    intro: string;
    sections: LegalSection[];
    lastUpdate: string;
}) {
    return (
        <main className="min-h-screen bg-[#faf7f2] font-cormorant selection:bg-[var(--gold)]/20 relative">
            <header className="pt-[calc(env(safe-area-inset-top)+3rem)] pb-8 px-8 md:px-16 lg:px-24 max-w-5xl mx-auto">
                <Link
                    href="/"
                    className="inline-flex items-center gap-2 text-[10px] font-fragment uppercase tracking-[0.4em] opacity-40 hover:opacity-100 transition-opacity group"
                >
                    <ArrowLeft size={12} className="group-hover:-translate-x-1 transition-transform" />
                    Torna a NoZapp
                </Link>
            </header>

            <section className="px-8 md:px-16 lg:px-24 max-w-5xl mx-auto pb-24 space-y-12">
                <div
                    role="note"
                    className="flex items-start gap-4 p-6 rounded-sm border-2 border-dashed border-[var(--ember)]/40 bg-[var(--ember)]/[0.04]"
                >
                    <AlertTriangle className="shrink-0 text-[var(--ember)]" size={22} strokeWidth={1.5} />
                    <div className="space-y-1">
                        <p className="font-fragment text-[11px] uppercase tracking-[0.3em] text-[var(--ember)]">
                            Bozza — testo da far verificare
                        </p>
                        <p className="text-lg leading-relaxed opacity-70">
                            Questa pagina contiene solo la struttura delle sezioni. Il testo definitivo non è
                            ancora stato redatto né verificato e non costituisce un&apos;informativa valida.
                        </p>
                    </div>
                </div>

                <div className="space-y-6">
                    <p className="font-fragment text-[10px] md:text-[12px] uppercase tracking-[0.5em] text-[var(--gold)]">{eyebrow}</p>
                    <h1 className="text-6xl md:text-8xl font-light leading-[0.9] tracking-tight text-[#1a1a1a]">{title}</h1>
                    <p className="text-2xl font-light leading-relaxed text-[#1a1a1a]/60 max-w-3xl">{intro}</p>
                    <p className="font-fragment text-[10px] uppercase tracking-[0.3em] opacity-40">Ultimo aggiornamento della struttura: {lastUpdate}</p>
                </div>

                <nav aria-label="Indice" className="border-y border-black/5 py-6">
                    <ol className="grid grid-cols-1 md:grid-cols-2 gap-2 font-fragment text-[11px] uppercase tracking-[0.2em]">
                        {sections.map((s, i) => (
                            <li key={s.id}>
                                <a href={`#${s.id}`} className="opacity-60 hover:opacity-100 hover:text-[var(--gold)]">
                                    {i + 1}. {s.title}
                                </a>
                            </li>
                        ))}
                    </ol>
                </nav>

                <div className="space-y-14">
                    {sections.map((s, i) => (
                        <section key={s.id} id={s.id} className="space-y-4 scroll-mt-24">
                            <h2 className="text-3xl md:text-4xl font-light">{i + 1}. {s.title}</h2>
                            <div className="p-5 rounded-sm bg-black/[0.03] border border-black/5">
                                <p className="font-fragment text-[9px] uppercase tracking-[0.3em] opacity-40 mb-3">Da redigere · contenuti previsti</p>
                                <ul className="list-disc pl-5 space-y-1.5 text-lg leading-relaxed opacity-70">
                                    {s.notes.map(n => <li key={n}>{n}</li>)}
                                </ul>
                            </div>
                        </section>
                    ))}
                </div>
            </section>

            <Footer />
            <BackToTop />
        </main>
    );
}
