import type { FreshnessLevel, IpoExchange, IpoStatus, PriceBand } from '@ipovista/shared-types';

export function formatInr(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

export function formatCrore(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })} Cr`;
}

export function formatPriceBand(band: PriceBand | null | undefined): string {
  if (!band || (band.low === null && band.high === null)) return '—';
  if (band.low !== null && band.high !== null) {
    return `${formatInr(band.low)}–${formatInr(band.high)}`;
  }
  return formatInr(band.high ?? band.low);
}

export function formatLotSize(lotSize: number | null | undefined): string {
  if (lotSize === null || lotSize === undefined || Number.isNaN(lotSize)) return '—';
  return `${lotSize.toLocaleString('en-IN')} sh.`;
}

export function formatSubscription(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `${value.toFixed(2)}x`;
}

export function formatDateShort(isoDate: string | null | undefined): string {
  if (!isoDate) return 'TBA';
  const parsed = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00Z` : isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Unavailable';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatExchange(exchange: IpoExchange): string {
  return exchange === 'NSE_BSE' ? 'NSE & BSE' : exchange;
}

export function formatStatusLabel(status: IpoStatus): string {
  switch (status) {
    case 'ANNOUNCED':
      return 'Announced';
    case 'UPCOMING':
      return 'Upcoming';
    case 'OPEN':
      return 'Open';
    case 'CLOSED':
      return 'Closed';
    case 'ALLOTTED':
      return 'Allotted';
    case 'LISTED':
      return 'Listed';
    case 'WITHDRAWN':
      return 'Withdrawn';
  }
}

export function freshnessLabel(level: FreshnessLevel): {
  label: string;
  tone: 'positive' | 'accent' | 'highlight' | 'neutral';
} {
  switch (level) {
    case 'VERIFIED_OFFICIAL':
      return { label: 'Verified official data', tone: 'positive' };
    case 'PROVIDER_REPORTED':
      return { label: 'Provider-reported data', tone: 'accent' };
    case 'HISTORICAL':
      return { label: 'Historical data', tone: 'neutral' };
    case 'UNVERIFIED_OBSERVATION':
      return { label: 'Unverified observation', tone: 'highlight' };
    case 'UNAVAILABLE':
    default:
      return { label: 'Data unavailable', tone: 'neutral' };
  }
}

export function companyInitials(companyName: string): string {
  const words = companyName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'IP';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}
