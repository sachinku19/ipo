import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeListingScenarioLocal,
  evaluateSentimentQuadrant,
} from '../src/services/stage4Service.js';

describe('Stage 4 frontend scenario & sentiment helpers', () => {
  it('computes instant listing scenarios accurately and guards invalid inputs', () => {
    const bull = computeListingScenarioLocal(539, 27, 2, 20);
    assert.equal(bull?.investmentAmount, 29106);
    assert.equal(bull?.assumedListingPrice, 646.8);
    assert.equal(bull?.profitOrLoss, 5821.2);
    assert.equal(bull?.returnPct, 20);

    assert.equal(computeListingScenarioLocal(0, 27, 1, 10), null);
    assert.equal(computeListingScenarioLocal(539, 0, 1, 10), null);
  });

  it('classifies all sentiment matrix quadrants without probabilities', () => {
    assert.equal(evaluateSentimentQuadrant(20, 30).quadrant, 'HIGH_GMP_HIGH_SUB');
    assert.equal(evaluateSentimentQuadrant(20, 3).quadrant, 'HIGH_GMP_LOW_SUB');
    assert.equal(evaluateSentimentQuadrant(5, 30).quadrant, 'LOW_GMP_HIGH_SUB');
    assert.equal(evaluateSentimentQuadrant(5, 3).quadrant, 'LOW_GMP_LOW_SUB');
    assert.equal(evaluateSentimentQuadrant(null, 30).quadrant, 'INSUFFICIENT_DATA');
  });
});
