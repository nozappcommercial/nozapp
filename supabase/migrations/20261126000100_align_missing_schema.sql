-- Migration: 20261126000100_align_missing_schema.sql
-- Description: Porta nelle migrazioni lo schema che il codice già usa ma che non era
-- mai stato migrato (audit 26-11-2026, punto 1.7). Idempotente: si può lanciare più
-- volte e anche su un database dove le tabelle/colonne esistono già.
--
-- Usato da:
--   user_film_interactions        → src/app/actions/movies.ts, src/app/actions/graph.ts
--   films.streaming_providers     → src/app/api/admin/sync-streaming/route.ts, graph.ts
--   users.streaming_subscriptions → onboarding, profilo, pannello film
--   users.birth_date/country/gender → onboarding, admin utenti, admin analisi
--   article_analytics             → tracciamento letture (redazione/[slug]) e admin analisi

-- ───────────────────────────────────────────────────────────────
-- 1. films.streaming_providers (jsonb)
-- ───────────────────────────────────────────────────────────────
ALTER TABLE public.films
    ADD COLUMN IF NOT EXISTS streaming_providers JSONB;

-- ───────────────────────────────────────────────────────────────
-- 2. Colonne del profilo utente
-- ───────────────────────────────────────────────────────────────
ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS streaming_subscriptions TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS birth_date DATE,
    ADD COLUMN IF NOT EXISTS country TEXT,
    ADD COLUMN IF NOT EXISTS gender TEXT;

-- ───────────────────────────────────────────────────────────────
-- 3. user_film_interactions (Visto / Mi piace / Ignora)
-- ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.user_film_interactions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    film_id INTEGER NOT NULL REFERENCES public.films(id) ON DELETE CASCADE,
    interaction_type TEXT NOT NULL CHECK (interaction_type IN ('seen', 'liked', 'ignored')),
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Colonne aggiunte nel caso la tabella esistesse già con uno schema parziale
ALTER TABLE public.user_film_interactions
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now() NOT NULL;

-- Vincolo unico (user_id, film_id): serve all'upsert con onConflict 'user_id,film_id'
CREATE UNIQUE INDEX IF NOT EXISTS user_film_interactions_user_film_key
    ON public.user_film_interactions (user_id, film_id);

CREATE INDEX IF NOT EXISTS user_film_interactions_user_idx
    ON public.user_film_interactions (user_id);

ALTER TABLE public.user_film_interactions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_film_interactions' AND policyname = 'Users can view own film interactions') THEN
        CREATE POLICY "Users can view own film interactions" ON public.user_film_interactions
            FOR SELECT TO authenticated USING (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_film_interactions' AND policyname = 'Users can insert own film interactions') THEN
        CREATE POLICY "Users can insert own film interactions" ON public.user_film_interactions
            FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_film_interactions' AND policyname = 'Users can update own film interactions') THEN
        CREATE POLICY "Users can update own film interactions" ON public.user_film_interactions
            FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_film_interactions' AND policyname = 'Users can delete own film interactions') THEN
        CREATE POLICY "Users can delete own film interactions" ON public.user_film_interactions
            FOR DELETE TO authenticated USING (auth.uid() = user_id);
    END IF;
END $$;

-- ───────────────────────────────────────────────────────────────
-- 4. article_analytics (letture degli articoli)
-- La tabella è referenziata dalle policy di 20260401000000/20260401000100 ma non è mai
-- stata creata da una migrazione. Una riga per utente/articolo/giorno.
-- Le righe vengono scritte lato server con la service role (vedi src/lib/article-analytics.ts).
-- ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.article_analytics (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    article_id UUID NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    viewed_on DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

ALTER TABLE public.article_analytics
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS viewed_on DATE NOT NULL DEFAULT CURRENT_DATE,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now() NOT NULL;

-- Indice unico per la deduplica giornaliera. Creato solo se i dati esistenti non
-- contengono già duplicati (altrimenti la creazione fallirebbe).
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'article_analytics_daily_view_key') THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.article_analytics
            GROUP BY article_id, user_id, viewed_on HAVING count(*) > 1
        ) THEN
            CREATE UNIQUE INDEX article_analytics_daily_view_key
                ON public.article_analytics (article_id, user_id, viewed_on);
        ELSE
            RAISE NOTICE 'article_analytics contiene duplicati: indice unico non creato.';
        END IF;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS article_analytics_article_idx
    ON public.article_analytics (article_id);

ALTER TABLE public.article_analytics ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'article_analytics' AND policyname = 'Admins, Editors and Analysts have full access to article analytics') THEN
        CREATE POLICY "Admins, Editors and Analysts have full access to article analytics" ON public.article_analytics
            FOR ALL USING (public.get_auth_user_role() IN ('admin', 'redattore', 'analista'));
    END IF;
END $$;
