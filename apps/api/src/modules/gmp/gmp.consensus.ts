import type { ConfidenceStatus } from '@ipovista/shared-types';

export type GmpObservationSourceType =
  | 'unofficial-tracker'
  | 'authorized-api'
  | 'user-submitted'
  | 'none';

export interface RawGmpObservationInput {
  id: string;
  ipoId: string;
  ipoSlug: string;
  companyName: string;
  category: 'MAINBOARD' | 'SME';
  value: number | null;
  sourceName: string;
  sourceUrl?: string | null;
  sourceType: GmpObservationSourceType;
  observedAt: string;
  fetchedAt: string;
  verificationStatus: 'VERIFIED' | 'PENDING_REVIEW' | 'UNVERIFIED';
  reportingNotes?: string | null;
}

export interface ScoredGmpObservation extends RawGmpObservationInput {
  value: number;
  ageHours: number;
  isStale: boolean;
  isSuperseded: boolean;
  isOutlier: boolean;
  rawWeight: number;
  weightPct: number;
  deviationFromMedian: number;
  excludeReason: 'SUPERSEDED' | 'STALE' | 'OUTLIER' | null;
}

export interface GmpConsensusSummary {
  ipoId: string;
  slug: string;
  companyName: string;
  category: 'MAINBOARD' | 'SME';
  upperPriceBand: number | null;
  lotSize: number | null;
  weightedAverage: number | null;
  simpleAverage: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  stdDev: number | null;
  spreadInr: number | null;
  spreadPct: number | null;
  consensusPctOfBand: number | null;
  impliedListingPrice: number | null;
  impliedLotEstimate: number | null;
  totalObservations: number;
  uniqueSourcesCount: number;
  includedSourcesCount: number;
  outlierCount: number;
  staleCount: number;
  confidence: ConfidenceStatus;
  latestObservedAt: string | null;
  algorithm: {
    name: string;
    halfLifeHours: number;
    maxAgeHours: number;
    outlierMethod: 'IQR_TUKEY_1.5' | 'MAD_3.0' | 'NONE';
  };
  sources: ScoredGmpObservation[];
}

export interface ConsensusOptions {
  nowMs?: number;
  halfLifeHours?: number;
  maxAgeHours?: number;
  upperPriceBand?: number | null;
  lotSize?: number | null;
}

const DEFAULT_HALF_LIFE_HOURS = 24;
const DEFAULT_MAX_AGE_HOURS = 72;

const SOURCE_RELIABILITY_FACTOR: Record<GmpObservationSourceType, number> = {
  'authorized-api': 1.25,
  'unofficial-tracker': 1.0,
  'user-submitted': 0.6,
  none: 0.5,
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lower = Math.floor(idx);
  const upper = Math.ceil(idx);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (idx - lower);
}

function computeMedian(sorted: number[]): number {
  return percentile(sorted, 0.5);
}

function normalizeSourceKey(sourceName: string): string {
  return sourceName.trim().toLowerCase().replace(/\s+/g, ' ');
}

function computeConfidence(params: {
  includedCount: number;
  medianAbs: number;
  stdDev: number | null;
  newestAgeHours: number;
  outlierRatio: number;
}): ConfidenceStatus {
  const { includedCount, medianAbs, stdDev, newestAgeHours, outlierRatio } = params;
  if (includedCount === 0) return 'UNVERIFIED';

  const cv =
    stdDev !== null && medianAbs > 0 ? stdDev / medianAbs : stdDev === 0 ? 0 : 0.5;

  if (includedCount >= 4 && newestAgeHours <= 24 && cv <= 0.2 && outlierRatio <= 0.3) {
    return 'HIGH';
  }
  if (includedCount >= 2 && newestAgeHours <= 48 && cv <= 0.4) {
    return 'MEDIUM';
  }
  return 'LOW';
}

/**
 * Pure, deterministic multi-source consensus aggregator for timestamped observations.
 *
 * Pipeline:
 *  1. Filter numeric finite entries and compute exact age in hours.
 *  2. Deduplicate per source (keep newest observation per normalized sourceName).
 *  3. Flag stale entries older than maxAgeHours.
 *  4. Detect outliers using Tukey IQR (1.5×IQR for n >= 4) or MAD (3×MAD for n = 3).
 *  5. Compute exponential time-decay weights (24h half-life) × source reliability factor.
 *  6. Emit weighted mean, simple mean, median, min/max, stdDev, spread, confidence, and
 *     EVERY individual observation transparently attached (nothing silently dropped).
 */
