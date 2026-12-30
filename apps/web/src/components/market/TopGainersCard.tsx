import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, ArrowUp, RefreshCw } from 'lucide-react';
import { apiGet } from '../../lib/apiClient';
import { buildSmoothSparkline } from '../../lib/chartAlgorithms';
import { formatTimestamp } from '../../lib/format';
import { IpoCompanyLogo } from '../ipo';
import { Button, Card, Skeleton } from '../ui';

interface TopGainerEntry {
  slug: string;
  companyName: string;
  logoUrl: string | null;
  symbol: string;
  exchange: 'NSE' | 'BSE';
  price: number;
  previousClose: number;
  dayChange: number;
  dayChangePct: number;
  issuePrice: number | null;
  ipoGainPct: number | null;
  marketTime: string | null;
  sparkline: number[];
  googleFinanceUrl: string;
}

interface TopGainersSnapshot {
  byDay: TopGainerEntry[];
  byIpo: TopGainerEntry[];
  trackedCount: number;
  updatedAt: string;
  sourceName: string;
}

function MiniSparkline({ id, points, positive }: { id: string; points: number[]; positive: boolean }) {
  const w = 74;
  const h = 26;
  const paths = buildSmoothSparkline(points, w, h, 3);
  if (!paths) return null;
  const stroke = positive ? 'var(--color-positive)' : 'var(--color-negative)';
  const gradId = `sp-${id.replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{ flexShrink: 0, overflow: 'visible' }}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity={0.28} />
          <stop offset="100%" stopColor={stroke} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={paths.areaPath} fill={`url(#${gradId})`} />
      <path
        d={paths.linePath}
        fill="none"
        stroke={stroke}
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={paths.lastX} cy={paths.lastY} r="2.3" fill={stroke} />
    </svg>
  );
}

function fmtPrice(v: number): string {
  return `₹${v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function TopGainersCard() {
  const [mode, setMode] = useState<'ipo' | 'day'>('ipo');

  const query = useQuery({
    queryKey: ['market-top-gainers'],
    queryFn: ({ signal }) => apiGet<TopGainersSnapshot>('/market/top-gainers', signal),
    staleTime: 25_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  const snap = query.data?.data;
  const rows = mode === 'ipo' ? (snap?.byIpo ?? []) : (snap?.byDay ?? []);

  return (
    <Card>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          marginBottom: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--text-section)', fontWeight: 600, color: 'var(--color-text)' }}>
            Top Profit Gainers
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '2px 8px',
              borderRadius: 'var(--radius-full)',
              fontSize: 10.5,
              fontWeight: 600,
              background: 'var(--color-positive-soft)',
              color: 'var(--color-positive)',
            }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: '999px',
                background: 'var(--color-positive)',
              }}
            />
            LIVE
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'inline-flex',
              padding: 2,
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-surface-secondary)',
              border: '1px solid var(--color-border)',
            }}
          >
            {(
              [
                ['ipo', 'Since IPO'],
                ['day', 'Today'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMode(key)}
                style={{
                  border: 'none',
                  borderRadius: 'var(--radius-sm)',
                  padding: '4px 10px',
                  fontSize: 11.5,
                  fontWeight: mode === key ? 600 : 500,
                  background: mode === key ? 'var(--color-surface)' : 'transparent',
                  color: mode === key ? 'var(--color-text)' : 'var(--color-text-secondary)',
                  boxShadow: mode === key ? 'var(--shadow-xs)' : 'none',
                  cursor: 'pointer',
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <Button
            variant="ghost"
            size="sm"
            loading={query.isFetching}
            leftIcon={<RefreshCw size={12} />}
            onClick={() => void query.refetch()}
            aria-label="Refresh live gainers"
          />
        </div>
      </div>

      {query.isLoading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} height={46} />)}
        </div>
      ) : rows.length === 0 ? (
        <div style={{ fontSize: 12.5, color: 'var(--color-text-secondary)', padding: '12px 0' }}>
          Live quotes unavailable right now.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {rows.map((row, idx) => {
            const pct = mode === 'ipo' ? (row.ipoGainPct ?? 0) : row.dayChangePct;
            const isUp = pct >= 0;
            const dayIsUp = row.dayChangePct >= 0;
            return (
              <Link
                key={row.slug}
                to={`/ipos/${row.slug}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '8px 2px',
                  borderBottom: idx < rows.length - 1 ? '1px solid var(--color-border)' : 'none',
                  textDecoration: 'none',
                  color: 'inherit',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: '1 1 auto' }}>
                  <IpoCompanyLogo companyName={row.companyName} logoUrl={row.logoUrl} size={32} />
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: 600,
                        color: 'var(--color-text)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {row.companyName}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
                      {row.exchange}: {row.symbol}
                      {mode === 'ipo' && row.issuePrice ? ` · IPO ₹${row.issuePrice}` : ''}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
                  <MiniSparkline id={row.slug} points={row.sparkline} positive={dayIsUp} />
                  <div style={{ textAlign: 'right', minWidth: 78 }}>
                    <div
                      className="tabular-nums"
                      style={{ fontSize: 13, fontWeight: 650, color: 'var(--color-text)' }}
                    >
                      {fmtPrice(row.price)}
                    </div>
                    <div
                      className="tabular-nums"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 2,
                        fontSize: 11.5,
                        fontWeight: 600,
                        color: isUp ? 'var(--color-positive)' : 'var(--color-negative)',
                      }}
                    >
                      {isUp ? <ArrowUp size={11} strokeWidth={2.5} /> : <ArrowDown size={11} strokeWidth={2.5} />}
                      {Math.abs(pct).toFixed(2)}%
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          marginTop: 10,
          paddingTop: 10,
          borderTop: '1px solid var(--color-border)',
          fontSize: 11.5,
          color: 'var(--color-text-muted)',
        }}
      >
        <span>
          {snap ? `Delayed NSE/BSE · ${formatTimestamp(snap.updatedAt)}` : 'Delayed NSE/BSE'}
        </span>
        <Link
          to="/market-pulse"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--color-accent)', fontWeight: 600 }}
        >
          Search any stock <ArrowRight size={12} />
        </Link>
      </div>
    </Card>
  );
}
