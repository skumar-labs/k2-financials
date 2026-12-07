export type EventLocationType = 'in_person' | 'online' | 'hybrid';
export type EventStatus = 'draft' | 'published' | 'cancelled';

export type K2Event = {
  id: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  start_at: string;
  end_at: string | null;
  location_type: EventLocationType;
  venue_name: string;
  address: string;
  online_url: string;
  cover_image: string;
  price_label: string;
  rsvp_enabled: boolean;
  capacity: number | null;
  external_registration_url: string;
  status: EventStatus;
  recap: string;
  gallery: string[];
};

export type EventRegistration = {
  id: string;
  created_at: string;
  event_id: string;
  name: string;
  email: string;
  phone: string;
  guests: number;
};

export const ADMIN_EMAILS = ['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com'];
export const TIMEZONE = 'America/Toronto';
export const SITE_URL = 'https://k2financials.com';

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

const DATE_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
const SHORT_DATE_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, month: 'short', day: 'numeric' });
const TIME_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, hour: 'numeric', minute: '2-digit', hour12: true });
const MONTH_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, month: 'long', year: 'numeric' });

// Parts-based helpers so a UTC instant is always rendered as Toronto wall-clock,
// including across DST boundaries.
function parts(date: Date) {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(date);
  const get = (type: string) => p.find((x) => x.type === type)?.value ?? '';
  return {
    year: get('year'), month: get('month'), day: get('day'),
    hour: get('hour') === '24' ? '00' : get('hour'), minute: get('minute'),
  };
}

/** "Wednesday, December 9, 2026" */
export function formatEventDate(iso: string): string {
  return DATE_FMT.format(new Date(iso));
}

/** "Dec 9" for date badges */
export function formatEventShortDate(iso: string): string {
  return SHORT_DATE_FMT.format(new Date(iso));
}

/** "7:00 PM" */
export function formatEventTime(iso: string): string {
  return TIME_FMT.format(new Date(iso));
}

/** "7:00–9:00 PM" or "7:00 PM onwards" when no end time. */
export function formatEventTimeRange(startIso: string, endIso: string | null): string {
  const start = formatEventTime(startIso);
  if (!endIso) return start;
  const end = formatEventTime(endIso);
  const [, startM = ''] = start.split(' ');
  const [endTime, endM = ''] = end.split(' ');
  return startM === endM ? `${start.replace(` ${startM}`, '')}\u2013${endTime} ${endM}` : `${start}\u2013${end}`;
}

export function formatEventMonth(year: number, monthIndex: number): string {
  return MONTH_FMT.format(new Date(Date.UTC(year, monthIndex, 1)));
}

export function eventLocationLabel(event: Pick<K2Event, 'location_type' | 'venue_name' | 'address' | 'online_url'>): string {
  if (event.location_type === 'online') return 'Online';
  const place = [event.venue_name, event.address].filter(Boolean).join(' — ');
  return place || 'To be announced';
}

export function eventDirectionsUrl(event: Pick<K2Event, 'location_type' | 'venue_name' | 'address' | 'online_url'>): string | null {
  if (event.location_type === 'online') return event.online_url || null;
  const query = [event.venue_name, event.address].filter(Boolean).join(', ');
  return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : null;
}

export function eventGoogleCalendarUrl(event: K2Event): string {
  const fmt = (iso: string) => torontoToUtcBasics(iso);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${fmt(event.start_at)}/${fmt(event.end_at ?? event.start_at)}`,
    ctz: 'America/Toronto',
  });
  if (event.summary) params.set('details', event.summary);
  if (event.location_type === 'online') params.set('location', 'Online');
  else {
    const place = [event.venue_name, event.address].filter(Boolean).join(', ');
    if (place) params.set('location', place);
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** UTC "yyyyMMddTHHmmssZ" built from the Toronto wall clock of the instant. */
function torontoToUtcBasics(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function icsEscape(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll(';', '\\;').replaceAll(',', '\\,').replaceAll('\n', '\\n');
}

function icsLines(event: K2Event, url: string): string[] {
  const stamp = torontoToUtcBasics(new Date().toISOString());
  const dtValue = (iso: string) => torontoToUtcBasics(iso);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//K2 Financials//Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.id}@k2financials.com`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${dtValue(event.start_at)}`,
    `DTEND:${dtValue(event.end_at ?? event.start_at)}`,
    `SUMMARY:${icsEscape(event.title)}`,
    `URL:${url}`,
  ];
  if (event.summary) lines.push(`DESCRIPTION:${icsEscape(event.summary)}`);
  const place = event.location_type === 'online' ? 'Online' : [event.venue_name, event.address].filter(Boolean).join(', ');
  if (place) lines.push(`LOCATION:${icsEscape(place)}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines;
}

