// Deno edge function: stores contact/newsletter submissions and sends email via Brevo.
// The public contact form (type "contact") goes through the reusable contact-security
// module in ../_shared/contact-security (Turnstile, rate limits, duplicates, validation).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import {
  clientIp,
  type ContactTemplates,
  createBrevoMailer,
  createContactSecurityConfig,
  createSupabaseStore,
  handleContactPreflight,
  handleContactRequest,
  hashIp,
  parseRateLimits,
  type PostgrestLike,
  type RateLimit,
} from '../_shared/contact-security/mod.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

function clientOrigin(request: Request): string | null {
  const origin = request.headers.get('origin');
  // No Origin header (same-origin/curl) — allow; CORS doesn't apply to these.
  if (!origin) return null;
  const allowed = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  // Development/preview hosts (localhost, *.bolt.run preview URLs, 127.0.0.1) are always permitted.
  try {
    const hostname = new URL(origin).hostname;
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.bolt.run') || hostname.endsWith('.boltdns.net')) {
      return origin;
    }
  } catch {
    return null;
  }
  return allowed.includes(origin) ? origin : null;
}

function corsResponse(request: Request, body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  const origin = clientOrigin(request);
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      ...(origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}),
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Accepts "user@x.com" or "Name <user@x.com>" and returns just the address, or null.
function extractEmail(raw: string): string | null {
  const match = raw.match(/[\w.+-]+@[\w-]+[\w.-]*\.[a-zA-Z]{2,}/);
  return match ? match[0] : null;
}


function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function escapeIcsText(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,')
    .replaceAll('\n', '\\n');
}

function icsUid(eventId: string): string {
  return `${eventId}@k2financials.com`;
}

function icsEscapeFold(line: string, lines: string[]): void {
  if (line.length <= 74) {
    lines.push(line);
    return;
  }
  lines.push(line.slice(0, 74));
  for (let i = 74; i < line.length; i += 73) {
    lines.push(` ${line.slice(i, i + 73)}`);
  }
}

function buildIcs(event: {
  id: string;
  title: string;
  summary: string;
  start_at: string;
  end_at: string | null;
  location_type: string;
  venue_name: string | null;
  address: string | null;
  online_url: string | null;
}, siteUrl: string): string {
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const dtValue = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines: string[] = [];
  icsEscapeFold('BEGIN:VCALENDAR', lines);
  icsEscapeFold('VERSION:2.0', lines);
  icsEscapeFold('PRODID:-//K2 Financials//Events//EN', lines);
  icsEscapeFold('CALSCALE:GREGORIAN', lines);
  icsEscapeFold('METHOD:PUBLISH', lines);
  icsEscapeFold('BEGIN:VEVENT', lines);
  icsEscapeFold(`UID:${icsUid(event.id)}`, lines);
  icsEscapeFold(`DTSTAMP:${dtStamp}`, lines);
  icsEscapeFold(`DTSTART:${dtValue(event.start_at)}`, lines);
  icsEscapeFold(`DTEND:${dtValue(event.end_at ?? event.start_at)}`, lines);
  icsEscapeFold(`SUMMARY:${escapeIcsText(event.title)}`, lines);
  if (event.summary) icsEscapeFold(`DESCRIPTION:${escapeIcsText(event.summary)}`, lines);
  icsEscapeFold(`URL:${siteUrl}`, lines);
  if (event.location_type === 'online' && event.online_url) {
    icsEscapeFold(`LOCATION:${escapeIcsText('Online')}`, lines);
  } else {
    const place = [event.venue_name, event.address].filter(Boolean).join(', ');
    if (place) icsEscapeFold(`LOCATION:${escapeIcsText(place)}`, lines);
  }
  icsEscapeFold('END:VEVENT', lines);
  icsEscapeFold('END:VCALENDAR', lines);
  return lines.join('\r\n');
}

