import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { apiGet } from '../../lib/apiClient';
import { AnimatedNumber } from './AnimatedNumber';
import styles from './MarketIndicesStrip.module.css';

interface MarketIndexQuote {
  id: string;
  label: string;
  exchange: 'NSE' | 'BSE';
  price: number;
  change: number;
  changePct: number;
  marketTime: string | null;
}

interface MarketIndicesSnapshot {
  indices: MarketIndexQuote[];
  marketStatus?: { state: 'OPEN' | 'PRE_OPEN' | 'CLOSED'; label: string; source: 'upstox' | 'clock' };
  sourceProvider: 'upstox' | 'yahoo';
  sourceName: string;
  isRealtime: boolean;
  updatedAt: string;
}

export function MarketIndicesStrip() {
  const query = useQuery({
    queryKey: ['market-indices'],
    queryFn: ({ signal }) => apiGet<MarketIndicesSnapshot>('/market/indices', signal),
    staleTime: 10_000,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    retry: 0,
  });

  const snap = query.data?.data;
  const indices = snap?.indices ?? [];
  if (indices.length === 0) return null;

  return (
    <div className={styles.strip} role="region" aria-label="Live market indices">
      <div className={styles.scrollRow}>
        {indices.map((idx, i) => {
          const isUp = idx.change >= 0;
          return (
            <div
              key={idx.id}
              className={`${styles.cell} ${i > 0 ? styles.cellDivider : ''}`}
            >
              <span className={styles.label}>{idx.label}</span>
              <AnimatedNumber value={idx.price} className={styles.price} />
              <span className={`${styles.delta} ${isUp ? styles.pos : styles.neg}`}>
                {isUp ? (
                  <ArrowUp size={11} strokeWidth={2.5} aria-hidden="true" />
                ) : (
                  <ArrowDown size={11} strokeWidth={2.5} aria-hidden="true" />
                )}
                <AnimatedNumber
                  value={Math.abs(idx.changePct)}
                  suffix="%"
                  flashOnChange={false}
                />
              </span>
            </div>
          );
        })}
      </div>

      <span
        className={`${styles.sourceTag} ${
          snap?.marketStatus?.state === 'OPEN' || snap?.isRealtime ? styles.sourceLive : ''
        }`}
        title={snap?.sourceName}
      >
        <span className={styles.dot} aria-hidden="true" />
        <span>
          {snap?.marketStatus ? snap.marketStatus.label : snap?.isRealtime ? 'Live' : 'Delayed'}
        </span>
      </span>
    </div>
  );
}
