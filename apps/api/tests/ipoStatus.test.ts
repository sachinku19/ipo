import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deriveIpoStatusFromDates } from '../src/modules/ipo/ipo.status.js';

describe('Automatic IPO status derivation from IST dates', () => {
  const dates = {
    openDate: '2026-12-28',
    closeDate: '2026-12-30',
    allotmentDate: '2026-12-31',
    listingDate: '2027-01-04',
  };

  it('transitions UPCOMING -> OPEN -> CLOSED -> ALLOTTED -> LISTED automatically', () => {
    assert.equal(deriveIpoStatusFromDates(dates, 'ANNOUNCED', '2026-12-27'), 'UPCOMING');
    assert.equal(deriveIpoStatusFromDates(dates, 'UPCOMING', '2026-12-28'), 'OPEN');
    assert.equal(deriveIpoStatusFromDates(dates, 'UPCOMING', '2026-12-30'), 'OPEN');
    assert.equal(deriveIpoStatusFromDates({ ...dates, allotmentDate: null }, 'OPEN', '2026-12-31'), 'CLOSED');
    assert.equal(deriveIpoStatusFromDates(dates, 'OPEN', '2026-12-31'), 'ALLOTTED');
    assert.equal(deriveIpoStatusFromDates(dates, 'ALLOTTED', '2027-01-04'), 'LISTED');
  });

  it('never overrides an explicit WITHDRAWN status', () => {
    assert.equal(deriveIpoStatusFromDates(dates, 'WITHDRAWN', '2026-12-29'), 'WITHDRAWN');
  });

  it('keeps fallback status when no dates are disclosed', () => {
    assert.equal(deriveIpoStatusFromDates({}, 'ANNOUNCED', '2026-12-28'), 'ANNOUNCED');
  });
});
