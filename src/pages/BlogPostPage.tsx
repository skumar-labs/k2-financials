import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Calendar, Clock, Link2, Loader2, MessageCircle, Mountain, Share2 } from 'lucide-react';
import BlogLayout from '@/pages/BlogLayout';
import PostCard from '@/pages/PostCard';
import { siteConfig } from '@/config/site';
import { formatDate, getPostBySlug, getRelatedPosts, readTimeMinutes, sanitizePostHtml, type BlogPost } from '@/lib/blog';

function Disclaimer() {
  return (
    <p className="mt-10 rounded-2xl bg-light-teal px-6 py-4 text-xs leading-6 text-teal">
      This article is for general information only and is not financial, tax or legal advice. Every situation is different — please speak with a professional before making decisions.
    </p>
  );
}

function ShareRow({ post }: { post: BlogPost }) {
  const [copied, setCopied] = useState(false);
  const url = window.location.href;
  const encodedUrl = encodeURIComponent(url);
  const encodedTitle = encodeURIComponent(post.title);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="mr-1 inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.15em] text-muted"><Share2 size={13} /> Share</span>
      <a href={`https://wa.me/?text=${encodedTitle}%20${encodedUrl}`} target="_blank" rel="noreferrer" aria-label="Share on WhatsApp" className="flex h-9 w-9 items-center justify-center rounded-full border border-dark/15 bg-white text-teal transition-all hover:-translate-y-0.5 hover:border-teal"><MessageCircle size={16} /></a>
      <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`} target="_blank" rel="noreferrer" aria-label="Share on Facebook" className="flex h-9 w-9 items-center justify-center rounded-full border border-dark/15 bg-white text-teal transition-all hover:-translate-y-0.5 hover:border-teal"><span className="text-sm font-black">f</span></a>
      <a href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`} target="_blank" rel="noreferrer" aria-label="Share on LinkedIn" className="flex h-9 w-9 items-center justify-center rounded-full border border-dark/15 bg-white text-teal transition-all hover:-translate-y-0.5 hover:border-teal"><span className="text-sm font-black">in</span></a>
      <button type="button" onClick={copyLink} aria-label="Copy article link" className="inline-flex h-9 items-center gap-2 rounded-full border border-dark/15 bg-white px-4 text-[10px] font-extrabold uppercase tracking-[0.12em] text-teal transition-all hover:-translate-y-0.5 hover:border-teal">
        <Link2 size={14} />{copied ? 'Copied!' : 'Copy link'}
      </button>
    </div>
  );
}

