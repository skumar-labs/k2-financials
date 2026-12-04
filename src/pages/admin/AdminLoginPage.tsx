import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Loader2, Mail, Mountain } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<'idle' | 'signing-in' | 'resetting'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Sign in — K2 Financials';
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate('/admin/posts', { replace: true });
    });
  }, [navigate]);

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setStatus('signing-in');
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) {
      setStatus('idle');
      setError('That email or password didn’t match. Please try again.');
      return;
    }
    navigate('/admin/posts', { replace: true });
  };

  const sendResetLink = async () => {
    if (!email) {
      setError('Enter your email above first, then tap “Forgot password?”');
      return;
    }
    setError(null);
    setStatus('resetting');
    await supabase.auth.resetPasswordForEmail(email);
    setStatus('idle');
    setNotice('If that email has an account, a reset link is on its way. Check your inbox.');
  };

  return (
    <div className="flex min-h-screen flex-col bg-cream text-dark">
      <div className="flex justify-start p-5 lg:p-8">
        <Link to="/" className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-teal hover:text-dark">
          <ArrowLeft size={14} /> Back to website
        </Link>
      </div>
      <div className="flex flex-1 items-center justify-center px-5 pb-20">
        <div className="w-full max-w-[440px] rounded-[24px] border border-dark/10 bg-white p-8 shadow-[0_24px_70px_rgba(15,47,45,0.1)] sm:p-10">
          <span className="relative flex h-12 w-12 items-center justify-center rounded-[14px] border border-gold/70 bg-teal text-white">
            <Mountain size={24} strokeWidth={1.8} />
            <ArrowUpRight size={14} strokeWidth={2.8} className="absolute right-1 top-1 text-accent" />
          </span>
          <h1 className="mt-6 font-display text-3xl font-extrabold tracking-[-0.04em]">Write your blog</h1>
          <p className="mt-2 text-sm leading-6 text-muted">Sign in with your admin email to write and publish articles.</p>

          <form onSubmit={signIn} className="mt-8 space-y-5">
            {error && <p className="rounded-xl bg-[#fce8e6] px-4 py-3 text-sm font-semibold text-[#9d342c]">{error}</p>}
            {notice && <p className="rounded-xl bg-light-teal px-4 py-3 text-sm font-semibold text-teal">{notice}</p>}
            <label className="field">
              <span>Email</span>
              <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" autoComplete="email" />
            </label>
            <label className="field">
              <span>Password</span>
              <input required type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your password" autoComplete="current-password" />
            </label>
            <button
              type="submit"
              disabled={status !== 'idle'}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-teal px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-[0.13em] text-white transition-all hover:-translate-y-0.5 hover:bg-dark disabled:cursor-wait disabled:opacity-60"
            >
              {status === 'signing-in' ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />}
              {status === 'signing-in' ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <button type="button" onClick={sendResetLink} disabled={status === 'resetting'} className="mt-5 w-full text-center text-xs font-bold text-muted transition-colors hover:text-teal disabled:opacity-60">
            {status === 'resetting' ? 'Sending reset link…' : 'Forgot password?'}
          </button>
        </div>
      </div>
    </div>
  );
}
