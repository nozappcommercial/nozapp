"use client";
import React, { useEffect, useRef, useState } from 'react';

export const SPHERE_ONBOARDING_KEY = 'nozapp.sphereOnboarding';
/** Evento per riaprire la guida (dal Profilo) */
export const SPHERE_ONBOARDING_EVENT = 'sphere-onboarding';

/** La guida va mostrata? (solo al primo accesso, o se riaperta dal Profilo) */
export function shouldShowSphereOnboarding() {
    try { return localStorage.getItem(SPHERE_ONBOARDING_KEY) !== 'done'; } catch { return false; }
}

/** Dal Profilo: la guida si riapre alla prossima visita della sfera (o subito se è aperta) */
export function resetSphereOnboarding() {
    try { localStorage.removeItem(SPHERE_ONBOARDING_KEY); } catch { /* storage non disponibile */ }
    window.dispatchEvent(new CustomEvent(SPHERE_ONBOARDING_EVENT));
}

export type Spot = { x: number; y: number; r: number };

const STEPS = [
    { title: 'Al centro i tuoi pilastri', text: 'I film che ami di più: da qui parte tutto.' },
    { title: 'Intorno, affinità e scoperte', text: 'Più ti allontani dal centro, più i film sono nuovi per te. Pizzica per allontanarti.' },
    { title: 'Tocca un film', text: 'Si apre la sua scheda, con i collegamenti verso il prossimo.' },
];

/**
 * GUIDA DELLA SFERA (coachmark in 3 passi)
 * Uno spotlight circolare (box-shadow enorme attorno a un cerchio) che si sposta e si
 * ridimensiona: guscio interno → tutta la sfera → nodo corrente. Card in alto.
 * Il tocco su un nodo durante l'ultimo passo chiude la guida (lo fa il genitore).
 */
export default function SphereCoachmark({
    getSpot,
    onDone,
}: {
    /** Cerchio da illuminare per il passo (coordinate nel contenitore della sfera) */
    getSpot: (step: number) => Spot;
    onDone: () => void;
}) {
    const [step, setStep] = useState(0);
    const [spot, setSpot] = useState<Spot>(() => getSpot(0));
    const nextRef = useRef<HTMLButtonElement>(null);

    // Lo spotlight segue il passo e le dimensioni dello schermo
    useEffect(() => {
        const update = () => setSpot(getSpot(step));
        const raf = requestAnimationFrame(update);
        window.addEventListener('resize', update);
        return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', update); };
    }, [step, getSpot]);

    useEffect(() => { nextRef.current?.focus({ preventScroll: true }); }, [step]);

    // Durante la guida la barra di navigazione esce (non resterebbe sopra l'oscuramento)
    useEffect(() => {
        window.dispatchEvent(new CustomEvent('hide-header'));
        return () => { window.dispatchEvent(new CustomEvent('show-header')); };
    }, []);

    const finish = () => {
        try { localStorage.setItem(SPHERE_ONBOARDING_KEY, 'done'); } catch { /* storage non disponibile */ }
        onDone();
    };

    const last = step === STEPS.length - 1;
    const { title, text } = STEPS[step];

    return (
        <div className={`sv2-coach ${last ? 'is-last' : ''}`} role="dialog" aria-modal="false" aria-labelledby="sv2-coach-title">
            <div
                className="sv2-coach-spot"
                aria-hidden="true"
                style={{ transform: `translate(${(spot.x - spot.r).toFixed(1)}px, ${(spot.y - spot.r).toFixed(1)}px)`, width: spot.r * 2, height: spot.r * 2 }}
            />
            <div className="sv2-coach-card" key={step}>
                <p className="sv2-coach-step">{step + 1} di {STEPS.length}</p>
                <h2 id="sv2-coach-title" className="sv2-coach-title">{title}</h2>
                <p className="sv2-coach-text">{text}</p>
                <div className="sv2-coach-actions">
                    <button type="button" className="sv2-coach-skip pressable" onClick={finish}>Salta</button>
                    <button
                        ref={nextRef}
                        type="button"
                        className="sv2-coach-next pressable"
                        onClick={() => (last ? finish() : setStep(s => s + 1))}
                    >
                        {last ? 'Ho capito' : 'Avanti'}
                    </button>
                </div>
            </div>
        </div>
    );
}
