import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Check,
  ExternalLink,
  Newspaper,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ROUTE_PATHS } from '@ipovista/config';
import { useAuth } from '../../app/providers/AuthProvider';
import { fetchIpoList } from '../../services/ipoService';
import { computeNiceScale, formatCompactAxisTick } from '../../lib/chartAlgorithms';
import { formatTimestamp } from '../../lib/format';
import { SeoHead } from '../../components/seo/SeoHead';
import { IpoCompanyLogo } from '../../components/ipo';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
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
  analyzeArticleWithAi,
  deleteNewsArticleItem,
  fetchNewsArticles,
  fetchNewsOverview,
  fetchNewsRuns,
  fetchNewsSources,
  toggleNewsSourceFeed,
  triggerNewsIngestion,
  type NewsSentiment,
} from './newsService';

const SENT_TONE: Record<NewsSentiment, BadgeProps['tone']> = {
  POSITIVE: 'positive',
  NEGATIVE: 'negative',
  NEUTRAL: 'neutral',
};

const TOOLTIP_STYLE = {
  background: 'var(--color-tooltip-bg)',
  color: 'var(--color-tooltip-text)',
  border: '1px solid var(--color-tooltip-border)',
  borderRadius: 'var(--radius-md)',
  fontSize: 12,
  padding: '7px 10px',
  fontVariantNumeric: 'tabular-nums' as const,
};