export function buildIcs(event: K2Event, url: string): string {
  // RFC 5545: long lines folded with CRLF + leading space.
  const out: string[] = [];
  for (const line of icsLines(event, url)) {
    if (line.length <= 74) {
      out.push(line);
      continue;
    }
    out.push(line.slice(0, 74));
    for (let i = 74; i < line.length; i += 73) out.push(` ${line.slice(i, i + 73)}`);
  }
  return out.join('\r\n');
}

export function downloadIcs(event: K2Event): void {
  const blob = new Blob([buildIcs(event, `${SITE_URL}/events/${event.slug}`)], { type: 'text/calendar;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${event.slug || 'event'}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}

export function isUpcoming(event: Pick<K2Event, 'start_at'>): boolean {
  return new Date(event.start_at).getTime() > Date.now();
}

/** Minimal, safe markdown → HTML: headings, bold/italic, links, lists, paragraphs. */
export function renderMarkdown(markdown: string): string {
  const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const inline = (s: string) =>
    escape(s)
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" rel="noopener noreferrer" target="_blank">$1</a>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  const blocks: string[] = [];
  let list: string[] | null = null;
  for (const rawLine of markdown.split('\n')) {
    const line = rawLine.trimEnd();
    const listMatch = line.match(/^[-*]\s+(.*)$/);
    if (listMatch) {
      list = list ?? [];
      list.push(`<li>${inline(listMatch[1])}</li>`);
      continue;
    }
    if (list) {
      blocks.push(`<ul>${list.join('')}</ul>`);
      list = null;
    }
    if (!line.trim()) continue;
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      blocks.push(`<h${level}>${inline(heading[2])}</h${level}>`);
    } else {
      blocks.push(`<p>${inline(line)}</p>`);
    }
  }
  if (list) blocks.push(`<ul>${list.join('')}</ul>`);
  return blocks.join('');
}

/** Calendar grid (weeks × 7 days) for a month, weeks starting Sunday. */
export function calendarGrid(year: number, monthIndex: number): Array<Array<{ day: number; inMonth: boolean; iso: string } | null>> {
  // Noon UTC on the 1st is always the same calendar date in Toronto (7/8 AM),
  // so the UTC weekday equals the Toronto weekday.
  const leading = new Date(Date.UTC(year, monthIndex, 1, 12)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const weeks: Array<Array<{ day: number; inMonth: boolean; iso: string } | null>> = [];
  let week: Array<{ day: number; inMonth: boolean; iso: string } | null> = Array.from({ length: leading }, () => null);
  for (let day = 1; day <= daysInMonth; day++) {
    week.push({ day, inMonth: true, iso: `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}` });
    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }
  }
  if (week.length) {
    while (week.length < 7) week.push(null);
    weeks.push(week);
  }
  return weeks;
}

/** YYYY-MM-DD of an instant in Toronto time. */
export function torontoDateKey(iso: string): string {
  const p = parts(new Date(iso));
  return `${p.year}-${p.month}-${p.day}`;
}

/** Current YYYY-MM-DD in Toronto time. */
export function todayTorontoKey(): string {
  return torontoDateKey(new Date().toISOString());
}

/** Local datetime-local input value (for admin pickers), Toronto wall clock. */
export function toTorontoInputValue(iso: string): string {
  const p = parts(new Date(iso));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Convert a datetime-local input value (interpreted as Toronto time) to an ISO instant. */
export function fromTorontoInputValue(value: string): string {
  const [datePart, timePart = '00:00'] = value.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh, mm] = timePart.split(':').map(Number);
  const hhmm = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  // Toronto is UTC-5 (EST) or UTC-4 (EDT). Pick the offset whose wall clock
  // reproduces the requested local time.
  for (const offsetMinutes of [240, 300]) {
    const utcMs = Date.UTC(y, m - 1, d, hh, mm) + offsetMinutes * 60_000;
    if (torontoWallClock(utcMs) === hhmm) return new Date(utcMs).toISOString();
  }
  return new Date(Date.UTC(y, m - 1, d, hh, mm) + 240 * 60_000).toISOString();
}

function torontoWallClock(utcMs: number): string {
  const p = parts(new Date(utcMs));
  return `${p.hour}:${p.minute}`;
}
