export const siteConfig = {
  brand: {
    name: 'K2 Financials',
    descriptor: 'Tax | Investments | Insurance',
    advisor: 'Sudhir Suru',
    phone: '437-374-7679',
    phoneHref: 'tel:+14373747679',
    emails: ['sudhirkumarsuru@gmail.com', 'K2TaxAndFin@gmail.com'],
    location: 'Greater Toronto Area, Ontario',
  },
  forms: {
    contactEndpoint: 'https://formspree.io/f/FORMSPREE_ID',
    newsletterEndpoint: 'https://formspree.io/f/FORMSPREE_ID',
  },
  legal: {
    licenseLine: 'Licensed in Ontario. Insurance products offered through [AGENCY NAME].',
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
    description: 'At K2 Financials, we believe financial progress should feel clear, personal and within reach. Sudhir Suru brings a thoughtful, relationship-first approach to every family, goal and next step.',
    quote: '“Your goals are the summit. Our role is to help you find the right path there.”',
  },
  services: [
    { title: 'Investments', description: 'Grow your savings with tax-advantaged accounts built around your goals.', icon: 'chart', image: 'https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&w=1200&q=85' },
    { title: 'Protection Plans', description: 'Life and critical illness coverage that keeps your family secure.', icon: 'shield', image: 'https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=1200&q=85' },
    { title: 'Wealth Creation', description: 'Long-term strategies to build and preserve your wealth.', icon: 'growth', image: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1200&q=85' },
    { title: 'Travel Insurance', description: 'Coverage for trips and Super Visa or visiting parents.', icon: 'plane', image: 'https://images.unsplash.com/photo-1529070538774-1843cb3265df?auto=format&fit=crop&w=1200&q=85' },
    { title: 'Retirement & Estate Planning', description: 'Plan a comfortable retirement and protect your legacy.', icon: 'sun', image: 'https://images.unsplash.com/photo-1516734212186-a967f81ad0d7?auto=format&fit=crop&w=1200&q=85' },
    { title: 'Mortgages (Referral)', description: 'Connect with trusted mortgage partners for your home purchase.', icon: 'home', image: 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=1200&q=85' },
    { title: 'Tax Planning & Accounting', description: 'Personal and small-business tax filing done right.', icon: 'file', image: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&w=1200&q=85', details: ['Personal T1 returns', 'Small-business T2', 'HST filing', 'Year-round tax planning'] },
  ],
  marquee: ['FHSA', 'RRSP', 'TFSA', 'RESP', 'Life Insurance', 'Tax Planning', 'Retirement Planning', 'Super Visa Insurance', 'Wealth Creation', 'Estate Planning'],
  faqs: [
    { question: 'What is an FHSA?', answer: 'A First Home Savings Account helps eligible Canadians save for their first home with tax-deductible contributions and tax-free qualifying withdrawals.' },
    { question: 'RRSP vs TFSA — which is right for me?', answer: 'Both are powerful, but they work differently. We look at your income, timeline and goals to help you decide how each account can fit into your wider plan.' },
    { question: 'How does the RESP grant work?', answer: 'The Canada Education Savings Grant can add to eligible RESP contributions. We can help you understand the rules and build a plan for a child’s education.' },
    { question: 'Do you help with Super Visa insurance?', answer: 'Yes. We help visitors and families explore Super Visa insurance options and understand the coverage before they travel.' },
    { question: 'Do you file personal and small-business taxes?', answer: 'Yes. We support personal tax filing and small-business tax needs with straightforward, year-round guidance.' },
    { question: 'Is the first consultation free?', answer: 'Yes. The first conversation is complimentary and gives us a chance to understand your goals before recommending next steps.' },
  ],
  testimonials: [
    { quote: 'This space is reserved for a real client review. Replace this sample with an approved testimonial from a K2 Financials client.', role: 'Sample review · Replace with real client feedback' },
    { quote: 'A future client story could share how a clear plan helped their family feel more confident about the next chapter.', role: 'Sample review · Replace with real client feedback' },
    { quote: 'Use this card to highlight a specific outcome, such as simplifying taxes, protecting a family or starting an investment plan.', role: 'Sample review · Replace with real client feedback' },
  ],
} as const;

export type ServiceIcon = (typeof siteConfig.services)[number]['icon'];
