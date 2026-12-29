import { Sparkles, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTE_PATHS } from '@ipovista/config';
import { Button, Card, SectionHeader } from '../../../components/ui';

const SUGGESTED_QUESTIONS = [
  'Is this company financially growing?',
  'How expensive is this IPO?',
  'What are the major risks?',
  'Compare with peers',
  'Fresh issue vs OFS',
];

export function AiEntryPanel() {
  return (
    <Card>
      <SectionHeader
        title="Ask AI Research"
        action={
          <Link to={ROUTE_PATHS.aiResearch}>
            <Button variant="secondary" size="sm" rightIcon={<ArrowRight size={13} />}>
              Open
            </Button>
          </Link>
        }
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {SUGGESTED_QUESTIONS.map((q) => (
          <Link
            key={q}
            to={`${ROUTE_PATHS.aiResearch}?prompt=${encodeURIComponent(q)}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '7px 10px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--color-border)',
              background: 'var(--color-bg)',
              fontSize: 'var(--text-caption)',
              color: 'var(--color-text-secondary)',
              lineHeight: 1.35,
            }}
          >
            <Sparkles size={12} color="var(--color-accent)" style={{ flexShrink: 0 }} aria-hidden="true" />
            <span>{q}</span>
          </Link>
        ))}
      </div>
    </Card>
  );
}
