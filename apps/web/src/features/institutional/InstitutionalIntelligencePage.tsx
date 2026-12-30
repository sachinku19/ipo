import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  ExternalLink,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { useAuth } from '../../app/providers/AuthProvider';
import { fetchIpoList } from '../../services/ipoService';
import { formatDateShort, formatTimestamp } from '../../lib/format';
import { SeoHead } from '../../components/seo/SeoHead';
import { IpoCompanyLogo } from '../../components/ipo';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  SearchInput,
  SectionHeader,
  Select,
  Skeleton,
  StatDisplay,
  Tabs,
  type BadgeProps,
} from '../../components/ui';
import {
  AnchorCategoryBarChart,
  LockInOverhangChart,
  ShareholdingComparisonChart,
} from './InstitutionalCharts';
import {
  createAnchor,
  createLockIn,
  createShareholding,
  deleteAnchor,
  deleteLockIn,
  deleteShareholding,
  fetchAnchors,
  fetchInstitutionalDossier,
  fetchInstitutionalOverview,
  fetchLockIns,
  generateLockInSchedule,
  type AnchorCategory,
  type LockInCategory,
  type RiskLevel,
  type VerificationStatus,
} from './institutionalService';

const RISK_TONE: Record<RiskLevel, BadgeProps['tone']> = {
  HIGH: 'negative',
  MODERATE: 'highlight',
  LOW: 'positive',
  UNAVAILABLE: 'neutral',
};

const VER_TONE: Record<VerificationStatus, BadgeProps['tone']> = {
  VERIFIED: 'positive',
  PENDING_REVIEW: 'highlight',
  UNVERIFIED: 'neutral',
};

const LOCKIN_LABELS: Record<LockInCategory, string> = {
  ANCHOR_30D: 'Anchor 30d',
  ANCHOR_90D: 'Anchor 90d',
  PRE_IPO_NON_PROMOTER_6M: 'Pre-IPO 6m',
  PROMOTER_18M: 'Promoter 18m',
  PROMOTER_3Y: 'Promoter 3y',
  OTHER_CUSTOM: 'Custom',
};

