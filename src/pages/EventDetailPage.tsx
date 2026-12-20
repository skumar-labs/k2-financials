import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowUpRight, ArrowRight, CalendarDays, CalendarPlus, Check, Clock, Loader2, MapPin, Mountain, Video } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  eventDirectionsUrl,
  eventGoogleCalendarUrl,
  eventLocationLabel,
  formatEventDate,
  formatEventTimeRange,
  isUpcoming,
  renderMarkdown,
  downloadIcs,
  type K2Event,
} from '@/lib/events';
import BlogLayout from '@/pages/BlogLayout';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Generic invoke error (FunctionsHttpError etc.) — the real message is in the response body. */
async function invokeRsvp(body: Record<string, unknown>): Promise<{ ok: boolean; error?: string; message?: string }> {
  const { data, error } = await supabase.functions.invoke('contact', { body });
  if (error) {
    // For non-2xx replies the function's JSON ({ ok:false, error }) is on error.context (a Response).
    const context = (error as { context?: unknown }).context;
    if (context instanceof Response) {
      try {
        const parsed = (await context.json()) as { error?: unknown };
        if (typeof parsed.error === 'string' && parsed.error) return { ok: false, error: parsed.error };
      } catch {
        // fall through to the generic message
      }
    }
    return { ok: false, error: 'Something went wrong' };
  }
  return (data ?? { ok: true }) as { ok: boolean; error?: string };
}

function useDocumentMeta(title: string, imageUrl: string | null) {
  useEffect(() => {
    document.title = title;
    const setMeta = (attr: string, key: string, content: string) => {
      let tag = document.head.querySelector(`meta[${attr}="${key}"]`);
      if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute(attr, key);
        document.head.appendChild(tag);
      }
      tag.setAttribute('content', content);
    };
    setMeta('property', 'og:title', title);
    if (imageUrl) {
      setMeta('property', 'og:image', imageUrl);
      setMeta('name', 'twitter:image', imageUrl);
    }
  }, [title, imageUrl]);
}

// Server messages that are safe and useful to show the visitor as-is.
const FRIENDLY_ERRORS = [
  'This event is full',
  'Only ',
  'This event has already started.',
  'Registration is not open for this event.',
  'Please enter a valid email address.',
  'Too many requests. Please try again later.',
  "You've reached the limit for this form.",
];

