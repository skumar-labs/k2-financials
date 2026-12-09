import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BriefcaseBusiness, Calculator, CheckCircle2, Clock3, House, Mail, ReceiptText, ShieldCheck, TrendingUp, type LucideIcon } from 'lucide-react';
import BlogLayout from '@/pages/BlogLayout';
import { K2_TOOLS, type K2Tool } from '@/lib/tools';

const ICONS: Record<K2Tool['icon'], LucideIcon> = {
  briefcase: BriefcaseBusiness,
  receipt: ReceiptText,
  home: House,
  trending: TrendingUp,
};

// Per-tool accent: icon tile, top bar, tag and tick colours.
const THEMES: Record<K2Tool['theme'], { tile: string; bar: string; tag: string; tick: string; glow: string }> = {
  teal: { tile: 'bg-teal text-white', bar: 'bg-teal', tag: 'bg-light-teal text-teal', tick: 'text-teal', glow: 'group-hover:shadow-[0_24px_60px_rgba(30,85,82,0.22)]' },
  mint: { tile: 'bg-accent text-dark', bar: 'bg-accent', tag: 'bg-accent/15 text-[#17724a]', tick: 'text-[#1f9a60]', glow: 'group-hover:shadow-[0_24px_60px_rgba(61,220,132,0.25)]' },
  gold: { tile: 'bg-gold text-dark', bar: 'bg-gold', tag: 'bg-gold/15 text-[#7a5d1c]', tick: 'text-[#a07e2f]', glow: 'group-hover:shadow-[0_24px_60px_rgba(201,162,74,0.25)]' },
  dark: { tile: 'bg-dark text-accent', bar: 'bg-dark', tag: 'bg-dark/10 text-dark', tick: 'text-dark', glow: 'group-hover:shadow-[0_24px_60px_rgba(15,47,45,0.22)]' },
};

const PERKS = [
  { icon: ShieldCheck, label: 'Free, no sign-up' },
  { icon: Clock3, label: 'Results in about 2 minutes' },
  { icon: Mail, label: 'Email yourself a PDF report' },
];

export default function ToolsIndexPage() {
  useEffect(() => {
    document.title = 'Free Financial Calculators | K2 Financials';
  }, []);

  return (
    <BlogLayout>
      <section className="relative overflow-hidden bg-dark text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-accent/10 blur-3xl" />
        <div className="relative mx-auto max-w-[1200px] px-5 py-16 lg:px-8 lg:py-20">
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
          <ul className="mt-8 flex flex-wrap gap-3">
            {PERKS.map(({ icon: Icon, label }) => (
              <li key={label} className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-xs font-bold text-white/85">
                <Icon size={15} className="text-accent" aria-hidden="true" /> {label}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="bg-cream">
        <div className="mx-auto grid max-w-[1200px] gap-6 px-5 py-14 sm:grid-cols-2 lg:px-8">
          {K2_TOOLS.map((tool) => {
            const Icon = ICONS[tool.icon];
            const theme = THEMES[tool.theme];
            return (
              <Link
                key={tool.slug}
                to={`/tools/${tool.slug}`}
                aria-label={`Open the ${tool.shortTitle} calculator`}
                className={`group relative flex flex-col overflow-hidden rounded-[24px] border border-dark/10 bg-white shadow-[0_14px_40px_rgba(15,47,45,0.06)] transition-all duration-300 hover:-translate-y-1.5 hover:border-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal ${theme.glow}`}
              >
                <span aria-hidden="true" className={`h-1.5 w-full ${theme.bar}`} />
                <div className="flex flex-1 flex-col p-7">
                  <div className="flex items-start justify-between gap-4">
                    <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${theme.tile} transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105`}>
                      <Icon size={26} strokeWidth={2} aria-hidden="true" />
                    </span>
                    <span className={`rounded-full px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] ${theme.tag}`}>{tool.audience}</span>
                  </div>
                  <h2 className="mt-6 font-display text-[22px] font-extrabold leading-snug tracking-[-0.03em] text-dark">{tool.shortTitle}</h2>
                  <p className="mt-3 text-sm leading-6 text-muted">{tool.description}</p>
                  <ul className="mt-5 space-y-2.5 text-sm text-dark/85">
                    {tool.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <CheckCircle2 size={17} className={`mt-0.5 shrink-0 ${theme.tick}`} aria-hidden="true" />
                        {item}
                      </li>
                    ))}
                  </ul>
                  <span className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-full bg-dark px-5 py-3.5 text-[12px] font-extrabold uppercase tracking-[0.13em] text-white transition-colors duration-300 group-hover:bg-teal">
                    Open calculator <ArrowRight size={16} className="transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
        <p className="mx-auto max-w-[1200px] px-5 pb-14 text-xs leading-6 text-muted lg:px-8">
          These calculators give estimates for illustration only and are not tax, legal or financial advice. Rates for years after
          2026 are projected.
        </p>
      </section>
    </BlogLayout>
  );
}
