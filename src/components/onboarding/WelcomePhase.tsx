"use client";

import { useTap } from "./useTap";

import OnboardingHeader from "./OnboardingHeader";
import { STREAMING_PLATFORMS } from "./types";

/** Il motivo della Sfera: anello petrolio, anello oro, nucleo bordeaux */
export function SphereMark({ size = 76 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 76 76" aria-hidden="true" className="obc-mark">
      <circle cx="38" cy="38" r="36" fill="none" stroke="#2F7A89" strokeWidth="1.2" opacity=".55" />
      <circle cx="38" cy="38" r="24" fill="none" stroke="#B08A2E" strokeWidth="1.2" opacity=".7" />
      <circle cx="38" cy="38" r="11" fill="#7A2230" />
    </svg>
  );
}

/** Icone delle tre reazioni, usate ovunque con gli stessi colori */
export function LoveIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 20.3 4.6 13.2a4.6 4.6 0 0 1 6.5-6.5l.9.9.9-.9a4.6 4.6 0 0 1 6.5 6.5Z" />
    </svg>
  );
}
export function NoIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M17 7 7 17M7 7l10 10" />
    </svg>
  );
}
export function UnseenIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeDasharray="3 3" aria-hidden="true">
      <circle cx="12" cy="12" r="7.5" />
    </svg>
  );
}

const LEGEND = [
  { key: "loved", name: "L'ho amato", note: "può diventare un tuo pilastro", Icon: LoveIcon },
  { key: "unseen", name: "Non l'ho visto", note: "resta da scoprire", Icon: UnseenIcon },
  { key: "disliked", name: "Non fa per me", note: "ci aiuta a capire cosa evitare", Icon: NoIcon },
] as const;

export default function WelcomePhase({
  redo,
  subscriptions,
  editExtras,
  onEditExtras,
  onStart,
  onClose,
}: {
  redo: boolean;
  subscriptions: string[];
  editExtras: boolean;
  onEditExtras: (on: boolean) => void;
  onStart: () => void;
  onClose?: () => void;
}) {
  const subNames = STREAMING_PLATFORMS.filter(p => subscriptions.includes(p.id)).map(p => p.name);
  const tapProps = useTap();

  return (
    <div className="obc-screen obc-welcome">
      {/* Benvenuto: niente passi; rifacendolo solo la ✕ per tornare alla Sfera */}
      {redo && <OnboardingHeader label="" onClose={onClose} />}

      <div className="obc-welcome-body">
        <SphereMark />
        {redo ? (
          <>
            <h1 className="obc-title obc-w-title">Rifai i tuoi <em>pilastri</em></h1>
            <p className="obc-w-sub">I pilastri attuali restano finché non confermi i nuovi.</p>
          </>
        ) : (
          <>
            <h1 className="obc-title obc-w-title">I tuoi <em>pilastri</em> del gusto</h1>
            <p className="obc-w-sub">Ti mostriamo 15 film. Per ognuno, una reazione.</p>
          </>
        )}

        <ul className="obc-legend">
          {LEGEND.map(({ key, name, note, Icon }) => (
            <li key={key} className="obc-legend-row">
              <span className={`obc-rxn-dot is-${key}`}><Icon size={18} /></span>
              <span>
                <span className="obc-legend-name">{name}</span>
                <span className="obc-legend-note">{note}</span>
              </span>
            </li>
          ))}
        </ul>

        {redo && (
          <ul className="obc-kept">
            <li className="obc-kept-row">
              <span className="obc-kept-check" aria-hidden="true">✓</span>
              <span className="obc-kept-text">
                <span className="obc-kept-name">Abbonamenti</span>
                <span className="obc-kept-note">{subNames.length ? subNames.join(", ") : "Nessuno"}</span>
              </span>
            </li>
            <li className="obc-kept-row">
              <span className="obc-kept-check" aria-hidden="true">✓</span>
              <span className="obc-kept-text">
                <span className="obc-kept-name">Dati</span>
                <span className="obc-kept-note">{editExtras ? "Li rivedi dopo i pilastri" : "Già compilati"}</span>
              </span>
            </li>
            <li>
              <button type="button" className="obc-text-btn" {...tapProps("extras", () => onEditExtras(!editExtras))}>
                {editExtras ? "Lasciali invariati" : "Modifica abbonamenti e dati"}
              </button>
            </li>
          </ul>
        )}
      </div>

      <div className="obc-foot">
        {!redo && <p className="obc-meta obc-foot-note">Circa 3 minuti</p>}
        <button type="button" className="obc-cta obc-press" {...tapProps("start", onStart)}>
          {redo ? "Ricomincia" : "Inizia"}
        </button>
      </div>
    </div>
  );
}
