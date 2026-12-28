import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  deleteIngestionDraft,
  extractPdfToIpoDraft,
  listIngestionDrafts,
  publishIngestionDraft,
  type ExtractedIpoDraftPayload,
  type IngestionDraftRecord,
} from '../../services/adminService';
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select } from '../../components/ui';
import styles from './AdminPdfIngestPage.module.css';

type ReviewTab = 'core' | 'profile' | 'financials' | 'shareholding' | 'subscription' | 'risks';

function toNumOrNull(val: string): number | null {
  const t = val.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function numVal(v: number | null | undefined): string {
  return v === null || v === undefined ? '' : String(v);
}

function linesToArray(val: string): string[] {
  return val
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

function getTodayIst(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function autoStatusFromDates(
  next: Pick<ExtractedIpoDraftPayload, 'openDate' | 'closeDate' | 'allotmentDate' | 'listingDate' | 'status'>
): ExtractedIpoDraftPayload['status'] {
  if (next.status === 'WITHDRAWN') return 'WITHDRAWN';
  const today = getTodayIst();
  const open = next.openDate?.slice(0, 10) || null;
  const close = next.closeDate?.slice(0, 10) || null;
  const allotment = next.allotmentDate?.slice(0, 10) || null;
  const listing = next.listingDate?.slice(0, 10) || null;
  if (listing && today >= listing) return 'LISTED';
  if (allotment && today >= allotment) return 'ALLOTTED';
  if (close && today > close) return 'CLOSED';
  if (open && today >= open && (!close || today <= close)) return 'OPEN';
  if (open && today < open) return 'UPCOMING';
  return next.status;
}

export function AdminPdfIngestPage() {
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [stage, setStage] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [publishedSlug, setPublishedSlug] = useState<string | null>(null);
  const [activeDraft, setActiveDraft] = useState<IngestionDraftRecord | null>(null);
  const [draft, setDraft] = useState<ExtractedIpoDraftPayload | null>(null);
  const [tab, setTab] = useState<ReviewTab>('core');

  const draftsQuery = useQuery({
    queryKey: ['admin-pdf-drafts'],
    queryFn: listIngestionDrafts,
  });

  const extractMut = useMutation({
    mutationFn: ({ filename, base64 }: { filename: string; base64: string }) =>
      extractPdfToIpoDraft(filename, base64),
    onSuccess: (res) => {
      setStage(4);
      setErrorMsg(null);
      setPublishedSlug(null);
      setActiveDraft(res.data);
      setDraft(structuredClone(res.data.payload));
      setTab('core');
      void qc.invalidateQueries({ queryKey: ['admin-pdf-drafts'] });
      void qc.invalidateQueries({ queryKey: ['admin-audit'] });
    },
    onError: (err) => {
      setStage(0);
      setErrorMsg((err as Error).message);
    },
  });

  const publishMut = useMutation({
    mutationFn: () => publishIngestionDraft(activeDraft!._id, draft!),
    onSuccess: (res) => {
      setPublishedSlug(res.data.slug);
      setActiveDraft(res.data.draft);
      setDraft(structuredClone(res.data.draft.payload));
      setErrorMsg(null);
      void qc.invalidateQueries({ queryKey: ['admin-pdf-drafts'] });
      void qc.invalidateQueries({ queryKey: ['admin-ipos'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      void qc.invalidateQueries({ queryKey: ['admin-audit'] });
    },
    onError: (err) => setErrorMsg((err as Error).message),
  });

  const deleteMut = useMutation({
    mutationFn: deleteIngestionDraft,
    onSuccess: (_res, id) => {
      if (activeDraft?._id === id) {
        setActiveDraft(null);
        setDraft(null);
        setStage(0);
      }
      void qc.invalidateQueries({ queryKey: ['admin-pdf-drafts'] });
      void qc.invalidateQueries({ queryKey: ['admin-audit'] });
    },
  });

  const processFile = (file: File) => {
    setErrorMsg(null);
    setPublishedSlug(null);
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('Only PDF files (.pdf) are accepted.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setErrorMsg('PDF exceeds the 15 MB upload limit.');
      return;
    }
    setStage(1);
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setStage(2);
      setTimeout(() => setStage((s) => (s === 2 ? 3 : s)), 1400);
      extractMut.mutate({ filename: file.name, base64 });
    };
    reader.readAsDataURL(file);
  };

  const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = '';
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const openDraft = (item: IngestionDraftRecord) => {
    setActiveDraft(item);
    setDraft(structuredClone(item.payload));
    setPublishedSlug(item.publishedSlug);
    setStage(4);
    setTab('core');
    setErrorMsg(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const update = <K extends keyof ExtractedIpoDraftPayload>(key: K, value: ExtractedIpoDraftPayload[K]) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = { ...prev, [key]: value };
      if (key === 'openDate' || key === 'closeDate' || key === 'allotmentDate' || key === 'listingDate') {
        next.status = autoStatusFromDates(next);
      }
      return next;
    });
  };

  const pct =
    activeDraft && activeDraft.totalTrackableFields > 0
      ? Math.round((activeDraft.extractedFieldsCount / activeDraft.totalTrackableFields) * 100)
      : 0;

  const history = draftsQuery.data?.data ?? [];

  return (
    <div className={styles.page}>
      <PageHeader
        title="PDF → IPO Studio"
        description="Upload a deep IPO research PDF (RHP, DRHP, or analysis paper). Python extracts text and AI structures every verified field for review before publishing live."
        actions={
          <Badge tone="positive">
            <ShieldCheck size={12} /> Admin-Only Ingestion
          </Badge>
        }
      />

      {/* Upload Dropzone */}
      <Card>
        <div
          className={`${styles.dropzone} ${dragging ? styles.dropzoneActive : ''}`}
          role="button"
          tabIndex={0}
          onClick={() => !extractMut.isPending && fileInputRef.current?.click()}
          onKeyDown={(e) => e.key === 'Enter' && !extractMut.isPending && fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            onChange={onFileChange}
            style={{ display: 'none' }}
          />
          <div className={styles.dropIcon}>
            {extractMut.isPending ? <Sparkles size={24} /> : <UploadCloud size={24} />}
          </div>
          <h3 className={styles.dropTitle}>
            {extractMut.isPending
              ? 'Extracting structured IPO intelligence…'
              : 'Drop your IPO Research PDF here, or click to browse'}
          </h3>
          <p className={styles.dropSubtitle}>
            Supports text-based RHP, DRHP, prospectus summaries, and research papers up to 15 MB. Missing fields remain strictly <strong>null</strong> — never fabricated.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Badge tone="neutral">Python pypdf</Badge>
            <Badge tone="accent">Structured AI JSON</Badge>
            <Badge tone="neutral">Human Review Required</Badge>
          </div>
        </div>

        {/* 4-Step Live Pipeline */}
        <div className={styles.pipeline} style={{ marginTop: 14 }}>
          {[
            { num: 1, label: 'Validate %PDF- header' },
            { num: 2, label: 'Extract pages (pypdf)' },
            { num: 3, label: 'AI structured mapping' },
            { num: 4, label: 'Review & publish live' },
          ].map((step) => {
            const done = stage > step.num || (step.num === 4 && Boolean(publishedSlug));
            const active = stage === step.num && !done;
            return (
              <div
                key={step.num}
                className={`${styles.stage} ${active ? styles.stageActive : ''} ${done ? styles.stageDone : ''}`}
              >
                <span className={styles.stageNum}>{done ? '✓' : step.num}</span>
                <span>{step.label}</span>
              </div>
            );
          })}
        </div>

        {errorMsg && (
          <div style={{ marginTop: 12, padding: '10px 14px', borderRadius: 8, border: '1px solid var(--color-negative-border)', background: 'var(--color-negative-soft)', color: 'var(--color-negative)', fontSize: 13 }}>
            {errorMsg}
          </div>
        )}
      </Card>

      {/* Published Confirmation Banner */}
      {publishedSlug && (
        <div className={styles.successBanner}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <CheckCircle2 size={20} color="var(--color-accent)" />
            <div>
              <strong style={{ color: 'var(--color-text)', fontSize: 14 }}>
                IPO published live to MongoDB Atlas &amp; Redis cache refreshed
              </strong>
              <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                Now visible across Dashboard, IPO Explorer, Calendar, Financials, Valuation, Risks, and AI Research.
              </div>
            </div>
          </div>
          <Link to={`/ipos/${publishedSlug}`}>
            <Button variant="primary" size="sm" rightIcon={<ExternalLink size={13} />}>
              Open Live IPO Page
            </Button>
          </Link>
        </div>
      )}

      {/* Structured Review & Editor */}
      {activeDraft && draft && (
        <Card>
          <div className={styles.summaryBar}>
            <div className={styles.summaryTop}>
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 700, color: 'var(--color-text)' }}>
                  {draft.companyName}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                  <Badge tone="neutral">{activeDraft.filename}</Badge>
                  <Badge tone="neutral">{activeDraft.pageCount} pages</Badge>
                  <Badge tone="accent">{activeDraft.modelUsed}</Badge>
                  <Badge tone={activeDraft.status === 'PUBLISHED' ? 'positive' : 'highlight'}>
                    {activeDraft.status}
                  </Badge>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>
                  Extraction Coverage
                </div>
                <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-accent)', fontVariantNumeric: 'tabular-nums' }}>
                  {activeDraft.extractedFieldsCount} / {activeDraft.totalTrackableFields} ({pct}%)
                </div>
              </div>
            </div>
            <div className={styles.progressTrack}>
              <div className={styles.progressFill} style={{ width: `${pct}%` }} />
            </div>
            {activeDraft.missingFields.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', fontSize: 11.5, color: 'var(--color-text-secondary)' }}>
                <span>Not disclosed in PDF:</span>
                {activeDraft.missingFields.map((f) => (
                  <Badge key={f} tone="highlight">{f}</Badge>
                ))}
              </div>
            )}
          </div>

          <div className={styles.tabBar} style={{ marginTop: 18 }}>
            {(
              [
                ['core', 'Core & Dates'],
                ['profile', 'Business Profile'],
                ['financials', `Financials (${draft.financials.length})`],
                ['shareholding', `Shareholding & Objects (${draft.objectives.length})`],
                ['subscription', `Subscription & Peers (${draft.peers.length})`],
                ['risks', `Risk Factors (${draft.risks.length})`],
              ] as Array<[ReviewTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`${styles.tabBtn} ${tab === id ? styles.tabBtnActive : ''}`}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>

          <div style={{ marginTop: 16 }}>
            {tab === 'core' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className={styles.grid3}>
                  <Input label="Company Name" value={draft.companyName} onChange={(e) => update('companyName', e.target.value)} />
                  <Input label="URL Slug" value={draft.slug} onChange={(e) => update('slug', e.target.value)} />
                  <Input label="Symbol / Ticker" value={draft.symbol ?? ''} onChange={(e) => update('symbol', e.target.value || null)} />
                  <Select
                    label="Category"
                    value={draft.category}
                    onChange={(e) => update('category', e.target.value as 'MAINBOARD' | 'SME')}
                    options={[
                      { value: 'MAINBOARD', label: 'Mainboard' },
                      { value: 'SME', label: 'SME' },
                    ]}
                  />
                  <Select
                    label="Exchange"
                    value={draft.exchange}
                    onChange={(e) => update('exchange', e.target.value as 'NSE' | 'BSE' | 'NSE_BSE')}
                    options={[
                      { value: 'NSE_BSE', label: 'NSE & BSE' },
                      { value: 'NSE', label: 'NSE' },
                      { value: 'BSE', label: 'BSE' },
                    ]}
                  />
                  <div className={styles.field}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <label className={styles.label}>Status</label>
                      <Badge tone="accent">Auto (IST dates)</Badge>
                    </div>
                    <Select
                      value={draft.status}
                      onChange={(e) => update('status', e.target.value as ExtractedIpoDraftPayload['status'])}
                      options={[
                        { value: 'ANNOUNCED', label: 'Announced' },
                        { value: 'UPCOMING', label: 'Upcoming' },
                        { value: 'OPEN', label: 'Open' },
                        { value: 'CLOSED', label: 'Closed' },
                        { value: 'ALLOTTED', label: 'Allotted' },
                        { value: 'LISTED', label: 'Listed' },
                        { value: 'WITHDRAWN', label: 'Withdrawn (manual override)' },
                      ]}
                    />
                  </div>
                  <Input label="Industry" value={draft.industry ?? ''} onChange={(e) => update('industry', e.target.value || null)} />
                  <Input label="Registrar" value={draft.registrar ?? ''} onChange={(e) => update('registrar', e.target.value || null)} />
                </div>

                <div className={styles.grid3}>
                  <Input label="Price Band Low (₹)" type="number" value={numVal(draft.priceBandLow)} onChange={(e) => update('priceBandLow', toNumOrNull(e.target.value))} />
                  <Input label="Price Band High (₹)" type="number" value={numVal(draft.priceBandHigh)} onChange={(e) => update('priceBandHigh', toNumOrNull(e.target.value))} />
                  <Input label="Lot Size (shares)" type="number" value={numVal(draft.lotSize)} onChange={(e) => update('lotSize', toNumOrNull(e.target.value))} />
                  <Input label="Total Issue Size (₹ Cr)" type="number" value={numVal(draft.issueSizeCr)} onChange={(e) => update('issueSizeCr', toNumOrNull(e.target.value))} />
                  <Input label="Fresh Issue (₹ Cr)" type="number" value={numVal(draft.freshIssueCr)} onChange={(e) => update('freshIssueCr', toNumOrNull(e.target.value))} />
                  <Input label="Offer for Sale (₹ Cr)" type="number" value={numVal(draft.offerForSaleCr)} onChange={(e) => update('offerForSaleCr', toNumOrNull(e.target.value))} />
                </div>

                <div className={styles.grid3}>
                  <Input label="Open Date (YYYY-MM-DD)" value={draft.openDate ?? ''} onChange={(e) => update('openDate', e.target.value || null)} placeholder="2026-12-18" />
                  <Input label="Close Date (YYYY-MM-DD)" value={draft.closeDate ?? ''} onChange={(e) => update('closeDate', e.target.value || null)} placeholder="2026-12-22" />
                  <Input label="Allotment Date" value={draft.allotmentDate ?? ''} onChange={(e) => update('allotmentDate', e.target.value || null)} />
                  <Input label="Refund / Demat Date" value={draft.dematRefundDate ?? ''} onChange={(e) => update('dematRefundDate', e.target.value || null)} />
                  <Input label="Listing Date" value={draft.listingDate ?? ''} onChange={(e) => update('listingDate', e.target.value || null)} />
                  <Input label="Listing Gain (%)" type="number" value={numVal(draft.listingGainPct)} onChange={(e) => update('listingGainPct', toNumOrNull(e.target.value))} />
                </div>

                <div className={styles.field}>
                  <label className={styles.label}>Book-Running Lead Managers (one per line)</label>
                  <textarea
                    className={styles.textarea}
                    value={draft.leadManagers.join('\n')}
                    onChange={(e) => update('leadManagers', linesToArray(e.target.value))}
                  />
                </div>
              </div>
            )}

            {tab === 'profile' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className={styles.field}>
                  <label className={styles.label}>Company Description</label>
                  <textarea
                    className={styles.textarea}
                    value={draft.profile.description ?? ''}
                    onChange={(e) => update('profile', { ...draft.profile, description: e.target.value || null })}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Business Model</label>
                  <textarea
                    className={styles.textarea}
                    value={draft.profile.businessModel ?? ''}
                    onChange={(e) => update('profile', { ...draft.profile, businessModel: e.target.value || null })}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Beginner-Friendly Explanation</label>
                  <textarea
                    className={styles.textarea}
                    value={draft.profile.simpleExplanation ?? ''}
                    onChange={(e) => update('profile', { ...draft.profile, simpleExplanation: e.target.value || null })}
                  />
                </div>
                <div className={styles.grid2}>
                  <div className={styles.field}>
                    <label className={styles.label}>Products &amp; Services (one per line)</label>
                    <textarea
                      className={styles.textarea}
                      value={draft.profile.productsAndServices.join('\n')}
                      onChange={(e) => update('profile', { ...draft.profile, productsAndServices: linesToArray(e.target.value) })}
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Competitive Strengths (one per line)</label>
                    <textarea
                      className={styles.textarea}
                      value={draft.profile.competitiveAdvantages.join('\n')}
                      onChange={(e) => update('profile', { ...draft.profile, competitiveAdvantages: linesToArray(e.target.value) })}
                    />
                  </div>
                </div>
              </div>
            )}

            {tab === 'financials' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Period</th>
                        <th>Revenue (Cr)</th>
                        <th>EBITDA (Cr)</th>
                        <th>EBITDA %</th>
                        <th>PAT (Cr)</th>
                        <th>PAT %</th>
                        <th>EPS (₹)</th>
                        <th>Net Worth</th>
                        <th>Debt</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {draft.financials.map((row, idx) => (
                        <tr key={idx}>
                          <td>
                            <input
                              className={styles.cellInput}
                              value={row.financialYear}
                              onChange={(e) => {
                                const next = [...draft.financials];
                                next[idx] = { ...row, financialYear: e.target.value };
                                update('financials', next);
                              }}
                            />
                          </td>
                          {(['revenueCr', 'ebitdaCr', 'ebitdaMarginPct', 'patCr', 'patMarginPct', 'eps', 'netWorthCr', 'borrowingsCr'] as const).map((field) => (
                            <td key={field}>
                              <input
                                className={styles.cellInput}
                                type="number"
                                step="any"
                                value={numVal(row[field])}
                                onChange={(e) => {
                                  const next = [...draft.financials];
                                  next[idx] = { ...row, [field]: toNumOrNull(e.target.value) };
                                  update('financials', next);
                                }}
                              />
                            </td>
                          ))}
                          <td>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => update('financials', draft.financials.filter((_, i) => i !== idx))}
                            >
                              <Trash2 size={13} />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Plus size={13} />}
                    onClick={() =>
                      update('financials', [
                        ...draft.financials,
                        {
                          financialYear: 'FY26',
                          isEstimate: false,
                          revenueCr: null,
                          ebitdaCr: null,
                          ebitdaMarginPct: null,
                          patCr: null,
                          patMarginPct: null,
                          eps: null,
                          netWorthCr: null,
                          borrowingsCr: null,
                          operatingCashFlowCr: null,
                        },
                      ])
                    }
                  >
                    Add Financial Year
                  </Button>
                </div>
              </div>
            )}

            {tab === 'shareholding' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className={styles.grid3}>
                  <Input label="Pre-IPO Promoter (%)" type="number" value={numVal(draft.shareholding.preIpoPromoterPct)} onChange={(e) => update('shareholding', { ...draft.shareholding, preIpoPromoterPct: toNumOrNull(e.target.value) })} />
                  <Input label="Post-IPO Promoter (%)" type="number" value={numVal(draft.shareholding.postIpoPromoterPct)} onChange={(e) => update('shareholding', { ...draft.shareholding, postIpoPromoterPct: toNumOrNull(e.target.value) })} />
                  <Input label="Public / Others (%)" type="number" value={numVal(draft.shareholding.publicPct)} onChange={(e) => update('shareholding', { ...draft.shareholding, publicPct: toNumOrNull(e.target.value) })} />
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Promoters (one per line)</label>
                  <textarea
                    className={styles.textarea}
                    value={draft.shareholding.promoters.join('\n')}
                    onChange={(e) => update('shareholding', { ...draft.shareholding, promoters: linesToArray(e.target.value) })}
                  />
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-text)' }}>Objects of the Issue</div>
                {draft.objectives.map((o, idx) => (
                  <div key={idx} className={styles.itemCard}>
                    <div className={styles.grid3}>
                      <Input label="Title" value={o.title} onChange={(e) => {
                        const next = [...draft.objectives];
                        next[idx] = { ...o, title: e.target.value };
                        update('objectives', next);
                      }} />
                      <Input label="Amount (₹ Cr)" type="number" value={numVal(o.amountCr)} onChange={(e) => {
                        const next = [...draft.objectives];
                        next[idx] = { ...o, amountCr: toNumOrNull(e.target.value) };
                        update('objectives', next);
                      }} />
                      <Input label="% of Fresh Issue" type="number" value={numVal(o.percentageOfFreshIssue)} onChange={(e) => {
                        const next = [...draft.objectives];
                        next[idx] = { ...o, percentageOfFreshIssue: toNumOrNull(e.target.value) };
                        update('objectives', next);
                      }} />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'subscription' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className={styles.grid3}>
                  <Input label="Total Subscription (×)" type="number" value={numVal(draft.subscription.total)} onChange={(e) => update('subscription', { ...draft.subscription, total: toNumOrNull(e.target.value) })} />
                  <Input label="QIB (×)" type="number" value={numVal(draft.subscription.qib)} onChange={(e) => update('subscription', { ...draft.subscription, qib: toNumOrNull(e.target.value) })} />
                  <Input label="NII (×)" type="number" value={numVal(draft.subscription.nii)} onChange={(e) => update('subscription', { ...draft.subscription, nii: toNumOrNull(e.target.value) })} />
                  <Input label="Retail (×)" type="number" value={numVal(draft.subscription.retail)} onChange={(e) => update('subscription', { ...draft.subscription, retail: toNumOrNull(e.target.value) })} />
                  <Input label="Employee (×)" type="number" value={numVal(draft.subscription.employee)} onChange={(e) => update('subscription', { ...draft.subscription, employee: toNumOrNull(e.target.value) })} />
                </div>

                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-text)' }}>Comparable Peers</div>
                {draft.peers.length === 0 ? (
                  <p style={{ fontSize: 12.5, color: 'var(--color-text-muted)', margin: 0 }}>No peer comparison table disclosed in this PDF.</p>
                ) : (
                  <div className={styles.tableWrap}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Company</th>
                          <th>Period</th>
                          <th>Revenue (Cr)</th>
                          <th>EBITDA %</th>
                          <th>PAT %</th>
                          <th>EPS</th>
                          <th>P/E</th>
                          <th>D/E</th>
                        </tr>
                      </thead>
                      <tbody>
                        {draft.peers.map((p, idx) => (
                          <tr key={idx}>
                            <td><strong>{p.companyName}</strong></td>
                            <td>{p.reportingPeriod ?? '—'}</td>
                            <td>{p.revenueCr ?? '—'}</td>
                            <td>{p.ebitdaMarginPct ?? '—'}</td>
                            <td>{p.patMarginPct ?? '—'}</td>
                            <td>{p.eps ?? '—'}</td>
                            <td>{p.peRatio ?? '—'}</td>
                            <td>{p.debtToEquity ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {tab === 'risks' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {draft.risks.length === 0 ? (
                  <p style={{ fontSize: 12.5, color: 'var(--color-text-muted)', margin: 0 }}>No explicit risk factors extracted from this PDF.</p>
                ) : (
                  draft.risks.map((r, idx) => (
                    <div key={idx} className={styles.itemCard}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <Badge tone="highlight">{r.category}</Badge>
                        {r.pageReference && <Badge tone="neutral">{r.pageReference}</Badge>}
                      </div>
                      <Input
                        label="Risk Title"
                        value={r.title}
                        onChange={(e) => {
                          const next = [...draft.risks];
                          next[idx] = { ...r, title: e.target.value };
                          update('risks', next);
                        }}
                      />
                      <textarea
                        className={styles.textarea}
                        value={r.simpleExplanation}
                        onChange={(e) => {
                          const next = [...draft.risks];
                          next[idx] = { ...r, simpleExplanation: e.target.value };
                          update('risks', next);
                        }}
                      />
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          <div className={styles.actionBar} style={{ marginTop: 20 }}>
            <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
              Publishing writes to <strong>MongoDB Atlas</strong>, attaches full research tabs to <code>/ipos/{draft.slug}</code>, clears <strong>Redis cache</strong>, and logs an immutable audit event.
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button variant="secondary" size="sm" onClick={() => { setActiveDraft(null); setDraft(null); setStage(0); }}>
                Close Editor
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={publishMut.isPending}
                onClick={() => publishMut.mutate()}
              >
                {publishMut.isPending
                  ? 'Publishing…'
                  : activeDraft.status === 'PUBLISHED'
                    ? 'Update Published IPO'
                    : 'Publish IPO Live'}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Ingestion History */}
      <Card>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 700, marginBottom: 12, color: 'var(--color-text)' }}>
          Ingested Research PDFs ({history.length})
        </div>
        {history.length === 0 ? (
          <EmptyState
            icon={<FileText size={24} color="var(--color-text-muted)" />}
            title="No research PDFs ingested yet"
            description="Upload your first IPO research paper above to extract structured financials, dates, peers, and risks."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {history.map((item) => {
              const cov = item.totalTrackableFields > 0 ? Math.round((item.extractedFieldsCount / item.totalTrackableFields) * 100) : 0;
              return (
                <div
                  key={item._id}
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-bg)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 10,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--color-text)' }}>
                      {item.payload?.companyName || item.filename}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                      <Badge tone={item.status === 'PUBLISHED' ? 'positive' : 'highlight'}>{item.status}</Badge>
                      <Badge tone="neutral">{item.filename}</Badge>
                      <Badge tone="neutral">{item.pageCount} pages</Badge>
                      <Badge tone="accent">{cov}% extracted</Badge>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Button variant="secondary" size="sm" onClick={() => openDraft(item)}>
                      Review / Edit
                    </Button>
                    {item.publishedSlug && (
                      <Link to={`/ipos/${item.publishedSlug}`}>
                        <Button variant="primary" size="sm" rightIcon={<ExternalLink size={12} />}>
                          Live Page
                        </Button>
                      </Link>
                    )}
                    <Button variant="danger" size="sm" onClick={() => deleteMut.mutate(item._id)}>
                      <Trash2 size={13} />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
