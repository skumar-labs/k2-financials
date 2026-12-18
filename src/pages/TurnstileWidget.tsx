import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

// Cloudflare Turnstile, loaded on demand without an npm dependency.
// The widget mode (Managed) is chosen on the Cloudflare dashboard for the site key.
// Only the public site key lives in the frontend; the secret stays in the edge function.

type TurnstileApi = {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  reset(widgetId?: string): void;
  remove(widgetId?: string): void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile missing')));
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('turnstile script failed to load'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

const turnstileSiteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '').trim();

export type TurnstileHandle = {
  /** Resolves with a fresh token, waiting up to timeoutMs for the widget to produce one. */
  getToken(timeoutMs?: number): Promise<string | null>;
  /** Discards the current token and asks Cloudflare for a new one. */
  reset(): void;
};

type Props = {
  action?: string;
  onStatusChange?: (status: 'loading' | 'ready' | 'error') => void;
};

export const TurnstileWidget = forwardRef<TurnstileHandle, Props>(function TurnstileWidget({ action, onStatusChange }, ref) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const tokenRef = useRef<string | null>(null);
  const waitersRef = useRef<Array<(token: string | null) => void>>([]);
  const statusRef = useRef(onStatusChange);
  statusRef.current = onStatusChange;

  useEffect(() => {
    if (!turnstileSiteKey) {
      statusRef.current?.('error');
      return;
    }
    let cancelled = false;
    statusRef.current?.('loading');
    const flush = (token: string | null) => {
      const waiters = waitersRef.current;
      waitersRef.current = [];
      waiters.forEach((resolve) => resolve(token));
    };
    loadTurnstile()
      .then((api) => {
        if (cancelled || !containerRef.current) return;
        widgetIdRef.current = api.render(containerRef.current, {
          sitekey: turnstileSiteKey,
          action,
          appearance: 'interaction-only',
          'refresh-expired': 'auto',
          callback: (token: string) => {
            tokenRef.current = token;
            statusRef.current?.('ready');
            flush(token);
          },
          'expired-callback': () => {
            tokenRef.current = null;
          },
          'error-callback': () => {
            tokenRef.current = null;
            statusRef.current?.('error');
            flush(null);
          },
        });
      })
      .catch(() => {
        if (!cancelled) {
          statusRef.current?.('error');
          flush(null);
        }
      });
    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) window.turnstile.remove(widgetIdRef.current);
      widgetIdRef.current = null;
      tokenRef.current = null;
    };
  }, [action]);

  useImperativeHandle(ref, () => ({
    getToken(timeoutMs = 15000) {
      if (tokenRef.current) return Promise.resolve(tokenRef.current);
      if (!turnstileSiteKey) return Promise.resolve(null);
      return new Promise<string | null>((resolve) => {
        const timer = window.setTimeout(() => {
          waitersRef.current = waitersRef.current.filter((waiter) => waiter !== done);
          resolve(null);
        }, timeoutMs);
        const done = (token: string | null) => {
          window.clearTimeout(timer);
          resolve(token);
        };
        waitersRef.current.push(done);
      });
    },
    reset() {
      tokenRef.current = null;
      if (widgetIdRef.current && window.turnstile) window.turnstile.reset(widgetIdRef.current);
    },
  }), []);

  // Empty until Cloudflare needs the visitor to interact (Managed mode, interaction-only appearance).
  return <div ref={containerRef} className="min-h-0 sm:col-span-2 [&:empty]:hidden" />;
});
