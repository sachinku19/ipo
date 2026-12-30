import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Check,
  ExternalLink,
  FilePenLine,
  Link2,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AllotmentOutcomeRecord } from '@ipovista/shared-types';
import { fetchIpoList } from '../../services/ipoService';
import { getAllotmentOverview, recordManualAllotment } from '../../services/investorService';
import { Badge, Button, ErrorState, Input, Select, Skeleton } from '../../components/ui';
import { IpoCompanyLogo } from '../../components/ipo';
import styles from './AllotmentCentrePage.module.css';

function registrarVisual(name: string, officialPortalUrl: string, index: number) {
  const n = name.toLowerCase();
  if (n.includes('link') || n.includes('mufg') || n.includes('intime')) {
    return { cls: styles.portalRose, bg: '#DC2626', abbr: 'MI', domain: 'mufg.com' };
  }
  if (n.includes('kfin')) {
    return { cls: styles.portalInfo, bg: '#0284C7', abbr: 'KF', domain: 'kfintech.com' };
  }
  if (n.includes('bigshare')) {
    return { cls: styles.portalAmber, bg: '#D97706', abbr: 'BS', domain: 'bigshareonline.com' };
  }
  let host: string | null = null;
  try {
    host = new URL(officialPortalUrl).hostname;
  } catch {
    host = null;
  }
  const palette = [
    { cls: styles.portalRose, bg: '#DC2626' },
    { cls: styles.portalInfo, bg: '#0284C7' },
    { cls: styles.portalAmber, bg: '#D97706' },
  ];
  const pick = palette[index % palette.length];
  const abbr = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
  return { ...pick, abbr: abbr || 'RG', domain: host };
}

