'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Newspaper, Clapperboard } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { initials } from '@/lib/initials';
import { isNavHidden, navTabFor, type NavTab } from '@/lib/nav-routes';
import styles from './BottomNav.module.css';

const TABS: { id: NavTab; label: string; href: string; Icon: typeof Home }[] = [
    { id: 'sfera', label: 'Sfera', href: '/sphere', Icon: Home },
    { id: 'redazione', label: 'Redazione', href: '/redazione', Icon: Newspaper },
    { id: 'cinema', label: 'Cinema', href: '/cinema', Icon: Clapperboard },
];

/**
 * Barra di navigazione unica: pill flottante con Sfera, Redazione, Cinema e Profilo.
 * Impostazioni ed Esci stanno dentro il Profilo, non qui.
 * Esce dallo schermo sulle pagine push (articolo, scheda film), sui testi e sul login,
 * quando si apre un pannello a tutto schermo (eventi hide-header/show-header) e sopra il footer.
 */
export default function BottomNav() {
    const pathname = usePathname();
    const active = navTabFor(pathname);
    const routeHidden = isNavHidden(pathname);

    // Pagina su cui un pannello o il footer hanno nascosto la barra: cambiando pagina non vale più
    const [panelOn, setPanelOn] = useState<string | null>(null);
    const [footerOn, setFooterOn] = useState<string | null>(null);
    const [avatar, setAvatar] = useState('');

    useEffect(() => {
        const hide = () => setPanelOn(pathname);
        const show = () => setPanelOn(null);
        const onFooter = (e: Event) => setFooterOn((e as CustomEvent<boolean>).detail ? pathname : null);
        window.addEventListener('hide-header', hide);
        window.addEventListener('show-header', show);
        window.addEventListener('footer-visibility', onFooter);
        return () => {
            window.removeEventListener('hide-header', hide);
            window.removeEventListener('show-header', show);
            window.removeEventListener('footer-visibility', onFooter);
        };
    }, [pathname]);

    // Iniziali per l'avatar della voce Profilo
    useEffect(() => {
        if (routeHidden) return;
        let cancelled = false;
        (async () => {
            const supabase = createClient();
            const { data: { user } } = await supabase.auth.getUser();
            if (!user || cancelled) return;
            const { data } = await supabase.from('users').select('display_name').eq('id', user.id).maybeSingle();
            const name = (data as { display_name: string | null } | null)?.display_name
                ?? (user.user_metadata?.display_name as string | undefined) ?? null;
            if (!cancelled) setAvatar(initials(name, user.email ?? ''));
        })();
        return () => { cancelled = true; };
    }, [routeHidden]);

    const hidden = routeHidden || panelOn === pathname || footerOn === pathname;

    return (
        <nav
            className={`${styles.bar} ${hidden ? styles.isHidden : ''}`}
            aria-label="Navigazione principale"
            aria-hidden={hidden || undefined}
            // inert: con la barra fuori schermo i suoi link non ricevono focus né tocchi
            {...(hidden ? { inert: true } : {})}
        >
            {TABS.map(({ id, label, href, Icon }) => {
                const isActive = active === id;
                return (
                    <Link
                        key={id}
                        href={href}
                        className={`${styles.item} ${isActive ? styles.isActive : ''}`}
                        aria-current={isActive ? 'page' : undefined}
                        aria-label={label}
                    >
                        <Icon size={18} strokeWidth={1.5} aria-hidden />
                        <span className={styles.label} aria-hidden="true">{label}</span>
                    </Link>
                );
            })}
            <button
                type="button"
                className={styles.item}
                aria-label="Profilo"
                onClick={() => window.dispatchEvent(new Event('open-profile'))}
            >
                <span className={styles.avatar} aria-hidden="true">{avatar}</span>
                <span className={styles.label} aria-hidden="true">Profilo</span>
            </button>
        </nav>
    );
}
