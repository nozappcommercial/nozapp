import type { Metadata } from 'next';
import LegalDraftPage, { type LegalSection } from '@/components/legal/LegalDraftPage';

export const metadata: Metadata = {
    title: 'Privacy',
    description: 'Informativa sul trattamento dei dati personali di NoZapp (bozza in fase di verifica).',
    alternates: { canonical: '/privacy' },
    robots: { index: false }, // bozza: non indicizzare finché il testo non è verificato
};

// D4: solo struttura delle sezioni. NON inserire qui testo legale non verificato.
const sections: LegalSection[] = [
    { id: 'titolare', title: 'Titolare del trattamento', notes: ['Identità e dati di contatto del titolare', 'Eventuale DPO / referente privacy'] },
    { id: 'dati', title: 'Dati raccolti', notes: ['Dati dell’account (email, credenziali gestite da Supabase Auth)', 'Dati facoltativi del profilo: data di nascita, genere, paese', 'Preferenze: film valutati, pilastri, abbonamenti streaming, interazioni Visto/Mi piace/Ignora', 'Dati tecnici: log di sicurezza, indirizzo IP, letture degli articoli', 'Posizione approssimativa (solo su /cinema e solo se l’utente la concede): usata nel browser per calcolare le distanze dalle sale, non inviata ai server né conservata'] },
    { id: 'finalita', title: 'Finalità e basi giuridiche', notes: ['Erogazione del servizio e della Sfera personalizzata', 'Statistiche aggregate per la redazione', 'Sicurezza e prevenzione degli abusi'] },
    { id: 'conservazione', title: 'Tempi di conservazione', notes: ['Durata per ciascuna categoria di dati', 'Cancellazione alla chiusura dell’account'] },
    { id: 'destinatari', title: 'Destinatari e fornitori', notes: ['Fornitori di hosting e database (es. Vercel, Supabase)', 'Servizi di analisi e rate limiting (es. Vercel Analytics, Upstash)', 'Fonti di dati pubblici senza dati degli utenti: TMDB (film in sala), OpenStreetMap (elenco delle sale)', 'Eventuali trasferimenti fuori dallo Spazio Economico Europeo'] },
    { id: 'diritti', title: 'Diritti dell’interessato', notes: ['Accesso, rettifica, cancellazione, limitazione, portabilità, opposizione', 'Come esercitarli e reclamo all’autorità di controllo'] },
    { id: 'minori', title: 'Minori', notes: ['Età minima per l’iscrizione e gestione dei dati dei minori'] },
    { id: 'modifiche', title: 'Modifiche all’informativa', notes: ['Come vengono comunicati gli aggiornamenti'] },
];

export default function PrivacyPage() {
    return (
        <LegalDraftPage
            eyebrow="Informativa"
            barTitle="Privacy Policy"
            title={<>Privacy <em className="italic font-serif">Policy</em></>}
            intro="Come NoZapp tratta i dati personali di chi usa il sito e l'app."
            sections={sections}
            lastUpdate="26-11-2026"
        />
    );
}