export function InstitutionalIntelligencePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedSlug = searchParams.get('ipo') ?? '';

  const [tab, setTab] = useState<'overview' | 'anchors' | 'lockins' | 'shareholding'>('overview');
  const [anchorSearch, setAnchorSearch] = useState('');
  const [anchorCategory, setAnchorCategory] = useState('');
  const [anchorPage, setAnchorPage] = useState(1);

  const [lockInSearch, setLockInSearch] = useState('');
  const [lockInCategory, setLockInCategory] = useState('');
  const [lockInWindow, setLockInWindow] = useState<'all' | '30' | '90' | '365'>('all');
  const [lockInFrom, setLockInFrom] = useState('');
  const [lockInTo, setLockInTo] = useState('');
  const [lockInPage, setLockInPage] = useState(1);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [modalKind, setModalKind] = useState<'anchor' | 'lockin' | 'shareholding' | null>(null);

  // Admin form states
  const [fSlug, setFSlug] = useState('');
  const [fName, setFName] = useState('');
  const [fCat, setFCat] = useState<AnchorCategory>('MUTUAL_FUND');
  const [fShares, setFShares] = useState('');
  const [fPrice, setFPrice] = useState('');
  const [fAmountCr, setFAmountCr] = useState('');
  const [fDate, setFDate] = useState(new Date().toISOString().slice(0, 10));
  const [fSource, setFSource] = useState('');
  const [fSourceUrl, setFSourceUrl] = useState('');
  const [fVer, setFVer] = useState<VerificationStatus>('VERIFIED');

  const [lCat, setLCat] = useState<LockInCategory>('ANCHOR_30D');
  const [lLabel, setLLabel] = useState('Anchor Investors (50%)');
  const [lDays, setLDays] = useState('30');
  const [lTotalShares, setLTotalShares] = useState('');

  const [sPeriod, setSPeriod] = useState('Post-IPO');
  const [sProm, setSProm] = useState('');
  const [sFii, setSFii] = useState('');
  const [sDii, setSDii] = useState('');
  const [sPub, setSPub] = useState('');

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

  const overviewQuery = useQuery({
    queryKey: ['institutional-overview'],
    queryFn: ({ signal }) => fetchInstitutionalOverview(signal),
    staleTime: 60_000,
  });

  const dossierQuery = useQuery({
    queryKey: ['institutional-dossier', selectedSlug],
    queryFn: ({ signal }) => fetchInstitutionalDossier(selectedSlug, signal),
    enabled: Boolean(selectedSlug),
    staleTime: 60_000,
  });

  const anchorsQuery = useQuery({
    queryKey: ['institutional-anchors', selectedSlug, anchorCategory, anchorSearch, anchorPage],
    queryFn: ({ signal }) =>
      fetchAnchors(
        {
          ipoSlug: selectedSlug || undefined,
          category: anchorCategory || undefined,
          search: anchorSearch.trim() || undefined,
          page: anchorPage,
          limit: 15,
        },
        signal
      ),
    enabled: tab === 'anchors',
    staleTime: 30_000,
  });

  const lockInsQuery = useQuery({
    queryKey: ['institutional-lockins', selectedSlug, lockInCategory, lockInWindow, lockInFrom, lockInTo, lockInSearch, lockInPage],
    queryFn: ({ signal }) =>
      fetchLockIns(
        {
          ipoSlug: selectedSlug || undefined,
          holderCategory: lockInCategory || undefined,
          windowDays: lockInWindow === 'all' ? undefined : Number(lockInWindow),
          from: lockInFrom || undefined,
          to: lockInTo || undefined,
          search: lockInSearch.trim() || undefined,
          page: lockInPage,
          limit: 15,
        },
        signal
      ),
    enabled: tab === 'lockins',
    staleTime: 30_000,
  });

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    if (type === 'ok') window.setTimeout(() => setFeedback(null), 3200);
  };

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['institutional-overview'] });
    void qc.invalidateQueries({ queryKey: ['institutional-dossier'] });
    void qc.invalidateQueries({ queryKey: ['institutional-anchors'] });
    void qc.invalidateQueries({ queryKey: ['institutional-lockins'] });
  };

  const saveAnchorMut = useMutation({
    mutationFn: () =>
      createAnchor({
        ipoSlug: (fSlug || selectedSlug).trim().toLowerCase(),
        investorName: fName.trim(),
        category: fCat,
        sharesAllocated: fShares.trim() ? Number(fShares) : null,
        allocationPrice: fPrice.trim() ? Number(fPrice) : null,
        investmentAmountCr: fAmountCr.trim() ? Number(fAmountCr) : null,
        allocationDate: fDate,
        sourceName: fSource.trim(),
        sourceUrl: fSourceUrl.trim() || null,
        sourceType: 'sebi-filing',
        verificationStatus: fVer,
      }),
    onSuccess: () => {
      setModalKind(null);
      setFName('');
      setFShares('');
      setFAmountCr('');
      invalidateAll();
      notify('ok', 'Anchor allocation saved.');
    },
    onError: (e) => notify('err', (e as Error).message),
  });

  const saveLockInMut = useMutation({
    mutationFn: () =>
      createLockIn({
        ipoSlug: (fSlug || selectedSlug).trim().toLowerCase(),
        holderCategory: lCat,
        holderLabel: lLabel.trim(),
        lockInDays: lDays.trim() ? Number(lDays) : undefined,
        baseDate: fDate,
        sharesUnlocking: fShares.trim() ? Number(fShares) : null,
        totalOutstandingShares: lTotalShares.trim() ? Number(lTotalShares) : null,
        issuePriceRef: fPrice.trim() ? Number(fPrice) : null,
        sourceName: fSource.trim(),
        sourceUrl: fSourceUrl.trim() || null,
        sourceType: 'sebi-filing',
        verificationStatus: fVer,
      }),
    onSuccess: () => {
      setModalKind(null);
      setFShares('');
      invalidateAll();
      notify('ok', 'Lock-in expiry event saved.');
    },
    onError: (e) => notify('err', (e as Error).message),
  });

  const saveShareholdingMut = useMutation({
    mutationFn: () =>
      createShareholding({
        ipoSlug: (fSlug || selectedSlug).trim().toLowerCase(),
        periodLabel: sPeriod.trim(),
        periodDate: fDate,
        promoterPct: sProm.trim() ? Number(sProm) : null,
        fiiPct: sFii.trim() ? Number(sFii) : null,
        diiPct: sDii.trim() ? Number(sDii) : null,
        publicPct: sPub.trim() ? Number(sPub) : null,
        sourceName: fSource.trim(),
        sourceUrl: fSourceUrl.trim() || null,
        sourceType: 'shareholding-disclosure',
        verificationStatus: fVer,
      }),
    onSuccess: () => {
      setModalKind(null);
      invalidateAll();
      notify('ok', 'Shareholding snapshot saved.');
    },
    onError: (e) => notify('err', (e as Error).message),
  });

  const generateScheduleMut = useMutation({
    mutationFn: (slug: string) => generateLockInSchedule(slug),
    onSuccess: (res) => {
      invalidateAll();
      notify('ok', `Generated ${res.data.createdCount} SEBI-rule lock-in milestones from ${res.data.baseDate} (${res.data.skippedDuplicates} existing skipped).`);
    },
    onError: (e) => notify('err', (e as Error).message),
  });

  const delAnchorMut = useMutation({ mutationFn: deleteAnchor, onSuccess: () => { invalidateAll(); notify('ok', 'Deleted anchor record.'); }, onError: (e) => notify('err', (e as Error).message) });
  const delLockInMut = useMutation({ mutationFn: deleteLockIn, onSuccess: () => { invalidateAll(); notify('ok', 'Deleted lock-in event.'); }, onError: (e) => notify('err', (e as Error).message) });
  const delShMut = useMutation({ mutationFn: deleteShareholding, onSuccess: () => { invalidateAll(); notify('ok', 'Deleted snapshot.'); }, onError: (e) => notify('err', (e as Error).message) });

  const overview = overviewQuery.data?.data;
  const dossier = selectedSlug ? dossierQuery.data?.data : undefined;

  const activeSummary = dossier ? dossier.anchorSummary : overview?.anchorSummary;
  const activeRisks = dossier ? dossier.riskIndicators : (overview?.riskIndicators ?? []);
  const activeNextUnlocks = dossier ? dossier.lockIns.filter((l) => l.daysUntilExpiry >= -3).slice(0, 8) : (overview?.nextUnlocks ?? []);

  const handleSelectIpo = (slug: string) => {
    setAnchorPage(1);
    setLockInPage(1);
    if (slug) {
      setSearchParams({ ipo: slug });
      setFSlug(slug);
    } else {
      setSearchParams({});
      setFSlug('');
    }
  };

  const openAddModal = (kind: 'anchor' | 'lockin' | 'shareholding') => {
    setFSlug(selectedSlug || ipoOptions[0]?.slug || '');
    setFSource('SEBI / Exchange Public Disclosure');
    setFSourceUrl('');
    setFeedback(null);
    setModalKind(kind);
  };

  return (
    <motion.div
      style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <SeoHead
        title="Institutional Investor Intelligence"
        description="Track anchor investor allocations, lock-in expiry schedules, shareholding patterns, and transparent selling-overhang risk indicators sourced from public SEBI/NSE/BSE filings."
        canonicalPath="/institutional"
      />

      <PageHeader
        title="Institutional Intelligence"
        breadcrumb={[{ label: 'Dashboard', to: ROUTE_PATHS.overview }, { label: 'Institutional' }]}
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Select
              aria-label="Filter by IPO"
              value={selectedSlug}
              onChange={(e) => handleSelectIpo(e.target.value)}
              options={[
                { value: '', label: 'All tracked IPOs' },
                ...ipoOptions.map((i) => ({ value: i.slug, label: i.companyName })),
              ]}
            />
            <Button
              variant="secondary"
              size="sm"
              loading={overviewQuery.isFetching || dossierQuery.isFetching}
              leftIcon={<RefreshCw size={13} />}
              onClick={invalidateAll}
            >
              Refresh
            </Button>
          </div>
        }
      />

      {/* Transparent Eligibility vs Actual Sale Compliance Strip */}
      <div
        role="note"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '8px 12px',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--color-border)',
          background: 'var(--color-surface-secondary)',
          fontSize: 12,
          color: 'var(--color-text-secondary)',
        }}
      >
        <ShieldCheck size={15} color="var(--color-accent)" style={{ flexShrink: 0 }} />
        <span>
          <strong>Eligibility ≠ Actual Sale:</strong> Lock-in expiry marks when shares become legally eligible to trade — never confirmed selling. Sources: NSE, BSE, SEBI &amp; RHP/DRHP filings.
        </span>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '9px 12px',
            borderRadius: 'var(--radius-md)',
            border: `1px solid ${feedback.type === 'ok' ? 'var(--color-accent-border)' : 'var(--color-negative-border)'}`,
            background: feedback.type === 'ok' ? 'var(--color-accent-light)' : 'var(--color-negative-soft)',
            color: feedback.type === 'ok' ? 'var(--color-accent)' : 'var(--color-negative)',
            fontSize: 12.5,
            fontWeight: 500,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {feedback.type === 'ok' && <Check size={14} />}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} style={{ border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', display: 'flex' }}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Selected IPO mini banner */}
      {dossier && (
        <Card compact>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <IpoCompanyLogo companyName={dossier.ipo.companyName} logoUrl={dossier.ipo.logoUrl} size={38} />
              <div>
                <Link to={`/ipos/${dossier.ipo.slug}`} style={{ fontWeight: 650, fontSize: 14.5, color: 'var(--color-text)' }}>
                  {dossier.ipo.companyName}
                </Link>
                <div style={{ fontSize: 11.5, color: 'var(--color-text-secondary)' }}>
                  {dossier.ipo.issueSizeCr ? `Issue ₹${dossier.ipo.issueSizeCr} Cr` : 'Issue size N/A'}
                  {dossier.ipo.listingDate ? ` · Listed ${formatDateShort(dossier.ipo.listingDate)}` : dossier.ipo.allotmentDate ? ` · Allotment ${formatDateShort(dossier.ipo.allotmentDate)}` : ''}
                  {dossier.ipo.livePrice ? ` · LTP ₹${dossier.ipo.livePrice}` : ''}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {isAdmin && (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={generateScheduleMut.isPending}
                  leftIcon={<Sparkles size={13} />}
                  onClick={() => generateScheduleMut.mutate(dossier.ipo.slug)}
                >
                  Generate Lock-in Dates
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={() => handleSelectIpo('')}>
                Clear filter
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* KPI strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 10 }}>
        <Card compact>
          <StatDisplay
            label="Anchor Entries"
            value={dossier ? dossier.anchorSummary.investorCount : (overview?.counts.anchorRecords ?? null)}
            meta={activeSummary?.totalInvestmentCr !== null && activeSummary?.totalInvestmentCr !== undefined ? `₹${activeSummary.totalInvestmentCr.toLocaleString('en-IN')} Cr` : 'Data unavailable'}
          />
        </Card>
        <Card compact>
          <StatDisplay
            label="Unlocks (30d)"
            value={dossier ? dossier.lockIns.filter((l) => l.daysUntilExpiry >= 0 && l.daysUntilExpiry <= 30).length : (overview?.counts.upcoming30d ?? null)}
            meta={overview ? `${overview.counts.upcoming90d} in 90d` : undefined}
          />
        </Card>
        <Card compact>
          <StatDisplay
            label="Top-3 Anchor Share"
            value={activeSummary?.top3ConcentrationPct !== null && activeSummary?.top3ConcentrationPct !== undefined ? `${activeSummary.top3ConcentrationPct.toFixed(1)}%` : '—'}
            meta={activeSummary?.herfindahlIndex !== null && activeSummary?.herfindahlIndex !== undefined ? `HHI ${activeSummary.herfindahlIndex.toFixed(3)}` : 'Data unavailable'}
          />
        </Card>
        <Card compact>
          <StatDisplay
            label="High Risk Flags"
            value={activeRisks.filter((r) => r.level === 'HIGH').length}
            tone={activeRisks.some((r) => r.level === 'HIGH') ? 'negative' : 'positive'}
            meta={`${activeRisks.filter((r) => r.level !== 'UNAVAILABLE').length}/4 evaluated`}
          />
        </Card>
      </div>

      {/* Main navigation tabs */}
      <Tabs
        items={[
          { id: 'overview', label: 'Overview & Risk' },
          { id: 'anchors', label: 'Anchor Investors' },
          { id: 'lockins', label: 'Lock-in Calendar' },
          { id: 'shareholding', label: 'Shareholding' },
        ]}
        activeId={tab}
        onChange={(id) => setTab(id as typeof tab)}
      />

      {overviewQuery.isError && !dossier ? (
        <ErrorState message={(overviewQuery.error as Error).message} onRetry={() => void overviewQuery.refetch()} />
      ) : null}

      {/* TAB 1: Overview & Transparent Risk Indicators */}
      {tab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 10 }}>
            {activeRisks.map((risk) => (
              <Card key={risk.id} compact>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <span style={{ fontWeight: 650, fontSize: 13 }}>{risk.title}</span>
                  <Badge tone={RISK_TONE[risk.level]}>{risk.level}</Badge>
                </div>
                <div className="tabular-nums" style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>
                  {risk.metricLabel}
                </div>
                <p style={{ fontSize: 12, color: 'var(--color-text-secondary)', lineHeight: 1.45, margin: 0 }}>
                  {risk.explanation}
                </p>
                <div style={{ marginTop: 6, fontSize: 10.5, color: 'var(--color-text-muted)' }}>
                  Rule: {risk.thresholdLabel}
                </div>
              </Card>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 12 }}>
            {activeSummary && <AnchorCategoryBarChart summary={activeSummary} />}

            <Card compact>
              <SectionHeader
                title="Upcoming Lock-in Expiries"
                action={
                  <Button variant="ghost" size="sm" onClick={() => setTab('lockins')}>
                    Full Calendar →
                  </Button>
                }
              />
              {activeNextUnlocks.length === 0 ? (
                <EmptyState
                  title="Data unavailable"
                  description={isAdmin ? 'Pick an IPO above and click Generate Lock-in Dates, or add verified filings.' : 'No upcoming verified lock-in expiry disclosures yet.'}
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {activeNextUnlocks.map((ev, idx) => (
                    <div
                      key={ev.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        padding: '9px 2px',
                        borderBottom: idx < activeNextUnlocks.length - 1 ? '1px solid var(--color-border)' : 'none',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <IpoCompanyLogo companyName={ev.companyName} logoUrl={ev.logoUrl ?? logoBySlug.get(ev.ipoSlug) ?? null} size={28} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {ev.companyName}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
                            {LOCKIN_LABELS[ev.holderCategory]} · {ev.lockInDays}d
                          </div>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div className="tabular-nums" style={{ fontSize: 12, fontWeight: 600 }}>
                          {formatDateShort(ev.expiryDate)}
                        </div>
                        <div style={{ fontSize: 10.5, color: ev.daysUntilExpiry <= 30 && ev.daysUntilExpiry >= 0 ? 'var(--color-negative)' : 'var(--color-text-muted)' }}>
                          {ev.daysUntilExpiry === 0 ? 'Today' : ev.daysUntilExpiry > 0 ? `in ${ev.daysUntilExpiry}d` : `${Math.abs(ev.daysUntilExpiry)}d ago`}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Public Source Attribution */}
          {overview && (
            <Card compact>
              <SectionHeader
                title="Verified Public Data Sources"
                action={<span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>Updated {formatTimestamp(overview.updatedAt)}</span>}
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {overview.dataSources.map((src) => (
                  <a
                    key={src.name}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '6px 10px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--color-border)',
                      fontSize: 12,
                      color: 'var(--color-accent)',
                      fontWeight: 500,
                    }}
                  >
                    {src.name} <ExternalLink size={11} />
                  </a>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: Anchor Investor Intelligence */}
      {tab === 'anchors' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', flex: 1 }}>
              <div style={{ flex: 1, minWidth: 'min(100%, 220px)', maxWidth: 340 }}>
                <SearchInput
                  value={anchorSearch}
                  onChange={(e) => { setAnchorSearch(e.target.value); setAnchorPage(1); }}
                  placeholder="Search investor or IPO…"
                />
              </div>
              <Select
                aria-label="Investor category"
                value={anchorCategory}
                onChange={(e) => { setAnchorCategory(e.target.value); setAnchorPage(1); }}
                options={[
                  { value: '', label: 'All categories' },
                  { value: 'MUTUAL_FUND', label: 'Mutual Fund' },
                  { value: 'FII', label: 'FII / FPI' },
                  { value: 'DII', label: 'DII' },
                  { value: 'INSURANCE', label: 'Insurance' },
                  { value: 'PENSION_FUND', label: 'Pension Fund' },
                  { value: 'SOVEREIGN_WEALTH', label: 'Sovereign Wealth' },
                  { value: 'AIF', label: 'AIF' },
                  { value: 'OTHER', label: 'Other' },
                ]}
              />
            </div>
            {isAdmin && (
              <Button variant="primary" size="sm" leftIcon={<Plus size={14} />} onClick={() => openAddModal('anchor')}>
                Add Anchor
              </Button>
            )}
          </div>

          {anchorsQuery.isError ? (
            <ErrorState message={(anchorsQuery.error as Error).message} onRetry={() => void anchorsQuery.refetch()} />
          ) : anchorsQuery.isLoading ? (
            <Skeleton height={220} />
          ) : (anchorsQuery.data?.data.items.length ?? 0) === 0 ? (
            <EmptyState
              title="Data unavailable"
              description="No verified anchor investor disclosures match your filter yet. Add verified NSE/BSE/SEBI anchor allocation sheets via Admin."
            />
          ) : (
            <Card compact>
              <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--color-border-strong)', textAlign: 'left', fontSize: 11, textTransform: 'uppercase', color: 'var(--color-text-secondary)' }}>
                      <th style={{ padding: '9px 8px' }}>Investor</th>
                      <th style={{ padding: '9px 8px' }}>IPO</th>
                      <th style={{ padding: '9px 8px' }}>Category</th>
                      <th style={{ padding: '9px 8px', textAlign: 'right' }}>Shares</th>
                      <th style={{ padding: '9px 8px', textAlign: 'right' }}>Price</th>
                      <th style={{ padding: '9px 8px', textAlign: 'right' }}>Amount</th>
                      <th style={{ padding: '9px 8px', textAlign: 'right' }}>% Issue</th>
                      <th style={{ padding: '9px 8px' }}>Date</th>
                      <th style={{ padding: '9px 8px' }}>Source</th>
                      {isAdmin && <th style={{ padding: '9px 8px' }} />}
                    </tr>
                  </thead>
                  <tbody>
                    {anchorsQuery.data!.data.items.map((a) => (
                      <tr key={a.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '9px 8px', fontWeight: 600, minWidth: 170 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <IpoCompanyLogo companyName={a.investorName} logoUrl={a.investorLogoUrl} size={26} />
                            <span>{a.investorName}</span>
                          </div>
                        </td>
                        <td style={{ padding: '9px 8px' }}>
                          <Link to={`/ipos/${a.ipoSlug}`} style={{ color: 'var(--color-accent)', fontWeight: 500 }}>
                            {a.companyName}
                          </Link>
                        </td>
                        <td style={{ padding: '9px 8px' }}><Badge tone="accent">{a.category.replaceAll('_', ' ')}</Badge></td>
                        <td style={{ padding: '9px 8px', textAlign: 'right' }}>{a.sharesAllocated ? a.sharesAllocated.toLocaleString('en-IN') : '—'}</td>
                        <td style={{ padding: '9px 8px', textAlign: 'right' }}>{a.allocationPrice ? `₹${a.allocationPrice}` : '—'}</td>
                        <td style={{ padding: '9px 8px', textAlign: 'right', fontWeight: 600 }}>{a.investmentAmountCr ? `₹${a.investmentAmountCr} Cr` : '—'}</td>
                        <td style={{ padding: '9px 8px', textAlign: 'right' }}>{a.pctOfTotalIssue !== null ? `${a.pctOfTotalIssue.toFixed(2)}%` : '—'}</td>
                        <td style={{ padding: '9px 8px', whiteSpace: 'nowrap' }}>{formatDateShort(a.allocationDate)}</td>
                        <td style={{ padding: '9px 8px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <Badge tone={VER_TONE[a.verificationStatus]}>{a.verificationStatus}</Badge>
                            {a.sourceUrl ? (
                              <a href={a.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: 11, color: 'var(--color-accent)', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                                Doc <ExternalLink size={10} />
                              </a>
                            ) : (
                              <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>{a.sourceName}</span>
                            )}
                          </div>
                        </td>
                        {isAdmin && (
                          <td style={{ padding: '9px 6px' }}>
                            <Button variant="ghost" size="sm" onClick={() => delAnchorMut.mutate(a.id)} aria-label="Delete anchor">
                              <Trash2 size={13} color="var(--color-negative)" />
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {anchorsQuery.data!.data.pagination.totalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, fontSize: 12 }}>
                  <span style={{ color: 'var(--color-text-muted)' }}>
                    Page {anchorsQuery.data!.data.pagination.page} of {anchorsQuery.data!.data.pagination.totalPages}
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Button size="sm" variant="secondary" disabled={anchorPage <= 1} onClick={() => setAnchorPage((p) => p - 1)}>Prev</Button>
                    <Button size="sm" variant="secondary" disabled={anchorPage >= anchorsQuery.data!.data.pagination.totalPages} onClick={() => setAnchorPage((p) => p + 1)}>Next</Button>
                  </div>
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {/* TAB 3: Lock-in Expiry Calendar */}
      {tab === 'lockins' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              {([['all', 'All'], ['30', '30d'], ['90', '90d'], ['365', '1Y']] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => { setLockInWindow(key); setLockInPage(1); }}
                  style={{
                    border: `1px solid ${lockInWindow === key ? 'var(--color-accent-border)' : 'var(--color-border)'}`,
                    background: lockInWindow === key ? 'var(--color-accent-light)' : 'var(--color-surface)',
                    color: lockInWindow === key ? 'var(--color-accent)' : 'var(--color-text-secondary)',
                    borderRadius: 'var(--radius-full)',
                    padding: '5px 11px',
                    fontSize: 12,
                    fontWeight: lockInWindow === key ? 600 : 500,
                    cursor: 'pointer',
                  }}
                >
                  {label}
                </button>
              ))}
              <Select
                aria-label="Lock-in category"
                value={lockInCategory}
                onChange={(e) => { setLockInCategory(e.target.value); setLockInPage(1); }}
                options={[
                  { value: '', label: 'All holders' },
                  { value: 'ANCHOR_30D', label: 'Anchor 30d' },
                  { value: 'ANCHOR_90D', label: 'Anchor 90d' },
                  { value: 'PRE_IPO_NON_PROMOTER_6M', label: 'Pre-IPO 6m' },
                  { value: 'PROMOTER_18M', label: 'Promoter 18m' },
                  { value: 'PROMOTER_3Y', label: 'Promoter 3y' },
                  { value: 'OTHER_CUSTOM', label: 'Custom' },
                ]}
              />
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <Input type="date" aria-label="From date" value={lockInFrom} onChange={(e) => setLockInFrom(e.target.value)} />
              <Input type="date" aria-label="To date" value={lockInTo} onChange={(e) => setLockInTo(e.target.value)} />
              {isAdmin && (
                <Button variant="primary" size="sm" leftIcon={<Plus size={14} />} onClick={() => openAddModal('lockin')}>
                  Add Expiry
                </Button>
              )}
            </div>
          </div>

          <SearchInput
            value={lockInSearch}
            onChange={(e) => { setLockInSearch(e.target.value); setLockInPage(1); }}
            placeholder="Filter calendar by company or holder label…"
          />

          {lockInsQuery.data?.data.items && lockInsQuery.data.data.items.length > 0 && (
            <LockInOverhangChart events={lockInsQuery.data.data.items} />
          )}

          {lockInsQuery.isError ? (
            <ErrorState message={(lockInsQuery.error as Error).message} onRetry={() => void lockInsQuery.refetch()} />
          ) : lockInsQuery.isLoading ? (
            <Skeleton height={220} />
          ) : (lockInsQuery.data?.data.items.length ?? 0) === 0 ? (
            <EmptyState
              icon={<CalendarClock size={22} color="var(--color-text-muted)" />}
              title="No lock-in events scheduled"
              description={isAdmin ? 'Select an IPO and click Generate Lock-in Dates to populate SEBI milestone dates.' : 'Verified expiry events appear here as filings are published.'}
            />
          ) : (
            <Card compact>
              <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--color-border-strong)', textAlign: 'left', fontSize: 11, textTransform: 'uppercase', color: 'var(--color-text-secondary)' }}>
                      <th style={{ padding: '9px 8px' }}>Expiry Date</th>
                      <th style={{ padding: '9px 8px' }}>Company</th>
                      <th style={{ padding: '9px 8px' }}>Holder / Rule</th>
                      <th style={{ padding: '9px 8px', textAlign: 'right' }}>Shares Eligible</th>
                      <th style={{ padding: '9px 8px', textAlign: 'right' }}>% Equity</th>
                      <th style={{ padding: '9px 8px', textAlign: 'right' }}>Est. Overhang</th>
                      <th style={{ padding: '9px 8px' }}>Status</th>
                      {isAdmin && <th style={{ padding: '9px 8px' }} />}
                    </tr>
                  </thead>
                  <tbody>
                    {lockInsQuery.data!.data.items.map((ev) => (
                      <tr key={ev.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '9px 8px', whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: 650 }}>{formatDateShort(ev.expiryDate)}</div>
                          <div style={{ fontSize: 10.5, color: ev.daysUntilExpiry <= 30 && ev.daysUntilExpiry >= 0 ? 'var(--color-negative)' : 'var(--color-text-muted)' }}>
                            {ev.daysUntilExpiry === 0 ? 'Today' : ev.daysUntilExpiry > 0 ? `in ${ev.daysUntilExpiry}d` : `Unlocked ${Math.abs(ev.daysUntilExpiry)}d ago`}
                          </div>
                        </td>
                        <td style={{ padding: '9px 8px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <IpoCompanyLogo companyName={ev.companyName} logoUrl={ev.logoUrl ?? logoBySlug.get(ev.ipoSlug) ?? null} size={26} />
                            <Link to={`/ipos/${ev.ipoSlug}`} style={{ fontWeight: 600, color: 'var(--color-text)' }}>
                              {ev.companyName}
                            </Link>
                          </div>
                        </td>
                        <td style={{ padding: '9px 8px' }}>
                          <div>{ev.holderLabel}</div>
                          <div style={{ fontSize: 10.5, color: 'var(--color-text-muted)' }}>{LOCKIN_LABELS[ev.holderCategory]} · {ev.lockInDays}d from {ev.baseDate}</div>
                        </td>
                        <td style={{ padding: '9px 8px', textAlign: 'right' }}>{ev.sharesUnlocking ? ev.sharesUnlocking.toLocaleString('en-IN') : '—'}</td>
                        <td style={{ padding: '9px 8px', textAlign: 'right', fontWeight: 600 }}>{ev.pctOfOutstandingShares !== null ? `${ev.pctOfOutstandingShares.toFixed(2)}%` : '—'}</td>
                        <td style={{ padding: '9px 8px', textAlign: 'right' }}>
                          {ev.estimatedOverhangCr !== null ? (
                            <div>
                              <div style={{ fontWeight: 600 }}>₹{ev.estimatedOverhangCr.toLocaleString('en-IN')} Cr</div>
                              <div style={{ fontSize: 10, color: 'var(--color-text-muted)' }}>Eligible only · {ev.referencePriceSource === 'LIVE_MARKET' ? 'LTP' : 'Issue'}</div>
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td style={{ padding: '9px 8px' }}>
                          <Badge tone={VER_TONE[ev.verificationStatus]}>{ev.verificationStatus}</Badge>
                        </td>
                        {isAdmin && (
                          <td style={{ padding: '9px 6px' }}>
                            <Button variant="ghost" size="sm" onClick={() => delLockInMut.mutate(ev.id)} aria-label="Delete lock-in">
                              <Trash2 size={13} color="var(--color-negative)" />
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 10, fontSize: 11, color: 'var(--color-text-muted)' }}>
                <AlertTriangle size={12} />
                Expiry date = eligible to sell, not a confirmed sale. Actual sales require exchange bulk/block or SAST disclosures.
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TAB 4: Institutional Shareholding Analysis */}
      {tab === 'shareholding' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <span style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
              {selectedSlug
                ? `Viewing shareholding disclosures for ${dossier?.ipo.companyName ?? selectedSlug}`
                : 'Select an IPO from the dropdown above to compare Pre-IPO vs Post-IPO shareholding.'}
            </span>
            {isAdmin && (
              <Button variant="primary" size="sm" leftIcon={<Plus size={14} />} onClick={() => openAddModal('shareholding')}>
                Add Snapshot
              </Button>
            )}
          </div>

          {!selectedSlug ? (
            <EmptyState
              title="Choose an IPO to analyze shareholding"
              description="Use the IPO dropdown at the top-right to compare Promoter, FII, DII, and Public holdings across Pre-IPO, Post-IPO, and quarterly filings."
            />
          ) : dossierQuery.isLoading ? (
            <Skeleton height={240} />
          ) : (
            <>
              <ShareholdingComparisonChart rows={dossier?.shareholding ?? []} />
              {(dossier?.shareholding.length ?? 0) > 0 && (
                <Card compact>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--color-border-strong)', textAlign: 'left', fontSize: 11, textTransform: 'uppercase', color: 'var(--color-text-secondary)' }}>
                          <th style={{ padding: '9px 8px' }}>Period</th>
                          <th style={{ padding: '9px 8px', textAlign: 'right' }}>Promoter %</th>
                          <th style={{ padding: '9px 8px', textAlign: 'right' }}>FII %</th>
                          <th style={{ padding: '9px 8px', textAlign: 'right' }}>DII %</th>
                          <th style={{ padding: '9px 8px', textAlign: 'right' }}>Public %</th>
                          <th style={{ padding: '9px 8px' }}>Source</th>
                          {isAdmin && <th style={{ padding: '9px 8px' }} />}
                        </tr>
                      </thead>
                      <tbody>
                        {dossier!.shareholding.map((s) => (
                          <tr key={s.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                            <td style={{ padding: '9px 8px', fontWeight: 600 }}>{s.periodLabel} <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>({formatDateShort(s.periodDate)})</span></td>
                            <td style={{ padding: '9px 8px', textAlign: 'right' }}>{s.promoterPct !== null ? `${s.promoterPct.toFixed(2)}%` : '—'}</td>
                            <td style={{ padding: '9px 8px', textAlign: 'right' }}>{s.fiiPct !== null ? `${s.fiiPct.toFixed(2)}%` : '—'}</td>
                            <td style={{ padding: '9px 8px', textAlign: 'right' }}>{s.diiPct !== null ? `${s.diiPct.toFixed(2)}%` : '—'}</td>
                            <td style={{ padding: '9px 8px', textAlign: 'right' }}>{s.publicPct !== null ? `${s.publicPct.toFixed(2)}%` : '—'}</td>
                            <td style={{ padding: '9px 8px' }}>
                              <Badge tone={VER_TONE[s.verificationStatus]}>{s.verificationStatus}</Badge>
                              <span style={{ fontSize: 11, color: 'var(--color-text-muted)', marginLeft: 6 }}>{s.sourceName}</span>
                            </td>
                            {isAdmin && (
                              <td style={{ padding: '9px 6px' }}>
                                {!s.id.startsWith('bridge-') && (
                                  <Button variant="ghost" size="sm" onClick={() => delShMut.mutate(s.id)} aria-label="Delete snapshot">
                                    <Trash2 size={13} color="var(--color-negative)" />
                                  </Button>
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      )}

      {/* Admin Create Modal */}
      <Modal
        open={Boolean(modalKind)}
        title={
          modalKind === 'anchor'
            ? 'Add Anchor Investor Allocation'
            : modalKind === 'lockin'
              ? 'Add Lock-in Expiry Event'
              : 'Add Shareholding Snapshot'
        }
        onClose={() => setModalKind(null)}
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (modalKind === 'anchor') saveAnchorMut.mutate();
            else if (modalKind === 'lockin') saveLockInMut.mutate();
            else saveShareholdingMut.mutate();
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <Select
            label="IPO"
            value={fSlug}
            onChange={(e) => setFSlug(e.target.value)}
            options={ipoOptions.map((i) => ({ value: i.slug, label: i.companyName }))}
          />

          {modalKind === 'anchor' && (
            <>
              <Input label="Investor Name" value={fName} onChange={(e) => setFName(e.target.value)} required placeholder="HDFC Mutual Fund" />
              <Select
                label="Category"
                value={fCat}
                onChange={(e) => setFCat(e.target.value as AnchorCategory)}
                options={[
                  { value: 'MUTUAL_FUND', label: 'Mutual Fund' },
                  { value: 'FII', label: 'FII / FPI' },
                  { value: 'DII', label: 'DII' },
                  { value: 'INSURANCE', label: 'Insurance' },
                  { value: 'PENSION_FUND', label: 'Pension Fund' },
                  { value: 'SOVEREIGN_WEALTH', label: 'Sovereign Wealth' },
                  { value: 'AIF', label: 'AIF' },
                  { value: 'OTHER', label: 'Other' },
                ]}
              />
              <Input label="Shares Allocated" type="number" value={fShares} onChange={(e) => setFShares(e.target.value)} />
              <Input label="Allocation Price (₹)" type="number" step="any" value={fPrice} onChange={(e) => setFPrice(e.target.value)} />
              <Input label="Investment Amount (₹ Cr)" type="number" step="any" value={fAmountCr} onChange={(e) => setFAmountCr(e.target.value)} />
            </>
          )}

          {modalKind === 'lockin' && (
            <>
              <Select
                label="Holder Rule"
                value={lCat}
                onChange={(e) => {
                  const val = e.target.value as LockInCategory;
                  setLCat(val);
                  const d = val === 'ANCHOR_30D' ? '30' : val === 'ANCHOR_90D' ? '90' : val === 'PRE_IPO_NON_PROMOTER_6M' ? '180' : val === 'PROMOTER_18M' ? '548' : val === 'PROMOTER_3Y' ? '1095' : '90';
                  setLDays(d);
                }}
                options={[
                  { value: 'ANCHOR_30D', label: 'Anchor 30 days' },
                  { value: 'ANCHOR_90D', label: 'Anchor 90 days' },
                  { value: 'PRE_IPO_NON_PROMOTER_6M', label: 'Pre-IPO Non-Promoter (6m)' },
                  { value: 'PROMOTER_18M', label: 'Promoter (18m)' },
                  { value: 'PROMOTER_3Y', label: 'Promoter (3y)' },
                  { value: 'OTHER_CUSTOM', label: 'Custom duration' },
                ]}
              />
              <Input label="Holder Label" value={lLabel} onChange={(e) => setLLabel(e.target.value)} required />
              <Input label="Lock-in Duration (days)" type="number" min={1} value={lDays} onChange={(e) => setLDays(e.target.value)} required />
              <Input label="Shares Unlocking (optional)" type="number" value={fShares} onChange={(e) => setFShares(e.target.value)} />
              <Input label="Total Outstanding Shares (optional)" type="number" value={lTotalShares} onChange={(e) => setLTotalShares(e.target.value)} />
              <Input label="Reference Issue Price (₹)" type="number" step="any" value={fPrice} onChange={(e) => setFPrice(e.target.value)} />
            </>
          )}

          {modalKind === 'shareholding' && (
            <>
              <Input label="Period Label" value={sPeriod} onChange={(e) => setSPeriod(e.target.value)} required placeholder="Pre-IPO / Post-IPO / Q1 FY27" />
              <Input label="Promoter %" type="number" step="any" value={sProm} onChange={(e) => setSProm(e.target.value)} />
              <Input label="FII %" type="number" step="any" value={sFii} onChange={(e) => setSFii(e.target.value)} />
              <Input label="DII %" type="number" step="any" value={sDii} onChange={(e) => setSDii(e.target.value)} />
              <Input label="Public %" type="number" step="any" value={sPub} onChange={(e) => setSPub(e.target.value)} />
            </>
          )}

          <Input label={modalKind === 'lockin' ? 'Base Date (Allotment/Listing)' : 'Disclosure Date'} type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} required />
          <Input label="Source Name" value={fSource} onChange={(e) => setFSource(e.target.value)} required placeholder="NSE Filing / RHP" />
          <Input label="Source Document URL (optional)" type="url" value={fSourceUrl} onChange={(e) => setFSourceUrl(e.target.value)} placeholder="https://www.nseindia.com/..." />
          <Select
            label="Verification Status"
            value={fVer}
            onChange={(e) => setFVer(e.target.value as VerificationStatus)}
            options={[
              { value: 'VERIFIED', label: 'VERIFIED' },
              { value: 'PENDING_REVIEW', label: 'PENDING_REVIEW' },
              { value: 'UNVERIFIED', label: 'UNVERIFIED' },
            ]}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <Button type="button" variant="secondary" onClick={() => setModalKind(null)}>Cancel</Button>
            <Button
              type="submit"
              variant="primary"
              loading={saveAnchorMut.isPending || saveLockInMut.isPending || saveShareholdingMut.isPending}
            >
              Save Record
            </Button>
          </div>
        </form>
      </Modal>
    </motion.div>
  );
}
