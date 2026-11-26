---
titolo: "Flusso Wizard Onboarding"
tipo: section
data-creazione: 03-04-2026
data-aggiornamento: 26-11-2026
agente: relatore
macroarea: feature-onboarding
---

# Flusso Wizard Onboarding

## Panoramica
L'onboarding è la prima interazione significativa dell'utente con nozapp. È una procedura guidata in più fasi che aiuta il sistema a comprendere i gusti dell'utente per generare la sua prima Sfera Semantica personalizzata.

## Analisi tecnica

### Orchestrazione del Flusso
**Percorso:** `src/components/onboarding/OnboardingFlow.tsx`
**Ruolo:** Gestore dello stato della wizard.

**Descrizione:**
Una single-page application interna che gestisce le fasi definite dal tipo `Phase` in `src/components/onboarding/types.ts`:
1.  **`welcome`**: introduzione alla filosofia del progetto.
2.  **`step`**: l'utente reagisce ai film-sonda, un gruppo (`onboarding_group`) alla volta.
3.  **`confirm`**: riepilogo e riordino dei pilastri (`ConfirmPhase.tsx`). Se i film amati sono più di 6 (`MAX_PILLARS`) una nota spiega che ne vengono tenuti 6 e gli altri compaiono come **riserve** selezionabili (clic sulla riserva e poi sul pilastro, oppure trascinamento). Il titolo testuale sul poster compare solo se il film non ha poster.
4.  **`streaming`** ("Quasi finito"): selezione delle piattaforme dalla lista condivisa `src/lib/streaming-services.ts` (ID = nomi dell'API Streaming Availability; logo Sky con etichetta "Sky / NOW").
5.  **`demographics`** ("Ultimo passo"): data di nascita, paese (default "Non specificato", salvato come `null`), genere; etichette collegate agli input e riga informativa con link a `/privacy`.
6.  **`done`**: invio a `POST /api/onboarding/complete` e passaggio alla sfera.

La specifica di prodotto completa è in `sandbox/onboarding/utils/relation.md`.

### Recupero Sonde (Probe Films)
**Percorso:** `src/app/onboarding/page.tsx`
**Ruolo:** Fornitura dei contenuti per la selezione iniziale.

**Descrizione:**
Recupera dal database i film marcati come `is_onboarding_probe`. Questi film sono raggruppati (`onboarding_group`) per garantire che l'utente veda una selezione variegata di generi e stili durante il processo.

## Punti di attenzione
- **Resilienza di rete**: Include una logica di `fetchWithRetry` per assicurarsi che i dati dei film vengano caricati anche in caso di timeout momentanei della rete.
- **Testi**: contatori con spazi e singolare/plurale ("3 amati · 1 scartato") generati come stringa unica; brand "NoZapp" al posto di "La Sfera Semantica".

## Vedi anche
- [[feature-onboarding]] — torna alla panoramica dell'area
- [[configurazione-profilo-iniziale]] — salvataggio dei risultati
