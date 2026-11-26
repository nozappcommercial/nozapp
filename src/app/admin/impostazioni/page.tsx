import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Shield, Clock, Lock } from 'lucide-react';
import { ADMIN_SESSION_MAX_AGE_SECONDS } from '@/lib/admin-session';

/**
 * IMPOSTAZIONI (sola lettura)
 * ---------------------------
 * La pagina mostrava valori dimostrativi e fuorvianti (MFA "disattivato", sessione 24 ore).
 * Ora riporta solo i parametri reali, non modificabili da qui.
 * La voce è nascosta dalla dashboard: la pagina resta raggiungibile solo via URL.
 * TODO: riattivare la card in src/app/admin/page.tsx quando ci saranno impostazioni reali.
 */
export default function AdminSettingsPage() {
    const sessionHours = ADMIN_SESSION_MAX_AGE_SECONDS / 3600;

    const items = [
        {
            icon: Shield,
            label: 'Verifica OTP per il pannello',
            value: 'Sempre attiva',
            detail: 'Ogni accesso a /admin richiede un codice monouso inviato via email.',
        },
        {
            icon: Clock,
            label: 'Durata sessione amministratore',
            value: `${sessionHours} ${sessionHours === 1 ? 'ora' : 'ore'}`,
            detail: 'Dopo la scadenza viene richiesto un nuovo codice OTP.',
        },
        {
            icon: Lock,
            label: 'Cookie di sessione admin',
            value: 'Firmato (HMAC-SHA256)',
            detail: 'Legato all’utente che ha verificato l’OTP; httpOnly, sameSite lax.',
        },
    ];

    return (
        <div className="space-y-12 animate-in fade-in duration-700">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-black/5">
                <div className="space-y-1">
                    <Link href="/admin" className="inline-flex items-center gap-2 text-[10px] font-fragment uppercase tracking-widest text-black/40 hover:text-black transition-colors">
                        <ArrowLeft size={12} /> Dashboard
                    </Link>
                    <h1 className="text-4xl font-light tracking-tight">Impostazioni <span className="italic font-serif">Sistema</span></h1>
                    <p className="text-black/40 max-w-md">Parametri di sicurezza attivi in NoZapp. Valori reali, in sola lettura.</p>
                </div>
                <div className="px-4 py-2 bg-black/5 rounded-full text-[9px] font-mono text-black/40 uppercase tracking-widest">
                    sola lettura
                </div>
            </div>

            <dl className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {items.map(item => (
                    <div key={item.label} className="p-6 rounded-[28px] ring-1 ring-black/5 bg-white space-y-3">
                        <item.icon size={18} strokeWidth={1.5} className="text-[var(--gold)]" />
                        <dt className="text-[10px] font-fragment uppercase tracking-widest opacity-50">{item.label}</dt>
                        <dd className="text-2xl font-light">{item.value}</dd>
                        <dd className="text-[13px] opacity-40 leading-relaxed">{item.detail}</dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}
