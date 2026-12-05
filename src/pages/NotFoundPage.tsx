import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Compass, MessageCircle, Phone } from 'lucide-react';
import { siteConfig } from '@/config/site';

export default function NotFoundPage() {
  return (
    <div className="relative flex min-h-screen items-center overflow-hidden bg-dark text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><g fill="none" stroke="#FFFFFF" stroke-width="1"><path d="M70 30 C 95 32 112 50 110 78 C 108 104 92 122 68 120 C 44 118 28 100 30 74 C 32 50 46 28 70 30 Z"/><path d="M70 48 C 86 50 96 62 95 80 C 94 96 84 106 68 105 C 52 104 44 92 45 76 C 46 62 55 46 70 48 Z"/><path d="M70 66 C 78 67 82 73 81 81 C 80 89 75 92 68 91 C 61 90 58 85 59 78 C 60 71 63 65 70 66 Z"/><path d="M180 150 C 200 152 214 166 212 186 C 210 204 198 216 180 214 C 162 212 150 200 152 182 C 154 164 162 148 180 150 Z"/><path d="M180 168 C 192 169 198 176 197 186 C 196 195 190 200 181 199 C 172 198 166 192 167 183 C 168 174 170 167 180 168 Z"/><path d="M182 202 C 188 202 191 206 190 211 C 189 216 185 219 180 218 C 175 217 172 213 173 208 C 174 204 177 202 182 202 Z"/></g></svg>'
          )}")`,
          backgroundSize: '240px 240px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(ellipse at center, transparent 0%, #0F2F2D 80%)' }}
      />

      <div className="relative z-10 mx-auto w-full max-w-[760px] px-5 py-24 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-[10px] font-extrabold uppercase tracking-[0.18em] text-white backdrop-blur-md">
          <Compass size={13} className="text-accent" /> Page not found
        </span>
        <p className="mt-8 font-display text-[clamp(5rem,14vw,9rem)] font-extrabold leading-none tracking-[-0.06em] text-accent">404</p>
        <h1 className="mt-4 font-display text-3xl font-extrabold leading-[1.05] tracking-[-0.04em] sm:text-4xl">
          This page took a wrong turn
        </h1>
        <p className="mx-auto mt-5 max-w-[480px] text-[15px] leading-7 text-white/70">
          The page you’re looking for doesn’t exist or may have moved. Let’s get you back on the path to your next right move.
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="group inline-flex items-center gap-3 rounded-full bg-accent px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] text-dark shadow-[0_12px_30px_rgba(61,220,132,0.2)] transition-all duration-300 hover:-translate-y-1 hover:bg-white"
          >
            <span>Back to home</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-dark/10 transition-transform duration-300 group-hover:rotate-[-45deg]">
              <ArrowUpRight size={16} strokeWidth={2.2} />
            </span>
          </Link>
          <Link
            to="/blog"
            className="inline-flex items-center gap-2 rounded-full border border-white/30 px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] text-white transition-all duration-300 hover:-translate-y-1 hover:border-accent hover:bg-accent hover:text-dark"
          >
            <ArrowLeft size={14} /> Browse articles
          </Link>
        </div>
        <div className="mt-12 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm font-semibold text-white/75">
          <a href={siteConfig.brand.phoneHref} className="inline-flex items-center gap-2 transition-colors hover:text-accent">
            <Phone size={15} /> {siteConfig.brand.phone}
          </a>
          <a
            href="https://wa.me/14373747679"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 transition-colors hover:text-accent"
          >
            <MessageCircle size={15} /> Message us on WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
