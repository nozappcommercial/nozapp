---
titolo: "Index — Strumenti di Sviluppo & Dati"
tipo: index
data-creazione: 03-04-2026
data-aggiornamento: 26-11-2026
agente: relatore
macroarea: sviluppo-strumenti
---

# Strumenti di Sviluppo & Dati

## Scopo e responsabilità
Questa area non fa parte del bundle di produzione ma è essenziale per il workflow di sviluppo. Include i dataset grezzi, script per processare contenuti, benchmark e sandbox per nuove feature.

## File che compongono questa area
- `sandbox/` — Prototipi e specifiche (onboarding, data visualization, bottoni)
- `utility/` — Script Python usati una tantum per modificare `SemanticSphere.tsx`
- `supabase_reset_users.sql` — Script SQL distruttivo per azzerare tutti gli utenti
- `.agents/workflows/` — Istruzioni degli agenti Relatore e Aggiornatore

> Le cartelle `dataset/` e `scripts/` citate nella prima mappatura non sono presenti nel progetto.

## Sezioni di approfondimento
> Questi file verranno generati dall'Agente Relatore

- [[scripts-configurazione]] — Utility CLI per manutenzione e seeding
- [[pipeline-deploy]] — Workflow di pubblicazione su Vercel

## Dipendenze da altre macroaree
- [[areas/infrastruttura/infrastruttura]] — Gli script spesso interagiscono con il database Supabase

## Cronologia modifiche
- 26-11-2026 — Rimossi riferimenti a `dataset/` e `scripts/` (inesistenti); documentati gli strumenti reali.
