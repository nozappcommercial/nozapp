"use client";

import Link from "next/link";
import OnboardingHeader from "./OnboardingHeader";
import { useTap } from "./useTap";
import { STREAMING_PLATFORMS } from "./types";

interface HeaderProps {
  headerLabel: string;
  onBack: () => void;
  onClose?: () => void;
}

/** Abbonamenti: riquadri senza bordo; selezionato = anello inchiostro e spunta, il logo resta a colori */
export function StreamingPhase({
  subscriptions,
  onToggle,
  onNext,
  headerLabel,
  onBack,
  onClose,
}: HeaderProps & {
  subscriptions: string[];
  onToggle: (id: string) => void;
  onNext: () => void;
}) {
  const n = subscriptions.length;
  const tapProps = useTap();
  return (
    <div className="obc-screen obc-extras">
      <OnboardingHeader label={headerLabel} onBack={onBack} onClose={onClose} />
      <div className="obc-extras-body">
        <h1 className="obc-title obc-extras-title">Quali <em>abbonamenti</em> hai?</h1>
        <p className="obc-extras-sub">Così illuminiamo i film già inclusi nelle tue piattaforme.</p>
        <div className="obc-platforms">
          {STREAMING_PLATFORMS.map(platform => {
            const on = subscriptions.includes(platform.id);
            return (
              <button
                key={platform.id}
                type="button"
                className={`obc-platform obc-press${on ? " is-on" : ""}`}
                aria-pressed={on}
                {...tapProps(platform.id, () => onToggle(platform.id))}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={platform.logo} alt="" className="obc-platform-logo" />
                <span className="obc-platform-name">{platform.name}</span>
                {on && (
                  <span className="obc-platform-check" aria-hidden="true">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <div className="obc-foot obc-extras-foot">
        <p className="obc-meta obc-foot-note" aria-live="polite">
          {n === 0 ? "Nessuno selezionato" : `${n} ${n === 1 ? "selezionato" : "selezionati"}`}
        </p>
        <button type="button" className="obc-cta obc-press" {...tapProps("next", onNext)}>Prosegui</button>
      </div>
    </div>
  );
}

const COUNTRIES = ["Italia", "Stati Uniti", "Regno Unito", "Francia", "Germania", "Spagna", "Giappone", "Canada", "Australia", "Altro"];

/** Dati personali: tutti facoltativi. "Salta" salva senza cambiarli, con la stessa funzione */
export function DemographicsPhase({
  birthDate, gender, country,
  onBirthDate, onGender, onCountry,
  onSave, onSkip, saving,
  headerLabel, onBack, onClose,
}: HeaderProps & {
  birthDate: string; gender: string; country: string;
  onBirthDate: (v: string) => void; onGender: (v: string) => void; onCountry: (v: string) => void;
  onSave: () => void; onSkip: () => void; saving: boolean;
}) {
  const tapProps = useTap();
  return (
    <div className="obc-screen obc-extras">
      <OnboardingHeader label={headerLabel} onBack={onBack} onClose={onClose} />
      <div className="obc-extras-body">
        <h1 className="obc-title obc-extras-title">Un tocco di <em>realtà</em></h1>
        <p className="obc-extras-sub">Per analisi più precise sul pubblico. Tutti i campi sono facoltativi.</p>
        <div className="obc-form">
          <label className="obc-field">
            <span className="obc-field-label">Data di nascita</span>
            <input type="date" className="obc-input" value={birthDate} onChange={e => onBirthDate(e.target.value)} />
          </label>
          <label className="obc-field">
            <span className="obc-field-label">Genere</span>
            <select className="obc-input obc-select" value={gender} onChange={e => onGender(e.target.value)}>
              <option value="Uomo">Uomo</option>
              <option value="Donna">Donna</option>
              <option value="Altro">Altro</option>
              <option value="Non specificato">Non specificato</option>
            </select>
          </label>
          <label className="obc-field">
            <span className="obc-field-label">Stato di residenza</span>
            <select className="obc-input obc-select" value={country} onChange={e => onCountry(e.target.value)}>
              <option value="">Non specificato</option>
              {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <p className="obc-meta obc-privacy">
            Li usiamo solo in forma aggregata, mai per profilarti verso terzi.{" "}
            <Link href="/privacy" target="_blank">Informativa privacy</Link>
          </p>
        </div>
      </div>
      <div className="obc-foot obc-extras-foot obc-foot-pair">
        <button type="button" className="obc-text-btn" {...tapProps("skip", () => { if (!saving) onSkip(); })} disabled={saving}>Salta</button>
        <button type="button" className="obc-cta obc-press" {...tapProps("save", () => { if (!saving) onSave(); })} disabled={saving}>
          {saving ? "Sto creando la tua Sfera…" : "Entra nella sfera"}
        </button>
      </div>
    </div>
  );
}
