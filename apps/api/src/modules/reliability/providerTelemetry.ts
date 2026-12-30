/**
 * Passive integration telemetry recorder.
 * Never sends artificial requests to NSE/BSE/third parties — records only real calls.
 */

export type ProviderHealthState =
  | 'OPERATIONAL'
  | 'DEGRADED'
  | 'UNAVAILABLE'
  | 'STALE'
  | 'NOT_CONFIGURED';

export interface ProviderTelemetrySnapshot {
  id: string;
  name: string;
  category: string;
  configured: boolean;
  status: ProviderHealthState;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  avgResponseMs: number | null;
  successPct: number | null;
  totalCalls: number;
  consecutiveFailures: number;
  note: string;
}

interface ProviderBucket {
  id: string;
  name: string;
  category: string;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  avgResponseMs: number | null;
  successCount: number;
  failureCount: number;
  consecutiveFailures: number;
}

interface FailureHistoryPoint {
  hourLabel: string; // e.g. "2026-12-30T10:00Z"
  failures: number;
  successes: number;
}

const buckets = new Map<string, ProviderBucket>();
const historyMap = new Map<string, { failures: number; successes: number }>();

function currentHourKey(date = new Date()): string {
  return `${date.toISOString().slice(0, 13)}:00Z`;
}

function getOrCreate(id: string, name: string, category: string): ProviderBucket {
  let b = buckets.get(id);
  if (!b) {
    b = {
      id,
      name,
      category,
      lastSuccessAt: null,
      lastFailureAt: null,
      avgResponseMs: null,
      successCount: 0,
      failureCount: 0,
      consecutiveFailures: 0,
    };
    buckets.set(id, b);
  }
  return b;
}

export function recordProviderCall(params: {
  id: string;
  name: string;
  category: string;
  ok: boolean;
  durationMs: number;
}): void {
  const now = new Date().toISOString();
  const b = getOrCreate(params.id, params.name, params.category);

  // Exponential moving average for smooth latency tracking
  const dur = Math.max(0, Math.round(params.durationMs));
  b.avgResponseMs = b.avgResponseMs === null ? dur : Math.round(b.avgResponseMs * 0.7 + dur * 0.3);

  const hk = currentHourKey();
  const h = historyMap.get(hk) ?? { failures: 0, successes: 0 };

  if (params.ok) {
    b.successCount += 1;
    b.consecutiveFailures = 0;
    b.lastSuccessAt = now;
    h.successes += 1;
  } else {
    b.failureCount += 1;
    b.consecutiveFailures += 1;
    b.lastFailureAt = now;
    h.failures += 1;
  }
  historyMap.set(hk, h);
  if (historyMap.size > 48) {
    const oldest = historyMap.keys().next().value;
    if (oldest) historyMap.delete(oldest);
  }
}

export function getProviderBucket(id: string): ProviderBucket | null {
  return buckets.get(id) ?? null;
}

export function getFailureHistory(limit = 12): FailureHistoryPoint[] {
  return Array.from(historyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-limit)
    .map(([hourLabel, v]) => ({
      hourLabel,
      failures: v.failures,
      successes: v.successes,
    }));
}

export function deriveProviderState(params: {
  configured: boolean;
  bucket: ProviderBucket | null;
  staleAfterHours?: number;
  connectedOverride?: boolean;
}): ProviderHealthState {
  if (!params.configured) return 'NOT_CONFIGURED';
  if (params.connectedOverride === false) return 'UNAVAILABLE';
  if (params.connectedOverride === true && !params.bucket) return 'OPERATIONAL';

  const b = params.bucket;
  if (!b || (b.successCount === 0 && b.failureCount === 0)) {
    return params.connectedOverride ? 'OPERATIONAL' : 'STALE';
  }
  if (b.consecutiveFailures >= 3) return 'UNAVAILABLE';
  if (b.consecutiveFailures >= 1) return 'DEGRADED';

  const total = b.successCount + b.failureCount;
  const pct = (b.successCount / total) * 100;
  if (pct < 80) return 'DEGRADED';

  if (b.lastSuccessAt && params.staleAfterHours) {
    const ageHours = (Date.now() - new Date(b.lastSuccessAt).getTime()) / 3_600_000;
    if (ageHours > params.staleAfterHours) return 'STALE';
  }
  return 'OPERATIONAL';
}

export function formatTelemetrySnapshot(params: {
  id: string;
  name: string;
  category: string;
  configured: boolean;
  connectedOverride?: boolean;
  staleAfterHours?: number;
  note: string;
}): ProviderTelemetrySnapshot {
  const b = getProviderBucket(params.id);
  const total = b ? b.successCount + b.failureCount : 0;
  const successPct = total > 0 && b ? Math.round((b.successCount / total) * 1000) / 10 : null;
  const status = deriveProviderState({
    configured: params.configured,
    bucket: b,
    staleAfterHours: params.staleAfterHours,
    connectedOverride: params.connectedOverride,
  });

  return {
    id: params.id,
    name: params.name,
    category: params.category,
    configured: params.configured,
    status,
    lastSuccessAt: b?.lastSuccessAt ?? null,
    lastFailureAt: b?.lastFailureAt ?? null,
    avgResponseMs: b?.avgResponseMs ?? null,
    successPct,
    totalCalls: total,
    consecutiveFailures: b?.consecutiveFailures ?? 0,
    note: params.note,
  };
}

export function resetTelemetryForTests(): void {
  buckets.clear();
  historyMap.clear();
}
