-- A pre-existing customer enquiry, inserted BEFORE the security migration runs.
-- The integration tests assert the migration leaves it exactly as it was.
INSERT INTO public.contact_submissions (id, created_at, name, email, phone, service, message, source_page, status)
VALUES (
  '00000000-0000-4000-8000-000000000001',
  '2026-12-10 15:00:00+00',
  'Existing Customer',
  'existing.customer@example.com',
  '416-555-0100',
  'Investments',
  'Pre-existing enquiry that must not change. It is 5,000 chars max under the old rules.',
  '/',
  'contacted'
);
