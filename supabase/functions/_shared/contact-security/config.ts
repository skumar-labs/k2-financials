// Configuration for the reusable contact-form security module.
// Every value has a safe default and can be overridden per site, either in code
// (createContactSecurityConfig overrides) or through environment variables.

export interface RateLimit {
  /** Maximum number of counted events inside the window. */
  max: number;
  /** Sliding window length in seconds. */
  windowSeconds: number;
}

export interface FieldRule {
  required: boolean;
  maxLength: number;
  minLength?: number;
  /** Optional pattern the cleaned value must match. */
  pattern?: RegExp;
  /** Optional allow-list (exact match after trimming). */
  allowed?: readonly string[];
}

export interface FieldRules {
  name: FieldRule;
  email: FieldRule;
  phone: FieldRule;
  service: FieldRule;
  message: FieldRule;
  sourcePage: FieldRule;
}

export interface TurnstileConfig {
  /** When true (default) every submission needs a valid Turnstile token. */
  required: boolean;
  secretKey: string;
  verifyUrl: string;
  timeoutMs: number;
  /** If non-empty, the hostname Cloudflare reports must be in this list. */
  expectedHostnames: string[];
  /** If set, the widget action Cloudflare reports must equal this value. */
  expectedAction?: string;
}

export interface ContactSecurityConfig {
  /** Label written to the security log (e.g. "contact"). */
  formName: string;
  /** Exact origins allowed to call the endpoint, e.g. https://example.com */
  allowedOrigins: string[];
  /** Also allow http://localhost / 127.0.0.1 origins (local development only). */
  allowLocalOrigins: boolean;
  /** Requests without an Origin header (curl, server-to-server) are rejected unless true. */
  allowMissingOrigin: boolean;
  /** Hard cap on the raw request body size, in bytes. */
  maxPayloadBytes: number;
  /** Limits on accepted (stored) submissions per IP. */
  acceptedLimits: RateLimit[];
  /** Limits on every request per IP, including failed and rejected ones. */
  attemptLimits: RateLimit[];
  /** Identical submissions from the same email inside this window are duplicates. */
  dedupeWindowSeconds: number;
  turnstile: TurnstileConfig;
  fields: FieldRules;
  /** Name of the hidden honeypot input. Must not be a name browsers autofill. */
  honeypotField: string;
  /** Secret salt for hashing IP addresses. Required: the module fails closed without it. */
  ipSalt: string;
  /**
   * Request headers trusted to carry the client IP, in priority order. Only list
   * headers your edge/proxy overwrites; a client can forge anything else.
   */
  trustedIpHeaders: string[];
  /** Send the visitor an acknowledgement email. */
  sendAutoReply: boolean;
  logRetentionDays: number;
  rateRetentionHours: number;
  /** Chance (0-1) that a request also runs the retention cleanup. */
  cleanupProbability: number;
}

export const DEFAULT_NAME_PATTERN = /^[\p{L}\p{M}\p{N} .,'’\-()&]+$/u;
export const DEFAULT_PHONE_PATTERN = /^\+?[0-9 ().-]{7,25}$/;
export const DEFAULT_SOURCE_PAGE_PATTERN = /^\/[A-Za-z0-9\-._~/%]*$/;

export const DEFAULT_FIELD_RULES: FieldRules = {
  name: { required: true, minLength: 1, maxLength: 120, pattern: DEFAULT_NAME_PATTERN },
  email: { required: true, maxLength: 254 },
  phone: { required: false, maxLength: 25, pattern: DEFAULT_PHONE_PATTERN },
  service: { required: false, maxLength: 80 },
  message: { required: true, minLength: 2, maxLength: 2000 },
  sourcePage: { required: false, maxLength: 200, pattern: DEFAULT_SOURCE_PAGE_PATTERN },
};

export const DEFAULT_CONFIG: ContactSecurityConfig = {
  formName: 'contact',
  allowedOrigins: [],
  allowLocalOrigins: false,
  allowMissingOrigin: false,
  maxPayloadBytes: 16 * 1024,
  acceptedLimits: [
    { max: 3, windowSeconds: 10 * 60 },
    { max: 10, windowSeconds: 24 * 60 * 60 },
  ],
  attemptLimits: [
    { max: 10, windowSeconds: 10 * 60 },
    { max: 30, windowSeconds: 24 * 60 * 60 },
  ],
  dedupeWindowSeconds: 30 * 60,
  turnstile: {
    required: true,
    secretKey: '',
    verifyUrl: 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    timeoutMs: 5000,
    expectedHostnames: [],
  },
  fields: DEFAULT_FIELD_RULES,
  honeypotField: 'contact_reference',
  ipSalt: '',
  trustedIpHeaders: ['cf-connecting-ip', 'x-real-ip'],
  sendAutoReply: true,
  logRetentionDays: 90,
  rateRetentionHours: 48,
  cleanupProbability: 0.02,
};

export type EnvReader = (name: string) => string | undefined;

/** Parses "3/600,10/86400" into rate limits. Returns null if malformed. */
export function parseRateLimits(raw: string | undefined): RateLimit[] | null {
  if (!raw || !raw.trim()) return null;
  const limits: RateLimit[] = [];
  for (const part of raw.split(',')) {
    const match = part.trim().match(/^(\d+)\s*\/\s*(\d+)$/);
    if (!match) return null;
    const max = Number(match[1]);
    const windowSeconds = Number(match[2]);
    if (max < 1 || windowSeconds < 1) return null;
    limits.push({ max, windowSeconds });
  }
  return limits.length ? limits : null;
}

function list(raw: string | undefined): string[] | null {
  if (raw === undefined) return null;
  return raw.split(',').map((value) => value.trim()).filter(Boolean);
}

function int(raw: string | undefined, min: number, max: number): number | null {
  if (raw === undefined || raw.trim() === '') return null;
  const value = Number(raw);
  return Number.isInteger(value) && value >= min && value <= max ? value : null;
}

function bool(raw: string | undefined): boolean | null {
  if (raw === undefined) return null;
  const value = raw.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(value)) return true;
  if (['0', 'false', 'no', 'off'].includes(value)) return false;
  return null;
}

