import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, LogOut, PenLine, Plus, Search, Trash2 } from 'lucide-react';
import { BlogLogo } from '@/pages/BlogLayout';
import { deletePost, formatDate, listAllPosts, type BlogPost } from '@/lib/blog';
import { supabase } from '@/lib/supabase';

type StatusFilter = 'all' | 'draft' | 'published';

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const [posts, setPosts] = useState<BlogPost[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [pendingDelete, setPendingDelete] = useState<BlogPost | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    document.title = 'Your articles — K2 Financials';
    listAllPosts()
      .then(setPosts)
      .catch((cause: Error) => setError(cause.message));
  }, []);

  const filtered = useMemo(() => {
    if (!posts) return [];
    const term = search.trim().toLowerCase();
    return posts.filter((post) => {
      const matchesStatus = statusFilter === 'all' || post.status === statusFilter;
      const matchesSearch = !term || post.title.toLowerCase().includes(term);
      return matchesStatus && matchesSearch;
    });
  }, [posts, search, statusFilter]);

  const removePost = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deletePost(pendingDelete.id);
      setPosts((current) => (current ?? []).filter((post) => post.id !== pendingDelete.id));
      setPendingDelete(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete the article.');
    } finally {
      setDeleting(false);
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate('/admin', { replace: true });
  };

  return (
    <div className="min-h-screen bg-cream text-dark">
      <header className="border-b border-dark/10 bg-white">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between px-5 py-4 lg:px-8">
          <BlogLogo />
          <button type="button" onClick={signOut} className="inline-flex items-center gap-2 rounded-full border border-dark/15 px-4 py-2 text-[10px] font-extrabold uppercase tracking-[0.13em] text-dark transition-colors hover:border-teal hover:text-teal">
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1100px] px-5 py-10 lg:px-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-[-0.04em]">Your articles</h1>
            <p className="mt-2 text-sm text-muted">Write, edit and publish posts for your website.</p>
          </div>
          <div className="flex gap-2">
            <Link to="/admin/events" className="inline-flex items-center gap-2 rounded-full border border-dark/15 px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] text-dark transition-colors hover:border-teal hover:text-teal">Events</Link>
            <Link to="/admin/leads" className="inline-flex items-center gap-2 rounded-full border border-dark/15 px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] text-dark transition-colors hover:border-teal hover:text-teal">Leads</Link>
            <Link to="/admin/posts/new" className="inline-flex items-center justify-center gap-2 rounded-full bg-accent px-6 py-3.5 text-[11px] font-extrabold uppercase tracking-[0.13em] text-dark shadow-[0_12px_30px_rgba(61,220,132,0.25)] transition-all hover:-translate-y-0.5 hover:bg-teal hover:text-white">
            <Plus size={16} strokeWidth={2.6} /> New post
          </Link>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex gap-2">
            {(['all', 'draft', 'published'] as StatusFilter[]).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setStatusFilter(value)}
                className={`rounded-full px-4 py-2 text-[10px] font-extrabold uppercase tracking-[0.13em] transition-colors ${statusFilter === value ? 'bg-teal text-white' : 'border border-dark/15 bg-white hover:border-teal'}`}
              >
                {value === 'all' ? 'All' : value === 'draft' ? 'Drafts' : 'Published'}
              </button>
            ))}
          </div>
          <label className="relative w-full max-w-[320px]">
            <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
            <span className="sr-only">Search your posts</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search your posts…" className="w-full rounded-full border border-dark/10 bg-white py-3 pl-11 pr-4 text-sm outline-none placeholder:text-dark/35 focus:border-teal" />
          </label>
        </div>

        {error && <p className="mt-6 rounded-2xl bg-[#fce8e6] px-5 py-4 text-sm font-semibold text-[#9d342c]">{error}</p>}

        {posts === null && !error && (
          <div className="flex items-center justify-center gap-3 py-24 text-sm font-semibold text-muted">
            <Loader2 size={18} className="animate-spin" /> Loading your articles…
          </div>
        )}

        {posts !== null && filtered.length === 0 && (
          <div className="mt-8 rounded-[24px] border border-dashed border-dark/20 bg-white px-6 py-16 text-center">
            <PenLine size={26} className="mx-auto text-teal" />
            <p className="mt-4 font-display text-lg font-bold">Nothing here yet</p>
            <p className="mt-1 text-sm text-muted">Tap “New post” to write your first article.</p>
          </div>
        )}

        <ul className="mt-8 space-y-4">
          {filtered.map((post) => (
            <li key={post.id} className="flex flex-col gap-4 rounded-[20px] border border-dark/10 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-3">
                  <span className={`rounded-full px-3 py-1 text-[9px] font-extrabold uppercase tracking-[0.14em] ${post.status === 'published' ? 'bg-light-teal text-teal' : 'bg-[#FFF3DC] text-[#8a6d2b]'}`}>
                    {post.status === 'published' ? 'Published' : 'Draft'}
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.13em] text-muted">{formatDate(post.published_at ?? post.updated_at)}</span>
                  <span className="rounded-full bg-[#F1F0EC] px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.12em] text-muted">{post.category}</span>
                </div>
                <h2 className="mt-2 truncate font-display text-lg font-extrabold tracking-[-0.03em]">{post.title}</h2>
              </div>
              <div className="flex shrink-0 gap-2">
                <button type="button" onClick={() => navigate(`/admin/posts/${post.id}`)} className="inline-flex items-center gap-2 rounded-full bg-teal px-4 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white transition-colors hover:bg-dark">
                  <PenLine size={13} /> Edit
                </button>
                <button type="button" onClick={() => setPendingDelete(post)} aria-label={`Delete ${post.title}`} className="flex h-10 w-10 items-center justify-center rounded-full border border-dark/15 text-[#9d342c] transition-colors hover:bg-[#fce8e6]">
                  <Trash2 size={15} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </main>

      {pendingDelete && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-dark/60 p-5 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Confirm delete">
          <div className="w-full max-w-[420px] rounded-[24px] bg-white p-8 text-center">
            <h2 className="font-display text-xl font-extrabold tracking-[-0.03em]">Delete this article?</h2>
            <p className="mt-3 text-sm leading-6 text-muted">“{pendingDelete.title}” will be removed permanently. This can’t be undone.</p>
            <div className="mt-7 flex gap-3">
              <button type="button" onClick={() => setPendingDelete(null)} className="flex-1 rounded-full border border-dark/15 px-4 py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] transition-colors hover:border-teal">Keep it</button>
              <button type="button" onClick={removePost} disabled={deleting} className="flex-1 rounded-full bg-[#9d342c] px-4 py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#7d271f] disabled:opacity-60">
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
