"use client";

import { useState } from "react";

const MOVE_TOLERANCE = 10;
const CLICK_DEDUP_MS = 800;

/**
 * Tocco affidabile su Safari iOS: quando la pagina è appena cambiata sotto il dito
 * (un badge che compare, un contatore che si aggiorna) Safari a volte non manda il
 * click, solo pointerdown/pointerup. Qui l'azione parte al pointerup se il dito non
 * si è mosso; il click resta per tastiera e lettori di schermo, senza doppioni.
 *
 *   const tap = useTap();
 *   <button {...tap("next", onNext)}>
 */
export function useTap() {
  // Mappa creata una volta: la leggono e scrivono solo i gestori degli eventi, mai il render
  const [state] = useState(() => ({ current: new Map<string, { x: number; y: number; firedAt: number }>() }));

  return function tapProps(key: string, fn: () => void) {
    return {
      onPointerDown: (e: React.PointerEvent) => {
        if (e.button !== 0) return;
        const s = state.current.get(key);
        state.current.set(key, { x: e.clientX, y: e.clientY, firedAt: s?.firedAt ?? 0 });
      },
      onPointerUp: (e: React.PointerEvent) => {
        const s = state.current.get(key);
        if (!s || s.x < 0) return;
        const moved = Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_TOLERANCE;
        state.current.set(key, { x: -1, y: -1, firedAt: moved ? s.firedAt : Date.now() });
        if (!moved) fn();
      },
      onPointerCancel: () => {
        const s = state.current.get(key);
        if (s) state.current.set(key, { ...s, x: -1, y: -1 });
      },
      onClick: () => {
        const s = state.current.get(key);
        if (s && Date.now() - s.firedAt < CLICK_DEDUP_MS) return; // già gestito dal pointerup
        fn();
      },
    };
  };
}
