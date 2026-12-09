'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import ProfileModal from './ProfileModal';

/**
 * Apre il Profilo dalla barra sulle pagine diverse dalla sfera.
 * Su /sphere il pannello lo gestisce SphereWithProfile (con i conteggi della sfera).
 */
export default function ProfileHost() {
    const pathname = usePathname();
    const onSphere = pathname === '/sphere';
    // Pagina su cui il pannello è stato aperto: cambiando pagina risulta chiuso
    const [openOn, setOpenOn] = useState<string | null>(null);
    const open = openOn !== null && openOn === pathname;

    useEffect(() => {
        if (onSphere) return;
        const toggle = () => setOpenOn(current => (current === pathname ? null : pathname));
        window.addEventListener('open-profile', toggle);
        return () => window.removeEventListener('open-profile', toggle);
    }, [onSphere, pathname]);

    if (onSphere) return null;
    return <ProfileModal isOpen={open} onClose={() => setOpenOn(null)} />;
}
