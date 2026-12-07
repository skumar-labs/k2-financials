/*
# Add ip_hash to event_registrations for rate limiting

1. Plain-English explanation
- The RSVP flow shares the contact form's abuse protection, which counts recent
  submissions per hashed visitor IP. The event_registrations table needs to store
  that hash, so this adds the column and a matching index.

2. Tables modified
- `public.event_registrations`: new `ip_hash` (text, empty string default) column
  and an index on (ip_hash, created_at DESC) for the rate-limit count query.

3. Security changes
- None. RLS unchanged; the column is only written by the edge function's service role.

4. Important Notes
- Existing rows keep an empty hash, which simply never matches the rate limiter.
*/

ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS ip_hash text NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS event_registrations_ip_hash_idx
ON public.event_registrations (ip_hash, created_at DESC);