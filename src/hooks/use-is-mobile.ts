'use client';

import { useCallback, useSyncExternalStore } from 'react';

/**
 * useIsMobile
 * -----------
 * Rileva se il viewport è "mobile" in base a un breakpoint configurabile, con matchMedia.
 * Usa useSyncExternalStore: niente setState dentro un effect e valore sempre allineato.
 *
 * @param breakpoint Larghezza massima in px considerata mobile (default 768).
 * @returns true/false nel browser, undefined durante il rendering lato server.
 */
export function useIsMobile(breakpoint: number = 768): boolean | undefined {
  const query = `(max-width: ${breakpoint}px)`;

  const subscribe = useCallback((onChange: () => void) => {
    const mql = window.matchMedia(query);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);

  return useSyncExternalStore<boolean | undefined>(
    subscribe,
    () => window.matchMedia(query).matches,
    () => undefined
  );
}
