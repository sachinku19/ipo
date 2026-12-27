import type { GmpObservation } from '@ipovista/shared-types';
import { COMPLIANCE_COPY } from '@ipovista/config';
import { env } from '../../config/env.js';

export async function getGmpObservation(ipoId: string): Promise<{
  observation: GmpObservation;
  enabled: boolean;
  notice: string;
}> {
  const now = new Date().toISOString();
  const enabled = env.GMP_MODULE_ENABLED;

  return {
    enabled,
    notice: COMPLIANCE_COPY.gmpNotice,
    observation: {
      ipoId,
      value: null,
      percentage: null,
      source: {
        provider: 'none',
        sourceName: 'No GMP provider connected',
        sourceType: 'none',
        classification: 'UNOFFICIAL_OBSERVATION',
        verificationStatus: 'UNVERIFIED',
        url: null,
        sourceUrl: null,
        retrievedAt: now,
        fetchedAt: now,
        reportingPeriod: null,
      },
      observedAt: now,
      verificationStatus: 'UNVERIFIED',
      availabilityStatus: enabled ? 'UNAVAILABLE' : 'RESTRICTED',
    },
  };
}
