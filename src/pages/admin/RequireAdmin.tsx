import { useEffect, useState, type ReactNode } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function RequireAdmin({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'checking' | 'allowed' | 'denied'>('checking');

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setState(data.session ? 'allowed' : 'denied');
    });
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      setState(session ? 'allowed' : 'denied');
    });
    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  if (state === 'checking') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-cream text-dark">
        <Loader2 size={22} className="animate-spin text-teal" />
        <p className="text-sm font-semibold text-muted">Checking your sign-in…</p>
      </div>
    );
  }

  if (state === 'denied') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-cream px-5 text-center text-dark">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-light-teal text-teal"><ShieldCheck size={26} /></span>
        <h1 className="font-display text-2xl font-extrabold tracking-[-0.04em]">Please sign in first</h1>
        <p className="max-w-[380px] text-sm text-muted">This area is only for the K2 Financials team. Sign in with your admin email to continue.</p>
        <a href="/admin" className="mt-2 rounded-full bg-teal px-6 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] text-white transition-colors hover:bg-dark">Go to sign in</a>
      </div>
    );
  }

  return <>{children}</>;
}
