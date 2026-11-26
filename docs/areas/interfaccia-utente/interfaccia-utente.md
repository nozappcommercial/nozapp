---
titolo: "Index — Interfaccia Utente"
tipo: index
data-creazione: 03-04-2026
data-aggiornamento: 26-11-2026
agente: relatore
macroarea: interfaccia-utente
---

# Interfaccia Utente

## Scopo e responsabilità
Questa area contiene tutti i componenti UI riutilizzabili, il design system e la gestione delle animazioni globali. Si basa su Radix UI (via Shadcn) e Framer Motion / Animejs per un'esperienza fluida e premium.

## File che compongono questa area
- `src/components/ui/` — Componenti atomici (Button, Input, Card, ecc.)
- `src/components/animations/` — Wrapper e configurazioni per motion design
- `src/components/layout/` — Navbar, Footer, Sidebar, Page transitions

## Sezioni di approfondimento
> Questi file verranno generati dall'Agente Relatore

- [[libreria-componenti-ui]] — Catalogo dei componenti riutilizzabili
- [[standard-animazioni]] — Linee guida per il movimento (durate, easing)
- [[tematizzazione-branding]] — Configurazione colori, dark mode e font

## Dipendenze da altre macroaree
- [[areas/architettura-core/architettura-core]] — Utilizza token e stili definiti nei CSS globali

## Cronologia modifiche
- 26-11-2026 — Corretti percorso del logo e font (Google Fonts via `@import`, rischio CSP).
