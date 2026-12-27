import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { Badge, Card, PageHeader, SectionHeader } from '../../components/ui';
import {
  ListingScenarioCalculator,
  MarketDataDisclaimer,
  SentimentMatrix,
} from '../../components/market/MarketBlocks';

export function ListingCalculatorPage() {
  return (
    <motion.div
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <PageHeader
        title="Listing Scenario Calculator"
        description="Compute hypothetical listing prices, lot-wise profit/loss, and compare bearish, neutral, and bullish assumptions."
        breadcrumb={[{ label: 'Dashboard', to: ROUTE_PATHS.overview }, { label: 'Listing Calculator' }]}
      />

      <MarketDataDisclaimer
        title="Hypothetical Scenario"
        body="All outputs are deterministic mathematical calculations based solely on user-selected assumptions — NOT forecasts, AI predictions, or guaranteed listing outcomes."
      />

      <ListingScenarioCalculator defaultPrice={539} defaultLotSize={27} />

      <SentimentMatrix gmpPct={null} totalSubscription={108.72} />

      <Card>
        <SectionHeader
          title="AI Market Interpretation (Sherlock AI — Stage 5)"
          subtitle="Structured interpretation interface prepared for grounded explanations over verified observations."
          action={<Badge tone="highlight"><Sparkles size={11} /> Planned • Stage 5</Badge>}
        />
        <p style={{ fontSize: 'var(--text-caption)', color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
          In Stage 5, <strong>Sherlock AI</strong> will explain GMP movements, category demand shifts, conflicting signals, and data freshness using only validated, timestamped records — never inventing market values or probabilities.
        </p>
      </Card>
    </motion.div>
  );
}
