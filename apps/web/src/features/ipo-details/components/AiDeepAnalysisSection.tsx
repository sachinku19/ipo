import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Info,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  IpoAnalysisCheckRating,
  IpoAnalysisFactorRating,
  IpoAnalysisVerdict,
  IpoDeepAnalysisResponse,
} from '@ipovista/shared-types';
import { useAuth } from '../../../app/providers/AuthProvider';
import {
  computeCagr,
  computeNiceScale,
  formatCompactAxisTick,
} from '../../../lib/chartAlgorithms';
import { formatDateShort, formatInr } from '../../../lib/format';
import {
  fetchIpoAiAnalysis,
  generateIpoAiAnalysis,
} from '../../../services/ipoDetailService';
import {
  Badge,
  Button,
  Card,
  SectionHeader,
  Skeleton,
  StatDisplay,
  type BadgeProps,
} from '../../../components/ui';
import styles from './AiDeepAnalysisSection.module.css';

const VERDICT_META: Record<IpoAnalysisVerdict, { label: string; tone: BadgeProps['tone'] }> = {
  ATTRACTIVE: { label: 'Attractive', tone: 'positive' },
  BALANCED: { label: 'Balanced', tone: 'accent' },
  CAUTIOUS: { label: 'Cautious', tone: 'highlight' },
  EXPENSIVE: { label: 'Expensive Valuation', tone: 'negative' },
  INSUFFICIENT_DATA: { label: 'Limited Data', tone: 'neutral' },
};

const CHECK_META: Record<IpoAnalysisCheckRating, { label: string; tone: BadgeProps['tone'] }> = {
  STRONG: { label: 'Strong', tone: 'positive' },
  GOOD: { label: 'Good', tone: 'accent' },
  MIXED: { label: 'Mixed', tone: 'highlight' },
  WEAK: { label: 'Weak', tone: 'negative' },
  UNAVAILABLE: { label: 'N/A', tone: 'neutral' },
};

const FACTOR_META: Record<IpoAnalysisFactorRating, { label: string; tone: BadgeProps['tone'] }> = {
  EXCELLENT: { label: 'Excellent', tone: 'positive' },
  STRONG: { label: 'Strong', tone: 'positive' },
  MODERATE: { label: 'Moderate', tone: 'highlight' },
  CONCERNING: { label: 'Concerning', tone: 'negative' },
  VERY_EXPENSIVE: { label: 'Very Expensive', tone: 'negative' },
  UNAVAILABLE: { label: 'N/A', tone: 'neutral' },
};

const SEVERITY_TONE: Record<'HIGH' | 'MEDIUM' | 'LOW', BadgeProps['tone']> = {
  HIGH: 'negative',
  MEDIUM: 'highlight',
  LOW: 'neutral',
};

function fmtCr(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const sign = val < 0 ? '-' : '';
  return `${sign}₹${Math.abs(val).toLocaleString('en-IN', { maximumFractionDigits: 2 })} Cr`;
}

