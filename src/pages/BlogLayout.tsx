import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Instagram, Mail, Phone } from 'lucide-react';
import { siteConfig } from '@/config/site';

export function BlogLogo() {
  return (
    <Link to="/" className="group inline-flex items-center gap-3" aria-label="K2 Financials home">
      <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-gold/70 bg-white shadow-[0_8px_30px_rgba(15,47,45,0.18)]">
        <img src="/k2financials-icon.png" alt="K2 Financials logo" className="h-full w-full object-cover" />
      </span>
      <span className="leading-none">
        <span className="block font-display text-[17px] font-extrabold tracking-[-0.03em] text-current">K2 Financials</span>
        <span className="mt-1 block text-[8px] font-semibold uppercase tracking-[0.2em] opacity-70">Tax · Investments · Insurance</span>
      </span>
    </Link>
  );
}

function BlogHeader() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-dark/10 bg-cream/90 text-dark backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between px-5 py-4 lg:px-8">
        <BlogLogo />
        <nav className="flex items-center gap-3.5 text-[11px] font-bold uppercase tracking-[0.14em] sm:gap-7 sm:tracking-[0.16em]">
          <Link to="/" className="hidden transition-colors hover:text-teal sm:inline">Home</Link>
          <Link to="/blog" className="transition-colors hover:text-teal">Blog</Link>
          <Link to="/events" className="transition-colors hover:text-teal">Events</Link>
          <Link to="/tools" className="transition-colors hover:text-teal">Tools</Link>
          <a href="/#contact" className="hidden transition-colors hover:text-teal sm:inline">Contact</a>
          <a
            href={siteConfig.brand.phoneHref}
            className="group inline-flex items-center gap-2 rounded-full bg-teal px-3.5 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.13em] text-white transition-all hover:-translate-y-0.5 hover:bg-dark sm:px-4"
          >
            <Phone size={13} className="sm:hidden" />
            <span className="hidden sm:inline">{siteConfig.brand.phone}</span>
            <span className="sr-only sm:hidden">Call</span>
            <span className="hidden h-5 w-5 items-center justify-center rounded-full bg-accent text-dark transition-transform duration-300 group-hover:rotate-[-45deg] sm:flex">
              <ArrowUpRight size={12} strokeWidth={2.4} />
            </span>
          </a>
        </nav>
      </div>
    </header>
  );
}

function BlogFooter() {
  return (
    <footer className="border-t border-white/10 bg-dark text-white">
      <div className="mx-auto max-w-[1200px] px-5 py-12 lg:px-8">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-start">
          <div>
            <BlogLogo />
            <p className="mt-5 max-w-[300px] text-sm leading-7 text-white/55">
              Practical articles on tax, investments and insurance for families across the Greater Toronto Area.
            </p>
          </div>
          <div className="flex flex-col gap-3 text-sm text-white/55">
            <span className="footer-heading mb-1">Explore</span>
            <Link to="/" className="transition-colors hover:text-accent">Home</Link>
            <Link to="/blog" className="transition-colors hover:text-accent">All articles</Link>
            <Link to="/events" className="transition-colors hover:text-accent">Events</Link>
            <Link to="/tools" className="transition-colors hover:text-accent">Calculators</Link>
            <a href="/#contact" className="transition-colors hover:text-accent">Book a consultation</a>
          </div>
          <div className="flex flex-col gap-3 text-sm text-white/55">
            <span className="footer-heading mb-1">Reach us</span>
            <a href={siteConfig.brand.phoneHref} className="inline-flex items-center gap-2 transition-colors hover:text-accent"><Phone size={14} />{siteConfig.brand.phone}</a>
            <a href={`mailto:${siteConfig.brand.emails[0]}`} className="inline-flex items-center gap-2 transition-colors hover:text-accent"><Mail size={14} />{siteConfig.brand.emails[0]}</a>
            <div className="mt-1 flex gap-2">
              <a href="https://www.instagram.com/dreambuilder_k2" target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="footer-social"><Instagram size={15} /></a>
            </div>
          </div>
        </div>
        <div className="mt-10 flex flex-col justify-between gap-3 border-t border-white/10 pt-6 text-[10px] leading-5 text-white/35 md:flex-row">
          <p>© 2026 K2 Financials. All rights reserved.</p>
          <p className="max-w-[620px] md:text-right">{siteConfig.legal.disclosures.map((line) => <span key={line.slice(0, 24)} className="block">{line}</span>)}</p>
        </div>
      </div>
    </footer>
  );
}

export default function BlogLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-cream text-dark">
      <BlogHeader />
      <main className="flex-1">{children}</main>
      <BlogFooter />
    </div>
  );
}
