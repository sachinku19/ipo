import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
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
import { SeoHead } from '../../components/seo/SeoHead';
import {
  AnomalyIndicator,
  ConfidenceLabel,
  InsightCard,
  ReportPreview,
  ResearchScoreBreakdown,
} from '../../components/intelligence/IntelligenceBlocks';
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton } from '../../components/ui';

export function IntelligenceDashboardPage() {
  const ovQuery = useQuery({ queryKey: ['intel-overview'], queryFn: fetchIntelligenceOverview });
  const iposQuery = useQuery({ queryKey: ['intel-ipos'], queryFn: () => fetchIpoList({ page: 1, limit: 10 }) });
  const [selectedSlug, setSelectedSlug] = useState<string>('');
  const scoreSlug = selectedSlug || iposQuery.data?.data[0]?.slug || '';
  const scoreQuery = useQuery({
    queryKey: ['intel-ipo-score', scoreSlug],
    queryFn: () => fetchIpoIntelligence(scoreSlug),
    enabled: Boolean(scoreSlug),
  });

  if (ovQuery.isLoading) return <Skeleton height={240} />;
  const ov = ovQuery.data?.data;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <SeoHead
        title="Advanced Intelligence Centre"
        description="Deterministic anomaly detection, explainable 7-dimension research scoring, sector analytics, and evidence-backed IPO insights."
        canonicalPath="/intelligence"
      />
      <PageHeader
        title="IPOVISTA Intelligence Centre"
        description="Evidence-driven analytics, reproducible anomaly checks, and transparent research dimensions."
        actions={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Badge tone={ov?.analyticsServiceStatus === 'ONLINE' ? 'positive' : 'highlight'}>
              Python Engine: {ov?.analyticsServiceStatus ?? 'UNKNOWN'}
            </Badge>
            <Link to={ROUTE_PATHS.compareAdvanced}><Button size="sm" variant="secondary">Compare IPOs</Button></Link>
            <Link to={ROUTE_PATHS.intelligenceReports}><Button size="sm" variant="primary">Report Generator</Button></Link>
          </div>
        }
      />

      {ov && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
          <Card compact><div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Records Analyzed</div><div style={{ fontSize: 22, fontWeight: 600 }}>{ov.summary.totalRecordsAnalyzed}</div></Card>
          <Card compact><div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Official Records</div><div style={{ fontSize: 22, fontWeight: 600 }}>{ov.summary.officialCount}</div></Card>
          <Card compact><div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Anomalies Detected</div><div style={{ fontSize: 22, fontWeight: 600 }}>{ov.summary.anomaliesDetected}</div></Card>
          <Card compact><div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Insights Generated</div><div style={{ fontSize: 22, fontWeight: 600 }}>{ov.summary.insightsGenerated}</div></Card>
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Link to={ROUTE_PATHS.intelligenceSectors}><Button size="sm" variant="secondary">Sector Intelligence</Button></Link>
        <Link to={ROUTE_PATHS.intelligenceHistorical}><Button size="sm" variant="secondary">Historical Backtesting</Button></Link>
        <Link to={ROUTE_PATHS.intelligencePersonalized}><Button size="sm" variant="secondary">Personalized Insights</Button></Link>
      </div>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2 style={{ fontSize: 16, margin: 0 }}>Detected Insights</h2>
        {ov && ov.insights.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 10 }}>
            {ov.insights.map((ins) => <InsightCard key={ins.id} insight={ins} />)}
          </div>
        ) : (
          <EmptyState title="No insights available yet" description="Connect official exchange filings or inspect available fixtures." />
        )}
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2 style={{ fontSize: 16, margin: 0 }}>Statistical Anomaly Observations</h2>
        {ov && ov.anomalies.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 10 }}>
            {ov.anomalies.map((a) => <AnomalyIndicator key={a.id} anomaly={a} />)}
          </div>
        ) : (
          <Card compact><p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary)' }}>No statistical anomalies exceeded deterministic thresholds on currently stored records.</p></Card>
        )}
      </section>

      {scoreQuery.data?.data?.scores && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <h2 style={{ fontSize: 16, margin: 0 }}>Explainable 7-Dimension Research Score</h2>
            <select
              value={scoreSlug}
              onChange={(e) => setSelectedSlug(e.target.value)}
              style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid var(--color-border)' }}
            >
              {(iposQuery.data?.data ?? []).map((i) => <option key={i.slug} value={i.slug}>{i.companyName}</option>)}
            </select>
          </div>
          <ResearchScoreBreakdown result={scoreQuery.data.data.scores} />
        </section>
      )}
    </div>
  );
}

