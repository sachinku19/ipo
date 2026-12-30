import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Info,
  ShieldCheck,
} from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { formatTimestamp } from '../../lib/format';
import { fetchPublicTrust, type PublicTrustStatus } from './reliabilityService';

const STATUS_META: Record<
  PublicTrustStatus,
  { label: string; color: string; bg: string; border: string; Icon: typeof ShieldCheck }
> = {
  VERIFIED: {
    label: 'Verified',
    color: 'var(--color-positive)',
    bg: 'var(--color-positive-soft)',
    border: 'var(--color-accent-border)',
    Icon: CheckCircle2,
  },
  PARTIALLY_VERIFIED: {
    label: 'Partially verified',
    color: 'var(--color-accent)',
    bg: 'var(--color-accent-light)',
    border: 'var(--color-accent-border)',
    Icon: ShieldCheck,
  },
  UNVERIFIED: {
    label: 'Unverified',
    color: 'var(--color-text-secondary)',
    bg: 'var(--color-surface-secondary)',
    border: 'var(--color-border)',
    Icon: Info,
  },
  STALE: {
    label: 'Stale',
    color: 'var(--color-highlight)',
    bg: 'var(--color-surface-secondary)',
    border: 'var(--color-border-strong)',
    Icon: Clock,
  },
  CONFLICTING: {
    label: 'Conflicting',
    color: 'var(--color-negative)',
    bg: 'var(--color-negative-soft)',
    border: 'var(--color-negative-border)',
    Icon: AlertTriangle,
  },
};

export function DataTrustIndicator({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);

  const query = useQuery({
    queryKey: ['public-trust', slug],
    queryFn: ({ signal }) => fetchPublicTrust(slug, signal),
    enabled: Boolean(slug),
    staleTime: 3 * 60_000,
    retry: 0,
  });

  const data = query.data?.data;
  if (!data) return null;

  const meta = STATUS_META[data.trustStatus];
  const Icon = meta.Icon;

  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title="View source provenance & data completeness"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          padding: '3px 9px',
          borderRadius: 'var(--radius-full)',
          border: `1px solid ${meta.border}`,
          background: meta.bg,
          color: meta.color,
          fontSize: 11.5,
          fontWeight: 600,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        <Icon size={12} strokeWidth={2.2} />
        <span>{meta.label}</span>
        <span style={{ opacity: 0.75, fontVariantNumeric: 'tabular-nums' }}>· {Math.round(data.completenessPct)}%</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Source provenance details"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            zIndex: 40,
            width: 'min(320px, 86vw)',
            padding: 12,
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--color-border-strong)',
            background: 'var(--color-surface-elevated)',
            boxShadow: 'var(--shadow-lg)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            fontSize: 12,
            color: 'var(--color-text)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 12.5 }}>Data Provenance</strong>
            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{ border: 'none', background: 'transparent', color: 'var(--color-text-muted)', cursor: 'pointer', fontSize: 11 }}
            >
              Close
            </button>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-text-secondary)' }}>
            <span>Completeness</span>
            <strong className="tabular-nums" style={{ color: 'var(--color-text)' }}>{data.completenessPct}%</strong>
          </div>
          {data.unresolvedConflicts > 0 && (
            <div style={{ color: 'var(--color-negative)', fontWeight: 600 }}>
              {data.unresolvedConflicts} unresolved source conflict{data.unresolvedConflicts > 1 ? 's' : ''}
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, borderTop: '1px solid var(--color-border)', paddingTop: 6 }}>
            {data.sources.map((src, i) => (
              <div key={`${src.name}-${i}`} style={{ fontSize: 11.5, color: 'var(--color-text-secondary)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--color-text)', fontWeight: 500 }}>
                  <span>{src.name}</span>
                  {src.url && (
                    <a href={src.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-accent)', display: 'inline-flex' }}>
                      <ExternalLink size={10} />
                    </a>
                  )}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--color-text-muted)' }}>
                  {src.classification} · {src.verificationStatus}
                  {src.retrievedAt ? ` · ${formatTimestamp(src.retrievedAt)}` : ''}
                </div>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 10.5, color: 'var(--color-text-muted)', lineHeight: 1.4 }}>
            {data.disclaimer}
          </div>
          <Link
            to={ROUTE_PATHS.dataReliability}
            onClick={() => setOpen(false)}
            style={{ fontSize: 11.5, color: 'var(--color-accent)', fontWeight: 600 }}
          >
            Open Data Reliability Centre →
          </Link>
        </div>
      )}
    </div>
  );
}
