import { useState } from 'react';
import {
  Calendar,
  Check,
  Coins,
  ExternalLink,
  FileText,
  Handshake,
  Info,
  Layers,
  ShieldAlert,
  Tag,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  Legend,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  computeCagr,
  computeNiceScale,
  formatCompactAxisTick,
} from '../../../lib/chartAlgorithms';
import type {
  CompanyProfile,
  DerivedAnalyticsSummary,
  FinancialStatementPeriod,
  IpoDocument,
  IpoRecord,
  IssueObjective,
  IssueStructureSummary,
  PeerComparisonEntry,
  RiskDisclosure,
  ShareholdingStructure,
  ValuationAnalysis,
} from '@ipovista/shared-types';
import {
  formatCrore,
  formatDateShort,
  formatInr,
  formatLotSize,
  formatPriceBand,
} from '../../../lib/format';
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  Input,
  SectionHeader,
  StatDisplay,
} from '../../../components/ui';
import styles from './ResearchBlocks.module.css';

export function SourceCitation({
  sourceName,
  reportingPeriod,
  verificationStatus,
  pageReference,
}: {
  sourceName: string;
  reportingPeriod?: string | null;
  verificationStatus?: string;
  pageReference?: string | null;
}) {
  return (
    <div className={styles.citation}>
      <Info size={12} aria-hidden="true" />
      <span>Source: {sourceName}</span>
      {reportingPeriod && <span>• {reportingPeriod}</span>}
      {pageReference && <span>• Ref: {pageReference}</span>}
      {verificationStatus && <Badge tone={verificationStatus === 'VERIFIED' ? 'positive' : 'highlight'}>{verificationStatus}</Badge>}
    </div>
  );
}

