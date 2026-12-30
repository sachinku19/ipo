import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  ChevronRight,
  Cpu,
  FileBarChart2,
  FileText,
  FolderOpen,
  Home,
  Info,
  MessageSquare,
  Sparkles,
  Upload,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchAiStatus, fetchDocuments, fetchReports } from '../../services/aiResearchService';
import { Button } from '../../components/ui';
import styles from './AiDashboardPage.module.css';

const QUICK_PROMPTS = [
  'Explain this company’s business model in simple words.',
  'What percentage of the issue is fresh issue and OFS?',
  'What are the major risk factors mentioned in the document?',
  'Explain its valuation in simple terms.',
  'What information is missing from the available documents?',
];

function HeroResearchArt() {
  return (
    <svg viewBox="0 0 280 110" fill="none" className={styles.heroArt} aria-hidden="true">
      <path d="M0 95C70 55 140 85 210 42C245 20 265 25 280 18V110H0V95Z" fill="var(--color-positive)" fillOpacity="0.1" />
      <g transform="rotate(-7 115 62)">
        <rect x="64" y="18" width="96" height="86" rx="8" fill="#FCFAF4" stroke="#1B8A5A" strokeWidth="2.5" />
        <text x="76" y="38" fill="#0E6B42" fontSize="10" fontWeight="800">IPO Research</text>
        <rect x="76" y="48" width="44" height="4" rx="2" fill="#B9C8BF" />
        <rect x="76" y="58" width="38" height="4" rx="2" fill="#B9C8BF" />
        <rect x="76" y="68" width="30" height="4" rx="2" fill="#B9C8BF" />
        <rect x="116" y="74" width="7" height="14" rx="1" fill="#1C8C58" />
        <rect x="126" y="66" width="7" height="22" rx="1" fill="#147A4B" />
        <rect x="136" y="56" width="7" height="32" rx="1" fill="#0E6B42" />
      </g>
      <g transform="translate(178, 56)">
        <path d="M0 24L56 18L70 26L14 32L0 24Z" fill="#E5A91A" />
        <path d="M0 24L14 32V42L0 34V24Z" fill="#C98D0B" />
        <path d="M14 32L70 26V36L14 42V32Z" fill="#FDF4D7" stroke="#C98D0B" strokeWidth="1" />
        <path d="M4 10L58 5L72 13L18 18L4 10Z" fill="#1B8A5A" />
        <path d="M4 10L18 18V27L4 19V10Z" fill="#0F6B43" />
        <path d="M18 18L72 13V22L18 27V18Z" fill="#EEF7F2" stroke="#0F6B43" strokeWidth="1" />
      </g>
    </svg>
  );
}

function MiniChatArt() {
  return (
    <svg viewBox="0 0 82 76" fill="none" className={styles.miniArt} aria-hidden="true">
      <rect x="8" y="10" width="66" height="54" rx="9" fill="var(--color-surface)" stroke="var(--color-accent-border)" strokeWidth="1.5" />
      <rect x="16" y="21" width="32" height="6" rx="3" fill="var(--color-positive)" fillOpacity="0.28" />
      <rect x="16" y="32" width="44" height="5" rx="2.5" fill="var(--color-border-strong)" />
      <rect x="16" y="41" width="30" height="5" rx="2.5" fill="var(--color-border-strong)" />
      <circle cx="62" cy="52" r="10" fill="var(--color-positive)" />
      <path d="M62 47V57M57 52H67" stroke="#fff" strokeWidth="2" strokeLinecap="round" transform="rotate(45 62 52)" />
    </svg>
  );
}

