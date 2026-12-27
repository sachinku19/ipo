import type { Request, Response } from 'express';
import type { IpoListQuery } from '@ipovista/validation';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { getIpoBySlug, getIpoFilterMetadata, listIpos } from './ipo.service.js';

export async function handleListIpos(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as IpoListQuery;
  const result = await listIpos(query);
  sendSuccess(res, result.items, 200, {
    requestId: req.requestId,
    pagination: result.pagination,
    tabCounts: result.tabCounts,
    includesDevelopmentFixtures: result.includesDevelopmentFixtures,
    dataStatus: result.dataStatus,
    notice: result.notice,
  });
}

export function createStatusListHandler(status: IpoListQuery['status']) {
  return async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as IpoListQuery;
    const result = await listIpos({ ...query, status });
    sendSuccess(res, result.items, 200, {
      requestId: req.requestId,
      pagination: result.pagination,
      tabCounts: result.tabCounts,
      includesDevelopmentFixtures: result.includesDevelopmentFixtures,
      dataStatus: result.dataStatus,
      notice: result.notice,
    });
  };
}

export async function handleRecentIpos(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as IpoListQuery;
  const result = await listIpos({ ...query, sortBy: 'openDate', sortOrder: 'desc', limit: Math.min(query.limit, 10) });
  sendSuccess(res, result.items, 200, {
    requestId: req.requestId,
    pagination: result.pagination,
    includesDevelopmentFixtures: result.includesDevelopmentFixtures,
    dataStatus: result.dataStatus,
    notice: result.notice,
  });
}

export async function handleGetFilterOptions(req: Request, res: Response): Promise<void> {
  const filters = await getIpoFilterMetadata();
  sendSuccess(res, filters, 200, {
    requestId: req.requestId,
    includesDevelopmentFixtures: filters.includesDevelopmentFixtures,
    dataStatus: filters.totalRecords > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
  });
}

export async function handleGetIpoBySlug(req: Request, res: Response): Promise<void> {
  const slug = String(req.params.slug);
  const record = await getIpoBySlug(slug);
  if (!record) {
    throw HttpErrors.notFound(`IPO "${slug}" was not found.`);
  }
  sendSuccess(res, record, 200, {
    requestId: req.requestId,
    includesDevelopmentFixtures: record.isDevelopmentFixture,
    dataStatus: 'AVAILABLE',
    notice: record.isDevelopmentFixture
      ? 'Development research fixture — figures are reported and not independently verified.'
      : undefined,
  });
}
