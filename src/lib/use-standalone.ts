'use client';

import { useSyncExternalStore } from 'react';

/**
 * true se NoZapp è aperta come app installata (PWA), false nel browser.
 * Sul server e al primo render vale false: il footer del sito esiste sempre nell'HTML,
 * nell'app installata sparisce subito dopo l'idratazione.
 */
const QUERY = '(display-mode: standalone)';

function subscribe(onChange: () => void) {
    const mq = window.matchMedia(QUERY);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
}

function getSnapshot() {
    return window.matchMedia(QUERY).matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function useIsStandalone() {
    return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
