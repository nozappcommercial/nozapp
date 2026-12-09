"use client";
import { resetSphereOnboarding } from '@/components/sphere-v2/SphereCoachmark';
import React, { useEffect, useState } from 'react';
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
 * Dati personali (salvati a ogni modifica, esito mostrato dal pannello) e azioni
 * sull'account: rifare l'onboarding e uscire. Le conferme le gestisce il pannello.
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
}

export default function ProfileAccount({ birthDate, country, gender, onChange, onSave, onRedoOnboarding, onLogout }: ProfileAccountProps) {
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
                <h3 id="pf-account-title" className="pf-section-title">Account</h3>
                <div className="pf-action-row">
                    <div>
                        <div className="pf-action-name">Rifai l’onboarding</div>
                        <div className="pf-action-desc">Scegli di nuovo i tuoi pilastri. Quelli attuali verranno sostituiti.</div>
                    </div>
                    <button type="button" className="pf-btn" onClick={onRedoOnboarding}>Ricomincia</button>
                </div>
                <div className="pf-action-row">
                    <div>
                        <div className="pf-action-name">Guida della sfera</div>
                        <div className="pf-action-desc">Rivedi i tre passi che spiegano come leggere la sfera.</div>
                    </div>
                    <a
                        href="/sphere"
                        className="pf-btn"
                        onClick={() => resetSphereOnboarding()}
                    >
                        Rivedi
                    </a>
                </div>
                {isAdmin && (
                    <div className="pf-action-row">
                        <div>
                            <div className="pf-action-name">Area amministrazione</div>
                            <div className="pf-action-desc">Contenuti, utenti e analisi. Serve il codice di verifica.</div>
                        </div>
                        <a href="/admin/verify" className="pf-btn">Apri</a>
                    </div>
                )}
                <div className="pf-action-row">
                    <div>
                        <div className="pf-action-name">Esci</div>
                        <div className="pf-action-desc">Dovrai accedere di nuovo per tornare alla tua sfera.</div>
                    </div>
                    <button type="button" className="pf-btn pf-btn-danger" onClick={onLogout}>Esci</button>
                </div>
            </section>
        </>
    );
}
