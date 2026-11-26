-- Migration: 20261126000000_fix_article_cover_urls.sql
-- Description: Azzera le cover degli articoli che non sono URL di immagini dirette.
--
-- Contesto (audit 26-11-2026, P1 n. 3): alcune cover salvate sono pagine web
-- (es. https://unsplash.com/photos/... o https://unsplash.com/it/foto/...), non file
-- immagine. /_next/image risponde 400 e la card mostra un riquadro rotto.
-- Con cover_image = NULL il sito mostra il placeholder grafico; la redazione potrà poi
-- inserire un URL corretto (images.unsplash.com o Supabase Storage) dal pannello admin.
--
-- Da lanciare a mano (SQL editor di Supabase o `supabase db push`).
-- Per vedere prima le righe coinvolte:
--   SELECT id, title, cover_image FROM public.articles
--   WHERE cover_image IS NOT NULL AND <stessa condizione del WHERE sotto>;

UPDATE public.articles
SET cover_image = NULL,
    updated_at = now()
WHERE cover_image IS NOT NULL
  AND (
        btrim(cover_image) = ''
        -- pagine Unsplash (non il CDN images.unsplash.com)
        OR cover_image ~* '^https?://(www\.)?unsplash\.com/'
        -- qualunque URL non https
        OR cover_image !~* '^https://'
        -- host non consentiti da next.config.mjs (images.unsplash.com o Supabase Storage)
        OR (
            cover_image !~* '^https://images\.unsplash\.com/'
            AND cover_image !~* '^https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/'
        )
  );
