import type { ListingScenarioAssumption, ListingScenarioOutcome } from '@ipovista/shared-types';
import { env } from '../../config/env.js';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export async function calculateListingScenarios(
  issuePrice: number,
  lotSize: number,
  lots: number,
  scenarios: ListingScenarioAssumption[] | Array<{ name: string; assumedReturnPct: number }>
): Promise<{
  engine: 'python-fastapi' | 'node-deterministic-fallback';
  issuePrice: number;
  lotSize: number;
  lots: number;
  totalShares: number;
  investmentAmount: number;
  scenarios: ListingScenarioOutcome[];
  disclaimer: string;
}> {
  const disclaimer =
    'Hypothetical mathematical calculations based on user-selected assumptions — NOT forecasts or listing-price predictions.';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const res = await fetch(`${env.ANALYTICS_SERVICE_URL}/api/v1/analytics/listing-scenarios`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        issue_price: issuePrice,
        lot_size: lotSize,
        lots,
        scenarios: scenarios.map((s) => ({
          name: s.name,
          assumed_return_pct: s.assumedReturnPct,
        })),
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as { success: boolean; data?: any };
      if (json.success && json.data) {
        return {
          engine: 'python-fastapi',
          issuePrice: json.data.issue_price,
          lotSize: json.data.lot_size,
          lots: json.data.lots,
          totalShares: json.data.total_shares,
          investmentAmount: json.data.investment_amount,
          scenarios: json.data.scenarios.map((s: any) => ({
            name: s.name,
            assumedReturnPct: s.assumed_return_pct,
            assumedListingPrice: s.assumed_listing_price,
            investmentAmount: s.investment_amount,
            listingValue: s.listing_value,
            profitOrLoss: s.profit_or_loss,
            returnPct: s.return_pct,
          })),
          disclaimer,
        };
      }
    }
  } catch {
    // Graceful identical deterministic fallback
  }

  const totalShares = lotSize * lots;
  const investmentAmount = round2(issuePrice * totalShares);
  const outcomes: ListingScenarioOutcome[] = scenarios.map((s) => {
    const assumedListingPrice = round2(issuePrice * (1 + s.assumedReturnPct / 100));
    const listingValue = round2(assumedListingPrice * totalShares);
    const profitOrLoss = round2(listingValue - investmentAmount);
    const returnPct = round2((profitOrLoss / investmentAmount) * 100);
    return {
      name: s.name,
      assumedReturnPct: round2(s.assumedReturnPct),
      assumedListingPrice,
      investmentAmount,
      listingValue,
      profitOrLoss,
      returnPct,
    };
  });

  return {
    engine: 'node-deterministic-fallback',
    issuePrice: round2(issuePrice),
    lotSize,
    lots,
    totalShares,
    investmentAmount,
    scenarios: outcomes,
    disclaimer,
  };
}
