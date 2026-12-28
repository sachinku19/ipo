import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ArticleCategory, FeedbackStatus } from '@ipovista/shared-types';
import {
  createAdminArticle,
  fetchAdminArticles,
  fetchAdminFeedback,
  fetchAdminGrowthOverview,
  publishAdminArticle,
  reviewAdminArticle,
  updateAdminFeedback,
} from '../../services/growthService';
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton } from '../../components/ui';

export function AdminGrowthPage() {
  const query = useQuery({
    queryKey: ['admin-growth-overview'],
    queryFn: fetchAdminGrowthOverview,
  });

  if (query.isLoading) return <Skeleton height={240} />;
  const data = query.data?.data;
  if (!data) return <EmptyState title="Growth telemetry unavailable" description="Verify admin access and retry." />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader
        title="Growth & Acquisition Dashboard"
        description="User activity and acquisition overview."
        actions={<Badge tone="neutral">{data.dataSource}</Badge>}
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '0.85rem' }}>
        <Card compact>
          <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Observed Events</div>
          <div style={{ fontSize: 24, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{data.acquisition.totalEvents}</div>
          <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>Homepage views: {data.acquisition.homepageViews}</div>
        </Card>
        <Card compact>
          <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Unique Sessions</div>
          <div style={{ fontSize: 24, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{data.acquisition.uniqueSessions}</div>
          <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
            Organic Search: {data.acquisition.organicSearchConnected ? 'Connected' : 'Not connected'}
          </div>
        </Card>
        <Card compact>
          <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Onboarding Completed</div>
          <div style={{ fontSize: 24, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{data.activation.onboardingCompleted}</div>
          <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>Skipped: {data.activation.onboardingSkipped}</div>
        </Card>
        <Card compact>
          <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Published Guides</div>
          <div style={{ fontSize: 24, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{data.content.publishedArticles}</div>
          <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
            Draft: {data.content.draftArticles} · In Review: {data.content.inReviewArticles}
          </div>
        </Card>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '0.85rem' }}>
        <Card compact>
          <h3 style={{ margin: '0 0 0.65rem', fontSize: 14 }}>Engagement Signals</h3>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.8 }}>
            <li>IPO Explorer opens: <strong>{data.engagement.ipoExplorerOpens}</strong></li>
            <li>IPO detail views: <strong>{data.engagement.ipoDetailViews}</strong></li>
            <li>Financial section views: <strong>{data.engagement.financialSectionViews}</strong></li>
            <li>Article views: <strong>{data.engagement.articleViews}</strong></li>
            <li>Watchlist adds: <strong>{data.activation.watchlistAdds}</strong></li>
            <li>Applications recorded: <strong>{data.engagement.applicationsRecorded}</strong></li>
          </ul>
        </Card>
        <Card compact>
          <h3 style={{ margin: '0 0 0.65rem', fontSize: 14 }}>Feedback &amp; Referrals</h3>
          <p style={{ margin: '0 0 0.5rem', fontSize: 13 }}>
            Feedback — Open: <strong>{data.feedback.open}</strong> · In Review:{' '}
            <strong>{data.feedback.inReview}</strong> · Resolved: <strong>{data.feedback.resolved}</strong>
          </p>
          {data.acquisition.referralSources.length === 0 ? (
            <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-secondary)' }}>
              No referrer events recorded yet.
            </p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {data.acquisition.referralSources.map((r) => (
                <li key={r.source}>{r.source}: {r.count}</li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card compact variant="subtle">
        <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-secondary)' }}>{data.note}</p>
      </Card>
    </div>
  );
}

export function AdminContentPage() {
  const qc = useQueryClient();
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<ArticleCategory>('IPO_FUNDAMENTALS');
  const [err, setErr] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: ['admin-content-articles'],
    queryFn: () => fetchAdminArticles(),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['admin-content-articles'] });

  const createMut = useMutation({
    mutationFn: () =>
      createAdminArticle({
        slug: slug.trim(),
        title: title.trim(),
        summary: summary.trim(),
        category,
        bodySections: [{ heading: 'Overview', paragraphs: [body.trim()] }],
      }),
    onSuccess: () => {
      setSlug(''); setTitle(''); setSummary(''); setBody(''); setErr(null);
      void invalidate();
    },
    onError: (e: Error) => setErr(e.message),
  });

  const reviewMut = useMutation({
    mutationFn: (vars: { id: string; action: 'SUBMIT_FOR_REVIEW' | 'REQUEST_CHANGES' | 'ARCHIVE' }) =>
      reviewAdminArticle(vars.id, vars.action),
    onSuccess: () => void invalidate(),
  });

  const publishMut = useMutation({
    mutationFn: (id: string) => publishAdminArticle(id),
    onSuccess: () => void invalidate(),
  });

  const articles = listQuery.data?.data ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader
        title="Content Publishing Workflow"
        description="Manage educational guides across Draft → Review → Published → Archived states."
      />

      <Card compact>
        <h3 style={{ margin: '0 0 0.75rem', fontSize: 14 }}>Create Draft Guide</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 10 }}>
          <input placeholder="slug-example" value={slug} onChange={(e) => setSlug(e.target.value)} style={{ padding: 8, borderRadius: 6, border: '1px solid var(--color-border)' }} />
          <input placeholder="Article title" value={title} onChange={(e) => setTitle(e.target.value)} style={{ padding: 8, borderRadius: 6, border: '1px solid var(--color-border)' }} />
          <select value={category} onChange={(e) => setCategory(e.target.value as ArticleCategory)} style={{ padding: 8, borderRadius: 6, border: '1px solid var(--color-border)' }}>
            <option value="IPO_FUNDAMENTALS">Fundamentals</option>
            <option value="ISSUE_STRUCTURE">Issue Structure</option>
            <option value="VALUATION">Valuation</option>
            <option value="SUBSCRIPTION">Subscription</option>
            <option value="GMP_EXPLAINED">GMP Explained</option>
            <option value="ALLOTMENT">Allotment</option>
            <option value="DOCUMENTS">Documents</option>
            <option value="RISKS">Risks</option>
          </select>
        </div>
        <input placeholder="Short summary (min 10 chars)" value={summary} onChange={(e) => setSummary(e.target.value)} style={{ marginTop: 10, width: '100%', padding: 8, borderRadius: 6, border: '1px solid var(--color-border)' }} />
        <textarea placeholder="Opening body paragraph..." value={body} onChange={(e) => setBody(e.target.value)} rows={3} style={{ marginTop: 10, width: '100%', padding: 8, borderRadius: 6, border: '1px solid var(--color-border)' }} />
        {err && <div style={{ color: 'var(--color-negative)', fontSize: 12, marginTop: 6 }}>{err}</div>}
        <div style={{ marginTop: 10 }}>
          <Button variant="primary" size="sm" loading={createMut.isPending} onClick={() => createMut.mutate()}>
            {createMut.isPending ? 'Saving…' : 'Save Draft'}
          </Button>
        </div>
      </Card>

      {listQuery.isLoading ? (
        <Skeleton height={160} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {articles.map((art) => (
            <Card key={art.id} compact>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <strong>{art.title}</strong>
                  <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                    /{art.slug} · v{art.version} · {art.category}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Badge tone={art.status === 'PUBLISHED' ? 'positive' : art.status === 'REVIEW' ? 'highlight' : 'neutral'}>
                    {art.status}
                  </Badge>
                  {art.status === 'DRAFT' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={reviewMut.isPending && reviewMut.variables?.id === art.id && reviewMut.variables?.action === 'SUBMIT_FOR_REVIEW'}
                      onClick={() => reviewMut.mutate({ id: art.id, action: 'SUBMIT_FOR_REVIEW' })}
                    >
                      Submit for Review
                    </Button>
                  )}
                  {art.status !== 'PUBLISHED' && (
                    <Button
                      size="sm"
                      variant="primary"
                      loading={publishMut.isPending && publishMut.variables === art.id}
                      onClick={() => publishMut.mutate(art.id)}
                    >
                      Publish
                    </Button>
                  )}
                  {art.status !== 'ARCHIVED' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={reviewMut.isPending && reviewMut.variables?.id === art.id && reviewMut.variables?.action === 'ARCHIVE'}
                      onClick={() => reviewMut.mutate({ id: art.id, action: 'ARCHIVE' })}
                    >
                      Archive
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminFeedbackPage() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['admin-feedback-list'],
    queryFn: () => fetchAdminFeedback(),
  });

  const updateMut = useMutation({
    mutationFn: (vars: { id: string; status: FeedbackStatus }) =>
      updateAdminFeedback(vars.id, { status: vars.status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-feedback-list'] }),
  });

  const items = query.data?.data ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader
        title="Feedback & Data Correction Queue"
        description="Triage user-reported bugs, feature requests, and data inaccuracy reports."
      />

      {query.isLoading ? (
        <Skeleton height={160} />
      ) : items.length === 0 ? (
        <EmptyState title="No feedback tickets yet" description="New submissions from /feedback appear here automatically." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {items.map((t) => (
            <Card key={t.id} compact>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ maxWidth: 680 }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 4 }}>
                    <Badge tone={t.status === 'RESOLVED' ? 'positive' : t.status === 'OPEN' ? 'highlight' : 'neutral'}>
                      {t.status}
                    </Badge>
                    <span style={{ fontSize: 12, fontWeight: 600 }}>{t.category}</span>
                    {t.relatedIpoSlug && <code style={{ fontSize: 11 }}>{t.relatedIpoSlug}</code>}
                  </div>
                  <p style={{ margin: '0 0 4px', fontSize: 13 }}>{t.description}</p>
                  <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
                    {t.id} · {t.createdAt.slice(0, 16).replace('T', ' ')}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={updateMut.isPending && updateMut.variables?.id === t.id && updateMut.variables?.status === 'IN_REVIEW'}
                    onClick={() => updateMut.mutate({ id: t.id, status: 'IN_REVIEW' })}
                  >
                    In Review
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    loading={updateMut.isPending && updateMut.variables?.id === t.id && updateMut.variables?.status === 'RESOLVED'}
                    onClick={() => updateMut.mutate({ id: t.id, status: 'RESOLVED' })}
                  >
                    Resolve
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
