'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';

/**
 * Barra di avanzamento dorata a ogni cambio di pagina.
 * La barra è "chiavata" sulla rotta: a ogni navigazione React la rimonta e l'animazione
 * riparte da sola (riempimento poi dissolvenza), senza stato né timer.
 */
export default function RouteProgress() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const routeKey = `${pathname}?${searchParams.toString()}`;
    const previousPath = useRef(pathname);

    useEffect(() => {
        // Torna in cima solo quando cambia la pagina, non per i soli parametri di query
        if (previousPath.current !== pathname) {
            window.scrollTo(0, 0);
            previousPath.current = pathname;
        }
    }, [pathname]);

    return (
        <motion.div
            key={routeKey}
            aria-hidden="true"
            initial={{ scaleX: 0, opacity: 1 }}
            animate={{ scaleX: 1, opacity: [1, 1, 0] }}
            transition={{
                scaleX: { duration: 0.6, ease: 'easeInOut' },
                opacity: { duration: 0.9, times: [0, 0.7, 1] },
            }}
            className="pointer-events-none fixed top-0 left-0 right-0 h-[3px] bg-[var(--gold)] z-[9999] origin-left shadow-[0_0_10px_rgba(191,155,48,0.5)]"
        />
    );
}
