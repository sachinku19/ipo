import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  companyInitials,
  formatCrore,
  formatDateShort,
  formatLotSize,
  formatPriceBand,
  formatSubscription,
  freshnessLabel,
} from '../src/lib/format.js';
import { buildIpoQueryString } from '../src/services/ipoService.js';

describe('Frontend formatting & missing-data safety', () => {
  it('renders em-dash instead of zero for unavailable numbers', () => {
    assert.equal(formatCrore(null), '—');
    assert.equal(formatCrore(undefined), '—');
    assert.equal(formatLotSize(null), '—');
    assert.equal(formatSubscription(null), '—');
    assert.equal(formatPriceBand(null), '—');
    assert.equal(formatPriceBand({ low: null, high: null, currency: 'INR' }), '—');
  });

  it('formats valid Indian IPO values accurately', () => {
    assert.equal(formatCrore(1100), '₹1,100 Cr');
    assert.equal(formatLotSize(27), '27 sh.');
    assert.equal(formatSubscription(108.72), '108.72x');
    assert.equal(formatPriceBand({ low: 512, high: 539, currency: 'INR' }), '₹512–₹539');
    assert.equal(formatDateShort('2026-12-22'), '22 Dec 2026');
    assert.equal(formatDateShort(null), 'TBA');
  });

  it('maps freshness labels without fake LIVE badges', () => {
    assert.equal(freshnessLabel('VERIFIED_OFFICIAL').label, 'Verified official data');
    assert.equal(freshnessLabel('UNVERIFIED_OBSERVATION').label, 'Unverified observation');
    assert.equal(freshnessLabel('UNAVAILABLE').label, 'Data unavailable');
    assert.ok(!freshnessLabel('VERIFIED_OFFICIAL').label.toUpperCase().includes('LIVE'));
  });

  it('builds clean query strings omitting ALL and empty params', () => {
    const qs = buildIpoQueryString({
      status: 'OPEN',
      category: 'ALL',
      search: 'anjali',
      minPrice: '',
      page: 2,
    });
    assert.equal(qs, 'status=OPEN&search=anjali&page=2');
  });

  it('computes safe company initials', () => {
    assert.equal(companyInitials('Anjali Labtech'), 'AL');
    assert.equal(companyInitials('Meridian'), 'ME');
  });
});
