/*
# Create events and event registrations

1. Plain-English explanation
- Adds an events feature: the site can publish upcoming events (seminars, webinars,
  workshops), visitors can view details and register (RSVP), and the admin can manage
  everything from the existing admin panel.

2. New Tables
- `public.events`: one row per event.
  - `id` (uuid, primary key), `created_at`, `updated_at` (auto-touch trigger)
  - `title` (text, not null) — event name.
  - `slug` (text, unique, not null) — URL-friendly identifier, editable.
  - `summary` (text, max 200) — short teaser for cards.
  - `description` (text) — markdown body shown on the detail page.
  - `start_at`, `end_at` (timestamptz) — start and optional end time.
  - `location_type` (text) — 'in_person', 'online', or 'hybrid'.
  - `venue_name`, `address`, `online_url` (text) — where it happens / join link.
  - `cover_image` (text) — public URL of a cover image in the event-images bucket.
  - `price_label` (text, default 'Free') — what to show as the price.
  - `rsvp_enabled` (boolean, default true) — whether the built-in RSVP form shows.
  - `capacity` (int, null = unlimited) — max total guests.
  - `external_registration_url` (text) — third-party registration link.
  - `status` (text) — 'draft', 'published', or 'cancelled'.
  - `recap` (text) — markdown recap shown after the event.
  - `gallery` (text[], default empty) — public URLs of recap photos.
- `public.event_registrations`: one row per RSVP.
  - `id` (uuid, primary key), `created_at`
  - `event_id` (uuid, references events, cascades on delete)
  - `name` (text, not null), `email` (text, not null, stored lowercase), `phone` (text)
  - `guests` (int, 1-10, default 1)
  - Unique on (event_id, email) so one email registers once per event.

3. Security changes (RLS)
- RLS enabled on both tables.
- `events`:
  - Public (anon + authenticated) can SELECT rows with status 'published' or 'cancelled'
    (cancelled stays fetchable so detail pages can show the cancelled banner).
  - Admin emails (same list as the blog) get full CRUD via their own policies.
- `event_registrations`:
  - No public access of any kind. The edge function (service_role) inserts and reads.
  - Admin (same email list) can SELECT and DELETE to view and manage the RSVP list.
- Grants are limited to the verbs each role actually uses.
- Storage: creates the public-read `event-images` bucket (images, 5 MB), public SELECT,
  and admin-only INSERT/UPDATE/DELETE scoped to the admin email list and a
  user-id-named folder.

4. Important Notes
- RSVP inserts happen only through the `contact` edge function using the service role,
  never directly from the browser.
- The admin email list matches the blog policies; edit all policies together when the
  admin changes.
*/

CREATE TABLE IF NOT EXISTS public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  summary text CHECK (summary IS NULL OR char_length(summary) <= 200) DEFAULT '',
  description text NOT NULL DEFAULT '',
  start_at timestamptz NOT NULL,
  end_at timestamptz,
  location_type text NOT NULL DEFAULT 'in_person' CHECK (location_type IN ('in_person','online','hybrid')),
  venue_name text DEFAULT '',
  address text DEFAULT '',
  online_url text DEFAULT '',
  cover_image text DEFAULT '',
  price_label text NOT NULL DEFAULT 'Free',
  rsvp_enabled boolean NOT NULL DEFAULT true,
  capacity integer CHECK (capacity IS NULL OR capacity > 0),
  external_registration_url text DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','cancelled')),
  recap text NOT NULL DEFAULT '',
  gallery text[] NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS events_status_start_at_idx ON public.events (status, start_at);

CREATE TABLE IF NOT EXISTS public.event_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL,
  phone text DEFAULT '',
  guests integer NOT NULL DEFAULT 1 CHECK (guests BETWEEN 1 AND 10),
  UNIQUE (event_id, email)
);

CREATE INDEX IF NOT EXISTS event_registrations_event_idx ON public.event_registrations (event_id);

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.set_events_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS events_updated_at ON public.events;
CREATE TRIGGER events_updated_at
BEFORE UPDATE ON public.events
FOR EACH ROW
EXECUTE FUNCTION public.set_events_updated_at();

GRANT SELECT ON public.events TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.events TO authenticated;
GRANT SELECT, DELETE ON public.event_registrations TO authenticated;
GRANT INSERT, SELECT ON public.event_registrations TO service_role;

DROP POLICY IF EXISTS "Public can read published or cancelled events" ON public.events;
CREATE POLICY "Public can read published or cancelled events"
ON public.events FOR SELECT
TO anon, authenticated
USING (status IN ('published','cancelled'));

DROP POLICY IF EXISTS "Admin can create events" ON public.events;
CREATE POLICY "Admin can create events"
ON public.events FOR INSERT
TO authenticated
WITH CHECK ((auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com']));

DROP POLICY IF EXISTS "Admin can update events" ON public.events;
CREATE POLICY "Admin can update events"
ON public.events FOR UPDATE
TO authenticated
USING ((auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com']))
WITH CHECK ((auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com']));

DROP POLICY IF EXISTS "Admin can delete events" ON public.events;
CREATE POLICY "Admin can delete events"
ON public.events FOR DELETE
TO authenticated
USING ((auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com']));

DROP POLICY IF EXISTS "Admin can read event registrations" ON public.event_registrations;
CREATE POLICY "Admin can read event registrations"
ON public.event_registrations FOR SELECT
TO authenticated
USING ((auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com']));

DROP POLICY IF EXISTS "Admin can delete event registrations" ON public.event_registrations;
CREATE POLICY "Admin can delete event registrations"
ON public.event_registrations FOR DELETE
TO authenticated
USING ((auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com']));

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('event-images', 'event-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Anyone can read event images" ON storage.objects;
CREATE POLICY "Anyone can read event images"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'event-images');

DROP POLICY IF EXISTS "Admin can upload event images" ON storage.objects;
CREATE POLICY "Admin can upload event images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'event-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND (auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com'])
);

DROP POLICY IF EXISTS "Admin can replace event images" ON storage.objects;
CREATE POLICY "Admin can replace event images"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'event-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND (auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com'])
)
WITH CHECK (
  bucket_id = 'event-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND (auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com'])
);

DROP POLICY IF EXISTS "Admin can delete event images" ON storage.objects;
CREATE POLICY "Admin can delete event images"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'event-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND (auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com'])
);

REVOKE EXECUTE ON FUNCTION public.set_events_updated_at() FROM PUBLIC, anon, authenticated;