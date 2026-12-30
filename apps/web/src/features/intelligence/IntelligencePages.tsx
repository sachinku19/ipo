import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  BrainCircuit,
  ChevronRight,
  Database,
  Download,
  FileText,
  Filter,
  History,
  Home,
  Info,
  Layers,
  Plus,
  Scale,
  ShieldCheck,
  TrendingUp,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchIpoList } from '../../services/ipoService';
import {
  compareIpos,
  fetchHistoricalBacktest,
  fetchIntelligenceOverview,
  fetchIntelligenceReports,
  fetchIpoIntelligence,
  fetchPersonalizedInsights,
  fetchSectorAnalytics,
  generateIntelligenceReport,
  updatePersonalizedStatus,
} from '../../services/intelligenceService';
import { formatExchange } from '../../lib/format';
import { SeoHead } from '../../components/seo/SeoHead';
import { ShareButton } from '../../components/seo/ShareButton';
import { IpoCompanyLogo } from '../../components/ipo';
import {
  AnomalyIndicator,
  ConfidenceLabel,
  InsightCard,
  ReportPreview,
  ResearchScoreBreakdown,
} from '../../components/intelligence/IntelligenceBlocks';
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton } from '../../components/ui';
import styles from './IntelligencePages.module.css';
import compareStyles from './AdvancedComparePage.module.css';

