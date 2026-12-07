---
titolo: "Design Tokens"
tipo: section
data-creazione: 03-04-2026
data-aggiornamento: 26-11-2026
agente: relatore
macroarea: architettura-core
---

# Design Tokens

## Panoramica
Il sistema visivo di nozapp è basato su una palette cromatica neutra e "premium" che vira verso toni caldi. L'implementazione utilizza Tailwind CSS con variabili CSS per supportare temi (light/dark) e coerenza visiva.

## Analisi tecnica

### Layer Base e Utilities
**Percorso:** `src/app/globals.css`
**Ruolo:** Punto centrale di definizione degli stili CSS.

**Descrizione:**
Definisce i design tokens tramite variabili CSS all'interno del layer `@layer base`. I colori sono definiti in formato HSL per permettere una manipolazione fluida dell'opacità tramite Tailwind.

### Colori Chiave (CSS Variables)
- **Background Primario**: `#faf7f2` (impostato direttamente nel body).
- **Secondary/Muted**: Utilizzati per componenti di sfondo e testi meno rilevanti.
- **Accent/Primary**: Toni scuri (`hsl(0 0% 9%)`) per contrasto elevato su testi e pulsanti primari.

### Tipografia
Tutti i font sono caricati in `src/app/layout.tsx` e self-hosted da Next (nessuna richiesta a `fonts.googleapis.com`, quindi compatibili con la CSP):
- **`next/font/local`**: Geist Sans e Geist Mono → `--font-geist-sans`, `--font-geist-mono`.
- **`next/font/google`**: Cormorant Garamond → `--font-cormorant`, Fragment Mono → `--font-fragment-mono`, Playfair Display → `--font-playfair`.

Variabili e classi:
- `globals.css`: `--font-serif` = Cormorant Garamond, `--font-mono` = Geist Mono, `--font-editorial-mono` = Fragment Mono. La pagina di login ridefinisce `--font-serif` su Playfair Display.
- `tailwind.config.ts` → `fontFamily`: classi `font-cormorant`, `font-fragment`, `font-playfair` (sostituiscono le vecchie classi arbitrarie `font-['Cormorant_Garamond']` / `font-['Fragment_Mono']`).
- CSS dei componenti (`sphere-v2.css`, `Header.module.css`, `AppLoader`, `onboarding.css.ts`) e stili inline usano `var(--font-cormorant)` / `var(--font-fragment-mono)`.

Vedi [[areas/interfaccia-utente/tematizzazione-branding]] per i dettagli e i rischi legati alla CSP.

## Punti di attenzione
- **Radius**: Il raggio degli angoli è standardizzato a `0.5rem` (`--radius`).
- **Dark Mode**: È presente una configurazione completa (`.dark`) che inverte i valori di luminosità per garantire leggibilità in modalità scura, mantenendo la coerenza del design.

## Vedi anche
- [[architettura-core]] — torna alla panoramica dell'area
- [[areas/interfaccia-utente/interfaccia-utente]] — utilizzo dei tokens nei componenti