function fmtMult(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString('en-IN', { maximumFractionDigits: 1 })}x`;
}

export function AiAnalysisTeaserCard({
  slug,
  companyName,
  onOpenTab,
}: {
  slug: string;
  companyName: string;
  onOpenTab: () => void;
}) {
  const query = useQuery({
    queryKey: ['ipo-ai-analysis', slug],
    queryFn: ({ signal }) => fetchIpoAiAnalysis(slug, signal),
    enabled: Boolean(slug),
  });

  const analysis = query.data?.data?.analysis ?? null;
  const verdict = analysis ? VERDICT_META[analysis.verdict] : null;

  return (
    <Card className={styles.teaserCard} compact>
      <div className={styles.teaserLeft}>
        <div className={styles.eyebrow}>
          <Sparkles size={12} aria-hidden="true" />
          AI Deep Analysis
          {verdict && <Badge tone={verdict.tone}>{verdict.label}</Badge>}
        </div>
        <h3 className={styles.teaserTitle}>
          {analysis ? analysis.headline : `Generate structured research brief for ${companyName}`}
        </h3>
        <p className={styles.teaserSub}>
          {analysis
            ? analysis.keyTakeaway
            : 'Financial growth, valuation reality check, key risks, and the 5-point IPO checklist — saved once in the database.'}
        </p>
      </div>
      <Button
        variant={analysis ? 'secondary' : 'primary'}
        size="sm"
        rightIcon={<ArrowRight size={14} />}
        onClick={onOpenTab}
      >
        {analysis ? 'View Full Analysis' : 'Open AI Analysis'}
      </Button>
    </Card>
  );
}

export function AiDeepAnalysisSection({
  slug,
  companyName,
}: {
  slug: string;
  companyName: string;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';

  const analysisQuery = useQuery({
    queryKey: ['ipo-ai-analysis', slug],
    queryFn: ({ signal }) => fetchIpoAiAnalysis(slug, signal),
    enabled: Boolean(slug),
  });

  const generateMutation = useMutation({
    mutationFn: (force: boolean) => generateIpoAiAnalysis(slug, { force }),
    onSuccess: (res) => {
      queryClient.setQueryData(['ipo-ai-analysis', slug], res);
    },
  });

  const payload: IpoDeepAnalysisResponse | undefined = analysisQuery.data?.data;
  const analysis = payload?.analysis ?? null;

  if (analysisQuery.isLoading) {
    return (
      <div className={styles.stack}>
        <Skeleton height={150} />
        <Skeleton height={240} />
        <Skeleton height={200} />
      </div>
    );
  }

  if (analysisQuery.error) {
    return (
      <Card>
        <div className={styles.emptyCard}>
          <AlertTriangle size={22} color="var(--color-negative)" />
          <p className={styles.teaserSub}>
            {(analysisQuery.error as Error).message || 'Could not load AI analysis.'}
          </p>
          <Button variant="secondary" size="sm" onClick={() => void analysisQuery.refetch()}>
            Retry
          </Button>
        </div>
      </Card>
    );
  }

  if (!analysis) {
    return (
      <Card>
        <div className={styles.emptyCard}>
          <div className={styles.emptyIcon}>
            <Sparkles size={20} aria-hidden="true" />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 520 }}>
            <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 650 }}>
              AI Deep Analysis for {companyName}
            </h3>
            <p className={styles.teaserSub} style={{ lineHeight: 1.55 }}>
              Runs once to break down financial growth, valuation multiples, key risk drivers,
              and a 5-point fundamental checklist — then saves to the database for instant viewing.
            </p>
          </div>

          {generateMutation.error && (
            <div className={styles.errorBanner}>
              {(generateMutation.error as Error).message}
            </div>
          )}

          {user ? (
            <Button
              variant="primary"
              loading={generateMutation.isPending}
              leftIcon={<Sparkles size={15} />}
              onClick={() => generateMutation.mutate(false)}
            >
              {generateMutation.isPending ? 'Analyzing & Saving…' : 'Generate AI Analysis'}
            </Button>
          ) : (
            <Link to="/login">
              <Button variant="primary" leftIcon={<Sparkles size={15} />}>
                Sign in to Generate
              </Button>
            </Link>
          )}

          {payload && !payload.hasResearchData && (
            <p className={styles.disclaimer}>
              <Info size={12} aria-hidden="true" />
              Limited disclosures stored so far — analysis will flag missing financials cleanly.
            </p>
          )}
        </div>
      </Card>
    );
  }

  const verdict = VERDICT_META[analysis.verdict];
  const hasFinancials = analysis.financialSnapshot.some(
    (s) => s.revenueCr !== null || s.patCr !== null
  );
  const val = analysis.valuationHighlights;

  return (
    <div className={styles.stack}>
      {generateMutation.error && (
        <div className={styles.errorBanner}>
          {(generateMutation.error as Error).message}
        </div>
      )}

      {/* 1. Hero Thesis Card */}
      <Card className={styles.heroCard} data-verdict={analysis.verdict}>
        <div className={styles.heroTop}>
          <div className={styles.heroTitleGroup}>
            <span className={styles.eyebrow}>
              <Sparkles size={12} aria-hidden="true" />
              Structured AI Analysis
            </span>
            <h2 className={styles.headline}>{analysis.headline}</h2>
            <p className={styles.thesis}>{analysis.thesisSummary}</p>
          </div>
          <div className={styles.heroActions}>
            <Badge tone={verdict.tone}>{verdict.label}</Badge>
            {isAdmin && (
              <Button
                variant="secondary"
                size="sm"
                loading={generateMutation.isPending}
                leftIcon={<RefreshCw size={13} />}
                onClick={() => generateMutation.mutate(true)}
              >
                Regenerate
              </Button>
            )}
          </div>
        </div>
        <div className={styles.metaRow}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Database size={12} aria-hidden="true" />
            Saved in database
          </span>
          <span>Updated {formatDateShort(analysis.generatedAt)}</span>
          <span>Coverage: {analysis.dataCompleteness}</span>
        </div>
      </Card>

      {/* 2. Financial Growth Chart & Table */}
      {hasFinancials && (() => {
        const finScale = computeNiceScale(
          analysis.financialSnapshot.flatMap((s) => [s.revenueCr, s.patCr]),
          { tickCount: 5, includeZero: true, padRatio: 0.08 }
        );
        const revCagr =
          analysis.financialSnapshot.length >= 2
            ? computeCagr(
                analysis.financialSnapshot[0].revenueCr,
                analysis.financialSnapshot[analysis.financialSnapshot.length - 1].revenueCr,
                analysis.financialSnapshot.length - 1
              )
            : null;
        return (
        <Card compact>
          <SectionHeader
            title="Financial Growth"
            action={
              revCagr !== null ? (
                <Badge tone={revCagr >= 0 ? 'positive' : 'negative'}>
                  Rev CAGR {revCagr >= 0 ? '+' : ''}{revCagr}%
                </Badge>
              ) : undefined
            }
          />
          <div className={styles.finGrid}>
            <div className={styles.chartWrap}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analysis.financialSnapshot}
                  margin={{ top: 6, right: 6, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="2 3" stroke="var(--color-chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="period"
                    tick={{ fill: 'var(--color-text-secondary)', fontSize: 11 }}
                    axisLine={{ stroke: 'var(--color-border)' }}
                    tickLine={false}
                    height={22}
                  />
                  <YAxis
                    domain={finScale.domain}
                    ticks={finScale.ticks}
                    tick={{ fill: 'var(--color-text-muted)', fontSize: 10.5 }}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                    tickFormatter={(v: number) => formatCompactAxisTick(v, 'crore')}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--color-surface-hover)' }}
                    contentStyle={{
                      backgroundColor: 'var(--color-tooltip-bg)',
                      border: '1px solid var(--color-tooltip-border)',
                      borderRadius: 'var(--radius-md)',
                      color: 'var(--color-tooltip-text)',
                      fontSize: 12,
                      padding: '7px 10px',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                    formatter={(value: number, name: string) => [
                      fmtCr(value),
                      name === 'revenueCr' ? 'Revenue' : 'Net Profit',
                    ]}
                  />
                  <Legend
                    formatter={(value: string) => (value === 'revenueCr' ? 'Revenue' : 'PAT')}
                    wrapperStyle={{ fontSize: 11, color: 'var(--color-text-secondary)' }}
                    iconSize={8}
                  />
                  <Bar dataKey="revenueCr" name="revenueCr" fill="var(--color-chart-primary)" radius={[3, 3, 0, 0]} maxBarSize={38} />
                  <Bar dataKey="patCr" name="patCr" fill="var(--color-chart-secondary)" radius={[3, 3, 0, 0]} maxBarSize={38}>
                    {analysis.financialSnapshot.map((entry, idx) => (
                      <Cell
                        key={`pat-${entry.period}-${idx}`}
                        fill={
                          entry.patCr !== null && entry.patCr < 0
                            ? 'var(--color-chart-negative)'
                            : 'var(--color-chart-secondary)'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className={styles.tableWrap}>
              <table className={styles.compactTable}>
                <thead>
                  <tr>
                    <th>Year</th>
                    <th className={styles.numCell}>Revenue</th>
                    <th className={styles.numCell}>PAT</th>
                    <th className={styles.numCell}>EPS</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.financialSnapshot.map((row) => (
                    <tr key={row.period}>
                      <td style={{ fontWeight: 600 }}>
                        {row.period}
                        {row.isEstimate ? '*' : ''}
                      </td>
                      <td className={styles.numCell}>{fmtCr(row.revenueCr)}</td>
                      <td
                        className={styles.numCell}
                        style={{
                          color:
                            row.patCr !== null && row.patCr < 0
                              ? 'var(--color-negative)'
                              : undefined,
                        }}
                      >
                        {fmtCr(row.patCr)}
                      </td>
                      <td className={styles.numCell}>
                        {row.eps !== null ? formatInr(row.eps) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {analysis.growthTakeaway && <p className={styles.growthNote}>{analysis.growthTakeaway}</p>}
        </Card>
        );
      })()}

      {/* 3. Valuation Reality Check */}
      {val && (
        <Card>
          <SectionHeader title="Valuation Snapshot" subtitle="Derived at the upper price band" />
          <div className={styles.valGrid}>
            <StatDisplay
              label="Upper Price Band"
              value={val.upperPrice !== null ? formatInr(val.upperPrice) : '—'}
            />
            <StatDisplay
              label="Post-IPO Market Cap"
              value={val.postIssueMarketCapCr !== null ? fmtCr(val.postIssueMarketCapCr) : '—'}
            />
            <StatDisplay label="P/E Ratio" value={fmtMult(val.peRatio)} />
            <StatDisplay
              label="Price / Sales"
              value={val.priceToSales !== null ? fmtMult(val.priceToSales) : '—'}
            />
          </div>
          <p className={styles.sentimentText}>{val.summary}</p>
        </Card>
      )}

      {/* 4. Key Concerns & Risk Drivers */}
      {analysis.keyConcerns.length > 0 && (
        <Card>
          <SectionHeader
            title="Key Risk & Sentiment Drivers"
            subtitle="What investors should watch beyond headline growth"
          />
          <div className={styles.concernGrid}>
            {analysis.keyConcerns.map((item, idx) => (
              <div key={`${item.title}-${idx}`} className={styles.concernCard}>
                <div className={styles.concernHead}>
                  <span className={styles.concernNum}>{String(idx + 1).padStart(2, '0')}</span>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {item.metricLabel && <Badge tone="neutral">{item.metricLabel}</Badge>}
                    <Badge tone={SEVERITY_TONE[item.severity]}>{item.severity}</Badge>
                  </div>
                </div>
                <h4 className={styles.concernTitle}>{item.title}</h4>
                <p className={styles.concernDetail}>{item.detail}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 5 & 6. Five-Point Check + Overall Assessment Matrix */}
      <div className={styles.twoCol}>
        <Card>
          <SectionHeader
            title="5-Point IPO Check"
            subtitle="Fundamental health beyond revenue growth"
          />
          <div className={styles.checkList}>
            {analysis.fivePointCheck.map((check) => {
              const meta = CHECK_META[check.rating];
              return (
                <div key={check.key} className={styles.checkRow}>
                  <div className={styles.checkLeft}>
                    <span className={styles.checkLabel}>{check.label}</span>
                    <span className={styles.checkQuestion}>{check.question}</span>
                    <span className={styles.checkNote}>{check.note}</span>
                  </div>
                  <Badge tone={meta.tone}>{meta.label}</Badge>
                </div>
              );
            })}
          </div>
        </Card>

        <Card>
          <SectionHeader title="Overall Assessment" subtitle="Factor-by-factor summary" />
          <div className={styles.tableWrap}>
            <table className={styles.compactTable}>
              <thead>
                <tr>
                  <th>Factor</th>
                  <th>Rating</th>
                </tr>
              </thead>
              <tbody>
                {analysis.assessmentMatrix.map((row, idx) => {
                  const meta = FACTOR_META[row.rating];
                  return (
                    <tr key={`${row.factor}-${idx}`}>
                      <td style={{ whiteSpace: 'normal' }}>
                        <div style={{ fontWeight: 600, color: 'var(--color-text)' }}>{row.factor}</div>
                        <div style={{ fontSize: 'var(--text-meta)', color: 'var(--color-text-muted)', marginTop: 2 }}>
                          {row.note}
                        </div>
                      </td>
                      <td style={{ verticalAlign: 'top' }}>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* 7. Peer Context */}
      {analysis.peerContext && analysis.peerContext.peers.length > 0 && (
        <Card>
          <SectionHeader title="Peer Context" subtitle={analysis.peerContext.summary} />
          <div className={styles.peerList}>
            {analysis.peerContext.peers.map((peer, idx) => (
              <div key={`${peer.name}-${idx}`} className={styles.peerItem}>
                <div className={styles.peerNameRow}>
                  <span>{peer.name}</span>
                  <span style={{ color: 'var(--color-text-secondary)' }}>
                    P/E {fmtMult(peer.peRatio)}
                  </span>
                </div>
                <span className={styles.checkQuestion}>{peer.note}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 8. Key Takeaway & Sentiment */}
      <div className={styles.takeawayBox}>
        <span className={styles.eyebrow}>
          <CheckCircle2 size={12} aria-hidden="true" />
          Key Takeaway
        </span>
        <p className={styles.takeawayQuote}>&ldquo;{analysis.keyTakeaway}&rdquo;</p>
        {analysis.sentimentNote && (
          <p className={styles.sentimentText}>{analysis.sentimentNote}</p>
        )}
      </div>

      {analysis.missingDataNotes.length > 0 && (
        <p className={styles.disclaimer}>
          <Info size={12} aria-hidden="true" style={{ flexShrink: 0 }} />
          Pending disclosures: {analysis.missingDataNotes.join(' • ')}
        </p>
      )}

      <p className={styles.disclaimer}>
        <Info size={12} aria-hidden="true" style={{ flexShrink: 0 }} />
        {analysis.disclaimer}
      </p>
    </div>
  );
}
