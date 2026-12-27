import type { IpoFilterOptions, IpoRecord, IpoStatus, IpoTabCounts } from '@ipovista/shared-types';
import type { IpoListQuery } from '@ipovista/validation';

const STATUS_PRIORITY: Record<IpoStatus, number> = {
  OPEN: 5,
  UPCOMING: 4,
  CLOSED: 3,
  ALLOTTED: 2,
  LISTED: 1,
  ANNOUNCED: 1,
  WITHDRAWN: 0,
};

export function computeTabCounts(records: IpoRecord[]): IpoTabCounts {
  return {
    all: records.length,
    upcoming: records.filter((r) => r.status === 'UPCOMING' || r.status === 'ANNOUNCED').length,
    open: records.filter((r) => r.status === 'OPEN').length,
    closed: records.filter((r) => r.status === 'CLOSED' || r.status === 'ALLOTTED').length,
    listed: records.filter((r) => r.status === 'LISTED').length,
  };
}

export function computeFilterOptions(
  records: IpoRecord[],
  includesDevelopmentFixtures: boolean
): IpoFilterOptions {
  const prices: number[] = [];
  const sizes: number[] = [];

  for (const r of records) {
    if (r.priceBand?.low !== null && r.priceBand?.low !== undefined) prices.push(r.priceBand.low);
    if (r.priceBand?.high !== null && r.priceBand?.high !== undefined) prices.push(r.priceBand.high);
    if (r.issueSize !== null && r.issueSize !== undefined) sizes.push(r.issueSize);
  }

  return {
    categories: ['MAINBOARD', 'SME'],
    statuses: ['UPCOMING', 'OPEN', 'CLOSED', 'ALLOTTED', 'LISTED'],
    exchanges: ['NSE_BSE', 'NSE', 'BSE'],
    priceRange: {
      min: prices.length > 0 ? Math.min(...prices) : null,
      max: prices.length > 0 ? Math.max(...prices) : null,
    },
    issueSizeRange: {
      min: sizes.length > 0 ? Math.min(...sizes) : null,
      max: sizes.length > 0 ? Math.max(...sizes) : null,
    },
    totalRecords: records.length,
    includesDevelopmentFixtures,
  };
}

export function applyIpoFilters(records: IpoRecord[], query: IpoListQuery): IpoRecord[] {
  const needle = query.search?.trim().toLowerCase() ?? '';

  return records.filter((r) => {
    if (query.category && r.category !== query.category) return false;
    if (query.exchange && r.exchange !== query.exchange) return false;
    if (query.status) {
      if (query.status === 'CLOSED') {
        if (r.status !== 'CLOSED' && r.status !== 'ALLOTTED') return false;
      } else if (query.status === 'UPCOMING') {
        if (r.status !== 'UPCOMING' && r.status !== 'ANNOUNCED') return false;
      } else if (r.status !== query.status) {
        return false;
      }
    }

    if (needle) {
      const haystack = [r.name, r.companyName, r.symbol ?? '', r.exchange, r.slug, r.category]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(needle)) return false;
    }

    if (query.minPrice !== undefined) {
      const comparePrice = r.priceBand?.high ?? r.priceBand?.low ?? null;
      if (comparePrice === null || comparePrice < query.minPrice) return false;
    }
    if (query.maxPrice !== undefined) {
      const comparePrice = r.priceBand?.low ?? r.priceBand?.high ?? null;
      if (comparePrice === null || comparePrice > query.maxPrice) return false;
    }

    if (query.minIssueSize !== undefined) {
      if (r.issueSize === null || r.issueSize < query.minIssueSize) return false;
    }
    if (query.maxIssueSize !== undefined) {
      if (r.issueSize === null || r.issueSize > query.maxIssueSize) return false;
    }

    if (query.listingDateFrom) {
      if (!r.listingDate || r.listingDate < query.listingDateFrom) return false;
    }
    if (query.listingDateTo) {
      if (!r.listingDate || r.listingDate > query.listingDateTo) return false;
    }

    return true;
  });
}

function compareNullableStrings(a: string | null, b: string | null, dir: number): number {
  if (a === b) return 0;
  if (a === null) return 1; // Always push nulls to the end
  if (b === null) return -1;
  return a.localeCompare(b) * dir;
}

function compareNullableNumbers(a: number | null, b: number | null, dir: number): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return (a - b) * dir;
}

export function sortIpos(
  records: IpoRecord[],
  sortBy: IpoListQuery['sortBy'],
  sortOrder: IpoListQuery['sortOrder']
): IpoRecord[] {
  const dir = sortOrder === 'asc' ? 1 : -1;
  return [...records].sort((a, b) => {
    let cmp = 0;
    switch (sortBy) {
      case 'closeDate':
        cmp = compareNullableStrings(a.closeDate, b.closeDate, dir);
        break;
      case 'listingDate':
        cmp = compareNullableStrings(a.listingDate, b.listingDate, dir);
        break;
      case 'issueSize':
        cmp = compareNullableNumbers(a.issueSize, b.issueSize, dir);
        break;
      case 'companyName':
        cmp = a.companyName.localeCompare(b.companyName) * dir;
        break;
      case 'openDate':
      default:
        cmp = compareNullableStrings(a.openDate, b.openDate, dir);
        break;
    }
    if (cmp !== 0) return cmp;
    // Deterministic tie-breaker
    return a.slug.localeCompare(b.slug);
  });
}

/**
 * Documented Featured IPO Ranking Rule:
 * 1. Verified official records over unverified development fixtures
 * 2. Status priority: OPEN > UPCOMING > CLOSED > ALLOTTED > LISTED
 * 3. Metadata completeness score (priceBand, issueSize, openDate, closeDate, listingDate, subscription)
 * 4. Most recent lastUpdated timestamp
 */
export function selectFeaturedIpo(records: IpoRecord[]): IpoRecord | null {
  if (records.length === 0) return null;

  const completeness = (r: IpoRecord) =>
    [
      r.priceBand?.high !== null && r.priceBand?.high !== undefined,
      r.issueSize !== null,
      r.openDate !== null,
      r.closeDate !== null,
      r.listingDate !== null,
      r.subscriptionSummary?.total !== null && r.subscriptionSummary?.total !== undefined,
    ].filter(Boolean).length;

  const sorted = [...records].sort((a, b) => {
    if (a.isDevelopmentFixture !== b.isDevelopmentFixture) {
      return a.isDevelopmentFixture ? 1 : -1;
    }
    const statusDiff = STATUS_PRIORITY[b.status] - STATUS_PRIORITY[a.status];
    if (statusDiff !== 0) return statusDiff;
    const compDiff = completeness(b) - completeness(a);
    if (compDiff !== 0) return compDiff;
    return b.lastUpdated.localeCompare(a.lastUpdated);
  });

  return sorted[0] ?? null;
}

export function deduplicateIpos(records: IpoRecord[]): IpoRecord[] {
  const bySlug = new Map<string, IpoRecord>();
  for (const record of records) {
    const existing = bySlug.get(record.slug);
    if (!existing) {
      bySlug.set(record.slug, record);
      continue;
    }
    // Prefer official/verified records over development fixtures, then newer lastUpdated.
    if (existing.isDevelopmentFixture && !record.isDevelopmentFixture) {
      bySlug.set(record.slug, record);
    } else if (
      existing.isDevelopmentFixture === record.isDevelopmentFixture &&
      record.lastUpdated > existing.lastUpdated
    ) {
      bySlug.set(record.slug, record);
    }
  }
  return Array.from(bySlug.values());
}
