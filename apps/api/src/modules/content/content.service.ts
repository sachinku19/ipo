import crypto from 'node:crypto';
import type {
  ArticleCategory,
  ArticleRevision,
  ArticleStatus,
  EducationalArticle,
  MethodologyDocument,
} from '@ipovista/shared-types';

const nowIso = () => new Date().toISOString();

const INITIAL_DATE = '2026-12-27T00:00:00.000Z';

const SEEDED_ARTICLES: EducationalArticle[] = [
  {
    id: 'art-fresh-issue-vs-ofs',
    slug: 'fresh-issue-vs-offer-for-sale',
    title: 'Fresh Issue vs Offer for Sale (OFS): Where Does IPO Money Go?',
    summary:
      'Learn how to separate capital flowing into the company from proceeds paid to existing selling shareholders in an Indian IPO.',
    category: 'ISSUE_STRUCTURE',
    bodySections: [
      {
        heading: 'What is a Fresh Issue?',
        paragraphs: [
          'In a Fresh Issue, the company creates and issues new equity shares to investors. Proceeds from these shares enter the company’s balance sheet and are typically allocated toward disclosed objectives such as capital expenditure, debt repayment, working capital, or general corporate purposes.',
          'Because new shares are issued, existing shareholders’ percentage ownership is diluted once the IPO closes.',
        ],
      },
      {
        heading: 'What is an Offer for Sale (OFS)?',
        paragraphs: [
          'In an Offer for Sale, existing shareholders—such as promoters, founders, or private equity investors—sell part of their existing stake to the public. The company does not receive any proceeds from the OFS component.',
          'An OFS does not automatically signal a weak business; investors often exit partially for liquidity, regulatory public-shareholding norms, or fund-lifecycle reasons. Review the promoter holding before and after the issue alongside the Objects of the Issue section in the RHP.',
        ],
      },
      {
        heading: 'How to read the split on IPOVISTA',
        paragraphs: [
          'Every IPO detail page on IPOVISTA breaks down total issue size into Fresh Issue and OFS amounts and percentages whenever disclosed in the filing. Missing figures are shown as unavailable rather than assumed to be zero.',
        ],
      },
    ],
    relatedConcepts: ['Dilution', 'Promoter Holding', 'Objects of the Issue', 'RHP'],
    relatedIpoSlugs: [],
    sources: [
      { label: 'SEBI ICDR Regulations Overview', url: 'https://www.sebi.gov.in/', type: 'REGULATOR' },
      { label: 'IPOVISTA Financial Methodology', url: '/methodology', type: 'INTERNAL_METHODOLOGY' },
    ],
    authorName: 'IPOVISTA Editorial Desk',
    status: 'PUBLISHED',
    version: 1,
    publishedAt: INITIAL_DATE,
    updatedAt: INITIAL_DATE,
    createdAt: INITIAL_DATE,
    reviewNotes: 'Reviewed editorial guide.',
  },
  {
    id: 'art-price-band-lot-size',
    slug: 'price-band-and-lot-size-explained',
    title: 'Price Band, Cut-Off Price, and Lot Size Explained',
    summary:
      'A clear guide to how book-built Indian IPO pricing works and how minimum retail application amounts are calculated.',
    category: 'IPO_FUNDAMENTALS',
    bodySections: [
      {
        heading: 'Understanding the Price Band',
        paragraphs: [
          'Most Mainboard Indian IPOs use the book-building process, which sets a floor price (lower band) and a cap price (upper band). Investors bid within this range during the subscription window.',
          'Retail investors can select the cut-off price option to remain eligible regardless of the final discovered issue price within the band.',
        ],
      },
      {
        heading: 'Lot Size and Minimum Investment',
        paragraphs: [
          'IPO shares are bid in fixed multiples called lots. Minimum retail investment equals Upper Price Band × Lot Size (assuming one lot at the upper band).',
          'For example, bidding one lot requires blocking the full bid amount via ASBA or UPI mandate until allotment is finalized.',
        ],
      },
    ],
    relatedConcepts: ['Book Building', 'Cut-Off Price', 'UPI Mandate', 'ASBA'],
    relatedIpoSlugs: [],
    sources: [
      { label: 'NSE IPO Process Guide', url: 'https://www.nseindia.com/', type: 'EXCHANGE' },
    ],
    authorName: 'IPOVISTA Editorial Desk',
    status: 'PUBLISHED',
    version: 1,
    publishedAt: INITIAL_DATE,
    updatedAt: INITIAL_DATE,
    createdAt: INITIAL_DATE,
    reviewNotes: 'Reviewed editorial guide.',
  },
  {
    id: 'art-subscription-categories',
    slug: 'understanding-ipo-subscription-categories',
    title: 'Understanding QIB, NII (HNI), and Retail Subscription Numbers',
    summary:
      'What subscription multiples measure across investor categories—and why high demand alone does not guarantee listing gains.',
    category: 'SUBSCRIPTION',
    bodySections: [
      {
        heading: 'Core Investor Buckets',
        paragraphs: [
          'Indian IPOs reserve defined portions for Qualified Institutional Buyers (QIBs), Non-Institutional Investors (NIIs / HNIs), and Retail Individual Investors (RIIs). Some issues also reserve shares for eligible employees or existing shareholders.',
          'Subscription multiple = Shares Bid ÷ Shares Offered in that category. A 10× reading means ten times as many shares were bid as were available.',
        ],
      },
      {
        heading: 'Important Caveats',
        paragraphs: [
          'High subscription reflects bidding demand during the offer window, not business quality or guaranteed listing performance. Retail allotment rules differ from NII and QIB proportional allocation, so a higher multiple also lowers the odds of receiving shares in an oversubscribed retail bucket.',
        ],
      },
    ],
    relatedConcepts: ['QIB', 'NII', 'RII', 'Oversubscription'],
    relatedIpoSlugs: [],
    sources: [
      { label: 'BSE Public Issues Education', url: 'https://www.bseindia.com/', type: 'EXCHANGE' },
    ],
    authorName: 'IPOVISTA Editorial Desk',
    status: 'PUBLISHED',
    version: 1,
    publishedAt: INITIAL_DATE,
    updatedAt: INITIAL_DATE,
    createdAt: INITIAL_DATE,
    reviewNotes: 'Reviewed editorial guide.',
  },
  {
    id: 'art-gmp-explained',
    slug: 'grey-market-premium-gmp-explained',
    title: 'What Is Grey Market Premium (GMP) and What Are Its Limitations?',
    summary:
      'Why GMP is unofficial, unregulated, volatile, and strictly separated from exchange disclosures on IPOVISTA.',
    category: 'GMP_EXPLAINED',
    bodySections: [
      {
        heading: 'What GMP Claims to Measure',
        paragraphs: [
          'Grey Market Premium (GMP) refers to an unofficial, over-the-counter premium or discount reportedly quoted outside regulated stock exchanges before an IPO lists.',
          'Arithmetically, GMP percentage is calculated as (GMP ÷ Upper Price Band) × 100, and a hypothetical listing reference equals Upper Price Band + GMP.',
        ],
      },
      {
        heading: 'Why Investors Should Treat GMP Carefully',
        paragraphs: [
          'GMP is not regulated by SEBI or published by NSE/BSE. Quotes are thin, non-transparent, subject to sharp swings, and vary across sources. They are never a probability of listing gains or an official price.',
          'On IPOVISTA, GMP is kept strictly separate from official filings and remains disabled unless legally reviewed and enabled with transparent provenance.',
        ],
      },
    ],
    relatedConcepts: ['Unofficial Observation', 'Listing Price', 'Volatility'],
    relatedIpoSlugs: [],
    sources: [
      { label: 'IPOVISTA Methodology & Trust Centre', url: '/methodology', type: 'INTERNAL_METHODOLOGY' },
    ],
    authorName: 'IPOVISTA Editorial Desk',
    status: 'PUBLISHED',
    version: 1,
    publishedAt: INITIAL_DATE,
    updatedAt: INITIAL_DATE,
    createdAt: INITIAL_DATE,
    reviewNotes: 'Reviewed editorial guide.',
  },
  {
    id: 'art-rhp-vs-drhp',
    slug: 'how-to-read-drhp-and-rhp-filings',
    title: 'DRHP vs RHP: Which Sections Matter Most Before Applying?',
    summary:
      'A practical checklist for reading official offer documents without getting lost in hundreds of pages.',
    category: 'DOCUMENTS',
    bodySections: [
      {
        heading: 'DRHP vs RHP',
        paragraphs: [
          'The Draft Red Herring Prospectus (DRHP) is the initial regulatory filing submitted to SEBI for observation. The Red Herring Prospectus (RHP) is the updated filing issued right before the IPO opens, containing the latest financials and timelines (price band is typically announced separately).',
        ],
      },
      {
        heading: 'Five Sections to Check First',
        paragraphs: [
          'Start with: (1) Risk Factors—especially customer/supplier concentration and litigation, (2) Objects of the Issue, (3) Business Overview & Revenue Mix, (4) Restated Financial Statements and Cash Flows, and (5) Related-Party Transactions.',
        ],
      },
    ],
    relatedConcepts: ['DRHP', 'RHP', 'SEBI Filing', 'Risk Factors'],
    relatedIpoSlugs: [],
    sources: [
      { label: 'SEBI Filings Portal', url: 'https://www.sebi.gov.in/', type: 'REGULATOR' },
    ],
    authorName: 'IPOVISTA Editorial Desk',
    status: 'PUBLISHED',
    version: 1,
    publishedAt: INITIAL_DATE,
    updatedAt: INITIAL_DATE,
    createdAt: INITIAL_DATE,
    reviewNotes: 'Reviewed editorial guide.',
  },
  {
    id: 'art-allotment-process',
    slug: 'how-indian-ipo-allotment-works',
    title: 'How IPO Allotment, Refunds, and Demat Credit Work',
    summary:
      'What happens between IPO close and listing day—and how to verify allotment safely on official registrar portals.',
    category: 'ALLOTMENT',
    bodySections: [
      {
        heading: 'From Close to Listing',
        paragraphs: [
          'After bidding closes, the appointed Registrar to the Issue validates bids against ASBA/UPI mandates and finalizes the Basis of Allotment. For unallotted applicants, blocked funds are released or refunded; for allotted applicants, shares are credited to the demat account prior to listing.',
        ],
      },
      {
        heading: 'Checking Allotment Safely',
        paragraphs: [
          'Always verify allotment directly through the official registrar (such as KFin Technologies, MUFG Intime / Link Intime, or Bigshare) or NSE/BSE allotment portals. IPOVISTA never asks for or stores your PAN, UPI PIN, OTP, or banking passwords.',
        ],
      },
    ],
    relatedConcepts: ['Registrar', 'Basis of Allotment', 'Demat Credit', 'Mandate Release'],
    relatedIpoSlugs: [],
    sources: [
      { label: 'IPOVISTA Allotment Centre', url: '/allotment', type: 'INTERNAL_METHODOLOGY' },
    ],
    authorName: 'IPOVISTA Editorial Desk',
    status: 'PUBLISHED',
    version: 1,
    publishedAt: INITIAL_DATE,
    updatedAt: INITIAL_DATE,
    createdAt: INITIAL_DATE,
    reviewNotes: 'Reviewed editorial guide.',
  },
];

