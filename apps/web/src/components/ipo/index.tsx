import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bookmark, Calendar, Clock } from 'lucide-react';
import type { FreshnessLevel, IpoCategory, IpoRecord, IpoStatus, PriceBand } from '@ipovista/shared-types';
import {
  companyInitials,
  formatCrore,
  formatDateShort,
  formatExchange,
  formatLotSize,
  formatPriceBand,
  formatStatusLabel,
  formatSubscription,
  formatTimestamp,
  freshnessLabel,
} from '../../lib/format';
import { Badge, Button, Card } from '../ui';
import styles from './IpoDomain.module.css';

export function IpoStatusBadge({ status }: { status: IpoStatus }) {
  if (status === 'OPEN') {
    return <span className={styles.statusSolidOpen}>Open</span>;
  }
  const tone =
    status === 'UPCOMING' || status === 'ANNOUNCED'
      ? 'accent'
      : status === 'CLOSED' || status === 'ALLOTTED'
        ? 'highlight'
        : status === 'WITHDRAWN'
          ? 'negative'
          : 'neutral';
  return <Badge tone={tone}>{formatStatusLabel(status)}</Badge>;
}

export function IpoCategoryBadge({ category }: { category: IpoCategory }) {
  return <Badge tone={category === 'SME' ? 'highlight' : 'neutral'}>{category === 'SME' ? 'SME' : 'Mainboard'}</Badge>;
}

export function IpoPriceBand({ priceBand }: { priceBand: PriceBand | null | undefined }) {
  return <span className={styles.priceBand}>{formatPriceBand(priceBand)}</span>;
}

export function IpoSubscriptionSummary({
  subscription,
}: {
  subscription: IpoRecord['subscriptionSummary'];
}) {
  if (!subscription || subscription.total === null) {
    return <span className={styles.subEmpty}>—</span>;
  }
  const isLive = subscription.sourceName.toLowerCase().includes('live');
  const isVerified = subscription.verificationStatus === 'VERIFIED';
  const showMutedNote = !isVerified && !isLive;
  return (
    <span
      className={styles.subBox}
      title={`Source: ${subscription.sourceName} (${subscription.verificationStatus})`}
      style={{ whiteSpace: 'nowrap' }}
    >
      <span
        className={`${styles.subValue} ${showMutedNote ? styles.subUnverified : ''}`}
        style={isLive ? { color: 'var(--color-positive)', fontWeight: 700 } : undefined}
      >
        {formatSubscription(subscription.total)}
      </span>
      {isLive && (
        <span style={{ fontSize: 10, color: 'var(--color-positive)', opacity: 0.85, fontWeight: 600 }}>
          live
        </span>
      )}
      {showMutedNote && <span style={{ fontSize: 10, color: 'var(--color-text-muted)' }}>reported</span>}
    </span>
  );
}

export function IpoCompanyLogo({
  companyName,
  logoUrl,
  size = 36,
}: {
  companyName: string;
  logoUrl?: string | null;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const showImg = Boolean(logoUrl) && !failed;

  return (
    <div
      className={`${styles.avatar} ${showImg ? styles.avatarLogo : ''}`}
      style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.34)) }}
      aria-hidden="true"
    >
      {showImg ? (
        <img
          src={logoUrl!}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        companyInitials(companyName)
      )}
    </div>
  );
}

export function IpoCompanyIdentity({
  ipo,
  linkToDetail = true,
}: {
  ipo: Pick<IpoRecord, 'companyName' | 'slug' | 'symbol' | 'exchange' | 'logoUrl'>;
  linkToDetail?: boolean;
}) {
  const titleEl = linkToDetail ? (
    <Link to={`/ipos/${ipo.slug}`} className={`${styles.name} ${styles.nameLink}`}>
      {ipo.companyName}
    </Link>
  ) : (
    <div className={styles.name}>{ipo.companyName}</div>
  );

  return (
    <div className={styles.identity}>
      <IpoCompanyLogo companyName={ipo.companyName} logoUrl={ipo.logoUrl} size={36} />
      <div className={styles.nameBlock}>
        {titleEl}
        <div className={styles.meta}>
          {ipo.symbol ? `${ipo.symbol} • ` : ''}
          {formatExchange(ipo.exchange)}
        </div>
      </div>
    </div>
  );
}

