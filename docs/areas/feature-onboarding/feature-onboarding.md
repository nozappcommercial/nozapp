---
titolo: "Index — Feature Onboarding"
tipo: index
data-creazione: 03-04-2026
data-aggiornamento: 26-11-2026
agente: relatore
macroarea: feature-onboarding
---

# Feature - Onboarding

## Scopo e responsabilità
Il flusso di onboarding accompagna i nuovi utenti nella configurazione del loro profilo e nella spiegazione dei concetti base della piattaforma. È essenziale per la retention iniziale.

## File che compongono questa area
- `src/app/onboarding/` — Route e layout del flusso multi-step
- `src/components/onboarding/` — Step della wizard: benvenuto, selezione interessi, configurazione avatar

## Sezioni di approfondimento
> Questi file verranno generati dall'Agente Relatore

- [[flusso-wizard-onboarding]] — Orchestrazione step e selezione sonde
- [[configurazione-profilo-iniziale]] — Salvataggio preferenze e init grafo

## Dipendenze da altre macroaree
- [[areas/autenticazione/autenticazione]] — Avviene subito dopo il login per nuovi utenti
- [[areas/infrastruttura/infrastruttura]] — Salvataggio dei dati su Supabase Profiles

## Cronologia modifiche
- 26-11-2026 — Fasi reali della wizard e salvataggio via `/api/onboarding/complete`.
