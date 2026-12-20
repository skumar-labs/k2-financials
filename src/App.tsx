import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useInView, useScroll, useTransform } from 'framer-motion';
import type { Swiper as SwiperInstance } from 'swiper';
import { Autoplay } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Clock,
  HeartHandshake,
  MapPin,
  RefreshCw,
  Route,
  Instagram,
  Loader2,
  Mail,
  Menu,
  MessageCircle,
  Mountain,
  Phone,
  Play,
  Quote,
  Users,
  X,
} from 'lucide-react';
import { siteConfig } from '@/config/site';
import { supabase } from '@/lib/supabase';
import { CONTACT_HONEYPOT_FIELD, CONTACT_MESSAGE_MAX, contactFingerprint, newIdempotencyKey, sendContactForm } from '@/lib/contactForm';
import { TurnstileWidget, type TurnstileHandle } from '@/pages/TurnstileWidget';
import LatestInsightsSection from '@/pages/LatestInsightsSection';
import NextEventSticky from '@/pages/NextEventSticky';
import HeroVideo from '@/pages/HeroVideo';
import { formatEventDate, formatEventShortDate, formatEventTimeRange, eventLocationLabel, type K2Event } from '@/lib/events';

const fadeUp = {
  hidden: { opacity: 0, y: 28 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] as const } },
};

const stagger = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08 } },
};

function Reveal({ children, className = '', delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12, margin: '0px 0px -64px 0px' }}
      transition={{ duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] as const }}
    >
      {children}
    </motion.div>
  );
}

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <a href="#home" className="group inline-flex items-center gap-3" aria-label="K2 Financials home">
      <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-gold/70 bg-white shadow-[0_8px_30px_rgba(15,47,45,0.18)]">
        <img src="/k2financials-icon.png" alt="K2 Financials logo" className="h-full w-full object-cover" />
      </span>
      {!compact && (
        <span className="leading-none">
          <span className="block font-display text-[17px] font-extrabold tracking-[-0.03em] text-current">K2 Financials</span>
          <span className="mt-1 block text-[8px] font-semibold uppercase tracking-[0.2em] opacity-70">Tax · Investments · Insurance</span>
        </span>
      )}
    </a>
  );
}

function PillButton({ href, children, variant = 'primary', onClick }: { href?: string; children: ReactNode; variant?: 'primary' | 'light' | 'outline'; onClick?: () => void }) {
  const className = `group inline-flex items-center gap-3 rounded-full px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] transition-all duration-300 hover:-translate-y-1 ${
    variant === 'primary'
      ? 'bg-accent text-dark shadow-[0_12px_30px_rgba(61,220,132,0.2)] hover:bg-white hover:shadow-[0_15px_32px_rgba(255,255,255,0.15)]'
      : variant === 'light'
        ? 'bg-white text-dark shadow-[0_12px_30px_rgba(15,47,45,0.14)] hover:bg-accent'
        : 'border border-white/30 text-white hover:border-accent hover:bg-accent hover:text-dark'
  }`;
  const content = <><span>{children}</span><span className="flex h-8 w-8 items-center justify-center rounded-full bg-dark/10 transition-transform duration-300 group-hover:rotate-[-45deg]"><ArrowUpRight size={16} strokeWidth={2.2} /></span></>;
  return href ? <a href={href} className={className} onClick={onClick}>{content}</a> : <button type="button" onClick={onClick} className={className}>{content}</button>;
}

function AnimatedNumber({ target, suffix = '' }: { target: number; suffix?: string }) {
  const numberRef = useRef<HTMLSpanElement>(null);
  const isInView = useInView(numberRef, { once: true, amount: 0.8 });
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!isInView) return;
    let frame = 0;
    const start = performance.now();
    const duration = 1500;
    const tick = (time: number) => {
      const progress = Math.min((time - start) / duration, 1);
      setValue(Math.round((1 - Math.pow(1 - progress, 3)) * target));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isInView, target]);

  return <span ref={numberRef}>{value}{suffix}</span>;
}

