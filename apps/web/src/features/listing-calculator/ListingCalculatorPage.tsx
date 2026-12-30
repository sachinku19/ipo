import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Coins, Minus, Plus, RotateCcw, Wallet } from 'lucide-react';
import type { IpoRecord, ListingScenarioOutcome } from '@ipovista/shared-types';
import { apiGet } from '../../lib/apiClient';
import { fetchIpoList } from '../../services/ipoService';
import { computeListingScenarioLocal } from '../../services/stage4Service';
import { formatInr } from '../../lib/format';
import {
  Badge,
  Button,
  Card,
  Input,
  SectionHeader,
  Select,
  Skeleton,
} from '../../components/ui';
import {
  IpoCategoryBadge,
  IpoCompanyLogo,
  IpoStatusBadge,
  IpoSubscriptionSummary,
} from '../../components/ipo';
import {
  ScenarioComparison,
  SentimentMatrix,
} from '../../components/market/MarketBlocks';
import marketStyles from '../../components/market/MarketBlocks.module.css';

interface LiveQuoteMini {
  price: number;
  displaySymbol: string;
  exchange: 'NSE' | 'BSE';
}

export function ListingCalculatorPage() {
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'OPEN' | 'LISTED' | 'UPCOMING'>('ALL');
  const [selectedSlug, setSelectedSlug] = useState('');
  const [issuePrice, setIssuePrice] = useState('106');
  const [lotSize, setLotSize] = useState('141');
  const [lots, setLots] = useState(1);
  const [bearish, setBearish] = useState('-10');
  const [neutral, setNeutral] = useState('0');
  const [bullish, setBullish] = useState('25');

  const iposQuery = useQuery({
    queryKey: ['calc-ipo-list'],
    queryFn: ({ signal }) => fetchIpoList({ page: 1, limit: 50, sortBy: 'openDate', sortOrder: 'desc' }, signal),
    staleTime: 60_000,
  });

  const allIpos = iposQuery.data?.data ?? [];

  const filteredIpos = useMemo(() => {
    if (filterStatus === 'ALL') return allIpos;
    if (filterStatus === 'UPCOMING') {
      return allIpos.filter((i) => i.status === 'UPCOMING' || i.status === 'ANNOUNCED' || i.status === 'CLOSED' || i.status === 'ALLOTTED');
    }
    return allIpos.filter((i) => i.status === filterStatus);
  }, [allIpos, filterStatus]);

  const applyIpo = (ipo: IpoRecord) => {
    setSelectedSlug(ipo.slug);
    if (ipo.priceBand?.high) setIssuePrice(String(ipo.priceBand.high));
    if (ipo.lotSize) setLotSize(String(ipo.lotSize));
    setLots(1);
  };

  // Auto-select first OPEN IPO (else first available) so users only pick lots
  useEffect(() => {
    if (selectedSlug || allIpos.length === 0) return;
    const firstOpen = allIpos.find((i) => i.status === 'OPEN') ?? allIpos[0];
    if (firstOpen) applyIpo(firstOpen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allIpos]);

  const selectedIpo = useMemo(
    () => allIpos.find((i) => i.slug === selectedSlug) ?? null,
    [allIpos, selectedSlug]
  );

  // Fetch real live NSE/BSE price when a LISTED IPO is selected
  const liveQuoteQuery = useQuery({
    queryKey: ['calc-live-quote', selectedIpo?.slug, selectedIpo?.symbol],
    queryFn: ({ signal }) =>
      apiGet<LiveQuoteMini>(
        `/market/quote/${encodeURIComponent(selectedIpo!.symbol ?? selectedIpo!.companyName)}?range=1d&name=${encodeURIComponent(selectedIpo!.companyName)}`,
        signal
      ),
    enabled: Boolean(selectedIpo && selectedIpo.status === 'LISTED'),
    staleTime: 30_000,
    retry: 0,
  });

  const numPrice = Math.max(0.01, Number(issuePrice) || 0);
  const numLotSize = Math.max(1, Math.round(Number(lotSize) || 1));
  const numLots = Math.max(1, Math.round(lots || 1));
  const totalShares = numLotSize * numLots;
  const totalInvestment = totalShares * numPrice;

  const outcomes: ListingScenarioOutcome[] = useMemo(
    () =>
      [
        { name: 'Bearish', pct: Number(bearish) || 0 },
        { name: 'Neutral', pct: Number(neutral) || 0 },
        { name: 'Bullish', pct: Number(bullish) || 0 },
      ].flatMap((s) => {
        const calc = computeListingScenarioLocal(numPrice, numLotSize, numLots, s.pct);
        return calc ? [{ name: s.name, ...calc }] : [];
      }),
    [numPrice, numLotSize, numLots, bearish, neutral, bullish]
  );

  const liveQuote = selectedIpo?.status === 'LISTED' ? liveQuoteQuery.data?.data ?? null : null;
  const actualPnl = liveQuote ? (liveQuote.price - numPrice) * totalShares : null;
  const actualGainPct = liveQuote && numPrice > 0 ? ((liveQuote.price - numPrice) / numPrice) * 100 : null;

  const quickTablePcts = [-15, 0, 10, 20, 35, 50, 100];

  const handleReset = () => {
    setLots(1);
    setBearish('-10');
    setNeutral('0');
    setBullish('25');
    if (selectedIpo) applyIpo(selectedIpo);
  };

  return (
    <motion.div
      style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      {/* Step 1: Select any Open / Listed / Upcoming IPO (clean flat bar) */}
      <section className={marketStyles.openSection} aria-label="Select IPO">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {(['ALL', 'OPEN', 'LISTED', 'UPCOMING'] as const).map((st) => {
              const active = filterStatus === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFilterStatus(st)}
                  style={{
                    border: `1px solid ${active ? 'var(--color-accent-border)' : 'var(--color-border)'}`,
                    borderRadius: 'var(--radius-full)',
                    padding: '4px 11px',
                    fontSize: 12,
                    fontWeight: active ? 600 : 500,
                    background: active ? 'var(--color-accent-light)' : 'var(--color-surface)',
                    color: active ? 'var(--color-accent)' : 'var(--color-text-secondary)',
                    cursor: 'pointer',
                  }}
                >
                  {st === 'ALL' ? 'All IPOs' : st === 'UPCOMING' ? 'Upcoming / Closed' : st.charAt(0) + st.slice(1).toLowerCase()}
                </button>
              );
            })}
          </div>
          {selectedIpo && (
            <Link to={`/ipos/${selectedIpo.slug}`}>
              <Button variant="ghost" size="sm" rightIcon={<ArrowRight size={12} />}>
                View Research
              </Button>
            </Link>
          )}
        </div>

        {iposQuery.isLoading ? (
          <Skeleton height={44} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <Select
              label="Select IPO (auto-fills price & lot size)"
              value={selectedSlug}
              onChange={(e) => {
                const match = allIpos.find((i) => i.slug === e.target.value);
                if (match) applyIpo(match);
              }}
              options={filteredIpos.map((i) => ({
                value: i.slug,
                label: `${i.companyName} — ${i.status}${i.priceBand?.high ? ` · ₹${i.priceBand.high}` : ''}${i.lotSize ? ` · ${i.lotSize} sh` : ''}`,
              }))}
            />

            {/* One-tap quick pills for Open & top Listed IPOs */}
            <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2, scrollbarWidth: 'none' }}>
              {filteredIpos.slice(0, 8).map((ipo) => {
                const active = ipo.slug === selectedSlug;
                return (
                  <button
                    key={ipo.slug}
                    type="button"
                    onClick={() => applyIpo(ipo)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '5px 10px',
                      borderRadius: 'var(--radius-full)',
                      border: `1px solid ${active ? 'var(--color-accent-border)' : 'var(--color-border)'}`,
                      background: active ? 'var(--color-accent-light)' : 'var(--color-surface-secondary)',
                      color: active ? 'var(--color-accent)' : 'var(--color-text)',
                      fontSize: 12,
                      fontWeight: active ? 600 : 500,
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      cursor: 'pointer',
                    }}
                  >
                    <IpoCompanyLogo companyName={ipo.companyName} logoUrl={ipo.logoUrl} size={18} />
                    <span>{ipo.companyName.split(' ').slice(0, 2).join(' ')}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Selected IPO inline summary strip */}
        {selectedIpo && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, paddingTop: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <IpoCompanyLogo companyName={selectedIpo.companyName} logoUrl={selectedIpo.logoUrl} size={32} />
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Link to={`/ipos/${selectedIpo.slug}`} style={{ fontWeight: 650, fontSize: 14, color: 'var(--color-text)' }}>
                    {selectedIpo.companyName}
                  </Link>
                  <IpoStatusBadge status={selectedIpo.status} />
                  <IpoCategoryBadge category={selectedIpo.category} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 1 }}>
                  <span>Issue ₹{numPrice}</span>
                  <span>· Lot {numLotSize} sh</span>
                  <span>· Sub: <IpoSubscriptionSummary subscription={selectedIpo.subscriptionSummary} /></span>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Step 2: Flat Scenario Inputs (6-column horizontal grid matching design) */}
      <section className={marketStyles.openSection} aria-label="Scenario Inputs">
        <div className={marketStyles.openSectionHeader}>
          <h2 className={marketStyles.openSectionTitle}>Scenario Inputs</h2>
          <Button variant="ghost" size="sm" leftIcon={<RotateCcw size={13} />} onClick={handleReset}>
            Reset
          </Button>
        </div>

        <div className={marketStyles.formGrid}>
          <Input label="Issue Price (₹)" type="number" min={1} step="any" value={issuePrice} onChange={(e) => setIssuePrice(e.target.value)} />
          <Input label="Lot Size (Shares)" type="number" min={1} value={lotSize} onChange={(e) => setLotSize(e.target.value)} />
          <div>
            <div style={{ fontSize: 'var(--text-caption)', fontWeight: 500, color: 'var(--color-text-secondary)', marginBottom: 6 }}>
              Number of Lots
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <Button variant="secondary" size="sm" aria-label="Decrease lots" onClick={() => setLots((n) => Math.max(1, n - 1))}>
                <Minus size={13} />
              </Button>
              <Input
                aria-label="Number of lots"
                type="number"
                min={1}
                value={String(lots)}
                onChange={(e) => setLots(Math.max(1, Number(e.target.value) || 1))}
              />
              <Button variant="secondary" size="sm" aria-label="Increase lots" onClick={() => setLots((n) => n + 1)}>
                <Plus size={13} />
              </Button>
            </div>
          </div>
          <Input label="Bearish (%)" type="number" value={bearish} onChange={(e) => setBearish(e.target.value)} />
          <Input label="Neutral (%)" type="number" value={neutral} onChange={(e) => setNeutral(e.target.value)} />
          <Input label="Bullish (%)" type="number" value={bullish} onChange={(e) => setBullish(e.target.value)} />
        </div>

        <div className={marketStyles.calcMetaRow} style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
            <span className={marketStyles.calcMetaItem}>
              <Coins size={15} color="var(--color-positive)" aria-hidden="true" />
              Total Shares: <strong className="tabular-nums">{totalShares.toLocaleString('en-IN')}</strong>
            </span>
            <span className={marketStyles.calcMetaDivider} aria-hidden="true" />
            <span className={marketStyles.calcMetaItem}>
              <Wallet size={15} color="var(--color-positive)" aria-hidden="true" />
              Investment Amount: <strong className="tabular-nums">{formatInr(totalInvestment)}</strong>
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {[1, 2, 5, 10].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setLots(n)}
                style={{
                  border: `1px solid ${lots === n ? 'var(--color-accent-border)' : 'var(--color-border)'}`,
                  background: lots === n ? 'var(--color-accent-light)' : 'transparent',
                  color: lots === n ? 'var(--color-accent)' : 'var(--color-text-secondary)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '2px 8px',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {n} {n === 1 ? 'lot' : 'lots'}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Real live profit/loss strip when a LISTED IPO is selected */}
      {liveQuote && actualPnl !== null && actualGainPct !== null && (
        <section className={marketStyles.openSection} aria-label="Live Market Performance">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Badge tone="positive">● LIVE MARKET</Badge>
                <span style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
                  {liveQuote.exchange}: {liveQuote.displaySymbol} @ <strong>₹{liveQuote.price.toFixed(2)}</strong>
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 3 }}>
                Actual return on {numLots} lot{numLots > 1 ? 's' : ''} ({totalShares} shares) vs ₹{numPrice} IPO price
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div
                className="tabular-nums"
                style={{
                  fontSize: 22,
                  fontWeight: 700,
                  color: actualPnl >= 0 ? 'var(--color-positive)' : 'var(--color-negative)',
                }}
              >
                {actualPnl >= 0 ? '+' : ''}
                {formatInr(actualPnl)}
              </div>
              <div
                className="tabular-nums"
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: actualGainPct >= 0 ? 'var(--color-positive)' : 'var(--color-negative)',
                }}
              >
                {actualGainPct >= 0 ? '+' : ''}
                {actualGainPct.toFixed(2)}%
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Step 3: Scenario Results (3 open columns separated by hairline dividers) */}
      <ScenarioComparison outcomes={outcomes} />

      {/* Step 4: GMP vs Subscription Sentiment Matrix (4 clean horizontal rows) */}
      <SentimentMatrix
        gmpPct={null}
        totalSubscription={selectedIpo?.subscriptionSummary?.total ?? null}
      />

      {/* Step 5: Instant Return Breakdown Table */}
      <Card compact>
        <SectionHeader title={`Return Matrix (${numLots} lot${numLots > 1 ? 's' : ''} · ${totalShares} shares)`} />
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--color-border-strong)', textAlign: 'left', fontSize: 11, textTransform: 'uppercase', color: 'var(--color-text-secondary)' }}>
                <th style={{ padding: '8px' }}>Gain %</th>
                <th style={{ padding: '8px', textAlign: 'right' }}>Listing Price</th>
                <th style={{ padding: '8px', textAlign: 'right' }}>Total Value</th>
                <th style={{ padding: '8px', textAlign: 'right' }}>Profit / Loss</th>
              </tr>
            </thead>
            <tbody>
              {quickTablePcts.map((pct) => {
                const listPx = numPrice * (1 + pct / 100);
                const val = listPx * totalShares;
                const pnl = val - totalInvestment;
                return (
                  <tr key={pct} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: '8px', fontWeight: 600, color: pct > 0 ? 'var(--color-positive)' : pct < 0 ? 'var(--color-negative)' : 'var(--color-text)' }}>
                      {pct > 0 ? `+${pct}%` : `${pct}%`}
                    </td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>₹{listPx.toFixed(2)}</td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>{formatInr(val)}</td>
                    <td style={{ padding: '8px', textAlign: 'right', fontWeight: 650, color: pnl > 0 ? 'var(--color-positive)' : pnl < 0 ? 'var(--color-negative)' : 'var(--color-text)' }}>
                      {pnl >= 0 ? '+' : ''}
                      {formatInr(pnl)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </motion.div>
  );
}
