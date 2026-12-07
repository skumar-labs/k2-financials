import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock, List, MapPin, Mountain, Video } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  calendarGrid,
  eventLocationLabel,
  formatEventMonth,
  formatEventShortDate,
  formatEventTime,
  formatEventTimeRange,
  isUpcoming,
  todayTorontoKey,
  torontoDateKey,
  type K2Event,
} from '@/lib/events';
import BlogLayout from '@/pages/BlogLayout';

function EventCover({ event, className }: { event: K2Event; className?: string }) {
  if (event.cover_image) {
    return <img src={event.cover_image} alt={`${event.title} cover`} className={`${className ?? ''} h-full w-full object-cover`} loading="lazy" />;
  }
  return (
    <div className={`${className ?? ''} flex h-full w-full items-center justify-center bg-teal`}>
      <Mountain size={40} strokeWidth={1.6} className="text-accent" />
    </div>
  );
}

function EventCard({ event }: { event: K2Event }) {
  const cancelled = event.status === 'cancelled';
  return (
    <article className="group flex flex-col overflow-hidden rounded-[24px] border border-dark/10 bg-white shadow-[0_14px_40px_rgba(15,47,45,0.08)] transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_22px_55px_rgba(15,47,45,0.14)]">
      <div className="relative h-48 overflow-hidden">
        <EventCover event={event} className="transition-transform duration-700 group-hover:scale-105" />
        <span className="absolute left-4 top-4 rounded-2xl bg-white/95 px-3 py-1.5 text-center shadow-md">
          <span className={`block font-display text-lg font-extrabold leading-none tracking-[-0.03em] ${cancelled ? 'text-[#9d342c] line-through' : 'text-dark'}`}>{new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', day: 'numeric' }).format(new Date(event.start_at))}</span>
          <span className="mt-0.5 block text-[9px] font-bold uppercase tracking-[0.14em] text-muted">{new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', month: 'short' }).format(new Date(event.start_at))}</span>
        </span>
        {cancelled && <span className="absolute right-4 top-4 rounded-full bg-[#9d342c] px-3 py-1 text-[9px] font-extrabold uppercase tracking-[0.14em] text-white">Cancelled</span>}
      </div>
      <div className="flex flex-1 flex-col p-6">
        <h3 className="font-display text-lg font-extrabold leading-snug tracking-[-0.03em] text-dark">{event.title}</h3>
        {event.summary ? <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted">{event.summary}</p> : null}
        <div className="mt-4 space-y-1.5 text-[13px] text-muted">
          <p className="flex items-center gap-2"><Clock size={14} className="shrink-0 text-teal" />{formatEventTimeRange(event.start_at, event.end_at)}</p>
          <p className="flex items-center gap-2">{event.location_type === 'online' ? <Video size={14} className="shrink-0 text-teal" /> : <MapPin size={14} className="shrink-0 text-teal" />}<span className="truncate">{eventLocationLabel(event)}</span></p>
        </div>
        <Link to={`/events/${event.slug}`} className="mt-5 inline-flex items-center gap-2 self-start rounded-full bg-teal px-5 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.13em] text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-dark">Details <ArrowUpRight size={14} /></Link>
      </div>
    </article>
  );
}

function CalendarView({ events }: { events: K2Event[] }) {
  const now = new Date();
  const [view, setView] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [selected, setSelected] = useState<string | null>(null);

  const byDay = useMemo(() => {
    const map = new Map<string, K2Event[]>();
    for (const event of events) {
      const key = torontoDateKey(event.start_at);
      map.set(key, [...(map.get(key) ?? []), event]);
    }
    return map;
  }, [events]);

  const weeks = calendarGrid(view.year, view.month);
  const today = todayTorontoKey();
  const selectedEvents = selected ? byDay.get(selected) ?? [] : [];
  const monthEvents = events
    .filter((event) => torontoDateKey(event.start_at).startsWith(`${view.year}-${String(view.month + 1).padStart(2, '0')}`))
    .sort((a, b) => a.start_at.localeCompare(b.start_at));

  const shiftMonth = (delta: number) => setView(({ year, month }) => {
    const next = new Date(Date.UTC(year, month + delta, 1));
    return { year: next.getUTCFullYear(), month: next.getUTCMonth() };
  });

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-extrabold tracking-[-0.03em] text-dark">{formatEventMonth(view.year, view.month)}</h2>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => shiftMonth(-1)} aria-label="Previous month" className="flex h-10 w-10 items-center justify-center rounded-full border border-dark/15 text-dark transition-colors hover:bg-teal hover:text-white"><ChevronLeft size={17} /></button>
          <button type="button" onClick={() => setView({ year: now.getFullYear(), month: now.getMonth() })} className="rounded-full border border-dark/15 px-4 py-2 text-[10px] font-extrabold uppercase tracking-[0.13em] text-dark transition-colors hover:bg-teal hover:text-white">Today</button>
          <button type="button" onClick={() => shiftMonth(1)} aria-label="Next month" className="flex h-10 w-10 items-center justify-center rounded-full border border-dark/15 text-dark transition-colors hover:bg-teal hover:text-white"><ChevronRight size={17} /></button>
        </div>
      </div>
      <div className="hidden rounded-[20px] border border-dark/10 bg-white p-4 sm:block">
        <div className="grid grid-cols-7 gap-px text-center">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <div key={day} className="py-2 text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted">{day}</div>)}
          {weeks.flat().map((cell, index) => {
            if (!cell) return <div key={index} className="min-h-[92px] rounded-lg bg-cream/40" />;
            const dayEvents = byDay.get(cell.iso) ?? [];
            const isToday = cell.iso === today;
            return (
              <div key={cell.iso} className={`min-h-[92px] rounded-lg border p-1.5 text-left transition-colors ${cell.iso === selected ? 'border-teal bg-light-teal' : 'border-dark/5'} ${isToday ? 'bg-light-teal/60' : ''}`}>
                <span className={`text-xs font-bold ${isToday ? 'flex h-6 w-6 items-center justify-center rounded-full bg-teal text-white' : 'text-dark'}`}>{cell.day}</span>
                <div className="mt-1 space-y-1">
                  {dayEvents.slice(0, 2).map((event) => (
                    <button type="button" key={event.id} onClick={() => setSelected(cell.iso)} className={`block w-full truncate rounded-md px-1.5 py-1 text-left text-[10px] font-bold leading-4 ${event.status === 'cancelled' ? 'bg-[#fce8e6] text-[#9d342c] line-through' : isUpcoming(event) ? 'bg-teal text-white hover:bg-dark' : 'bg-cream text-muted'}`}>{event.title}</button>
                  ))}
                  {dayEvents.length > 2 && <span className="block px-1.5 text-[9px] font-bold text-muted">+{dayEvents.length - 2} more</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      
      <AnimatePresence>
        {selected && selectedEvents.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} className="mt-6 rounded-[20px] border border-dark/10 bg-white p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-extrabold text-dark">{formatEventShortDate(selectedEvents[0].start_at)} events</h3>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close day details" className="text-muted transition-colors hover:text-dark"><ChevronDown size={18} /></button>
            </div>
            <div className="mt-4 space-y-3">
              {selectedEvents.map((event) => (
                <Link key={event.id} to={`/events/${event.slug}`} className="flex items-center gap-4 rounded-2xl border border-dark/10 p-4 transition-colors hover:border-teal">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${event.status === 'cancelled' ? 'bg-[#9d342c]' : isUpcoming(event) ? 'bg-accent' : 'bg-muted/40'}`} />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm font-bold ${event.status === 'cancelled' ? 'text-muted line-through' : 'text-dark'}`}>{event.title}</span>
                    <span className="block text-xs text-muted">{formatEventTime(event.start_at)} · {eventLocationLabel(event)}</span>
                  </span>
                  <ArrowUpRight size={16} className="shrink-0 text-teal" />
                </Link>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="mt-8 space-y-4 lg:hidden">
        <h3 className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Events in {formatEventMonth(view.year, view.month)}</h3>
        {monthEvents.length === 0 && <p className="text-sm text-muted">No events this month.</p>}
        {monthEvents.map((event) => (
          <div key={event.id} className="flex items-center gap-4 rounded-2xl border border-dark/10 bg-white p-4">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${event.status === 'cancelled' ? 'bg-[#9d342c]' : isUpcoming(event) ? 'bg-accent' : 'bg-muted/40'}`} />
            <Link to={`/events/${event.slug}`} className="min-w-0 flex-1">
              <span className={`block truncate text-sm font-bold ${event.status === 'cancelled' ? 'text-muted line-through' : 'text-dark'}`}>{event.title}</span>
              <span className="block text-xs text-muted">{formatEventShortDate(event.start_at)} · {formatEventTime(event.start_at)} · {eventLocationLabel(event)}</span>
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function EventsPage() {
  const [mode, setMode] = useState<'list' | 'calendar'>('list');
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [events, setEvents] = useState<K2Event[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    supabase
      .from('events')
      .select('*')
      .in('status', ['published', 'cancelled'])
      .order('start_at', { ascending: true })
      .then(({ data, error: fetchError }) => {
        if (!active) return;
        if (fetchError) {
          setError('Could not load events. Please try again later.');
          setEvents([]);
          return;
        }
        setEvents((data ?? []) as K2Event[]);
      });
    return () => {
      active = false;
    };
  }, []);

  const upcoming = (events ?? []).filter((event) => isUpcoming(event)).sort((a, b) => a.start_at.localeCompare(b.start_at));
  const past = (events ?? []).filter((event) => !isUpcoming(event)).sort((a, b) => b.start_at.localeCompare(a.start_at));
  const shown = tab === 'upcoming' ? upcoming : past;

  return (
    <BlogLayout>
      <div className="mx-auto max-w-[1200px] px-5 pb-24 pt-32 sm:pt-36 lg:px-10">
        <span className="inline-flex items-center gap-2 rounded-full bg-light-teal px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-[0.17em] text-teal"><CalendarDays size={13} strokeWidth={2.2} />K2 Financials events</span>
        <h1 className="mt-5 max-w-[720px] font-display text-[clamp(2.4rem,5vw,3.8rem)] font-extrabold leading-[1.02] tracking-[-0.05em] text-dark">Seminars, webinars and family workshops</h1>
        <p className="mt-5 max-w-[560px] text-[15px] leading-7 text-muted">Free sessions to help GTA families make confident money decisions. Reserve your spot in a couple of clicks.</p>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex rounded-full border border-dark/10 bg-white p-1">
            {([['list', 'List', List], ['calendar', 'Calendar', CalendarDays]] as const).map(([value, label, Icon]) => (
              <button key={value} type="button" onClick={() => setMode(value)} className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.13em] transition-colors ${mode === value ? 'bg-teal text-white' : 'text-muted hover:text-dark'}`}><Icon size={14} />{label}</button>
            ))}
          </div>
          {mode === 'list' && (
            <div className="inline-flex rounded-full border border-dark/10 bg-white p-1">
              {([['upcoming', `Upcoming (${upcoming.length})`], ['past', `Past (${past.length})`]] as const).map(([value, label]) => (
                <button key={value} type="button" onClick={() => setTab(value)} className={`rounded-full px-5 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.13em] transition-colors ${tab === value ? 'bg-teal text-white' : 'text-muted hover:text-dark'}`}>{label}</button>
              ))}
            </div>
          )}
        </div>

        {error && <p className="mt-8 rounded-xl bg-[#fce8e6] px-4 py-3 text-sm font-semibold text-[#9d342c]">{error}</p>}
        {!events && !error && <p className="mt-16 text-center text-sm font-semibold text-muted">Loading events…</p>}

        {events && mode === 'list' && (
          shown.length === 0 ? (
            <p className="mt-16 text-center text-sm text-muted">{tab === 'upcoming' ? 'No upcoming events right now — check back soon.' : 'No past events yet.'}</p>
          ) : (
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((event) => <EventCard key={event.id} event={event} />)}
            </div>
          )
        )}

        {events && mode === 'calendar' && <div className="mt-10"><CalendarView events={events} /></div>}
      </div>
    </BlogLayout>
  );
}
