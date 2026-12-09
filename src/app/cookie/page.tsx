import type { Metadata } from 'next';
import LegalDraftPage, { type LegalSection } from '@/components/legal/LegalDraftPage';

export const metadata: Metadata = {
    title: 'Cookie',
    description: 'Cookie policy di NoZapp (bozza in fase di verifica).',
    alternates: { canonical: '/cookie' },
    robots: { index: false }, // bozza: non indicizzare finché il testo non è verificato
};

// D4: solo struttura delle sezioni. NON inserire qui testo legale non verificato.
const sections: LegalSection[] = [
    { id: 'cosa-sono', title: 'Cosa sono i cookie', notes: ['Definizione di cookie e tecnologie simili (local storage)'] },
    { id: 'tecnici', title: 'Cookie tecnici', notes: ['Sessione di accesso (cookie di Supabase Auth)', 'Sessione del pannello amministratore (admin_session)', 'Finalità e durata di ciascuno'] },
    { id: 'analitici', title: 'Cookie e strumenti analitici', notes: ['Vercel Analytics e Speed Insights: dati raccolti e se richiedono consenso'] },
    { id: 'terze-parti', title: 'Contenuti di terze parti', notes: ['Video incorporati (es. YouTube) e relativi cookie'] },
    { id: 'gestione', title: 'Come gestire i cookie', notes: ['Impostazioni del browser', 'Eventuale banner o pannello delle preferenze'] },
    { id: 'contatti', title: 'Contatti', notes: ['Riferimento al titolare indicato nella Privacy Policy'] },
];

export default function CookiePage() {
    return (
        <LegalDraftPage
            eyebrow="Informativa"
            barTitle="Cookie Policy"
            title={<>Cookie <em className="italic font-serif">Policy</em></>}
            intro="Quali cookie usa NoZapp e come puoi gestirli."
            sections={sections}
            lastUpdate="26-11-2026"
        />
    );
}
