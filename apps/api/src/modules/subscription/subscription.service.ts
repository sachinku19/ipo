import type { SubscriptionSnapshot } from '@ipovista/shared-types';
import { getIpoByIdOrSlug } from '../ipo/ipo.service.js';

export async function getSubscriptionSnapshots(ipoId: string): Promise<{
  snapshots: SubscriptionSnapshot[];
  dataStatus: 'AVAILABLE' | 'UNAVAILABLE';
  notice: string;
}> {
  const record = await getIpoByIdOrSlug(ipoId);

  if (record?.subscriptionSummary && record.subscriptionSummary.total !== null) {
    const recordedAt = record.subscriptionSummary.recordedAt ?? record.lastUpdated;
    return {
      snapshots: [
        {
          ipoId: record.id,
          qib: record.subscriptionSummary.qib,
          nii: record.subscriptionSummary.nii,
          retail: record.subscriptionSummary.retail,
          employee: record.subscriptionSummary.employee,
          shareholder: record.subscriptionSummary.shareholder,
          total: record.subscriptionSummary.total,
          recordedAt,
          source: {
            ...record.source,
            sourceName: record.subscriptionSummary.sourceName,
            verificationStatus: record.subscriptionSummary.verificationStatus,
          },
        },
      ],
      dataStatus: 'AVAILABLE',
      notice: record.isDevelopmentFixture
        ? 'Reported final subscription from development research PDF. Not a live exchange feed.'
        : 'Subscription snapshot sourced from connected provider.',
    };
  }

  return {
    snapshots: [],
    dataStatus: 'UNAVAILABLE',
    notice: 'Subscription feed integration is not yet connected for this IPO. No values are fabricated.',
  };
}