export function computeGmpConsensus(
  rawEntries: RawGmpObservationInput[],
  options: ConsensusOptions = {}
): GmpConsensusSummary | null {
  const numericEntries = rawEntries.filter(
    (e): e is RawGmpObservationInput & { value: number } =>
      typeof e.value === 'number' && Number.isFinite(e.value)
  );
  if (numericEntries.length === 0) return null;

  const nowMs = options.nowMs ?? Date.now();
  const halfLifeHours = options.halfLifeHours ?? DEFAULT_HALF_LIFE_HOURS;
  const maxAgeHours = options.maxAgeHours ?? DEFAULT_MAX_AGE_HOURS;
  const upperPriceBand = options.upperPriceBand ?? null;
  const lotSize = options.lotSize ?? null;

  // Sort newest first
  const sortedByTime = [...numericEntries].sort(
    (a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt)
  );
  const newestMeta = sortedByTime[0];

  // Step 2: Deduplicate per source (latest per normalized source name wins)
  const seenSources = new Set<string>();
  const staged = sortedByTime.map((entry) => {
    const obsMs = Date.parse(entry.observedAt);
    const ageHours = Number.isFinite(obsMs)
      ? Math.max(0, (nowMs - obsMs) / 3_600_000)
      : maxAgeHours + 1;
    const key = normalizeSourceKey(entry.sourceName);
    const isSuperseded = seenSources.has(key);
    seenSources.add(key);
    const isStale = !isSuperseded && ageHours > maxAgeHours;
    return { entry, ageHours, isSuperseded, isStale };
  });

  // Candidate pool = latest per source & fresh
  const candidates = staged.filter((s) => !s.isSuperseded && !s.isStale);
  const candidateValuesSorted = candidates.map((c) => c.entry.value).sort((a, b) => a - b);
  const provisionalMedian =
    candidateValuesSorted.length > 0 ? computeMedian(candidateValuesSorted) : 0;

  // Step 4: Outlier fence
  let outlierMethod: GmpConsensusSummary['algorithm']['outlierMethod'] = 'NONE';
  let lowerFence = -Infinity;
  let upperFence = Infinity;

  if (candidateValuesSorted.length >= 4) {
    outlierMethod = 'IQR_TUKEY_1.5';
    const q1 = percentile(candidateValuesSorted, 0.25);
    const q3 = percentile(candidateValuesSorted, 0.75);
    const iqr = q3 - q1;
    const pad = iqr > 0 ? 1.5 * iqr : Math.max(1, Math.abs(provisionalMedian) * 0.25);
    lowerFence = q1 - pad;
    upperFence = q3 + pad;
  } else if (candidateValuesSorted.length === 3) {
    outlierMethod = 'MAD_3.0';
    const absDevs = candidateValuesSorted
      .map((v) => Math.abs(v - provisionalMedian))
      .sort((a, b) => a - b);
    const mad = computeMedian(absDevs);
    // Scaled MAD (1.4826 * MAD) × 3 when dispersion exists
    if (mad > 0) {
      const bound = 3 * 1.4826 * mad;
      lowerFence = provisionalMedian - bound;
      upperFence = provisionalMedian + bound;
    }
  }

  const lambda = Math.LN2 / halfLifeHours;

  const scoredPreliminary = staged.map(({ entry, ageHours, isSuperseded, isStale }) => {
    const isOutlier =
      !isSuperseded &&
      !isStale &&
      outlierMethod !== 'NONE' &&
      (entry.value < lowerFence || entry.value > upperFence);

    const excludeReason: ScoredGmpObservation['excludeReason'] = isSuperseded
      ? 'SUPERSEDED'
      : isStale
        ? 'STALE'
        : isOutlier
          ? 'OUTLIER'
          : null;

    let rawWeight = 0;
    if (excludeReason === null) {
      const decay = Math.exp(-lambda * ageHours);
      const sourceFactor = SOURCE_RELIABILITY_FACTOR[entry.sourceType] ?? 1.0;
      const verificationFactor = entry.verificationStatus === 'VERIFIED' ? 1.15 : 1.0;
      rawWeight = decay * sourceFactor * verificationFactor;
    }

    return {
      entry,
      ageHours: round2(ageHours),
      isSuperseded,
      isStale,
      isOutlier,
      excludeReason,
      rawWeight,
    };
  });

  const included = scoredPreliminary.filter((s) => s.excludeReason === null);
  const totalWeight = included.reduce((sum, s) => sum + s.rawWeight, 0);

  const includedValues = included.map((s) => s.entry.value).sort((a, b) => a - b);
  const finalMedian = includedValues.length > 0 ? round2(computeMedian(includedValues)) : null;

  const weightedAverage =
    included.length > 0 && totalWeight > 0
      ? round2(
          included.reduce((sum, s) => sum + s.entry.value * s.rawWeight, 0) / totalWeight
        )
      : null;

  const simpleAverage =
    included.length > 0
      ? round2(includedValues.reduce((sum, v) => sum + v, 0) / includedValues.length)
      : null;

  const minVal = includedValues.length > 0 ? round2(includedValues[0]) : null;
  const maxVal =
    includedValues.length > 0 ? round2(includedValues[includedValues.length - 1]) : null;

  const stdDev =
    includedValues.length >= 2 && simpleAverage !== null
      ? round2(
          Math.sqrt(
            includedValues.reduce((sum, v) => sum + (v - simpleAverage) ** 2, 0) /
              includedValues.length
          )
        )
      : includedValues.length === 1
        ? 0
        : null;

  const spreadInr =
    minVal !== null && maxVal !== null ? round2(maxVal - minVal) : null;

  const spreadPct =
    spreadInr !== null && finalMedian !== null && Math.abs(finalMedian) > 0
      ? round2((spreadInr / Math.abs(finalMedian)) * 100)
      : null;

  const referenceMedian = finalMedian ?? provisionalMedian;

  const sources: ScoredGmpObservation[] = scoredPreliminary.map((s) => ({
    ...s.entry,
    value: round2(s.entry.value),
    ageHours: s.ageHours,
    isStale: s.isStale,
    isSuperseded: s.isSuperseded,
    isOutlier: s.isOutlier,
    rawWeight: round2(s.rawWeight * 1000) / 1000,
    weightPct:
      totalWeight > 0 && s.rawWeight > 0 ? round2((s.rawWeight / totalWeight) * 100) : 0,
    deviationFromMedian: round2(s.entry.value - referenceMedian),
    excludeReason: s.excludeReason,
  }));

  const outlierCount = scoredPreliminary.filter((s) => s.isOutlier).length;
  const staleCount = scoredPreliminary.filter((s) => s.isStale).length;
  const newestIncludedAge =
    included.length > 0 ? Math.min(...included.map((s) => s.ageHours)) : Infinity;

  const confidence = computeConfidence({
    includedCount: included.length,
    medianAbs: Math.abs(finalMedian ?? 0),
    stdDev,
    newestAgeHours: newestIncludedAge,
    outlierRatio: candidates.length > 0 ? outlierCount / candidates.length : 0,
  });

  const consensusPctOfBand =
    weightedAverage !== null && upperPriceBand !== null && upperPriceBand > 0
      ? round2((weightedAverage / upperPriceBand) * 100)
      : null;

  const impliedListingPrice =
    weightedAverage !== null && upperPriceBand !== null
      ? round2(upperPriceBand + weightedAverage)
      : null;

  const impliedLotEstimate =
    weightedAverage !== null && lotSize !== null && lotSize > 0
      ? round2(weightedAverage * lotSize)
      : null;

  return {
    ipoId: newestMeta.ipoId,
    slug: newestMeta.ipoSlug,
    companyName: newestMeta.companyName,
    category: newestMeta.category,
    upperPriceBand,
    lotSize,
    weightedAverage,
    simpleAverage,
    median: finalMedian,
    min: minVal,
    max: maxVal,
    stdDev,
    spreadInr,
    spreadPct,
    consensusPctOfBand,
    impliedListingPrice,
    impliedLotEstimate,
    totalObservations: numericEntries.length,
    uniqueSourcesCount: seenSources.size,
    includedSourcesCount: included.length,
    outlierCount,
    staleCount,
    confidence,
    latestObservedAt: newestMeta.observedAt,
    algorithm: {
      name: 'recency-weighted-iqr-consensus-v1',
      halfLifeHours,
      maxAgeHours,
      outlierMethod,
    },
    sources,
  };
}
