/*
# Public "spots taken" count for events

1. Plain-English explanation
- Event pages need to show "N spots left" and hide the RSVP form when an event is full.
  Registrations are private (no public read access), so the browser can't count them.
- This adds a small function that returns only the total number of guests registered
  for one published event. It never exposes names, emails or any other RSVP details.

2. New functions
- `public.event_spots_taken(p_event_id uuid) returns integer`
  - SECURITY DEFINER so it can read event_registrations on the visitor's behalf.
  - Returns 0 for events that are not published (drafts stay invisible).

3. Security changes
- EXECUTE granted to anon and authenticated; revoked from PUBLIC first.
*/

CREATE OR REPLACE FUNCTION public.event_spots_taken(p_event_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(SUM(r.guests), 0)::integer
  FROM public.event_registrations r
  JOIN public.events e ON e.id = r.event_id
  WHERE r.event_id = p_event_id
    AND e.status = 'published';
$$;

REVOKE ALL ON FUNCTION public.event_spots_taken(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.event_spots_taken(uuid) TO anon, authenticated;
