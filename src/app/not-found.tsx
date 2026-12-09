import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Pagina non trovata',
    robots: { index: false },
};

/** Pagina 404 nello stile del sito (sostituisce quella predefinita di Next, in inglese) */
export default function NotFound() {
    return (
        <main className="min-h-screen bg-[#faf7f2] font-cormorant flex items-center justify-center px-8">
            <div className="max-w-xl text-center space-y-8">
                <p className="font-fragment text-[11px] uppercase tracking-[0.12em] text-[var(--gold)]">Errore 404</p>
                <h1 className="text-6xl md:text-8xl font-light leading-[0.9] tracking-tight text-[#1a1a1a]">
                    Fuori <em className="italic">campo</em>
                </h1>
                <p className="text-2xl font-light leading-relaxed text-[#1a1a1a]/70">
                    La pagina che cerchi non esiste o è stata spostata.
                </p>
                <div className="flex flex-wrap justify-center gap-4 pt-4">
                    <Link
                        href="/sphere"
                        className="px-8 py-3 bg-black text-white text-[11px] font-fragment uppercase tracking-[0.12em] rounded-full hover:bg-[var(--gold)] transition-colors duration-500"
                    >
                        Torna alla Sfera
                    </Link>
                    <Link
                        href="/archivio"
                        className="px-8 py-3 border border-black/15 text-[11px] font-fragment uppercase tracking-[0.12em] rounded-full hover:border-black/40 transition-colors duration-500"
                    >
                        Archivio
                    </Link>
                </div>
            </div>
        </main>
    );
}
