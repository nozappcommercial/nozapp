---
titolo: "Index — Feature Sphere"
tipo: index
data-creazione: 03-04-2026
data-aggiornamento: 26-11-2026
agente: relatore
macroarea: feature-sphere
---

# Feature - Sphere

## Scopo e responsabilità
Rappresenta il cuore tecnologico di nozapp: una visualizzazione 3D semantica che permette agli utenti di esplorare articoli e contenuti in uno spazio navigabile. Utilizza Three.js per il rendering e algoritmi di clustering per il posizionamento dei nodi.

## File che compongono questa area
- `src/components/SemanticSphere.tsx` — Entry point React per la visualizzazione 3D
- `src/hooks/useSphereEngine.ts` — Motore di calcolo per posizioni, collisioni e animazioni della sfera
- `src/app/sphere/` — Pagina di visualizzazione a pieno schermo
- `src/components/sphere/` — `MovieDetailPanel`, `ShellNavigator`, `SphereUIOverlays`
- `src/components/profile/` — Modale profilo sovrapposto alla sfera
- `src/app/actions/graph.ts` — `getPersonalizedGraph()`: costruzione del grafo a gusci
- `src/app/actions/movies.ts`, `src/lib/actions/profile_actions.ts` — interazioni e dati profilo

## Sezioni di approfondimento
> Questi file verranno generati dall'Agente Relatore

- [[motore-grafico-threejs]] — Configurazione scene, camera e renderer
- [[algoritmo-posizionamento]] — Distribuzione Fibonacci e gusci semantici
- [[interazioni-utente-3d]] — Raycasting, navigazione e HUD 2D
- [[profilo-utente]] — Modale profilo, pilastri, streaming e interazioni con i film

## Dipendenze da altre macroaree
- [[areas/infrastruttura/infrastruttura]] — Recupero dati per il riempimento della sfera tramite Supabase
- [[areas/interfaccia-utente/interfaccia-utente]] — Utilizzo di componenti UI per filtri e controlli sovrapposti

## Cronologia modifiche
- 26-11-2026 — Aggiunta sezione [[profilo-utente]] e componenti overlay in [[interazioni-utente-3d]].
