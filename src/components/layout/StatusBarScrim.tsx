'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useIsStandalone } from '@/lib/use-standalone';

/**
 * Nell'app installata (PWA) la barra di stato di iOS è trasparente: scorrendo, locandine e
 * testi passerebbero sotto ora e batteria. Una fascia color carta copre l'area di stato,
 * solo dopo aver iniziato a scorrere (in cima la pagina resta com'è).
 * Le pagine con una barra propria (TopBar, scheda film) la coprono già: lì non serve.
 */
export default function StatusBarScrim() {
    const standalone = useIsStandalone();
    const pathname = usePathname();
    const [scrolled, setScrolled] = useState(false);

    useEffect(() => {
        if (!standalone) return;
        let frame = 0;
        const update = () => { frame = 0; setScrolled(window.scrollY > 8); };
        const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
        update();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', onScroll); };
    }, [standalone, pathname]);

    if (!standalone || pathname?.startsWith('/cinema/film/')) return null;
    return <div className={`status-scrim ${scrolled ? 'is-on' : ''}`} aria-hidden />;
}