export function AdvancedComparePage() {
  const iposQuery = useQuery({ queryKey: ['compare-ipos-list'], queryFn: () => fetchIpoList({ page: 1, limit: 20 }) });
  const [selected, setSelected] = useState<string[]>([]);
  const compareMut = useMutation({ mutationFn: (slugs: string[]) => compareIpos(slugs) });
  const result = compareMut.data?.data;

  const toggle = (slug: string) => {
    setSelected((prev) =>
      prev.includes(slug) ? prev.filter((x) => x !== slug) : prev.length < 5 ? [...prev, slug] : prev
    );
  };

  const exportCsv = () => {
    if (!result) return;
    const header = ['Metric', 'Group', 'Unit', ...result.ipos.map((i) => i.companyName)].join(',');
    const rows = result.rows.map((r) =>
      [r.metric, r.group, r.unit, ...result.ipos.map((i) => r.values[i.slug] ?? 'N/A')].join(',')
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <SeoHead title="Advanced IPO Comparison" description="Compare up to 5 Indian IPOs side by side across fundamentals, structure, valuation, and market signals." canonicalPath="/compare/advanced" />
      <PageHeader
        title="Advanced IPO Comparison"
        description="Compare up to 5 IPOs side-by-side. Never labels one company as the best investment."
      />
      <Card compact>
        <div style={{ fontSize: 13, marginBottom: 8 }}>Select 2–5 IPOs ({selected.length} selected):</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          {(iposQuery.data?.data ?? []).map((i) => (
            <Button
              key={i.slug}
              size="sm"
              variant={selected.includes(i.slug) ? 'primary' : 'secondary'}
              onClick={() => toggle(i.slug)}
            >
              {i.companyName}
            </Button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button size="sm" variant="primary" disabled={selected.length < 2 || compareMut.isPending} onClick={() => compareMut.mutate(selected)}>
            Run Comparison
          </Button>
          {result && (
            <>
              <Button size="sm" variant="secondary" onClick={exportCsv}>Export CSV</Button>
              <Button size="sm" variant="secondary" onClick={() => window.print()}>Print / PDF</Button>
            </>
          )}
        </div>
        {(iposQuery.data?.data?.length ?? 0) < 2 && (
          <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--color-text-secondary)' }}>
            Fewer than 2 IPO records are currently loaded. Connect official IPO feeds or add records in Admin IPO Operations to compare multiple companies.
          </p>
        )}
      </Card>

      {result && (
        <Card compact>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--color-border)', textAlign: 'left' }}>
                  <th style={{ padding: 8 }}>Metric</th>
                  {result.ipos.map((i) => <th key={i.slug} style={{ padding: 8 }}>{i.companyName}</th>)}
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r) => (
                  <tr key={r.metric} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: 8 }}><strong>{r.metric}</strong> <span style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>({r.unit})</span></td>
                    {result.ipos.map((i) => (
                      <td key={i.slug} style={{ padding: 8, fontVariantNumeric: 'tabular-nums' }}>
                        {r.values[i.slug] ?? '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.comparabilityNotes.length > 0 && (
            <ul style={{ margin: '10px 0 0', paddingLeft: 18, fontSize: 12, color: 'var(--color-text-secondary)' }}>
              {result.comparabilityNotes.map((n) => <li key={n}>{n}</li>)}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

export function HistoricalPerformancePage() {
  const query = useQuery({ queryKey: ['intel-backtest'], queryFn: fetchHistoricalBacktest });
  const data = query.data?.data;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <SeoHead title="Historical Listing Performance & Backtesting" description="Chronological IPO backtesting with strict anti-leakage controls and sample transparency." canonicalPath="/intelligence/historical-performance" />
      <PageHeader title="Historical Listing Performance & Backtesting" description="Chronological evaluation without future-data leakage or synthetic history." />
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
        description="Only eligible records meeting data-quality rules are included."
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
      <PageHeader title="Personalized IPO Insights" description="Based strictly on explicit preferences and tracked IPOs." />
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
        description="13-section structured reports with cutoff timestamps, missing-data warnings, and version history."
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
        description="Neutral statistical deviations detected deterministically—never equated with fraud or investment advice."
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
          description="No stored records currently exceed deterministic deviation thresholds (z-score, margin swing, freshness, or OFS concentration)."
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 10 }}>
          {anomalies.map((a) => <AnomalyIndicator key={a.id} anomaly={a} />)}
        </div>
      )}
    </div>
  );
}