const articlesStore: EducationalArticle[] = SEEDED_ARTICLES.map((a) => ({ ...a }));
const revisionsStore: ArticleRevision[] = articlesStore.map((a) => ({
  id: `rev-${a.id}-1`,
  articleId: a.id,
  version: 1,
  status: a.status,
  title: a.title,
  summary: a.summary,
  actorId: 'admin-super',
  note: 'Initial reviewed editorial seed.',
  createdAt: INITIAL_DATE,
}));

export function listArticles(opts: { status?: ArticleStatus; category?: ArticleCategory; search?: string; includeUnpublished?: boolean }) {
  const q = opts.search?.trim().toLowerCase();
  return articlesStore.filter((a) => {
    if (!opts.includeUnpublished && a.status !== 'PUBLISHED') return false;
    if (opts.status && a.status !== opts.status) return false;
    if (opts.category && a.category !== opts.category) return false;
    if (q) {
      const hay = `${a.title} ${a.summary} ${a.relatedConcepts.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function getPublishedArticleBySlug(slug: string): EducationalArticle | null {
  return articlesStore.find((a) => a.slug === slug && a.status === 'PUBLISHED') ?? null;
}

export function getArticleById(id: string): EducationalArticle | null {
  return articlesStore.find((a) => a.id === id) ?? null;
}

export function listArticleCategories(): Array<{ category: ArticleCategory; count: number }> {
  const counts = new Map<ArticleCategory, number>();
  for (const art of articlesStore) {
    if (art.status !== 'PUBLISHED') continue;
    counts.set(art.category, (counts.get(art.category) ?? 0) + 1);
  }
  return Array.from(counts.entries()).map(([category, count]) => ({ category, count }));
}

export function getContentCounts() {
  return {
    publishedArticles: articlesStore.filter((a) => a.status === 'PUBLISHED').length,
    draftArticles: articlesStore.filter((a) => a.status === 'DRAFT').length,
    inReviewArticles: articlesStore.filter((a) => a.status === 'REVIEW').length,
  };
}

export function createArticle(
  input: Omit<EducationalArticle, 'id' | 'status' | 'version' | 'publishedAt' | 'updatedAt' | 'createdAt' | 'reviewNotes'>,
  actorId: string
): { article?: EducationalArticle; conflict?: boolean } {
  if (articlesStore.some((a) => a.slug === input.slug)) {
    return { conflict: true };
  }
  const ts = nowIso();
  const article: EducationalArticle = {
    ...input,
    id: `art-${crypto.randomUUID().slice(0, 8)}`,
    status: 'DRAFT',
    version: 1,
    publishedAt: null,
    updatedAt: ts,
    createdAt: ts,
    reviewNotes: null,
  };
  articlesStore.unshift(article);
  revisionsStore.unshift({
    id: `rev-${crypto.randomUUID().slice(0, 8)}`,
    articleId: article.id,
    version: 1,
    status: article.status,
    title: article.title,
    summary: article.summary,
    actorId,
    note: 'Created draft article.',
    createdAt: ts,
  });
  return { article };
}

export function updateArticle(
  id: string,
  patch: Partial<Pick<EducationalArticle, 'title' | 'summary' | 'category' | 'bodySections' | 'relatedConcepts' | 'relatedIpoSlugs' | 'sources' | 'authorName' | 'reviewNotes'>>,
  actorId: string
): EducationalArticle | null {
  const article = articlesStore.find((a) => a.id === id);
  if (!article) return null;
  Object.assign(article, patch);
  article.version += 1;
  article.updatedAt = nowIso();
  revisionsStore.unshift({
    id: `rev-${crypto.randomUUID().slice(0, 8)}`,
    articleId: article.id,
    version: article.version,
    status: article.status,
    title: article.title,
    summary: article.summary,
    actorId,
    note: patch.reviewNotes ?? 'Updated article content.',
    createdAt: article.updatedAt,
  });
  return article;
}

export function reviewArticle(
  id: string,
  action: 'SUBMIT_FOR_REVIEW' | 'REQUEST_CHANGES' | 'ARCHIVE',
  actorId: string,
  note?: string
): EducationalArticle | null {
  const article = articlesStore.find((a) => a.id === id);
  if (!article) return null;
  if (action === 'SUBMIT_FOR_REVIEW') article.status = 'REVIEW';
  else if (action === 'REQUEST_CHANGES') article.status = 'DRAFT';
  else article.status = 'ARCHIVED';
  article.reviewNotes = note ?? null;
  article.version += 1;
  article.updatedAt = nowIso();
  revisionsStore.unshift({
    id: `rev-${crypto.randomUUID().slice(0, 8)}`,
    articleId: article.id,
    version: article.version,
    status: article.status,
    title: article.title,
    summary: article.summary,
    actorId,
    note: note ?? action,
    createdAt: article.updatedAt,
  });
  return article;
}

export function publishArticle(id: string, actorId: string): EducationalArticle | null {
  const article = articlesStore.find((a) => a.id === id);
  if (!article) return null;
  const ts = nowIso();
  article.status = 'PUBLISHED';
  article.publishedAt = article.publishedAt ?? ts;
  article.version += 1;
  article.updatedAt = ts;
  revisionsStore.unshift({
    id: `rev-${crypto.randomUUID().slice(0, 8)}`,
    articleId: article.id,
    version: article.version,
    status: 'PUBLISHED',
    title: article.title,
    summary: article.summary,
    actorId,
    note: 'Approved and published.',
    createdAt: ts,
  });
  return article;
}

export function listArticleRevisions(articleId: string): ArticleRevision[] {
  return revisionsStore.filter((r) => r.articleId === articleId);
}

export function getMethodologyDocument(): MethodologyDocument {
  return {
    title: 'Data Methodology & Trust Centre',
    subtitle: 'How IPOVISTA classifies sources, computes financial ratios, handles AI citations, and separates unofficial observations from official filings.',
    lastReviewedAt: INITIAL_DATE,
    correctionContactPath: '/feedback?category=INCORRECT_IPO_DATA',
    sections: [
      {
        id: 'official-data',
        title: 'Official Exchange & Filing Data',
        classification: 'OFFICIAL',
        summary: 'Primary issuer disclosures sourced from DRHP/RHP filings, NSE/BSE announcements, and appointed registrars.',
        details: [
          'Every verified field carries its source name, URL (when publicly available), reporting period, and retrieval timestamp.',
          'Development research fixtures are strictly disabled in production and excluded from official market counts.',
        ],
      },
      {
        id: 'third-party-gmp',
        title: 'Third-Party & Unofficial Observations (GMP)',
        classification: 'THIRD_PARTY',
        summary: 'Grey Market Premium is unofficial, unregulated, and never treated as an exchange-confirmed price.',
        details: [
          'GMP observations remain disabled by default (GMP_MODULE_ENABLED=false) until legally reviewed and enabled with compliant sources.',
          'When enabled, conflicting sources are preserved independently with observation timestamps rather than averaged into one definitive figure.',
        ],
      },
      {
        id: 'user-entered',
        title: 'User-Entered Records',
        classification: 'USER_ENTERED',
        summary: 'Personal watchlist notes, manual IPO applications, recorded allotment outcomes, and portfolio exit prices.',
        details: [
          'User-entered data is strictly separated from verified market data and never included in public pages or search indexes.',
          'IPOVISTA never collects PAN, UPI PIN, OTP, or banking/broker passwords.',
        ],
      },
      {
        id: 'ai-interpretations',
        title: 'AI Research & Document Citations',
        classification: 'AI_INTERPRETATION',
        summary: 'Document-grounded explanations powered by Retrieval-Augmented Generation (RAG) and deterministic Python calculations.',
        details: [
          'When no LLM provider is configured, IPOVISTA explicitly reports AI as unavailable rather than generating fabricated answers.',
          'Financial ratios (growth, margins, P/E, D/E) are computed deterministically in Python—not guessed by a language model.',
          'Material claims from uploaded prospectuses attach document name, page number, and extracted evidence.',
        ],
      },
      {
        id: 'hypothetical',
        title: 'Hypothetical Scenario Calculations',
        classification: 'HYPOTHETICAL',
        summary: 'Interactive listing calculator outputs reflect user-selected assumptions, not predicted listing prices.',
        details: [
          'Bullish, Neutral, and Bearish presets are illustrative arithmetic scenarios only.',
          'Missing values are displayed as unavailable (—), never silently replaced with zero.',
        ],
      },
    ],
    disclaimers: [
      'IPOVISTA is an informational and research platform—not a SEBI-registered investment advisor, stock broker, exchange, or registrar.',
      'We do not guarantee real-time completeness, uninterrupted data availability, or investment outcomes.',
    ],
  };
}
