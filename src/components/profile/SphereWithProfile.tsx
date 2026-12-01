"use client";
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import dynamic from 'next/dynamic';
import SemanticSphere, { type FilmNode, type FilmEdge } from '@/components/SemanticSphere';
import ProfileModal, { type ShellCounts } from '@/components/profile/ProfileModal';

/**
 * SPHERE WITH PROFILE WRAPPER
 * ───────────────────────────
 * Client component that wraps SemanticSphere and ProfileModal.
 * Listens for the 'open-profile' custom event dispatched by the Header's User icon.
 * When the modal is open:
 *  - Body scroll is locked
 *  - Wheel events are captured and stopped before they reach the sphere's listener
 */

// Sfera v2 caricata solo quando serve: la v1 non scarica GSAP né d3-force-3d
const SemanticSphereV2 = dynamic(() => import('@/components/sphere-v2/SemanticSphereV2'), { ssr: false });

interface SphereWithProfileProps {
    nodes: FilmNode[];
    edges: FilmEdge[];
    subscriptions: string[];
    /** Quale sfera mostrare (vedi resolveSphereVariant in app/sphere/page.tsx) */
    variant?: 'v1' | 'v2';
}

export default function SphereWithProfile({ nodes, edges, subscriptions, variant = 'v2' }: SphereWithProfileProps) {
    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const isOpenRef = useRef(false);

    // Film per guscio nella sfera mostrata: il riepilogo del profilo coincide con ciò che si vede
    const shellCounts = useMemo<ShellCounts>(() => {
        const c: ShellCounts = { 0: 0, 1: 0, 2: 0 };
        nodes.forEach(n => { if (n.shell === 0 || n.shell === 1 || n.shell === 2) c[n.shell]++; });
        return c;
    }, [nodes]);

    // Dal profilo (solo sfera v2): chiude il pannello e porta la sfera al guscio scelto
    const goToShell = useCallback((shell: 0 | 1 | 2) => {
        setIsProfileOpen(false);
        window.dispatchEvent(new CustomEvent('sphere-set-shell', { detail: shell }));
    }, []);

    // Keep ref in sync for the capture handler
    useEffect(() => { isOpenRef.current = isProfileOpen; }, [isProfileOpen]);

    // Listen for the global 'open-profile' event dispatched by the Header
    // Acts as a toggle: if already open, close it
    useEffect(() => {
        const handleToggle = () => setIsProfileOpen(prev => !prev);
        window.addEventListener('open-profile', handleToggle);
        return () => window.removeEventListener('open-profile', handleToggle);
    }, []);

    // Lock body scroll + block wheel events from reaching the sphere
    useEffect(() => {
        if (!isProfileOpen) return;

        // Lock body scroll
        document.body.style.overflow = 'hidden';

        // Capture-phase wheel handler: stops the event before it reaches
        // SemanticSphere's window.addEventListener('wheel', ...) listener
        const blockWheel = (e: WheelEvent) => {
            if (isOpenRef.current) {
                e.stopImmediatePropagation();
                // Don't preventDefault here — let the modal's internal scroll work
            }
        };

        window.addEventListener('wheel', blockWheel, { capture: true });

        return () => {
            document.body.style.overflow = '';
            window.removeEventListener('wheel', blockWheel, { capture: true });
        };
    }, [isProfileOpen]);

    return (
        <>
            {variant === 'v2'
                ? <SemanticSphereV2 files={nodes} edges={edges} userSubscriptions={subscriptions} hideLabels={isProfileOpen} />
                : <SemanticSphere files={nodes} edges={edges} userSubscriptions={subscriptions} hideLabels={isProfileOpen} />}

            {/* Profile modal overlay */}
            <ProfileModal
                isOpen={isProfileOpen}
                onClose={() => setIsProfileOpen(false)}
                shellCounts={shellCounts}
                onGoToShell={variant === 'v2' ? goToShell : undefined}
            />
        </>
    );
}
