---
titolo: "Index — Interfaccia Utente"
tipo: index
data-creazione: 03-04-2026
data-aggiornamento: 03-12-2026
agente: relatore
macroarea: interfaccia-utente
---

# Interfaccia Utente

## Scopo e responsabilità
Questa area contiene tutti i componenti UI riutilizzabili, il design system e la gestione delle animazioni globali. Si basa su Radix UI (via Shadcn) e Framer Motion (Motion) e GSAP per un'esperienza fluida e premium. `animejs` è stato rimosso il 04-12-2026.

## File che compongono questa area
- `src/components/ui/` — Componenti atomici (Button, Input, Card, ecc.)
- `src/components/animations/` — Wrapper e configurazioni per motion design
- `src/components/layout/` — Navbar, Footer, Sidebar, Page transitions

## App installata su iPhone: spazio in alto
La PWA usa `viewportFit: "cover"` e la barra di stato `black-translucent` (`src/app/layout.tsx`): la pagina parte da sotto ora e batteria. Il primo contenuto di ogni pagina deve quindi stare sotto la safe area **con un margine**, non al suo bordo:

- pagine di contenuto (articoli, redazione, archivio, contatti, manifesto, privacy, cookie): `pt-[calc(env(safe-area-inset-top)+3rem)]` al posto di `pt-12` (da `md:` con `+4rem` dove prima c'era `md:py-16`);
- intestazione della sfera, "Sei qui", navigatore dei gusci: `max(20px|24px, calc(env(safe-area-inset-top) + 12px))`;
- pagina del film: link "indietro" a `calc(env(safe-area-inset-top) + 0.75rem)`; `/cinema` usa già `calc(env(safe-area-inset-top) + 1.25rem)`;
- login: `.auth-container` ha padding in alto e in basso pari alle safe area;
- header admin: `calc(env(safe-area-inset-top) + 0.5rem)`.

Nel browser e su desktop `env(safe-area-inset-top)` vale 0, quindi lì non cambia nulla. Da evitare `max(20px, env(safe-area-inset-top))`: su iPhone mette il testo attaccato alla barra di stato.

## Sezioni di approfondimento
> Questi file verranno generati dall'Agente Relatore

- [[libreria-componenti-ui]] — Catalogo dei componenti riutilizzabili
- [[standard-animazioni]] — Linee guida per il movimento (durate, easing)
- [[tematizzazione-branding]] — Configurazione colori, dark mode e font

## Dipendenze da altre macroaree
- [[areas/architettura-core/architettura-core]] — Utilizza token e stili definiti nei CSS globali

## Cronologia modifiche
- 03-12-2026 — Spazio in alto sotto ora e batteria nell'app installata, su tutte le pagine.
- 26-11-2026 — Corretti percorso del logo e font (Google Fonts via `@import`, rischio CSP).
