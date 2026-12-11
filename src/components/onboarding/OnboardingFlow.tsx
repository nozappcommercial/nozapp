"use client";

import { useState, useCallback, useSyncExternalStore } from "react";
import ConfirmPhase from "./ConfirmPhase";
import OnboardingHeader from "./OnboardingHeader";
import WelcomePhase from "./WelcomePhase";
import FilmGroupPhase from "./FilmGroupPhase";
import { closeGroup, reconcilePillars, type Reactions } from "./logic";
import { ONBOARDING_CSS } from "./onboarding.css";
import { CARTA_CSS } from "./carta.css";
import Link from "next/link";
import {
  type OnboardingFilm,
  type Phase,
  STREAMING_PLATFORMS,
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

/** Film trascinato dalle riserve verso un pilastro (passato tramite window durante il drag) */
type DragWindow = Window & { _draggedSidebarFilm?: OnboardingFilm };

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
  const [replacingPillar, setReplacingPillar] = useState<number | null>(null);
  const [dragItem, setDragItem] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  // Rifai: abbonamenti e dati restano invariati, a meno di "Modifica"
  const [editExtras, setEditExtras] = useState(!redo);

  const lovedFilms = films.filter(f => reactions[f.id] === "loved");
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

  /* ─── Drag & Drop ─────────────────────────────────────────────── */
  function onDragStart(idx: number) { setDragItem(idx); }
  function onDragEnter(idx: number) { setDragOver(idx); }
  function onDragEnd() {
    setTimeout(() => {
      setDragItem(null); setDragOver(null);
      delete (window as DragWindow)._draggedSidebarFilm;
    }, 50);
  }

  function onDrop(idx: number) {
    if (dragItem !== null) {
      if (dragItem === -1) {
        const film = (window as DragWindow)._draggedSidebarFilm;
        if (film) {
          const next = [...pillars];
          next[idx] = film;
          setPillars(next);
        }
      } else if (dragItem !== idx) {
        const next = [...pillars];
        const [r] = next.splice(dragItem, 1);
        next.splice(idx, 0, r);
        setPillars(next);
      }
    }
  }

  function handleReplace(idx: number, film: OnboardingFilm) {
    const next = [...pillars]; next[idx] = film; setPillars(next);
    setReplacingPillar(null);
  }

  const replacementCandidates = lovedFilms.filter(f => !pillars.find(p => p.id === f.id));

  /* ─── Save & Confirm ──────────────────────────────────────────── */
  async function handleConfirm() {
    setSaving(true);
    try {
      const result = {
        pillars: pillars.map((p, i) => ({
          filmId: p.id,
          title: p.title,
          rank: i + 1,
        })),
        reactions,
        streaming_subscriptions: subscriptions,
        birth_date: birthDate,
        country: country || undefined,
        gender: gender,
        timestamp: new Date().toISOString(),
      };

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
        {phase === "confirm" && <OnboardingHeader label={stepLabel("Pilastri")} onBack={goBack} onClose={closeToSphere} />}
        {phase === "confirm" && <ConfirmPhase
          pillars={pillars}
          setPillars={setPillars}
          lovedFilms={lovedFilms}
          replacementCandidates={replacementCandidates}
          replacingPillar={replacingPillar}
          setReplacingPillar={setReplacingPillar}
          handleReplace={handleReplace}
          dragItem={dragItem}
          dragOver={dragOver}
          onDragStart={onDragStart}
          onDragEnter={onDragEnter}
          onDragEnd={onDragEnd}
          onDrop={onDrop}
          filmGradient={filmGradient}
          pageTransition={pageTransition}
          setPhase={setPhase}
        />}

        {/* ═══ STREAMING SUBSCRIPTIONS ═══ */}
        {phase === "streaming" && (
          <div className="ob-streaming-shell">
            <OnboardingHeader label={stepLabel("Abbonamenti")} onBack={goBack} onClose={closeToSphere} />
            <div className="ob-welcome">
              <div className="ob-eyebrow">Quasi finito</div>
              <h2 className="ob-w-title" style={{ fontSize: "clamp(36px, 8vw, 64px)", marginBottom: "20px" }}>Quali <em>abbonamenti</em><br />hai attivi?</h2>
              <p className="ob-w-sub">Così potremo illuminare i film già disponibili<br />sulle tue piattaforme.</p>
              
              <div className="ob-streaming-grid">
                {STREAMING_PLATFORMS.map(platform => {
                  const isSelected = subscriptions.includes(platform.id);
                  return (
                    <button
                      key={platform.id}
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={platform.name}
                      title={platform.name}
                      className={`ob-streaming-btn ${isSelected ? 'active' : ''}`}
                      onClick={() => {
                        if (isSelected) {
                          setSubscriptions(prev => prev.filter(id => id !== platform.id));
                        } else {
                          setSubscriptions(prev => [...prev, platform.id]);
                        }
                      }}
                    >
                      {platform.logo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={platform.logo} alt="" className="ob-streaming-logo" />
                      ) : null}
                      <span className="ob-streaming-name">{platform.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="ob-streaming-foot" style={{ marginTop: "40px", display: "flex", flexDirection: "column", alignItems: "center", gap: "16px" }}>
                <button className="ob-btn-p" onClick={() => pageTransition(() => setPhase("demographics"))}>
                  Prosegui →
                </button>
                <div style={{ fontFamily: "var(--ob-mono)", fontSize: "9px", letterSpacing: "0.1em", opacity: 0.5, textTransform: "uppercase" }}>
                  I bottoni &quot;Guarda ora su&quot; si illumineranno per farti sapere quando un film è incluso.
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ═══ DEMOGRAPHICS ═══ */}
        {phase === "demographics" && (
          <div className="ob-streaming-shell">
            <OnboardingHeader label={stepLabel("Dati")} onBack={goBack} onClose={closeToSphere} />
            <div className="ob-welcome">
              <div className="ob-eyebrow">Ultimo passo</div>
              <h2 className="ob-w-title" style={{ fontSize: "clamp(36px, 8vw, 64px)", marginBottom: "20px" }}>Un tocco di <em>realtà</em></h2>
              <p className="ob-w-sub">Per offrirti analisi più precise,<br />abbiamo bisogno di conoscerti un po&apos; meglio.</p>
              
              <div className="ob-demo-form" style={{ marginTop: "40px", display: "flex", flexDirection: "column", gap: "24px", width: "100%", maxWidth: "400px" }}>
                <div className="ob-form-group" style={{ display: "flex", flexDirection: "column", gap: "8px", textAlign: "left" }}>
                  <label htmlFor="ob-birth-date" style={{ fontFamily: "var(--ob-mono)", fontSize: "10px", letterSpacing: "0.1em", textTransform: "uppercase", opacity: 0.6 }}>Data di Nascita</label>
                  <input 
                    id="ob-birth-date"
                    type="date" 
                    value={birthDate} 
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="ob-form-input date-fix"
                    style={{ 
                      width: "100%", padding: "16px", borderRadius: "12px", border: "1px solid var(--ob-cream-dark)",
                      background: "white", fontFamily: "var(--ob-mono)", fontSize: "14px", outline: "none",
                      minWidth: 0, WebkitAppearance: "none"
                    }}
                  />
                </div>

                <div className="ob-form-group" style={{ display: "flex", flexDirection: "column", gap: "8px", textAlign: "left" }}>
                  <label htmlFor="ob-gender" style={{ fontFamily: "var(--ob-mono)", fontSize: "10px", letterSpacing: "0.1em", textTransform: "uppercase", opacity: 0.6 }}>Genere</label>
                  <select 
                    id="ob-gender"
                    value={gender} 
                    onChange={(e) => setGender(e.target.value)}
                    className="ob-form-input"
                    style={{ 
                      width: "100%", padding: "16px", borderRadius: "12px", border: "1px solid var(--ob-cream-dark)",
                      background: "white", fontFamily: "var(--ob-mono)", fontSize: "14px", outline: "none",
                      appearance: "none", backgroundImage: "url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%231A1614%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')",
                      backgroundRepeat: "no-repeat", backgroundPosition: "right 16px center", backgroundSize: "16px"
                    }}
                  >
                    <option value="Uomo">Uomo</option>
                    <option value="Donna">Donna</option>
                    <option value="Altro">Altro</option>
                    <option value="Non specificato">Non specificato</option>
                  </select>
                </div>

                <div className="ob-form-group" style={{ display: "flex", flexDirection: "column", gap: "8px", textAlign: "left" }}>
                  <label htmlFor="ob-country" style={{ fontFamily: "var(--ob-mono)", fontSize: "10px", letterSpacing: "0.1em", textTransform: "uppercase", opacity: 0.6 }}>Stato di Residenza</label>
                  <select 
                    id="ob-country"
                    value={country} 
                    onChange={(e) => setCountry(e.target.value)}
                    className="ob-form-input"
                    style={{ 
                      width: "100%", padding: "16px", borderRadius: "12px", border: "1px solid var(--ob-cream-dark)",
                      background: "white", fontFamily: "var(--ob-mono)", fontSize: "14px", outline: "none",
                      appearance: "none", backgroundImage: "url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%231A1614%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')",
                      backgroundRepeat: "no-repeat", backgroundPosition: "right 16px center", backgroundSize: "16px"
                    }}
                  >
                    <option value="">Non specificato</option>
                    {["Italia", "Stati Uniti", "Regno Unito", "Francia", "Germania", "Spagna", "Giappone", "Canada", "Australia", "Altro"].map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <p className="ob-privacy-note" style={{ fontFamily: "var(--ob-mono)", fontSize: "10px", letterSpacing: "0.04em", lineHeight: 1.6, opacity: 0.7, textAlign: "left", margin: 0 }}>
                  Tutti i campi sono facoltativi. Li usiamo solo in forma aggregata per statistiche
                  sul pubblico, mai per profilarti verso terzi.{" "}
                  <Link href="/privacy" target="_blank" style={{ textDecoration: "underline" }}>Informativa privacy</Link>
                </p>
              </div>

              <div className="ob-streaming-foot" style={{ marginTop: "48px", display: "flex", flexDirection: "column", alignItems: "center", gap: "16px" }}>
                <button className="ob-btn-p" onClick={handleConfirm} disabled={saving}>
                  {saving ? "Creando la tua Sfera..." : "Entra nella Sfera →"}
                </button>
              </div>
            </div>
          </div>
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