function RsvpForm({ event, onRegistered }: { event: K2Event; onRegistered: () => void }) {
  const [status, setStatus] = useState<'idle' | 'sending' | 'success'>('idle');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const submit = async (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault();
    const form = formEvent.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name') ?? '').trim();
    const email = String(data.get('email') ?? '').trim();
    const guests = Number(data.get('guests') ?? '1');
    if (!name) {
      setError('Please enter your name');
      return;
    }
    if (!EMAIL_PATTERN.test(email)) {
      setError('Please enter a valid email');
      return;
    }
    setError('');
    setStatus('sending');
    try {
      const result = await invokeRsvp({
        type: 'rsvp',
        eventId: event.id,
        name,
        email,
        phone: String(data.get('phone') ?? '').trim(),
        guests,
        company: String(data.get('company') ?? ''),
        sourcePage: window.location.pathname,
      });
      if (!result.ok) {
        const serverError = result.error ?? '';
        const friendly = FRIENDLY_ERRORS.some((prefix) => serverError.startsWith(prefix));
        setError(friendly ? serverError : 'Something went wrong. Please call 437-374-7679 or try again.');
        setStatus('idle');
        return;
      }
      onRegistered();
      setStatus('success');
      setMessage(result.message ?? "You're registered! Check your inbox for a confirmation email with a calendar invite.");
      form.reset();
    } catch (cause) {
      console.error('RSVP submission failed', cause);
      setError('Something went wrong. Please call 437-374-7679 or try again.');
      setStatus('idle');
    }
  };

  if (status === 'success') {
    return (
      <div className="rounded-xl bg-light-teal px-4 py-3 text-sm font-semibold text-teal">
        <span className="inline-flex items-center gap-2"><Check size={15} />{message}</span>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {error && <div className="rounded-xl bg-[#fce8e6] px-4 py-3 text-sm font-semibold text-[#9d342c]">{error}</div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="field"><span>Name</span><input required name="name" maxLength={120} autoComplete="name" placeholder="Your full name" /></label>
        <label className="field"><span>Email</span><input required type="email" name="email" placeholder="you@example.com" /></label>
        <label className="field"><span>Phone</span><input name="phone" placeholder="Your phone number" /></label>
        <label className="field"><span>Guests</span><select name="guests" defaultValue="1">{Array.from({ length: 10 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</select></label>
      </div>
      <input type="text" name="company" value="" onChange={() => {}} tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px', overflow: 'hidden' }} />
      <button type="submit" disabled={status === 'sending'} className="group inline-flex items-center gap-3 rounded-full bg-teal px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] text-white transition-all duration-300 hover:-translate-y-1 hover:bg-dark disabled:cursor-wait disabled:opacity-60">
        {status === 'sending' ? 'Reserving…' : 'Reserve my spot'} <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-dark transition-transform duration-300 group-hover:rotate-[-45deg]"><ArrowUpRight size={16} /></span>
      </button>
      <p className="text-[11px] leading-5 text-muted">By registering, you agree to our <Link to="/privacy" className="font-semibold text-teal underline underline-offset-2 hover:text-dark">Privacy Policy</Link>.</p>
    </form>
  );
}

export default function EventDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [event, setEvent] = useState<K2Event | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [spotsTaken, setSpotsTaken] = useState<number | null>(null);
  const [spotsVersion, setSpotsVersion] = useState(0);

  useEffect(() => {
    if (!event || event.capacity == null) return;
    let active = true;
    supabase.rpc('event_spots_taken', { p_event_id: event.id }).then(({ data, error }) => {
      if (!active) return;
      if (error) {
        console.error('spots lookup failed', error);
        setSpotsTaken(0); // fail open: show the form; the server still enforces capacity
        return;
      }
      setSpotsTaken(typeof data === 'number' ? data : 0);
    });
    return () => {
      active = false;
    };
  }, [event, spotsVersion]);

  useEffect(() => {
    let active = true;
    supabase
      .from('events')
      .select('*')
      .eq('slug', slug ?? '')
      .in('status', ['published', 'cancelled'])
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        if (data) setEvent(data as K2Event);
        setState(data ? 'ready' : 'missing');
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const upcoming = event ? isUpcoming(event) : false;
  useDocumentMeta(event ? `${event.title} | K2 Financials Events` : 'Event | K2 Financials', event?.cover_image || null);

  if (state === 'loading') {
    return <BlogLayout><div className="flex min-h-[50vh] items-center justify-center"><Loader2 size={24} className="animate-spin text-teal" /></div></BlogLayout>;
  }

  if (state === 'missing' || !event) {
    return (
      <BlogLayout>
        <div className="mx-auto flex min-h-[50vh] max-w-[720px] flex-col items-center justify-center px-5 text-center">
          <Mountain size={36} className="text-teal" />
          <h1 className="mt-5 font-display text-3xl font-extrabold tracking-[-0.04em] text-dark">Event not found</h1>
          <p className="mt-3 text-sm text-muted">This event may have been removed or the link is wrong.</p>
          <Link to="/events" className="mt-6 rounded-full bg-teal px-6 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] text-white transition-colors hover:bg-dark">All events</Link>
        </div>
      </BlogLayout>
    );
  }

  const cancelled = event.status === 'cancelled';
  const directionsUrl = eventDirectionsUrl(event);
  const spotsLeft = event.capacity != null && spotsTaken != null
    ? Math.max(0, event.capacity - spotsTaken)
    : null;
  const spotsLoading = event.capacity != null && spotsTaken == null;
  const googleCal = eventGoogleCalendarUrl(event);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: event.title,
    description: event.summary || undefined,
    image: event.cover_image || undefined,
    startDate: event.start_at,
    endDate: event.end_at ?? undefined,
    eventStatus: cancelled ? 'https://schema.org/EventCancelled' : 'https://schema.org/EventScheduled',
    eventAttendanceMode: event.location_type === 'online'
      ? 'https://schema.org/OnlineEventAttendanceMode'
      : event.location_type === 'hybrid'
        ? 'https://schema.org/MixedEventAttendanceMode'
        : 'https://schema.org/OfflineEventAttendanceMode',
    location: event.location_type === 'online'
      ? { '@type': 'VirtualLocation', url: event.online_url || 'https://k2financials.com' }
      : { '@type': 'Place', name: event.venue_name || event.title, address: event.address || 'Greater Toronto Area, ON' },
    isAccessibleForFree: /free/i.test(event.price_label),
    organizer: { '@type': 'Organization', name: 'K2 Financials', url: 'https://k2financials.com' },
  };

  return (
    <BlogLayout>
      <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
      <article className="pb-24 pt-32 sm:pt-36">
        {event.cover_image && (
          <div className="mx-auto max-w-[1200px] px-5 lg:px-10">
            <div className="h-64 overflow-hidden rounded-[24px] sm:h-80">
              <img src={event.cover_image} alt={`${event.title} cover`} className="h-full w-full object-cover" />
            </div>
          </div>
        )}
        <div className="mx-auto max-w-[860px] px-5 lg:px-10">
          <Link to="/events" className="mt-10 inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-teal transition-colors hover:text-dark"><ArrowRight size={14} className="rotate-180" />All events</Link>
          <h1 className="mt-5 font-display text-[clamp(2rem,4.4vw,3.2rem)] font-extrabold leading-[1.05] tracking-[-0.05em] text-dark">{event.title}</h1>
          {cancelled && <div className="mt-6 rounded-xl bg-[#fce8e6] px-4 py-3 text-sm font-bold text-[#9d342c]">Cancelled — this event will no longer take place.</div>}
          {event.summary ? <p className="mt-5 text-lg leading-8 text-muted">{event.summary}</p> : null}

          <dl className="mt-8 grid gap-4 rounded-[20px] border border-dark/10 bg-white p-6 sm:grid-cols-2">
            <div className="flex items-start gap-3"><CalendarDays size={18} className="mt-0.5 shrink-0 text-teal" /><div><dt className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Date</dt><dd className="mt-1 text-sm font-bold text-dark">{formatEventDate(event.start_at)}</dd></div></div>
            <div className="flex items-start gap-3"><Clock size={18} className="mt-0.5 shrink-0 text-teal" /><div><dt className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Time</dt><dd className="mt-1 text-sm font-bold text-dark">{formatEventTimeRange(event.start_at, event.end_at)} <span className="font-medium text-muted">(Toronto time)</span></dd></div></div>
            <div className="flex items-start gap-3 sm:col-span-2">{event.location_type === 'online' ? <Video size={18} className="mt-0.5 shrink-0 text-teal" /> : <MapPin size={18} className="mt-0.5 shrink-0 text-teal" />}<div><dt className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Location</dt><dd className="mt-1 text-sm font-bold text-dark">{eventLocationLabel(event)}{event.price_label ? <span className="ml-2 rounded-full bg-light-teal px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.1em] text-teal">{event.price_label}</span> : null}</dd>
              {directionsUrl && <dd className="mt-2"><a href={directionsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-teal underline underline-offset-4 hover:text-dark">{event.location_type !== 'online' && 'Get directions'}{event.location_type === 'online' && 'Open link'} <ArrowUpRight size={13} /></a></dd>}
            </div></div>
          </dl>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a href={googleCal} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border border-dark/15 px-5 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.13em] text-dark transition-colors hover:bg-teal hover:text-white"><CalendarPlus size={14} />Google Calendar</a>
            <button type="button" onClick={() => downloadIcs(event)} className="inline-flex items-center gap-2 rounded-full border border-dark/15 px-5 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.13em] text-dark transition-colors hover:bg-teal hover:text-white"><CalendarPlus size={14} />Add to calendar (.ics)</button>
          </div>

          {event.description && (
            <div className="prose-k2 mt-10" dangerouslySetInnerHTML={{ __html: renderMarkdown(event.description) }} />
          )}

          {!upcoming && !cancelled && (
            <div className="mt-12 rounded-[20px] border border-dark/10 bg-cream p-7">
              <h2 className="font-display text-xl font-extrabold tracking-[-0.03em] text-dark">This event has ended</h2>
              {event.recap ? <div className="prose-k2 mt-4" dangerouslySetInnerHTML={{ __html: renderMarkdown(event.recap) }} /> : <p className="mt-3 text-sm text-muted">A recap will be posted soon.</p>}
              {event.gallery.length > 0 && (
                <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {event.gallery.map((src) => <img key={src} src={src} alt="Event photo" className="aspect-[4/3] w-full rounded-xl object-cover" loading="lazy" />)}
                </div>
              )}
            </div>
          )}

          {upcoming && !cancelled && (event.rsvp_enabled || event.external_registration_url) && (
            <div className="mt-12 rounded-[20px] border border-dark/10 bg-white p-7 shadow-[0_14px_40px_rgba(15,47,45,0.07)]">
              <h2 className="font-display text-xl font-extrabold tracking-[-0.03em] text-dark">Reserve your spot</h2>
              {event.rsvp_enabled ? (
                <>
                  {spotsLoading && <p className="mt-4 text-sm font-semibold text-muted"><Loader2 size={14} className="mr-2 inline animate-spin" />Checking availability…</p>}
                  {spotsLeft != null && spotsLeft > 0 && <p className="mt-2 text-sm font-semibold text-teal">{spotsLeft} {spotsLeft === 1 ? 'spot' : 'spots'} left</p>}
                  {spotsLeft != null && spotsLeft <= 0 && <p className="mt-3 rounded-xl bg-[#fce8e6] px-4 py-3 text-sm font-bold text-[#9d342c]">This event is full. Call 437-374-7679 to join the waitlist.</p>}
                  {(event.capacity == null || (spotsLeft != null && spotsLeft > 0)) && (
                    <div className="mt-6"><RsvpForm event={event} onRegistered={() => setSpotsVersion((value) => value + 1)} /></div>
                  )}
                </>
              ) : (
                <a href={event.external_registration_url} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex items-center gap-3 rounded-full bg-teal px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] text-white transition-all duration-300 hover:-translate-y-1 hover:bg-dark">Register <ArrowUpRight size={16} /></a>
              )}
            </div>
          )}
        </div>
      </article>
    </BlogLayout>
  );
}
