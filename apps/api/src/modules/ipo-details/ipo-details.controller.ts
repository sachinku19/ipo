import type { Request, Response } from 'express';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { getIpoBySlug } from '../ipo/ipo.service.js';
import {
  computeIssueStructure,
  getCompanyProfile,
  getDerivedAnalytics,
  getDocuments,
  getFinancialStatements,
  getIssueObjectives,
  getPeerComparisons,
  getRiskDisclosures,
  getShareholding,
  getValuationAnalysis,
} from './ipo-details.service.js';

async function requireIpo(slug: string) {
  const ipo = await getIpoBySlug(slug);
  if (!ipo) throw HttpErrors.notFound(`IPO "${slug}" was not found.`);
  return ipo;
}

export async function handleGetProfile(req: Request, res: Response): Promise<void> {
  const ipo = await requireIpo(String(req.params.slug));
  const profile = getCompanyProfile(ipo);
  sendSuccess(res, profile, 200, {
    requestId: req.requestId,
    dataStatus: profile ? 'AVAILABLE' : 'UNAVAILABLE',
    includesDevelopmentFixtures: ipo.isDevelopmentFixture,
  });
}

export async function handleGetIssueStructure(req: Request, res: Response): Promise<void> {
  const ipo = await requireIpo(String(req.params.slug));
  const summary = computeIssueStructure(ipo);
  sendSuccess(res, summary, 200, {
    requestId: req.requestId,
    dataStatus: summary.totalIssueSize !== null ? 'AVAILABLE' : 'UNAVAILABLE',
    includesDevelopmentFixtures: ipo.isDevelopmentFixture,
  });
}

export async function handleGetFinancials(req: Request, res: Response): Promise<void> {
  const ipo = await requireIpo(String(req.params.slug));
  const statements = getFinancialStatements(ipo);
  const analytics = await getDerivedAnalytics(ipo, statements);
  sendSuccess(
    res,
    { statements, analytics },
    200,
    {
      requestId: req.requestId,
      dataStatus: statements.length > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
      includesDevelopmentFixtures: ipo.isDevelopmentFixture,
    }
  );
}

export async function handleGetValuation(req: Request, res: Response): Promise<void> {
  const ipo = await requireIpo(String(req.params.slug));
  const statements = getFinancialStatements(ipo);
  const customPrice = req.query.price ? Number(req.query.price) : undefined;
  const valuation = getValuationAnalysis(ipo, statements, customPrice);
  sendSuccess(res, valuation, 200, {
    requestId: req.requestId,
    dataStatus: valuation.eps !== null ? 'AVAILABLE' : 'UNAVAILABLE',
    includesDevelopmentFixtures: ipo.isDevelopmentFixture,
  });
}

export async function handleGetPeers(req: Request, res: Response): Promise<void> {
  const ipo = await requireIpo(String(req.params.slug));
  const peers = getPeerComparisons(ipo);
  sendSuccess(res, peers, 200, {
    requestId: req.requestId,
    dataStatus: peers.length > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
    notice: peers.length === 0 ? 'No verified peer comparison records loaded.' : undefined,
  });
}

export async function handleGetShareholding(req: Request, res: Response): Promise<void> {
  const ipo = await requireIpo(String(req.params.slug));
  const shareholding = getShareholding(ipo);
  sendSuccess(res, shareholding, 200, {
    requestId: req.requestId,
    dataStatus: shareholding?.preIpoPromoterPct !== null && shareholding ? 'AVAILABLE' : 'UNAVAILABLE',
    includesDevelopmentFixtures: ipo.isDevelopmentFixture,
  });
}

export async function handleGetObjectives(req: Request, res: Response): Promise<void> {
  const ipo = await requireIpo(String(req.params.slug));
  const objectives = getIssueObjectives(ipo);
  sendSuccess(res, objectives, 200, {
    requestId: req.requestId,
    dataStatus: objectives.length > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
    notice: objectives.length === 0 ? 'Use-of-proceeds disclosures not yet loaded from RHP.' : undefined,
  });
}

export async function handleGetRisks(req: Request, res: Response): Promise<void> {
  const ipo = await requireIpo(String(req.params.slug));
  const category = req.query.category ? String(req.query.category) : undefined;
  const all = getRiskDisclosures(ipo, category);
  const page = Number(req.query.page ?? 1) || 1;
  const limit = Number(req.query.limit ?? 20) || 20;
  const start = (page - 1) * limit;
  const paged = all.slice(start, start + limit);

  sendSuccess(res, paged, 200, {
    requestId: req.requestId,
    pagination: {
      page,
      limit,
      total: all.length,
      totalPages: all.length === 0 ? 0 : Math.ceil(all.length / limit),
    },
    dataStatus: all.length > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
    notice: all.length === 0 ? 'Risk disclosures require verified DRHP/RHP extraction.' : undefined,
  });
}

export async function handleGetDocuments(req: Request, res: Response): Promise<void> {
  const ipo = await requireIpo(String(req.params.slug));
  const documents = getDocuments(ipo);
  sendSuccess(res, documents, 200, {
    requestId: req.requestId,
    dataStatus: documents.length > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
    includesDevelopmentFixtures: ipo.isDevelopmentFixture,
  });
}
