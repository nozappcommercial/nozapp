-- Migration: 20261202000000_cinemas.sql
-- Description: Elenco delle sale cinematografiche italiane per "Film al cinema" (/cinema).
-- Fonte: OpenStreetMap (amenity=cinema, licenza ODbL: attribuzione "© OpenStreetMap"),
-- importata da /api/admin/sync-cinemas (src/lib/cinema/osm.ts). Idempotente.
--
-- La ricerca "cinema vicini" avviene nel browser: il client scarica questo elenco
-- (/api/cinema/directory) e calcola le distanze in locale, quindi la posizione
-- dell'utente non arriva mai al server.

CREATE TABLE IF NOT EXISTS public.cinemas (
    -- "node/123", "way/456", "relation/789": id OSM stabile tra un import e l'altro
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    address TEXT,
    city TEXT,
    province TEXT,
    postcode TEXT,
    website TEXT,
    screens INT4,
    source TEXT NOT NULL DEFAULT 'osm',
    -- Fase 2: id della stessa sala presso i fornitori di orari, es. {"internationalshowtimes": "123"}
    provider_ids JSONB NOT NULL DEFAULT '{}'::jsonb,
    -- false quando la sala non compare più nell'ultimo import (chiusa o rimossa da OSM)
    active BOOLEAN NOT NULL DEFAULT true,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cinemas_active_idx ON public.cinemas (active);

ALTER TABLE public.cinemas ENABLE ROW LEVEL SECURITY;

-- Dati pubblici (OSM): lettura per tutti delle sole sale attive.
-- Nessuna policy di scrittura: scrive solo il service role (sync admin), che bypassa la RLS.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'cinemas' AND policyname = 'Active cinemas are viewable by everyone') THEN
        CREATE POLICY "Active cinemas are viewable by everyone" ON public.cinemas
            FOR SELECT USING (active = true);
    END IF;
END $$;

DROP TRIGGER IF EXISTS on_cinemas_updated ON public.cinemas;
CREATE TRIGGER on_cinemas_updated
    BEFORE UPDATE ON public.cinemas
    FOR EACH ROW
    EXECUTE PROCEDURE public.handle_updated_at();
