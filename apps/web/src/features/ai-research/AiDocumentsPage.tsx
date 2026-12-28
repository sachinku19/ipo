import { useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, ShieldCheck, Sparkles, Trash2, UploadCloud } from 'lucide-react';
import type { ResearchDocumentType } from '@ipovista/shared-types';
import { ROUTE_PATHS } from '@ipovista/config';
import { useAuth } from '../../app/providers/AuthProvider';
import {
  deleteResearchDocument,
  fetchDocumentPage,
  fetchDocuments,
  uploadResearchPdf,
} from '../../services/aiResearchService';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Select } from '../../components/ui';
import { FormattedPdfPage } from './FormattedPdfPage';

export function AiDocumentsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [docType, setDocType] = useState<ResearchDocumentType>('RHP');
  const [ipoSlug, setIpoSlug] = useState('anjali-labtech-ipo');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [viewing, setViewing] = useState<{ id: string; page: number } | null>(null);
  const [rawMode, setRawMode] = useState(false);
  const [copied, setCopied] = useState(false);

  const docsQuery = useQuery({
    queryKey: ['ai-docs-all'],
    queryFn: () => fetchDocuments(),
    refetchInterval: (q) =>
      q.state.data?.data.some((d) => d.processingStatus === 'UPLOADED' || d.processingStatus === 'PROCESSING')
        ? 1500
        : false,
  });

  const pageQuery = useQuery({
    queryKey: ['viewer-page', viewing?.id, viewing?.page],
    queryFn: () => fetchDocumentPage(viewing!.id, viewing!.page),
    enabled: Boolean(viewing),
  });

  const uploadMutation = useMutation({
    mutationFn: uploadResearchPdf,
    onSuccess: (res) => {
      setFeedback(`Uploaded "${res.data.originalFilename}" — queued for background extraction.`);
      void queryClient.invalidateQueries({ queryKey: ['ai-docs-all'] });
    },
    onError: (err) => setFeedback((err as Error).message),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteResearchDocument,
    onSuccess: () => {
      setViewing(null);
      void queryClient.invalidateQueries({ queryKey: ['ai-docs-all'] });
    },
  });

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf') {
      setFeedback('Only PDF files (application/pdf) are accepted.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      uploadMutation.mutate({
        filename: file.name,
        mimeType: file.type,
        contentBase64: base64,
        ipoSlug: ipoSlug.trim() || null,
        documentType: docType,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const docs = docsQuery.data?.data ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <PageHeader
        title="IPO Document Explorer"
        description="Manage document uploads and research PDFs."
        breadcrumb={[
          { label: 'AI Research', to: ROUTE_PATHS.aiResearch },
          { label: 'Documents' },
        ]}
      />

      <Card>
        {isAdmin ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'end', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'end' }}>
              <Select
                label="Document Type"
                value={docType}
                onChange={(e) => setDocType(e.target.value as ResearchDocumentType)}
                options={[
                  { value: 'RHP', label: 'RHP' },
                  { value: 'DRHP', label: 'DRHP' },
                  { value: 'PROSPECTUS', label: 'Prospectus' },
                  { value: 'ANNUAL_REPORT', label: 'Annual Report' },
                  { value: 'FINANCIAL_STATEMENTS', label: 'Financial Statements' },
                  { value: 'RESEARCH_PDF', label: 'Research PDF' },
                ]}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ fontSize: 12, color: 'var(--color-text-secondary)', fontWeight: 500 }}>IPO Slug</label>
                <input
                  value={ipoSlug}
                  onChange={(e) => setIpoSlug(e.target.value)}
                  placeholder="anjali-labtech-ipo"
                  style={{
                    padding: '9px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--color-border-strong)',
                    background: 'var(--color-input-bg)',
                    color: 'var(--color-text)',
                  }}
                />
              </div>
              <label style={{ cursor: 'pointer' }}>
                <input type="file" accept="application/pdf" onChange={handleFile} style={{ display: 'none' }} />
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '9px 14px',
                    borderRadius: 8,
                    background: 'var(--color-accent)',
                    color: 'var(--color-text-inverse)',
                    fontSize: 13,
                    fontWeight: 500,
                  }}
                >
                  <UploadCloud size={15} /> {uploadMutation.isPending ? 'Uploading…' : 'Upload PDF'}
                </span>
              </label>
            </div>
            <Link to="/admin/pdf-ingest">
              <Button variant="secondary" size="sm" leftIcon={<Sparkles size={13} />}>
                Open PDF → IPO Studio
              </Button>
            </Link>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 13, color: 'var(--color-text-secondary)' }}>
            <Badge tone="neutral"><ShieldCheck size={12} /> Admin-Only Uploads</Badge>
            <span>Only verified IPOVISTA administrators can upload or delete RHP/DRHP research PDFs.</span>
          </div>
        )}
        {feedback && <p style={{ marginTop: 10, fontSize: 12.5, color: 'var(--color-text-secondary)' }}>{feedback}</p>}
      </Card>

      {docsQuery.isError ? (
        <ErrorState message={(docsQuery.error as Error).message} onRetry={() => void docsQuery.refetch()} />
      ) : docs.length === 0 ? (
        <EmptyState
          title="No documents available"
          description="Uploaded RHP, DRHP, and research PDFs appear here once indexed."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {docs.map((d) => (
            <Card key={d.id} compact>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{d.originalFilename}</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                    <Badge tone={d.processingStatus === 'INDEXED' ? 'positive' : d.processingStatus === 'FAILED' ? 'negative' : 'highlight'}>
                      {d.processingStatus}
                    </Badge>
                    <Badge tone="neutral">{d.documentType}</Badge>
                    <Badge tone="neutral">{d.pageCount} pages</Badge>
                    <Badge tone="neutral">{d.chunkCount} chunks</Badge>
                    {d.injectionFlags > 0 && <Badge tone="highlight">{d.injectionFlags} injection flag(s)</Badge>}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {d.pageCount > 0 && (
                    <Button variant="secondary" size="sm" onClick={() => setViewing({ id: d.id, page: 1 })}>
                      View Page 1
                    </Button>
                  )}
                  {isAdmin && (
                    <Button
                      variant="danger"
                      size="sm"
                      loading={deleteMutation.isPending && deleteMutation.variables === d.id}
                      onClick={() => deleteMutation.mutate(d.id)}
                    >
                      <Trash2 size={13} />
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {viewing && pageQuery.data?.data && (
        <Card>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong>
                Page {pageQuery.data.data.pageNumber} / {pageQuery.data.data.totalPages}
              </strong>
              <Badge tone="neutral">{pageQuery.data.data.section}</Badge>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <Button
                variant={rawMode ? 'secondary' : 'primary'}
                size="sm"
                onClick={() => setRawMode(false)}
              >
                Formatted
              </Button>
              <Button
                variant={rawMode ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setRawMode(true)}
              >
                Raw
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(pageQuery.data!.data.text);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1600);
                }}
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={viewing.page <= 1}
                onClick={() => setViewing({ ...viewing, page: viewing.page - 1 })}
              >
                Prev
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={viewing.page >= pageQuery.data.data.totalPages}
                onClick={() => setViewing({ ...viewing, page: viewing.page + 1 })}
              >
                Next
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setViewing(null)}>Close</Button>
            </div>
          </div>
          <FormattedPdfPage
            text={pageQuery.data.data.text}
            filename={docs.find((d) => d.id === viewing.id)?.originalFilename}
            pageNumber={pageQuery.data.data.pageNumber}
            totalPages={pageQuery.data.data.totalPages}
            section={pageQuery.data.data.section}
            rawMode={rawMode}
          />
        </Card>
      )}
    </div>
  );
}