export default function BlogPostPage() {
  const { slug } = useParams<{ slug: string }>();
  const [post, setPost] = useState<BlogPost | null | 'error'>(null);
  const [related, setRelated] = useState<BlogPost[]>([]);

  useEffect(() => {
    let active = true;
    setPost(null);
    setRelated([]);
    if (!slug) return;
    getPostBySlug(slug)
      .then((data) => {
        if (!active) return;
        if (!data) {
          setPost('error');
          return;
        }
        setPost(data);
        getRelatedPosts(data).then((items) => { if (active) setRelated(items); });
        const seoTitle = data.seo_title || data.title;
        const seoDescription = data.seo_description || data.excerpt || seoTitle;
        document.title = `${seoTitle} — K2 Financials`;
        const setMeta = (attribute: 'name' | 'property', key: string, content: string) => {
          let tag = document.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
          if (!tag) {
            tag = document.createElement('meta');
            tag.setAttribute(attribute, key);
            document.head.appendChild(tag);
          }
          tag.setAttribute('content', content);
        };
        setMeta('name', 'description', seoDescription);
        setMeta('property', 'og:title', seoTitle);
        setMeta('property', 'og:description', seoDescription);
        if (data.cover_image_url) setMeta('property', 'og:image', data.cover_image_url);
        setMeta('property', 'og:type', 'article');
      })
      .catch(() => { if (active) setPost('error'); });
    return () => { active = false; };
  }, [slug]);

  let body: ReactNode = null;
  if (post === null) {
    body = (
      <div className="flex items-center justify-center gap-3 py-32 text-sm font-semibold text-muted">
        <Loader2 size={18} className="animate-spin" /> Loading article…
      </div>
    );
  } else if (post === 'error') {
    body = (
      <div className="mx-auto max-w-[720px] px-5 py-28 text-center">
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.04em]">Article not found</h1>
        <p className="mt-3 text-sm text-muted">This article may have been unpublished or the link is incorrect.</p>
        <Link to="/blog" className="mt-8 inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-teal hover:text-dark"><ArrowLeft size={14} /> Back to all articles</Link>
      </div>
    );
  } else {
    const current = post;
    body = (
      <article className="pb-20">
        <div className="relative flex min-h-[420px] items-end overflow-hidden bg-dark text-white sm:min-h-[520px]">
          {current.cover_image_url && (
            <img src={current.cover_image_url} alt={current.title} className="absolute inset-0 h-full w-full object-cover opacity-55" />
          )}
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,47,45,0.55)_0%,rgba(15,47,45,0.9)_100%)]" />
          <div className="relative z-10 mx-auto w-full max-w-[860px] px-5 pb-12 pt-32">
            <div className="flex flex-wrap items-center gap-3 text-[10px] font-extrabold uppercase tracking-[0.15em] text-white/85">
              <Link to={`/blog?category=${encodeURIComponent(current.category)}`} className="rounded-full bg-accent px-3 py-1.5 text-dark">{current.category}</Link>
              <span className="inline-flex items-center gap-1.5"><Calendar size={13} />{formatDate(current.published_at ?? current.created_at)}</span>
              <span className="inline-flex items-center gap-1.5"><Clock size={13} />{readTimeMinutes(current.content)} min read</span>
            </div>
            <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.05] tracking-[-0.05em] sm:text-5xl">{current.title}</h1>
          </div>
        </div>

        <div className="mx-auto max-w-[760px] px-5">
          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-b border-dark/10 pb-6">
            <ShareRow post={current} />
          </div>

          <div
            className="prose prose-teal mt-10 max-w-none prose-headings:font-display prose-headings:font-extrabold prose-headings:tracking-[-0.03em] prose-a:font-bold prose-a:text-teal prose-blockquote:border-l-accent prose-blockquote:bg-light-teal prose-blockquote:py-1 prose-blockquote:font-normal prose-blockquote:not-italic prose-img:rounded-2xl prose-hr:border-dark/10"
            dangerouslySetInnerHTML={{ __html: sanitizePostHtml(current.content) }}
          />

          {current.tags.length > 0 && (
            <div className="mt-10 flex flex-wrap gap-2">
              {current.tags.map((tag) => (
                <span key={tag} className="rounded-full border border-dark/15 bg-white px-3.5 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.13em] text-muted">#{tag}</span>
              ))}
            </div>
          )}

          <Disclaimer />

          <div className="mt-10 flex flex-col items-start gap-6 rounded-[24px] border border-dark/10 bg-white p-7 sm:flex-row sm:items-center sm:p-9">
            <span className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-gold/60 bg-teal">
              <img src={siteConfig.media.advisorPhoto} alt={siteConfig.brand.advisor} className="h-full w-full object-cover" />
            </span>
            <div className="flex-1">
              <p className="font-display text-xl font-extrabold tracking-[-0.03em]">{siteConfig.brand.advisor}, Licensed Insurance Advisor (LLQP)</p>
              <p className="mt-1 text-[10px] font-extrabold uppercase tracking-[0.15em] text-teal">Tax · Investments · Insurance — Greater Toronto Area</p>
              <p className="mt-3 text-sm leading-6 text-muted">Helping families and small business owners make confident financial decisions, one conversation at a time.</p>
            </div>
            <a href="/#contact" className="group inline-flex shrink-0 items-center gap-2.5 rounded-full bg-accent px-5 py-3 text-[10px] font-extrabold uppercase tracking-[0.13em] text-dark transition-all hover:-translate-y-1 hover:bg-teal hover:text-white">
              Book a free consultation
              <ArrowUpRight size={14} className="transition-transform duration-300 group-hover:rotate-[-45deg]" />
            </a>
          </div>

          <Link to="/blog" className="mt-10 inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-teal hover:text-dark"><ArrowLeft size={14} /> Back to all articles</Link>
        </div>

        {related.length > 0 && (
          <div className="mx-auto mt-20 max-w-[1200px] px-5 lg:px-8">
            <div className="flex items-center gap-3">
              <Mountain size={16} className="text-teal" />
              <h2 className="font-display text-2xl font-extrabold tracking-[-0.04em]">Keep reading</h2>
            </div>
            <div className="mt-7 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((item) => <PostCard key={item.id} post={item} compact />)}
            </div>
          </div>
        )}
      </article>
    );
  }

  return <BlogLayout>{body}</BlogLayout>;
}
