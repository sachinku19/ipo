import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  BarChart3,
  Check,
  Database,
  ExternalLink,
  Layers,
  Newspaper,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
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
  PageHeader,
  SearchInput,
  SectionHeader,
  Select,
  Skeleton,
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
import styles from './NewsIntelligencePage.module.css';

const SENT_COLOR: Record<string, string> = {
  Positive: 'var(--color-positive)',
  Neutral: 'var(--color-highlight)',
  Negative: 'var(--color-negative)',
};

const SENT_CLS: Record<NewsSentiment, string> = {
  POSITIVE: styles.sentPositive,
  NEGATIVE: styles.sentNegative,
  NEUTRAL: styles.sentNeutral,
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

  const sentTotal = useMemo(
    () => (ov?.sentimentChart ?? []).reduce((s, d) => s + d.count, 0),
    [ov?.sentimentChart]
  );

  const sectorMax = useMemo(
    () => Math.max(1, ...(ov?.sectorBreakdown ?? []).map((s) => s.count)),
    [ov?.sectorBreakdown]
  );

  return (
    <motion.div
      className={styles.stack}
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

      <div role="note" className={styles.noticeBar}>
        <ShieldCheck size={15} color="var(--color-positive)" style={{ flexShrink: 0 }} />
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

      {/* 4 Icon-Left Tinted KPI Tiles */}
      <div className={styles.kpiGrid}>
        <div className={`${styles.kpiCard} ${styles.kpiGreen}`}>
          <Layers size={22} color="var(--color-positive)" strokeWidth={2} aria-hidden="true" />
          <div className={styles.kpiBody}>
            <span className={styles.kpiLabel}>Tracked Articles</span>
            <span className={styles.kpiVal}>{ov?.counts.total ?? '—'}</span>
            <span className={styles.kpiMeta}>{ov ? `${ov.counts.aiAnalyzed} AI-analyzed` : '—'}</span>
          </div>
        </div>

        <div className={`${styles.kpiCard} ${styles.kpiBlue}`}>
          <Star size={22} color="var(--color-info)" strokeWidth={2} aria-hidden="true" />
          <div className={styles.kpiBody}>
            <span className={styles.kpiLabel}>High Importance</span>
            <span className={styles.kpiVal}>{ov?.counts.highImportance ?? '—'}</span>
            <span className={styles.kpiMeta}>Score ≥ 7 / 10</span>
          </div>
        </div>

        <div className={`${styles.kpiCard} ${styles.kpiRose}`}>
          <AlertTriangle size={22} color="var(--color-negative)" strokeWidth={2} aria-hidden="true" />
          <div className={styles.kpiBody}>
            <span className={styles.kpiLabel}>Risk Alerts</span>
            <span className={styles.kpiVal}>{ov?.counts.negative ?? '—'}</span>
            <span className={styles.kpiMeta}>Negative signals</span>
          </div>
        </div>

        <div className={`${styles.kpiCard} ${styles.kpiGreen}`}>
          <TrendingUp size={22} color="var(--color-positive)" strokeWidth={2} aria-hidden="true" />
          <div className={styles.kpiBody}>
            <span className={styles.kpiLabel}>Positive Signals</span>
            <span className={styles.kpiVal}>{ov?.counts.positive ?? '—'}</span>
            <span className={styles.kpiMeta}>Growth / orders</span>
          </div>
        </div>
      </div>

      {/* Charts: Sentiment Donut + Sector Coverage Horizontal Bars */}
      {ov && ov.counts.total > 0 && (
        <div className={styles.chartsGrid}>
          <div className={styles.chartCard}>
            <div className={styles.chartHead}>
              <BarChart3 size={17} color="var(--color-positive)" strokeWidth={2.2} aria-hidden="true" />
              <span>Sentiment Distribution</span>
            </div>
            <div className={styles.donutWrap}>
              <div className={styles.donutBox}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={ov.sentimentChart}
                      dataKey="count"
                      nameKey="label"
                      innerRadius={44}
                      outerRadius={66}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {ov.sentimentChart.map((d) => (
                        <Cell key={d.label} fill={SENT_COLOR[d.label] ?? 'var(--color-accent)'} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
                <div className={styles.donutCenter}>
                  <span className={styles.donutTotal}>{sentTotal}</span>
                  <span className={styles.donutSub}>Articles</span>
                </div>
              </div>

              <div className={styles.donutLegend}>
                {ov.sentimentChart.map((d) => {
                  const pct = sentTotal > 0 ? ((d.count / sentTotal) * 100).toFixed(1) : '0.0';
                  return (
                    <div key={d.label} className={styles.legendRow}>
                      <span className={styles.legendLeft}>
                        <span className={styles.legendDot} style={{ background: SENT_COLOR[d.label] ?? 'var(--color-accent)' }} />
                        <span>{d.label}</span>
                      </span>
                      <span className={styles.legendVal}>{d.count} ({pct}%)</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className={styles.chartCard}>
            <div className={styles.chartHead}>
              <Layers size={17} color="var(--color-positive)" strokeWidth={2.2} aria-hidden="true" />
              <span>Sector Coverage</span>
            </div>
            <div className={styles.sectorList}>
              {ov.sectorBreakdown.slice(0, 6).map((s) => (
                <div key={s.sector} className={styles.sectorRow}>
                  <span className={styles.sectorName} title={s.sector}>{s.sector}</span>
                  <span className={styles.sectorTrack}>
                    <span
                      className={styles.sectorFill}
                      style={{ display: 'block', width: `${Math.max(4, Math.round((s.count / sectorMax) * 100))}%` }}
                    />
                  </span>
                  <span className={styles.sectorCount}>{s.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Trending Strip */}
      {ov && ov.trendingCompanies.length > 0 && (
        <div className={styles.trendingRow}>
          <span className={styles.trendingLabel}>
            <Zap size={14} color="var(--color-positive)" aria-hidden="true" /> Trending:
          </span>
          {ov.trendingCompanies.map((c) => {
            const active = ipoSlug === c.slug;
            return (
              <button
                key={c.slug}
                type="button"
                onClick={() => { setIpoSlug(active ? '' : c.slug); setPage(1); }}
                className={`${styles.trendChip} ${active ? styles.trendChipActive : ''}`}
              >
                <IpoCompanyLogo companyName={c.companyName} logoUrl={c.logoUrl} size={18} />
                <span>{c.companyName.split(' ')[0]}</span>
                <span style={{ fontSize: 10.5, color: 'var(--color-text-muted)' }}>({c.count})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Icon Pill Tabs */}
      <div className={styles.tabsBar} role="tablist" aria-label="News view tabs">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'all'}
          onClick={() => { setTab('all'); setPage(1); }}
          className={`${styles.tabBtn} ${tab === 'all' ? styles.tabBtnActive : ''}`}
        >
          <Newspaper size={14} aria-hidden="true" /> All News
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'risk'}
          onClick={() => { setTab('risk'); setPage(1); }}
          className={`${styles.tabBtn} ${tab === 'risk' ? styles.tabBtnActive : ''}`}
        >
          <AlertTriangle size={14} aria-hidden="true" /> Risk Alerts ({ov?.counts.negative ?? 0})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'positive'}
          onClick={() => { setTab('positive'); setPage(1); }}
          className={`${styles.tabBtn} ${tab === 'positive' ? styles.tabBtnActive : ''}`}
        >
          <TrendingUp size={14} aria-hidden="true" /> Positive ({ov?.counts.positive ?? 0})
        </button>
        {isAdmin && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'admin'}
            onClick={() => { setTab('admin'); setPage(1); }}
            className={`${styles.tabBtn} ${tab === 'admin' ? styles.tabBtnActive : ''}`}
          >
            <Database size={14} aria-hidden="true" /> Ingestion &amp; Sources
          </button>
        )}
      </div>

      {tab !== 'admin' && (
        <>
          <div className={styles.filterBar}>
            <div className={styles.searchWrap}>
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
            <div className={styles.newsGrid}>
              {[1, 2, 3, 4, 5, 6].map((n) => <Skeleton key={n} height={190} />)}
            </div>
          ) : (articlesQuery.data?.data.items.length ?? 0) === 0 ? (
            <EmptyState
              icon={<Newspaper size={22} color="var(--color-text-muted)" />}
              title="No news articles found"
              description={isAdmin ? 'Click Ingest Live News above to fetch fresh articles from free public RSS feeds.' : 'Try clearing your filters or check back after the next feed sync.'}
            />
          ) : (
            <>
              <div className={styles.newsGrid}>
                {articlesQuery.data!.data.items.map((a) => {
                  const catTone =
                    a.effectiveSentiment === 'NEGATIVE'
                      ? 'negative'
                      : a.articleCategory === 'IPO_UPDATE'
                        ? 'positive'
                        : 'accent';

                  return (
                    <article key={a.id} className={styles.newsCard}>
                      <div className={styles.newsCardTop}>
                        <Badge tone={catTone}>{a.articleCategory.replaceAll('_', ' ')}</Badge>
                        <span className={styles.publisherMeta}>
                          {a.publisher} · {formatDateShort(a.publishedAt)}
                        </span>
                      </div>

                      <div className={styles.newsMain}>
                        {a.companyName && (
                          <IpoCompanyLogo companyName={a.companyName} logoUrl={a.logoUrl} size={36} />
                        )}
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <a
                            href={a.canonicalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.newsHeadline}
                          >
                            <span>{a.headline}</span>
                            <ExternalLink size={11} style={{ flexShrink: 0, opacity: 0.6 }} />
                          </a>
                          {a.excerpt && <p className={styles.newsExcerpt}>{a.excerpt}</p>}
                        </div>
                      </div>

                      {a.aiAnalysis && (
                        <div className={styles.aiBox}>
                          <strong style={{ color: 'var(--color-positive)' }}>AI Summary:</strong> {a.aiAnalysis.summary}
                        </div>
                      )}

                      <div className={styles.newsFooter}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className={`${styles.sentPill} ${SENT_CLS[a.effectiveSentiment]}`}>
                            {a.effectiveSentiment === 'POSITIVE' ? (
                              <TrendingUp size={11} aria-hidden="true" />
                            ) : a.effectiveSentiment === 'NEGATIVE' ? (
                              <TrendingDown size={11} aria-hidden="true" />
                            ) : null}
                            {a.effectiveSentiment.charAt(0) + a.effectiveSentiment.slice(1).toLowerCase()}
                          </span>
                          <Badge tone="neutral">Imp {a.effectiveImportance}/10</Badge>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          {!a.aiAnalysis && user && (
                            <Button
                              size="sm"
                              variant="ghost"
                              leftIcon={<Sparkles size={12} />}
                              loading={aiMut.isPending && aiMut.variables === a.id}
                              onClick={() => aiMut.mutate(a.id)}
                            >
                              AI
                            </Button>
                          )}
                          {isAdmin && (
                            <Button variant="ghost" size="sm" onClick={() => delMut.mutate(a.id)} aria-label="Delete article">
                              <Trash2 size={13} color="var(--color-negative)" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {articlesQuery.data && articlesQuery.data.data.pagination.totalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6, fontSize: 12 }}>
                  <span style={{ color: 'var(--color-text-muted)' }}>
                    Page {articlesQuery.data.data.pagination.page} of {articlesQuery.data.data.pagination.totalPages}
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
                    <Button size="sm" variant="secondary" disabled={page >= articlesQuery.data.data.pagination.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
                  </div>
                </div>
              )}
            </>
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
