import type { IpoStatus } from '@ipovista/shared-types';

/**
 * Returns today's calendar date in India Standard Time (Asia/Kolkata) as YYYY-MM-DD.
 */
export function getTodayIstIsoDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Deterministically derives IPO status from official ISO dates (YYYY-MM-DD) in IST.
 * Never overrides an explicit WITHDRAWN status.
 */
export function deriveIpoStatusFromDates(
  dates: {
    openDate?: string | null;
    closeDate?: string | null;
    allotmentDate?: string | null;
    listingDate?: string | null;
  },
  fallbackStatus: IpoStatus = 'UPCOMING',
  todayIst: string = getTodayIstIsoDate()
): IpoStatus {
  if (fallbackStatus === 'WITHDRAWN') return 'WITHDRAWN';

  const open = dates.openDate?.slice(0, 10) || null;
  const close = dates.closeDate?.slice(0, 10) || null;
  const allotment = dates.allotmentDate?.slice(0, 10) || null;
  const listing = dates.listingDate?.slice(0, 10) || null;

  if (listing && todayIst >= listing) return 'LISTED';
  if (allotment && todayIst >= allotment) return 'ALLOTTED';
  if (close && todayIst > close) return 'CLOSED';
  if (open && todayIst >= open && (!close || todayIst <= close)) return 'OPEN';
  if (open && todayIst < open) return 'UPCOMING';

  return fallbackStatus;
}
