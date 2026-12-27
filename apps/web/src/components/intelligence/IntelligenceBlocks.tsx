import { useState } from 'react';
import type {
  AnomalyObservation,
  IntelligenceInsight,
  ReliabilityLevel,
  ResearchScoreBreakdownResult,
  StructuredResearchReport,
} from '@ipovista/shared-types';
import { Badge, Card } from '../ui';

export function ConfidenceLabel({ level }: { level: ReliabilityLevel }) {
  const tone = level === 'HIGH' ? 'positive' : level === 'MODERATE' ? 'accent' : level === 'LOW' ? 'highlight' : 'neutral';
  return <Badge tone={tone}>Reliability: {level.replace('_', ' ')}</Badge>;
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

export function InsightCard({ insight }: { insight: IntelligenceInsight }) {
  return (
    <Card compact>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
        <strong style={{ fontSize: 14 }}>{insight.title}</strong>
        <ConfidenceLabel level={insight.reliability} />
      </div>
      <p style={{ margin: '0 0 4px', fontSize: 13 }}><strong>What changed:</strong> {insight.whatChanged}</p>
      <p style={{ margin: '0 0 6px', fontSize: 13, color: 'var(--color-text-secondary)' }}><strong>Why it matters:</strong> {insight.whyItMatters}</p>
      <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
        Source: {insight.sourceName} · {insight.observedAt.slice(0, 10)}
      </div>
    </Card>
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