export function IpoTimeline({ ipo }: { ipo: IpoRecord }) {
  const steps = [
    { label: 'Open', date: ipo.openDate },
    { label: 'Close', date: ipo.closeDate },
    { label: 'Allotment', date: ipo.allotmentDate },
    ...(ipo.dematRefundDate ? [{ label: 'Demat / Refund', date: ipo.dematRefundDate }] : []),
    { label: 'Listing', date: ipo.listingDate },
  ];

  return (
    <div className={styles.timeline}>
      {steps.map((step) => (
        <div key={step.label} className={styles.timelineStep}>
          <Calendar size={14} className={styles.timelineIcon} aria-hidden="true" />
          <div style={{ minWidth: 0 }}>
            <div className={styles.timelineLabel}>{step.label}</div>
            <div className={styles.timelineDate}>{formatDateShort(step.date)}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function DataFreshnessIndicator({
  level,
  sourceName,
  updatedAt,
  reportingPeriod,
}: {
  level: FreshnessLevel;
  sourceName?: string | null;
  updatedAt?: string | null;
  reportingPeriod?: string | null;
}) {
  const meta = freshnessLabel(level);
  return (
    <div className={styles.freshness}>
      <Badge tone={meta.tone}>{meta.label}</Badge>
      {sourceName && <span>Source: {sourceName}</span>}
      {reportingPeriod && <span>• {reportingPeriod}</span>}
      {updatedAt && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <Clock size={11} aria-hidden="true" />
          {formatTimestamp(updatedAt)}
        </span>
      )}
    </div>
  );
}

export function IpoWatchlistButton({
  saved,
  onToggle,
  compact = false,
}: {
  saved: boolean;
  onToggle: () => void;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      className={`${styles.watchBtn} ${saved ? styles.watchBtnSaved : ''}`}
      onClick={onToggle}
      aria-pressed={saved}
      title={saved ? 'Remove from Watchlist' : 'Add to Watchlist'}
    >
      <Bookmark size={13} fill={saved ? 'currentColor' : 'none'} strokeWidth={1.9} />
      {!compact && <span>{saved ? 'Saved' : 'Watchlist'}</span>}
    </button>
  );
}

export function IpoCard({
  ipo,
  saved,
  onToggleWatchlist,
}: {
  ipo: IpoRecord;
  saved: boolean;
  onToggleWatchlist: () => void;
}) {
  return (
    <Card className={styles.ipoCardShell}>
      {/* Tinted Identity Header Band */}
      <div className={styles.cardHeaderBand}>
        <IpoCompanyIdentity ipo={ipo} />
        <div className={styles.cardHeaderRight}>
          <IpoStatusBadge status={ipo.status} />
          <IpoCategoryBadge category={ipo.category} />
          {ipo.isDevelopmentFixture && <Badge tone="highlight">Dev Fixture</Badge>}
          <IpoWatchlistButton saved={saved} onToggle={onToggleWatchlist} compact />
        </div>
      </div>

      {/* 4-Column Hairline-Divided Metrics */}
      <div className={styles.cardGrid}>
        <div className={styles.metricCell}>
          <div className={styles.metricLabel}>Price Band</div>
          <div className={styles.metricVal}><IpoPriceBand priceBand={ipo.priceBand} /></div>
        </div>
        <div className={styles.metricCell}>
          <div className={styles.metricLabel}>Lot Size</div>
          <div className={styles.metricVal}>{formatLotSize(ipo.lotSize)}</div>
        </div>
        <div className={styles.metricCell}>
          <div className={styles.metricLabel}>Issue Size</div>
          <div className={styles.metricVal}>{formatCrore(ipo.issueSize)}</div>
        </div>
        <div className={styles.metricCell}>
          <div className={styles.metricLabel}>Subscription</div>
          <div className={styles.metricVal}><IpoSubscriptionSummary subscription={ipo.subscriptionSummary} /></div>
        </div>
      </div>

      {/* Bottom Timeline Strip + Right-Aligned View Details CTA */}
      <div className={styles.cardBottomBar}>
        <IpoTimeline ipo={ipo} />
        <div className={styles.ctaWrap}>
          <Link to={`/ipos/${ipo.slug}`}>
            <Button variant="primary" rightIcon={<ArrowRight size={14} />}>
              View Details
            </Button>
          </Link>
        </div>
      </div>
    </Card>
  );
}

export function IpoListItem({
  ipo,
  saved,
  onToggleWatchlist,
}: {
  ipo: IpoRecord;
  saved: boolean;
  onToggleWatchlist: () => void;
}) {
  return (
    <div className={styles.listItem}>
      <div className={styles.listItemTop}>
        <IpoCompanyIdentity ipo={ipo} />
        <IpoStatusBadge status={ipo.status} />
      </div>

      <div className={styles.listItemMetrics}>
        <div>
          <div className={styles.metricLabel}>Price Band</div>
          <div className={styles.metricVal}><IpoPriceBand priceBand={ipo.priceBand} /></div>
        </div>
        <div>
          <div className={styles.metricLabel}>Issue Size</div>
          <div className={styles.metricVal}>{formatCrore(ipo.issueSize)}</div>
        </div>
        <div>
          <div className={styles.metricLabel}>Close Date</div>
          <div className={styles.metricVal}>{formatDateShort(ipo.closeDate)}</div>
        </div>
        <div>
          <div className={styles.metricLabel}>Subscription</div>
          <div className={styles.metricVal}><IpoSubscriptionSummary subscription={ipo.subscriptionSummary} /></div>
        </div>
      </div>

      <div className={styles.listItemFooter}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <IpoCategoryBadge category={ipo.category} />
          {ipo.isDevelopmentFixture && <Badge tone="highlight">Fixture</Badge>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <IpoWatchlistButton saved={saved} onToggle={onToggleWatchlist} compact />
          <Link to={`/ipos/${ipo.slug}`}>
            <Button variant="secondary" size="sm">Details</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
