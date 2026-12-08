import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Calculator } from 'lucide-react';
import BlogLayout from '@/pages/BlogLayout';
import { K2_TOOLS } from '@/lib/tools';

export default function ToolsIndexPage() {
  useEffect(() => {
    document.title = 'Free Financial Calculators | K2 Financials';
  }, []);

  return (
    <BlogLayout>
      <section className="bg-dark text-white">
        <div className="mx-auto max-w-[1200px] px-5 py-16 lg:px-8 lg:py-20">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-[0.17em] text-accent">
            <Calculator size={13} strokeWidth={2.2} /> Free tools
          </span>
          <h1 className="mt-5 max-w-[760px] font-display text-4xl font-extrabold leading-[1.05] tracking-[-0.045em] sm:text-5xl">
            Financial calculators for Canadian families and business owners
          </h1>
          <p className="mt-5 max-w-[620px] text-base leading-7 text-white/70">
            Run the numbers on tax, RRSPs, FHSAs and long-term savings. Every province, tax years 2020–2030. Then book a free
            consultation to walk through your results.
          </p>
        </div>
      </section>
      <section className="bg-cream">
        <div className="mx-auto grid max-w-[1200px] gap-6 px-5 py-14 sm:grid-cols-2 lg:px-8">
          {K2_TOOLS.map((tool) => (
            <Link
              key={tool.slug}
              to={`/tools/${tool.slug}`}
              className="group flex flex-col rounded-[22px] border border-dark/10 bg-white p-7 shadow-[0_14px_40px_rgba(15,47,45,0.06)] transition-all duration-300 hover:-translate-y-1 hover:border-teal/40"
            >
              <h2 className="font-display text-xl font-extrabold leading-snug tracking-[-0.03em] text-dark">{tool.shortTitle}</h2>
              <p className="mt-3 text-sm leading-6 text-muted">{tool.description}</p>
              <ul className="mt-5 space-y-2 text-sm text-dark/80">
                {tool.highlights.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                    {item}
                  </li>
                ))}
              </ul>
              <span className="mt-6 inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.13em] text-teal group-hover:text-dark">
                Open calculator <ArrowUpRight size={15} />
              </span>
            </Link>
          ))}
        </div>
        <p className="mx-auto max-w-[1200px] px-5 pb-14 text-xs leading-6 text-muted lg:px-8">
          These calculators give estimates for illustration only and are not tax, legal or financial advice. Rates for years after
          2026 are projected.
        </p>
      </section>
    </BlogLayout>
  );
}
