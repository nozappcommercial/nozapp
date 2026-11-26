---
titolo: "Configurazione Profilo Iniziale"
tipo: section
data-creazione: 03-04-2026
data-aggiornamento: 26-11-2026
agente: relatore
macroarea: feature-onboarding
---

# Configurazione Profilo Iniziale

## Panoramica
Al termine della wizard di onboarding, i dati raccolti vengono elaborati per creare il profilo semantico dell'utente. Questa fase è cruciale perché determina la qualità dei futuri consigli.

## Analisi tecnica

### Salvataggio delle Preferenze
**Percorso:** `src/components/onboarding/ConfirmPhase.tsx`
**Ruolo:** Sottomissione finale dei dati.

**Descrizione:**
`OnboardingFlow.tsx` invia i dati a **`POST /api/onboarding/complete`** (dettagli in [[areas/infrastruttura/api-routes]]). La route valida il payload con Zod, sostituisce le righe in `user_pillars`, salva il JSON completo in `user_onboarding_results` e, con il client admin, aggiorna `users` (`onboarding_complete = true`, abbonamenti streaming, dati anagrafici). Il grafo personalizzato non viene precalcolato: è costruito a ogni visita da `getPersonalizedGraph()` (`src/app/actions/graph.ts`) partendo dai pilastri.

### Transizione alla Sfera
**Descrizione:**
Una volta confermato il profilo, l'utente viene reindirizzato alla rotta `/sphere`. In questa fase, se il grafo non è ancora pronto, viene visualizzato uno stato di caricamento ("Sfera in preparazione") gestito nella pagina `src/app/sphere/page.tsx`.

## Punti di attenzione
- **Dati Freddi**: Se un utente salta l'onboarding, il sistema non ha dati per costruire la sfera. È fondamentale gestire il caso di "Empty State" come visto nell'area Core.
- **Idempotenza**: garantita lato API (delete + insert dei pilastri, upsert dei risultati), quindi un doppio invio non crea duplicati.
- **Reset**: `POST /api/onboarding/reset` cancella pilastri e risultati e rimette `onboarding_complete = false`.

## Vedi anche
- [[feature-onboarding]] — torna alla panoramica dell'area
- [[flusso-wizard-onboarding]] — origine delle selezioni
