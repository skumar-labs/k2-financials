import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Phone } from 'lucide-react';
import BlogLayout from '@/pages/BlogLayout';
import NotFoundPage from '@/pages/NotFoundPage';
import { K2_TOOLS, consultationHref, findTool } from '@/lib/tools';

export default function ToolPage() {
  const { slug } = useParams();
  const tool = findTool(slug);
  const [frameHeight, setFrameHeight] = useState(1600);

  useEffect(() => {
    if (tool) document.title = `${tool.shortTitle} | K2 Financials`;
  }, [tool]);

  // The calculator reports its own height so the frame grows with it (no inner scrollbar).
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; height?: number };
      if (data?.type === 'k2-tool-height' && typeof data.height === 'number' && data.height > 200) {
        setFrameHeight(Math.min(Math.ceil(data.height) + 8, 20000));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  if (!tool) return <NotFoundPage />;
  const others = K2_TOOLS.filter((item) => item.slug !== tool.slug);

  return (
    <BlogLayout>
      <section className="bg-dark text-white">
        <div className="mx-auto max-w-[1400px] px-5 py-8 lg:px-8 lg:py-10">
          <Link to="/tools" className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/60 transition-colors hover:text-accent">
            <ArrowLeft size={14} /> All calculators
          </Link>
          <div className="mt-5 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-[760px]">
              <h1 className="font-display text-2xl font-extrabold leading-[1.15] tracking-[-0.04em] sm:text-4xl sm:leading-[1.1]">{tool.title}</h1>
              <p className="mt-4 hidden text-base leading-7 text-white/70 sm:block">{tool.description}</p>
            </div>
            <a href={consultationHref(tool)} className="inline-flex shrink-0 items-center gap-3 self-start rounded-full bg-accent px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] text-dark transition-all duration-300 hover:-translate-y-1 lg:self-auto">
              Book a free consultation <ArrowUpRight size={16} />
            </a>
          </div>
        </div>
      </section>

      <section className="bg-cream">
        <iframe
          key={tool.slug}
          src={`/calculators/${tool.slug}.html`}
          title={tool.title}
          className="block w-full border-0"
          style={{ height: frameHeight }}
          loading="eager"
        />
      </section>

      <section className="bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-5 py-14 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="max-w-[620px]">
            <h2 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-dark">Want a second look at your numbers?</h2>
            <p className="mt-3 text-sm leading-7 text-muted">
              Calculators give estimates. Book a free consultation and we’ll walk through your results and what they mean for your plan.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a href={consultationHref(tool)} className="inline-flex items-center gap-3 rounded-full bg-teal px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] text-white transition-all duration-300 hover:-translate-y-1 hover:bg-dark">
              Book a free consultation <ArrowUpRight size={16} />
            </a>
            <a href="tel:+14373747679" className="inline-flex items-center gap-2 rounded-full border border-dark/15 px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] text-dark transition-colors hover:border-teal hover:text-teal">
              <Phone size={14} /> 437-374-7679
            </a>
          </div>
        </div>
        <div className="mx-auto max-w-[1200px] px-5 pb-14 lg:px-8">
          <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted">More calculators</span>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {others.map((item) => (
              <Link key={item.slug} to={`/tools/${item.slug}`} className="rounded-2xl border border-dark/10 bg-cream p-5 transition-colors hover:border-teal/40">
                <span className="font-display text-base font-extrabold text-dark">{item.shortTitle}</span>
                <span className="mt-2 block text-sm leading-6 text-muted">{item.description}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </BlogLayout>
  );
}
