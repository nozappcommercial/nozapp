"use client";

import { useTap } from "./useTap";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import OnboardingHeader from "./OnboardingHeader";
import { RING_ANGLES, replacePillar, swapPillars } from "./logic";
import { posterStyle } from "./poster";
import { MAX_PILLARS, type OnboardingFilm } from "./types";

/** Elemento che si sposta: un pilastro (per posizione) o una riserva (per film) */
type Source = { kind: "pillar"; idx: number } | { kind: "reserve"; film: OnboardingFilm };

interface Drag {
  source: Source;
  film: OnboardingFilm;
  x: number; y: number;
  offX: number; offY: number;
  w: number; h: number;
}

/** Raggio dell'anello dei pilastri e anello esterno, in % del lato del cerchio (145 e 190 su 390) */
const RING_R = 37.2;
const DRAG_THRESHOLD = 6;

function sameSource(a: Source, b: Source) {
  return a.kind === "pillar" && b.kind === "pillar" ? a.idx === b.idx
    : a.kind === "reserve" && b.kind === "reserve" ? a.film.id === b.film.id : false;
}

/**
 * Il cuore della Sfera: il vertice al centro, gli altri 5 pilastri sull'anello bordeaux
 * (dal più in alto, in senso orario), le riserve in basso. Si riordina trascinando
 * (pilastro su pilastro = scambio, riserva su pilastro = sostituzione) oppure con due
 * tocchi: il primo solleva, il secondo indica dove.
 */
