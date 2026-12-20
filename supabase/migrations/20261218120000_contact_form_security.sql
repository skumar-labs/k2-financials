/*
# Contact form security hardening

Adds the persistent, atomic building blocks used by the `contact` edge function's
contact-security module. Existing rows in `contact_submissions` are NOT modified:
this migration only adds nullable columns, new indexes, new tables and functions.

1. contact_submissions (new nullable columns)
   - `email_normalized` (text)  lower-cased, trimmed email used for duplicate checks
   - `dedupe_hash` (text)       SHA-256 of the normalized submission content
   - `idempotency_key` (uuid)   client-generated key; unique, so retries never insert twice

2. New tables (RLS enabled, NO policies, no anon/authenticated grants)
   - `contact_rate_events`        one row per counted request, keyed by salted IP hash
   - `contact_turnstile_tokens`   SHA-256 of every Turnstile token already accepted
   - `contact_security_events`    lightweight security log (no message content,
                                  no emails, no tokens, no raw IPs)

3. Functions (EXECUTE granted to service_role only)
   - `contact_rate_check(bucket, key_hash, limits, record)`
       Atomic sliding-window limiter. Serialises per key with a transaction-scoped
       advisory lock, so concurrent requests cannot both pass the last free slot.
       Returns allowed + retry_after_seconds.
   - `contact_consume_turnstile_token(token_hash)`
       Returns true the first time a token hash is seen, false on reuse.
   - `contact_submit(...)`
       One transaction: idempotency replay check -> per-email lock -> duplicate
       check within the window -> accepted-submission rate limit -> insert.
       Returns outcome: created | replay | duplicate | rate_limited.
   - `contact_security_cleanup(log_retention_days, rate_retention_hours)`
       Deletes expired log, rate and token rows. Never touches contact_submissions.

4. Notes
   - Supabase grants new public tables/functions to anon and authenticated by
     default; every object below is explicitly revoked from them.
   - Optional: if pg_cron is installed, a daily cleanup job is scheduled.
*/

-- 1. contact_submissions: new nullable columns + indexes -----------------------
ALTER TABLE public.contact_submissions
  ADD COLUMN IF NOT EXISTS email_normalized text CHECK (char_length(email_normalized) <= 254),
  ADD COLUMN IF NOT EXISTS dedupe_hash text CHECK (char_length(dedupe_hash) <= 128),
  ADD COLUMN IF NOT EXISTS idempotency_key uuid;

