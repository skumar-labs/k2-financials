import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Calendar, Mail, Phone } from 'lucide-react';
import { siteConfig } from '@/config/site';

type Section = { heading: string; body: string[] };

const sections: Section[] = [
  {
    heading: '1. Who we are',
    body: [
      `${siteConfig.brand.name} ("we", "us", "our") is an independent financial services practice led by ${siteConfig.brand.advisor}, serving clients across the Greater Toronto Area, Ontario. We provide tax preparation and planning, investment guidance, insurance solutions and related financial services.`,
      'This Privacy Policy describes how we collect, use, disclose and protect personal information in accordance with the Personal Information Protection and Electronic Documents Act (PIPEDA) and, where applicable, Canadian anti-spam legislation (CASL).',
    ],
  },
  {
    heading: '2. What information we collect',
    body: [
      'Contact information you give us — such as your name, email address, phone number and postal code — when you fill out our contact form, subscribe to our newsletter, call us, or book a consultation.',
      'Information you choose to share in your message, which may include details about your tax, investment, insurance or financial situation.',
      'Service information: if you become a client, we collect the additional information needed to provide the services you ask for (for example, identification documents, tax slips, account statements and beneficiary details). This information is collected with your consent and used only for the services we provide.',
      'Calculator reports: if you ask us to email you a report from one of our online calculators, we collect your first name and email address, the calculator you used, and the key figures from your results (for example, province, tax year, income and the estimated results). The PDF report is emailed to you and to Sudhir Suru; we keep your name, email and key figures in our secure database so we can follow up on your request. We do not keep the PDF on our website. If you also tick the newsletter box, we add you to our mailing list, and you can unsubscribe at any time.',
      'Website usage information collected automatically, such as pages visited, browser type and general location derived from your IP address. This helps us understand how the site is used and improve it.',
    ],
  },
  {
    heading: '3. How we use your information',
    body: [
      'To respond to your inquiries and provide the financial services you request.',
      'To prepare tax returns, provide investment and insurance guidance, and maintain client records as required by law and by our professional obligations.',
      'To send you information you have asked for, such as our newsletter or market updates. Every email we send includes a way to unsubscribe, and we honour opt-out requests promptly in accordance with CASL.',
      'To meet legal, regulatory and tax obligations that apply to us.',
      'We do not sell, rent or trade your personal information to third parties for their marketing purposes.',
    ],
  },
  {
    heading: '4. Consent',
    body: [
      'By providing personal information through this website or by contacting us, you consent to our collecting, using and disclosing that information for the purposes described in this policy.',
      'You may withdraw or limit your consent at any time, subject to legal and contractual restrictions and reasonable notice. Withdrawing consent may prevent us from providing some or all of our services. To withdraw consent, contact us using the details below.',
    ],
  },
  {
    heading: '5. Sharing and disclosure',
    body: [
      'We share personal information only with service providers who support our work (for example, secure form delivery, email and cloud storage providers) and only as needed to run our practice and serve you. These providers are bound by confidentiality and privacy obligations.',
      'Where you engage us for investment or insurance solutions, products may be placed with third-party carriers, dealers or institutions; those firms collect and process information under their own privacy policies, which we will help you understand.',
      'We may also disclose information when required or permitted by law, for example to tax authorities or in response to a valid legal process.',
    ],
  },
  {
    heading: '6. How we protect your information',
    body: [
      'We use commercially reasonable physical, organizational and technological safeguards appropriate to the sensitivity of the information, including encrypted connections (HTTPS), access controls and limited retention.',
      'Access to personal information is restricted to team members and service providers who need it to do their work. We retain personal information only as long as necessary for the purposes described above and to meet legal and professional record-keeping requirements, after which it is securely destroyed or anonymized.',
    ],
  },
  {
    heading: '7. Your rights and access',
    body: [
      'You may ask us whether we hold personal information about you, request a copy of it, and ask how it is being used or disclosed. You may also request corrections to inaccurate information.',
      'To make a request, contact us using the details below. We will respond within a reasonable time. We may ask you to verify your identity before releasing information.',
      'If you have a concern about how we handle your personal information, please raise it with us first so we can resolve it. If you are not satisfied with our response, you may contact the Office of the Privacy Commissioner of Canada at priv.gc.ca.',
    ],
  },
  {
    heading: '8. Cookies and analytics',
    body: [
      'This website uses essential cookies and similar technologies to keep the site working and to understand overall usage in aggregate. We do not use this data to identify you personally.',
      'You can control cookies through your browser settings. Blocking some cookies may affect how parts of the site function.',
    ],
  },
  {
    heading: '9. Third-party links',
    body: [
      'Our website may link to third-party sites, such as our blog embeds or social media profiles. We are not responsible for the privacy practices of those sites; please review their policies before providing personal information.',
    ],
  },
  {
    heading: '10. Changes to this policy',
    body: [
      'We may update this Privacy Policy from time to time to reflect changes in our practices or the law. The revised version will be posted on this page with an updated date. Continued use of the website after changes are posted means you accept the updated policy.',
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-cream text-dark">
      <header className="border-b border-dark/10 bg-white">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between px-5 py-4 lg:px-8">
          <Link to="/" className="group inline-flex items-center gap-3" aria-label={`${siteConfig.brand.name} home`}>
            <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-gold/70 bg-white shadow-[0_8px_30px_rgba(15,47,45,0.18)]">
              <img src="/k2financials-icon.png" alt={`${siteConfig.brand.name} logo`} className="h-full w-full object-cover" />
            </span>
            <span className="leading-none">
              <span className="block font-display text-[17px] font-extrabold tracking-[-0.03em] text-dark">{siteConfig.brand.name}</span>
              <span className="mt-1 block text-[8px] font-semibold uppercase tracking-[0.2em] text-dark/60">Tax · Investments · Insurance</span>
            </span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full bg-teal px-4 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.13em] text-white transition-all hover:-translate-y-0.5 hover:bg-dark"
          >
            <ArrowLeft size={13} /> Back to website
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[820px] px-5 py-14 sm:py-20">
        <span className="inline-flex items-center gap-2 rounded-full bg-light-teal px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-[0.17em] text-teal">
          <Calendar size={13} /> Last updated December 5, 2026
        </span>
        <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.05] tracking-[-0.05em] sm:text-5xl">Privacy Policy</h1>
        <p className="mt-5 text-[15px] leading-7 text-muted">
          Your privacy matters to us. This policy explains, in plain language, what personal information we collect through this website, why we collect it, and the choices you have.
        </p>

        <div className="mt-12 space-y-10">
          {sections.map((section) => (
            <section key={section.heading}>
              <h2 className="font-display text-xl font-extrabold tracking-[-0.03em] text-dark">{section.heading}</h2>
              {section.body.map((paragraph, index) => (
                <p key={index} className="mt-4 text-[15px] leading-7 text-muted">{paragraph}</p>
              ))}
            </section>
          ))}
        </div>

        <div className="mt-14 rounded-[24px] border border-dark/10 bg-white p-7 sm:p-9">
          <h2 className="font-display text-xl font-extrabold tracking-[-0.03em]">11. Contact us about privacy</h2>
          <p className="mt-4 text-[15px] leading-7 text-muted">
            Questions, requests or complaints about your personal information can be directed to {siteConfig.brand.advisor}:
          </p>
          <div className="mt-5 flex flex-col gap-3 text-sm font-semibold text-dark sm:flex-row sm:gap-8">
            <a href={siteConfig.brand.phoneHref} className="inline-flex items-center gap-2 text-teal hover:text-dark"><Phone size={15} />{siteConfig.brand.phone}</a>
            <a href={`mailto:${siteConfig.brand.emails[0]}`} className="inline-flex items-center gap-2 text-teal hover:text-dark"><Mail size={15} />{siteConfig.brand.emails[0]}</a>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start gap-4 border-t border-dark/10 pt-8 text-[10px] leading-5 text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 {siteConfig.brand.name}. All rights reserved.</p>
          <Link to="/" className="group inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-teal hover:text-dark">
            Return home <ArrowUpRight size={14} className="transition-transform duration-300 group-hover:rotate-[-45deg]" />
          </Link>
        </div>
      </main>
    </div>
  );
}
