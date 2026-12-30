import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Lightbulb, TrendingUp } from 'lucide-react';
import type {
  AnomalyObservation,
  IntelligenceInsight,
  ReliabilityLevel,
  ResearchScoreBreakdownResult,
  StructuredResearchReport,
} from '@ipovista/shared-types';
import { formatDateShort } from '../../lib/format';
import { IpoCompanyLogo } from '../ipo';
import { Badge, Card } from '../ui';

export function ConfidenceLabel({ level }: { level: ReliabilityLevel }) {
  const tone = level === 'HIGH' ? 'positive' : level === 'MODERATE' ? 'highlight' : level === 'LOW' ? 'negative' : 'neutral';
  const label = level === 'HIGH' ? 'High' : level === 'MODERATE' ? 'Moderate' : level === 'LOW' ? 'Low' : 'Limited';
  return <Badge tone={tone}>{label}</Badge>;
}

export function AnomalyIndicator({ anomaly }: { anomaly: AnomalyObservation }) {
  const tone = anomaly.severity === 'NOTABLE' ? 'negative' : anomaly.severity === 'WATCH' ? 'highlight' : 'neutral';
  return (
    <Card compact>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
        <strong style={{ fontSize: 13 }}>{anomaly.companyName} — {anomaly.anomalyType.replaceAll('_', ' ')}</strong>
        <Badge tone={tone}>{anomaly.severity}</Badge>
      </div>
      <p style={{ margin: '0 0 6px', fontSize: 13, lineHeight: 1.5 }}>{anomaly.explanation}</p>
      <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <span>Method: {anomaly.method}</span>
        <span>Version: {anomaly.calculationVersion}</span>
      </div>
    </Card>
  );
}

export function InsightCard({
  insight,
  logoUrl,
}: {
  insight: IntelligenceInsight;
  logoUrl?: string | null;
}) {
  const company = insight.companyName || insight.category.replaceAll('_', ' ');
  // If title starts with "Company — Metric", split cleanly for bold emerald metric line
  const parts = insight.title.split(/\s+[—–-]\s+/);
  const displayCompany = insight.companyName || parts[0] || company;
  const displayMetric =
    parts.length > 1 ? parts.slice(1).join(' — ') : insight.title;

  const titleEl = (
    <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--color-text)', lineHeight: 1.25 }}>
      {displayCompany}
    </span>
  );

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        padding: 14,
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--color-border)',
        background: 'var(--color-surface)',
        height: '100%',
      }}
    >
      {/* Top: Logo + Company + Metric + Reliability Pill */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <IpoCompanyLogo companyName={displayCompany} logoUrl={logoUrl} size={34} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            {insight.ipoSlug ? (
              <Link to={`/ipos/${insight.ipoSlug}`} style={{ textDecoration: 'none' }}>
                {titleEl}
              </Link>
            ) : (
              titleEl
            )}
            <span
              style={{
                fontSize: 12.5,
                fontWeight: 700,
                color: 'var(--color-positive)',
                lineHeight: 1.25,
              }}
            >
              {displayMetric}
            </span>
          </div>
        </div>
        <div style={{ flexShrink: 0 }}>
          <ConfidenceLabel level={insight.reliability} />
        </div>
      </div>

      {/* What changed */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7, fontSize: 12, lineHeight: 1.45, color: 'var(--color-text)' }}>
        <TrendingUp size={14} color="var(--color-positive)" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
        <span>
          <strong>What changed:</strong> {insight.whatChanged}
        </span>
      </div>

      {/* Why it matters */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7, fontSize: 12, lineHeight: 1.45, color: 'var(--color-text-secondary)', flex: 1 }}>
        <Lightbulb size={14} color="var(--color-highlight)" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
        <span>
          <strong style={{ color: 'var(--color-text)' }}>Why it matters:</strong> {insight.whyItMatters}
        </span>
      </div>

      {/* Footer source line */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          paddingTop: 8,
          borderTop: '1px solid var(--color-border)',
          fontSize: 11,
          color: 'var(--color-text-muted)',
        }}
      >
        <FileText size={12} style={{ flexShrink: 0 }} aria-hidden="true" />
        <span>
          Source: {insight.sourceName} · {formatDateShort(insight.observedAt)}
        </span>
      </div>
    </div>
  );
}

export function ResearchScoreBreakdown({ result }: { result: ResearchScoreBreakdownResult }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-secondary)' }}>{result.disclaimer}</p>
      {result.dimensions.map((d) => (
        <Card key={d.dimension} compact>
          <div
            role="button"
            tabIndex={0}
            onClick={() => setExpanded((prev) => (prev === d.dimension ? null : d.dimension))}
            onKeyDown={(e) => e.key === 'Enter' && setExpanded((prev) => (prev === d.dimension ? null : d.dimension))}
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', gap: 8 }}
          >
            <div>
              <strong style={{ fontSize: 13 }}>{d.label}</strong>
              <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>{d.weightNote}</div>
            </div>
            <Badge tone={d.status === 'AVAILABLE' ? 'accent' : 'neutral'}>
              {d.status === 'AVAILABLE' && d.score !== null ? `${d.score} / 100` : 'Insufficient data'}
            </Badge>
          </div>
          {expanded === d.dimension && (
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--color-border)', fontSize: 12, lineHeight: 1.55 }}>
              <div><strong>Methodology:</strong> {d.methodology}</div>
              <div><strong>Explanation:</strong> {d.explanation}</div>
              <div><strong>Limitations:</strong> {d.limitations}</div>
              {d.missingInputs.length > 0 && (
                <div style={{ color: 'var(--color-text-secondary)' }}>Missing: {d.missingInputs.join(', ')}</div>
              )}
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

export function EvidencePanel({ sources, warnings }: { sources: string[]; warnings: string[] }) {
  return (
    <Card compact variant="subtle">
      <h4 style={{ margin: '0 0 6px', fontSize: 13 }}>Evidence &amp; Limitations</h4>
      <div style={{ fontSize: 12, marginBottom: 6 }}>
        <strong>Sources:</strong> {sources.length ? sources.join(', ') : 'None indexed'}
      </div>
      {warnings.length > 0 && (
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: 'var(--color-text-secondary)' }}>
          {warnings.map((w) => <li key={w}>{w}</li>)}
        </ul>
      )}
    </Card>
  );
}

export function ReportPreview({ report }: { report: StructuredResearchReport }) {
  return (
    <Card>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <div>
          <h3 style={{ margin: '0 0 4px', fontSize: 16 }}>{report.title}</h3>
          <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
            Version {report.version} · Generated {report.generatedAt.slice(0, 16).replace('T', ' ')} · Cutoff {report.dataCutoffAt.slice(0, 10)}
          </div>
        </div>
        <Badge tone="neutral">{report.calculationVersion}</Badge>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {report.sections.map((s) => (
          <div key={s.number} style={{ borderTop: '1px solid var(--color-border)', paddingTop: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <strong style={{ fontSize: 13 }}>{s.number}. {s.title}</strong>
              <Badge tone={s.available ? 'positive' : 'neutral'}>{s.available ? 'Data present' : 'Unavailable'}</Badge>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: 13, lineHeight: 1.5 }}>{s.content}</p>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 14 }}>
        <EvidencePanel sources={report.sourcesUsed} warnings={[report.aiDisclosure, ...report.missingDataWarnings]} />
      </div>
    </Card>
  );
}
