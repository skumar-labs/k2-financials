// Financial calculators hosted at /calculators/<slug>.html (Sudhir's original calculators,
// restyled for K2 Financials). Each is shown inside its own site page at /tools/<slug>.

export type K2Tool = {
  slug: string;
  title: string;
  shortTitle: string;
  description: string;
  highlights: string[];
  // Card presentation on the /tools page.
  audience: string;
  icon: 'briefcase' | 'receipt' | 'home' | 'trending';
  theme: 'mint' | 'teal' | 'gold' | 'dark';
  // Pre-selected service + message for the "Book a free consultation" button.
  service: string;
  enquiry: string;
};

export const K2_TOOLS: K2Tool[] = [
  {
    slug: 't4-vs-t5',
    audience: 'Incorporated business owners',
    icon: 'briefcase',
    theme: 'teal',
    title: 'Salary (T4) vs. Dividend (T5) Calculator for Incorporated Business Owners',
    shortTitle: 'T4 vs. T5 for your corporation',
    description:
      'See how paying yourself salary, dividends or a mix changes corporate tax, personal tax, CPP and the cash your household keeps.',
    highlights: ['Finds the lowest-tax salary/dividend mix', 'Corporate (T2) and personal (T1) statements', 'Spousal income split and cash retention'],
    service: 'Tax Planning & Accounting',
    enquiry: "I used the T4 vs. T5 calculator and I'd like to review the best salary/dividend mix for my corporation.",
  },
  {
    slug: 'personal-tax',
    audience: 'Individuals & families',
    icon: 'receipt',
    theme: 'mint',
    title: 'Canadian Personal Tax, RRSP/FHSA Savings & RRSP Room Estimator',
    shortTitle: 'Personal tax & RRSP/FHSA savings',
    description:
      'Estimate your income tax, refund or balance owing, and how much RRSP and FHSA contributions save you, for any province.',
    highlights: ['Salary, self-employment and dividend income', 'Refund or balance owing estimate', 'RRSP/FHSA before-and-after comparison'],
    service: 'Tax Planning & Accounting',
    enquiry: "I used the personal tax & RRSP/FHSA estimator and I'd like help planning my contributions and tax return.",
  },
  {
    slug: 'fhsa-couples',
    audience: 'First-time home buyers',
    icon: 'home',
    theme: 'gold',
    title: 'First-Time Home Buyer FHSA & RRSP Tax Optimizer for Couples',
    shortTitle: 'First-time home buyer optimizer',
    description:
      'Split FHSA and RRSP contributions between two partners for the biggest tax refund, and preview your Home Buyers’ Plan repayment.',
    highlights: ['Auto-optimizes both partners’ refunds', 'Home Buyers’ Plan repayment preview', 'Email yourself a branded PDF report'],
    service: 'Investments',
    enquiry: "I used the first-time home buyer FHSA & RRSP optimizer and I'd like to plan our down payment savings.",
  },
  {
    slug: 'wealth-growth',
    audience: 'Savers & investors',
    icon: 'trending',
    theme: 'dark',
    title: 'Wealth Growth Estimator: Lump Sum & Step-Up Deposits',
    shortTitle: 'Wealth growth estimator',
    description:
      'Project how a starting amount and regular deposits that increase each year could grow, after fees and inflation.',
    highlights: ['Weekly to annual deposits with yearly step-ups', 'Nominal vs. inflation-adjusted values', 'Year-by-year schedule and CSV export'],
    service: 'Wealth Creation',
    enquiry: "I used the wealth growth estimator and I'd like to talk about a savings plan.",
  },
];

export function findTool(slug: string | undefined): K2Tool | undefined {
  return K2_TOOLS.find((tool) => tool.slug === slug);
}

export function consultationHref(tool: K2Tool): string {
  const params = new URLSearchParams({ service: tool.service, message: tool.enquiry });
  return `/?${params.toString()}#contact`;
}
