---
titolo: "Index — Feature Sphere"
tipo: index
data-creazione: 03-04-2026
data-aggiornamento: 04-12-2026
agente: relatore
macroarea: feature-sphere
---

# Feature - Sphere

## Scopo e responsabilità
Rappresenta il cuore tecnologico di nozapp: una visualizzazione 3D semantica che permette agli utenti di esplorare articoli e contenuti in uno spazio navigabile. Utilizza Three.js per il rendering e algoritmi di clustering per il posizionamento dei nodi.

## File che compongono questa area
- `src/components/sphere-v2/` — La sfera: componente React, scheda film, comandi, navigazione da tastiera, stili (`sphere-v2.css`, con la base ex `sphere.css`)
- `src/lib/sphere-v2/` — Motore (`SphereEngineV2`), layout, etichette, percorso, rilevanza
- `src/components/sphere/MovieDetailSections.tsx` — Sezioni della scheda film (temi, "Guarda ora su", feedback)
- `src/types/graph.ts` — Tipi `FilmNode`, `FilmEdge`, `StreamingProvider`, `ShellLevel`
- `src/app/sphere/` — Pagina di visualizzazione a pieno schermo
- `src/components/profile/` — Modale profilo sovrapposto alla sfera (`SphereWithProfile`)
- `src/app/actions/graph.ts` — `getPersonalizedGraph()`: costruzione del grafo a gusci
- `src/app/actions/movies.ts`, `src/lib/actions/profile_actions.ts` — interazioni e dati profilo

## Sezioni di approfondimento
> Questi file verranno generati dall'Agente Relatore

- [[sfera-v2]] — **La sfera**: layout semantico, instancing, GSAP, percorso, accessibilità
- [[profilo-utente]] — Modale profilo, pilastri, streaming e interazioni con i film
- [[interazioni-utente-3d]] — Dati del grafo e scatto di scorrimento (il resto è storico, sfera v1)
- [[motore-grafico-threejs]] — Storico: motore della sfera v1
- [[algoritmo-posizionamento]] — Storico: posizionamento della sfera v1

## Dipendenze da altre macroaree
- [[areas/infrastruttura/infrastruttura]] — Recupero dati per il riempimento della sfera tramite Supabase
- [[areas/interfaccia-utente/interfaccia-utente]] — Utilizzo di componenti UI per filtri e controlli sovrapposti

## Cronologia modifiche
- 26-11-2026 — Aggiunta sezione [[profilo-utente]] e componenti overlay in [[interazioni-utente-3d]].
- 01-12-2026 — Aggiunta [[sfera-v2]] (attivabile con flag) e sezioni della scheda film condivise (`MovieDetailSections.tsx`); gli archi del grafo includono `weight`.
- 04-12-2026 — Rimossa la sfera v1 (`SemanticSphere.tsx`, `useSphereEngine.ts`, `sphere.css`, `MovieDetailPanel`, `ShellNavigator`, `SphereUIOverlays`, flag `?sphere=v1` e `NEXT_PUBLIC_SPHERE_VARIANT`): la v2 è la sfera. Tipi condivisi in `src/types/graph.ts`, stili condivisi in testa a `sphere-v2.css`. Pagine della v1 segnate come storiche.
