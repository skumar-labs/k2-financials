import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { K2Event } from '@/lib/events';

const TZ = 'America/Toronto';
const SHOW_WITHIN_DAYS = 30;
const DISMISS_KEY = 'k2-next-event-dismissed';

function torontoDay(date: Date): number {
  // en-CA formats as YYYY-MM-DD; turn the Toronto calendar day into a UTC midnight timestamp.
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(date)
    .split('-')
    .map(Number);
  return Date.UTC(y, m - 1, d);
}

/** "TODAY", "TOMORROW", "THIS WEDNESDAY", or "DEC 17" for anything further out. */
function relativeEventLabel(startAt: string, now = new Date()): string {
  const start = new Date(startAt);
  const days = Math.round((torontoDay(start) - torontoDay(now)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days < 7) return `This ${new Intl.DateTimeFormat('en-CA', { timeZone: TZ, weekday: 'long' }).format(start)}`;
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, month: 'short', day: 'numeric' }).format(start);
}

function readDismissed(eventId: string): boolean {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === eventId;
  } catch {
    return false;
  }
}

/**
 * Small pinned card promoting the next event (homepage only).
 * - Shows once the visitor has scrolled past most of the hero.
 * - Hides while the "Upcoming events" section is on screen, and for the rest of the visit once dismissed.
 * - Only for a published event starting within the next 30 days.
 * Desktop: card in the bottom-left corner (the call/WhatsApp buttons are on the right).
 * Mobile: full-width bar along the bottom, below the call/WhatsApp buttons.
 */
export default function NextEventSticky({ event, eventsSectionId }: { event: K2Event | undefined; eventsSectionId: string }) {
  const [pastHero, setPastHero] = useState(false);
  const [sectionInView, setSectionInView] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [spotsLeft, setSpotsLeft] = useState<number | null>(null);

  const relevant =
    !!event &&
    new Date(event.start_at).getTime() > Date.now() &&
    new Date(event.start_at).getTime() - Date.now() < SHOW_WITHIN_DAYS * 86_400_000;

  useEffect(() => {
    if (event) setDismissed(readDismissed(event.id));
  }, [event]);

  useEffect(() => {
    const onScroll = () => {
      const hero = document.getElementById('home');
      const threshold = hero ? hero.offsetHeight * 0.6 : window.innerHeight * 0.6;
      setPastHero(window.scrollY > threshold);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const section = document.getElementById(eventsSectionId);
    if (!section || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setSectionInView(entry.isIntersecting), { threshold: 0, rootMargin: '0px 0px -35% 0px' });
    observer.observe(section);
    return () => observer.disconnect();
  }, [eventsSectionId, event]);

  useEffect(() => {
    if (!event || event.capacity == null || !event.rsvp_enabled) {
      setSpotsLeft(null);
      return;
    }
    let active = true;
    supabase.rpc('event_spots_taken', { p_event_id: event.id }).then(({ data, error }) => {
      if (!active || error || typeof data !== 'number') return;
      setSpotsLeft(Math.max(0, (event.capacity ?? 0) - data));
    });
    return () => {
      active = false;
    };
  }, [event]);

  if (!event || !relevant) return null;
  const visible = pastHero && !sectionInView && !dismissed;

  const day = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, day: 'numeric' }).format(new Date(event.start_at));
  const month = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, month: 'short' }).format(new Date(event.start_at)).replace('.', '');
  const when = relativeEventLabel(event.start_at);
  const full = spotsLeft === 0;
  const cta = full ? 'Event full · see details' : spotsLeft != null && spotsLeft <= 20 ? `RSVP · ${spotsLeft} ${spotsLeft === 1 ? 'spot' : 'spots'} left` : 'RSVP now';

  const goToEvents = () => {
    document.getElementById(eventsSectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const dismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, event.id);
    } catch {
      // private mode etc. — dismissal just won't persist across pages
    }
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.aside
          aria-label="Next event"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-x-3 bottom-3 z-40 sm:inset-x-auto sm:bottom-6 sm:left-6 sm:w-[340px] lg:left-8"
        >
          <div className="relative flex items-center gap-3 rounded-[18px] bg-dark py-3 pl-3.5 pr-3 text-white shadow-[0_20px_50px_rgba(15,47,45,0.4)] sm:gap-3.5 sm:rounded-[20px] sm:p-[18px]">
            <button type="button" onClick={goToEvents} className="flex min-w-0 flex-1 items-center gap-3 text-left sm:gap-3.5" aria-label={`Next event: ${event.title}, ${when}. Go to upcoming events`}>
              <span className="flex w-12 shrink-0 flex-col items-center rounded-xl bg-accent py-1.5 leading-none text-dark sm:w-14 sm:rounded-[14px] sm:py-2">
                <span className="text-[9px] font-extrabold uppercase tracking-[0.12em] sm:text-[10px]">{month}</span>
                <span className="mt-0.5 font-display text-xl font-extrabold sm:text-2xl">{day}</span>
              </span>
              <span className="flex min-w-0 flex-col gap-0.5 sm:gap-1">
                <span className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-accent sm:text-[10px]">
                  <span className="hidden sm:inline">Next event · </span>{when}
                </span>
                <span className="truncate text-sm font-extrabold leading-tight sm:whitespace-normal sm:text-[15px] sm:leading-snug">{event.title}</span>
                <span className="hidden items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.08em] text-white underline underline-offset-4 sm:inline-flex">
                  {cta} <ArrowRight size={13} />
                </span>
              </span>
            </button>
            <Link
              to={`/events/${event.slug}`}
              className="inline-flex min-h-[44px] shrink-0 items-center rounded-full bg-accent px-4 text-[11px] font-extrabold uppercase tracking-[0.08em] text-dark sm:hidden"
            >
              {full ? 'Details' : 'RSVP'}
            </Link>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Hide next event"
              className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-dark text-white/70 shadow-md transition-colors hover:text-white sm:right-2 sm:top-2 sm:border-0 sm:bg-white/10 sm:shadow-none"
            >
              <X size={14} />
            </button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
