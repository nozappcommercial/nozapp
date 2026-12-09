'use client';

import { useCallback, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { transitionBack, transitionPush } from './PageTransitions';

/**
 * "Indietro" sicuro per tutta l'app.
 * Conta le pagine viste in questa sessione dell'app: se l'utente è arrivato qui navigando
 * dentro NoZapp torna indietro nella cronologia (la pagina precedente riappare com'era),
 * se invece l'ha aperta da un link esterno o da un segnalibro va alla pagina "genitore".
 */
let visited = 0;

/** Da montare una volta nel layout: conta i cambi di pagina */
export function NavHistoryTracker() {
    const pathname = usePathname();
    useEffect(() => {
        visited += 1;
    }, [pathname]);
    return null;
}

export function useBack(parent: string) {
    const router = useRouter();
    return useCallback(() => {
        if (visited > 1 && window.history.length > 1) transitionBack(router);
        else transitionPush(router, parent);
    }, [router, parent]);
}

/** Condivisione nativa se c'è, altrimenti copia l'indirizzo */
export async function sharePage(title: string) {
    const url = window.location.href.split('#')[0];
    try {
        if (navigator.share) {
            await navigator.share({ title, url });
            return 'shared' as const;
        }
        await navigator.clipboard.writeText(url);
        return 'copied' as const;
    } catch {
        return 'cancelled' as const;
    }
}
