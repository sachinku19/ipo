import { Layers } from 'lucide-react';
import type { LiveStockQuote } from './LiveStockChartCard';
import styles from './MarketDepthCard.module.css';

function fmtPx(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `₹${v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtQty(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return v.toLocaleString('en-IN');
}

export function MarketDepthCard({ quote }: { quote: LiveStockQuote }) {
  const buy = quote.depth?.buy ?? [];
  const sell = quote.depth?.sell ?? [];
  const totalBuy = quote.totalBuyQuantity ?? buy.reduce((s, x) => s + x.quantity, 0);
  const totalSell = quote.totalSellQuantity ?? sell.reduce((s, x) => s + x.quantity, 0);
  const demandSum = totalBuy + totalSell;
  const buyPct = demandSum > 0 ? Math.round((totalBuy / demandSum) * 100) : 50;
  const sellPct = demandSum > 0 ? 100 - buyPct : 50;

  const hasMeta =
    quote.averagePrice != null ||
    quote.upperCircuitLimit != null ||
    quote.lowerCircuitLimit != null;

  const hasDepth = buy.length > 0 || sell.length > 0;
  if (!hasDepth && !hasMeta) return null;

  const maxBuyQty = Math.max(1, ...buy.map((b) => b.quantity));
  const maxSellQty = Math.max(1, ...sell.map((s) => s.quantity));

  const nearUpper =
    quote.upperCircuitLimit != null &&
    quote.price >= quote.upperCircuitLimit * 0.995;
  const nearLower =
    quote.lowerCircuitLimit != null &&
    quote.price <= quote.lowerCircuitLimit * 1.005;

  return (
    <section className={styles.panel} aria-label="Level-2 Market Depth and circuit limits">
      <div className={styles.header}>
        <div className={styles.titleWrap}>
          <Layers size={14} color="var(--color-accent)" aria-hidden="true" />
          <span className={styles.title}>Market Depth</span>
          <span className={styles.badge}>L2 · Upstox</span>
        </div>

        <div className={styles.metaStrip}>
          <span className={styles.metaItem}>
            <span className={styles.metaLabel}>VWAP</span>
            <span className={styles.metaVal}>{fmtPx(quote.averagePrice)}</span>
          </span>
          <span className={styles.metaDivider} aria-hidden="true" />
          <span className={styles.metaItem}>
            <span className={styles.metaLabel}>Lower Circuit</span>
            <span className={`${styles.metaVal} ${nearLower ? styles.negText : ''}`}>
              {fmtPx(quote.lowerCircuitLimit)}
            </span>
          </span>
          <span className={styles.metaDivider} aria-hidden="true" />
          <span className={styles.metaItem}>
            <span className={styles.metaLabel}>Upper Circuit</span>
            <span className={`${styles.metaVal} ${nearUpper ? styles.posText : ''}`}>
              {fmtPx(quote.upperCircuitLimit)}
            </span>
          </span>
        </div>
      </div>

      {hasDepth && (
        <>
          <div className={styles.tablesGrid}>
            {/* Bid / Buy Side */}
            <div className={styles.side}>
              <div className={styles.colHead}>
                <span>Bid</span>
                <span>Orders</span>
                <span className={styles.alignRight}>Qty</span>
              </div>
              {buy.map((lvl, idx) => (
                <div key={`b-${idx}`} className={styles.row}>
                  <span
                    className={`${styles.depthBar} ${styles.depthBuy}`}
                    style={{ width: `${Math.max(4, (lvl.quantity / maxBuyQty) * 100)}%` }}
                    aria-hidden="true"
                  />
                  <span className={`${styles.cell} ${styles.posText}`}>{fmtPx(lvl.price)}</span>
                  <span className={`${styles.cell} ${styles.muted}`}>{lvl.orders}</span>
                  <span className={`${styles.cell} ${styles.alignRight}`}>{fmtQty(lvl.quantity)}</span>
                </div>
              ))}
              <div className={styles.totalRow}>
                <span className={styles.muted}>Total Bid Qty</span>
                <span className={styles.posText}>{fmtQty(totalBuy)}</span>
              </div>
            </div>

            {/* Ask / Sell Side */}
            <div className={`${styles.side} ${styles.sideBorder}`}>
              <div className={styles.colHead}>
                <span>Ask</span>
                <span>Orders</span>
                <span className={styles.alignRight}>Qty</span>
              </div>
              {sell.map((lvl, idx) => (
                <div key={`s-${idx}`} className={styles.row}>
                  <span
                    className={`${styles.depthBar} ${styles.depthSell}`}
                    style={{ width: `${Math.max(4, (lvl.quantity / maxSellQty) * 100)}%` }}
                    aria-hidden="true"
                  />
                  <span className={`${styles.cell} ${styles.negText}`}>{fmtPx(lvl.price)}</span>
                  <span className={`${styles.cell} ${styles.muted}`}>{lvl.orders}</span>
                  <span className={`${styles.cell} ${styles.alignRight}`}>{fmtQty(lvl.quantity)}</span>
                </div>
              ))}
              <div className={styles.totalRow}>
                <span className={styles.muted}>Total Ask Qty</span>
                <span className={styles.negText}>{fmtQty(totalSell)}</span>
              </div>
            </div>
          </div>

          {demandSum > 0 && (
            <div className={styles.pressureWrap}>
              <div className={styles.pressureLabels}>
                <span className={styles.posText}>Buy Demand {buyPct}%</span>
                <span className={styles.negText}>Sell Pressure {sellPct}%</span>
              </div>
              <div className={styles.pressureTrack} aria-hidden="true">
                <span className={styles.pressureBuy} style={{ width: `${buyPct}%` }} />
                <span className={styles.pressureSell} style={{ width: `${sellPct}%` }} />
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
