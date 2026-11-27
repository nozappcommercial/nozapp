"use client";

import React from 'react';
import { motion, HTMLMotionProps, useReducedMotion } from 'framer-motion';

interface ScrollRevealProps extends HTMLMotionProps<"div"> {
    children: React.ReactNode;
    delay?: number;
    duration?: number;
    y?: number;
}

/**
 * Comparsa morbida all'ingresso nel viewport.
 * - Con "riduci movimento" attivo nel sistema il contenuto è subito visibile, senza animazione.
 * - Soglia leggera (-60px) e durata 0.8s: prima (−100px, 1.2s) i blocchi in fondo alle pagine
 *   corte comparivano in ritardo o restavano trasparenti.
 */
export default function ScrollReveal({ 
    children, 
    delay = 0, 
    duration = 0.8, 
    y = 30,
    className,
    ...props 
}: ScrollRevealProps) {
    const reduceMotion = useReducedMotion();

    if (reduceMotion) {
        return (
            <motion.div className={className} {...props}>
                {children}
            </motion.div>
        );
    }

    return (
        <motion.div
            initial={{ opacity: 0, y }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ 
                duration, 
                delay: Math.min(delay, 0.6), 
                ease: [0.21, 0.47, 0.32, 0.98] 
            }}
            className={className}
            {...props}
        >
            {children}
        </motion.div>
    );
}
