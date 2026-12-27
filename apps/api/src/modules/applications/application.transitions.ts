import type { ApplicationStatus } from '@ipovista/shared-types';

/**
 * Centralized 14-state IPO application lifecycle transition validator.
 * Rejects invalid jumps (e.g., DRAFT -> LISTED or CANCELLED -> ALLOTTED).
 */
export const ALLOWED_APPLICATION_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['MANDATE_PENDING', 'MANDATE_APPROVED', 'MANDATE_FAILED', 'CANCELLED'],
  MANDATE_PENDING: ['MANDATE_APPROVED', 'MANDATE_FAILED', 'CANCELLED'],
  MANDATE_APPROVED: ['APPLICATION_CONFIRMED', 'ALLOTMENT_PENDING', 'CANCELLED'],
  MANDATE_FAILED: ['SUBMITTED', 'CANCELLED'],
  APPLICATION_CONFIRMED: ['ALLOTMENT_PENDING'],
  ALLOTMENT_PENDING: ['ALLOTTED', 'PARTIALLY_ALLOTTED', 'NOT_ALLOTTED'],
  ALLOTTED: ['LISTED'],
  PARTIALLY_ALLOTTED: ['REFUND_PENDING', 'REFUNDED', 'LISTED'],
  NOT_ALLOTTED: ['REFUND_PENDING', 'REFUNDED'],
  REFUND_PENDING: ['REFUNDED', 'LISTED'],
  REFUNDED: ['LISTED'],
  LISTED: [],
  CANCELLED: [],
};

export function isValidTransition(from: ApplicationStatus, to: ApplicationStatus): boolean {
  return ALLOWED_APPLICATION_TRANSITIONS[from]?.includes(to) ?? false;
}
