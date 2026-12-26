-- ShelfDrop AI — Supabase Production Schema (Multi-Tenant + RLS + Atomic Credits)
-- Run this once in Supabase Dashboard -> SQL Editor for project shelfdrop.

-- 1. Users
CREATE TABLE IF NOT EXISTS public.users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL DEFAULT '',
    credits_balance INTEGER NOT NULL DEFAULT 15,
    plan_name TEXT NOT NULL DEFAULT 'free',
    created_at TEXT NOT NULL,
    last_login_at TEXT NOT NULL
);

-- 2. Credit Ledger
CREATE TABLE IF NOT EXISTS public.credit_ledger (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    delta INTEGER NOT NULL,
    reason TEXT NOT NULL,
    ref_id TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ledger_user ON public.credit_ledger(user_id, id DESC);

-- 3. Gmail OTP Codes
CREATE TABLE IF NOT EXISTS public.otp_codes (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_otp_email ON public.otp_codes(email, id DESC);

-- 4. User Sessions
CREATE TABLE IF NOT EXISTS public.sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON public.sessions(user_id);

-- 5. Per-User Settings & Platform API Integrations
CREATE TABLE IF NOT EXISTS public.user_settings (
    user_id TEXT PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
    settings_json TEXT NOT NULL,
    integrations_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- 6. Isolated Shelf Scans
CREATE TABLE IF NOT EXISTS public.scans (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    data_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_scans_user ON public.scans(user_id, created_at DESC);

-- 7. OAuth CSRF States (Shopify 1-Click Connect)
CREATE TABLE IF NOT EXISTS public.oauth_states (
    state TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    provider TEXT NOT NULL,
    shop_domain TEXT NOT NULL DEFAULT '',
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
);

-- 8. Instant Storefront Profiles (/s/<slug>)
CREATE TABLE IF NOT EXISTS public.store_profiles (
    user_id TEXT PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
    store_slug TEXT UNIQUE NOT NULL,
    store_name TEXT NOT NULL DEFAULT 'My ShelfDrop Store',
    tagline TEXT NOT NULL DEFAULT 'Curated retail finds • Fast shipping',
    whatsapp_number TEXT NOT NULL DEFAULT '',
    line_id TEXT NOT NULL DEFAULT '',
    promptpay_id TEXT NOT NULL DEFAULT '',
    stripe_payment_link TEXT NOT NULL DEFAULT '',
    currency TEXT NOT NULL DEFAULT 'USD',
    updated_at TEXT NOT NULL
);
-- Note: store_slug UNIQUE constraint already creates store_profiles_store_slug_key index.

-- 9. Incoming Storefront Orders
CREATE TABLE IF NOT EXISTS public.orders (
    id TEXT PRIMARY KEY,
    seller_user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    store_slug TEXT NOT NULL,
    buyer_name TEXT NOT NULL,
    buyer_contact TEXT NOT NULL,
    buyer_address TEXT NOT NULL DEFAULT '',
    payment_method TEXT NOT NULL DEFAULT 'whatsapp_line',
    items_json TEXT NOT NULL,
    total_amount DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    currency TEXT NOT NULL DEFAULT 'USD',
    status TEXT NOT NULL DEFAULT 'new',
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_seller ON public.orders(seller_user_id, created_at DESC);

-- 10. Shared Public Web-Enrichment Cache (14-day TTL — cuts ~80% of SerpAPI cost & speeds repeat scans!)
CREATE TABLE IF NOT EXISTS public.product_enrichment_cache (
    cache_key TEXT PRIMARY KEY,
    query_norm TEXT NOT NULL,
    lang TEXT NOT NULL DEFAULT 'en',
    payload_json TEXT NOT NULL,
    hit_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_enrich_cache_expires ON public.product_enrichment_cache(expires_at);

-- Enable Row-Level Security (RLS) on ALL public tables.
-- Backend uses service_role key server-side; anon/public direct PostgREST access is blocked by default.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oauth_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_enrichment_cache ENABLE ROW LEVEL SECURITY;

-- Atomic Credit Addition RPC (service_role only)
CREATE OR REPLACE FUNCTION public.add_user_credits(
    p_user_id TEXT,
    p_amount INTEGER,
    p_reason TEXT,
    p_ref_id TEXT DEFAULT '',
    p_new_plan TEXT DEFAULT NULL,
    p_now TEXT DEFAULT ''
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_balance INTEGER;
    v_ts TEXT;
BEGIN
    v_ts := COALESCE(NULLIF(p_now, ''), to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"+00:00"'));
    IF p_new_plan IS NOT NULL AND p_new_plan <> '' THEN
        UPDATE public.users
           SET credits_balance = credits_balance + p_amount,
               plan_name = p_new_plan
         WHERE id = p_user_id
         RETURNING credits_balance INTO v_balance;
    ELSE
        UPDATE public.users
           SET credits_balance = credits_balance + p_amount
         WHERE id = p_user_id
         RETURNING credits_balance INTO v_balance;
    END IF;

    IF v_balance IS NULL THEN
        RETURN 0;
    END IF;

    INSERT INTO public.credit_ledger (user_id, delta, reason, ref_id, created_at)
    VALUES (p_user_id, p_amount, p_reason, COALESCE(p_ref_id, ''), v_ts);

    RETURN v_balance;
END;
$$;

-- Atomic Credit Consumption RPC with Row-Level Locking (service_role only)
CREATE OR REPLACE FUNCTION public.consume_user_credits(
    p_user_id TEXT,
    p_cost INTEGER,
    p_reason TEXT,
    p_ref_id TEXT DEFAULT '',
    p_now TEXT DEFAULT ''
)
RETURNS TABLE(ok BOOLEAN, remaining_balance INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_balance INTEGER;
    v_ts TEXT;
BEGIN
    v_ts := COALESCE(NULLIF(p_now, ''), to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"+00:00"'));
    SELECT credits_balance INTO v_balance
      FROM public.users
     WHERE id = p_user_id
       FOR UPDATE;

    IF v_balance IS NULL THEN
        RETURN QUERY SELECT FALSE, 0;
        RETURN;
    END IF;

    IF p_cost <= 0 THEN
        RETURN QUERY SELECT TRUE, v_balance;
        RETURN;
    END IF;

    IF v_balance < p_cost THEN
        RETURN QUERY SELECT FALSE, v_balance;
        RETURN;
    END IF;

    v_balance := v_balance - p_cost;
    UPDATE public.users SET credits_balance = v_balance WHERE id = p_user_id;

    INSERT INTO public.credit_ledger (user_id, delta, reason, ref_id, created_at)
    VALUES (p_user_id, -p_cost, p_reason, COALESCE(p_ref_id, ''), v_ts);

    RETURN QUERY SELECT TRUE, v_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.add_user_credits(TEXT, INTEGER, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_user_credits(TEXT, INTEGER, TEXT, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.consume_user_credits(TEXT, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_user_credits(TEXT, INTEGER, TEXT, TEXT, TEXT) TO service_role;