export function NewsIntelligencePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const qc = useQueryClient();

  const [tab, setTab] = useState<'all' | 'risk' | 'positive' | 'admin'>('all');
  const [search, setSearch] = useState('');
  const [ipoSlug, setIpoSlug] = useState('');
  const [ipoCategory, setIpoCategory] = useState('');
  const [articleCategory, setArticleCategory] = useState('');
  const [minImportance, setMinImportance] = useState('');
  const [sortBy, setSortBy] = useState<'latest' | 'importance'>('latest');
  const [page, setPage] = useState(1);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const iposQuery = useQuery({
    queryKey: ['portfolio-ipo-picker'],
    queryFn: () => fetchIpoList({ page: 1, limit: 50, sortBy: 'openDate', sortOrder: 'desc' }),
    staleTime: 5 * 60_000,
  });
  const ipoOptions = iposQuery.data?.data ?? [];

  const overviewQuery = useQuery({
    queryKey: ['news-overview'],
    queryFn: ({ signal }) => fetchNewsOverview(signal),
    staleTime: 60_000,
  });

  const sentimentFilter = tab === 'risk' ? 'NEGATIVE' : tab === 'positive' ? 'POSITIVE' : undefined;
  const articlesQuery = useQuery({
    queryKey: ['news-articles', tab, ipoSlug, ipoCategory, articleCategory, minImportance, search, sortBy, page],
    queryFn: ({ signal }) =>
      fetchNewsArticles(
        {
          ipoSlug: ipoSlug || undefined,
          ipoCategory: ipoCategory || undefined,
          sentiment: sentimentFilter,
          articleCategory: articleCategory || undefined,
          minImportance: minImportance ? Number(minImportance) : undefined,
          search: search.trim() || undefined,
          sortBy,
          page,
          limit: 15,
        },
        signal
      ),
    enabled: tab !== 'admin',
    staleTime: 45_000,
  });

  const sourcesQuery = useQuery({
    queryKey: ['news-sources'],
    queryFn: ({ signal }) => fetchNewsSources(signal),
    enabled: tab === 'admin' && isAdmin,
  });

  const runsQuery = useQuery({
    queryKey: ['news-runs'],
    queryFn: ({ signal }) => fetchNewsRuns(signal),
    enabled: tab === 'admin' && isAdmin,
  });

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    if (type === 'ok') window.setTimeout(() => setFeedback(null), 3500);
  };

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['news-overview'] });
    void qc.invalidateQueries({ queryKey: ['news-articles'] });
    void qc.invalidateQueries({ queryKey: ['news-sources'] });
    void qc.invalidateQueries({ queryKey: ['news-runs'] });
  };

  const ingestMut = useMutation({
    mutationFn: () => triggerNewsIngestion(ipoSlug || undefined),
    onSuccess: (res) => {
      invalidateAll();
      notify('ok', `Fetched ${res.data.totalFetched} articles — ${res.data.totalInserted} new, ${res.data.totalDuplicates} duplicates skipped.`);
    },
    onError: (e) => notify('err', (e as Error).message),
  });

  const aiMut = useMutation({
    mutationFn: analyzeArticleWithAi,
    onSuccess: (res) => {
      invalidateAll();
      notify('ok', res.data.cached ? 'Loaded cached AI analysis.' : 'AI analysis saved to MongoDB.');
    },
    onError: (e) => notify('err', (e as Error).message),
  });

  const toggleSourceMut = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => toggleNewsSourceFeed(id, enabled),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['news-sources'] });
      notify('ok', 'Feed status updated.');
    },
    onError: (e) => notify('err', (e as Error).message),
  });

  const delMut = useMutation({
    mutationFn: deleteNewsArticleItem,
    onSuccess: () => {
      invalidateAll();
      notify('ok', 'Article deleted.');
    },
    onError: (e) => notify('err', (e as Error).message),
  });

  const ov = overviewQuery.data?.data;

  const sentScale = useMemo(
    () =>
      computeNiceScale(
        (ov?.sentimentChart ?? []).map((s) => s.count),
        { tickCount: 4, includeZero: true, padRatio: 0.1 }
      ),
    [ov?.sentimentChart]
  );

  const secScale = useMemo(
    () =>
      computeNiceScale(
        (ov?.sectorBreakdown ?? []).map((s) => s.count),
        { tickCount: 4, includeZero: true, padRatio: 0.1 }
      ),
    [ov?.sectorBreakdown]
  );

  return (
    <motion.div
      style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <SeoHead
        title="IPO News & Market Intelligence"
        description="Track company-specific IPO news, SEBI announcements, sentiment classifications, and AI summaries linked directly to original publishers."
        canonicalPath="/news-intelligence"
      />

      <PageHeader
        title="News Intelligence"
        breadcrumb={[{ label: 'Dashboard', to: ROUTE_PATHS.overview }, { label: 'News Intelligence' }]}
        actions={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {isAdmin && (
              <Button
                variant="primary"
                size="sm"
                loading={ingestMut.isPending}
                onClick={() => ingestMut.mutate()}
              >
                {ingestMut.isPending ? 'Fetching RSS…' : 'Ingest Live News'}
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              loading={overviewQuery.isFetching || articlesQuery.isFetching}
              leftIcon={<RefreshCw size={13} />}
              onClick={invalidateAll}
            >
              Refresh
            </Button>
          </div>
        }
      />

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
          <strong>Informational Only:</strong> Positive news is never an automatic buy signal. Summaries link to original publishers; full copyrighted articles are never stored.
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

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 145px), 1fr))', gap: 10 }}>
        <Card compact>
          <StatDisplay label="Tracked Articles" value={ov?.counts.total ?? null} meta={ov ? `${ov.counts.aiAnalyzed} AI-analyzed` : undefined} />
        </Card>
        <Card compact>
          <StatDisplay label="High Importance" value={ov?.counts.highImportance ?? null} meta="Score ≥ 7 / 10" />
        </Card>
        <Card compact>
          <StatDisplay label="Risk Alerts" value={ov?.counts.negative ?? null} tone={ov && ov.counts.negative > 0 ? 'negative' : 'default'} meta="Negative signals" />
        </Card>
        <Card compact>
          <StatDisplay label="Positive Signals" value={ov?.counts.positive ?? null} tone="positive" meta="Growth / orders" />
        </Card>
      </div>

      {/* Charts + Trending */}
      {ov && ov.counts.total > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 12 }}>
          <Card compact>
            <SectionHeader title="Sentiment Distribution" />
            <div style={{ width: '100%', height: 165 }}>
              <ResponsiveContainer>
                <BarChart data={ov.sentimentChart} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="2 3" stroke="var(--color-chart-grid)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} axisLine={false} tickLine={false} height={22} />
                  <YAxis domain={sentScale.domain} ticks={sentScale.ticks} width={32} tickFormatter={(v: number) => formatCompactAxisTick(v, 'plain')} tick={{ fontSize: 10, fill: 'var(--color-text-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip cursor={{ fill: 'var(--color-surface-hover)' }} contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="count" radius={[3, 3, 0, 0]} maxBarSize={44}>
                    {ov.sentimentChart.map((d) => (
                      <Cell key={d.label} fill={d.label === 'Positive' ? 'var(--color-positive)' : d.label === 'Negative' ? 'var(--color-negative)' : 'var(--color-chart-secondary)'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card compact>
            <SectionHeader title="Sector Coverage" />
            <div style={{ width: '100%', height: 165 }}>
              <ResponsiveContainer>
                <BarChart data={ov.sectorBreakdown} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="2 3" stroke="var(--color-chart-grid)" vertical={false} />
                  <XAxis dataKey="sector" tick={{ fontSize: 10, fill: 'var(--color-text-secondary)' }} axisLine={false} tickLine={false} height={22} tickFormatter={(v: string) => (v.length > 12 ? `${v.slice(0, 11)}…` : v)} />
                  <YAxis domain={secScale.domain} ticks={secScale.ticks} width={32} tick={{ fontSize: 10, fill: 'var(--color-text-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip cursor={{ fill: 'var(--color-surface-hover)' }} contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="count" fill="var(--color-chart-primary)" radius={[3, 3, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}

      {ov && ov.trendingCompanies.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-text-muted)', marginRight: 4 }}>Trending:</span>
          {ov.trendingCompanies.map((c) => {
            const active = ipoSlug === c.slug;
            return (
              <button
                key={c.slug}
                type="button"
                onClick={() => { setIpoSlug(active ? '' : c.slug); setPage(1); }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 10px',
                  borderRadius: 'var(--radius-full)',
                  border: `1px solid ${active ? 'var(--color-accent-border)' : 'var(--color-border)'}`,
                  background: active ? 'var(--color-accent-light)' : 'var(--color-surface)',
                  color: active ? 'var(--color-accent)' : 'var(--color-text)',
                  fontSize: 12,
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                <IpoCompanyLogo companyName={c.companyName} logoUrl={c.logoUrl} size={18} />
                <span>{c.companyName.split(' ')[0]}</span>
                <span style={{ fontSize: 10.5, opacity: 0.7 }}>{c.count}</span>
              </button>
            );
          })}
        </div>
      )}

      <Tabs
        items={[
          { id: 'all', label: 'All News' },
          { id: 'risk', label: `Risk Alerts (${ov?.counts.negative ?? 0})` },
          { id: 'positive', label: `Positive (${ov?.counts.positive ?? 0})` },
          ...(isAdmin ? [{ id: 'admin', label: 'Ingestion & Sources' }] : []),
        ]}
        activeId={tab}
        onChange={(id) => { setTab(id as typeof tab); setPage(1); }}
      />

      {tab !== 'admin' && (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <div style={{ flex: 1, minWidth: 'min(100%, 210px)', maxWidth: 320 }}>
              <SearchInput
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Search headline, company, publisher…"
              />
            </div>
            <Select
              aria-label="Filter IPO"
              value={ipoSlug}
              onChange={(e) => { setIpoSlug(e.target.value); setPage(1); }}
              options={[
                { value: '', label: 'All IPOs' },
                ...ipoOptions.map((i) => ({ value: i.slug, label: i.companyName })),
              ]}
            />
            <Select
              aria-label="Segment"
              value={ipoCategory}
              onChange={(e) => { setIpoCategory(e.target.value); setPage(1); }}
              options={[
                { value: '', label: 'All segments' },
                { value: 'MAINBOARD', label: 'Mainboard' },
                { value: 'SME', label: 'SME' },
              ]}
            />
            <Select
              aria-label="Category"
              value={articleCategory}
              onChange={(e) => { setArticleCategory(e.target.value); setPage(1); }}
              options={[
                { value: '', label: 'All topics' },
                { value: 'IPO_UPDATE', label: 'IPO Update' },
                { value: 'FINANCIAL_RESULTS', label: 'Financials' },
                { value: 'REGULATORY', label: 'Regulatory' },
                { value: 'BUSINESS_EXPANSION', label: 'Expansion' },
                { value: 'MANAGEMENT_CHANGE', label: 'Management' },
              ]}
            />
            <Select
              aria-label="Min Importance"
              value={minImportance}
              onChange={(e) => { setMinImportance(e.target.value); setPage(1); }}
              options={[
                { value: '', label: 'Any importance' },
                { value: '6', label: 'Importance ≥ 6' },
                { value: '8', label: 'High only ≥ 8' },
              ]}
            />
            <Select
              aria-label="Sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              options={[
                { value: 'latest', label: 'Latest first' },
                { value: 'importance', label: 'Most important' },
              ]}
            />
          </div>

          {articlesQuery.isError ? (
            <ErrorState message={(articlesQuery.error as Error).message} onRetry={() => void articlesQuery.refetch()} />
          ) : articlesQuery.isLoading ? (
            <Skeleton height={240} />
          ) : (articlesQuery.data?.data.items.length ?? 0) === 0 ? (
            <EmptyState
              icon={<Newspaper size={22} color="var(--color-text-muted)" />}
              title="No news articles found"
              description={isAdmin ? 'Click Ingest Live News above to fetch fresh articles from free public RSS feeds.' : 'Try clearing your filters or check back after the next feed sync.'}
            />
          ) : (
            <Card compact>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {articlesQuery.data!.data.items.map((a, idx) => (
                  <article
                    key={a.id}
                    style={{
                      padding: '13px 2px',
                      borderBottom: idx < articlesQuery.data!.data.items.length - 1 ? '1px solid var(--color-border)' : 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 7,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Badge tone={SENT_TONE[a.effectiveSentiment]}>{a.effectiveSentiment}</Badge>
                        <Badge tone={a.effectiveImportance >= 7 ? 'accent' : 'neutral'}>Imp {a.effectiveImportance}/10</Badge>
                        <Badge tone="neutral">{a.articleCategory.replaceAll('_', ' ')}</Badge>
                        {a.ruleClassification.riskTag && (
                          <Badge tone="negative">{a.ruleClassification.riskTag.replaceAll('_', ' ')}</Badge>
                        )}
                      </div>
                      <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
                        {a.publisher} · {formatTimestamp(a.publishedAt)}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <a
                          href={a.canonicalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ fontWeight: 650, fontSize: 14, color: 'var(--color-text)', lineHeight: 1.4, display: 'inline-flex', alignItems: 'baseline', gap: 6 }}
                        >
                          <span>{a.headline}</span>
                          <ExternalLink size={11} style={{ flexShrink: 0, opacity: 0.6 }} />
                        </a>
                        {a.excerpt && (
                          <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--color-text-secondary)', lineHeight: 1.45 }}>
                            {a.excerpt}
                          </p>
                        )}
                      </div>
                      {isAdmin && (
                        <Button variant="ghost" size="sm" onClick={() => delMut.mutate(a.id)} aria-label="Delete article">
                          <Trash2 size={13} color="var(--color-negative)" />
                        </Button>
                      )}
                    </div>

                    {a.aiAnalysis && (
                      <div
                        style={{
                          padding: '8px 10px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--color-surface-secondary)',
                          borderLeft: '2px solid var(--color-accent)',
                          fontSize: 12,
                          color: 'var(--color-text-secondary)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                        }}
                      >
                        <div>
                          <strong style={{ color: 'var(--color-accent)' }}>AI Summary:</strong> {a.aiAnalysis.summary}
                          {a.aiAnalysis.limitedEvidence && <span style={{ color: 'var(--color-text-muted)' }}> (Headline/excerpt only)</span>}
                        </div>
                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 11 }}>
                          <span>Impact: <strong>{a.aiAnalysis.financialImpact}</strong></span>
                          <span>Relevance: <strong>{a.aiAnalysis.ipoRelevance}</strong></span>
                          {a.aiAnalysis.keyNumbers.length > 0 && <span>Numbers: {a.aiAnalysis.keyNumbers.join(', ')}</span>}
                        </div>
                      </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 11.5 }}>
                        {a.ipoSlug && a.companyName && (
                          <Link
                            to={`/ipos/${a.ipoSlug}`}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--color-accent)', fontWeight: 600 }}
                          >
                            <IpoCompanyLogo companyName={a.companyName} logoUrl={a.logoUrl} size={18} />
                            <span>{a.companyName}</span>
                          </Link>
                        )}
                        <span style={{ color: 'var(--color-text-muted)' }}>
                          Impact: {a.ruleClassification.financialImpact}
                        </span>
                      </div>
                      {!a.aiAnalysis && user && (
                        <Button
                          size="sm"
                          variant="ghost"
                          leftIcon={<Sparkles size={12} />}
                          loading={aiMut.isPending && aiMut.variables === a.id}
                          onClick={() => aiMut.mutate(a.id)}
                        >
                          Analyze with AI
                        </Button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
              {articlesQuery.data && articlesQuery.data.data.pagination.totalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, fontSize: 12 }}>
                  <span style={{ color: 'var(--color-text-muted)' }}>
                    Page {articlesQuery.data.data.pagination.page} of {articlesQuery.data.data.pagination.totalPages}
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
                    <Button size="sm" variant="secondary" disabled={page >= articlesQuery.data.data.pagination.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
                  </div>
                </div>
              )}
            </Card>
          )}
        </>
      )}

      {tab === 'admin' && isAdmin && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Card compact>
            <SectionHeader title="Configured Public RSS Sources" />
            {sourcesQuery.isLoading ? (
              <Skeleton height={120} />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {(sourcesQuery.data?.data ?? []).map((src, idx) => (
                  <div
                    key={src._id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      flexWrap: 'wrap',
                      padding: '10px 2px',
                      borderBottom: idx < (sourcesQuery.data?.data.length ?? 0) - 1 ? '1px solid var(--color-border)' : 'none',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{src.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
                        Inserted: {src.totalInserted} · Fails: {src.consecutiveFailures}
                        {src.lastFetchedAt ? ` · Last fetch: ${formatTimestamp(src.lastFetchedAt)}` : ''}
                      </div>
                      {src.lastError && <div style={{ fontSize: 11, color: 'var(--color-negative)' }}>{src.lastError}</div>}
                    </div>
                    <Button
                      size="sm"
                      variant={src.enabled ? 'secondary' : 'primary'}
                      onClick={() => toggleSourceMut.mutate({ id: src._id, enabled: !src.enabled })}
                    >
                      {src.enabled ? 'Disable' : 'Enable'}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card compact>
            <SectionHeader title="Recent Ingestion Runs" />
            {runsQuery.isLoading ? (
              <Skeleton height={120} />
            ) : (runsQuery.data?.data.length ?? 0) === 0 ? (
              <EmptyState title="No ingestion runs yet" description="Click Ingest Live News above to pull fresh articles." />
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--color-border-strong)', textAlign: 'left', fontSize: 11, textTransform: 'uppercase', color: 'var(--color-text-secondary)' }}>
                      <th style={{ padding: '8px' }}>Time</th>
                      <th style={{ padding: '8px' }}>Source</th>
                      <th style={{ padding: '8px', textAlign: 'right' }}>Fetched</th>
                      <th style={{ padding: '8px', textAlign: 'right' }}>New</th>
                      <th style={{ padding: '8px', textAlign: 'right' }}>Dupes</th>
                      <th style={{ padding: '8px', textAlign: 'right' }}>Latency</th>
                    </tr>
                  </thead>
                  <tbody>
                    {runsQuery.data!.data.map((r) => (
                      <tr key={r._id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '8px', whiteSpace: 'nowrap' }}>{formatTimestamp(r.startedAt)}</td>
                        <td style={{ padding: '8px' }}>{r.sourceName}{r.query ? ` (${r.query})` : ''}</td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>{r.fetchedCount}</td>
                        <td style={{ padding: '8px', textAlign: 'right', color: 'var(--color-positive)', fontWeight: 600 }}>{r.insertedCount}</td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>{r.duplicateCount}</td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>{r.durationMs} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </motion.div>
  );
}
