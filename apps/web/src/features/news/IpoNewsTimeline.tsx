import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, RefreshCw, Sparkles } from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { formatTimestamp } from '../../lib/format';
import { Badge, Button, Card, EmptyState, ErrorState, SectionHeader, Skeleton, type BadgeProps } from '../../components/ui';
import { analyzeArticleWithAi, fetchIpoNews, triggerNewsIngestion, type NewsSentiment } from './newsService';

const SENT_TONE: Record<NewsSentiment, BadgeProps['tone']> = {
  POSITIVE: 'positive',
  NEGATIVE: 'negative',
  NEUTRAL: 'neutral',
};

export function IpoNewsTimeline({ slug, companyName }: { slug: string; companyName: string }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ['ipo-news', slug],
    queryFn: ({ signal }) => fetchIpoNews(slug, signal),
    enabled: Boolean(slug),
    staleTime: 60_000,
  });

  const ingestMut = useMutation({
    mutationFn: () => triggerNewsIngestion(slug),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['ipo-news', slug] });
      void qc.invalidateQueries({ queryKey: ['news-overview'] });
    },
  });

  const aiMut = useMutation({
    mutationFn: analyzeArticleWithAi,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['ipo-news', slug] });
    },
  });

  const items = query.data?.data.items ?? [];

  return (
    <Card compact>
      <SectionHeader
        title={`${companyName} News Timeline`}
        action={
          isAdmin ? (
            <Button
              size="sm"
              variant="secondary"
              loading={ingestMut.isPending}
              leftIcon={<RefreshCw size={12} />}
              onClick={() => ingestMut.mutate()}
            >
              Fetch News
            </Button>
          ) : undefined
        }
      />

      {query.isError ? (
        <ErrorState message={(query.error as Error).message} onRetry={() => void query.refetch()} />
      ) : query.isLoading ? (
        <Skeleton height={160} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No news articles linked yet"
          description={isAdmin ? 'Click Fetch News to search free public Google News RSS for this company.' : 'News developments will appear here as verified RSS items are ingested.'}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {items.map((a, idx) => (
            <div
              key={a.id}
              style={{
                padding: '12px 2px',
                borderBottom: idx < items.length - 1 ? '1px solid var(--color-border)' : 'none',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Badge tone={SENT_TONE[a.effectiveSentiment]}>{a.effectiveSentiment}</Badge>
                <Badge tone={a.effectiveImportance >= 7 ? 'accent' : 'neutral'}>Imp {a.effectiveImportance}/10</Badge>
                <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
                  {a.publisher} · {formatTimestamp(a.publishedAt)}
                </span>
              </div>
              <a
                href={a.canonicalUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--color-text)', lineHeight: 1.4, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <span>{a.headline}</span>
                <ExternalLink size={12} style={{ flexShrink: 0, opacity: 0.6 }} />
              </a>
              {a.aiAnalysis ? (
                <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', padding: '7px 10px', borderRadius: 'var(--radius-sm)', background: 'var(--color-surface-secondary)', borderLeft: '2px solid var(--color-accent)' }}>
                  <strong>AI Summary:</strong> {a.aiAnalysis.summary}
                </div>
              ) : (
                user && (
                  <div style={{ alignSelf: 'flex-start' }}>
                    <Button
                      size="sm"
                      variant="ghost"
                      leftIcon={<Sparkles size={12} />}
                      loading={aiMut.isPending && aiMut.variables === a.id}
                      onClick={() => aiMut.mutate(a.id)}
                    >
                      Analyze with AI
                    </Button>
                  </div>
                )
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
