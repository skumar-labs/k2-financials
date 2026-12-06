/*
# Contact and newsletter submissions (stored privately, emailed via Brevo)

1. New Tables
- `public.contact_submissions`
  - `id` (uuid, primary key, default gen_random_uuid())
  - `created_at` (timestamptz, default now())
  - `name` (text, not null, max 120) - visitor name
  - `email` (text, not null, max 254) - visitor email
  - `phone` (text, max 40, optional) - visitor phone
  - `service` (text, max 80, optional) - selected service
  - `message` (text, not null, max 5000) - visitor message
  - `source_page` (text, optional) - page path the form was submitted from
  - `ip_hash` (text, optional) - salted SHA-256 of visitor IP for rate limiting only
  - `user_agent` (text, optional) - browser user agent
  - `status` (text, default 'new', check new/contacted/closed/spam) - follow-up state
  - `notify_sent`, `autoreply_sent` (bool, default false) - Brevo email tracking
  - `email_error` (text, optional) - last email failure reason
- `public.newsletter_subscribers`
  - `id` (uuid, primary key, default gen_random_uuid())
  - `created_at` (timestamptz, default now())
  - `email` (text, unique, not null)
  - `consent_text` (text, not null) - exact consent wording agreed to
  - `source_page` (text, optional)
  - `ip_hash` (text, optional) - salted SHA-256 of visitor IP for rate limiting only
  - `brevo_synced` (bool, default false) - whether the contact was pushed to Brevo
  - `unsubscribed_at` (timestamptz, optional)

2. Security
- Row-level security is ENABLED on both tables.
- NO policies are created on either table. The public anon/authenticated keys
  therefore cannot read or write any row. Only the service role (used by the
  `contact` edge function) can touch these tables.
- Grants: SELECT/INSERT/UPDATE on both tables to `service_role` only, for the
  edge function's insert, rate-limit count, and post-send status updates.

3. Indexes
- `contact_submissions_ip_hash_created_at_idx` on (ip_hash, created_at DESC)
- `newsletter_subscribers_ip_hash_created_at_idx` on (ip_hash, created_at DESC)
  Both support the edge function's rolling 10-minute rate-limit count.

4. Important Notes
- Length limits are also enforced with CHECK constraints as defence in depth;
  the edge function validates and trims before inserting.
- Never add anon/authenticated policies to these tables: submissions are
  personal information and must only be reachable server-side.
*/

CREATE TABLE IF NOT EXISTS public.contact_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL CHECK (char_length(name) <= 120),
  email text NOT NULL CHECK (char_length(email) <= 254),
  phone text CHECK (char_length(phone) <= 40),
  service text CHECK (char_length(service) <= 80),
  message text NOT NULL CHECK (char_length(message) <= 5000),
  source_page text,
  ip_hash text,
  user_agent text,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'closed', 'spam')),
  notify_sent boolean NOT NULL DEFAULT false,
  autoreply_sent boolean NOT NULL DEFAULT false,
  email_error text
);

CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  email text NOT NULL UNIQUE,
  consent_text text NOT NULL,
  source_page text,
  ip_hash text,
  brevo_synced boolean NOT NULL DEFAULT false,
  unsubscribed_at timestamptz
);

CREATE INDEX IF NOT EXISTS contact_submissions_ip_hash_created_at_idx
  ON public.contact_submissions (ip_hash, created_at DESC);

CREATE INDEX IF NOT EXISTS newsletter_subscribers_ip_hash_created_at_idx
  ON public.newsletter_subscribers (ip_hash, created_at DESC);

ALTER TABLE public.contact_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.contact_submissions FROM anon, authenticated;
REVOKE ALL ON public.newsletter_subscribers FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE ON public.contact_submissions TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.newsletter_subscribers TO service_role;