CREATE UNIQUE INDEX IF NOT EXISTS contact_submissions_idempotency_key_uidx
  ON public.contact_submissions (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS contact_submissions_dedupe_idx
  ON public.contact_submissions (email_normalized, dedupe_hash, created_at DESC)
  WHERE dedupe_hash IS NOT NULL;

-- 2. New tables ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.contact_rate_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bucket text NOT NULL CHECK (char_length(bucket) <= 64),
  key_hash text NOT NULL CHECK (char_length(key_hash) <= 128),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS contact_rate_events_lookup_idx
  ON public.contact_rate_events (bucket, key_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS contact_rate_events_created_idx
  ON public.contact_rate_events (created_at);

CREATE TABLE IF NOT EXISTS public.contact_turnstile_tokens (
  token_hash text PRIMARY KEY CHECK (char_length(token_hash) <= 128),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS contact_turnstile_tokens_created_idx
  ON public.contact_turnstile_tokens (created_at);

CREATE TABLE IF NOT EXISTS public.contact_security_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  form text NOT NULL DEFAULT 'contact' CHECK (char_length(form) <= 40),
  event_type text NOT NULL CHECK (event_type IN (
    'accepted', 'rejected', 'rate_limited', 'turnstile_failed', 'turnstile_unavailable',
    'token_reused', 'duplicate', 'replay', 'honeypot', 'validation_failed',
    'payload_too_large', 'origin_rejected', 'email_failed', 'backend_error'
  )),
  ip_hash text CHECK (char_length(ip_hash) <= 128),
  reason text CHECK (char_length(reason) <= 200),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS contact_security_events_created_idx
  ON public.contact_security_events (created_at DESC);
CREATE INDEX IF NOT EXISTS contact_security_events_type_idx
  ON public.contact_security_events (event_type, created_at DESC);

ALTER TABLE public.contact_rate_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_turnstile_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_security_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.contact_rate_events FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.contact_turnstile_tokens FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.contact_security_events FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, DELETE ON public.contact_rate_events TO service_role;
GRANT SELECT, INSERT, DELETE ON public.contact_turnstile_tokens TO service_role;
GRANT SELECT, INSERT, DELETE ON public.contact_security_events TO service_role;

-- Re-assert the existing lock-down of contact_submissions (idempotent; no data change).
ALTER TABLE public.contact_submissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contact_submissions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.contact_submissions TO service_role;

-- 3. Functions -------------------------------------------------------------------

-- Sliding-window rate limiter. p_limits: [{"max": 3, "window_seconds": 600}, ...]
CREATE OR REPLACE FUNCTION public.contact_rate_check(
  p_bucket text,
  p_key_hash text,
  p_limits jsonb,
  p_record boolean DEFAULT true
)
RETURNS TABLE (allowed boolean, retry_after_seconds integer)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_limit jsonb;
  v_max integer;
  v_window integer;
  v_count integer;
  v_oldest timestamptz;
  v_retry integer := 0;
BEGIN
  IF p_bucket IS NULL OR p_key_hash IS NULL OR jsonb_typeof(p_limits) <> 'array' THEN
    RAISE EXCEPTION 'contact_rate_check: invalid arguments';
  END IF;

  -- Serialise all checks for this bucket+key until the transaction ends.
  PERFORM pg_advisory_xact_lock(hashtextextended('contact_rate:' || p_bucket || ':' || p_key_hash, 0));

  FOR v_limit IN SELECT value FROM jsonb_array_elements(p_limits) LOOP
    v_max := (v_limit ->> 'max')::integer;
    v_window := (v_limit ->> 'window_seconds')::integer;
    IF v_max IS NULL OR v_window IS NULL OR v_max < 1 OR v_window < 1 THEN
      RAISE EXCEPTION 'contact_rate_check: invalid limit %', v_limit;
    END IF;

    -- The newest v_max events inside the window; the oldest of them decides when a slot frees up.
    SELECT count(*), min(recent.created_at)
      INTO v_count, v_oldest
      FROM (
        SELECT e.created_at
          FROM public.contact_rate_events e
         WHERE e.bucket = p_bucket
           AND e.key_hash = p_key_hash
           AND e.created_at > now() - make_interval(secs => v_window)
         ORDER BY e.created_at DESC
         LIMIT v_max
      ) AS recent;

    IF v_count >= v_max THEN
      v_retry := greatest(
        v_retry,
        ceil(extract(epoch FROM (v_oldest + make_interval(secs => v_window) - now())))::integer
      );
    END IF;
  END LOOP;

  IF v_retry > 0 THEN
    RETURN QUERY SELECT false, greatest(v_retry, 1);
    RETURN;
  END IF;

  IF p_record THEN
    INSERT INTO public.contact_rate_events (bucket, key_hash) VALUES (p_bucket, p_key_hash);
  END IF;

  RETURN QUERY SELECT true, 0;
END;
$$;

-- Records a Turnstile token hash. true = first use, false = already used.
CREATE OR REPLACE FUNCTION public.contact_consume_turnstile_token(p_token_hash text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_inserted integer;
BEGIN
  INSERT INTO public.contact_turnstile_tokens (token_hash)
  VALUES (p_token_hash)
  ON CONFLICT (token_hash) DO NOTHING;
  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted = 1;
END;
$$;

-- Atomic accept: replay -> duplicate -> rate limit -> insert, in one transaction.
CREATE OR REPLACE FUNCTION public.contact_submit(
  p_ip_hash text,
  p_accepted_limits jsonb,
  p_dedupe_window_seconds integer,
  p_idempotency_key uuid,
  p_dedupe_hash text,
  p_email_normalized text,
  p_name text,
  p_email text,
  p_phone text,
  p_service text,
  p_message text,
  p_source_page text,
  p_user_agent text
)
RETURNS TABLE (outcome text, submission_id uuid, retry_after_seconds integer)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing uuid;
  v_allowed boolean;
  v_retry integer;
  v_new uuid;
BEGIN
  IF p_ip_hash IS NULL OR p_email_normalized IS NULL OR p_dedupe_hash IS NULL
     OR p_dedupe_window_seconds IS NULL OR p_dedupe_window_seconds < 1 THEN
    RAISE EXCEPTION 'contact_submit: invalid arguments';
  END IF;

  -- Lock order is always: idempotency key -> email -> IP (inside contact_rate_check).
  IF p_idempotency_key IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('contact_idem:' || p_idempotency_key::text, 0));
    SELECT s.id INTO v_existing
      FROM public.contact_submissions s
     WHERE s.idempotency_key = p_idempotency_key;
    IF v_existing IS NOT NULL THEN
      RETURN QUERY SELECT 'replay'::text, v_existing, 0;
      RETURN;
    END IF;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('contact_email:' || p_email_normalized, 0));

  SELECT s.id INTO v_existing
    FROM public.contact_submissions s
   WHERE s.email_normalized = p_email_normalized
     AND s.dedupe_hash = p_dedupe_hash
     AND s.created_at > now() - make_interval(secs => p_dedupe_window_seconds)
   ORDER BY s.created_at DESC
   LIMIT 1;
  IF v_existing IS NOT NULL THEN
    RETURN QUERY SELECT 'duplicate'::text, v_existing, 0;
    RETURN;
  END IF;

  SELECT r.allowed, r.retry_after_seconds INTO v_allowed, v_retry
    FROM public.contact_rate_check('accepted', p_ip_hash, p_accepted_limits, true) AS r;
  IF NOT v_allowed THEN
    RETURN QUERY SELECT 'rate_limited'::text, NULL::uuid, v_retry;
    RETURN;
  END IF;

  INSERT INTO public.contact_submissions (
    name, email, phone, service, message, source_page, ip_hash, user_agent,
    email_normalized, dedupe_hash, idempotency_key
  ) VALUES (
    p_name, p_email, nullif(p_phone, ''), nullif(p_service, ''), p_message,
    nullif(p_source_page, ''), p_ip_hash, nullif(p_user_agent, ''),
    p_email_normalized, p_dedupe_hash, p_idempotency_key
  )
  RETURNING id INTO v_new;

  RETURN QUERY SELECT 'created'::text, v_new, 0;
END;
$$;

-- Retention cleanup. Never deletes customer enquiries.
CREATE OR REPLACE FUNCTION public.contact_security_cleanup(
  p_log_retention_days integer DEFAULT 90,
  p_rate_retention_hours integer DEFAULT 48
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_logs integer;
  v_rates integer;
  v_tokens integer;
BEGIN
  IF p_log_retention_days < 1 OR p_rate_retention_hours < 25 THEN
    RAISE EXCEPTION 'contact_security_cleanup: retention too short (logs >= 1 day, rates >= 25 hours)';
  END IF;

  DELETE FROM public.contact_security_events
   WHERE created_at < now() - make_interval(days => p_log_retention_days);
  GET DIAGNOSTICS v_logs = ROW_COUNT;

  DELETE FROM public.contact_rate_events
   WHERE created_at < now() - make_interval(hours => p_rate_retention_hours);
  GET DIAGNOSTICS v_rates = ROW_COUNT;

  DELETE FROM public.contact_turnstile_tokens
   WHERE created_at < now() - make_interval(hours => p_rate_retention_hours);
  GET DIAGNOSTICS v_tokens = ROW_COUNT;

  RETURN jsonb_build_object('security_events', v_logs, 'rate_events', v_rates, 'turnstile_tokens', v_tokens);
END;
$$;

REVOKE ALL ON FUNCTION public.contact_rate_check(text, text, jsonb, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.contact_consume_turnstile_token(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.contact_submit(text, jsonb, integer, uuid, text, text, text, text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.contact_security_cleanup(integer, integer) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.contact_rate_check(text, text, jsonb, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.contact_consume_turnstile_token(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.contact_submit(text, jsonb, integer, uuid, text, text, text, text, text, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.contact_security_cleanup(integer, integer) TO service_role;

-- 4. Optional daily cleanup via pg_cron (only if the extension is already installed).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'contact-security-cleanup';
    PERFORM cron.schedule('contact-security-cleanup', '17 3 * * *', 'SELECT public.contact_security_cleanup(90, 48)');
  END IF;
END;
$$;
