"use client";

import { useEffect, useRef, useState } from "react";
import OnboardingHeader from "./OnboardingHeader";
import { useTap } from "./useTap";
import { LoveIcon, NoIcon } from "./WelcomePhase";
import { applyBrush, brushState, groupSummary, type Brush, type Reactions } from "./logic";
import { posterStyle } from "./poster";
import type { OnboardingFilm } from "./types";

const LONG_PRESS_MS = 400;

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * Fase film, un gruppo alla volta: i 5 film insieme.
 * Il selettore in basso è un "pennello" (♥ amato / ✕ non fa per me): toccare una
 * locandina le applica il pennello, ritoccarla la libera. Quelle non toccate, con "→",
 * valgono "non visto". Pressione lunga = anteprima con regista, anno e temi.
 */
export default function FilmGroupPhase({
  films,
  groupIndex,
  groupCount,
  reactions,
  onReactions,
  onNext,
  headerLabel,
  onBack,
  onClose,
}: {
  films: OnboardingFilm[];
  groupIndex: number;
  groupCount: number;
  reactions: Reactions;
  /** Riceve un aggiornamento dallo stato più recente (tocchi rapidi non si sovrascrivono) */
  onReactions: (update: (prev: Reactions) => Reactions) => void;
  onNext: () => void;
  headerLabel: string;
  onBack: () => void;
  onClose?: () => void;
}) {
  const [brush, setBrush] = useState<Brush>("loved");
  // Anche in un ref, aggiornato dopo ogni render: il tocco legge sempre il pennello attuale
  const brushRef = useRef<Brush>("loved");
  useEffect(() => { brushRef.current = brush; }, [brush]);
  const [preview, setPreview] = useState<OnboardingFilm | null>(null);
  const pressTimer = useRef<number | null>(null);
  const pressStart = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);

  const tapProps = useTap();
  const summary = groupSummary(reactions, films);
  const touched = films.length - summary.open;

  const tap = (film: OnboardingFilm) => { const b = brushRef.current; onReactions(prev => applyBrush(prev, film.id, b)); };

  // Tastiera (desktop): A = amato, N = no, 1–5 = applica al film, Invio = gruppo successivo
  const keyState = useRef({ tap, onNext, films, preview });
  useEffect(() => { keyState.current = { tap, onNext, films, preview }; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      const k = keyState.current;
      if (k.preview) { if (e.key === "Escape") setPreview(null); return; }
      const key = e.key.toLowerCase();
      if (key === "a") setBrush("loved");
      else if (key === "n") setBrush("disliked");
      else if (/^[1-5]$/.test(key)) { const f = k.films[Number(key) - 1]; if (f) k.tap(f); }
      else if (e.key === "Enter" && (e.target as HTMLElement | null)?.tagName !== "BUTTON") k.onNext();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function clearPress() {
    if (pressTimer.current) window.clearTimeout(pressTimer.current);
    pressTimer.current = null;
    pressStart.current = null;
  }

  function onPointerDown(e: React.PointerEvent, film: OnboardingFilm) {
    if (e.button !== 0) return;
    suppressClick.current = false;
    pressStart.current = { x: e.clientX, y: e.clientY };
    pressTimer.current = window.setTimeout(() => {
      suppressClick.current = true; // la pressione lunga apre l'anteprima, non usa il pennello
      setPreview(film);
      pressTimer.current = null;
    }, LONG_PRESS_MS);
  }

  function onPointerMove(e: React.PointerEvent) {
    const s = pressStart.current;
    if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10) clearPress();
  }

  // Il tocco si registra al pointerup: Safari iOS a volte non manda il click sulle
  // locandine (arriva solo il pointerdown). Un tocco breve e fermo = pennello.
  function onPointerUp(film: OnboardingFilm) {
    const shortTap = pressTimer.current !== null; // il timer della pressione lunga non è scattato
    clearPress();
    if (shortTap) tap(film);
  }

  // Il click resta per tastiera e lettori di schermo (detail 0); i tocchi passano dal pointerup
  function onClick(e: React.MouseEvent, film: OnboardingFilm) {
    if (suppressClick.current) { suppressClick.current = false; return; }
    if (e.detail === 0) tap(film);
  }

  return (
    <div className="obc-screen obc-films">
      <OnboardingHeader
        label={headerLabel}
        onBack={onBack}
        onClose={onClose}
        segments={{ count: groupCount, current: groupIndex, fill: touched / Math.max(1, films.length) }}
      />

      {/* key: il gruppo nuovo entra già montato, con una dissolvenza che non blocca i tocchi */}
      <div className="obc-films-body" key={groupIndex}>
        <div className="obc-films-titlebar">
          <h1 className="obc-title obc-films-title">Quali <em>ami?</em></h1>
          <span className="obc-meta">Gruppo {groupIndex + 1} di {groupCount}</span>
        </div>

        <div className="obc-grid">
          {films.map((film, i) => {
            const state = brushState(reactions[film.id]);
            const stateLabel = state === "loved" ? "amato" : state === "disliked" ? "non fa per me" : "da scoprire";
            return (
              <button
                key={film.id}
                type="button"
                className={`obc-film obc-press${state ? ` is-${state}` : ""}${i < 2 ? " is-wide" : ""}`}
                aria-pressed={state !== null}
                aria-label={`${film.title}, ${stateLabel}`}
                onPointerDown={e => onPointerDown(e, film)}
                onPointerMove={onPointerMove}
                onPointerUp={() => onPointerUp(film)}
                onPointerLeave={clearPress}
                onPointerCancel={clearPress}
                onContextMenu={e => e.preventDefault()}
                onClick={e => onClick(e, film)}
              >
                <span className="obc-film-poster" style={posterStyle(film)}>
                  {!film.poster_url && <span className="obc-film-fallback">{film.title}</span>}
                  {state === "loved" && <span className="obc-film-badge" aria-hidden="true"><LoveIcon size={14} /></span>}
                </span>
                <span className="obc-film-title">{film.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="obc-foot obc-films-foot">
        <div className="obc-brushbar">
          <div className="obc-brush" role="radiogroup" aria-label="Reazione da applicare">
            <button
              type="button"
              role="radio"
              aria-checked={brush === "loved"}
              className={`obc-brush-opt obc-press is-loved${brush === "loved" ? " is-on" : ""}`}
              {...tapProps("brush-loved", () => setBrush("loved"))}
            >
              <LoveIcon size={14} /> Amato
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={brush === "disliked"}
              className={`obc-brush-opt obc-press is-disliked${brush === "disliked" ? " is-on" : ""}`}
              {...tapProps("brush-no", () => setBrush("disliked"))}
            >
              <NoIcon size={14} /> Non fa per me
            </button>
          </div>
          <button
            type="button"
            className="obc-next obc-press"
            {...tapProps("next", onNext)}
            aria-label={groupIndex === groupCount - 1 ? "Vai ai pilastri" : "Gruppo successivo"}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        </div>
        <p className="obc-meta obc-films-summary" aria-live="polite">
          {[plural(summary.loved, "amato", "amati"), `${summary.disliked} no`, `${summary.open} da scoprire`].join(" · ")}
        </p>
      </div>

      {preview && <PreviewSheet film={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}

/** Anteprima dal basso: si chiude toccando fuori o trascinandola giù */
function PreviewSheet({ film, onClose }: { film: OnboardingFilm; onClose: () => void }) {
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startY = useRef<number | null>(null);

  return (
    <div className="obc-sheet-backdrop" onClick={onClose}>
      <div
        className="obc-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={film.title}
        onClick={e => e.stopPropagation()}
        style={{ transform: dy ? `translateY(${dy}px)` : undefined, transition: dragging ? "none" : undefined }}
        onPointerDown={e => { startY.current = e.clientY; setDragging(true); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }}
        onPointerMove={e => { if (startY.current !== null) setDy(Math.max(0, e.clientY - startY.current)); }}
        onPointerUp={() => { const close = dy > 80; startY.current = null; setDragging(false); setDy(0); if (close) onClose(); }}
        onPointerCancel={() => { startY.current = null; setDragging(false); setDy(0); }}
      >
        <span className="obc-sheet-handle" aria-hidden="true" />
        <div className="obc-sheet-body">
          <span className="obc-sheet-poster" style={posterStyle(film)} />
          <div>
            <h2 className="obc-title obc-sheet-title">{film.title}</h2>
            <p className="obc-meta">{film.director} · {film.year}</p>
            {film.mood && <p className="obc-sheet-mood">{film.mood}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