export default function PillarsPhase({
  pillars,
  reserves,
  onChange,
  onConfirm,
  confirmLabel,
  saving,
  keptNote,
  onEditExtras,
  headerLabel,
  onBack,
  onClose,
}: {
  pillars: OnboardingFilm[];
  reserves: OnboardingFilm[];
  onChange: (next: OnboardingFilm[]) => void;
  onConfirm: () => void;
  confirmLabel: string;
  saving: boolean;
  /** Rifai senza modifiche: "Abbonamenti e dati restano invariati · Modifica" */
  keptNote: boolean;
  onEditExtras: () => void;
  headerLabel: string;
  onBack: () => void;
  onClose?: () => void;
}) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [picked, setPicked] = useState<Source | null>(null);
  const tapProps = useTap();
  const rootRef = useRef<HTMLDivElement>(null);
  const flipRects = useRef<Map<string, DOMRect> | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const pending = useRef<{ source: Source; film: OnboardingFilm; x: number; y: number; rect: DOMRect } | null>(null);

  /* ─── FLIP: gli elementi raggiungono la nuova posizione con un transform ── */
  function recordRects() {
    const map = new Map<string, DOMRect>();
    rootRef.current?.querySelectorAll<HTMLElement>("[data-flip]").forEach(el => map.set(el.dataset.flip!, el.getBoundingClientRect()));
    flipRects.current = map;
  }

  useLayoutEffect(() => {
    const prev = flipRects.current;
    flipRects.current = null;
    if (!prev || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    rootRef.current?.querySelectorAll<HTMLElement>("[data-flip]").forEach(el => {
      const before = prev.get(el.dataset.flip!);
      if (!before) return;
      const now = el.getBoundingClientRect();
      const dx = before.left - now.left, dy = before.top - now.top;
      const sx = before.width / now.width, sy = before.height / now.height;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < .01) return;
      el.style.transition = "none";
      el.style.transformOrigin = "top left";
      el.style.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
      void el.offsetWidth;
      el.style.transition = "transform 280ms var(--ob-ease)";
      el.style.transform = "";
      const done = () => { el.style.transition = ""; el.style.transformOrigin = ""; el.removeEventListener("transitionend", done); };
      el.addEventListener("transitionend", done);
    });
  }, [pillars]);

  function perform(source: Source, targetIdx: number) {
    let next = pillars;
    if (source.kind === "pillar") next = swapPillars(pillars, source.idx, targetIdx);
    else next = replacePillar(pillars, targetIdx, source.film);
    if (next !== pillars) { recordRects(); onChange(next); }
  }

  /* ─── Tocco singolo: alternativa al trascinamento (accessibilità) ── */
  function handleTap(source: Source) {
    if (!picked) { setPicked(source); return; }
    if (sameSource(picked, source)) { setPicked(null); return; }
    if (source.kind === "pillar") { perform(picked, source.idx); setPicked(null); return; }
    setPicked(source); // un'altra riserva: cambia la selezione
  }

  /* ─── Trascinamento con Pointer Events ── */
  function onPointerDown(e: React.PointerEvent<HTMLElement>, source: Source, film: OnboardingFilm) {
    if (e.button !== 0) return;
    // La copia che segue il dito ha la misura della locandina, non del tasto intero
    const poster = e.currentTarget.querySelector<HTMLElement>("[data-flip]") ?? e.currentTarget;
    pending.current = { source, film, x: e.clientX, y: e.clientY, rect: poster.getBoundingClientRect() };
  }

  useEffect(() => {
    function hitTest(x: number, y: number) {
      const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-slot]");
      return el ? Number(el.dataset.slot) : null;
    }
    function move(e: PointerEvent) {
      const p = pending.current;
      if (!p) return;
      let d = dragRef.current;
      if (!d) {
        if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < DRAG_THRESHOLD) return;
        d = { source: p.source, film: p.film, x: e.clientX, y: e.clientY, offX: p.x - p.rect.left, offY: p.y - p.rect.top, w: p.rect.width, h: p.rect.height };
        setPicked(null);
      } else {
        d = { ...d, x: e.clientX, y: e.clientY };
      }
      dragRef.current = d;
      setDrag(d);
      setTarget(hitTest(e.clientX, e.clientY));
    }
    function end(e: PointerEvent, cancelled: boolean) {
      const p = pending.current;
      const d = dragRef.current;
      pending.current = null;
      dragRef.current = null;
      if (!p) return;
      setDrag(null);
      setTarget(null);
      if (d) {
        const t = cancelled ? null : hitTest(e.clientX, e.clientY);
        if (t !== null && !(d.source.kind === "pillar" && d.source.idx === t)) perform(d.source, t);
      } else if (!cancelled) {
        handleTap(p.source);
      }
    }
    const up = (e: PointerEvent) => end(e, false);
    const cancel = (e: PointerEvent) => end(e, true);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
  });

  const moving = drag?.source ?? picked;
  const movingFilm = drag?.film ?? (picked ? (picked.kind === "pillar" ? pillars[picked.idx] : picked.film) : null);

  let pill: string | null = null;
  if (drag) {
    const t = target !== null ? pillars[target] : null;
    if (!t || (drag.source.kind === "pillar" && drag.source.idx === target)) pill = "Trascina su un pilastro";
    else if (drag.source.kind === "reserve") pill = `Rilascia: ${drag.film.title} al posto di ${t.title}`;
    else if (target === 0) pill = `Rilascia: ${drag.film.title} diventa vertice`;
    else pill = `Rilascia: scambia ${drag.film.title} e ${t.title}`;
  }

  const slots = Array.from({ length: MAX_PILLARS }, (_, i) => i);

  return (
    <div ref={rootRef} className={`obc-screen obc-pillars${drag ? " is-dragging" : ""}`}>
      <OnboardingHeader label={headerLabel} onBack={onBack} onClose={onClose} />

      <div className="obc-pillars-layout">
        <h1 className="obc-title obc-pillars-title">Il cuore della tua <em>sfera</em></h1>

        <div className="obc-ring-wrap">
          <div className="obc-ring" role="list" aria-label="Pilastri: il primo è il vertice">
            <span className="obc-ring-outer" aria-hidden="true" />
            <span className="obc-ring-pillars" aria-hidden="true" />
            {slots.map(i => {
              const film = pillars[i];
              const isVertex = i === 0;
              const angle = isVertex ? 0 : RING_ANGLES[i - 1];
              const left = isVertex ? 50 : 50 + RING_R * Math.cos((angle * Math.PI) / 180);
              const top = isVertex ? 50 : 50 + RING_R * Math.sin((angle * Math.PI) / 180);
              const isSource = !!moving && moving.kind === "pillar" && moving.idx === i;
              const isTarget = drag !== null && target === i && !isSource;
              const cls = `obc-slot${isVertex ? " is-vertex" : ""}${isSource ? " is-source" : ""}${isTarget ? " is-target" : ""}${picked && !isSource ? " is-drop" : ""}`;
              if (!film) {
                return <span key={`empty-${i}`} className={`${cls} is-empty`} style={{ left: `${left}%`, top: `${top}%` }} aria-hidden="true" />;
              }
              return (
                <div key={`slot-${i}`} className={cls} style={{ left: `${left}%`, top: `${top}%` }} data-slot={i} role="listitem">
                  <button
                    type="button"
                    className="obc-slot-btn"
                    data-flip={film.id}
                    aria-label={`${isVertex ? "Vertice" : `Pilastro ${i + 1}`}: ${film.title}`}
                    aria-pressed={isSource}
                    onPointerDown={e => onPointerDown(e, { kind: "pillar", idx: i }, film)}
                    onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleTap({ kind: "pillar", idx: i }); } }}
                    onContextMenu={e => e.preventDefault()}
                  >
                    <span className="obc-slot-poster" style={posterStyle(film)} />
                    {!isVertex && <span className="obc-slot-rank" aria-hidden="true">{i + 1}</span>}
                  </button>
                  {isVertex && <span className="obc-slot-title">{film.title}</span>}
                </div>
              );
            })}
          </div>
        </div>

        <p className="obc-meta obc-ring-hint">
          {pillars.length === 0
            ? "Nessun film amato: torna indietro e segna almeno un film che ami."
            : "Trascina un film al centro per farlo vertice"}
        </p>

        <div className="obc-panel">
          <div className="obc-reserves">
            <div className="obc-reserves-head">
              <span className="obc-reserves-title">Riserve</span>
              <span className="obc-meta">{reserves.length ? "trascina sull'anello" : "nessuna riserva"}</span>
            </div>
            {reserves.length > 0 && (
              <ul className="obc-reserves-list" aria-label="Riserve">
                {reserves.map(film => {
                  const isSource = !!moving && moving.kind === "reserve" && moving.film.id === film.id;
                  return (
                    <li key={film.id} className={`obc-reserve${isSource ? " is-source" : ""}`}>
                      <button
                        type="button"
                        className="obc-reserve-btn"
                        aria-label={`Riserva: ${film.title}`}
                        aria-pressed={isSource}
                        onPointerDown={e => onPointerDown(e, { kind: "reserve", film }, film)}
                        onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleTap({ kind: "reserve", film }); } }}
                        onContextMenu={e => e.preventDefault()}
                      >
                        <span className="obc-reserve-poster" data-flip={film.id} style={posterStyle(film)} />
                        <span className="obc-reserve-text">
                          <span className="obc-reserve-name">{film.title}</span>
                          <span className="obc-meta">{film.director} · {film.year}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {keptNote && (
            <p className="obc-meta obc-kept-note-line">
              Abbonamenti e dati restano invariati ·{" "}
              <button type="button" className="obc-text-btn obc-inline-btn" {...tapProps("edit", onEditExtras)}>Modifica</button>
            </p>
          )}
          {pill && <div className="obc-drag-pill" role="status">{pill}</div>}
          {!drag && picked && movingFilm && (
            <div className="obc-drag-pill" role="status">
              {movingFilm.title}: tocca dove spostarlo ·{" "}
              <button type="button" className="obc-pill-cancel" {...tapProps("cancel", () => setPicked(null))}>Annulla</button>
            </div>
          )}
          <button
            type="button"
            className="obc-cta obc-press obc-pillars-cta"
            disabled={pillars.length === 0 || saving}
            {...tapProps("confirm", () => { if (pillars.length > 0 && !saving) onConfirm(); })}
          >
            {saving ? "Sto creando la tua Sfera…" : confirmLabel}
          </button>
        </div>
      </div>

      {drag && (
        <span
          className="obc-ghost"
          aria-hidden="true"
          style={{ left: drag.x - drag.offX, top: drag.y - drag.offY, width: drag.w, height: drag.h, ...posterStyle(drag.film) }}
        />
      )}
    </div>
  );
}
