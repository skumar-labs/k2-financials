import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Loader2, Newspaper, ArrowUpRight } from 'lucide-react';
import BlogLayout from '@/pages/BlogLayout';
import PostCard from '@/pages/PostCard';
import { BLOG_CATEGORIES, listPublishedPosts, type BlogPost } from '@/lib/blog';
import { siteConfig } from '@/config/site';

const PAGE_SIZE = 9;

export default function BlogIndexPage() {
  const [posts, setPosts] = useState<BlogPost[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<string>(() => new URLSearchParams(window.location.search).get('category') ?? '');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    document.title = 'Blog — K2 Financials';
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', 'Practical articles on tax, investments, insurance and retirement for families across the Greater Toronto Area.');
  }, []);

  useEffect(() => {
    let active = true;
    setPosts(null);
    listPublishedPosts()
      .then((data) => { if (active) setPosts(data); })
      .catch(() => { if (active) setError('We could not load the articles right now. Please try again shortly.'); });
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    if (!posts) return [];
    const term = search.trim().toLowerCase();
    return posts.filter((post) => {
      const matchesCategory = !category || post.category === category;
      const matchesSearch = !term || post.title.toLowerCase().includes(term) || (post.excerpt ?? '').toLowerCase().includes(term);
      return matchesCategory && matchesSearch;
    });
  }, [posts, category, search]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => { setPage(1); }, [category, search]);

  return (
    <BlogLayout>
      <section className="bg-dark pb-14 pt-16 text-white sm:pb-16 sm:pt-20">
        <div className="mx-auto max-w-[1200px] px-5 lg:px-8">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-[10px] font-extrabold uppercase tracking-[0.18em] backdrop-blur-md">
            <span className="text-accent">✦</span>Latest insights
          </span>
          <h1 className="mt-5 max-w-[760px] font-display text-4xl font-extrabold leading-[1.02] tracking-[-0.055em] sm:text-5xl lg:text-[3.6rem]">
            Ideas to help your money climb higher
          </h1>
          <p className="mt-5 max-w-[560px] text-[15px] leading-7 text-white/70">
            Plain-language guidance on tax, investments, insurance and life in Canada — written by {siteConfig.brand.advisor} for the Greater Toronto Area.
          </p>
        </div>
      </section>

      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-[1200px] px-5 lg:px-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setCategory('')} className={`rounded-full px-4 py-2 text-[10px] font-extrabold uppercase tracking-[0.13em] transition-colors ${category === '' ? 'bg-teal text-white' : 'border border-dark/15 bg-white text-dark hover:border-teal'}`}>All</button>
              {BLOG_CATEGORIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCategory(category === item ? '' : item)}
                  className={`rounded-full px-4 py-2 text-[10px] font-extrabold uppercase tracking-[0.13em] transition-colors ${category === item ? 'bg-teal text-white' : 'border border-dark/15 bg-white text-dark hover:border-teal'}`}
                >
                  {item}
                </button>
              ))}
            </div>
            <label className="relative w-full max-w-[320px]">
              <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
              <span className="sr-only">Search articles</span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search articles…"
                className="w-full rounded-full border border-dark/10 bg-white py-3 pl-11 pr-4 text-sm outline-none transition-colors placeholder:text-dark/35 focus:border-teal"
              />
            </label>
          </div>

          {posts === null && !error && (
            <div className="flex items-center justify-center gap-3 py-24 text-sm font-semibold text-muted">
              <Loader2 size={18} className="animate-spin" /> Loading articles…
            </div>
          )}

          {error && <p className="mt-10 rounded-2xl bg-white px-6 py-5 text-sm font-semibold text-[#9d342c]">{error}</p>}

          {posts !== null && visible.length === 0 && !error && (
            <div className="mt-10 flex flex-col items-center rounded-[24px] border border-dashed border-dark/20 bg-white px-6 py-20 text-center">
              <Newspaper size={28} className="text-teal" />
              <p className="mt-4 font-display text-lg font-bold">No articles found</p>
              <p className="mt-1 text-sm text-muted">Try a different category or search term.</p>
            </div>
          )}

          <div className="mt-10 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((post) => <PostCard key={post.id} post={post} />)}
          </div>

          {pageCount > 1 && (
            <div className="mt-12 flex items-center justify-center gap-2">
              {Array.from({ length: pageCount }, (_, index) => index + 1).map((pageNumber) => (
                <button
                  key={pageNumber}
                  type="button"
                  onClick={() => setPage(pageNumber)}
                  aria-label={`Go to page ${pageNumber}`}
                  aria-current={pageNumber === page ? 'page' : undefined}
                  className={`h-10 w-10 rounded-full text-sm font-bold transition-colors ${pageNumber === page ? 'bg-teal text-white' : 'border border-dark/15 bg-white hover:border-teal'}`}
                >
                  {pageNumber}
                </button>
              ))}
            </div>
          )}

          <div className="mt-16 flex flex-col items-start justify-between gap-6 rounded-[24px] bg-teal px-8 py-10 text-white sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-2xl font-extrabold tracking-[-0.04em]">Have questions about your own plan?</h2>
              <p className="mt-2 text-sm text-white/70">Book a free, no-obligation consultation with {siteConfig.brand.advisor}.</p>
            </div>
            <Link to="/#contact" className="group inline-flex shrink-0 items-center gap-3 rounded-full bg-accent px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] text-dark transition-all hover:-translate-y-1 hover:bg-white">
              Book a free consultation
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-dark/10 transition-transform duration-300 group-hover:rotate-[-45deg]"><ArrowUpRight size={14} /></span>
            </Link>
          </div>
        </div>
      </section>
    </BlogLayout>
  );
}
