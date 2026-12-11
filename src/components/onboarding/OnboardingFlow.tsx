"use client";

import { useState, useCallback, useRef, useSyncExternalStore } from "react";
import WelcomePhase from "./WelcomePhase";
import FilmGroupPhase from "./FilmGroupPhase";
import PillarsPhase from "./PillarsPhase";
import { DemographicsPhase, StreamingPhase } from "./ExtrasPhases";
import { buildPayload, closeGroup, reconcilePillars, reservesOf, type Reactions } from "./logic";
import { ONBOARDING_CSS } from "./onboarding.css";
import { CARTA_CSS } from "./carta.css";
import {
  type OnboardingFilm,
  type Phase,
} from "./types";

/** Valori già salvati, per non perderli quando l'onboarding viene rifatto dal profilo */
export interface OnboardingInitialProfile {
  subscriptions: string[];
  birthDate: string;
  country: string;
  gender: string;
}

interface OnboardingFlowProps {
  films: OnboardingFilm[];
  /** Aperto da "Rifai l'onboarding" nel profilo: l'utente ha già una sfera */
  redo?: boolean;
  initialProfile?: OnboardingInitialProfile;
}

const noopSubscribe = () => () => {};


export default function OnboardingFlow({ films, redo = false, initialProfile }: OnboardingFlowProps) {
  // Split films into 3 groups based on onboarding_group
  const STEPS = [
    films.filter(f => f.onboarding_group === 1),
    films.filter(f => f.onboarding_group === 2),
    films.filter(f => f.onboarding_group === 3),
  ];

  const [phase, setPhase] = useState<Phase>("welcome");
  const [currentStep, setCurrentStep] = useState(0);
  const [reactions, setReactions] = useState<Reactions>({});
  const [pillars, setPillars] = useState<OnboardingFilm[]>([]);
  const [subscriptions, setSubscriptions] = useState<string[]>(initialProfile?.subscriptions ?? []);
  const [birthDate, setBirthDate] = useState(initialProfile?.birthDate ?? "");
  // "" = Non specificato: non viene salvato alcun paese se l'utente non lo sceglie
  const [country, setCountry] = useState(initialProfile?.country ?? "");
  const [gender, setGender] = useState(initialProfile?.gender ?? "Non specificato");
  const [saving, setSaving] = useState(false);
  // Rifai: abbonamenti e dati restano invariati, a meno di "Modifica"
  const [editExtras, setEditExtras] = useState(!redo);
  /** Dati personali all'ingresso della loro schermata: li usa "Salta" */
  const demoEntry = useRef({ birthDate: initialProfile?.birthDate ?? "", country: initialProfile?.country ?? "", gender: initialProfile?.gender ?? "Non specificato" });

  const stepFilms = STEPS[currentStep] || [];
  const isLastStep = currentStep === STEPS.length - 1;

  /* ─── Passi e testata ─────────────────────────────────────────── */
  const stepNames = editExtras ? ["Film", "Pilastri", "Abbonamenti", "Dati"] : ["Film", "Pilastri"];
  const stepLabel = (name: string) => `${name} · ${stepNames.indexOf(name) + 1} di ${stepNames.length}`;
  const closeToSphere = redo ? () => { window.location.href = "/sphere"; } : undefined;

  /** Indietro: fase precedente, senza perdere quello che è già stato scelto */
  function goBack() {
    if (phase === "step") {
      if (currentStep > 0) pageTransition(() => setCurrentStep(s => s - 1));
      else pageTransition(() => setPhase("welcome"));
    } else if (phase === "confirm") {
      pageTransition(() => { setPhase("step"); setCurrentStep(STEPS.length - 1); });
    } else if (phase === "streaming") {
      pageTransition(() => setPhase("confirm"));
    } else if (phase === "demographics") {
      pageTransition(() => setPhase("streaming"));
    }
  }

  /* ─── Cambio di fase: immediato, la schermata nuova entra con una dissolvenza CSS ── */
  const pageTransition = useCallback((fn: () => void) => {
    fn();
    window.scrollTo(0, 0);
  }, []);

  /* ─── "→": i film non toccati valgono "non visto"; dopo il gruppo 3, i pilastri ── */
  function handleNextGroup() {
    const closed = closeGroup(reactions, stepFilms);
    setReactions(closed);
    if (!isLastStep) {
      pageTransition(() => setCurrentStep(s => s + 1));
    } else {
      setPillars(prev => reconcilePillars(prev, films, closed));
      pageTransition(() => setPhase("confirm"));
    }
  }

  /* ─── Save & Confirm ──────────────────────────────────────────── */
  async function handleConfirm(personal?: { birthDate: string; country: string; gender: string }) {
    setSaving(true);
    try {
      const p = personal ?? { birthDate, country, gender };
      const result = buildPayload({ pillars, reactions, subscriptions, ...p });

      const res = await fetch("/api/onboarding/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        console.error("Failed to save onboarding results:", res.status, errData);
        alert(`Errore di salvataggio [${res.status}]: ${errData.error || res.statusText}`);
        setSaving(false);
        return;
      }

      console.log("Onboarding saved successfully, status:", res.status);

      setSaving(false);
      pageTransition(() => setPhase("done"));
    } catch (err) {
      console.error("Error saving onboarding:", err);
      alert("Errore di rete durante il salvataggio.");
      setSaving(false);
    }
  }

  function filmGradient(film: OnboardingFilm): React.CSSProperties {
    if (film.poster_url) {
      return {
        backgroundImage: `url(${film.poster_url})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      };
    }
    return {
      background: `linear-gradient(155deg, ${film.color_primary} 0%, ${film.color_accent}66 70%, ${film.color_primary} 100%)`,
    };
  }

  // true solo nel browser: evita differenze di idratazione con il rendering server
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);

  if (!mounted) {
    return <div className="ob-root obc"></div>;
  }

  return (
    <>
      <style>{ONBOARDING_CSS}</style>
      <style>{CARTA_CSS}</style>

      <div className="ob-root obc">

        {/* ═══ WELCOME ═══ */}
        {phase === "welcome" && (
          <WelcomePhase
            redo={redo}
            subscriptions={subscriptions}
            editExtras={editExtras}
            onEditExtras={setEditExtras}
            onStart={() => pageTransition(() => setPhase("step"))}
            onClose={closeToSphere}
          />
        )}

        {/* ═══ STEP ═══ */}
        {phase === "step" && (
          <FilmGroupPhase
            films={stepFilms}
            groupIndex={currentStep}
            groupCount={STEPS.length}
            reactions={reactions}
            onReactions={setReactions}
            onNext={handleNextGroup}
            headerLabel={stepLabel("Film")}
            onBack={goBack}
            onClose={closeToSphere}
          />
        )}

        {/* ═══ CONFIRM — SCROLLABLE PAGE ═══ */}
        {phase === "confirm" && (
          <PillarsPhase
            pillars={pillars}
            reserves={reservesOf(films, reactions, pillars)}
            onChange={setPillars}
            onConfirm={editExtras ? () => pageTransition(() => setPhase("streaming")) : () => handleConfirm()}
            confirmLabel={editExtras ? (redo ? "Conferma e rivedi i dati" : "Conferma i pilastri") : "Salva i pilastri"}
            saving={saving}
            keptNote={redo && !editExtras}
            onEditExtras={() => setEditExtras(true)}
            headerLabel={stepLabel("Pilastri")}
            onBack={goBack}
            onClose={closeToSphere}
          />
        )}

        {phase === "streaming" && (
          <StreamingPhase
            subscriptions={subscriptions}
            onToggle={id => setSubscriptions(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])}
            onNext={() => {
              demoEntry.current = { birthDate, country, gender };
              pageTransition(() => setPhase("demographics"));
            }}
            headerLabel={stepLabel("Abbonamenti")}
            onBack={goBack}
            onClose={closeToSphere}
          />
        )}

        {phase === "demographics" && (
          <DemographicsPhase
            birthDate={birthDate} gender={gender} country={country}
            onBirthDate={setBirthDate} onGender={setGender} onCountry={setCountry}
            onSave={() => handleConfirm()}
            onSkip={() => {
              // "Salta": stessi valori di quando si è entrati qui (vuoti la prima volta, quelli
              // salvati se si rifà l'onboarding), stessa funzione di salvataggio
              const v = demoEntry.current;
              setBirthDate(v.birthDate); setCountry(v.country); setGender(v.gender);
              handleConfirm(v);
            }}
            saving={saving}
            headerLabel={stepLabel("Dati")}
            onBack={goBack}
            onClose={closeToSphere}
          />
        )}

        {/* ═══ DONE ═══ */}
        {phase === "done" && (
          <div className="ob-done">
            <div className="ob-eyebrow ob-au0">Onboarding completato</div>
            <h2 className="ob-done-title">La tua <em>Sfera</em><br />è pronta</h2>
            <p className="ob-done-body">
              I tuoi {pillars.length} pilastri del gusto sono stati registrati.
              Il grafo editoriale costruirà attorno a loro una costellazione di film
              connessi da fili invisibili ma precisi.
            </p>
            <div className="ob-done-thumbs">
              {pillars.map(film => (
                <div key={film.id} className="ob-done-thumb">
                  <div style={{ ...filmGradient(film), width: "100%", height: "100%" }} />
                </div>
              ))}
            </div>
            <button className="ob-btn-p" onClick={() => {
              console.log("Navigating to sphere...");
              setSaving(true);
              setTimeout(() => {
                window.location.href = "/sphere?completed=true";
              }, 800);
            }}>
              Entra nella Sfera →
            </button>
          </div>
        )}

      </div>
    </>
  );
}
