"use client";

import { useTap } from "./useTap";

/**
 * Testata dell'onboarding: indietro a sinistra, al centro "Pilastri · 2 di 4",
 * a destra ✕ solo quando l'onboarding viene rifatto (torna alla Sfera).
 * Nella fase film, sotto la riga, un segmento per gruppo che si riempie man mano.
 */
export interface HeaderSegments {
  /** Numero di gruppi */
  count: number;
  /** Gruppo corrente (0-based) */
  current: number;
  /** Quanto è riempito il gruppo corrente, 0..1 */
  fill: number;
}

export default function OnboardingHeader({
  label,
  onBack,
  onClose,
  segments,
}: {
  label: string;
  onBack?: () => void;
  onClose?: () => void;
  segments?: HeaderSegments;
}) {
  const tapProps = useTap();
  return (
    <header className="obc-head">
      <div className="obc-head-row">
        {onBack ? (
          <button type="button" className="obc-head-btn obc-press" {...tapProps("back", onBack)} aria-label="Indietro">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19 12H5M11 18l-6-6 6-6" />
            </svg>
          </button>
        ) : <span className="obc-head-btn" aria-hidden="true" />}
        <div className="obc-head-label" aria-live="polite">{label}</div>
        {onClose ? (
          <button type="button" className="obc-head-btn obc-press" {...tapProps("close", onClose)} aria-label="Esci e torna alla Sfera">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        ) : <span className="obc-head-btn" aria-hidden="true" />}
      </div>
      {segments && (
        <div className="obc-segs" role="progressbar" aria-label="Gruppi di film" aria-valuemin={0} aria-valuemax={segments.count} aria-valuenow={segments.current + segments.fill}>
          {Array.from({ length: segments.count }, (_, i) => {
            const fill = i < segments.current ? 1 : i === segments.current ? segments.fill : 0;
            return (
              <span key={i} className="obc-seg">
                <span className="obc-seg-fill" style={{ transform: `scaleX(${fill})` }} />
              </span>
            );
          })}
        </div>
      )}
    </header>
  );
}