function MiniPdfArt() {
  return (
    <svg viewBox="0 0 82 76" fill="none" className={styles.miniArt} aria-hidden="true">
      <rect x="16" y="8" width="42" height="52" rx="6" transform="rotate(-7 16 8)" fill="var(--color-surface)" stroke="var(--color-border-strong)" strokeWidth="1.4" />
      <rect x="28" y="16" width="42" height="52" rx="6" fill="var(--color-surface)" stroke="var(--color-info)" strokeOpacity="0.45" strokeWidth="1.5" />
      <rect x="35" y="27" width="28" height="14" rx="3" fill="#EF4444" />
      <text x="39" y="37" fill="#fff" fontSize="8.5" fontWeight="800">PDF</text>
      <rect x="35" y="48" width="26" height="4" rx="2" fill="var(--color-border-strong)" />
      <rect x="35" y="56" width="18" height="4" rx="2" fill="var(--color-border-strong)" />
    </svg>
  );
}

function MiniReportArt() {
  return (
    <svg viewBox="0 0 82 76" fill="none" className={styles.miniArt} aria-hidden="true">
      <rect x="14" y="10" width="54" height="58" rx="7" fill="var(--color-surface)" stroke="var(--color-highlight)" strokeOpacity="0.5" strokeWidth="1.5" />
      <rect x="22" y="20" width="38" height="4.5" rx="2.2" fill="var(--color-border-strong)" />
      <rect x="22" y="29" width="26" height="4" rx="2" fill="var(--color-border-strong)" />
      <rect x="22" y="50" width="7" height="10" rx="1.5" fill="var(--color-positive)" fillOpacity="0.65" />
      <rect x="33" y="44" width="7" height="16" rx="1.5" fill="var(--color-positive)" fillOpacity="0.82" />
      <rect x="44" y="38" width="7" height="22" rx="1.5" fill="var(--color-positive)" />
      <rect x="55" y="46" width="7" height="14" rx="1.5" fill="var(--color-highlight)" />
    </svg>
  );
}

function LaptopResearchArt() {
  return (
    <svg viewBox="0 0 220 120" fill="none" width="210" height="114" aria-hidden="true">
      <ellipse cx="110" cy="108" rx="92" ry="9" fill="var(--color-positive)" fillOpacity="0.14" />
      <rect x="36" y="16" width="118" height="78" rx="8" fill="#0E6B42" />
      <rect x="43" y="23" width="104" height="64" rx="4" fill="#FCFAF4" />
      <text x="54" y="41" fill="#0E6B42" fontSize="14" fontWeight="800">IPO</text>
      <rect x="54" y="70" width="8" height="10" rx="1.5" fill="#1C8C58" />
      <rect x="66" y="62" width="8" height="18" rx="1.5" fill="#1C8C58" />
      <rect x="78" y="54" width="8" height="26" rx="1.5" fill="#147A4B" />
      <rect x="90" y="45" width="8" height="35" rx="1.5" fill="#0E6B42" />
      <rect x="102" y="52" width="8" height="28" rx="1.5" fill="#147A4B" />
      <path d="M18 94H168L158 103H28L18 94Z" fill="#DCE9E1" stroke="#0E6B42" strokeWidth="1.2" />
      <circle cx="132" cy="72" r="15" fill="var(--color-info)" fillOpacity="0.2" stroke="#0F172A" strokeWidth="3" />
      <line x1="143" y1="83" x2="156" y2="96" stroke="#0F172A" strokeWidth="4" strokeLinecap="round" />
      <path d="M164 88L206 83L216 89L174 95L164 88Z" fill="#E5A91A" />
      <path d="M164 88L174 95V103L164 96V88Z" fill="#C98D0B" />
      <path d="M174 95L216 89V97L174 103V95Z" fill="#FDF4D7" stroke="#C98D0B" strokeWidth="1" />
      <path d="M168 75L206 71L215 76L177 81L168 75Z" fill="#1B8A5A" />
      <path d="M168 75L177 81V88L168 82V75Z" fill="#0F6B43" />
      <path d="M177 81L215 76V83L177 88V81Z" fill="#EEF7F2" stroke="#0F6B43" strokeWidth="1" />
    </svg>
  );
}

