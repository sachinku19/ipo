import type { GmpObservationEntry } from '@ipovista/shared-types';

export interface GmpProviderResult {
  providerName: string;
  observations: GmpObservationEntry[];
  error: string | null;
  fetchedAt: string;
}

/**
 * Provider-independent GMP source interface.
 * Concrete adapters must verify terms of service, licensing, robots policies,
 * and legal permissions before fetching. Never bypass CAPTCHA or auth walls.
 */
export interface GmpDataProvider {
  readonly providerName: string;
  readonly sourceType: 'authorized-api' | 'unofficial-tracker' | 'user-submitted';
  fetchLatestObservations(): Promise<GmpProviderResult>;
  fetchHistoricalObservations(ipoSlug: string): Promise<GmpProviderResult>;
}