export type ConfigOverrides = Partial<Omit<ContactSecurityConfig, 'turnstile' | 'fields'>> & {
  turnstile?: Partial<TurnstileConfig>;
  fields?: Partial<FieldRules>;
};

/**
 * Builds the config: defaults <- code overrides <- environment variables.
 * Environment variables win so limits can be tuned without a code change.
 */
export function createContactSecurityConfig(env: EnvReader, overrides: ConfigOverrides = {}): ContactSecurityConfig {
  const base: ContactSecurityConfig = {
    ...DEFAULT_CONFIG,
    ...overrides,
    turnstile: { ...DEFAULT_CONFIG.turnstile, ...overrides.turnstile },
    fields: { ...DEFAULT_CONFIG.fields, ...overrides.fields },
  };

  const messageMax = int(env('CONTACT_MESSAGE_MAX_LENGTH'), 1, 20000);
  const fields: FieldRules = messageMax
    ? { ...base.fields, message: { ...base.fields.message, maxLength: messageMax } }
    : base.fields;

  return {
    ...base,
    fields,
    allowedOrigins: list(env('ALLOWED_ORIGINS')) ?? base.allowedOrigins,
    allowLocalOrigins: bool(env('CONTACT_ALLOW_LOCAL_ORIGINS')) ?? base.allowLocalOrigins,
    allowMissingOrigin: bool(env('CONTACT_ALLOW_MISSING_ORIGIN')) ?? base.allowMissingOrigin,
    maxPayloadBytes: int(env('CONTACT_MAX_PAYLOAD_BYTES'), 1024, 1024 * 1024) ?? base.maxPayloadBytes,
    acceptedLimits: parseRateLimits(env('CONTACT_RATE_LIMITS')) ?? base.acceptedLimits,
    attemptLimits: parseRateLimits(env('CONTACT_ATTEMPT_LIMITS')) ?? base.attemptLimits,
    dedupeWindowSeconds: int(env('CONTACT_DEDUPE_WINDOW_SECONDS'), 60, 7 * 24 * 3600) ?? base.dedupeWindowSeconds,
    turnstile: {
      ...base.turnstile,
      required: bool(env('TURNSTILE_REQUIRED')) ?? base.turnstile.required,
      secretKey: env('TURNSTILE_SECRET_KEY') ?? base.turnstile.secretKey,
      verifyUrl: env('TURNSTILE_VERIFY_URL') || base.turnstile.verifyUrl,
      timeoutMs: int(env('TURNSTILE_TIMEOUT_MS'), 500, 30000) ?? base.turnstile.timeoutMs,
      expectedHostnames: list(env('TURNSTILE_EXPECTED_HOSTNAMES')) ?? base.turnstile.expectedHostnames,
      expectedAction: env('TURNSTILE_EXPECTED_ACTION') || base.turnstile.expectedAction,
    },
    ipSalt: env('IP_SALT') ?? base.ipSalt,
    trustedIpHeaders: (list(env('TRUSTED_IP_HEADERS')) ?? base.trustedIpHeaders).map((h) => h.toLowerCase()),
    sendAutoReply: bool(env('CONTACT_SEND_AUTOREPLY')) ?? base.sendAutoReply,
    logRetentionDays: int(env('CONTACT_LOG_RETENTION_DAYS'), 1, 3650) ?? base.logRetentionDays,
    rateRetentionHours: int(env('CONTACT_RATE_RETENTION_HOURS'), 25, 24 * 365) ?? base.rateRetentionHours,
    cleanupProbability: base.cleanupProbability,
  };
}
