export const siteConfig = {
  brand: {
    name: 'K2 Financials',
    descriptor: 'Tax | Investments | Insurance',
    advisor: 'Sudhir Suru',
    phone: '437-374-7679',
    phoneHref: 'tel:+14373747679',
    emails: ['info@k2financials.com', 'K2TaxAndFin@gmail.com'],
    location: 'Greater Toronto Area, Ontario',
  },
  consentText: 'I agree to receive occasional emails from K2 Financials. I can unsubscribe anytime.',
  legal: {
    disclosures: [
      'Insurance products are offered by Sudhir Kumar Suru, Life and Accident & Sickness Insurance Agent licensed in Ontario by the Financial Services Regulatory Authority of Ontario (FSRA Licence #23213822), through World Financial Group Insurance Agency of Canada Inc., operating as K2 Ascenders Financial Services.',
      'Tax preparation and bookkeeping services are provided by K2 Ascenders Financial, a sole proprietorship registered in Ontario (owner: Siva Jyoti Devarasetti). These services are separate from, and not offered through, World Financial Group.',
      'Mortgage services are by referral only. Information on this site is general in nature and is not financial, tax, investment or legal advice.',
    ],
  },
  media: {
    heroVideo: 'https://demo.awaikenthemes.com/assets/videos/covar-hero-video.mp4',
    heroPoster: 'https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&w=2200&q=85',
    advisorPhoto: '/sudhir-1.webp',
    meetingPhoto: '/agent-discussion.webp',
    familyPhoto: 'https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=1800&q=85',
    ctaPhoto: 'https://images.unsplash.com/photo-1500534623283-312aade485b7?auto=format&fit=crop&w=2000&q=85',
    contactPhoto: '/agent-discussion.webp',
    storyPhoto: '/sudhir-1.webp',
    storyVideo: 'https://www.youtube.com/embed/ScMzIvxBSi4',
  },
  hero: {
    eyebrow: 'Trusted financial solutions in Canada',
    title: 'Grow, protect & plan your wealth with confidence',
    description: 'From FHSA, RRSP, TFSA and RESP investments to insurance, tax and retirement planning — personalized guidance for you and your family.',
    trustLine: 'Trusted by 100+ families across the GTA',
  },
  about: {
    eyebrow: 'About us',
    title: 'Helping Canadian families climb to financial freedom',
    description: 'At K2 Financials, we believe financial progress should feel clear, personal and within reach. Sudhir Suru is an LLQP-certified, FSRA-licensed life and accident & sickness insurance advisor who brings a thoughtful, relationship-first approach to every family, goal and next step — alongside a dedicated tax and bookkeeping practice serving families and small businesses across the GTA.',
    quote: '“Your goals are the summit. Our role is to help you find the right path there.”',
  },
  services: [
    { title: 'Investments', description: 'Grow your savings with tax-advantaged accounts built around your goals.', icon: 'chart', image: 'https://images.unsplash.com/photo-1651341050677-24dba59ce0fd?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D', alt: 'Advisor reviewing investment growth charts with a client', modalText: 'Tax-advantaged accounts like RRSPs, TFSAs, FHSAs and RESPs are the building blocks of most Canadian plans. We help you choose the right mix for your income, timeline and goals — then check in as life changes. No jargon, no pressure, just a clear picture of your options.' } as Service,
    { title: 'Protection Plans', description: 'Life, critical illness and disability coverage that keeps your family secure.', icon: 'shield', image: 'https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=1200&q=85', alt: 'Family reviewing life insurance coverage together', modalText: 'Life, critical illness and disability insurance protect your family’s income if the unexpected happens. We walk you through what coverage would actually mean for your household and budget. You get straightforward recommendations you can compare side by side.' } as Service,
    { title: 'Wealth Creation', description: 'Long-term strategies to build and preserve your wealth.', icon: 'growth', image: 'https://images.unsplash.com/photo-1579621970795-87facc2f976d?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D', alt: 'Couple planning long-term wealth creation with their advisor', modalText: 'Building wealth is a long game of steady, tax-smart decisions. We help you set realistic targets, choose suitable strategies and stay on track through market ups and downs. Every plan is built around what you want your money to do for you.' } as Service,
    { title: 'Travel Insurance', description: 'Coverage for trips and Super Visa or visiting parents.', icon: 'plane', image: 'https://images.unsplash.com/photo-1650821414031-cf7291ce938c?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D', alt: 'Travelers preparing travel insurance documents for a trip', modalText: 'Whether it’s a family vacation, a Super Visa or parents visiting from abroad, medical bills away from home can be overwhelming. We help you compare travel insurance options and understand the coverage before you leave. That way you can enjoy the trip knowing you’re protected.' } as Service,
    { title: 'Retirement & Estate Planning', description: 'Plan a comfortable retirement and protect your legacy.', icon: 'sun', image: 'https://images.unsplash.com/photo-1728825445493-1a6e89164511?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D', alt: 'Retired couple planning their retirement and estate', modalText: 'Retirement works best when it’s planned years in advance — and revisited along the way. We help you estimate what you’ll need, structure your savings and think through how you’d like to pass wealth on. The goal is confidence, not complexity.' } as Service,
    { title: 'Mortgages (Referral)', description: 'Connect with trusted mortgage partners for your home purchase.', icon: 'home', image: 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=1200&q=85', alt: 'New homeowners reviewing mortgage options together', modalText: 'We don’t arrange mortgages ourselves — we connect you with trusted, licensed mortgage partners we know well. They’ll walk you through rates, pre-approvals and first-time buyer programs. You stay in control, with a warm introduction instead of a cold search.' } as Service,
    { title: 'Tax Planning & Accounting', description: 'Personal, small-business and T2 corporate tax returns, plus ongoing bookkeeping.', icon: 'file', image: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&w=1200&q=85', alt: 'Tax documents and calculator during a tax planning session', modalText: 'Personal, self-employed and small-business returns — including T2 corporate filings and bookkeeping — are handled by our partner tax practice, K2 Ascenders Financial. You get accurate, on-time filings plus year-round planning so next year is easier. It’s one team looking at your whole financial picture.', caption: 'Provided by K2 Ascenders Financial', details: ['Personal T1 returns', 'Small-business T2', 'HST filing', 'Year-round tax planning'] } as Service,
  ],
  marquee: ['FHSA', 'RRSP', 'TFSA', 'RESP', 'Life Insurance', 'Tax Planning', 'Retirement Planning', 'Super Visa Insurance', 'Wealth Creation', 'Estate Planning'],
  faqs: [
    { question: 'What is an FHSA?', answer: 'A First Home Savings Account helps eligible Canadians save for their first home with tax-deductible contributions and tax-free qualifying withdrawals.' },
    { question: 'RRSP vs TFSA — which is right for me?', answer: 'Both are powerful, but they work differently. We look at your income, timeline and goals to help you decide how each account can fit into your wider plan.' },
    { question: 'How does the RESP grant work?', answer: 'The Canada Education Savings Grant can add to eligible RESP contributions. We can help you understand the rules and build a plan for a child’s education.' },
    { question: 'Do you help with Super Visa insurance?', answer: 'Yes. We help visitors and families explore Super Visa insurance options and understand the coverage before they travel.' },
    { question: 'Do you file personal and small-business taxes?', answer: 'Yes. Personal, self-employed and small-business returns, including T2 corporate returns and bookkeeping, are handled by our partner tax practice, K2 Ascenders Financial.' },
    { question: 'Is the first consultation free?', answer: 'Yes. The first conversation is complimentary and gives us a chance to understand your goals before recommending next steps.' },
  ],
  testimonials: [
    { quote: 'Thank you Sudhir for your guidance and prompt support on all our queries, for smooth closure of the formalities.', role: 'Anupam K. · Toronto' },
  ],
} as const;

export type Service = {
  title: string;
  description: string;
  icon: string;
  image: string;
  alt: string;
  modalText: string;
  caption?: string;
  details?: string[];
};

export type ServiceIcon = (typeof siteConfig.services)[number]['icon'];
