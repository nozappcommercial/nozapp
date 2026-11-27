---
titolo: "Pagine Istituzionali"
tipo: section
data-creazione: 26-11-2026
data-aggiornamento: 27-11-2026
agente: relatore
macroarea: architettura-core
---

# Pagine Istituzionali

## Panoramica
Pagine di contorno alla Sfera, in stile editoriale (sfondo `#faf7f2`, Cormorant Garamond + Fragment Mono, accento `var(--gold)`). Sono raggiungibili dall'Header e dal footer e tornano alla sfera con un link "Torna alla Sfera".

**Accesso (D1):** Manifesto, Contatti, Privacy e Cookie sono pubbliche (nessun login). Archivio, Redazione e articoli restano riservati. Tutte hanno `metadata` statici (titolo con template `%s · NoZapp`, description, canonical).

## Analisi tecnica

### Manifesto
**Percorso:** `src/app/manifesto/page.tsx`
**Ruolo:** Pagina statica con la filosofia del progetto ("L'Idea Dietro la Sfera"). Nessun dato dal DB.

### Archivio
**Percorso:** `src/app/archivio/page.tsx`
**Ruolo:** Elenco di tutti gli articoli pubblicati.
**Descrizione:** `force-dynamic`; legge i dati con `getArchivedArticles()` (`articles` pubblicati con `published_at <= now()`, ordinati dal più recente, con autore da `users.display_name`). Ogni voce linka a `/redazione/[slug]`.

### Contatti
**Percorso:** `src/app/contatti/page.tsx`
**Ruolo:** Pagina statica con gli indirizzi email (D2): commerciale `nozapp.commercial@gmail.com`, redazione `nozapp.redazione@gmail.com`, definiti in `src/lib/site-contacts.ts` e usati sia per il testo sia per il `mailto:`. Il blocco "Social Hub" è nascosto finché non ci sono URL reali (TODO D3 nel codice).

### Redazione (team)
**Percorso:** `src/app/redazione/page.tsx`
**Ruolo:** Presentazione della redazione. La griglia del team è vuota e nascosta finché non ci sono nomi reali (array `teamMembers`, TODO D3).

### Privacy e Cookie (bozze)
**Percorsi:** `src/app/privacy/page.tsx`, `src/app/cookie/page.tsx`, componente `src/components/legal/LegalDraftPage.tsx`
**Ruolo:** Struttura delle sezioni con note su cosa scrivere e avviso visibile "Bozza — testo da far verificare" (D4). Non contengono testo legale; hanno `robots: noindex` finché il testo non è verificato. Collegate dal footer.

### Pagina 404
**Percorso:** `src/app/not-found.tsx`
**Ruolo:** "Fuori campo": pagina non trovata nello stile del sito, in italiano, con link alla Sfera e all'Archivio. Sostituisce la 404 predefinita di Next.

### Conferma email
**Percorso:** `src/app/auth/confirmed/page.tsx`
**Ruolo:** Schermata di "email confermata" mostrata dalla callback OAuth ai nuovi utenti con onboarding non completo, prima di proseguire verso `/onboarding`.

## Punti di attenzione
- **Footer** (`src/components/layout/Footer.tsx`): icone social e newsletter nascoste (TODO D3); link a Privacy e Cookie; "© NoZapp". Segnala all'Header con l'evento `footer-visibility` quando è visibile, così la nav si nasconde sopra il footer scuro.
- **Privacy/Cookie**: prima di togliere l'avviso di bozza serve un testo verificato da un professionista.
- **Font**: caricati con `next/font` (vedi [[areas/interfaccia-utente/tematizzazione-branding]]).

## Vedi anche
- [[architettura-core]] — torna alla panoramica dell'area
- [[struttura-nextjs]] — routing
- [[areas/feature-redazione/gestione-contenuti]] — origine degli articoli dell'archivio
