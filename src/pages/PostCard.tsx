import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { type BlogPost, formatDate } from '@/lib/blog';

export function PostCard({ post, compact = false }: { post: BlogPost; compact?: boolean }) {
  return (
    <article className="group flex flex-col overflow-hidden rounded-[24px] border border-dark/10 bg-white transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_24px_55px_rgba(15,47,45,0.12)]">
      <Link to={`/blog/${post.slug}`} className="block overflow-hidden bg-teal" aria-label={post.title}>
        <div className={compact ? 'aspect-[16/9] overflow-hidden' : 'aspect-[16/10] overflow-hidden'}>
          {post.cover_image_url ? (
            <img
              src={post.cover_image_url}
              alt={post.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-teal font-display text-3xl font-extrabold tracking-[-0.05em] text-white/85">
              K2 Financials
            </div>
          )}
        </div>
      </Link>
      <div className="flex flex-1 flex-col p-6">
        <div className="flex items-center gap-3 text-[10px] font-extrabold uppercase tracking-[0.15em]">
          <Link to={`/blog?category=${encodeURIComponent(post.category)}`} className="rounded-full bg-light-teal px-3 py-1.5 text-teal transition-colors hover:bg-teal hover:text-white">
            {post.category}
          </Link>
          <span className="text-muted">{formatDate(post.published_at ?? post.created_at)}</span>
        </div>
        <h3 className="mt-4 font-display text-xl font-extrabold leading-snug tracking-[-0.03em]">
          <Link to={`/blog/${post.slug}`} className="transition-colors hover:text-teal">{post.title}</Link>
        </h3>
        {post.excerpt && <p className="mt-3 line-clamp-3 text-sm leading-6 text-muted">{post.excerpt}</p>}
        <Link to={`/blog/${post.slug}`} className="mt-5 inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-teal transition-colors hover:text-dark">
          Read More <ArrowUpRight size={14} className="transition-transform duration-300 group-hover:rotate-45" />
        </Link>
      </div>
    </article>
  );
}

export default PostCard;
