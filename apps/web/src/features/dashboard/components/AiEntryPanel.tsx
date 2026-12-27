import { Sparkles, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTE_PATHS } from '@ipovista/config';
import { Badge, Button, Card, SectionHeader } from '../../../components/ui';

const SUGGESTED_QUESTIONS = [
  'Is this company financially growing?',
  'How expensive is this IPO?',
  'What are the major risks?',
  'How does it compare with its peers?',
  'What is the difference between fresh issue and OFS?',
];

export function AiEntryPanel() {
  return (
    <Card>
      <SectionHeader
        title="IPOVISTA Intelligence"
        subtitle="Understand an IPO beyond its price band."
        action={<Badge tone="highlight">Planned • Stage 4</Badge>}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
        {SUGGESTED_QUESTIONS.map((q) => (
          <Link
            key={q}
            to={`${ROUTE_PATHS.aiResearch}?prompt=${encodeURIComponent(q)}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 11px',
              borderRadius: 'var(--radius-full)',
              border: '1px solid var(--color-border)',
              background: 'var(--color-bg)',
              fontSize: 'var(--text-caption)',
              color: 'var(--color-text-secondary)',
            }}
          >
            <Sparkles size={12} color="var(--color-accent)" aria-hidden="true" />
            <span>{q}</span>
          </Link>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <span style={{ fontSize: 'var(--text-caption)', color: 'var(--color-text-secondary)' }}>
          Interface preview only — AI research synthesis activates once the research backend connects in Stage 4.
        </span>
        <Link to={ROUTE_PATHS.aiResearch}>
          <Button variant="secondary" size="sm" rightIcon={<ArrowRight size={13} />}>
            Open Research Hub
          </Button>
        </Link>
      </div>
    </Card>
  );
}
