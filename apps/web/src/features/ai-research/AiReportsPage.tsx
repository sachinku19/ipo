import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileBarChart2, Trash2 } from 'lucide-react';
import type { ResearchReportRecord } from '@ipovista/shared-types';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchIpoList } from '../../services/ipoService';
import { deleteReport, fetchReports, generateReport } from '../../services/aiResearchService';
import { Badge, Button, Card, EmptyState, PageHeader, SectionHeader, Select } from '../../components/ui';

export function AiReportsPage() {
  const queryClient = useQueryClient();
  const [slug, setSlug] = useState('anjali-labtech-ipo');
  const [active, setActive] = useState<ResearchReportRecord | null>(null);

  const iposQuery = useQuery({ queryKey: ['rep-ipos'], queryFn: () => fetchIpoList({ limit: 50 }) });
  const reportsQuery = useQuery({ queryKey: ['ai-reports'], queryFn: fetchReports });

  const genMutation = useMutation({
    mutationFn: () => generateReport(slug),
    onSuccess: (res) => {
      setActive(res.data);
      void queryClient.invalidateQueries({ queryKey: ['ai-reports'] });
    },
  });

  const delMutation = useMutation({
    mutationFn: deleteReport,
    onSuccess: () => {
      setActive(null);
      void queryClient.invalidateQueries({ queryKey: ['ai-reports'] });
    },
  });

  const reports = reportsQuery.data?.data ?? [];
  const ipos = iposQuery.data?.data ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <PageHeader
        title="Saved Research Reports"
        description="Structured IPO briefs covering financials, valuation, and key risks."
        breadcrumb={[
          { label: 'AI Research', to: ROUTE_PATHS.aiResearch },
          { label: 'Reports' },
        ]}
      />

      <Card compact>
        <div style={{ display: 'flex', gap: 10, alignItems: 'end', flexWrap: 'wrap' }}>
          <div style={{ minWidth: 'min(100%, 240px)' }}>
            <Select
              label="IPO to Analyze"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              options={ipos.map((i) => ({ value: i.slug, label: i.companyName }))}
            />
          </div>
          <Button
            variant="primary"
            disabled={!slug}
            loading={genMutation.isPending}
            leftIcon={<FileBarChart2 size={14} />}
            onClick={() => genMutation.mutate()}
          >
            {genMutation.isPending ? 'Generating…' : 'Generate & Save Report'}
          </Button>
        </div>
      </Card>

      {reports.length === 0 ? (
        <EmptyState
          title="No saved reports yet"
          description="Click “Generate & Save Report” above to compile an evidence-backed brief with missing-information transparency."
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 12 }}>
          {reports.map((r) => (
            <Card key={r.id} compact>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setActive(r)}
                  style={{ border: 'none', background: 'transparent', textAlign: 'left', padding: 0, cursor: 'pointer', fontWeight: 600 }}
                >
                  {r.title}
                </button>
                <Button
                  variant="ghost"
                  size="sm"
                  loading={delMutation.isPending && delMutation.variables === r.id}
                  onClick={() => delMutation.mutate(r.id)}
                >
                  <Trash2 size={13} />
                </Button>
              </div>
              <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <Badge tone="neutral">{r.dataFreshness}</Badge>
                <Badge tone="highlight">{r.missingInformation.length} missing item(s)</Badge>
              </div>
            </Card>
          ))}
        </div>
      )}

      {active && (
        <Card>
          <SectionHeader
            title={active.title}
            subtitle={`Generated ${new Date(active.generatedAt).toLocaleString()} • Mode: ${active.providerUsed}`}
          />
          <p style={{ fontSize: 12, color: '#6B4A1B', background: 'var(--color-highlight-soft)', padding: '8px 12px', borderRadius: 8, marginBottom: 14 }}>
            {active.disclaimer}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {active.sections.map((s) => (
              <div key={s.key} style={{ paddingBottom: 10, borderBottom: '1px solid var(--color-border)' }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                  <strong style={{ fontSize: 13.5 }}>{s.title}</strong>
                  <Badge tone={s.status === 'AVAILABLE' ? 'positive' : s.status === 'PARTIAL' ? 'highlight' : 'neutral'}>
                    {s.status}
                  </Badge>
                  {s.isInterpretation && <Badge tone="accent">Interpretation</Badge>}
                </div>
                <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', whiteSpace: 'pre-wrap' }}>{s.content}</p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