function googleCalendarUrl(event: {
  title: string;
  summary: string;
  start_at: string;
  end_at: string | null;
  location_type: string;
  venue_name: string | null;
  address: string | null;
}): string {
  const fmt = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${fmt(event.start_at)}/${fmt(event.end_at ?? event.start_at)}`,
    ctz: 'America/Toronto',
  });
  if (event.summary) params.set('details', event.summary);
  const place = event.location_type === 'online' ? 'Online' : [event.venue_name, event.address].filter(Boolean).join(', ');
  if (place) params.set('location', place);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

async function handleRsvp(
  request: Request,
  supabase: SupabaseClient,
  body: Record<string, unknown>,
  ipHash: string,
  checkLimit: LimitCheck,
): Promise<Response> {
  const eventId = typeof body.eventId === 'string' ? body.eventId : '';
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
  const email = typeof body.email === 'string' ? body.email.trim().slice(0, 254).toLowerCase() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 40) : '';
  const guestsRaw = body.guests;
  const guests = typeof guestsRaw === 'number' ? Math.floor(guestsRaw) : Number.parseInt(String(guestsRaw ?? '1'), 10) || 1;

  if (!eventId || !name || !email) {
    return corsResponse(request, { ok: false, error: 'Please fill in your name and email.' }, 400);
  }
  if (!EMAIL_RE.test(email)) {
    return corsResponse(request, { ok: false, error: 'Please enter a valid email address.' }, 400);
  }
  if (!Number.isFinite(guests) || guests < 1 || guests > 10) {
    return corsResponse(request, { ok: false, error: 'Guests must be between 1 and 10.' }, 400);
  }

  const { data: eventRow, error: eventError } = await supabase
    .from('events')
    .select('id, title, slug, summary, start_at, end_at, location_type, venue_name, address, online_url, capacity, status')
    .eq('id', eventId)
    .maybeSingle();
  if (eventError || !eventRow) {
    console.error('rsvp event lookup failed', eventError);
    return corsResponse(request, { ok: false, error: 'Event not found.' }, 404);
  }
  if (eventRow.status !== 'published') {
    return corsResponse(request, { ok: false, error: 'Registration is not open for this event.' }, 400);
  }
  if (new Date(eventRow.start_at).getTime() <= Date.now()) {
    return corsResponse(request, { ok: false, error: 'This event has already started.' }, 400);
  }

  // Capacity check: total guests reserved so far must stay under capacity.
  if (eventRow.capacity != null) {
    const { data: taken, error: sumError } = await supabase
      .from('event_registrations')
      .select('guests')
      .eq('event_id', eventRow.id);
    if (sumError) {
      console.error('rsvp capacity lookup failed', sumError);
      return corsResponse(request, { ok: false, error: 'Something went wrong. Please try again later.' }, 500);
    }
    const alreadyTaken = (taken ?? []).reduce((sum, row) => sum + (row.guests ?? 1), 0);
    const remaining = eventRow.capacity - alreadyTaken;
    if (remaining <= 0) {
      return corsResponse(request, { ok: false, error: 'This event is full' }, 409);
    }
    if (guests > remaining) {
      return corsResponse(
        request,
        { ok: false, error: `Only ${remaining} ${remaining === 1 ? 'spot is' : 'spots are'} left. Please reduce the number of guests.` },
        409,
      );
    }
  }

  const { data: existing, error: existingError } = await supabase
    .from('event_registrations')
    .select('id')
    .eq('event_id', eventRow.id)
    .eq('email', email)
    .maybeSingle();
  if (existingError) {
    console.error('rsvp duplicate lookup failed', existingError);
    return corsResponse(request, { ok: false, error: 'Something went wrong. Please try again later.' }, 500);
  }
  if (existing) {
    return corsResponse(request, { ok: true, message: "You're already registered" });
  }

  const limited = await checkLimit();
  if (limited) return limited;

  const { error: insertError } = await supabase.from('event_registrations').insert({
    event_id: eventRow.id,
    name,
    email,
    phone: phone || null,
    guests,
    ip_hash: ipHash,
  });
  if (insertError) {
    console.error('rsvp insert failed', insertError);
    return corsResponse(request, { ok: false, error: 'Something went wrong. Please try again later.' }, 500);
  }

  // Emails: best effort — the registration is saved either way.
  const apiKey = Deno.env.get('BREVO_API_KEY') ?? '';
  const sender = { name: Deno.env.get('SENDER_NAME') ?? 'K2 Financials', email: Deno.env.get('SENDER_EMAIL') ?? '' };
  const notifyTo = extractEmail(Deno.env.get('NOTIFY_TO_EMAIL') ?? '');
  const siteUrl = (Deno.env.get('SITE_URL') ?? 'https://k2financials.com').replace(/\/$/, '');
  const eventUrl = `${siteUrl}/events/${eventRow.slug}`;
  const startToronto = new Date(eventRow.start_at).toLocaleString('en-CA', {
    timeZone: 'America/Toronto',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  const physicalPlace = [eventRow.venue_name, eventRow.address].filter(Boolean).join(', ');
  const place =
    eventRow.location_type === 'online'
      ? 'Online'
      : physicalPlace || 'To be announced';
  const joinLink = eventRow.location_type !== 'in_person' && eventRow.online_url ? String(eventRow.online_url) : '';
  const calendarLink = googleCalendarUrl(eventRow);

  if (apiKey && sender.email) {
    const attachment = {
      name: 'calendar.ics',
      content: btoa(buildIcs(eventRow, eventUrl)),
    };
    const confirmation = await sendBrevoEmail(apiKey, {
      sender,
      to: [{ email, name }],
      subject: `You're registered: ${eventRow.title}`,
      attachment: [attachment],
      htmlContent: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;">
  <h2 style="color:#0F2F2D;margin:0 0 12px;">You're registered, ${escapeHtml(name)}!</h2>
  <p style="color:#1c1c1c;font-size:14px;line-height:1.6;margin:0 0 10px;"><strong>${escapeHtml(eventRow.title)}</strong></p>
  <p style="color:#1c1c1c;font-size:14px;line-height:1.6;margin:0 0 10px;">${escapeHtml(startToronto)} (Toronto time)</p>
  <p style="color:#1c1c1c;font-size:14px;line-height:1.6;margin:0 0 10px;">${escapeHtml(place)}</p>
  ${joinLink ? `<p style="color:#1c1c1c;font-size:14px;line-height:1.6;margin:0 0 10px;">Join online: <a href="${escapeHtml(joinLink)}" style="color:#0F2F2D;">${escapeHtml(joinLink)}</a></p>` : eventRow.location_type === 'online' ? '<p style="color:#1c1c1c;font-size:14px;line-height:1.6;margin:0 0 10px;">We\'ll email you the join link before the event.</p>' : ''}
  <p style="color:#1c1c1c;font-size:14px;line-height:1.6;margin:0 0 16px;">Guests registered: ${guests}</p>
  <p style="margin:0 0 16px;"><a href="${escapeHtml(calendarLink)}" style="display:inline-block;background:#0F2F2D;color:#ffffff;text-decoration:none;font-size:13px;font-weight:bold;padding:10px 18px;border-radius:999px;">Add to Google Calendar</a></p>
  <p style="color:#6b6b6b;font-size:13px;margin:0 0 6px;">A calendar invite (.ics) is also attached for Outlook and Apple Calendar.</p>
  <p style="color:#6b6b6b;font-size:12px;margin:0;">Questions? Call <a href="tel:+14373747679" style="color:#0F2F2D;">437-374-7679</a> or visit <a href="${eventUrl}" style="color:#0F2F2D;">the event page</a>.</p>
</div>`,
    });
    if (!confirmation.ok) console.error('rsvp confirmation email failed', confirmation.error);

    if (notifyTo) {
      const notification = await sendBrevoEmail(apiKey, {
        sender,
        to: [{ email: notifyTo }],
        replyTo: { email, name },
        subject: `New RSVP: ${eventRow.title} – ${name} (${guests})`,
        htmlContent: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;">
  <h2 style="color:#0F2F2D;margin:0 0 12px;">New RSVP</h2>
  <p style="color:#1c1c1c;font-size:14px;line-height:1.6;margin:0 0 8px;"><strong>${escapeHtml(name)}</strong> &lt;${escapeHtml(email)}&gt;</p>
  <p style="color:#1c1c1c;font-size:14px;line-height:1.6;margin:0 0 8px;">Event: ${escapeHtml(eventRow.title)}</p>
  <p style="color:#1c1c1c;font-size:14px;line-height:1.6;margin:0 0 8px;">Guests: ${guests}${phone ? ` · Phone: ${escapeHtml(phone)}` : ''}</p>
  <p style="color:#6b6b6b;font-size:12px;margin:0;">Manage registrations in the admin panel at ${siteUrl}/admin/events.</p>
</div>`,
      });
      if (!notification.ok) console.error('rsvp notification email failed', notification.error);
    }
  }

  return corsResponse(request, { ok: true });
}

