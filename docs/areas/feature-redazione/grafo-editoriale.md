---
titolo: "Grafo Editoriale"
tipo: section
data-creazione: 03-04-2026
data-aggiornamento: 04-12-2026
agente: relatore
macroarea: feature-redazione
---

# Grafo Editoriale

## Panoramica
Il grafo editoriale definisce come gli articoli, i film e i temi sono connessi tra loro. Queste relazioni alimentano i collegamenti visibili nella Sfera e suggeriscono contenuti correlati all'utente.

## Analisi tecnica

### Attraversamento del Grafo
**Percorso:** `src/lib/graph/traversal.ts`
**Ruolo:** Logica di connessione semantica.

**Descrizione:**
Il file definisce le interfacce `FilmNode` e `FilmEdge` e funzioni per navigare le relazioni:
- **`connectedTo`**: Restituisce tutti i vicini di primo grado di un nodo.
- **`neighbors`**: Permette di filtrare i vicini in base alla shell di appartenenza (es. "trovami tutti gli articoli correlati a questo film nella shell Scoperta").

### Tipi di Relazione (Edges)
Le connessioni possono essere di diversi tipi:
- **Tematiche**: Legami basati su argomenti comuni.
- **Stilistiche**: Legami basati sulla forma, la regia o l'estetica.
- **Contrasto**: Collegamenti tra contenuti opposti per stimolare la scoperta.

### Temi in italiano (`theme_translations`)
**Percorso:** `src/lib/theme-translations.ts` (funzioni pure, con test), `src/lib/theme-translations.server.ts`, migrazione `supabase/migrations/20261204000000_theme_translations.sql`

I temi dei film (`film_themes.theme`, dal dataset Letterboxd) sono in inglese e **restano invariati**. La tabella `theme_translations (theme PRIMARY KEY, theme_it NOT NULL, updated_at)` associa a ogni tema il testo italiano; RLS: lettura pubblica, scrittura solo `admin` (`get_auth_user_role()`).
- **Lettura**: `getThemeTranslations()` legge tutta la tabella con il client anonimo, in cache un'ora (tag `theme-translations`); se la tabella non esiste ancora restituisce `{}` e si vedono i temi originali. `translateTheme` usa `theme_it` con il ripiego sull'originale. I generi (insieme chiuso) si traducono in codice (`GENRE_IT`).
- **Dove**: `getPersonalizedGraph()` (etichette dei film nella sfera e ricerca), `themesFor()` del catalogo (pagine `/cinema` e `/cinema/film/[id]`).
- **Label dei collegamenti automatici**: quelle già salvate in inglese ("Temi in comune: Noir and dark crime dramas (+1)") si traducono in lettura (`translateEdgeLabel`); per scriverle in italiano nel database c'è `node scripts/auto-link-films.mjs --relabel` (vedi [[areas/sviluppo-strumenti/scripts-configurazione]]). Le label della redazione non hanno i prefissi "Temi in comune: " / "Generi in comune: " e non vengono toccate.
- **Traduzioni**: `scripts/export-themes.mjs` esporta i temi con il numero di film; il CSV rivisto (`scripts/data/theme-translations.csv`, colonne `theme,theme_it`, minuscolo tranne i nomi propri) diventa una migrazione con `scripts/theme-translations-sql.mjs` (`INSERT … ON CONFLICT (theme) DO UPDATE`).

## Punti di attenzione
- **Integrità dei dati**: Il grafo dipende dalla precisione dei metadati (id dei film e slug degli articoli). Referenze errate possono rompere la navigazione nella sfera.

## Vedi anche
- [[feature-redazione]] — torna alla panoramica dell'area
- [[areas/feature-sphere/algoritmo-posizionamento]] — rappresentazione visuale del grafo
