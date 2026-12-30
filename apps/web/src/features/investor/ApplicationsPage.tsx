import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  FilePenLine,
  Landmark,
  Layers,
  Plus,
  Ticket,
  X,
  XCircle,
} from 'lucide-react';
import type { ApplicationStatus } from '@ipovista/shared-types';
import { fetchIpoList } from '../../services/ipoService';
import {
  createApplication,
  getApplications,
  transitionApplication,
} from '../../services/investorService';
import { formatInr } from '../../lib/format';
import { Badge, Button, ErrorState, Input, Select, Skeleton } from '../../components/ui';
import { IpoCompanyLogo } from '../../components/ipo';
import styles from './ApplicationsPage.module.css';

function EmptyAppsIllustration() {
  return (
    <svg width="116" height="78" viewBox="0 0 116 78" fill="none" aria-hidden="true">
      <ellipse cx="58" cy="43" rx="48" ry="28" fill="var(--color-positive)" fillOpacity="0.1" />
      <rect
        x="31"
        y="12"
        width="46"
        height="54"
        rx="7"
        transform="rotate(-8 31 12)"
        fill="var(--color-surface)"
        stroke="var(--color-border-strong)"
        strokeWidth="2"
      />
      <text
        x="43"
        y="30"
        fill="var(--color-text)"
        fontFamily="var(--font-display, system-ui, sans-serif)"
        fontWeight="800"
        fontSize="11"
        letterSpacing="0.04em"
        transform="rotate(-8 43 30)"
      >
        IPO
      </text>
      <g transform="rotate(-8 40 36)">
        <rect x="40" y="38" width="8" height="8" rx="1.5" stroke="var(--color-border-strong)" strokeWidth="1.5" />
        <path d="M41.5 42L43.2 43.7L46.5 40.3" stroke="var(--color-positive)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="52" y="40.5" width="18" height="3.2" rx="1.6" fill="var(--color-border-strong)" />
        <rect x="40" y="50" width="8" height="8" rx="1.5" stroke="var(--color-border-strong)" strokeWidth="1.5" />
        <path d="M41.5 54L43.2 55.7L46.5 52.3" stroke="var(--color-positive)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="52" y="52.5" width="14" height="3.2" rx="1.6" fill="var(--color-border-strong)" />
      </g>
      <circle cx="75" cy="54" r="14" fill="var(--color-positive)" stroke="var(--color-surface)" strokeWidth="3" />
      <path d="M75 47.5V60.5M68.5 54H81.5" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M87 18L92 12M92 24L98 21M93 32L99 32" stroke="var(--color-positive)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function ApplicationsPage() {
  const qc = useQueryClient();
  const [selectedSlug, setSelectedSlug] = useState('custom');
  const [companyName, setCompanyName] = useState('');
  const [ipoSlug, setIpoSlug] = useState('');
  const [lots, setLots] = useState('1');
  const [lotSize, setLotSize] = useState('');
  const [price, setPrice] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const query = useQuery({ queryKey: ['applications'], queryFn: getApplications });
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
    if (match.lotSize) setLotSize(String(match.lotSize));
    if (match.priceBand?.high) setPrice(String(match.priceBand.high));
  };

  const createMut = useMutation({
    mutationFn: () =>
      createApplication({
        ipoSlug: ipoSlug.trim().toLowerCase(),
        companyName: companyName.trim(),
        applicationDate: new Date().toISOString().slice(0, 10),
        category: 'RETAIL',
        lots: Number(lots),
        lotSize: Number(lotSize),
        appliedPrice: Number(price),
        initialStatus: 'SUBMITTED',
      }),
    onSuccess: (res) => {
      setSelectedSlug('custom');
      setCompanyName('');
      setIpoSlug('');
      setLots('1');
      setLotSize('');
      setPrice('');
      notify('ok', `Saved application for ${res.data.companyName}.`);
      void qc.invalidateQueries({ queryKey: ['applications'] });
    },
    onError: (e) => notify('err', (e as Error).message || 'Could not save application.'),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, next }: { id: string; next: ApplicationStatus }) => transitionApplication(id, next),
    onSuccess: () => {
      notify('ok', 'Status updated.');
      void qc.invalidateQueries({ queryKey: ['applications'] });
    },
    onError: (e) => notify('err', (e as Error).message || 'Could not update status.'),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    createMut.mutate();
  };

  const apps = query.data?.data ?? [];
  const summary = useMemo(() => {
    let totalLots = 0;
    let totalAmt = 0;
    let allotted = 0;
    let notAllotted = 0;
    for (const a of apps) {
      totalLots += a.lots;
      totalAmt += a.totalAmount;
      if (a.status === 'ALLOTTED' || a.status === 'PARTIALLY_ALLOTTED') allotted += 1;
      if (a.status === 'NOT_ALLOTTED') notAllotted += 1;
    }
    return { total: apps.length, totalLots, totalAmt, allotted, notAllotted };
  }, [apps]);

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

      {/* 5 Icon-Left KPI Tiles */}
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <span className={styles.kpiIcon} style={{ background: 'color-mix(in srgb, var(--color-positive) 12%, transparent)', color: 'var(--color-positive)' }} aria-hidden="true">
            <Layers size={19} strokeWidth={2} />
          </span>
          <div className={styles.kpiBody}>
            <span className={styles.kpiLabel}>Total Applications</span>
            <span className={styles.kpiVal}>{summary.total}</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiIcon} style={{ background: 'color-mix(in srgb, var(--color-accent) 12%, transparent)', color: 'var(--color-accent)' }} aria-hidden="true">
            <Ticket size={19} strokeWidth={2} />
          </span>
          <div className={styles.kpiBody}>
            <span className={styles.kpiLabel}>Total Lots</span>
            <span className={styles.kpiVal}>{summary.totalLots}</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiIcon} style={{ background: 'color-mix(in srgb, var(--color-positive) 12%, transparent)', color: 'var(--color-positive)' }} aria-hidden="true">
            <Landmark size={19} strokeWidth={2} />
          </span>
          <div className={styles.kpiBody}>
            <span className={styles.kpiLabel}>Total Amount</span>
            <span className={styles.kpiVal}>{formatInr(summary.totalAmt)}</span>
          </div>
        </div>

        <div className={`${styles.kpiCard} ${styles.kpiPositive}`}>
          <span className={styles.kpiIcon} style={{ color: 'var(--color-positive)' }} aria-hidden="true">
            <CheckCircle2 size={20} strokeWidth={2} />
          </span>
          <div className={styles.kpiBody}>
            <span className={styles.kpiLabel}>Allotted</span>
            <span className={styles.kpiVal}>{summary.allotted}</span>
          </div>
        </div>

        <div className={`${styles.kpiCard} ${styles.kpiNegative}`}>
          <span className={styles.kpiIcon} style={{ color: 'var(--color-negative)' }} aria-hidden="true">
            <XCircle size={20} strokeWidth={2} />
          </span>
          <div className={styles.kpiBody}>
            <span className={styles.kpiLabel}>Not Allotted</span>
            <span className={styles.kpiVal}>{summary.notAllotted}</span>
          </div>
        </div>
      </div>

      {/* Record Application Card */}
      <section className={styles.sectionCard} aria-label="Record Application">
        <div className={styles.cardHeadLeft}>
          <span className={styles.headBadge} aria-hidden="true">
            <FilePenLine size={17} strokeWidth={2.2} />
          </span>
          <div>
            <h2 className={styles.cardTitle}>Record Application</h2>
            <p className={styles.cardSub}>Add a new IPO application to track its status, lots and amount.</p>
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
          <Input label="Company Name" value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Company name" required />
          <Input label="IPO Slug" value={ipoSlug} onChange={(e) => setIpoSlug(e.target.value)} placeholder="company-ipo" required />
          <Input label="Lots" type="number" min={1} value={lots} onChange={(e) => setLots(e.target.value)} required />
          <Input label="Lot Size" type="number" min={1} value={lotSize} onChange={(e) => setLotSize(e.target.value)} placeholder="27" required />
          <Input label="Price (₹)" type="number" min={0.01} step="any" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="539" required />
          <Button type="submit" variant="primary" leftIcon={<Plus size={14} />} loading={createMut.isPending}>
            {createMut.isPending ? 'Saving…' : 'Add Application'}
          </Button>
        </form>
      </section>

      {/* Tracked Applications or Illustrated Empty State */}
      {query.isError ? (
        <ErrorState message={(query.error as Error).message} onRetry={() => void query.refetch()} />
      ) : query.isLoading ? (
        <Skeleton height={160} />
      ) : apps.length === 0 ? (
        <div className={styles.dashedEmpty}>
          <EmptyAppsIllustration />
          <h3 className={styles.emptyTitle}>No applications recorded yet</h3>
          <p className={styles.emptySub}>Add an IPO application above to start tracking your lots and allotment status.</p>
        </div>
      ) : (
        <section className={styles.sectionCard} aria-label="Tracked applications">
          <h2 className={styles.cardTitle}>Tracked Applications ({apps.length})</h2>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {apps.map((a, idx) => (
              <div
                key={a.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                  padding: '12px 2px',
                  borderBottom: idx < apps.length - 1 ? '1px solid var(--color-border)' : 'none',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: '1 1 200px' }}>
                  <IpoCompanyLogo companyName={a.companyName} logoUrl={logoBySlug.get(a.ipoSlug.toLowerCase()) ?? null} size={34} />
                  <div style={{ minWidth: 0 }}>
                    <Link to={`/ipos/${a.ipoSlug}`} style={{ fontWeight: 650, fontSize: 13.5, color: 'var(--color-text)' }}>
                      {a.companyName}
                    </Link>
                    <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                      {a.lots} lot{a.lots > 1 ? 's' : ''} × {a.lotSize} @ ₹{a.appliedPrice} · <strong>{formatInr(a.totalAmount)}</strong>
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Badge tone={a.status === 'ALLOTTED' || a.status === 'LISTED' ? 'positive' : a.status === 'NOT_ALLOTTED' || a.status === 'CANCELLED' ? 'negative' : 'accent'}>
                    {a.status.replaceAll('_', ' ')}
                  </Badge>
                  <Select
                    aria-label="Update status"
                    disabled={statusMut.isPending && statusMut.variables?.id === a.id}
                    value=""
                    onChange={(e) => {
                      if (e.target.value) statusMut.mutate({ id: a.id, next: e.target.value as ApplicationStatus });
                    }}
                    options={[
                      { value: '', label: 'Update…' },
                      { value: 'SUBMITTED', label: 'Submitted' },
                      { value: 'MANDATE_PENDING', label: 'Mandate pending' },
                      { value: 'MANDATE_APPROVED', label: 'Mandate approved' },
                      { value: 'ALLOTMENT_PENDING', label: 'Allotment pending' },
                      { value: 'ALLOTTED', label: 'Allotted' },
                      { value: 'NOT_ALLOTTED', label: 'Not allotted' },
                      { value: 'REFUNDED', label: 'Refunded' },
                      { value: 'LISTED', label: 'Listed' },
                      { value: 'CANCELLED', label: 'Cancelled' },
                    ]}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
