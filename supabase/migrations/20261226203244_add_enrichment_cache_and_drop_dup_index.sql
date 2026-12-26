-- Migration: Add shared 14-day web-enrichment cache table with RLS + remove redundant index on store_profiles
CREATE TABLE IF NOT EXISTS public.product_enrichment_cache (
    cache_key TEXT PRIMARY KEY,
    query_norm TEXT NOT NULL,
    lang TEXT NOT NULL DEFAULT 'en',
    payload_json TEXT NOT NULL,
    hit_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_enrich_cache_expires
    ON public.product_enrichment_cache(expires_at);

ALTER TABLE public.product_enrichment_cache ENABLE ROW LEVEL SECURITY;

-- store_slug UNIQUE constraint already creates store_profiles_store_slug_key
DROP INDEX IF EXISTS public.idx_store_slug;
