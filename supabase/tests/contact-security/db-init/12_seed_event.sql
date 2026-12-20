-- One published, future event with plenty of space, for the RSVP rate-limit tests.
INSERT INTO public.events (id, title, slug, summary, start_at, status, capacity, location_type)
VALUES ('00000000-0000-4000-8000-0000000000e1', 'Rate limit test event', 'rate-limit-test-event', '',
        now() + interval '30 days', 'published', 500, 'online')
ON CONFLICT (id) DO NOTHING;
