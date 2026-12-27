import type { IpoRecord, SubscriptionSnapshot, GmpObservation } from '@ipovista/shared-types';

/**
 * Provider-independent data integration interface.
 * Concrete adapters (exchange disclosures, authorized broker APIs, registrar feeds)
 * must normalize external payloads, enforce rate limits, and never bypass auth/CAPTCHA.
 */
export interface IpoDataProvider {
  readonly providerName: string;
  fetchIpoList(): Promise<IpoRecord[]>;
  fetchSubscriptionSnapshots(ipoId: string): Promise<SubscriptionSnapshot[]>;
  fetchGmpObservation?(ipoId: string): Promise<GmpObservation | null>;
}