export function IpoSummary({
  ipo,
  structure,
}: {
  ipo: IpoRecord;
  structure?: IssueStructureSummary | null;
}) {
  const minInv =
    structure?.minimumRetailInvestment ??
    (ipo.priceBand?.high && ipo.lotSize ? ipo.priceBand.high * ipo.lotSize : null);

  const today = new Date().toISOString().slice(0, 10);
  const steps = [
    { key: 'open', label: 'Open', date: ipo.openDate },
    { key: 'close', label: 'Close', date: ipo.closeDate },
    { key: 'allotment', label: 'Allotment', date: ipo.allotmentDate },
    { key: 'listing', label: 'Listing', date: ipo.listingDate },
  ].map((s) => {
    const iso = s.date ? s.date.slice(0, 10) : null;
    const reached = Boolean(iso && iso <= today);
    return { ...s, iso, reached };
  });

  const reachedCount = steps.filter((s) => s.reached).length;
  const activeIdx = Math.min(steps.length - 1, reachedCount);
  const progressPct = reachedCount <= 1 ? 0 : Math.min(100, ((reachedCount - 1) / (steps.length - 1)) * 100);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* 6 Tinted Icon-Left Metric Tiles */}
      <div className={styles.metricGrid}>
        <div className={`${styles.metricTile} ${styles.tileGreen}`}>
          <span className={styles.tileIcon} style={{ color: 'var(--color-positive)' }} aria-hidden="true">
            <Tag size={18} strokeWidth={2} />
          </span>
          <div className={styles.tileBody}>
            <span className={styles.tileLabel}>Price Band</span>
            <span className={styles.tileValue}>{formatPriceBand(ipo.priceBand)}</span>
            <span className={styles.tileMeta}>INR per share</span>
          </div>
        </div>

        <div className={`${styles.metricTile} ${styles.tileBlue}`}>
          <span className={styles.tileIcon} style={{ color: 'var(--color-info)' }} aria-hidden="true">
            <Layers size={18} strokeWidth={2} />
          </span>
          <div className={styles.tileBody}>
            <span className={styles.tileLabel}>Lot Size</span>
            <span className={styles.tileValue}>{formatLotSize(ipo.lotSize)}</span>
            <span className={styles.tileMeta}>Shares per lot</span>
          </div>
        </div>

        <div className={`${styles.metricTile} ${styles.tileAmber}`}>
          <span className={styles.tileIcon} style={{ color: 'var(--color-highlight)' }} aria-hidden="true">
            <Users size={18} strokeWidth={2} />
          </span>
          <div className={styles.tileBody}>
            <span className={styles.tileLabel}>Min. Retail</span>
            <span className={styles.tileValue}>{formatInr(minInv)}</span>
            <span className={styles.tileMeta}>At upper band</span>
          </div>
        </div>

        <div className={`${styles.metricTile} ${styles.tilePurple}`}>
          <span className={styles.tileIcon} style={{ color: '#8b5cf6' }} aria-hidden="true">
            <Coins size={18} strokeWidth={2} />
          </span>
          <div className={styles.tileBody}>
            <span className={styles.tileLabel}>Total Issue Size</span>
            <span className={styles.tileValue}>{formatCrore(ipo.issueSize)}</span>
            <span className={styles.tileMeta}>INR Crores</span>
          </div>
        </div>

        <div className={`${styles.metricTile} ${styles.tileGreen}`}>
          <span className={styles.tileIcon} style={{ color: 'var(--color-positive)' }} aria-hidden="true">
            <TrendingUp size={18} strokeWidth={2} />
          </span>
          <div className={styles.tileBody}>
            <span className={styles.tileLabel}>Fresh Issue</span>
            <span className={styles.tileValue}>{formatCrore(ipo.freshIssue)}</span>
            <span className={styles.tileMeta}>Primary capital</span>
          </div>
        </div>

        <div className={`${styles.metricTile} ${styles.tileRose}`}>
          <span className={styles.tileIcon} style={{ color: 'var(--color-negative)' }} aria-hidden="true">
            <Handshake size={18} strokeWidth={2} />
          </span>
          <div className={styles.tileBody}>
            <span className={styles.tileLabel}>Offer for Sale</span>
            <span className={styles.tileValue}>{formatCrore(ipo.offerForSale)}</span>
            <span className={styles.tileMeta}>Secondary sale</span>
          </div>
        </div>
      </div>

      {/* Connected Visual Stepper IPO Timeline */}
      <div className={styles.timelineCard}>
        <div className={styles.timelineHead}>
          <Calendar size={17} color="var(--color-positive)" strokeWidth={2.2} aria-hidden="true" />
          <span>IPO Timeline</span>
        </div>

        <div className={styles.stepperTrack}>
          <div className={styles.stepperLine} aria-hidden="true">
            <div className={styles.stepperLineFill} style={{ width: `${progressPct}%` }} />
          </div>
          {steps.map((s, idx) => {
            const isActive = !s.reached && idx === activeIdx;
            return (
              <div key={s.key} className={styles.stepCol}>
                <span
                  className={`${styles.stepNode} ${s.reached ? styles.stepNodeDone : isActive ? styles.stepNodeActive : ''}`}
                  aria-hidden="true"
                >
                  {s.reached && <Check size={11} strokeWidth={3} />}
                </span>
                <div className={`${styles.stepBox} ${s.reached ? styles.stepBoxDone : ''}`}>
                  <Calendar
                    size={15}
                    color={s.reached ? 'var(--color-positive)' : 'var(--color-text-muted)'}
                    aria-hidden="true"
                  />
                  <div>
                    <div className={styles.stepBoxLabel}>{s.label}</div>
                    <div className={styles.stepBoxDate}>{s.date ? formatDateShort(s.date) : 'TBA'}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function CompanyOverview({ profile }: { profile: CompanyProfile | null }) {
  if (!profile) {
    return (
      <Card>
        <EmptyState
          title="Company profile unavailable"
          description="Structured business overview requires verified DRHP/RHP extraction."
        />
      </Card>
    );
  }

  return (
    <Card>
      <SectionHeader
        title="Company Overview"
        subtitle={profile.industry ? `Industry: ${profile.industry}` : 'Business profile & operational summary'}
      />
      {profile.description ? (
        <p style={{ color: 'var(--color-text)', fontSize: 'var(--text-body)', lineHeight: 1.6 }}>{profile.description}</p>
      ) : (
        <p style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--text-secondary)', lineHeight: 1.6 }}>
          {profile.simpleExplanation}
        </p>
      )}
      {profile.businessModel && (
        <p style={{ marginTop: 12, color: 'var(--color-text-secondary)', fontSize: 'var(--text-secondary)' }}>
          <strong>Business model:</strong> {profile.businessModel}
        </p>
      )}
      {profile.productsAndServices.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <strong style={{ fontSize: 'var(--text-caption)' }}>Products &amp; Services</strong>
          <ul style={{ marginTop: 6, paddingLeft: 18, color: 'var(--color-text-secondary)', fontSize: 'var(--text-secondary)' }}>
            {profile.productsAndServices.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </div>
      )}
      <SourceCitation
        sourceName={profile.source.sourceName}
        reportingPeriod={profile.source.reportingPeriod}
        verificationStatus={profile.source.verificationStatus}
      />
    </Card>
  );
}

export function IssueStructureChart({ structure }: { structure: IssueStructureSummary }) {
  const freshPct = structure.freshIssuePct ?? 0;
  const ofsPct = structure.ofsPct ?? 0;
  const hasSplit = structure.freshIssuePct !== null || structure.ofsPct !== null;

  return (
    <Card>
      <SectionHeader
        title="Issue Structure — Fresh Issue vs Offer for Sale"
        subtitle="Capital flowing to the company versus existing selling shareholders."
      />
      {!hasSplit ? (
        <EmptyState
          title="Issue split unavailable"
          description="Fresh issue and OFS amounts are required to compute percentages."
        />
      ) : (
        <>
          <div className={styles.barTrack} role="img" aria-label={`Fresh Issue ${freshPct}%, OFS ${ofsPct}%`}>
            <div className={styles.barFresh} style={{ width: `${freshPct}%` }} />
            <div className={styles.barOfs} style={{ width: `${ofsPct}%` }} />
          </div>
          <div className={styles.legend}>
            <span>
              <span className={styles.dot} style={{ background: 'var(--color-accent)' }} />
              <strong>Fresh Issue:</strong> {formatCrore(structure.freshIssue)} ({structure.freshIssuePct?.toFixed(2) ?? '—'}%)
            </span>
            <span>
              <span className={styles.dot} style={{ background: 'var(--color-highlight)' }} />
              <strong>Offer for Sale (OFS):</strong> {formatCrore(structure.offerForSale)} ({structure.ofsPct?.toFixed(2) ?? '—'}%)
            </span>
          </div>
          <div className={styles.explainerGrid}>
            <div className={styles.explainerBox}>
              <strong>Fresh Issue:</strong> New shares are created. Proceeds go directly to the company balance sheet (e.g., expansion, debt reduction, working capital).
            </div>
            <div className={styles.explainerBox}>
              <strong>Offer for Sale (OFS):</strong> Existing shareholders sell shares. Proceeds go to the selling shareholders — <em>not</em> to the company.
            </div>
          </div>
        </>
      )}
      <SourceCitation
        sourceName={structure.source.sourceName}
        reportingPeriod={structure.source.reportingPeriod}
        verificationStatus={structure.source.verificationStatus}
      />
    </Card>
  );
}

export function FinancialMetricCard({
  label,
  value,
  meta,
}: {
  label: string;
  value: string | number | null;
  meta?: string;
}) {
  return (
    <Card compact>
      <StatDisplay label={label} value={value} meta={meta} />
    </Card>
  );
}

export function FinancialTrendChart({
  statements,
}: {
  statements: FinancialStatementPeriod[];
}) {
  const chartData = statements.filter(
    (s) => s.revenueFromOperations !== null || s.ebitda !== null || s.profitAfterTax !== null
  );
  const scale = computeNiceScale(
    chartData.flatMap((d) => [d.revenueFromOperations, d.ebitda, d.profitAfterTax]),
    { tickCount: 5, includeZero: true, padRatio: 0.08 }
  );
  const revCagr =
    chartData.length >= 2
      ? computeCagr(
          chartData[0].revenueFromOperations,
          chartData[chartData.length - 1].revenueFromOperations,
          chartData.length - 1
        )
      : null;
  const patCagr =
    chartData.length >= 2
      ? computeCagr(
          chartData[0].profitAfterTax,
          chartData[chartData.length - 1].profitAfterTax,
          chartData.length - 1
        )
      : null;

  return (
    <Card compact>
      <SectionHeader
        title="Revenue, EBITDA & PAT (₹ Cr)"
        action={
          (revCagr !== null || patCagr !== null) && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {revCagr !== null && (
                <Badge tone={revCagr >= 0 ? 'positive' : 'negative'}>
                  Rev CAGR {revCagr >= 0 ? '+' : ''}{revCagr}%
                </Badge>
              )}
              {patCagr !== null && (
                <Badge tone={patCagr >= 0 ? 'accent' : 'negative'}>
                  PAT CAGR {patCagr >= 0 ? '+' : ''}{patCagr}%
                </Badge>
              )}
            </div>
          )
        }
      />
      {chartData.length === 0 ? (
        <EmptyState
          title="Multi-period trend statements unavailable"
          description="Revenue, EBITDA, and PAT charts populate once verified RHP statements are loaded."
        />
      ) : (
        <div style={{ width: '100%', height: 225 }}>
          <ResponsiveContainer>
            <BarChart data={chartData} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="2 3" stroke="var(--color-chart-grid)" vertical={false} />
              <XAxis
                dataKey="financialYear"
                tick={{ fontSize: 10.5, fill: 'var(--color-text-secondary)' }}
                axisLine={false}
                tickLine={false}
                height={22}
              />
              <YAxis
                domain={scale.domain}
                ticks={scale.ticks}
                width={48}
                tickFormatter={(v: number) => formatCompactAxisTick(v, 'crore')}
                tick={{ fontSize: 10.5, fill: 'var(--color-text-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'var(--color-surface-hover)' }}
                formatter={(v: number) => [`₹${v.toLocaleString('en-IN')} Cr`, undefined]}
                contentStyle={{
                  background: 'var(--color-tooltip-bg)',
                  color: 'var(--color-tooltip-text)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--color-tooltip-border)',
                  fontSize: 12,
                  padding: '7px 10px',
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
              <Bar dataKey="revenueFromOperations" name="Revenue" fill="var(--color-chart-primary)" radius={[3, 3, 0, 0]} maxBarSize={36} />
              <Bar dataKey="ebitda" name="EBITDA" fill="var(--color-chart-secondary)" radius={[3, 3, 0, 0]} maxBarSize={36} />
              <Bar dataKey="profitAfterTax" name="PAT" fill="var(--color-info)" radius={[3, 3, 0, 0]} maxBarSize={36}>
                {chartData.map((entry, idx) => (
                  <Cell
                    key={`pat-${entry.financialYear}-${idx}`}
                    fill={
                      entry.profitAfterTax !== null && entry.profitAfterTax < 0
                        ? 'var(--color-negative)'
                        : 'var(--color-info)'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

export function ProfitabilityAnalysis({
  statements,
  analytics,
}: {
  statements: FinancialStatementPeriod[];
  analytics: DerivedAnalyticsSummary;
}) {
  return (
    <Card>
      <SectionHeader
        title="Profitability & Derived Ratios"
        subtitle="Computed deterministically with zero-denominator and negative-equity safeguards."
        action={<Badge tone={analytics.engine === 'python-fastapi' ? 'positive' : 'neutral'}>{analytics.engine}</Badge>}
      />
      <div className={styles.metricGrid}>
        <FinancialMetricCard label="Revenue Growth" value={analytics.revenueGrowthPct !== null ? `${analytics.revenueGrowthPct}%` : null} meta="YoY period formula" />
        <FinancialMetricCard label="PAT Growth" value={analytics.profitGrowthPct !== null ? `${analytics.profitGrowthPct}%` : null} meta="Uses abs(prev PAT)" />
        <FinancialMetricCard label="EBITDA Margin" value={analytics.ebitdaMarginPct !== null ? `${analytics.ebitdaMarginPct}%` : null} />
        <FinancialMetricCard label="PAT Margin" value={analytics.patMarginPct !== null ? `${analytics.patMarginPct}%` : null} />
        <FinancialMetricCard label="Debt / Equity" value={analytics.debtToEquity !== null ? `${analytics.debtToEquity}×` : null} />
        <FinancialMetricCard
          label="Latest EPS"
          value={statements.find((s) => s.eps !== null)?.eps !== undefined ? formatInr(statements.find((s) => s.eps !== null)?.eps ?? null) : null}
          meta="INR per share"
        />
      </div>
      {analytics.notes.length > 0 && (
        <ul style={{ marginTop: 12, paddingLeft: 18, fontSize: 'var(--text-caption)', color: 'var(--color-text-secondary)' }}>
          {analytics.notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}
    </Card>
  );
}

export function ValuationPanel({ valuation }: { valuation: ValuationAnalysis | null }) {
  const [customPrice, setCustomPrice] = useState<string>('');
  const parsedCustom = Number(customPrice);
  const customPe =
    valuation?.eps && valuation.eps > 0 && parsedCustom > 0
      ? (parsedCustom / valuation.eps).toFixed(2)
      : null;

  if (!valuation) {
    return (
      <Card>
        <EmptyState title="Valuation unavailable" description="Requires EPS and price band disclosures." />
      </Card>
    );
  }

  return (
    <Card>
      <SectionHeader
        title="Valuation Analysis"
        subtitle="Compare implied multiples at lower band, upper band, or any hypothetical price."
      />
      <div className={styles.metricGrid}>
        <FinancialMetricCard
          label="Reported EPS"
          value={valuation.eps !== null ? `₹${valuation.eps.toFixed(2)}` : null}
          meta={valuation.reportingPeriod ?? 'Period TBA'}
        />
        <FinancialMetricCard
          label="P/E at Lower Band"
          value={valuation.lowerBand?.peRatio !== null && valuation.lowerBand?.peRatio !== undefined ? `${valuation.lowerBand.peRatio.toFixed(2)}×` : null}
          meta={valuation.lowerBand?.price ? `At ₹${valuation.lowerBand.price}` : undefined}
        />
        <FinancialMetricCard
          label="P/E at Upper Band"
          value={valuation.upperBand?.peRatio !== null && valuation.upperBand?.peRatio !== undefined ? `${valuation.upperBand.peRatio.toFixed(2)}×` : null}
          meta={valuation.upperBand?.price ? `At ₹${valuation.upperBand.price}` : undefined}
        />
        <Card compact>
          <Input
            label="Hypothetical Price (₹)"
            type="number"
            min={1}
            value={customPrice}
            onChange={(e) => setCustomPrice(e.target.value)}
            placeholder="e.g. 600"
            hint={customPe ? `Implied P/E: ${customPe}×` : 'Enter price to preview P/E'}
          />
        </Card>
      </div>
      <p style={{ marginTop: 14, fontSize: 'var(--text-secondary)', color: 'var(--color-text)', lineHeight: 1.55 }}>
        {valuation.interpretation}
      </p>
      <ul style={{ marginTop: 8, paddingLeft: 18, fontSize: 'var(--text-caption)', color: 'var(--color-text-secondary)' }}>
        {valuation.caveats.map((c) => <li key={c}>{c}</li>)}
      </ul>
      <SourceCitation
        sourceName={valuation.source.sourceName}
        reportingPeriod={valuation.reportingPeriod}
        verificationStatus={valuation.source.verificationStatus}
      />
    </Card>
  );
}

export function PeerComparisonTable({ peers }: { peers: PeerComparisonEntry[] }) {
  return (
    <Card>
      <SectionHeader
        title="Peer Comparison"
        subtitle="Only comparable periods and disclosed listed peers are shown."
      />
      <DataTable
        rows={peers}
        getRowKey={(p) => p.companyName}
        emptyMessage="No verified peer comparison disclosures loaded yet. IPOVISTA never invents competitors or peer ratios."
        columns={[
          { key: 'company', header: 'Company', render: (p) => <strong>{p.companyName}</strong> },
          { key: 'period', header: 'Period', render: (p) => p.reportingPeriod ?? '—' },
          { key: 'rev', header: 'Revenue', align: 'right', render: (p) => formatCrore(p.revenue) },
          { key: 'ebitda', header: 'EBITDA %', align: 'right', render: (p) => (p.ebitdaMarginPct !== null ? `${p.ebitdaMarginPct}%` : '—') },
          { key: 'pat', header: 'PAT', align: 'right', render: (p) => formatCrore(p.pat) },
          { key: 'pe', header: 'P/E', align: 'right', render: (p) => (p.peRatio !== null ? `${p.peRatio}×` : '—') },
          { key: 'dte', header: 'D/E', align: 'right', render: (p) => (p.debtToEquity !== null ? `${p.debtToEquity}×` : '—') },
        ]}
      />
    </Card>
  );
}

export function ShareholdingChart({ shareholding }: { shareholding: ShareholdingStructure | null }) {
  if (!shareholding || shareholding.breakdown.length === 0) {
    return (
      <Card>
        <SectionHeader title="Promoter & Public Shareholding" subtitle="Pre-IPO vs post-IPO ownership pattern." />
        <EmptyState
          title="Shareholding pattern unavailable"
          description={shareholding?.notes[0] ?? 'Shareholding disclosures will populate once verified RHP filings are imported.'}
        />
      </Card>
    );
  }

  return (
    <Card>
      <SectionHeader title="Promoter & Public Shareholding" />
      <DataTable
        rows={shareholding.breakdown}
        getRowKey={(r) => r.label}
        columns={[
          { key: 'label', header: 'Holder Group', render: (r) => r.label },
          { key: 'pre', header: 'Pre-IPO %', align: 'right', render: (r) => (r.preIpoPct !== null ? `${r.preIpoPct}%` : '—') },
          { key: 'post', header: 'Post-IPO %', align: 'right', render: (r) => (r.postIpoPct !== null ? `${r.postIpoPct}%` : '—') },
        ]}
      />
    </Card>
  );
}

export function UseOfProceedsChart({ objectives }: { objectives: IssueObjective[] }) {
  return (
    <Card>
      <SectionHeader
        title="Objects of the Issue (Use of Proceeds)"
        subtitle="Applies to fresh issue capital only — OFS proceeds go to selling shareholders."
      />
      {objectives.length === 0 ? (
        <EmptyState
          title="Use-of-proceeds breakdown unavailable"
          description="Itemized objects of the issue require verified RHP disclosures."
        />
      ) : (
        <div className={styles.list}>
          {objectives.map((obj) => (
            <div key={obj.id} className={styles.itemRow}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 'var(--text-secondary)' }}>{obj.title}</div>
                {obj.description && <div style={{ fontSize: 'var(--text-caption)', color: 'var(--color-text-secondary)' }}>{obj.description}</div>}
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="tabular-nums" style={{ fontWeight: 600 }}>{formatCrore(obj.amountCr)}</div>
                <div style={{ fontSize: 'var(--text-meta)', color: 'var(--color-text-muted)' }}>
                  {obj.percentageOfFreshIssue !== null ? `${obj.percentageOfFreshIssue}% of fresh issue` : '—'}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function RiskDisclosureList({ risks }: { risks: RiskDisclosure[] }) {
  return (
    <Card>
      <SectionHeader
        title="Risk Disclosures"
        subtitle="Distinguishes filed RHP/DRHP risk factors from AI interpretations."
      />
      {risks.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert size={24} strokeWidth={1.75} color="var(--color-text-muted)" />}
          title="Risk disclosures unavailable"
          description="IPOVISTA never invents risk findings. Structured disclosures will appear once RHP/DRHP filings are verified."
        />
      ) : (
        <div className={styles.list}>
          {risks.map((risk) => (
            <div key={risk.id} className={styles.itemRow} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <Badge tone={risk.isAiInterpretation ? 'highlight' : 'neutral'}>
                  {risk.isAiInterpretation ? 'AI Interpretation' : 'Filed Disclosure'}
                </Badge>
                <Badge tone="neutral">{risk.category.replaceAll('_', ' ')}</Badge>
              </div>
              <div style={{ fontWeight: 600, fontSize: 'var(--text-secondary)' }}>{risk.title}</div>
              <p style={{ fontSize: 'var(--text-caption)', color: 'var(--color-text-secondary)' }}>{risk.simpleExplanation}</p>
              <SourceCitation
                sourceName={risk.sourceDocument}
                pageReference={risk.pageReference}
                verificationStatus={risk.verificationStatus}
              />
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function DocumentList({ documents }: { documents: IpoDocument[] }) {
  return (
    <Card>
      <SectionHeader
        title="Filings & Reference Documents"
        subtitle="Only genuine, verified links are displayed — no invented document URLs."
      />
      {documents.length === 0 ? (
        <EmptyState
          icon={<FileText size={24} strokeWidth={1.75} color="var(--color-text-muted)" />}
          title="No linked filing documents yet"
          description="DRHP, RHP, prospectus, and registrar links will appear here once verified."
        />
      ) : (
        <div className={styles.list}>
          {documents.map((doc) => (
            <div key={doc.id} className={styles.itemRow}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Badge tone="neutral">{doc.type.replaceAll('_', ' ')}</Badge>
                  <Badge tone={doc.verificationStatus === 'VERIFIED' ? 'positive' : 'highlight'}>
                    {doc.verificationStatus}
                  </Badge>
                  <span style={{ fontSize: 'var(--text-meta)', color: 'var(--color-text-muted)' }}>
                    {formatDateShort(doc.publishedDate)}
                  </span>
                </div>
                <div style={{ fontWeight: 600, fontSize: 'var(--text-secondary)' }}>{doc.title}</div>
                {doc.notes && <div style={{ fontSize: 'var(--text-caption)', color: 'var(--color-text-secondary)' }}>{doc.notes}</div>}
              </div>
              {doc.url ? (
                <a href={doc.url} target="_blank" rel="noreferrer">
                  <Button variant="secondary" size="sm" rightIcon={<ExternalLink size={13} />}>Open</Button>
                </a>
              ) : (
                <Badge tone="neutral">No external URL</Badge>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
