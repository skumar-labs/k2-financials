/*
# Calculator report leads

1. Plain-English explanation
- When a visitor asks for a calculator report by email, the website emails the PDF to them
  and to Sudhir, and records the request here as a lead so Sudhir can follow up from /admin/leads.
- The PDF itself is NOT stored; only who asked, which calculator, and the headline numbers.

2. New table: public.report_leads
- tool, first_name, email, province, tax_year, summary (headline numbers as text)
- newsletter_opt_in (CASL consent given in the form), consent_text
- delivery tracking: client_email_sent, owner_email_sent, email_error
- follow-up: status ('new' | 'contacted' | 'client' | 'closed'), notes
- ip_hash (for rate limiting only)

3. Security
- RLS on. No public access: the edge function (service role) inserts.
- Admin (same emails as posts/events) can read, update and delete.
*/

CREATE TABLE IF NOT EXISTS public.report_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  tool text NOT NULL CHECK (tool IN ('t4-vs-t5', 'personal-tax', 'fhsa-couples', 'wealth-growth')),
  first_name text NOT NULL CHECK (char_length(first_name) BETWEEN 1 AND 80),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254),
  province text CHECK (province IS NULL OR char_length(province) <= 40),
  tax_year integer CHECK (tax_year IS NULL OR tax_year BETWEEN 2000 AND 2100),
  summary text CHECK (summary IS NULL OR char_length(summary) <= 4000),
  newsletter_opt_in boolean NOT NULL DEFAULT false,
  consent_text text,
  client_email_sent boolean NOT NULL DEFAULT false,
  owner_email_sent boolean NOT NULL DEFAULT false,
  email_error text,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'client', 'closed')),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 4000),
  ip_hash text
);

CREATE INDEX IF NOT EXISTS report_leads_created_at_idx ON public.report_leads (created_at DESC);
CREATE INDEX IF NOT EXISTS report_leads_ip_hash_idx ON public.report_leads (ip_hash, created_at DESC);

ALTER TABLE public.report_leads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.report_leads FROM anon;

CREATE POLICY "Admin can read report leads" ON public.report_leads
  FOR SELECT TO authenticated
  USING ((auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com']));

CREATE POLICY "Admin can update report leads" ON public.report_leads
  FOR UPDATE TO authenticated
  USING ((auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com']))
  WITH CHECK ((auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com']));

CREATE POLICY "Admin can delete report leads" ON public.report_leads
  FOR DELETE TO authenticated
  USING ((auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com']));