function App() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [testimonial, setTestimonial] = useState(0);
  const [activeService, setActiveService] = useState(0);
  const [storyModalOpen, setStoryModalOpen] = useState(false);
  const serviceSwiperRef = useRef<SwiperInstance | null>(null);
  const storyRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress: storyProgress } = useScroll({ target: storyRef, offset: ['start end', 'end start'] });
  const storyImageY = useTransform(storyProgress, [0, 1], [-90, 90]);
  const [contactStatus, setContactStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');
  const [contactError, setContactError] = useState('');
  const [contactSuccessText, setContactSuccessText] = useState('Thank you! Sudhir will be in touch shortly.');
  const turnstileRef = useRef<TurnstileHandle>(null);
  const contactSubmittingRef = useRef(false);
  const contactIdempotencyRef = useRef<{ key: string; fingerprint: string } | null>(null);
  const [newsletterStatus, setNewsletterStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');
  const [newsletterError, setNewsletterError] = useState('');
  const [activeServiceModal, setActiveServiceModal] = useState<number | null>(null);
  const [upcomingEvents, setUpcomingEvents] = useState<K2Event[]>([]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const service = params.get('service');
    const message = params.get('message');
    if (!service && !message) return;
    const timer = window.setTimeout(() => {
      const form = document.querySelector<HTMLFormElement>('#contact form');
      const serviceField = form?.querySelector<HTMLSelectElement>('select[name="service"]');
      const messageField = form?.querySelector<HTMLTextAreaElement>('textarea[name="message"]');
      if (serviceField && service && Array.from(serviceField.options).some((option) => option.value === service)) serviceField.value = service;
      if (messageField && message && !messageField.value) messageField.value = message.slice(0, 1000);
      document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 400);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!storyModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setStoryModalOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [storyModalOpen]);

  useEffect(() => {
    if (activeServiceModal === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActiveServiceModal(null);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeServiceModal]);

  useEffect(() => {
    let active = true;
    supabase
      .from('events')
      .select('*')
      .eq('status', 'published')
      .gt('start_at', new Date().toISOString())
      .order('start_at', { ascending: true })
      .limit(3)
      .then(({ data }) => {
        if (active) setUpcomingEvents((data ?? []) as K2Event[]);
      });
    return () => {
      active = false;
    };
  }, []);

  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const submitContact = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    // Synchronous guard: state updates are async, so a fast double-click could slip past `disabled`.
    if (contactSubmittingRef.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name') ?? '').trim();
    const email = String(data.get('email') ?? '').trim();
    const phone = String(data.get('phone') ?? '').trim();
    const service = String(data.get('service') ?? '').trim();
    const message = String(data.get('message') ?? '').trim();
    const fail = (text: string) => {
      setContactError(text);
      setContactStatus('error');
    };
    if (!name) return fail('Please enter your name');
    if (!EMAIL_PATTERN.test(email)) return fail('Please enter a valid email');
    if (!message) return fail('Please enter a message');
    if (message.length > CONTACT_MESSAGE_MAX) return fail(`Please keep your message under ${CONTACT_MESSAGE_MAX} characters`);

    contactSubmittingRef.current = true;
    setContactError('');
    setContactStatus('sending');
    try {
      const turnstileToken = await turnstileRef.current?.getToken();
      if (!turnstileToken) {
        turnstileRef.current?.reset();
        fail('We couldn’t confirm you’re human. Please wait a moment and try again, or call 437-374-7679.');
        return;
      }
      // Same content keeps the same key, so a retry after a lost response can't create a second enquiry.
      const fingerprint = contactFingerprint({ name, email, phone, service, message });
      if (contactIdempotencyRef.current?.fingerprint !== fingerprint) {
        contactIdempotencyRef.current = { key: newIdempotencyKey(), fingerprint };
      }
      const result = await sendContactForm({
        name,
        email,
        phone,
        service,
        message,
        honeypot: String(data.get(CONTACT_HONEYPOT_FIELD) ?? ''),
        sourcePage: window.location.pathname,
        turnstileToken,
        idempotencyKey: contactIdempotencyRef.current.key,
      });
      // Turnstile tokens are single-use: always fetch a new one for the next attempt.
      turnstileRef.current?.reset();
      if (result.ok || result.kind === 'duplicate') {
        setContactSuccessText(
          result.ok && !result.duplicate ? 'Thank you! Sudhir will be in touch shortly.' : 'We already have your message. Sudhir will be in touch shortly.',
        );
        contactIdempotencyRef.current = null;
        setContactStatus('success');
        form.reset();
        return;
      }
      // Keep everything the visitor typed; only show the message.
      fail(result.message);
    } catch (cause) {
      console.error('contact form submission failed', cause);
      turnstileRef.current?.reset();
      fail('Something went wrong. Please call 437-374-7679 or try again.');
    } finally {
      contactSubmittingRef.current = false;
    }
  };

  const submitNewsletter = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get('email') ?? '').trim();
    setNewsletterError('');
    if (!EMAIL_PATTERN.test(email)) {
      setNewsletterStatus('error');
      return;
    }
    setNewsletterStatus('sending');
    try {
      const { error } = await supabase.functions.invoke('contact', {
        body: {
          type: 'newsletter',
          email,
          company: String(data.get('company') ?? ''),
          sourcePage: window.location.pathname,
        },
      });
      if (error) {
        // Over the limit: show the server's wait message (it names the wait time and phone number).
        const context = (error as { context?: unknown }).context;
        if (context instanceof Response && context.status === 429) {
          const parsed = (await context.json().catch(() => ({}))) as { error?: unknown };
          if (typeof parsed.error === 'string') setNewsletterError(parsed.error);
        }
        throw error;
      }
      setNewsletterStatus('success');
      form.reset();
    } catch {
      setNewsletterStatus('error');
    }
  };

  return (
    <div id="homepage" className="overflow-hidden bg-cream text-dark">
      <div className="fixed left-0 top-0 z-[60] w-full bg-dark text-white/75">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-6 px-5 py-2.5 text-[10px] font-semibold tracking-[0.04em] lg:px-10">
          <a href={siteConfig.brand.phoneHref} className="min-w-0 truncate transition-colors hover:text-accent">Your trusted partner for tax, investments & insurance <span className="mx-2 hidden text-accent sm:inline">/</span><span className="hidden sm:inline">Call now {siteConfig.brand.phone}</span></a>
          <div className="hidden items-center gap-5 md:flex"><a href="#contact" className="hover:text-white">Contact</a><span className="h-3 w-px bg-white/20" /><a href="https://www.instagram.com/dreambuilder_k2" target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="hover:text-accent"><Instagram size={13} /></a></div>
        </div>
      </div>
      <div aria-hidden="true" className="h-[35px]" />

      <header className={`fixed left-0 top-[35px] z-50 w-full transition-all duration-500 ${scrolled ? 'bg-teal/95 text-white shadow-[0_8px_30px_rgba(15,47,45,0.16)] backdrop-blur-xl' : 'text-white'}`}>
        <div className="mx-auto flex max-w-[1400px] items-center justify-between px-5 py-4 lg:px-10 lg:py-5">
          <Logo />
          <nav className="hidden items-center gap-8 text-[11px] font-bold uppercase tracking-[0.16em] lg:flex">
            {['Home', 'About', 'Services', 'FAQ'].map((item) => <a key={item} href={`#${item.toLowerCase()}`} className="transition-colors hover:text-accent">{item}</a>)}
            <Link to="/events" className="transition-colors hover:text-accent">Events</Link>
            <Link to="/tools" className="transition-colors hover:text-accent">Tools</Link>
            <Link to="/blog" className="transition-colors hover:text-accent">Blog</Link>
          </nav>
          <div className="hidden lg:block"><PillButton href="#contact">Book a free consultation</PillButton></div>
          <button type="button" aria-label="Toggle menu" onClick={() => setMenuOpen(!menuOpen)} className="rounded-full border border-white/25 p-2.5 lg:hidden"><AnimatePresence mode="wait" initial={false}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</AnimatePresence></button>
        </div>
        <AnimatePresence>
          {menuOpen && <motion.nav initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="border-t border-white/10 bg-dark px-5 py-4 lg:hidden">
            {['Home', 'About', 'Services', 'FAQ'].map((item) => <a key={item} href={`#${item.toLowerCase()}`} onClick={() => setMenuOpen(false)} className="block border-b border-white/10 py-3 text-[11px] font-bold uppercase tracking-[0.16em] last:border-0">{item}</a>)}
            <Link to="/events" onClick={() => setMenuOpen(false)} className="block border-b border-white/10 py-3 text-[11px] font-bold uppercase tracking-[0.16em]">Events</Link>
            <Link to="/tools" onClick={() => setMenuOpen(false)} className="block border-b border-white/10 py-3 text-[11px] font-bold uppercase tracking-[0.16em]">Tools</Link>
            <Link to="/blog" onClick={() => setMenuOpen(false)} className="block border-b border-white/10 py-3 text-[11px] font-bold uppercase tracking-[0.16em]">Blog</Link>
            <div className="pt-4"><PillButton href="#contact" variant="primary">Book a free consultation</PillButton></div>
          </motion.nav>}
        </AnimatePresence>
      </header>

      <main>
        <section id="home" className="relative flex min-h-[780px] items-end overflow-hidden bg-dark pb-16 pt-44 sm:min-h-screen sm:pb-20 lg:pb-24">
          <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${siteConfig.media.heroPoster})` }} />
          <HeroVideo src={siteConfig.media.heroVideo} poster={siteConfig.media.heroPoster} />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(15,47,45,0.95)_0%,rgba(15,47,45,0.72)_38%,rgba(15,47,45,0.25)_75%,rgba(15,47,45,0.5)_100%)]" />
          <div className="absolute bottom-0 left-0 h-36 w-full bg-gradient-to-t from-dark to-transparent" />
          <div className="relative z-10 mx-auto w-full max-w-[1400px] px-5 lg:px-10">
            <motion.div variants={stagger} initial="hidden" animate="visible" className="max-w-[830px]">
              <motion.div variants={fadeUp} className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.18em] text-white backdrop-blur-md"><span className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_10px_#3DDC84]" />{siteConfig.hero.eyebrow}</motion.div>
              <motion.h1 variants={fadeUp} className="max-w-[850px] font-display text-[clamp(3.35rem,7vw,6.8rem)] font-extrabold leading-[0.93] tracking-[-0.065em] text-white">{siteConfig.hero.title}</motion.h1>
              <motion.p variants={fadeUp} className="mt-7 max-w-[610px] text-[15px] leading-7 text-white/70 sm:text-[17px]">{siteConfig.hero.description}</motion.p>
              <motion.div variants={fadeUp} className="mt-8 flex flex-wrap items-center gap-3"><PillButton href="#contact">Get free consultation</PillButton><PillButton href={siteConfig.brand.phoneHref} variant="outline">Call {siteConfig.brand.phone}</PillButton></motion.div>
              <motion.div variants={fadeUp} className="mt-10 flex items-center gap-4 text-[11px] font-semibold tracking-wide text-white/65"><span className="flex -space-x-2"><span className="h-7 w-7 rounded-full border-2 border-dark bg-[#c7a28b]" /><span className="h-7 w-7 rounded-full border-2 border-dark bg-[#e2b69c]" /><span className="h-7 w-7 rounded-full border-2 border-dark bg-[#8d5d46]" /><span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-dark bg-accent text-[9px] font-black text-dark">+</span></span>{siteConfig.hero.trustLine}</motion.div>
            </motion.div>
          </div>
          <div className="absolute bottom-8 right-8 hidden items-center gap-3 text-[10px] font-bold uppercase tracking-[0.2em] text-white/60 xl:flex"><span className="h-px w-12 bg-accent" />Scroll to explore</div>
        </section>

        <section id="about" className="section-padding bg-white pb-16 sm:pb-20 lg:pb-24">
          <div className="mx-auto grid max-w-[1400px] grid-cols-1 items-center gap-14 px-5 lg:grid-cols-[1.04fr_1fr] lg:px-10">
            <motion.div initial={{ opacity: 0, x: -36 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} className="relative mx-auto h-[520px] w-full max-w-[650px] sm:h-[620px] lg:h-[650px]">
              <div className="absolute right-[5%] top-0 z-0 h-[76%] w-[67%] overflow-hidden rounded-[18px] bg-teal shadow-[0_24px_55px_rgba(15,47,45,0.14)]">
                <img src={siteConfig.media.advisorPhoto} alt="Sudhir Suru, K2 Financials advisor" className="h-full w-full object-cover object-center transition-transform duration-700 hover:scale-105" />
              </div>
              <svg aria-hidden="true" viewBox="0 0 210 190" className="absolute left-[2%] top-[30%] z-10 h-[150px] w-[155px] text-dark sm:left-[4%] sm:h-[190px] sm:w-[195px]">
                <path d="M12 157 C 16 92 58 28 146 32 C 166 33 182 42 193 57" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="7 8" strokeLinecap="round" />
                <path d="M181 46 L198 57 L179 65 Z" fill="currentColor" />
              </svg>
              <div className="absolute bottom-[2%] left-0 z-20 h-[58%] w-[61%] overflow-hidden rounded-[20px] border-[6px] border-white bg-teal shadow-[0_24px_55px_rgba(15,47,45,0.2)] sm:rounded-[24px]">
                <img src={siteConfig.media.meetingPhoto} alt="K2 Financials advisor speaking with clients" className="h-full w-full object-cover transition-transform duration-700 hover:scale-105" />
              </div>
              <motion.a href="#contact" aria-label="Contact K2 Financials" initial={{ opacity: 0, scale: 0.7 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true, amount: 0.35 }} transition={{ duration: 0.65, delay: 0.35, type: 'spring', stiffness: 190, damping: 15 }} className="absolute bottom-[14%] left-[53%] z-30 flex h-[104px] w-[104px] items-center justify-center rounded-full border-[5px] border-white bg-[#FFB45D] shadow-[0_15px_35px_rgba(15,47,45,0.2)] transition-transform hover:scale-105 sm:h-[130px] sm:w-[130px]">
                <svg viewBox="0 0 140 140" className="absolute inset-0 h-full w-full overflow-visible">
                  <defs><path id="contact-badge-path" d="M 70,70 m -49,0 a 49,49 0 1,1 98,0 a 49,49 0 1,1 -98,0" /></defs>
                  <g className="about-badge-text"><text fill="#0F2F2D" fontSize="10" fontWeight="800" letterSpacing="2.2"><textPath href="#contact-badge-path" startOffset="0%">CONTACT US • CONTACT US • </textPath></text></g>
                </svg>
                <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-dark text-white shadow-inner sm:h-14 sm:w-14"><Mountain size={23} strokeWidth={1.8} /><ArrowUpRight size={15} strokeWidth={2.8} className="absolute right-1.5 top-1.5 text-accent" /></span>
              </motion.a>
            </motion.div>
            <div className="max-w-[650px]">
              <Reveal><span className="inline-flex items-center gap-2 rounded-full border border-dark/10 bg-white px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-[0.17em] text-dark shadow-sm"><Mountain size={13} strokeWidth={2.2} className="text-teal" />{siteConfig.about.eyebrow}</span><h2 className="section-title !text-[clamp(2.5rem,4vw,4rem)] mt-5">{siteConfig.about.title}</h2><p className="body-copy mt-6">{siteConfig.about.description}</p></Reveal>
              <Reveal delay={0.1}><div className="mt-8 border-l-4 border-teal bg-[#f7f5f0] px-6 py-5"><p className="font-display text-lg font-bold italic leading-7 tracking-[-0.02em] text-dark">{siteConfig.about.quote}</p></div></Reveal>
              <Reveal delay={0.15}><div className="mt-8 border-b border-dark/10 pb-8"><div className="flex items-start gap-6 sm:gap-10"><div className="pr-5 sm:pr-10"><div className="font-display text-4xl font-extrabold tracking-[-0.06em] text-dark"><AnimatedNumber target={300} suffix="+" /></div><p className="mt-2 max-w-[130px] text-[11px] font-bold uppercase leading-5 tracking-[0.08em] text-muted">Tax returns filed</p></div><div className="h-20 w-px bg-dark/15" /><div><div className="font-display text-4xl font-extrabold tracking-[-0.06em] text-dark"><AnimatedNumber target={100} suffix="+" /></div><p className="mt-2 max-w-[130px] text-[11px] font-bold uppercase leading-5 tracking-[0.08em] text-muted">Families served</p></div></div></div></Reveal>
              <Reveal delay={0.2}><div className="mt-7 flex items-center"><PillButton href="#about" variant="light">More about us</PillButton></div></Reveal>
            </div>
          </div>
        </section>

        <section id="services" className="section-padding bg-[#F6F5F2]">
          <div className="mx-auto max-w-[1400px] px-5 lg:px-10">
            <Reveal>
              <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-[620px]"><span className="inline-flex items-center gap-2 rounded-full bg-light-teal px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-[0.17em] text-teal"><Mountain size={13} strokeWidth={2.2} />Our services</span><h2 className="section-title mt-5">Complete financial solutions under one roof</h2></div>
                <div className="flex max-w-[410px] flex-col gap-5 lg:items-end lg:text-right"><p className="body-copy">Clear advice for the decisions that shape your family, your business and your future.</p><div className="flex items-center gap-2 lg:justify-end"><PillButton href="#contact" variant="light">View all services</PillButton><a href="#contact" aria-label="View all services" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-teal text-white transition-all duration-300 hover:-translate-y-1 hover:bg-dark"><ArrowUpRight size={19} /></a></div></div>
              </div>
            </Reveal>
            <Reveal delay={0.1} className="mt-12">
              <Swiper
                className="services-swiper !overflow-visible"
                modules={[Autoplay]}
                slidesPerView={1}
                spaceBetween={24}
                loop
                grabCursor
                autoplay={{ delay: 3500, disableOnInteraction: false, pauseOnMouseEnter: true }}
                breakpoints={{ 640: { slidesPerView: 2 }, 1024: { slidesPerView: 3 } }}
                onSwiper={(instance) => { serviceSwiperRef.current = instance; }}
                onSlideChange={(instance) => setActiveService(instance.realIndex)}
              >
                {siteConfig.services.map((service, index) => <SwiperSlide key={service.title}><article className="service-image-card group"><img src={service.image} alt={service.alt} className="service-image-card__image" /><div className="service-image-card__panel"><h3 className="font-display text-[22px] font-extrabold leading-tight tracking-[-0.04em] text-[#14142B]">{service.title}</h3><p className="mt-3 text-[15px] leading-6 text-muted">{service.description}</p>{service.caption ? <p className="mt-2 text-[11px] font-bold uppercase tracking-[0.1em] text-teal">{service.caption}</p> : null}<button type="button" onClick={() => setActiveServiceModal(index)} className="service-image-card__link">Learn more <ArrowRight size={15} /></button></div></article></SwiperSlide>)}
              </Swiper>
              <div className="mt-8 flex items-center justify-center gap-2" role="tablist" aria-label="Services carousel pagination">{siteConfig.services.map((service, index) => <button type="button" key={service.title} role="tab" aria-label={`Show ${service.title}`} aria-selected={index === activeService} onClick={() => { setActiveService(index); serviceSwiperRef.current?.slideToLoop(index); }} className={`service-dot ${index === activeService ? 'service-dot--active' : ''}`} />)}</div>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-center text-sm text-muted"><span className="relative z-10 h-10 w-10 overflow-hidden rounded-full border-2 border-[#F6F5F2] bg-teal shadow-sm"><img src={siteConfig.media.advisorPhoto} alt="Sudhir Suru, licensed insurance advisor" className="h-full w-full object-cover" /></span><span className="-ml-5 flex h-10 w-10 items-center justify-center rounded-full bg-dark text-white"><Phone size={15} /></span><span>Expert financial guidance for every stage of life. – <a href="#contact" className="font-bold text-teal underline decoration-accent decoration-2 underline-offset-4">View all services</a></span></div>
            </Reveal>
          </div>
        </section>

        <section ref={storyRef} className="story-banner relative flex min-h-[70vh] items-center justify-center overflow-hidden bg-dark text-white lg:min-h-[90vh]">
          <motion.div style={{ y: storyImageY }} className="absolute inset-x-0 -inset-y-[12%] will-change-transform"><img src={siteConfig.media.storyPhoto} alt="Sudhir meeting with a client family" className="h-full w-full object-cover object-[50%_22%]" /></motion.div>
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.4)_0%,rgba(15,47,45,0.7)_100%)]" />
          <div className="relative z-10 mx-auto flex w-full max-w-[900px] flex-col items-center px-5 pb-32 pt-20 text-center lg:pb-36"><span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/15 px-4 py-2 text-[10px] font-extrabold uppercase tracking-[0.2em] text-white backdrop-blur-md"><span className="text-accent">✦</span>Watch our story</span><h2 className="mt-6 max-w-[780px] font-display text-4xl font-extrabold leading-[1.02] tracking-[-0.06em] sm:text-5xl lg:text-[56px]">Discover the story behind our commitment to your financial future</h2></div>
          <button type="button" aria-label="Watch our story video" onClick={() => setStoryModalOpen(true)} className="story-play-button absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2"><span className="story-play-pulse" /><svg viewBox="0 0 180 180" className="story-play-ring" aria-hidden="true"><defs><path id="story-play-path" d="M 90,90 m -67,0 a 67,67 0 1,1 134,0 a 67,67 0 1,1 -134,0" /></defs><g className="story-ring-text"><text fill="white" fontSize="10" fontWeight="800" letterSpacing="2.2"><textPath href="#story-play-path" startOffset="0%">• WATCH VIDEO • WATCH VIDEO </textPath></text></g></svg><span className="relative z-10 flex h-[90px] w-[90px] items-center justify-center rounded-full bg-accent text-dark shadow-[0_14px_40px_rgba(61,220,132,0.25)]"><Play size={27} fill="currentColor" strokeWidth={1.5} /></span></button>
          <div className="absolute bottom-0 left-0 z-20 w-full overflow-hidden border-t border-white/10 bg-dark/85 py-5 backdrop-blur-sm"><div className="story-marquee-track flex w-max items-center whitespace-nowrap">{[...siteConfig.marquee, ...siteConfig.marquee].map((item, index) => <span key={`${item}-${index}`} className="mx-6 inline-flex items-center gap-6 font-display text-2xl font-extrabold tracking-[-0.04em] text-white sm:text-[28px]"><span>{item}</span><span className="text-xl text-white/80">✦</span></span>)}</div></div>
        </section>

        <AnimatePresence>
          {storyModalOpen && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] flex items-center justify-center bg-dark/90 p-5 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Watch the K2 Financials story" onClick={() => setStoryModalOpen(false)}><button type="button" aria-label="Close video" onClick={() => setStoryModalOpen(false)} className="absolute right-5 top-5 flex h-11 w-11 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:bg-accent hover:text-dark"><X size={20} /></button><motion.div initial={{ scale: 0.94, y: 15 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.94, y: 15 }} className="relative aspect-video w-full max-w-5xl overflow-hidden rounded-2xl bg-black shadow-2xl" onClick={(event) => event.stopPropagation()}><iframe title="K2 Financials story video" src={`${siteConfig.media.storyVideo}?autoplay=1`} className="h-full w-full border-0" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen /></motion.div></motion.div>}
        </AnimatePresence>

        <AnimatePresence>
          {activeServiceModal !== null && (() => { const service = siteConfig.services[activeServiceModal]; return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] flex items-center justify-center bg-dark/80 p-5 backdrop-blur-md" role="dialog" aria-modal="true" aria-label={`${service.title} details`} onClick={() => setActiveServiceModal(null)}><button type="button" aria-label="Close" onClick={() => setActiveServiceModal(null)} className="absolute right-5 top-5 flex h-11 w-11 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:bg-accent hover:text-dark"><X size={20} /></button><motion.div initial={{ scale: 0.94, y: 18 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.94, y: 18 }} className="relative w-full max-w-xl overflow-hidden rounded-[24px] bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}><div className="h-44 w-full overflow-hidden"><img src={service.image} alt={service.alt} className="h-full w-full object-cover" /></div><div className="p-7 sm:p-9"><h3 className="font-display text-2xl font-extrabold tracking-[-0.04em] text-dark">{service.title}</h3><p className="mt-4 text-[15px] leading-7 text-muted">{service.modalText}</p><div className="mt-7"><PillButton href="#contact" variant="primary" onClick={() => setActiveServiceModal(null)}>Book a free consultation</PillButton></div></div></motion.div></motion.div>; })()}
        </AnimatePresence>

        <section className="section-padding bg-cream pb-16 sm:pb-20 lg:pb-24"><div className="mx-auto max-w-[1400px] px-5 lg:px-10"><div className="grid items-center gap-14 lg:grid-cols-[1fr_0.9fr] lg:gap-24"><div><Reveal><span className="section-eyebrow">Why choose us</span><h2 className="section-title mt-5">Why families trust K2 Financials</h2><p className="body-copy mt-6 max-w-[530px]">Good financial advice should leave you feeling more informed, not more overwhelmed. Our approach is personal, practical and built to keep pace with real life.</p></Reveal><Reveal delay={0.1}><div className="mt-10 grid grid-cols-2 gap-4">{[{ value: '300+', label: 'Tax returns filed' }, { value: '$1.6M+', label: 'Assets under advisement' }, { value: '25+', label: 'Families protected' }, { value: '30+', label: 'Businesses supported' }].map((stat) => <div key={stat.label} className="rounded-2xl border border-dark/10 bg-white p-5"><p className="font-display text-3xl font-extrabold tracking-[-0.05em] text-teal">{stat.value}</p><p className="mt-2 text-[11px] font-bold uppercase leading-5 tracking-[0.08em] text-muted">{stat.label}</p></div>)}</div></Reveal></div><Reveal className="relative"><div className="aspect-[1.05] overflow-hidden rounded-[28px] bg-teal"><img src={siteConfig.media.familyPhoto} alt="Family planning their future together" className="h-full w-full object-cover transition-transform duration-700 hover:scale-105" /></div><div className="absolute -bottom-6 -left-4 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/40 bg-white/80 p-1 shadow-lg backdrop-blur-sm sm:-left-8"><div className="bg-dark px-5 py-4 text-white"><p className="font-display text-2xl font-extrabold">100+</p><p className="mt-1 text-[9px] uppercase tracking-widest text-white/60">Families</p></div><div className="bg-teal px-5 py-4 text-white"><p className="font-display text-2xl font-extrabold">GTA</p><p className="mt-1 text-[9px] uppercase tracking-widest text-white/60">Rooted here</p></div></div></Reveal></div><motion.div variants={stagger} initial="hidden" whileInView="visible" viewport={{ once: true }} className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[{ icon: HeartHandshake, title: 'Personalized advice', text: 'Your plan starts with your real life, not a template.' }, { icon: Check, title: 'Transparent guidance', text: 'Clear language, considered options and no pressure.' }, { icon: Users, title: 'Multilingual support', text: 'A welcoming experience for the diverse GTA community.' }, { icon: CircleHelp, title: 'Year-round tax help', text: 'Support that stays useful long after tax season.' }].map(({ icon: Icon, title, text }) => <motion.div variants={fadeUp} key={title} className="rounded-2xl border border-dark/10 bg-white p-6 transition-all duration-300 hover:-translate-y-2 hover:border-gold/50 hover:shadow-lg"><Icon size={22} className="text-teal" /><h3 className="mt-8 font-display text-lg font-extrabold tracking-[-0.03em]">{title}</h3><p className="mt-2 text-sm leading-6 text-muted">{text}</p></motion.div>)}</motion.div></div></section>

        <section className="relative overflow-hidden bg-[#0F3A33] py-24 text-white"><div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.04]" style={{ backgroundImage: `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><g fill="none" stroke="#FFFFFF" stroke-width="1"><path d="M70 30 C 95 32 112 50 110 78 C 108 104 92 122 68 120 C 44 118 28 100 30 74 C 32 50 46 28 70 30 Z"/><path d="M70 48 C 86 50 96 62 95 80 C 94 96 84 106 68 105 C 52 104 44 92 45 76 C 46 62 55 46 70 48 Z"/><path d="M70 66 C 78 67 82 73 81 81 C 80 89 75 92 68 91 C 61 90 58 85 59 78 C 60 71 63 65 70 66 Z"/><path d="M180 150 C 200 152 214 166 212 186 C 210 204 198 216 180 214 C 162 212 150 200 152 182 C 154 164 162 148 180 150 Z"/><path d="M180 168 C 192 169 198 176 197 186 C 196 195 190 200 181 199 C 172 198 166 192 167 183 C 168 174 170 167 180 168 Z"/><path d="M182 202 C 188 202 191 206 190 211 C 189 216 185 219 180 218 C 175 217 172 213 173 208 C 174 204 177 202 182 202 Z"/></g></svg>')}")`, backgroundSize: '240px 240px' }} /><div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse at center, transparent 0%, #0F3A33 80%)' }} /><div className="relative mx-auto max-w-[1400px] px-5 lg:px-10"><Reveal><div className="text-center"><span className="section-eyebrow text-gold">How it works</span><h2 className="section-title mx-auto mt-5 max-w-[560px]">Your next step, made simple</h2></div></Reveal><div className="relative mt-16"><div aria-hidden="true" className="absolute left-0 right-0 top-[88px] hidden border-t-2 border-dashed border-accent/50 lg:block">{[0, 1, 2].map((gap) => <ArrowRight key={gap} size={20} className="absolute top-1/2 -translate-y-1/2 text-accent" style={{ left: `${(gap + 1) * 25}%` }} />)}</div><motion.div variants={stagger} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.15, margin: '0px 0px -64px 0px' }} className="relative grid gap-8 sm:grid-cols-2 lg:grid-cols-4">{[{ number: '01', title: 'Free consultation', text: 'We start with a relaxed conversation about what matters to you.', icon: MessageCircle, highlight: true }, { number: '02', title: 'Needs analysis', text: 'Together, we look at your priorities, protection and opportunities.', icon: ClipboardList, highlight: false }, { number: '03', title: 'Custom plan', text: 'You receive a clear path built around your goals and timeline.', icon: Route, highlight: false }, { number: '04', title: 'Ongoing review', text: 'We stay in your corner and adjust as life moves forward.', icon: RefreshCw, highlight: false }].map(({ number, title, text, icon: Icon, highlight }) => <motion.div key={number} variants={{ hidden: { opacity: 0, y: 28 }, visible: { opacity: 1, y: 0, transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] as const } } }} className={`group relative flex flex-col justify-start rounded-[24px] p-8 pb-8 backdrop-blur transition-all duration-300 hover:-translate-y-2 ${highlight ? 'bg-accent text-dark shadow-[0_24px_60px_rgba(61,220,132,0.25)] hover:border-accent' : 'border border-white/10 bg-white/5 hover:border-accent'}`}><div className="flex items-start justify-between"><span className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full transition-transform duration-300 group-hover:scale-110 ${highlight ? 'bg-dark text-accent' : 'bg-accent text-dark'}`}><Icon size={26} strokeWidth={1.8} /></span><span className={`font-display text-6xl font-bold leading-none tracking-[-0.04em] ${highlight ? 'text-dark/25' : 'text-transparent'}`} style={highlight ? undefined : { WebkitTextStroke: '1px #C9A24A' }}>{number}</span></div><h3 className={`mt-5 font-display text-xl font-semibold tracking-[-0.03em] ${highlight ? 'text-dark' : 'text-white'}`}>{title}</h3><p className={`mt-3 text-sm leading-6 ${highlight ? 'text-dark/70' : 'text-white/70'}`}>{text}</p>{highlight && <span className="mt-5 inline-flex items-center self-start rounded-full bg-dark px-3 py-1.5 text-[9px] font-extrabold uppercase tracking-[0.14em] text-accent">No cost · No obligation</span>}</motion.div>)}</motion.div></div></div></section>

        <section id="faq" className="section-padding bg-cream"><div className="mx-auto grid max-w-[1100px] gap-12 px-5 lg:grid-cols-[0.7fr_1.3fr] lg:gap-24 lg:px-10"><Reveal><span className="section-eyebrow">Frequently asked</span><h2 className="section-title mt-5">Clear answers for confident decisions</h2><p className="body-copy mt-6">Not sure where to start? That’s exactly what the first conversation is for.</p><a href="#contact" className="mt-8 inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-teal transition-colors hover:text-dark">Ask a question <ArrowUpRight size={16} /></a></Reveal><div className="border-t border-dark/15">{siteConfig.faqs.map((faq, index) => <div key={faq.question} className="border-b border-dark/15"><button type="button" onClick={() => setOpenFaq(openFaq === index ? null : index)} className="flex w-full items-center justify-between gap-5 py-5 text-left font-display text-lg font-bold tracking-[-0.03em]"><span>{faq.question}</span><span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-dark/20 transition-transform duration-300 ${openFaq === index ? 'rotate-180 bg-teal text-white' : ''}`}><ChevronDown size={16} /></span></button><AnimatePresence initial={false}>{openFaq === index && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden"><p className="max-w-[650px] pb-5 text-sm leading-7 text-muted">{faq.answer}</p></motion.div>}</AnimatePresence></div>)}</div></div></section>

        {upcomingEvents.length > 0 && (
          <section id="upcoming-events" className="scroll-mt-28 section-padding bg-white pb-16 sm:pb-20 lg:pb-24"><div className="mx-auto max-w-[1400px] px-5 lg:px-10">
            <Reveal><div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between"><div><span className="inline-flex items-center gap-2 rounded-full bg-light-teal px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-[0.17em] text-teal"><CalendarDays size={13} strokeWidth={2.2} />Upcoming events</span><h2 className="section-title mt-5">Learn with us, in person or online</h2></div><Link to="/events" className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-teal transition-colors hover:text-dark">All events <ArrowUpRight size={16} /></Link></div></Reveal>
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {upcomingEvents.map((event) => (
                <article key={event.id} className="group flex flex-col overflow-hidden rounded-[24px] border border-dark/10 bg-white shadow-[0_14px_40px_rgba(15,47,45,0.08)] transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_22px_55px_rgba(15,47,45,0.14)]">
                  <div className="relative h-44 overflow-hidden">
                    {event.cover_image ? <img src={event.cover_image} alt={`${event.title} cover`} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" loading="lazy" /> : <div className="flex h-full w-full items-center justify-center bg-teal"><Mountain size={36} strokeWidth={1.6} className="text-accent" /></div>}
                    <span className="absolute left-4 top-4 rounded-2xl bg-white/95 px-3 py-1.5 font-display text-lg font-extrabold leading-none tracking-[-0.03em] text-dark shadow-md">{formatEventShortDate(event.start_at)}</span>
                  </div>
                  <div className="flex flex-1 flex-col p-6">
                    <h3 className="font-display text-lg font-extrabold leading-snug tracking-[-0.03em] text-dark">{event.title}</h3>
                    <div className="mt-3 space-y-1.5 text-[13px] text-muted">
                      <p className="flex items-center gap-2"><Clock size={14} className="shrink-0 text-teal" />{formatEventDate(event.start_at)} · {formatEventTimeRange(event.start_at, event.end_at)}</p>
                      <p className="flex items-center gap-2"><MapPin size={14} className="shrink-0 text-teal" /><span className="truncate">{eventLocationLabel(event)}</span></p>
                    </div>
                    <Link to={`/events/${event.slug}`} className="mt-5 inline-flex items-center gap-2 self-start rounded-full bg-teal px-5 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.13em] text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-dark">Details <ArrowUpRight size={14} /></Link>
                  </div>
                </article>
              ))}
            </div>
          </div></section>
        )}

        <section className="relative overflow-hidden bg-teal py-20 text-white lg:py-28"><div className="absolute inset-0 bg-cover bg-center opacity-20 mix-blend-luminosity" style={{ backgroundImage: `url(${siteConfig.media.ctaPhoto})` }} /><div className="absolute inset-0 bg-teal/60" /><div className="relative mx-auto flex max-w-[1100px] flex-col items-start justify-between gap-8 px-5 md:flex-row md:items-center lg:px-10"><div><span className="section-eyebrow text-accent">Let’s talk</span><h2 className="mt-5 max-w-[650px] font-display text-4xl font-extrabold leading-[1] tracking-[-0.06em] sm:text-5xl lg:text-6xl">Have questions? Let’s plan your future together.</h2></div><div className="shrink-0"><a href={siteConfig.brand.phoneHref} className="mb-5 flex items-center gap-3 text-lg font-bold hover:text-accent"><Phone size={18} />{siteConfig.brand.phone}</a><PillButton href="#contact" variant="light">Book a call</PillButton></div></div></section>

        <section className="section-padding bg-white"><div className="mx-auto max-w-[1100px] px-5 lg:px-10"><Reveal><div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end"><div><span className="section-eyebrow">Client stories</span><h2 className="section-title mt-5">A future built on trust</h2></div>{siteConfig.testimonials.length > 1 && <div className="flex gap-2"><button type="button" aria-label="Previous testimonial" onClick={() => setTestimonial((testimonial - 1 + siteConfig.testimonials.length) % siteConfig.testimonials.length)} className="flex h-10 w-10 items-center justify-center rounded-full border border-dark/20 transition-colors hover:bg-teal hover:text-white"><ArrowDownRight size={17} className="rotate-45" /></button><button type="button" aria-label="Next testimonial" onClick={() => setTestimonial((testimonial + 1) % siteConfig.testimonials.length)} className="flex h-10 w-10 items-center justify-center rounded-full bg-teal text-white transition-colors hover:bg-dark"><ArrowUpRight size={17} /></button></div>}</div></Reveal><div className="mt-12 overflow-hidden rounded-[24px] bg-teal p-8 text-white sm:p-12"><AnimatePresence mode="wait"><motion.div key={testimonial} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.35 }}><Quote size={40} className="text-accent" /><p className="mt-8 max-w-[760px] font-display text-2xl font-bold leading-[1.2] tracking-[-0.04em] sm:text-4xl">{siteConfig.testimonials[testimonial].quote}</p><p className="mt-8 text-[10px] font-bold uppercase tracking-[0.16em] text-white/55">{siteConfig.testimonials[testimonial].role}</p></motion.div></AnimatePresence>{siteConfig.testimonials.length > 1 && <div className="mt-10 flex gap-2">{siteConfig.testimonials.map((_, index) => <button type="button" key={index} aria-label={`Show testimonial ${index + 1}`} onClick={() => setTestimonial(index)} className={`h-1 rounded-full transition-all ${index === testimonial ? 'w-10 bg-accent' : 'w-5 bg-white/30'}`} />)}</div>}</div></div></section>

        <section id="contact" className="relative overflow-hidden section-padding bg-dark pb-16 text-white sm:pb-20 lg:pb-24"><div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${siteConfig.media.contactPhoto})` }} /><div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(15,47,45,0.94)_0%,rgba(15,47,45,0.82)_42%,rgba(15,47,45,0.62)_100%)]" /><div className="relative z-10 mx-auto grid max-w-[1400px] gap-14 px-5 lg:grid-cols-[0.8fr_1.2fr] lg:gap-24 lg:px-10"><Reveal><span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-[10px] font-extrabold uppercase tracking-[0.18em] text-white backdrop-blur-md"><span className="text-accent">✦</span>Contact us today</span><h2 className="section-title mt-5 text-white">Have questions? Let’s find your next right move.</h2><p className="mt-6 max-w-[440px] text-[15px] leading-7 text-white/75">Tell us a little about what you’re working toward. Sudhir will get back to you personally.</p><div className="mt-10 rounded-[24px] border border-white/15 bg-dark/35 p-6 backdrop-blur-md"><p className="font-display text-lg font-bold text-white">Need help? Contact us today.</p><div className="my-5 h-px bg-white/15" /><div className="space-y-5"><a href={siteConfig.brand.phoneHref} className="contact-detail text-white"><span className="contact-icon bg-accent text-dark"><Phone size={17} /></span><span><small className="text-white/60">Call us</small>{siteConfig.brand.phone}</span></a><a href={`mailto:${siteConfig.brand.emails[0]}`} className="contact-detail text-white"><span className="contact-icon bg-accent text-dark"><Mail size={17} /></span><span><small className="text-white/60">Email us</small>{siteConfig.brand.emails[0]}</span></a><div className="contact-detail text-white"><span className="contact-icon bg-accent text-dark"><Mountain size={17} /></span><span><small className="text-white/60">Based in</small>{siteConfig.brand.location}</span></div></div></div><div className="mt-8 aspect-[1.9] overflow-hidden rounded-2xl border border-white/20 bg-dark/40"><iframe title="Map showing the Greater Toronto Area in Ontario" src="https://www.google.com/maps?q=Greater+Toronto+Area,+ON&output=embed" loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-full w-full border-0 opacity-80" /></div></Reveal><Reveal delay={0.1}><div className="rounded-[24px] bg-white p-6 shadow-[0_20px_70px_rgba(15,47,45,0.08)] sm:p-9">{contactStatus !== 'success' && <form onSubmit={submitContact} aria-busy={contactStatus === 'sending'} className="relative grid gap-5 sm:grid-cols-2"><label className="field"><span>Name</span><input required name="name" maxLength={120} autoComplete="name" placeholder="Your full name" /></label>{contactStatus === 'error' && <div role="alert" className="sm:col-span-2 rounded-xl bg-[#fce8e6] px-4 py-3 text-sm font-semibold text-[#9d342c]">{contactError || 'Something went wrong. Please call 437-374-7679 or try again.'}</div>}<div aria-hidden="true" className="absolute -left-[9999px] top-0 h-px w-px overflow-hidden"><label>Leave this field empty<input type="text" name={CONTACT_HONEYPOT_FIELD} defaultValue="" tabIndex={-1} autoComplete="off" data-1p-ignore data-lpignore="true" data-form-type="other" /></label></div><label className="field"><span>Email</span><input required type="email" name="email" maxLength={254} autoComplete="email" placeholder="you@example.com" /></label><label className="field"><span>Phone</span><input type="tel" name="phone" maxLength={25} autoComplete="tel" inputMode="tel" placeholder="Your phone number" /></label><label className="field"><span>Service</span><select name="service" defaultValue=""><option value="" disabled>Select a service</option>{siteConfig.services.map((service) => <option key={service.title}>{service.title}</option>)}</select></label><label className="field sm:col-span-2"><span>Message</span><textarea required name="message" maxLength={CONTACT_MESSAGE_MAX} rows={5} placeholder="How can we help?"></textarea></label><TurnstileWidget ref={turnstileRef} action="contact" /><div className="sm:col-span-2"><button type="submit" disabled={contactStatus === 'sending'} className="group inline-flex items-center gap-3 rounded-full bg-teal px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] text-white transition-all duration-300 hover:-translate-y-1 hover:bg-dark disabled:cursor-wait disabled:opacity-60">{contactStatus === 'sending' ? 'Sending…' : 'Send your message'} <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-dark transition-transform duration-300 group-hover:rotate-[-45deg]">{contactStatus === 'sending' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <ArrowUpRight size={16} />}</span></button><span className="sr-only" aria-live="polite">{contactStatus === 'sending' ? 'Sending your message' : ''}</span><p className="mt-3 text-[11px] leading-5 text-muted">By submitting, you agree to our <a href="/privacy" className="font-semibold text-teal underline underline-offset-2 hover:text-dark">Privacy Policy</a>.</p></div></form>}{contactStatus === 'success' && <div role="status" className="rounded-xl bg-light-teal px-4 py-3 text-sm font-semibold text-teal">{contactSuccessText} <button type="button" onClick={() => setContactStatus('idle')} className="ml-1 font-bold underline underline-offset-2 hover:text-dark">Send another message</button></div>}</div></Reveal></div></section>
      </main>

      <LatestInsightsSection />

      <footer className="bg-dark text-white"><div className="mx-auto max-w-[1400px] px-5 py-16 lg:px-10"><div className="grid gap-12 lg:grid-cols-[1.2fr_0.7fr_0.8fr_1.1fr]"><div><Logo /><p className="mt-6 max-w-[290px] text-sm leading-7 text-white/55">Personalized tax, investments and insurance guidance for families across the Greater Toronto Area.</p><div className="mt-6 flex gap-2"><a href="https://www.instagram.com/dreambuilder_k2" target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="footer-social"><Instagram size={16} /></a><a href={siteConfig.brand.phoneHref} aria-label="Call" className="footer-social"><Phone size={16} /></a></div></div><div><h3 className="footer-heading">Quick links</h3><div className="space-y-3 text-sm text-white/55"><Link to="/events" className="block transition-colors hover:text-accent">Events</Link><Link to="/tools" className="block transition-colors hover:text-accent">Calculators</Link>{['About', 'Services', 'FAQ', 'Contact'].map((link) => <a key={link} href={`#${link.toLowerCase()}`} className="block transition-colors hover:text-accent">{link}</a>)}</div></div><div><h3 className="footer-heading">Services</h3><div className="space-y-3 text-sm text-white/55">{siteConfig.services.map((service) => <a key={service.title} href="#services" className="block transition-colors hover:text-accent">{service.title}</a>)}</div></div><div><h3 className="footer-heading">Stay informed</h3><p className="text-sm leading-6 text-white/55">Occasional insights for your next financial ascent.</p><form onSubmit={submitNewsletter} className="mt-5 space-y-3">{newsletterStatus === 'success' ? <p className="text-xs font-semibold text-accent">You’re on the list. Thanks for subscribing!</p> : <><input type="text" name="company" value="" onChange={() => {}} tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px', overflow: 'hidden' }} /><div className="flex rounded-full border border-white/15 bg-white/5 p-1"><input required name="email" type="email" aria-label="Email address" placeholder="Email address" className="min-w-0 flex-1 bg-transparent px-3 text-sm text-white outline-none placeholder:text-white/35" /><button type="submit" disabled={newsletterStatus === 'sending'} aria-label="Subscribe" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-dark transition-transform hover:rotate-[-45deg] disabled:cursor-wait disabled:opacity-60">{newsletterStatus === 'sending' ? <Loader2 size={15} className="animate-spin" /> : <ArrowUpRight size={16} />}</button></div><label className="flex items-start gap-2 text-[11px] leading-5 text-white/55"><input required type="checkbox" name="consent" className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#3DDC84]" /><span>{siteConfig.consentText}</span></label>{newsletterStatus === 'error' && <p role="alert" className="text-xs text-[#f1a19a]">{newsletterError || 'Couldn’t subscribe right now. Please try again.'}</p>}</>}</form></div></div><div className="mt-14 border-t border-white/10 pt-6"><p className="footer-bottom-safe max-w-[760px] space-y-2 text-[10px] leading-5 text-white/35">{siteConfig.legal.disclosures.map((line) => <span key={line.slice(0, 24)} className="block">{line}</span>)}</p><div className="mt-4 flex flex-col gap-3 text-[10px] leading-5 text-white/35 md:flex-row md:items-center md:justify-between"><p>© 2026 K2 Financials. All rights reserved. <a href="/privacy" className="ml-2 underline transition-colors hover:text-accent">Privacy Policy</a></p></div></div></div></footer>

      <NextEventSticky event={upcomingEvents[0]} eventsSectionId="upcoming-events" />
      <div className="fixed bottom-28 right-4 z-40 flex flex-col gap-2 sm:bottom-24 sm:right-6 lg:right-8"><a href={siteConfig.brand.phoneHref} aria-label="Call K2 Financials" className="flex h-12 w-12 items-center justify-center rounded-full bg-dark text-white shadow-xl transition-all hover:-translate-y-1 hover:bg-teal"><Phone size={19} /></a><a href="https://wa.me/14373747679" aria-label="Message K2 Financials on WhatsApp" className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-dark shadow-xl transition-all hover:-translate-y-1 hover:bg-white"><MessageCircle size={19} /></a></div>
    </div>
  );
}

export default App;
