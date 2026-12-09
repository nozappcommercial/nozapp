"use client";
import { resetSphereOnboarding } from '@/components/sphere-v2/SphereCoachmark';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { version } from '../../../package.json';
import { saveProfileMetadata } from '@/lib/actions/profile_actions';
import { createClient } from '@/lib/supabase/client';
import { getAdminStatus } from '@/lib/supabase/auth-client';

/** true se l'utente è amministratore: l'accesso all'area admin sta nel profilo, non nella barra */
function useIsAdmin() {
    const [isAdmin, setIsAdmin] = useState(false);
    useEffect(() => {
        let cancelled = false;
        (async () => {
            const { data: { user } } = await createClient().auth.getUser();
            if (user && !cancelled) setIsAdmin(await getAdminStatus(user.id));
        })();
        return () => { cancelled = true; };
    }, []);
    return isAdmin;
}

/**
 * ACCOUNT DEL PROFILO
 * -------------------
 * Dati personali (salvati a ogni modifica, esito mostrato dal pannello), poi due liste:
 * ACCOUNT (Da vedere, Streaming, onboarding, guida, admin) e INFORMAZIONI (manifesto,
 * contatti, privacy), infine "Esci" e la versione. Le conferme le gestisce il pannello.
 */

const GENDERS = ['Uomo', 'Donna', 'Altro', 'Non specificato'];
const COUNTRIES = ['Italia', 'Stati Uniti', 'Regno Unito', 'Francia', 'Germania', 'Spagna', 'Giappone', 'Canada', 'Australia', 'Altro'];

interface ProfileAccountProps {
    birthDate: string | null;
    country: string | null;
    gender: string | null;
    onChange: (patch: { birthDate?: string | null; country?: string | null; gender?: string | null }) => void;
    onSave: (task: Promise<unknown>, label?: string) => void;
    onRedoOnboarding: () => void;
    onLogout: () => void;
    /** Porta a un'altra scheda del profilo (Da vedere, Streaming) */
    onGoTab: (tab: 'davedere' | 'streaming') => void;
}

export default function ProfileAccount({ birthDate, country, gender, onChange, onSave, onRedoOnboarding, onLogout, onGoTab }: ProfileAccountProps) {
    const isAdmin = useIsAdmin();
    const save = (next: { birthDate: string | null; country: string | null; gender: string | null }) => {
        onChange(next);
        onSave(saveProfileMetadata(next.birthDate, next.country, next.gender), 'Dati personali salvati');
    };

    return (
        <>
            <section className="pf-section" aria-labelledby="pf-personal-title">
                <h3 id="pf-personal-title" className="pf-section-title">Dati personali</h3>
                <p className="pf-section-hint">Facoltativi. Ci aiutano a capire chi usa NoZapp; non sono visibili ad altri.</p>
                <div className="pf-fields">
                    <label className="pf-field">
                        <span className="pf-field-label">Data di nascita</span>
                        <input
                            type="date"
                            className="pf-input"
                            value={birthDate || ''}
                            max={new Date().toISOString().slice(0, 10)}
                            onChange={e => save({ birthDate: e.target.value || null, country, gender })}
                        />
                    </label>
                    <label className="pf-field">
                        <span className="pf-field-label">Genere</span>
                        <select
                            className="pf-input pf-select"
                            value={gender || 'Non specificato'}
                            onChange={e => save({ birthDate, country, gender: e.target.value })}
                        >
                            {GENDERS.map(g => <option key={g} value={g}>{g}</option>)}
                        </select>
                    </label>
                    <label className="pf-field">
                        <span className="pf-field-label">Paese</span>
                        <select
                            className="pf-input pf-select"
                            value={country || ''}
                            onChange={e => save({ birthDate, country: e.target.value || null, gender })}
                        >
                            <option value="">Non specificato</option>
                            {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                    </label>
                </div>
            </section>

            <section className="pf-section" aria-labelledby="pf-account-title">
                <h3 id="pf-account-title" className="pf-list-title">Account</h3>
                <ul className="pf-list">
                    <li><button type="button" className="pf-row pressable-card" onClick={() => onGoTab('davedere')}><span>Da vedere</span><ChevronRight size={18} aria-hidden /></button></li>
                    <li><button type="button" className="pf-row pressable-card" onClick={() => onGoTab('streaming')}><span>Servizi streaming</span><ChevronRight size={18} aria-hidden /></button></li>
                    <li><button type="button" className="pf-row pressable-card" onClick={onRedoOnboarding}><span>Rifai l’onboarding</span><span className="pf-row-hint">Sostituisce i pilastri</span></button></li>
                    <li>
                        {/* Ricarica la sfera: la guida riparte dal primo passo */}
                        <a href="/sphere" className="pf-row pressable-card" onClick={() => resetSphereOnboarding()}><span>Guida della sfera</span><ChevronRight size={18} aria-hidden /></a>
                    </li>
                    {isAdmin && (
                        <li><a href="/admin/verify" className="pf-row pressable-card"><span>Area amministrazione</span><ChevronRight size={18} aria-hidden /></a></li>
                    )}
                </ul>
            </section>

            {/* Nell'app installata non c'è il footer: le pagine istituzionali sono qui */}
            <section className="pf-section" aria-labelledby="pf-info-title">
                <h3 id="pf-info-title" className="pf-list-title">Informazioni</h3>
                <ul className="pf-list">
                    <li><Link href="/manifesto" className="pf-row pressable-card"><span>Manifesto</span><ChevronRight size={18} aria-hidden /></Link></li>
                    <li><Link href="/contatti" className="pf-row pressable-card"><span>Contatti</span><ChevronRight size={18} aria-hidden /></Link></li>
                    <li><Link href="/privacy" className="pf-row pressable-card"><span>Privacy e cookie</span><ChevronRight size={18} aria-hidden /></Link></li>
                </ul>
            </section>

            <div className="pf-section">
                <button type="button" className="pf-logout pressable" onClick={onLogout}>Esci</button>
                <p className="pf-version">NoZapp v{version} · © {new Date().getFullYear()}</p>
            </div>
        </>
    );
}