const REPORT_TOOLS: Record<string, string> = {
  't4-vs-t5': 'Salary (T4) vs. Dividend (T5) Calculator',
  'personal-tax': 'Personal Tax, RRSP/FHSA & RRSP Room Estimator',
  'fhsa-couples': 'First-Time Home Buyer FHSA & RRSP Optimizer for Couples',
  'wealth-growth': 'Wealth Growth Estimator',
};
const REPORT_MAX_PDF_BYTES = 2_500_000;
const NEWSLETTER_CONSENT = 'I agree to receive occasional emails from K2 Financials. I can unsubscribe anytime.';

// Adds an email to the newsletter table + Brevo list. Returns whether Brevo accepted it.
async function subscribeNewsletter(
  supabase: SupabaseClient,
  email: string,
  sourcePage: string,
  ipHash: string,
): Promise<{ ok: boolean; error?: string }> {
  const { error: upsertError } = await supabase
    .from('newsletter_subscribers')
    .upsert(
      { email, consent_text: NEWSLETTER_CONSENT, source_page: sourcePage || null, ip_hash: ipHash },
      { onConflict: 'email' },
    );
  if (upsertError) {
    console.error('newsletter upsert failed', upsertError);
    return { ok: false, error: 'upsert failed' };
  }
  const apiKey = Deno.env.get('BREVO_API_KEY') ?? '';
  const listId = Number(Deno.env.get('BREVO_LIST_ID') ?? '');
  let brevoSynced = false;
  if (apiKey && Number.isFinite(listId) && listId > 0) {
    try {
      const response = await fetch('https://api.brevo.com/v3/contacts', {
        method: 'POST',
        headers: { 'api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email, listIds: [listId], updateEnabled: true }),
      });
      brevoSynced = response.ok;
      if (!response.ok) console.error('brevo contact sync failed', response.status, await response.text());
    } catch (error) {
      console.error('brevo contact sync error', error);
    }
  } else {
    console.error('Brevo not configured for newsletter (missing BREVO_API_KEY or BREVO_LIST_ID)');
  }
  await supabase.from('newsletter_subscribers').update({ brevo_synced: brevoSynced }).eq('email', email);
  return { ok: true };
}

// Calculator report: email the PDF to the visitor and to Sudhir, and record the lead.
async function handleReport(
  request: Request,
  supabase: SupabaseClient,
  body: Record<string, unknown>,
  ipHash: string,
  sourcePage: string,
  checkLimit: LimitCheck,
): Promise<Response> {
  const tool = typeof body.tool === 'string' ? body.tool : '';
  const toolName = REPORT_TOOLS[tool];
  // Full name (older pages send only firstName). first_name keeps the first word for greetings.
  const rawName = typeof body.fullName === 'string' ? body.fullName : typeof body.firstName === 'string' ? body.firstName : '';
  const fullName = rawName.replace(/\s+/g, ' ').trim().slice(0, 120);
  const firstName = fullName.split(' ')[0].slice(0, 80);
  const email = typeof body.email === 'string' ? body.email.trim().slice(0, 254).toLowerCase() : '';
  const province = typeof body.province === 'string' ? body.province.trim().slice(0, 40) : '';
  const yearNum = Number.parseInt(String(body.year ?? ''), 10);
  const taxYear = Number.isFinite(yearNum) && yearNum >= 2000 && yearNum <= 2100 ? yearNum : null;
  const summary = typeof body.summary === 'string' ? body.summary.trim().slice(0, 4000) : '';
  const newsletter = body.newsletter === true;
  const pdfBase64 = typeof body.pdfBase64 === 'string' ? body.pdfBase64.replace(/^data:application\/pdf;[^,]*,/, '').replace(/\s/g, '') : '';

  if (!toolName) return corsResponse(request, { ok: false, error: 'Unknown calculator.' }, 400);
  if (!fullName || !email) return corsResponse(request, { ok: false, error: 'Please enter your full name and email.' }, 400);
  if (!EMAIL_RE.test(email)) return corsResponse(request, { ok: false, error: 'Please enter a valid email address.' }, 400);
  if (!pdfBase64 || !/^[A-Za-z0-9+/]+=*$/.test(pdfBase64)) return corsResponse(request, { ok: false, error: 'The report could not be created. Please try again.' }, 400);
  const pdfBytes = Math.floor((pdfBase64.length * 3) / 4);
  if (pdfBytes > REPORT_MAX_PDF_BYTES) return corsResponse(request, { ok: false, error: 'The report is too large to email.' }, 413);
  // Must actually be a PDF ("%PDF-" = JVBERi0 in base64).
  if (!pdfBase64.startsWith('JVBERi0')) return corsResponse(request, { ok: false, error: 'The report could not be created. Please try again.' }, 400);

  const limited = await checkLimit();
  if (limited) return limited;

  const { data: lead, error: insertError } = await supabase
    .from('report_leads')
    .insert({
      tool,
      first_name: firstName,
      full_name: fullName,
      email,
      province: province || null,
      tax_year: taxYear,
      summary: summary || null,
      newsletter_opt_in: newsletter,
      consent_text: newsletter ? NEWSLETTER_CONSENT : null,
      ip_hash: ipHash,
    })
    .select('id')
    .single();
  if (insertError || !lead) {
    console.error('report lead insert failed', insertError);
    return corsResponse(request, { ok: false, error: 'Something went wrong. Please try again later.' }, 500);
  }

  const apiKey = Deno.env.get('BREVO_API_KEY') ?? '';
  const sender = { name: Deno.env.get('SENDER_NAME') ?? 'K2 Financials', email: Deno.env.get('SENDER_EMAIL') ?? '' };
  const notifyTo = extractEmail(Deno.env.get('NOTIFY_TO_EMAIL') ?? '');
  const siteUrl = (Deno.env.get('SITE_URL') ?? 'https://k2financials.com').replace(/\/$/, '');
  const safeName = fullName.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'Client';
  const fileName = `K2_Financials_${tool}_${taxYear ?? 'report'}_${safeName}.pdf`;
  const attachment = [{ name: fileName, content: pdfBase64 }];
  const consultUrl = `${siteUrl}/#contact`;
  const meta = [province, taxYear ? `Tax year ${taxYear}` : ''].filter(Boolean).join(' · ');

  let clientSent = false;
  let ownerSent = false;
  let emailError: string | null = null;

  if (apiKey && sender.email) {
    const toClient = await sendBrevoEmail(apiKey, {
      sender,
      to: [{ email, name: fullName }],
      ...(notifyTo ? { replyTo: { email: notifyTo, name: 'Sudhir Suru' } } : {}),
      subject: `Your ${toolName} report`,
      attachment,
      htmlContent: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;">
  <h2 style="color:#0F2F2D;margin:0 0 12px;">Hi ${escapeHtml(firstName)}, here's your report</h2>
  <p style="color:#1c1c1c;font-size:14px;line-height:1.6;margin:0 0 10px;">Your <strong>${escapeHtml(toolName)}</strong> report${meta ? ` (${escapeHtml(meta)})` : ''} is attached as a PDF.</p>
  <p style="color:#1c1c1c;font-size:14px;line-height:1.6;margin:0 0 16px;">Want to walk through what the numbers mean for you? Reply to this email or book a free consultation with Sudhir.</p>
  <p style="margin:0 0 18px;"><a href="${escapeHtml(consultUrl)}" style="display:inline-block;background:#0F2F2D;color:#ffffff;text-decoration:none;font-size:13px;font-weight:bold;padding:11px 20px;border-radius:999px;">Book a free consultation</a></p>
  <p style="color:#1c1c1c;font-size:14px;margin:0 0 16px;">Or call <a href="tel:+14373747679" style="color:#0F2F2D;">437-374-7679</a>.</p>
  <p style="color:#6b6b6b;font-size:12px;line-height:1.5;margin:0;">This report gives estimates for illustration only and is not tax, legal or financial advice.</p>
</div>`,
    });
    clientSent = toClient.ok;
    if (!toClient.ok) emailError = `client: ${toClient.error ?? 'failed'}`;

    if (notifyTo) {
      const toOwner = await sendBrevoEmail(apiKey, {
        sender,
        to: [{ email: notifyTo }],
        replyTo: { email, name: fullName },
        subject: `New report lead: ${fullName} – ${toolName}`,
        attachment,
        htmlContent: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;">
  <h2 style="color:#0F2F2D;margin:0 0 12px;">New calculator report lead</h2>
  <p style="color:#1c1c1c;font-size:14px;line-height:1.6;margin:0 0 6px;"><strong>${escapeHtml(fullName)}</strong> &lt;${escapeHtml(email)}&gt;</p>
  <p style="color:#1c1c1c;font-size:14px;line-height:1.6;margin:0 0 6px;">Calculator: ${escapeHtml(toolName)}${meta ? ` · ${escapeHtml(meta)}` : ''}</p>
  <p style="color:#1c1c1c;font-size:14px;line-height:1.6;margin:0 0 12px;">Newsletter opt-in: ${newsletter ? 'Yes' : 'No'}</p>
  ${summary ? `<pre style="white-space:pre-wrap;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#1c1c1c;background:#f7f5f0;border-radius:8px;padding:12px;margin:0 0 12px;">${escapeHtml(summary)}</pre>` : ''}
  <p style="color:#6b6b6b;font-size:12px;margin:0;">Their PDF is attached. Reply to this email to contact them. All leads: ${siteUrl}/admin/leads</p>
</div>`,
      });
      ownerSent = toOwner.ok;
      if (!toOwner.ok) emailError = emailError ? `${emailError}; owner: ${toOwner.error}` : `owner: ${toOwner.error ?? 'failed'}`;
    }
  } else {
    emailError = 'Brevo not configured (missing BREVO_API_KEY or SENDER_EMAIL)';
  }

  await supabase
    .from('report_leads')
    .update({ client_email_sent: clientSent, owner_email_sent: ownerSent, email_error: emailError })
    .eq('id', (lead as { id: string }).id);

  if (newsletter) await subscribeNewsletter(supabase, email, sourcePage, ipHash);

  if (!clientSent) {
    return corsResponse(request, { ok: false, error: "We couldn't email your report right now. Please try again or call 437-374-7679." }, 502);
  }
  return corsResponse(request, { ok: true });
}

