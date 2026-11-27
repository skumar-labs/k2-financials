import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Mountain } from 'lucide-react';
import { listPublishedPosts, type BlogPost } from '@/lib/blog';
import PostCard from '@/pages/PostCard';

export default function LatestInsightsSection() {
  const [posts, setPosts] = useState<BlogPost[]>([]);

  useEffect(() => {
    let active = true;
    listPublishedPosts({ limit: 3 })
      .then((data) => { if (active) setPosts(data); })
      .catch(() => { if (active) setPosts([]); });
    return () => { active = false; };
  }, []);

  if (posts.length === 0) return null;

  return (
    <section className="section-padding bg-cream">
      <div className="mx-auto max-w-[1400px] px-5 lg:px-10">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <span className="section-eyebrow">Latest insights</span>
            <h2 className="section-title mt-5">Fresh thinking for your finances</h2>
            <p className="body-copy mt-5 max-w-[520px]">Practical articles on tax, investments and insurance — written in plain language.</p>
          </div>
          <Link to="/blog" className="group inline-flex shrink-0 items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-teal transition-colors hover:text-dark">
            View all articles <ArrowUpRight size={15} className="transition-transform duration-300 group-hover:rotate-45" />
          </Link>
        </div>
        <div className="mt-12 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((post) => <PostCard key={post.id} post={post} />)}
        </div>
        <div className="mt-10 flex items-center justify-center gap-2 text-sm text-muted">
          <Mountain size={15} className="text-teal" />
          <span>More guidance waiting on the <Link to="/blog" className="font-bold text-teal underline decoration-accent decoration-2 underline-offset-4">blog</Link>.</span>
        </div>
      </div>
    </section>
  );
}
