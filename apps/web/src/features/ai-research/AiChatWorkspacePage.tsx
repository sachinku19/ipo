import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { BookOpen, Send, ShieldAlert, FileText } from 'lucide-react';
import type { ResearchCitation, ResearchConversation, ResearchMessage } from '@ipovista/shared-types';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchIpoList } from '../../services/ipoService';
import {
  fetchConversations,
  fetchDocumentPage,
  fetchDocuments,
  sendAiChat,
} from '../../services/aiResearchService';
import { Badge, Button, EmptyState, PageHeader, Select } from '../../components/ui';
import styles from './AiWorkspace.module.css';

export function AiChatWorkspacePage() {
  const params = useParams();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const [selectedSlug, setSelectedSlug] = useState(params.ipoSlug ?? 'anjali-labtech-ipo');
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ResearchMessage[]>([]);
  const [input, setInput] = useState(searchParams.get('q') ?? '');
  const [selectedCitation, setSelectedCitation] = useState<ResearchCitation | null>(null);

  const iposQuery = useQuery({ queryKey: ['ai-ipos'], queryFn: () => fetchIpoList({ limit: 50 }) });
  const docsQuery = useQuery({ queryKey: ['ai-docs', selectedSlug], queryFn: () => fetchDocuments(selectedSlug) });
  const convsQuery = useQuery({ queryKey: ['ai-convs'], queryFn: fetchConversations });

  const pageQuery = useQuery({
    queryKey: ['ai-doc-page', selectedCitation?.documentId, selectedCitation?.pageNumber],
    queryFn: () => fetchDocumentPage(selectedCitation!.documentId, selectedCitation!.pageNumber),
    enabled: Boolean(selectedCitation),
  });

  useEffect(() => {
    if (params.ipoSlug) setSelectedSlug(params.ipoSlug);
  }, [params.ipoSlug]);

  const chatMutation = useMutation({
    mutationFn: (q: string) =>
      sendAiChat({ question: q, ipoSlug: selectedSlug || null, conversationId: activeConvId }),
    onSuccess: (res) => {
      setActiveConvId(res.data.conversation.id);
      setMessages(res.data.conversation.messages);
      setInput('');
      if (res.data.reply.citations.length > 0) {
        setSelectedCitation(res.data.reply.citations[0]);
      }
      void queryClient.invalidateQueries({ queryKey: ['ai-convs'] });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (input.trim().length < 3 || chatMutation.isPending) return;
    chatMutation.mutate(input.trim());
  };

  const openConversation = (c: ResearchConversation) => {
    setActiveConvId(c.id);
    setMessages(c.messages);
    if (c.ipoSlug) setSelectedSlug(c.ipoSlug);
  };

  const ipos = iposQuery.data?.data ?? [];
  const docs = docsQuery.data?.data ?? [];
  const convs = convsQuery.data?.data ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="AI Research Workspace"
        description="Ask grounded questions backed by indexed PDF pages and deterministic calculations."
        breadcrumb={[
          { label: 'AI Research', to: ROUTE_PATHS.aiResearch },
          { label: 'Workspace' },
        ]}
        actions={
          <Link to={ROUTE_PATHS.aiResearchDocuments}>
            <Button variant="secondary" size="sm" leftIcon={<FileText size={14} />}>Manage PDFs</Button>
          </Link>
        }
      />

      <div className={styles.workspace}>
        {/* Left panel */}
        <aside className={styles.panel}>
          <Select
            label="Selected IPO"
            value={selectedSlug}
            onChange={(e) => setSelectedSlug(e.target.value)}
            options={[
              { value: '', label: 'All documents' },
              ...ipos.map((i) => ({ value: i.slug, label: i.companyName })),
            ]}
          />

          <div className={styles.panelTitle}>Available Documents ({docs.length})</div>
          {docs.length === 0 ? (
            <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
              No PDFs uploaded for this IPO yet.
            </span>
          ) : (
            docs.map((d) => (
              <div key={d.id} className={styles.itemBtn}>
                <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.originalFilename}</div>
                <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>{d.processingStatus} • {d.pageCount}p</div>
              </div>
            ))
          )}

          <div className={styles.panelTitle} style={{ marginTop: 6 }}>Saved Conversations</div>
          <button
            type="button"
            className={styles.itemBtn}
            onClick={() => { setActiveConvId(null); setMessages([]); setSelectedCitation(null); }}
          >
            + New conversation
          </button>
          {convs.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`${styles.itemBtn} ${activeConvId === c.id ? styles.itemBtnActive : ''}`}
              onClick={() => openConversation(c)}
            >
              {c.title}
            </button>
          ))}
        </aside>

        {/* Main chat panel */}
        <section className={styles.panel}>
          <div className={styles.messages}>
            {messages.length === 0 ? (
              <EmptyState
                icon={<BookOpen size={24} color="var(--color-accent)" />}
                title="Start grounded IPO research"
                description="Ask about business model, fresh issue vs OFS, valuation, or disclosed risk factors."
              />
            ) : (
              messages.map((m) => (
                <div key={m.id} className={`${styles.msg} ${m.role === 'user' ? styles.msgUser : styles.msgAssistant}`}>
                  <div>{m.content}</div>
                  {m.safetyNotice && (
                    <div style={{ marginTop: 8, display: 'flex', gap: 6, alignItems: 'center', fontSize: 11.5, color: '#8A5F23' }}>
                      <ShieldAlert size={13} /> {m.safetyNotice}
                    </div>
                  )}
                  {m.citations.length > 0 && (
                    <div className={styles.citRow}>
                      {m.citations.map((c, idx) => (
                        <button key={c.id} type="button" className={styles.citBtn} onClick={() => setSelectedCitation(c)}>
                          [{idx + 1}] {c.section} • p.{c.pageNumber}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 8 }}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question grounded in documents & financials…"
              style={{
                flex: 1,
                padding: '9px 12px',
                borderRadius: 8,
                border: '1px solid var(--color-border-strong)',
                background: 'var(--color-surface)',
              }}
            />
            <Button type="submit" variant="primary" disabled={chatMutation.isPending} leftIcon={<Send size={14} />}>
              {chatMutation.isPending ? 'Thinking…' : 'Ask'}
            </Button>
          </form>
        </section>

        {/* Right-side source inspector */}
        <aside className={styles.panel}>
          <div className={styles.panelTitle}>Source Evidence Inspector</div>
          {!selectedCitation ? (
            <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
              Click any inline citation badge to inspect the exact document page and extracted evidence.
            </span>
          ) : (
            <>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <Badge tone="accent">Page {selectedCitation.pageNumber}</Badge>
                <Badge tone="neutral">{selectedCitation.section}</Badge>
                <Badge tone={selectedCitation.verificationStatus === 'VERIFIED' ? 'positive' : 'highlight'}>
                  {selectedCitation.verificationStatus}
                </Badge>
              </div>
              <div style={{ fontSize: 12, fontWeight: 600 }}>{selectedCitation.documentName}</div>
              <div className={styles.excerptBox}>
                {pageQuery.isLoading ? 'Loading page…' : pageQuery.data?.data?.text ?? selectedCitation.excerpt}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