export function IntelligenceDashboardPage() {
  const ovQuery = useQuery({ queryKey: ['intel-overview'], queryFn: fetchIntelligenceOverview });
  const iposQuery = useQuery({ queryKey: ['intel-ipos'], queryFn: () => fetchIpoList({ page: 1, limit: 50 }) });
  const [selectedSlug, setSelectedSlug] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const allIpos = iposQuery.data?.data ?? [];
  const scoreSlug = selectedSlug || allIpos[0]?.slug || '';
  const scoreQuery = useQuery({
    queryKey: ['intel-ipo-score', scoreSlug],
    queryFn: () => fetchIpoIntelligence(scoreSlug),
    enabled: Boolean(scoreSlug),
  });

  const logoBySlug = useMemo(() => {
    const map = new Map<string, string | null>();
    allIpos.forEach((ipo) => {
      map.set(ipo.slug, ipo.logoUrl ?? null);
    });
    return map;
  }, [allIpos]);

  const ov = ovQuery.data?.data;

  const categories = useMemo(() => {
    const set = new Set<string>();
    (ov?.insights ?? []).forEach((ins) => set.add(ins.category));
    return Array.from(set).sort();
  }, [ov?.insights]);

  const filteredInsights = useMemo(() => {
    const list = ov?.insights ?? [];
    if (categoryFilter === 'ALL') return list;
    return list.filter((ins) => ins.category === categoryFilter);
  }, [ov?.insights, categoryFilter]);

  if (ovQuery.isLoading) return <Skeleton height={240} />;

  const engineOnline = ov?.analyticsServiceStatus === 'ONLINE';

  return (
    <div className={styles.stack}>
      <SeoHead
        title="Advanced Intelligence Centre"
        description="Deterministic anomaly detection, explainable 7-dimension research scoring, sector analytics, and evidence-backed IPO insights."
        canonicalPath="/intelligence"
      />

      {/* Breadcrumb */}
      <nav className={styles.breadcrumb} aria-label="Breadcrumb">
        <Link to={ROUTE_PATHS.overview}>
          <Home size={13} aria-hidden="true" />
        </Link>
        <ChevronRight size={12} aria-hidden="true" />
        <Link to={ROUTE_PATHS.overview}>Dashboard</Link>
        <ChevronRight size={12} aria-hidden="true" />
        <span className={styles.breadcrumbCurrent}>Intelligence Centre</span>
      </nav>

      {/* Header */}
      <div className={styles.headerBar}>
        <div className={styles.headerLeft}>
          <span className={styles.headerIcon} aria-hidden="true">
            <BrainCircuit size={22} strokeWidth={2} />
          </span>
          <div>
            <h1 className={styles.headerTitle}>IPOVISTA Intelligence Centre</h1>
            <p className={styles.headerSub}>
              AI-powered research, data analysis, and actionable insights for IPOs and listed companies.
            </p>
          </div>
        </div>

        <div className={styles.headerActions}>
          <span className={`${styles.enginePill} ${!engineOnline ? styles.enginePillOffline : ''}`}>
            <span className={styles.engineDot} aria-hidden="true" />
            Python Engine: {ov?.analyticsServiceStatus ?? 'UNKNOWN'}
          </span>
          <Link to={ROUTE_PATHS.compareAdvanced}>
            <Button size="sm" variant="secondary" leftIcon={<Scale size={13} />}>
              Compare IPOs
            </Button>
          </Link>
          <Link to={ROUTE_PATHS.intelligenceReports}>
            <Button size="sm" variant="primary" leftIcon={<FileText size={13} />}>
              Report Generator
            </Button>
          </Link>
        </div>
      </div>

      {/* 4 KPI Cards (real counts only — zero fabricated % deltas) */}
      {ov && (
        <div className={styles.kpiGrid}>
          <div className={`${styles.kpiCard} ${styles.kpiPositive}`}>
            <Database size={22} color="var(--color-positive)" strokeWidth={1.9} aria-hidden="true" />
            <div className={styles.kpiBody}>
              <span className={styles.kpiLabel}>Records Analyzed</span>
              <div className={styles.kpiValueRow}>
                <span className={styles.kpiValue}>{ov.summary.totalRecordsAnalyzed}</span>
                <span className={styles.kpiTag}>Live store</span>
              </div>
            </div>
          </div>

          <div className={`${styles.kpiCard} ${styles.kpiPositive}`}>
            <ShieldCheck size={22} color="var(--color-positive)" strokeWidth={1.9} aria-hidden="true" />
            <div className={styles.kpiBody}>
              <span className={styles.kpiLabel}>Official Records</span>
              <div className={styles.kpiValueRow}>
                <span className={styles.kpiValue}>{ov.summary.officialCount}</span>
                <span className={styles.kpiTag}>Verified</span>
              </div>
            </div>
          </div>

          <div className={`${styles.kpiCard} ${styles.kpiNegative}`}>
            <AlertTriangle size={22} color="var(--color-negative)" strokeWidth={1.9} aria-hidden="true" />
            <div className={styles.kpiBody}>
              <span className={styles.kpiLabel}>Anomalies Detected</span>
              <div className={styles.kpiValueRow}>
                <span className={styles.kpiValue}>{ov.summary.anomaliesDetected}</span>
                <span className={styles.kpiTag}>Flagged</span>
              </div>
            </div>
          </div>

          <div className={`${styles.kpiCard} ${styles.kpiAccent}`}>
            <BarChart3 size={22} color="var(--color-accent)" strokeWidth={1.9} aria-hidden="true" />
            <div className={styles.kpiBody}>
              <span className={styles.kpiLabel}>Insights Generated</span>
              <div className={styles.kpiValueRow}>
                <span className={styles.kpiValue}>{ov.summary.insightsGenerated}</span>
                <span className={styles.kpiTag}>Evidence-backed</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Pills + Category Filter */}
      <div className={styles.navRow}>
        <div className={styles.navTabs}>
          <Link to={ROUTE_PATHS.intelligenceSectors} className={`${styles.navPill} ${styles.navPillPrimary}`}>
            <Layers size={14} aria-hidden="true" /> Sector Intelligence
          </Link>
          <Link to={ROUTE_PATHS.intelligenceHistorical} className={styles.navPill}>
            <History size={14} aria-hidden="true" /> Historical Backtesting
          </Link>
          <Link to={ROUTE_PATHS.intelligencePersonalized} className={styles.navPill}>
            <UserRound size={14} aria-hidden="true" /> Personalized Insights
          </Link>
        </div>

        <label className={styles.filterSelectWrap}>
          <Filter size={13} aria-hidden="true" />
          <select
            className={styles.filterSelect}
            aria-label="Filter insights by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="ALL">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Detected Insights (4-Column Grid) */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className={styles.sectionHead}>
          <div className={styles.sectionTitleWrap}>
            <span className={styles.sectionBar} aria-hidden="true" />
            <div>
              <h2 className={styles.sectionTitle}>Detected Insights</h2>
              <p className={styles.sectionSub}>
                Key findings and meaningful changes from recent IPO data and market activity.
              </p>
            </div>
          </div>
        </div>

        {filteredInsights.length > 0 ? (
          <div className={styles.insightsGrid}>
            {filteredInsights.map((ins) => (
              <InsightCard
                key={ins.id}
                insight={ins}
                logoUrl={ins.ipoSlug ? logoBySlug.get(ins.ipoSlug) : null}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No insights match this filter"
            description="Select All Categories or connect official exchange filings."
          />
        )}
      </section>

      {/* Statistical Anomaly Observations */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className={styles.sectionTitleWrap}>
          <span className={styles.sectionBar} style={{ background: 'var(--color-negative)' }} aria-hidden="true" />
          <h2 className={styles.sectionTitle}>Statistical Anomaly Observations</h2>
        </div>
        {ov && ov.anomalies.length > 0 ? (
          <div className={styles.twoColGrid}>
            {ov.anomalies.map((a) => <AnomalyIndicator key={a.id} anomaly={a} />)}
          </div>
        ) : (
          <Card compact>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary)' }}>
              No statistical anomalies exceeded deterministic thresholds on currently stored records.
            </p>
          </Card>
        )}
      </section>

      {/* Explainable 7-Dimension Research Score */}
      {scoreQuery.data?.data?.scores && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div className={styles.sectionTitleWrap}>
              <span className={styles.sectionBar} aria-hidden="true" />
              <h2 className={styles.sectionTitle}>Explainable 7-Dimension Research Score</h2>
            </div>
            <select
              value={scoreSlug}
              onChange={(e) => setSelectedSlug(e.target.value)}
              style={{
                padding: '6px 10px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--color-border)',
                background: 'var(--color-surface)',
                color: 'var(--color-text)',
                fontSize: 12.5,
              }}
            >
              {allIpos.map((i) => <option key={i.slug} value={i.slug}>{i.companyName}</option>)}
            </select>
          </div>
          <ResearchScoreBreakdown result={scoreQuery.data.data.scores} />
        </section>
      )}
    </div>
  );
}

function parseNumericCell(raw: string | number | null | undefined): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[₹,×x%\s]/gi, '');
  if (!cleaned || cleaned === '—' || cleaned === '-' || cleaned === 'N/A') return null;
  if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function shortName(name: string): string {
  const words = name.replace(/\s+(Limited|Ltd\.?)$/i, '').trim().split(/\s+/);
  return words.slice(0, 2).join(' ');
}

export function AdvancedComparePage() {
  const iposQuery = useQuery({
    queryKey: ['compare-ipos-list'],
    queryFn: () => fetchIpoList({ page: 1, limit: 50, sortBy: 'openDate', sortOrder: 'desc' }),
  });
  const [selected, setSelected] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [activeGroup, setActiveGroup] = useState<string>('ALL');

  const compareMut = useMutation({ mutationFn: (slugs: string[]) => compareIpos(slugs) });
  const result = compareMut.data?.data;

  const allIpos = iposQuery.data?.data ?? [];

  const ipoBySlug = useMemo(() => {
    const map = new Map<string, (typeof allIpos)[number]>();
    allIpos.forEach((i) => map.set(i.slug, i));
    return map;
  }, [allIpos]);

  // Auto-select top 4 IPOs so page opens straight into a live side-by-side matrix
  useEffect(() => {
    if (selected.length === 0 && allIpos.length >= 2) {
      setSelected(allIpos.slice(0, Math.min(4, allIpos.length)).map((i) => i.slug));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allIpos.length]);

  // Auto-run comparison whenever selection changes
  useEffect(() => {
    if (selected.length >= 2) {
      compareMut.mutate(selected);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected.join(',')]);

  const removeIpo = (slug: string) => {
    setSelected((prev) => prev.filter((x) => x !== slug));
  };

  const addIpo = (slug: string) => {
    setSelected((prev) => (prev.includes(slug) || prev.length >= 5 ? prev : [...prev, slug]));
    setPickerOpen(false);
    setPickerSearch('');
  };

  const availableOptions = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return allIpos.filter((i) => {
      if (selected.includes(i.slug)) return false;
      if (!q) return true;
      return i.companyName.toLowerCase().includes(q) || (i.symbol ?? '').toLowerCase().includes(q);
    });
  }, [allIpos, selected, pickerSearch]);

  const groups = useMemo(() => {
    const set = new Set<string>();
    (result?.rows ?? []).forEach((r) => set.add(r.group));
    return Array.from(set);
  }, [result?.rows]);

  const filteredRows = useMemo(() => {
    const list = result?.rows ?? [];
    if (activeGroup === 'ALL') return list;
    return list.filter((r) => r.group === activeGroup);
  }, [result?.rows, activeGroup]);

  const groupIcon = (g: string) => {
    const key = g.toLowerCase();
    if (key.includes('financ')) return <Layers size={13} aria-hidden="true" />;
    if (key.includes('valu')) return <TrendingUp size={13} aria-hidden="true" />;
    if (key.includes('sub') || key.includes('demand')) return <Users size={13} aria-hidden="true" />;
    if (key.includes('list') || key.includes('gmp')) return <BarChart3 size={13} aria-hidden="true" />;
    return <BarChart3 size={13} aria-hidden="true" />;
  };

  const exportCsv = () => {
    if (!result) return;
    const header = ['Metric', 'Group', 'Unit', ...result.ipos.map((i) => `"${i.companyName.replace(/"/g, '""')}"`)].join(',');
    const rows = result.rows.map((r) =>
      [`"${r.metric}"`, r.group, r.unit, ...result.ipos.map((i) => `"${r.values[i.slug] ?? 'N/A'}"`)].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ipovista-comparison.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={compareStyles.stack}>
      <SeoHead
        title="Advanced IPO Comparison"
        description="Compare up to 5 Indian IPOs side by side across fundamentals, structure, valuation, and market signals."
        canonicalPath="/compare/advanced"
      />

      {/* Selected IPOs Top Bar */}
      <div className={compareStyles.selectedBar}>
        <div className={compareStyles.selectedLeft}>
          <span className={compareStyles.selectedLabel}>Selected IPOs ({selected.length}/5)</span>
          {selected.map((slug) => {
            const ipo = ipoBySlug.get(slug);
            const name = ipo?.companyName ?? slug;
            return (
              <span key={slug} className={compareStyles.ipoChip} title={name}>
                <IpoCompanyLogo companyName={name} logoUrl={ipo?.logoUrl} size={20} />
                <span className={compareStyles.ipoChipName}>{shortName(name)}</span>
                <button
                  type="button"
                  className={compareStyles.chipClose}
                  aria-label={`Remove ${name}`}
                  onClick={() => removeIpo(slug)}
                >
                  <X size={12} />
                </button>
              </span>
            );
          })}
        </div>

        <div className={compareStyles.addWrap}>
          <button
            type="button"
            className={compareStyles.addBtn}
            disabled={selected.length >= 5 || availableOptions.length === 0}
            onClick={() => setPickerOpen((v) => !v)}
          >
            <Plus size={14} strokeWidth={2.4} /> Add IPO
          </button>

          {pickerOpen && (
            <div className={compareStyles.pickerPopover} role="dialog" aria-label="Add IPO to comparison">
              <input
                type="text"
                autoFocus
                className={compareStyles.pickerSearch}
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Search company or symbol…"
              />
              <div className={compareStyles.pickerList}>
                {availableOptions.length === 0 ? (
                  <div style={{ padding: 10, fontSize: 12, color: 'var(--color-text-muted)', textAlign: 'center' }}>
                    No matching IPOs
                  </div>
                ) : (
                  availableOptions.slice(0, 20).map((ipo) => (
                    <button
                      key={ipo.slug}
                      type="button"
                      className={compareStyles.pickerOption}
                      onClick={() => addIpo(ipo.slug)}
                    >
                      <span className={compareStyles.pickerOptionLeft}>
                        <IpoCompanyLogo companyName={ipo.companyName} logoUrl={ipo.logoUrl} size={24} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {ipo.companyName}
                        </span>
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--color-text-muted)', flexShrink: 0 }}>
                        {ipo.status}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Category Tabs + Actions */}
      <div className={compareStyles.tabsRow}>
        <div className={compareStyles.tabsGroup} role="tablist" aria-label="Comparison metric groups">
          <button
            type="button"
            role="tab"
            aria-selected={activeGroup === 'ALL'}
            className={`${compareStyles.tabBtn} ${activeGroup === 'ALL' ? compareStyles.tabBtnActive : ''}`}
            onClick={() => setActiveGroup('ALL')}
          >
            <BarChart3 size={13} aria-hidden="true" /> Key Metrics
          </button>
          {groups.map((g) => (
            <button
              key={g}
              type="button"
              role="tab"
              aria-selected={activeGroup === g}
              className={`${compareStyles.tabBtn} ${activeGroup === g ? compareStyles.tabBtnActive : ''}`}
              onClick={() => setActiveGroup(g)}
            >
              {groupIcon(g)} {g.charAt(0) + g.slice(1).toLowerCase()}
            </button>
          ))}
        </div>

        <div className={compareStyles.actionsGroup}>
          <Button size="sm" variant="secondary" leftIcon={<Download size={13} />} disabled={!result} onClick={exportCsv}>
            Export
          </Button>
          <ShareButton title="IPOVISTA IPO Comparison" path={ROUTE_PATHS.compareAdvanced} />
        </div>
      </div>

      {/* Comparison Matrix */}
      {selected.length < 2 ? (
        <EmptyState
          title="Select at least 2 IPOs to compare"
          description="Click + Add IPO above to build a side-by-side comparison matrix."
        />
      ) : compareMut.isPending && !result ? (
        <Skeleton height={320} />
      ) : result ? (
        <div className={compareStyles.matrixCard}>
          <div className={compareStyles.tableWrap}>
            <table className={compareStyles.table}>
              <thead>
                <tr>
                  <th className={compareStyles.metricTh}>Metric</th>
                  {result.ipos.map((i) => {
                    const rec = ipoBySlug.get(i.slug);
                    return (
                      <th key={i.slug} className={compareStyles.ipoHeaderCell}>
                        <div className={compareStyles.ipoHeaderInner}>
                          <IpoCompanyLogo companyName={i.companyName} logoUrl={rec?.logoUrl} size={32} />
                          <div className={compareStyles.ipoHeaderText}>
                            <Link to={`/ipos/${i.slug}`} className={compareStyles.ipoHeaderName}>
                              {i.companyName}
                            </Link>
                            <span className={compareStyles.ipoHeaderSub}>
                              {rec ? formatExchange(rec.exchange) : 'NSE/BSE'} · {i.category === 'SME' ? 'SME' : 'Mainboard'}
                            </span>
                          </div>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((r) => {
                  const nums = result.ipos.map((i) => parseNumericCell(r.values[i.slug]));
                  const validNums = nums.filter((v): v is number => v !== null);
                  const maxVal = validNums.length >= 2 ? Math.max(...validNums) : null;
                  const minVal = validNums.length >= 2 ? Math.min(...validNums) : null;
                  const canHighlight = maxVal !== null && minVal !== null && maxVal !== minVal;

                  return (
                    <tr key={`${r.group}-${r.metric}`}>
                      <td className={compareStyles.metricTd}>
                        <span className={compareStyles.metricLabelWrap}>
                          <span>{r.metric}</span>
                          {r.unit && r.unit !== 'text' && (
                            <span className={compareStyles.metricUnit}>({r.unit})</span>
                          )}
                          <Info size={12} color="var(--color-text-muted)" aria-hidden="true" />
                        </span>
                      </td>
                      {result.ipos.map((i, idx) => {
                        const rawVal = r.values[i.slug];
                        const num = nums[idx];
                        const isEmpty = rawVal === null || rawVal === undefined || rawVal === '' || rawVal === 'N/A';
                        const cls = isEmpty
                          ? compareStyles.valEmpty
                          : canHighlight && num === maxVal
                            ? compareStyles.valHigh
                            : canHighlight && num === minVal
                              ? compareStyles.valLow
                              : '';

                        return (
                          <td key={i.slug}>
                            <span className={`${compareStyles.valInner} ${cls}`}>
                              {isEmpty ? '—' : rawVal}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {result.comparabilityNotes.length > 0 && (
            <div className={compareStyles.notesBlock}>
              <ul className={compareStyles.notesList}>
                {result.comparabilityNotes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function HistoricalPerformancePage() {
  const query = useQuery({ queryKey: ['intel-backtest'], queryFn: fetchHistoricalBacktest });
  const data = query.data?.data;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <SeoHead title="Historical Listing Performance & Backtesting" description="Chronological IPO backtesting with strict anti-leakage controls and sample transparency." canonicalPath="/intelligence/historical-performance" />
      <PageHeader title="Historical Listing Performance" description="Past IPO listing gains and outcomes." />
      {query.isLoading || !data ? (
        <Skeleton height={180} />
      ) : (
        <Card compact>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
            <Badge tone={data.status === 'COMPLETED' ? 'positive' : 'neutral'}>{data.status}</Badge>
            <Badge tone={data.leakageCheckPassed ? 'positive' : 'negative'}>
              Anti-leakage: {data.leakageCheckPassed ? 'PASS' : 'FAIL'}
            </Badge>
          </div>
          <p style={{ margin: '0 0 8px', fontSize: 13 }}>Sample size: <strong>{data.sampleSize}</strong> · {data.splitPolicy}</p>
          <p style={{ margin: '0 0 8px', fontSize: 13, color: 'var(--color-text-secondary)' }}>{data.benchmarkNote}</p>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: 'var(--color-text-secondary)' }}>
            {data.limitations.map((l) => <li key={l}>{l}</li>)}
          </ul>
        </Card>
      )}
    </div>
  );
}

export function SectorIntelligencePage() {
  const [includeFixtures, setIncludeFixtures] = useState(false);
  const query = useQuery({
    queryKey: ['intel-sectors', includeFixtures],
    queryFn: () => fetchSectorAnalytics(includeFixtures),
  });
  const data = query.data?.data;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <SeoHead title="Sector IPO Intelligence" description="Sector-level IPO activity, issue sizes, valuations, and listing outcomes." canonicalPath="/intelligence/sectors" />
      <PageHeader
        title="Sector & Market Intelligence"
        description="IPO activity and outcomes by sector."
        actions={
          <label style={{ fontSize: 12, display: 'flex', gap: 6, alignItems: 'center' }}>
            <input type="checkbox" checked={includeFixtures} onChange={(e) => setIncludeFixtures(e.target.checked)} />
            <span>Include dev fixtures</span>
          </label>
        }
      />
      {query.isLoading || !data ? (
        <Skeleton height={180} />
      ) : data.sectors.length === 0 ? (
        <EmptyState title="No eligible official sector records" description={`Excluded dev fixtures: ${data.excludedFixtureCount}. Toggle "Include dev fixtures" in development to preview sector aggregation.`} />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 10 }}>
          {data.sectors.map((s) => (
            <Card key={s.sector} compact>
              <strong style={{ fontSize: 14 }}>{s.sector}</strong>
              <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 4 }}>
                Count: {s.ipoCount} ({s.mainboardCount} Mainboard, {s.smeCount} SME)
              </div>
              <div style={{ fontSize: 12, marginTop: 4 }}>
                Total issue: {s.totalIssueSizeCr !== null ? `₹${s.totalIssueSizeCr} Cr` : '—'} · Avg P/E: {s.averagePeRatio ?? '—'}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function PersonalizedIntelligencePage() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['intel-personalized'], queryFn: fetchPersonalizedInsights });
  const mut = useMutation({
    mutationFn: (vars: { id: string; status: 'READ' | 'SAVED' | 'DISMISSED' }) => updatePersonalizedStatus(vars.id, vars.status),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['intel-personalized'] }),
  });
  const items = query.data?.data ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <SeoHead title="Personalized IPO Insights" description="Private watchlist and preference-driven IPO updates." canonicalPath="/intelligence/personalized" noindex />
      <PageHeader title="Personalized Insights" description="Updates from your watchlist and preferences." />
      {query.isLoading ? (
        <Skeleton height={160} />
      ) : items.length === 0 ? (
        <EmptyState title="No active personalized insights" description="Track IPOs or adjust your onboarding preferences to see tailored updates." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {items.map((item) => (
            <Card key={item.id} compact>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong>{item.companyName}</strong>
                <ConfidenceLabel level={item.reliability} />
              </div>
              <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 4 }}>Why am I seeing this: {item.whySeeingThis}</div>
              <p style={{ margin: '6px 0', fontSize: 13 }}>{item.whatChanged}</p>
              <div style={{ display: 'flex', gap: 6 }}>
                <Button size="sm" variant="secondary" onClick={() => mut.mutate({ id: item.id, status: 'READ' })}>Mark Read</Button>
                <Button size="sm" variant="secondary" onClick={() => mut.mutate({ id: item.id, status: 'SAVED' })}>Save</Button>
                <Button size="sm" variant="ghost" onClick={() => mut.mutate({ id: item.id, status: 'DISMISSED' })}>Dismiss</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function IntelligenceReportsPage() {
  const qc = useQueryClient();
  const iposQuery = useQuery({ queryKey: ['report-ipos'], queryFn: () => fetchIpoList({ page: 1, limit: 10 }) });
  const reportsQuery = useQuery({ queryKey: ['intel-reports'], queryFn: fetchIntelligenceReports });
  const [slug, setSlug] = useState('');
  const genSlug = slug || iposQuery.data?.data[0]?.slug || '';
  const genMut = useMutation({
    mutationFn: () => generateIntelligenceReport([genSlug]),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['intel-reports'] }),
  });

  const reports = reportsQuery.data?.data ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <SeoHead title="Structured IPO Research Reports" description="Generate 13-section source-grounded IPO research reports with version history and cutoff timestamps." canonicalPath="/intelligence/reports" />
      <PageHeader
        title="Advanced Research Report Generator"
        description="Structured IPO research reports."
        actions={<Button size="sm" variant="secondary" onClick={() => window.print()}>Print / Export PDF</Button>}
      />
      <Card compact>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <select value={genSlug} onChange={(e) => setSlug(e.target.value)} style={{ padding: '7px 10px', borderRadius: 6, border: '1px solid var(--color-border)' }}>
            {(iposQuery.data?.data ?? []).map((i) => <option key={i.slug} value={i.slug}>{i.companyName}</option>)}
          </select>
          <Button size="sm" variant="primary" disabled={!genSlug || genMut.isPending} onClick={() => genMut.mutate()}>
            {genMut.isPending ? 'Generating...' : 'Generate Report'}
          </Button>
        </div>
      </Card>
      {reports.length === 0 ? (
        <EmptyState title="No reports generated yet" description="Select an IPO above to assemble a traceable 13-section research report." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {reports.map((r) => <ReportPreview key={r.id} report={r} />)}
        </div>
      )}
    </div>
  );
}

export function AnomaliesPage() {
  const ovQuery = useQuery({ queryKey: ['intel-anomalies-page'], queryFn: fetchIntelligenceOverview });
  const anomalies = ovQuery.data?.data?.anomalies ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <SeoHead
        title="IPO Statistical Anomalies"
        description="Deterministic statistical anomaly observations detected across IPO filings, valuations, demand, and data freshness."
        canonicalPath="/intelligence/anomalies"
      />
      <PageHeader
        title="Statistical Anomaly Observations"
        description="Notable variations in financials and demand."
        actions={
          <Badge tone={ovQuery.data?.data?.analyticsServiceStatus === 'ONLINE' ? 'positive' : 'highlight'}>
            Python Engine: {ovQuery.data?.data?.analyticsServiceStatus ?? 'UNKNOWN'}
          </Badge>
        }
      />
      {ovQuery.isLoading ? (
        <Skeleton height={160} />
      ) : anomalies.length === 0 ? (
        <EmptyState
          title="No anomalies detected"
          description="No unusual deviations found in current records."
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 10 }}>
          {anomalies.map((a) => <AnomalyIndicator key={a.id} anomaly={a} />)}
        </div>
      )}
    </div>
  );
}
