---
titolo: "Gestione Contenuti"
tipo: section
data-creazione: 03-04-2026
data-aggiornamento: 05-12-2026
agente: relatore
macroarea: feature-redazione
---

# Gestione Contenuti

## Panoramica
La macroarea Redazione gestisce la creazione e l'esposizione di editoriali e articoli. I contenuti sono scritti in formato Markdown per massimizzare la flessibilità e salvati nel database Supabase.

## Analisi tecnica

### Recupero Dati (Editorial Actions)
**Percorso:** `src/app/actions/editorial.ts`
**Ruolo:** Fetch dei contenuti dal database.

**Descrizione:**
Le Server Actions leggono la tabella `articles` filtrando per `status = 'published'` e `published_at <= now()` (es. `getPublishedArticles`, `getArchivedArticles`). L'autore viene risolto con una join su `users(display_name)`; poiché la RLS di `users` nasconde le altre righe ai lettori, le funzioni pubbliche completano il nome con `attachAuthorNames()` (service role, solo `display_name`) e tutte le viste usano `getAuthorName()` (`src/lib/author.ts`, fallback "Redazione NoZapp"). Le mutazioni chiamano `revalidatePath('/sphere')` perché la sezione editoriale vive sulla pagina della sfera. Gli articoli includono metadati come autore, cover image, slug e excerpt.

### Pagina di Redazione (Intro)
**Percorso:** `src/app/redazione/page.tsx`
**Ruolo:** Pagina istituzionale del collettivo.

**Descrizione:**
Presenta il team editoriale con un'estetica curata. La griglia del team è nascosta finché non ci sono nomi reali (TODO D3).

### Film citati negli articoli (05-12-2026)
**Percorso:** migrazione `20261205000100_article_films.sql`, `src/components/admin/ArticleFilmsPicker.tsx`, `upsertArticle`/`getArticleFilms` in `src/app/actions/editorial.ts`
- Tabella `article_films (article_id, film_id, position)`. RLS: si leggono solo i collegamenti degli articoli visibili all'utente (la sottoquery passa dalle RLS di `articles`); scrittura solo admin e redattori.
- Nel modulo articolo ("Film citati") la redazione cerca i film del catalogo e li mette in ordine; al salvataggio l'elenco sostituisce quello precedente. Se la tabella non esiste l'articolo viene salvato e il modulo avvisa che i film non sono stati salvati.
- Pagina dell'articolo: sezione "I film di cui parliamo" con link `/sphere?film=<id>`.
- Sfera: `?film=<id>` apre il film all'arrivo (poi il parametro viene tolto dall'indirizzo); se il film non è nella sfera dell'utente compare un avviso. Nella scheda del film, "Ne abbiamo parlato" elenca fino a 2 articoli che lo citano (letti da `getPersonalizedGraph`, campo `articles` dei nodi).

## Punti di attenzione
- **Markdown**: Il parser supporta estensioni GFM (GitHub Flavored Markdown) come tabelle e link automatici.
- **SEO**: `/redazione/[slug]` ha `generateMetadata` (titolo, description dall'excerpt, canonical, Open Graph/Twitter con la cover se valida). Query condivisa con la pagina tramite `cache()`.
- **Cover**: `cover_image` mostrata solo se è un URL diretto su host consentito (`safeImageSrc`), altrimenti placeholder grafico (`CoverPlaceholder`) senza testo alt nel riquadro.

## Vedi anche
- [[feature-redazione]] — torna alla panoramica dell'area
- [[visualizzazione-articoli]] — come il markdown viene renderizzato