export function AiDashboardPage() {
  const statusQuery = useQuery({ queryKey: ['ai-status'], queryFn: fetchAiStatus });
  const docsQuery = useQuery({ queryKey: ['ai-docs'], queryFn: () => fetchDocuments() });
  const reportsQuery = useQuery({ queryKey: ['ai-reports'], queryFn: fetchReports });

  const status = statusQuery.data?.data;
  const docs = docsQuery.data?.data ?? [];
  const reports = reportsQuery.data?.data ?? [];

  return (
    <motion.div
      className={styles.stack}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <nav className={styles.breadcrumb} aria-label="Breadcrumb">
        <Link to={ROUTE_PATHS.overview}><Home size={13} aria-hidden="true" /></Link>
        <ChevronRight size={12} aria-hidden="true" />
        <Link to={ROUTE_PATHS.overview}>Dashboard</Link>
        <ChevronRight size={12} aria-hidden="true" />
        <span className={styles.breadcrumbCurrent}>AI Research</span>
      </nav>

      <header className={styles.heroBanner}>
        <HeroResearchArt />
        <div className={styles.heroLeft}>
          <span className={styles.heroIcon} aria-hidden="true">
            <BrainCircuit size={24} strokeWidth={2} />
          </span>
          <div>
            <h1 className={styles.heroTitle}>IPOVista Intelligence</h1>
            <p className={styles.heroSub}>
              AI-powered IPO research, document analysis, and evidence-backed insights.
            </p>
          </div>
        </div>

        <div className={styles.heroActions}>
          <Link to={ROUTE_PATHS.aiResearchDocuments}>
            <Button variant="secondary" size="sm" leftIcon={<Upload size={13} />}>
              Upload PDF
            </Button>
          </Link>
          <Link to={ROUTE_PATHS.aiResearchChat}>
            <Button variant="primary" size="sm" leftIcon={<MessageSquare size={13} />}>
              Open Workspace
            </Button>
          </Link>
        </div>
      </header>

      <div className={styles.statusStrip}>
        <Sparkles size={16} color="var(--color-positive)" style={{ flexShrink: 0 }} aria-hidden="true" />
        <span>
          {status?.configured ? (
            <>
              Connected to <span className={styles.modelPill}>{status.provider ?? 'AI Provider'}</span>. Responses remain grounded strictly in verified data and cited chunks.
            </>
          ) : (
            status?.notice ?? 'Checking AI provider configuration…'
          )}
        </span>
      </div>

      <div className={styles.kpiGrid}>
        <div className={`${styles.kpiCard} ${styles.kpiGreen}`}>
          <span className={styles.kpiIconBox} style={{ background: 'color-mix(in srgb, var(--color-positive) 14%, transparent)', color: 'var(--color-positive)' }} aria-hidden="true">
            <Cpu size={22} strokeWidth={2} />
          </span>
          <div className={styles.kpiBody}>
            <div className={styles.kpiTopRow}>
              <span className={styles.kpiLabel}>AI Mode</span>
              <span className={styles.onlineBadge}>
                <span className={styles.onlineDot} aria-hidden="true" />
                {status?.configured ? 'Online' : 'Evidence'}
              </span>
            </div>
            <div className={styles.kpiVal}>{status?.configured ? 'LLM Active' : 'Evidence Only'}</div>
            <div className={styles.kpiMeta}>{status?.provider ? `Provider: ${status.provider}` : 'Document search mode'}</div>
          </div>
        </div>

        <div className={`${styles.kpiCard} ${styles.kpiBlue}`}>
          <span className={styles.kpiIconBox} style={{ background: 'color-mix(in srgb, var(--color-info) 14%, transparent)', color: 'var(--color-info)' }} aria-hidden="true">
            <FileText size={22} strokeWidth={2} />
          </span>
          <div className={styles.kpiBody}>
            <span className={styles.kpiLabel}>Indexed Documents</span>
            <div className={styles.kpiVal}>{docs.length}</div>
            <div className={styles.kpiMeta}>Private PDF library</div>
          </div>
        </div>

        <div className={`${styles.kpiCard} ${styles.kpiPurple}`}>
          <span className={styles.kpiIconBox} style={{ background: 'color-mix(in srgb, #8b5cf6 14%, transparent)', color: '#8b5cf6' }} aria-hidden="true">
            <BarChart3 size={22} strokeWidth={2} />
          </span>
          <div className={styles.kpiBody}>
            <span className={styles.kpiLabel}>Saved Reports</span>
            <div className={styles.kpiVal}>{reports.length}</div>
            <div className={styles.kpiMeta}>Evidence-backed briefs</div>
          </div>
        </div>
      </div>

      <div className={styles.actionsGrid}>
        <div className={`${styles.actionCard} ${styles.actionGreen}`}>
          <div className={styles.actionLeft}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <MessageSquare size={20} color="var(--color-positive)" strokeWidth={2.1} aria-hidden="true" />
              <h2 className={styles.actionTitle}>Research Workspace</h2>
            </div>
            <p className={styles.actionDesc}>Chat with inline citations &amp; side-by-side page viewer.</p>
            <Link to={ROUTE_PATHS.aiResearchChat}>
              <Button variant="primary" size="sm" rightIcon={<ArrowRight size={13} />}>
                Launch Chat Workspace
              </Button>
            </Link>
          </div>
          <MiniChatArt />
        </div>

        <div className={`${styles.actionCard} ${styles.actionBlue}`}>
          <div className={styles.actionLeft}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <FolderOpen size={20} color="var(--color-info)" strokeWidth={2.1} aria-hidden="true" />
              <h2 className={styles.actionTitle}>Document Explorer</h2>
            </div>
            <p className={styles.actionDesc}>Upload RHP/DRHP PDFs for async extraction &amp; chunking.</p>
            <Link to={ROUTE_PATHS.aiResearchDocuments}>
              <Button variant="secondary" size="sm" leftIcon={<FileText size={13} />}>
                Manage Documents
              </Button>
            </Link>
          </div>
          <MiniPdfArt />
        </div>

        <div className={`${styles.actionCard} ${styles.actionAmber}`}>
          <div className={styles.actionLeft}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <FileBarChart2 size={20} color="var(--color-highlight)" strokeWidth={2.1} aria-hidden="true" />
              <h2 className={styles.actionTitle}>Research Reports</h2>
            </div>
            <p className={styles.actionDesc}>Generate and reopen structured IPO research reports.</p>
            <Link to={ROUTE_PATHS.aiResearchReports}>
              <Button variant="secondary" size="sm" leftIcon={<BarChart3 size={13} />}>
                Open Reports
              </Button>
            </Link>
          </div>
          <MiniReportArt />
        </div>
      </div>

      <section className={styles.promptsCard} aria-label="Suggested Research Questions">
        <div>
          <div className={styles.promptsHead}>
            <Sparkles size={20} color="var(--color-positive)" style={{ marginTop: 2, flexShrink: 0 }} aria-hidden="true" />
            <div>
              <h2 className={styles.promptsTitle}>Suggested Research Questions</h2>
              <p className={styles.promptsSub}>Jump straight into the grounded assistant.</p>
            </div>
          </div>

          <div className={styles.promptsWrap}>
            {QUICK_PROMPTS.map((q) => (
              <Link
                key={q}
                to={`${ROUTE_PATHS.aiResearchChat}?q=${encodeURIComponent(q)}`}
                className={styles.promptChip}
              >
                <Sparkles size={12} color="var(--color-positive)" aria-hidden="true" />
                <span>{q}</span>
              </Link>
            ))}
          </div>

          <div className={styles.tracePill}>
            <Info size={13} color="var(--color-positive)" aria-hidden="true" />
            <span>All facts traceable to documents or deterministic formulas</span>
          </div>
        </div>

        <div className={styles.laptopArtWrap}>
          <LaptopResearchArt />
        </div>
      </section>
    </motion.div>
  );
}
