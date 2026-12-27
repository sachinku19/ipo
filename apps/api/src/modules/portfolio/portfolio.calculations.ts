import type { PortfolioEntryRecord, PortfolioPerformanceSummary } from '@ipovista/shared-types';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Deterministic portfolio calculations:
 * - Investment Value = Allotted Qty * Issue Price
 * - Current Value    = Allotted Qty * Current Market Price (null if unavailable; NEVER substitutes GMP)
 * - Unrealized P/L   = Current Value - Investment Value (only if not exited and current price exists)
 * - Realized P/L     = (Exit Price * Allotted Qty) - Investment Value - Charges
 */
export function computePortfolioMetrics(params: {
  allottedQuantity: number;
  issuePrice: number;
  currentPrice: number | null;
  exitPrice: number | null;
  charges: number;
}) {
  const investmentValue = round2(params.allottedQuantity * params.issuePrice);

  let realizedPnl: number | null = null;
  if (params.exitPrice !== null && params.exitPrice > 0) {
    const saleProceeds = params.allottedQuantity * params.exitPrice;
    realizedPnl = round2(saleProceeds - investmentValue - params.charges);
  }

  let unrealizedPnl: number | null = null;
  if (realizedPnl === null && params.currentPrice !== null && params.currentPrice > 0) {
    const currentValue = params.allottedQuantity * params.currentPrice;
    unrealizedPnl = round2(currentValue - investmentValue);
  }

  return { investmentValue, unrealizedPnl, realizedPnl };
}

export function summarizePortfolio(entries: PortfolioEntryRecord[]): PortfolioPerformanceSummary {
  const totalInvestmentValue = round2(entries.reduce((s, e) => s + e.investmentValue, 0));
  const totalAllottedShares = entries.reduce((s, e) => s + e.allottedQuantity, 0);
  const totalRealizedPnl = round2(entries.reduce((s, e) => s + (e.realizedPnl ?? 0), 0));

  const openWithPrice = entries.filter((e) => e.realizedPnl === null && e.currentPrice !== null);
  const totalCurrentValue =
    openWithPrice.length > 0
      ? round2(openWithPrice.reduce((s, e) => s + e.allottedQuantity * (e.currentPrice ?? 0), 0))
      : null;
  const totalUnrealizedPnl =
    openWithPrice.length > 0
      ? round2(openWithPrice.reduce((s, e) => s + (e.unrealizedPnl ?? 0), 0))
      : null;

  return {
    totalEntries: entries.length,
    totalAllottedShares,
    totalInvestmentValue,
    totalCurrentValue,
    totalUnrealizedPnl,
    totalRealizedPnl,
    entriesWithLivePrice: openWithPrice.length,
    entriesExited: entries.filter((e) => e.realizedPnl !== null).length,
  };
}
