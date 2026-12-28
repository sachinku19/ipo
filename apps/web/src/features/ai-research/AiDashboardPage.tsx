import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { FileText, MessageSquare, FileBarChart2, Sparkles, ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchAiStatus, fetchDocuments, fetchReports } from '../../services/aiResearchService';
import { Badge, Button, Card, PageHeader, SectionHeader, StatDisplay } from '../../components/ui';

const QUICK_PROMPTS = [
  'Explain this company’s business model in simple words.',
  'What percentage of the issue is fresh issue and OFS?',
  'What are the major risk factors mentioned in the document?',
  'Explain its valuation in simple terms.',
  'What information is missing from the available documents?',
];

export function AiDashboardPage() {
  const statusQuery = useQuery({ queryKey: ['ai-status'], queryFn: fetchAiStatus });
  const docsQuery = useQuery({ queryKey: ['ai-docs'], queryFn: () => fetchDocuments() });
  const reportsQuery = useQuery({ queryKey: ['ai-reports'], queryFn: fetchReports });

  const status = statusQuery.data?.data;
  const docs = docsQuery.data?.data ?? [];
  const reports = reportsQuery.data?.data ?? [];

  return (
    <motion.div
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <PageHeader
        title="IPOVISTA Intelligence"
        description="Evidence-backed IPO research powered by document extraction, deterministic calculations, and strict citations."
        breadcrumb={[{ label: 'Dashboard', to: ROUTE_PATHS.overview }, { label: 'AI Research' }]}
        actions={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link to={ROUTE_PATHS.aiResearchDocuments}>
              <Button variant="secondary" size="sm" leftIcon={<FileText size={14} />}>Upload PDF</Button>
            </Link>
            <Link to={ROUTE_PATHS.aiResearchChat}>
              <Button variant="primary" size="sm" leftIcon={<MessageSquare size={14} />}>Open Workspace</Button>
            </Link>
          </div>
        }
      />

      <Card variant="subtle" compact>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 'var(--text-caption)' }}>
          <ShieldCheck size={17} color={status?.configured ? 'var(--color-accent)' : 'var(--color-highlight)'} style={{ flexShrink: 0 }} />
          <span>{status?.notice ?? 'Checking AI provider configuration…'}</span>
        </div>
      </Card>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
        <Card compact>
          <StatDisplay
            label="AI Mode"
            value={status?.configured ? 'LLM Active' : 'Evidence Only'}
            meta={status?.provider ? `Provider: ${status.provider}` : undefined}
          />
        </Card>
        <Card compact>
          <StatDisplay label="Indexed Documents" value={docs.length} meta="Private PDF library" />
        </Card>
        <Card compact>
          <StatDisplay label="Saved Reports" value={reports.length} meta="Evidence-backed briefs" />
        </Card>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 14 }}>
        <Card>
          <SectionHeader title="Research Workspace" subtitle="Chat with inline citations & side-by-side page viewer." />
          <Link to={ROUTE_PATHS.aiResearchChat}>
            <Button variant="primary" size="sm" leftIcon={<MessageSquare size={14} />}>Launch Chat Workspace</Button>
          </Link>
        </Card>
        <Card>
          <SectionHeader title="Document Explorer" subtitle="Upload RHP/DRHP PDFs for async extraction & chunking." />
          <Link to={ROUTE_PATHS.aiResearchDocuments}>
            <Button variant="secondary" size="sm" leftIcon={<FileText size={14} />}>Manage Documents</Button>
          </Link>
        </Card>
        <Card>
          <SectionHeader title="Research Reports" subtitle="Generate and reopen structured IPO research reports." />
          <Link to={ROUTE_PATHS.aiResearchReports}>
            <Button variant="secondary" size="sm" leftIcon={<FileBarChart2 size={14} />}>Open Reports</Button>
          </Link>
        </Card>
      </div>

      <Card>
        <SectionHeader title="Suggested Research Questions" subtitle="Jump straight into the grounded assistant." />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {QUICK_PROMPTS.map((q) => (
            <Link
              key={q}
              to={`${ROUTE_PATHS.aiResearchChat}?q=${encodeURIComponent(q)}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 12px',
                borderRadius: 'var(--radius-full)',
                border: '1px solid var(--color-border)',
                background: 'var(--color-bg)',
                fontSize: 'var(--text-caption)',
              }}
            >
              <Sparkles size={12} color="var(--color-accent)" />
              {q}
            </Link>
          ))}
        </div>
        <div style={{ marginTop: 12 }}>
          <Badge tone="neutral">All facts traceable to documents or deterministic formulas</Badge>
        </div>
      </Card>
    </motion.div>
  );
}
