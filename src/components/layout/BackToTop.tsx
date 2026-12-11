'use client';

import React, { useState, useEffect } from 'react';
import { ChevronUp } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function BackToTop() {
    const [isVisible, setIsVisible] = useState(false);
    // Sopra il footer scuro il bottone nero sparirebbe: lo invertiamo (fondo chiaro)
    const [overFooter, setOverFooter] = useState(false);

    useEffect(() => {
        const onFooter = (e: Event) => setOverFooter(Boolean((e as CustomEvent<boolean>).detail));
        window.addEventListener('footer-visibility', onFooter);
        return () => window.removeEventListener('footer-visibility', onFooter);
    }, []);

    useEffect(() => {
        const toggleVisibility = () => {
            if (window.scrollY > 400) {
                setIsVisible(true);
            } else {
                setIsVisible(false);
            }
        };

        window.addEventListener('scroll', toggleVisibility);
        return () => window.removeEventListener('scroll', toggleVisibility);
    }, []);

    const scrollToTop = () => {
        window.scrollTo({
            top: 0,
            behavior: 'smooth',
        });
    };

    return (
        <AnimatePresence>
            {isVisible && (
                <motion.button
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 20 }}
                    type="button"
                    onClick={scrollToTop}
                    aria-label="Torna su"
                    // In basso a destra, fuori dalla colonna di testo e sopra la nav mobile (safe area inclusa)
                    className="fixed right-5 md:right-8 bottom-[calc(88px+env(safe-area-inset-bottom))] md:bottom-10 z-[100] flex flex-col items-center gap-2 group w-max"
                >
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center hover:bg-[var(--gold)] transition-all duration-500 shadow-xl group-active:scale-90 ${overFooter ? 'bg-[#f5f1ea] text-black' : 'bg-black text-white'}`}>
                        <ChevronUp size={16} strokeWidth={1.5} />
                    </div>
                    <span aria-hidden="true" className="font-fragment text-[8px] uppercase tracking-[0.12em] opacity-0 group-hover:opacity-40 transition-opacity duration-500">
                        Torna Su
                    </span>
                </motion.button>
            )}
        </AnimatePresence>
    );
}
