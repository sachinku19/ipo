import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyMarketRegime,
  computeCorrelationMatrix,
  computeFactorMatrix,
  computePortfolioLab,
  computeStockMetrics,
  pearsonCorrelation,
  runMonteCarloBootstrap,
  type PriceBar,
} from '../src/modules/stock-intelligence/quantEngine.js';

function makeSeries(startPrice: number, dailyReturns: number[]): PriceBar[] {
  const out: PriceBar[] = [];
  let px = startPrice;
  const base = new Date('2026-01-01T00:00:00Z');
  for (let i = 0; i <= dailyReturns.length; i += 1) {
    if (i > 0) px *= 1 + dailyReturns[i - 1];
    const d = new Date(base);
    d.setUTCDate(base.getUTCDate() + i);
    out.push({
      date: d.toISOString().slice(0, 10),
      close: Math.round(px * 100) / 100,
      open: Math.round(px * 99.5) / 100,
      high: Math.round(px * 101) / 100,
      low: Math.round(px * 99) / 100,
      volume: 100000,
    });
  }
  return out;
}

describe('Quantitative Financial Research Engine', () => {
  it('returns null metrics when history is insufficient (never fabricates zeros)', () => {
    const short = makeSeries(100, [0.01, -0.005, 0.02]);
    const m = computeStockMetrics({
      symbol: 'SHORT',
      name: 'Short Series',
      exchange: 'NSE',
      sourceProvider: 'yahoo',
      isRealtime: false,
      bars: short,
      benchmarkBars: short,
      expectedMaxBars: 30,
    });
    assert.equal(m.totalReturnPct, null);
    assert.equal(m.sharpeRatio, null);
    assert.equal(m.beta, null);
    assert.equal(m.rsi14, null);
  });

  it('computes positive total return, CAGR, Sharpe, Beta=1 and correlation=1 for identical series', () => {
    const rets = Array.from({ length: 60 }, (_, i) => (i % 3 === 0 ? -0.004 : 0.008));
    const bars = makeSeries(100, rets);
    const m = computeStockMetrics({
      symbol: 'IDENT',
      name: 'Identical Stock',
      exchange: 'NSE',
      sourceProvider: 'upstox',
      isRealtime: true,
      bars,
      benchmarkBars: bars,
      expectedMaxBars: 61,
    });
    assert.ok(m.totalReturnPct !== null && m.totalReturnPct > 10);
    assert.equal(m.beta, 1);
    assert.equal(m.correlationToBenchmark, 1);
    assert.ok(m.sharpeRatio !== null && m.sharpeRatio > 0);
    assert.ok(m.maxDrawdownPct !== null && m.maxDrawdownPct <= 0);
    assert.ok(m.rsi14 !== null && m.rsi14 >= 0 && m.rsi14 <= 100);
  });

  it('detects high correlation pairs accurately', () => {
    const rets = Array.from({ length: 40 }, (_, i) => Math.sin(i * 0.7) * 0.015);
    const negRets = rets.map((r) => -r);
    const a = makeSeries(100, rets);
    const b = makeSeries(200, rets);
    const c = makeSeries(150, negRets);

    const corrAB = pearsonCorrelation(rets, rets);
    assert.ok(corrAB !== null && corrAB > 0.99);

    const res = computeCorrelationMatrix([
      { symbol: 'A', bars: a },
      { symbol: 'B', bars: b },
      { symbol: 'C', bars: c },
    ]);
    assert.equal(res.matrix[0][1], 1);
    assert.equal(res.matrix[0][2], -1);
    assert.ok(res.highRiskPairs.length >= 2);
  });

  it('ranks multi-factor matrix cleanly across a basket', () => {
    const upBars = makeSeries(100, Array.from({ length: 40 }, (_, i) => (i % 5 === 0 ? -0.002 : 0.012)));
    const dnBars = makeSeries(100, Array.from({ length: 40 }, (_, i) => (i % 5 === 0 ? 0.002 : -0.009)));
    const bench = makeSeries(100, Array.from({ length: 40 }, () => 0.002));
    const mUp = computeStockMetrics({ symbol: 'UP', name: 'Up', exchange: 'NSE', sourceProvider: 'upstox', isRealtime: true, bars: upBars, benchmarkBars: bench, expectedMaxBars: 41 });
    const mDn = computeStockMetrics({ symbol: 'DN', name: 'Dn', exchange: 'NSE', sourceProvider: 'upstox', isRealtime: true, bars: dnBars, benchmarkBars: bench, expectedMaxBars: 41 });
    const factors = computeFactorMatrix([mUp, mDn]);
    assert.ok((factors[0].composite ?? 0) > (factors[1].composite ?? 0));
  });

  it('classifies market regimes and runs reproducible Monte Carlo bootstrap', () => {
    const bull = makeSeries(100, Array.from({ length: 40 }, () => 0.004));
    assert.equal(classifyMarketRegime(bull).label, 'LOW_VOL_BULL');

    const rets = Array.from({ length: 40 }, (_, i) => (i % 2 === 0 ? 0.01 : -0.005));
    const mc1 = runMonteCarloBootstrap(rets, 63, 500);
    const mc2 = runMonteCarloBootstrap(rets, 63, 500);
    assert.deepEqual(mc1, mc2);
    assert.ok(mc1 !== null && mc1.p10Pct <= mc1.p50Pct && mc1.p50Pct <= mc1.p90Pct);

    const lab = computePortfolioLab([
      { symbol: 'A', bars: bull, volatilityPct: 12, beta: 0.9 },
      { symbol: 'B', bars: bull, volatilityPct: 24, beta: 1.4 },
    ]);
    assert.equal(lab.portfolios.length, 2);
    assert.equal(lab.stressTests.length, 4);
  });
});
