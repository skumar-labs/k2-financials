import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarDays, Copy, Download, Loader2, LogOut, PenLine, Plus, Trash2 } from 'lucide-react';
import { BlogLogo } from '@/pages/BlogLayout';
import AdminNav from '@/pages/admin/AdminNav';
import { supabase } from '@/lib/supabase';
import {
  formatEventDate,
  isUpcoming,
  slugify,
  type EventRegistration,
  type K2Event,
} from '@/lib/events';

type Filter = 'upcoming' | 'past' | 'drafts';

export default function AdminEventsPage() {
  const navigate = useNavigate();
  const [events, setEvents] = useState<K2Event[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('upcoming');
  const [pendingDelete, setPendingDelete] = useState<K2Event | null>(null);
  const [rsvpEvent, setRsvpEvent] = useState<K2Event | null>(null);
  const [registrations, setRegistrations] = useState<EventRegistration[] | null>(null);

  useEffect(() => {
    document.title = 'Events — K2 Financials';
    supabase
      .from('events')
      .select('*')
      .order('start_at', { ascending: false })
      .then(({ data, error: fetchError }) => {
        if (fetchError) {
          setError('Could not load events.');
          setEvents([]);
          return;
        }
        setEvents((data ?? []) as K2Event[]);
      });
  }, []);

  // Guests registered per event, for the "RSVPs — 12/40" counts on every row.
  const [guestCounts, setGuestCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    supabase
      .from('event_registrations')
      .select('event_id, guests')
      .then(({ data }) => {
        const counts: Record<string, number> = {};
        for (const row of (data ?? []) as Array<{ event_id: string; guests: number }>) {
          counts[row.event_id] = (counts[row.event_id] ?? 0) + (row.guests ?? 1);
        }
        setGuestCounts(counts);
      });
  }, [registrations]);

  useEffect(() => {
    if (!rsvpEvent) {
      setRegistrations(null);
      return;
    }
    supabase
      .from('event_registrations')
      .select('*')
      .eq('event_id', rsvpEvent.id)
      .order('created_at', { ascending: false })
      .then(({ data, error: fetchError }) => {
        if (fetchError) {
          setError('Could not load RSVPs.');
          setRegistrations([]);
          return;
        }
        setRegistrations((data ?? []) as EventRegistration[]);
      });
  }, [rsvpEvent]);

  const filtered = useMemo(() => {
    if (!events) return [];
    if (filter === 'drafts') return events.filter((event) => event.status === 'draft');
    if (filter === 'past') return events.filter((event) => event.status !== 'draft' && !isUpcoming(event));
    return events.filter((event) => event.status !== 'draft' && isUpcoming(event));
  }, [events, filter]);

  const removeEvent = async () => {
    if (!pendingDelete) return;
    const { error: deleteError } = await supabase.from('events').delete().eq('id', pendingDelete.id);
    if (deleteError) {
      setError('Could not delete the event.');
      return;
    }
    setEvents((current) => (current ?? []).filter((event) => event.id !== pendingDelete.id));
    setPendingDelete(null);
  };

  const duplicateEvent = async (event: K2Event) => {
    setError('');
    const baseSlug = slugify(`${event.title}-copy`);
    const { data: existing } = await supabase.from('events').select('slug').eq('slug', baseSlug).maybeSingle();
    const { data: created, error: insertError } = await supabase
      .from('events')
      .insert({
        title: `${event.title} (copy)`,
        slug: existing ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug,
        summary: event.summary,
        description: event.description,
        start_at: event.start_at,
        end_at: event.end_at,
        location_type: event.location_type,
        venue_name: event.venue_name,
        address: event.address,
        online_url: event.online_url,
        cover_image: event.cover_image,
        price_label: event.price_label,
        rsvp_enabled: event.rsvp_enabled,
        capacity: event.capacity,
        external_registration_url: event.external_registration_url,
        status: 'draft',
        recap: '',
        gallery: [],
      })
      .select('id')
      .single();
    if (insertError || !created) {
      setError('Could not duplicate the event.');
      return;
    }
    navigate(`/admin/events/${created.id}`);
  };

  const downloadCsv = () => {
    if (!registrations || !rsvpEvent) return;
    const rows = [['Name', 'Email', 'Phone', 'Guests', 'Registered at']];
    for (const reg of registrations) {
      rows.push([reg.name, reg.email, reg.phone, String(reg.guests), new Date(reg.created_at).toISOString()]);
    }
    const csv = rows
      .map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${rsvpEvent.slug}-rsvps.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate('/admin', { replace: true });
  };


  return (
    <div className="min-h-screen bg-cream text-dark">
      <header className="border-b border-dark/10 bg-white">
        <div className="mx-auto flex max-w-[1100px] flex-wrap items-center justify-between gap-3 px-5 py-4 lg:px-8">
          <BlogLogo />
          <AdminNav active="events" />
          <button type="button" onClick={signOut} className="inline-flex items-center gap-2 rounded-full border border-dark/15 px-4 py-2 text-[10px] font-extrabold uppercase tracking-[0.13em] text-dark transition-colors hover:border-teal hover:text-teal">
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1100px] px-5 py-10 lg:px-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-[-0.04em]">Events</h1>
            <p className="mt-2 text-sm text-muted">Create events, publish them to the site, and track RSVPs.</p>
          </div>
          <div className="flex gap-2">
            <Link to="/admin/posts" className="inline-flex items-center gap-2 rounded-full border border-dark/15 px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] text-dark transition-colors hover:border-teal hover:text-teal">Blog posts</Link>
            <Link to="/admin/events/new" className="inline-flex items-center justify-center gap-2 rounded-full bg-accent px-6 py-3.5 text-[11px] font-extrabold uppercase tracking-[0.13em] text-dark shadow-[0_12px_30px_rgba(61,220,132,0.25)] transition-all hover:-translate-y-0.5 hover:bg-teal hover:text-white">
              <Plus size={16} strokeWidth={2.6} /> New event
            </Link>
          </div>
        </div>

        <div className="mt-8 flex gap-2">
          {(['upcoming', 'past', 'drafts'] as Filter[]).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={`rounded-full px-4 py-2 text-[10px] font-extrabold uppercase tracking-[0.13em] transition-colors ${filter === value ? 'bg-teal text-white' : 'border border-dark/15 bg-white hover:border-teal'}`}
            >
              {value === 'upcoming' ? 'Upcoming' : value === 'past' ? 'Past' : 'Drafts'}
            </button>
          ))}
        </div>

        {error && <p className="mt-6 rounded-2xl bg-[#fce8e6] px-5 py-4 text-sm font-semibold text-[#9d342c]">{error}</p>}

        {events === null && !error && (
          <div className="flex items-center justify-center gap-3 py-24 text-sm font-semibold text-muted">
            <Loader2 size={18} className="animate-spin" /> Loading events…
          </div>
        )}

        {events !== null && filtered.length === 0 && (
          <div className="mt-8 rounded-[24px] border border-dashed border-dark/20 bg-white px-6 py-16 text-center">
            <CalendarDays size={26} className="mx-auto text-teal" />
            <p className="mt-4 font-display text-lg font-bold">Nothing here yet</p>
            <p className="mt-1 text-sm text-muted">Tap “New event” to create your first event.</p>
          </div>
        )}

        <ul className="mt-8 space-y-4">
          {filtered.map((event) => (
            <li key={event.id} className="rounded-[20px] border border-dark/10 bg-white p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className={`rounded-full px-3 py-1 text-[9px] font-extrabold uppercase tracking-[0.14em] ${event.status === 'published' ? 'bg-light-teal text-teal' : event.status === 'cancelled' ? 'bg-[#fce8e6] text-[#9d342c]' : 'bg-[#FFF3DC] text-[#8a6d2b]'}`}>
                      {event.status === 'published' ? 'Published' : event.status === 'cancelled' ? 'Cancelled' : 'Draft'}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-[0.13em] text-muted">{formatEventDate(event.start_at)}</span>
                    {event.capacity != null && (
                      <span className="rounded-full bg-[#F1F0EC] px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.12em] text-muted">Capacity {event.capacity}</span>
                    )}
                  </div>
                  <h2 className="mt-2 truncate font-display text-lg font-extrabold tracking-[-0.03em]">{event.title}</h2>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button type="button" onClick={() => { setRsvpEvent(event); }} className="inline-flex items-center gap-2 rounded-full border border-dark/15 px-4 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-dark transition-colors hover:border-teal hover:text-teal">
                    RSVPs — {guestCounts[event.id] ?? 0}{event.capacity != null ? `/${event.capacity}` : ''}
                  </button>
                  <button type="button" onClick={() => duplicateEvent(event)} aria-label={`Duplicate ${event.title}`} className="flex h-10 w-10 items-center justify-center rounded-full border border-dark/15 text-dark transition-colors hover:border-teal hover:text-teal"><Copy size={15} /></button>
                  <button type="button" onClick={() => navigate(`/admin/events/${event.id}`)} className="inline-flex items-center gap-2 rounded-full bg-teal px-4 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white transition-colors hover:bg-dark">
                    <PenLine size={13} /> Edit
                  </button>
                  <button type="button" onClick={() => setPendingDelete(event)} aria-label={`Delete ${event.title}`} className="flex h-10 w-10 items-center justify-center rounded-full border border-dark/15 text-[#9d342c] transition-colors hover:bg-[#fce8e6]">
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </main>

      {rsvpEvent && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-dark/60 p-5 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={`RSVPs for ${rsvpEvent.title}`}>
          <div className="max-h-[85vh] w-full max-w-[760px] overflow-auto rounded-[24px] bg-white p-8">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-extrabold tracking-[-0.03em]">RSVPs — {rsvpEvent.title}</h2>
                {registrations && <p className="mt-1 text-sm text-muted">{registrations.length} {registrations.length === 1 ? 'registration' : 'registrations'} · {registrations.reduce((sum, reg) => sum + reg.guests, 0)} total guests</p>}
              </div>
              <div className="flex shrink-0 gap-2">
                <button type="button" onClick={downloadCsv} disabled={!registrations || registrations.length === 0} className="inline-flex items-center gap-2 rounded-full bg-teal px-4 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white transition-colors hover:bg-dark disabled:opacity-50">
                  <Download size={13} /> CSV
                </button>
                <button type="button" onClick={() => setRsvpEvent(null)} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full border border-dark/15 transition-colors hover:bg-cream"><span className="text-lg leading-none">×</span></button>
              </div>
            </div>
            {registrations === null && <p className="py-10 text-center text-sm font-semibold text-muted"><Loader2 size={16} className="mr-2 inline animate-spin" />Loading…</p>}
            {registrations !== null && registrations.length === 0 && <p className="py-10 text-center text-sm text-muted">No RSVPs yet.</p>}
            {registrations !== null && registrations.length > 0 && (
              <div className="mt-6 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-dark/10 text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted">
                      <th className="py-2 pr-4">Name</th><th className="py-2 pr-4">Email</th><th className="py-2 pr-4">Phone</th><th className="py-2 pr-4">Guests</th><th className="py-2 pr-4">Date</th><th className="py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {registrations.map((reg) => (
                      <tr key={reg.id} className="border-b border-dark/5">
                        <td className="py-3 pr-4 font-bold">{reg.name}</td>
                        <td className="py-3 pr-4 text-muted">{reg.email}</td>
                        <td className="py-3 pr-4 text-muted">{reg.phone || '—'}</td>
                        <td className="py-3 pr-4">{reg.guests}</td>
                        <td className="py-3 pr-4 text-muted">{new Date(reg.created_at).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' })}</td>
                        <td className="py-3">
                          <button
                            type="button"
                            aria-label={`Delete RSVP from ${reg.name}`}
                            onClick={async () => {
                              await supabase.from('event_registrations').delete().eq('id', reg.id);
                              setRegistrations((current) => (current ?? []).filter((item) => item.id !== reg.id));
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-full text-[#9d342c] transition-colors hover:bg-[#fce8e6]"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {pendingDelete && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-dark/60 p-5 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Confirm delete">
          <div className="w-full max-w-[420px] rounded-[24px] bg-white p-8 text-center">
            <h2 className="font-display text-xl font-extrabold tracking-[-0.03em]">Delete this event?</h2>
            <p className="mt-3 text-sm leading-6 text-muted">“{pendingDelete.title}” and its RSVPs will be removed permanently. This can’t be undone.</p>
            <div className="mt-7 flex gap-3">
              <button type="button" onClick={() => setPendingDelete(null)} className="flex-1 rounded-full border border-dark/15 px-4 py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] transition-colors hover:border-teal">Keep it</button>
              <button type="button" onClick={removeEvent} className="flex-1 rounded-full bg-[#9d342c] px-4 py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#7d271f]">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
