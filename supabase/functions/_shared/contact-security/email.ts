// Email helpers: HTML escaping, header-safe values and a Brevo transactional mailer.

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Makes a value safe for a single-line email header (subject, display name):
 * strips CR/LF and other control characters so no extra headers can be injected,
 * collapses whitespace and caps the length.
 */
export function headerSafe(value: string, maxLength = 150): string {
  return value
    // deno-lint-ignore no-control-regex
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export interface EmailAddress {
  email: string;
  name?: string;
}

export interface OutgoingEmail {
  to: EmailAddress[];
  replyTo?: EmailAddress;
  subject: string;
  html: string;
  text?: string;
}

export interface SendResult {
  ok: boolean;
  /** Short, non-sensitive reason (status code or error class). Never contains API keys. */
  error?: string;
}

export interface Mailer {
  send(message: OutgoingEmail): Promise<SendResult>;
}

export interface BrevoMailerOptions {
  apiKey: string;
  sender: EmailAddress;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/** Brevo (Sendinblue) transactional email. Credentials stay server-side. */
export function createBrevoMailer(options: BrevoMailerOptions): Mailer {
  const baseUrl = (options.baseUrl || 'https://api.brevo.com').replace(/\/$/, '');
  const fetchImpl = options.fetchImpl ?? fetch;
  return {
    async send(message) {
      if (!options.apiKey || !options.sender.email) return { ok: false, error: 'mailer_not_configured' };
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000);
      try {
        const clean = (address: EmailAddress): EmailAddress => ({
          email: headerSafe(address.email, 254),
          ...(address.name ? { name: headerSafe(address.name, 120) } : {}),
        });
        const response = await fetchImpl(`${baseUrl}/v3/smtp/email`, {
          method: 'POST',
          headers: { 'api-key': options.apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            sender: clean(options.sender),
            to: message.to.map(clean),
            ...(message.replyTo ? { replyTo: clean(message.replyTo) } : {}),
            subject: headerSafe(message.subject, 200),
            htmlContent: message.html,
            ...(message.text ? { textContent: message.text } : {}),
          }),
          signal: controller.signal,
        });
        if (!response.ok) {
          await response.body?.cancel().catch(() => {});
          return { ok: false, error: `brevo_http_${response.status}` };
        }
        await response.body?.cancel().catch(() => {});
        return { ok: true };
      } catch (error) {
        const aborted = error instanceof DOMException && error.name === 'AbortError';
        return { ok: false, error: aborted ? 'brevo_timeout' : 'brevo_network_error' };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
