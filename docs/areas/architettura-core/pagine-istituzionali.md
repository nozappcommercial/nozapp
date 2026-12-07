---
titolo: "Pagine Istituzionali"
tipo: section
data-creazione: 26-11-2026
data-aggiornamento: 04-12-2026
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

### SEO e condivisione (04-12-2026)
- **`/robots.txt`** (`src/app/robots.ts`): consente le pagine pubbliche, esclude `/admin`, `/api`, `/sphere`, `/onboarding`, `/auth`; i bot bloccati dal proxy (`src/lib/bots.ts`, lista condivisa con `src/proxy.ts`) non sono ammessi da nessuna parte. Indica la sitemap.
- **`/sitemap.xml`** (`src/app/sitemap.ts`): solo le pagine che si aprono senza login, cioè `/login` e le `PUBLIC_PATHS` del middleware (`/manifesto`, `/contatti`, `/privacy`, `/cookie`). `/cinema`, `/cinema/film/[id]`, gli articoli, l'archivio e la sfera richiedono l'accesso (verificato da utente non loggato: 307 verso `/login`), quindi non ci sono. Se in futuro diventano pubblici vanno aggiunti qui e in `PUBLIC_PATHS`.
- **Immagini Open Graph** (`next/og`, 1200×630, colori del tema e logo da `public/logo.png`, elementi condivisi in `src/lib/og/brand.tsx`): `src/app/opengraph-image.tsx` per tutto il sito (logo, "La sfera semantica del cinema", anelli dei gusci) e `src/app/redazione/[slug]/opengraph-image.tsx` per gli articoli (copertina e titolo, letti con il client anonimo: RLS solo articoli pubblicati; senza copertina valida c'è il logo; cache 1 ora). Nessuna immagine per `/cinema/film/[id]`, che non è pubblica. `twitter:card` = `summary_large_image`.
- **URL assoluti**: `metadataBase` e robots/sitemap usano `siteUrl()` (`src/lib/site-url.ts`): `NEXT_PUBLIC_SITE_URL`, poi il dominio di produzione Vercel, poi `https://nozapp.vercel.app`.
- Il proxy lascia passare senza redirect `robots.txt`, `sitemap.xml`, `manifest.json` e le route `…/opengraph-image` / `…/twitter-image` (anche dentro `/redazione/…`), così i bot dei social le leggono senza login.

## Punti di attenzione
- **Footer** (`src/components/layout/Footer.tsx`): icone social e newsletter nascoste (TODO D3); link a Privacy e Cookie; "© NoZapp". Segnala all'Header con l'evento `footer-visibility` quando è visibile, così la nav si nasconde sopra il footer scuro.
- **Privacy/Cookie**: prima di togliere l'avviso di bozza serve un testo verificato da un professionista.
- **Font**: caricati con `next/font` (vedi [[areas/interfaccia-utente/tematizzazione-branding]]).

## Vedi anche
- [[architettura-core]] — torna alla panoramica dell'area
- [[struttura-nextjs]] — routing
- [[areas/feature-redazione/gestione-contenuti]] — origine degli articoli dell'archivio
