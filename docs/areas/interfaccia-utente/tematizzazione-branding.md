---
titolo: "Tematizzazione e Branding"
tipo: section
data-creazione: 03-04-2026
data-aggiornamento: 27-11-2026
agente: relatore
macroarea: interfaccia-utente
---

# Tematizzazione e Branding

## Panoramica
Il brand nozapp evoca un'estetica editoriale moderna, combinando un'anima "analogica" (colori carta, font serif) con un'anima tecnologica (interfaccia 3D, micro-animazioni).

## Analisi tecnica

### Identità Visiva (Logo)
**Percorso:** `src/app/(auth)/login/page.tsx` (componente interno `Logo`)
**Ruolo:** Rappresentanza iconografica del brand.

**Descrizione:**
Il logo è un componente SVG che rappresenta una rete sferica di nodi, riflettendo la "Sfera Semantica" del progetto. Utilizza colori dinamici basati sul tema (chiaro/scuro) e sul contesto (light header vs dark content).

### Dynamic Glassmorphism
**Logica:** Implementata via JavaScript nell'Header.
**Descrizione:**
Man mano che l'utente scrolla, l'header cambia dinamicamente i valori di `--dynamic-blur` e `--dynamic-bg` tramite variabili CSS iniettate a runtime. Questo garantisce leggibilità costante sui contenuti sottostanti indipendentemente dalla loro densità.

### Typography
- **Geist Sans/Mono** (locali, `next/font/local`): interfacce, pulsanti e dati.
- **Cormorant Garamond** (`next/font/google`, `--font-cormorant`, classe `font-cormorant`): testo editoriale, titoli, pagine Archivio/Manifesto/Contatti/Redazione e pannello admin.
- **Fragment Mono** (`next/font/google`, `--font-fragment-mono`, classe `font-fragment`): etichette e micro-tipografia in maiuscolo.
- **Playfair Display** (`next/font/google`, `--font-playfair`): titoli della schermata di accesso.

## Punti di attenzione
- **CSP e font**: risolto il 26-11-2026. I font sono serviti da `/_next/static/media` tramite `next/font`, quindi la CSP (`style-src 'self'`, `font-src 'self' data:`) non va allargata. Non reintrodurre `@import` da Google Fonts nei CSS.
- **`font-serif`** (Tailwind) punta a Cormorant Garamond come `--font-serif`: prima ricadeva su Georgia/Times, e il testo degli articoli era in un font diverso dai titoli.
- **Typography**: `@tailwindcss/typography` è installato e registrato in `tailwind.config.ts`. Le classi `prose` di articoli e anteprima Markdown non funzionavano e il testo usciva senza stile. Attenzione all'ordine delle varianti: `md:prose-p:text-2xl` (non `prose-p:md:...`).
- **Riduci movimento**: `globals.css` rispetta `prefers-reduced-motion` (niente splash `#nz-loader`, animazioni e transizioni ridotte); `ScrollReveal` mostra subito i contenuti; la sfera non ruota da sola.
- **Contrasto**: micro-testi del footer e dello stato vuoto "Ora al Cinema" portati da opacità 20–30% a 45–60% e almeno 10px; link "Torna alla Sfera" e metadati dell'archivio al 60%.
- **Brand**: il nome pubblico è "NoZapp" (footer "© NoZapp", onboarding "NoZapp · Onboarding"); "Sfera Semantica" resta solo come nome della funzione.
- **HSL Colors**: Tutte le definizioni in `globals.css` devono rimanere in formato HSL separato da spazi (es. `0 0% 9%`) per permettere a Tailwind di applicare l'opacità con la sintassi `bg-primary/50`.

## Vedi anche
- [[interfaccia-utente]] — torna alla panoramica dell'area
- [[areas/architettura-core/design-tokens]] — definizioni tecniche dei colori