async function sendBrevoEmail(
  apiKey: string,
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; error?: string }> {
  try {
    // BREVO_API_URL is only set in local tests; production uses Brevo's public API.
    const baseUrl = (Deno.env.get('BREVO_API_URL') || 'https://api.brevo.com').replace(/\/$/, '');
    const response = await fetch(`${baseUrl}/v3/smtp/email`, {
      method: 'POST',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const detail = await response.text();
      return { ok: false, error: `Brevo ${response.status}: ${detail.slice(0, 300)}` };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Brevo request failed' };
  }
}

// --- Rate limits for the newsletter, event RSVP and calculator report forms ----------
// Persistent and atomic (contact_rate_check in Postgres), per trusted client IP, counted
// only for requests that passed validation, so a typo never uses up a visitor's allowance.
// Fails closed: if the check itself fails, the request is refused.

type LimitedForm = 'newsletter' | 'rsvp' | 'report';
type LimitCheck = () => Promise<Response | null>;

const FORM_RATE_LIMIT_ENV: Record<LimitedForm, string> = {
  newsletter: 'NEWSLETTER_RATE_LIMITS',
  rsvp: 'RSVP_RATE_LIMITS',
  report: 'REPORT_RATE_LIMITS',
};
// Default: 2 per connection per 24 hours, written as max/seconds pairs like CONTACT_RATE_LIMITS.
const DEFAULT_FORM_RATE_LIMITS: RateLimit[] = [{ max: 2, windowSeconds: 24 * 60 * 60 }];

export function formRateLimits(form: LimitedForm): RateLimit[] {
  return parseRateLimits(Deno.env.get(FORM_RATE_LIMIT_ENV[form])) ?? DEFAULT_FORM_RATE_LIMITS;
}

function waitText(seconds: number): string {
  if (seconds < 90) return 'a minute';
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 90) return `about ${minutes} minutes`;
  return `about ${Math.ceil(minutes / 60)} hours`;
}

export function rateLimitedMessage(seconds: number): string {
  return `You've reached the limit for this form. Please try again in ${waitText(seconds)}, or call 437-374-7679.`;
}

function formLimiter(request: Request, supabase: SupabaseClient, form: LimitedForm, ipHash: string): LimitCheck {
  return async () => {
    const { data, error } = await supabase.rpc('contact_rate_check', {
      p_bucket: `${form}:accepted`,
      p_key_hash: ipHash,
      p_limits: formRateLimits(form).map((limit) => ({ max: limit.max, window_seconds: limit.windowSeconds })),
      p_record: true,
    });
    const row = (Array.isArray(data) ? data[0] : data) as { allowed?: boolean; retry_after_seconds?: number } | null;
    if (error || !row) {
      console.error(`${form} rate limit check failed`, error?.code ?? 'no_row');
      return corsResponse(request, { ok: false, error: 'Something went wrong. Please try again later.' }, 503);
    }
    if (row.allowed === true) return null;
    const seconds = Math.max(1, Math.ceil(Number(row.retry_after_seconds) || 1));
    console.warn(JSON.stringify({ scope: 'form-rate-limit', form, retry_after: seconds }));
    return corsResponse(
      request,
      { ok: false, code: 'rate_limited', error: rateLimitedMessage(seconds), retryAfterSeconds: seconds },
      429,
      { 'Retry-After': String(seconds), 'Access-Control-Expose-Headers': 'Retry-After', 'Cache-Control': 'no-store' },
    );
  };
}

// --- Contact form: K2-specific settings for the reusable security module -------------

// Must match siteConfig.services titles in src/config/site.ts.
const K2_SERVICES = [
  'Investments',
  'Protection Plans',
  'Wealth Creation',
  'Travel Insurance',
  'Retirement & Estate Planning',
  'Mortgages (Referral)',
  'Tax Planning & Accounting',
] as const;

function contactSecurityConfig() {
  return createContactSecurityConfig((name) => Deno.env.get(name), {
    formName: 'contact',
    honeypotField: 'contact_reference',
    // Siteverify must report the live hostname and the action the widget renders with.
    // TURNSTILE_EXPECTED_HOSTNAMES / TURNSTILE_EXPECTED_ACTION still override these.
    turnstile: { expectedHostnames: ['k2financials.com', 'www.k2financials.com'], expectedAction: 'contact' },
    fields: {
      service: { required: false, maxLength: 80, allowed: K2_SERVICES },
    },
  });
}

const k2ContactTemplates: ContactTemplates = {
  notification(fields, meta) {
    return {
      subject: `New enquiry: ${fields.service || 'General'} – ${fields.name}`,
      html: contactNotificationHtml({ ...fields, userAgent: '', receivedAt: meta.receivedAt }),
      text: [
        `Name: ${fields.name}`,
        `Email: ${fields.email}`,
        `Phone: ${fields.phone || '—'}`,
        `Service: ${fields.service || '—'}`,
        `Page: ${fields.sourcePage || '—'}`,
        `Received: ${meta.receivedAt}`,
        '',
        'Message:',
        fields.message,
      ].join('\n'),
    };
  },
  autoReply(fields) {
    return {
      subject: 'Thanks for contacting K2 Financials',
      html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;">
  <h2 style="color:#0F2F2D;margin:0 0 12px;">Thanks ${escapeHtml(fields.name)}, Sudhir will get back to you within 1 business day.</h2>
  <p style="color:#1c1c1c;font-size:14px;line-height:1.6;margin:0 0 10px;">In the meantime, you can reach us at <a href="tel:+14373747679" style="color:#0F2F2D;">437-374-7679</a> if it's urgent.</p>
  <p style="color:#6b6b6b;font-size:12px;margin:0;">This is general information, not financial advice.</p>
</div>`,
      text: `Thanks ${fields.name}, Sudhir will get back to you within 1 business day.\nIf it's urgent, call 437-374-7679.\n\nThis is general information, not financial advice.`,
    };
  },
};

function handleSecureContact(request: Request): Promise<Response> {
  const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return handleContactRequest(request, {
    config: contactSecurityConfig(),
    store: createSupabaseStore(supabase as unknown as PostgrestLike),
    mailer: createBrevoMailer({
      apiKey: Deno.env.get('BREVO_API_KEY') ?? '',
      sender: { name: Deno.env.get('SENDER_NAME') ?? 'K2 Financials', email: Deno.env.get('SENDER_EMAIL') ?? '' },
      baseUrl: Deno.env.get('BREVO_API_URL') ?? undefined,
    }),
    notifyTo: extractEmail(Deno.env.get('NOTIFY_TO_EMAIL') ?? '') ?? '',
    templates: k2ContactTemplates,
  });
}

// Upper bound for any body this function accepts (calculator reports carry a PDF).
const MAX_BODY_BYTES = 4 * 1024 * 1024;

function contactNotificationHtml(fields: {
  name: string;
  email: string;
  phone: string;
  service: string;
  message: string;
  sourcePage: string;
  userAgent: string;
  receivedAt: string;
}): string {
  const rows: Array<[string, string]> = [
    ['Name', fields.name],
    ['Email', fields.email],
    ['Phone', fields.phone || '—'],
    ['Service', fields.service || '—'],
    ['Page', fields.sourcePage || '—'],
    ['Received', fields.receivedAt],
  ];
  const tableRows = rows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:8px 14px;font-weight:600;color:#0F2F2D;border-bottom:1px solid #e5e2da;white-space:nowrap;vertical-align:top;">${escapeHtml(label)}</td>` +
        `<td style="padding:8px 14px;color:#1c1c1c;border-bottom:1px solid #e5e2da;">${escapeHtml(value)}</td></tr>`,
    )
    .join('');
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;">
  <h2 style="color:#0F2F2D;margin:0 0 6px;">New website enquiry</h2>
  <p style="color:#6b6b6b;margin:0 0 18px;font-size:13px;">Sent from the K2 Financials website contact form.</p>
  <table style="border-collapse:collapse;width:100%;font-size:14px;">${tableRows}</table>
  <h3 style="color:#0F2F2D;margin:22px 0 6px;">Message</h3>
  <p style="white-space:pre-wrap;color:#1c1c1c;font-size:14px;line-height:1.6;margin:0;">${escapeHtml(fields.message)}</p>
  ${fields.userAgent ? `<p style="color:#9a9a9a;font-size:11px;margin-top:22px;">Browser: ${escapeHtml(fields.userAgent)}</p>` : ''}
</div>`;
}

export async function handleRequest(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') {
    // Preflight cannot carry a body; answer with the stricter contact-form CORS policy
    // when the browser is coming from an allowed origin, otherwise the legacy one.
    const preflight = handleContactPreflight(request, contactSecurityConfig());
    if (preflight.headers.get('Access-Control-Allow-Origin')) return preflight;
    return new Response(null, { status: 200, headers: corsHeaders });
  }
  if (request.method !== 'POST') return corsResponse(request, { ok: false, error: 'Method not allowed' }, 405);

  // Read the body once, with a hard size cap, so the request type can be routed.
  const declared = Number(request.headers.get('content-length') ?? '');
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return corsResponse(request, { ok: false, error: 'Request too large' }, 413);
  }
  const rawBody = await request.text().catch(() => null);
  if (rawBody === null) return corsResponse(request, { ok: false, error: 'Invalid request' }, 400);
  if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
    return corsResponse(request, { ok: false, error: 'Request too large' }, 413);
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return corsResponse(request, { ok: false, error: 'Invalid request' }, 400);
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return corsResponse(request, { ok: false, error: 'Invalid request' }, 400);
  }

  const type = typeof body.type === 'string' ? body.type : '';

  // The public contact form uses the hardened pipeline end to end (its own origin,
  // size, rate-limit, Turnstile, honeypot, duplicate and validation checks).
  if (type === 'contact') {
    return handleSecureContact(new Request(request.url, { method: 'POST', headers: request.headers, body: rawBody }));
  }

  const origin = clientOrigin(request);
  if (!origin) return corsResponse(request, { ok: false, error: 'Not allowed' }, 403);

  if (type !== 'newsletter' && type !== 'rsvp' && type !== 'report') {
    return corsResponse(request, { ok: false, error: 'Invalid request type' }, 400);
  }

  // Honeypot: bots fill hidden fields. Pretend success, do nothing.
  if (typeof body.company === 'string' && body.company.trim() !== '') {
    return corsResponse(request, { ok: true });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  // Client IP from the same trusted headers as the contact form (never X-Forwarded-For),
  // salted and hashed. Without the salt the limits cannot work, so refuse (fail closed).
  const securityConfig = contactSecurityConfig();
  if (!securityConfig.ipSalt) {
    console.error('IP_SALT is not configured');
    return corsResponse(request, { ok: false, error: 'Something went wrong. Please try again later.' }, 503);
  }
  const { ip } = clientIp(request, securityConfig.trustedIpHeaders);
  const ipHash = await hashIp(ip, securityConfig.ipSalt);
  const checkLimit = formLimiter(request, supabase, type, ipHash);

  const sourcePage = typeof body.sourcePage === 'string' ? body.sourcePage.trim().slice(0, 200) : '';

  if (type === 'rsvp') {
    return handleRsvp(request, supabase, body, ipHash, checkLimit);
  }

  if (type === 'report') {
    return handleReport(request, supabase, body, ipHash, sourcePage, checkLimit);
  }

  // newsletter
  const email = typeof body.email === 'string' ? body.email.trim().slice(0, 254) : '';
  if (!EMAIL_RE.test(email)) {
    return corsResponse(request, { ok: false, error: 'Please enter a valid email address.' }, 400);
  }

  const limited = await checkLimit();
  if (limited) return limited;

  const subscribed = await subscribeNewsletter(supabase, email, sourcePage, ipHash);
  if (!subscribed.ok) {
    return corsResponse(request, { ok: false, error: 'Something went wrong. Please try again later.' }, 500);
  }

  return corsResponse(request, { ok: true });
}