function RegistrarLogo({ domain, bg, abbr, name }: { domain: string | null; bg: string; abbr: string; name: string }) {
  const [failed, setFailed] = useState(false);
  if (domain && !failed) {
    return (
      <span className={`${styles.portalBadge} ${styles.portalBadgeLogo}`}>
        <img
          src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`}
          alt={`${name} logo`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      </span>
    );
  }
  return (
    <span className={styles.portalBadge} style={{ background: bg }} aria-hidden="true">
      {abbr}
    </span>
  );
}

function EmptyAllotmentIllustration() {
  return (
    <svg width="110" height="72" viewBox="0 0 110 72" fill="none" aria-hidden="true">
      <ellipse cx="55" cy="40" rx="46" ry="26" fill="var(--color-positive)" fillOpacity="0.1" />
      <rect
        x="30"
        y="14"
        width="40"
        height="48"
        rx="6"
        transform="rotate(-7 30 14)"
        fill="var(--color-surface)"
        stroke="var(--color-border-strong)"
        strokeWidth="2"
      />
      <g transform="rotate(-7 36 24)" fill="var(--color-border-strong)">
        <rect x="37" y="25" width="22" height="3.5" rx="1.75" />
        <rect x="37" y="33" width="26" height="3.5" rx="1.75" />
        <rect x="37" y="41" width="18" height="3.5" rx="1.75" />
      </g>
      <circle cx="71" cy="48" r="14" fill="var(--color-positive)" stroke="var(--color-surface)" strokeWidth="3" />
      <path d="M64.5 48.2L69 52.6L77.5 43.8" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M84 19L88 13M89 24L95 21M90 31L96 31" stroke="var(--color-positive)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function AllotmentCentrePage() {
  const qc = useQueryClient();
  const [selectedSlug, setSelectedSlug] = useState('custom');
  const [companyName, setCompanyName] = useState('');
  const [ipoSlug, setIpoSlug] = useState('');
  const [outcome, setOutcome] = useState<AllotmentOutcomeRecord['outcome']>('ALLOTTED');
  const [qty, setQty] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const query = useQuery({ queryKey: ['allotment'], queryFn: getAllotmentOverview });
  const iposQuery = useQuery({
    queryKey: ['portfolio-ipo-picker'],
    queryFn: () => fetchIpoList({ page: 1, limit: 50, sortBy: 'openDate', sortOrder: 'desc' }),
    staleTime: 5 * 60_000,
  });

  const ipoOptions = iposQuery.data?.data ?? [];
  const logoBySlug = useMemo(
    () => new Map(ipoOptions.map((i) => [i.slug.toLowerCase(), i.logoUrl ?? null])),
    [ipoOptions]
  );

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    if (type === 'ok') window.setTimeout(() => setFeedback(null), 3000);
  };

  const handleSelectIpo = (slug: string) => {
    setSelectedSlug(slug);
    if (slug === 'custom') return;
    const match = ipoOptions.find((i) => i.slug === slug);
    if (!match) return;
    setCompanyName(match.companyName);
    setIpoSlug(match.slug);
    if (match.lotSize) setQty(String(match.lotSize));
  };

  const mut = useMutation({
    mutationFn: () =>
      recordManualAllotment({
        ipoSlug: ipoSlug.trim().toLowerCase(),
        companyName: companyName.trim(),
        outcome,
        allottedQuantity: outcome === 'NOT_ALLOTTED' ? 0 : Number(qty) || null,
        refundStatus: outcome === 'NOT_ALLOTTED' ? 'PENDING' : 'NOT_APPLICABLE',
        dematCreditStatus: outcome === 'ALLOTTED' ? 'PENDING' : 'NOT_APPLICABLE',
      }),
    onSuccess: (res) => {
      setSelectedSlug('custom');
      setCompanyName('');
      setIpoSlug('');
      setQty('');
      notify('ok', `Saved allotment result for ${res.data.companyName}.`);
      void qc.invalidateQueries({ queryKey: ['allotment'] });
    },
    onError: (e) => notify('err', (e as Error).message || 'Could not save allotment result.'),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    mut.mutate();
  };

  const registrars = query.data?.data.registrars ?? [];
  const outcomes = query.data?.data.outcomes ?? [];

  return (
    <div className={styles.stack}>
      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`${styles.feedback} ${feedback.type === 'ok' ? styles.feedbackOk : styles.feedbackErr}`}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {feedback.type === 'ok' && <Check size={14} />}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            style={{ border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', display: 'flex' }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Official Registrar Portals */}
      {query.isError ? (
        <ErrorState message={(query.error as Error).message} onRetry={() => void query.refetch()} />
      ) : (
        <section className={styles.sectionCard} aria-label="Official Registrar Portals">
          <div className={styles.cardHead}>
            <div className={styles.cardHeadLeft}>
              <span className={styles.cardIcon} aria-hidden="true">
                <Link2 size={18} strokeWidth={2.2} />
              </span>
              <div>
                <h2 className={styles.cardTitle}>Official Registrar Portals</h2>
                <p className={styles.cardSub}>Check allotment status directly on the official registrar websites.</p>
              </div>
            </div>
            <Badge tone="positive">
              <ShieldCheck size={12} /> No PAN / OTP stored
            </Badge>
          </div>

          {query.isLoading ? (
            <Skeleton height={86} />
          ) : (
            <div className={styles.portalsGrid}>
              {registrars.map((r, idx) => {
                const vis = registrarVisual(r.name, r.officialPortalUrl, idx);
                return (
                  <div key={r.id} className={`${styles.portalCard} ${vis.cls}`}>
                    <div className={styles.portalLeft}>
                      <RegistrarLogo domain={vis.domain} bg={vis.bg} abbr={vis.abbr} name={r.name} />
                      <div style={{ minWidth: 0 }}>
                        <div className={styles.portalName}>{r.name}</div>
                        <div className={styles.portalNote}>Official allotment portal</div>
                      </div>
                    </div>
                    <a
                      href={r.officialPortalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={styles.openPortalBtn}
                    >
                      Open Portal <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Log Allotment Result */}
      <section className={styles.sectionCard} aria-label="Log Allotment Result">
        <div className={styles.cardHeadLeft}>
          <span className={styles.cardIcon} aria-hidden="true">
            <FilePenLine size={18} strokeWidth={2.2} />
          </span>
          <div>
            <h2 className={styles.cardTitle}>Log Allotment Result</h2>
            <p className={styles.cardSub}>Save your IPO allotment details for tracking and portfolio updates.</p>
          </div>
        </div>

        <form onSubmit={onSubmit} className={styles.formGrid}>
          <Select
            label="Pick IPO"
            value={selectedSlug}
            onChange={(e) => handleSelectIpo(e.target.value)}
            options={[
              { value: 'custom', label: 'Custom / manual entry' },
              ...ipoOptions.map((i) => ({ value: i.slug, label: i.companyName })),
            ]}
          />
          <Input
            label="Company"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Company name"
            required
          />
          <Input
            label="IPO Slug"
            value={ipoSlug}
            onChange={(e) => setIpoSlug(e.target.value)}
            placeholder="company-ipo"
            required
          />
          <Select
            label="Outcome"
            value={outcome}
            onChange={(e) => setOutcome(e.target.value as AllotmentOutcomeRecord['outcome'])}
            options={[
              { value: 'ALLOTTED', label: 'Allotted' },
              { value: 'PARTIALLY_ALLOTTED', label: 'Partially Allotted' },
              { value: 'NOT_ALLOTTED', label: 'Not Allotted' },
              { value: 'PENDING', label: 'Pending' },
            ]}
          />
          <Input
            label="Shares"
            type="number"
            min={0}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder="27"
            disabled={outcome === 'NOT_ALLOTTED'}
          />
          <Button
            type="submit"
            variant="primary"
            loading={mut.isPending}
            leftIcon={<Save size={14} />}
          >
            {mut.isPending ? 'Saving…' : 'Save Outcome'}
          </Button>
        </form>
      </section>

      {/* Outcomes / Illustrated Empty State */}
      {outcomes.length === 0 ? (
        <div className={styles.dashedEmpty}>
          <EmptyAllotmentIllustration />
          <h3 className={styles.emptyTitle}>No allotment outcomes recorded</h3>
          <p className={styles.emptySub}>Save a result above after checking on the registrar site.</p>
        </div>
      ) : (
        <section className={styles.sectionCard} aria-label="Saved allotment outcomes">
          <div className={styles.cardHead}>
            <h2 className={styles.cardTitle}>Saved Outcomes ({outcomes.length})</h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {outcomes.map((o, idx) => (
              <div
                key={o.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                  padding: '12px 2px',
                  borderBottom: idx < outcomes.length - 1 ? '1px solid var(--color-border)' : 'none',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <IpoCompanyLogo companyName={o.companyName} logoUrl={logoBySlug.get(o.ipoSlug.toLowerCase()) ?? null} size={34} />
                  <div>
                    <Link to={`/ipos/${o.ipoSlug}`} style={{ fontWeight: 650, fontSize: 13.5, color: 'var(--color-text)' }}>
                      {o.companyName}
                    </Link>
                    <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                      Qty: {o.allottedQuantity ?? '—'} · Refund: {o.refundStatus.replaceAll('_', ' ')}
                    </div>
                  </div>
                </div>
                <Badge tone={o.outcome === 'ALLOTTED' ? 'positive' : o.outcome === 'NOT_ALLOTTED' ? 'negative' : 'accent'}>
                  {o.outcome.replaceAll('_', ' ')}
                </Badge>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
