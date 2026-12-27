import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Database, Cpu, ShieldCheck, Activity, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { APP_IDENTITY, COMPLIANCE_COPY, ROUTE_PATHS } from '@ipovista/config';
import { fetchMarketOverview, fetchSystemHealth } from '../../services/systemService';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  SectionHeader,
  Skeleton,
  StatDisplay,
} from '../../components/ui';
import styles from './OverviewPage.module.css';

export function OverviewPage() {
  const healthQuery = useQuery({
    queryKey: ['system-health'],
    queryFn: ({ signal }) => fetchSystemHealth(signal),
    retry: 1,
  });

  const overviewQuery = useQuery({
    queryKey: ['market-overview'],
    queryFn: ({ signal }) => fetchMarketOverview(signal),
    retry: 1,
  });

  const health = healthQuery.data?.data;
  const overview = overviewQuery.data?.data;

  return (
    <motion.div
      className={styles.stack}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
    >
      <PageHeader
        title="Welcome to IPOVISTA"
        description={`${APP_IDENTITY.tagline} Stage 1 engineering foundation, brand system, design tokens, and verified service boundaries.`}
        breadcrumb={[{ label: 'IPOVISTA', to: ROUTE_PATHS.overview }, { label: 'Overview' }]}
        actions={
          <Link to={ROUTE_PATHS.ipoExplorer}>
            <Button variant="primary" rightIcon={<ArrowRight size={14} />}>
              View Module Roadmap
            </Button>
          </Link>
        }
      />

      <Card variant="subtle" compact>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 'var(--text-secondary)', color: 'var(--color-text)' }}>
          <ShieldCheck size={17} color="var(--color-accent)" style={{ flexShrink: 0 }} />
          <span>{COMPLIANCE_COPY.stageTwoNotice}</span>
        </div>
      </Card>

      {/* Honest KPI surface — null / unavailable until verified data source connects */}
      <div className={styles.grid4}>
        <Card compact>
          <StatDisplay
            label="Open IPOs"
            value={overview?.availability.ipoData === 'AVAILABLE' ? overview.counts.open : null}
            meta={overview?.availability.ipoData === 'AVAILABLE' ? 'Verified records' : 'Awaiting data source'}
          />
        </Card>
        <Card compact>
          <StatDisplay
            label="Upcoming Pipeline"
            value={overview?.availability.ipoData === 'AVAILABLE' ? overview.counts.upcoming : null}
            meta={overview?.availability.ipoData === 'AVAILABLE' ? 'Scheduled issues' : 'Awaiting data source'}
          />
        </Card>
        <Card compact>
          <StatDisplay
            label="API Service"
            value={health ? 'Online' : healthQuery.isLoading ? 'Checking…' : 'Offline'}
            meta={health ? `v${health.version} • ${health.environment}` : 'Run @ipovista/api on :4000'}
            tone={health ? 'positive' : healthQuery.isError ? 'negative' : 'default'}
          />
        </Card>
        <Card compact>
          <StatDisplay
            label="Python Analytics"
            value={
              overview?.availability.analyticsService === 'ONLINE'
                ? 'Online'
                : overviewQuery.isLoading
                  ? 'Checking…'
                  : 'Offline'
            }
            meta="FastAPI service on :8000"
            tone={overview?.availability.analyticsService === 'ONLINE' ? 'positive' : 'default'}
          />
        </Card>
      </div>

      <div className={styles.grid2}>
        <Card>
          <SectionHeader
            title="Live System Status"
            subtitle="Verified directly from backend health and market overview contracts."
          />
          {healthQuery.isLoading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <Skeleton height={28} />
              <Skeleton height={28} />
              <Skeleton height={28} />
            </div>
          ) : healthQuery.isError ? (
            <ErrorState
              title="Backend API not reachable"
              message="Start the Express API with `pnpm dev:api` to verify live /api/v1/health responses."
              onRetry={() => {
                void healthQuery.refetch();
                void overviewQuery.refetch();
              }}
            />
          ) : (
            <div>
              <div className={styles.statusRow}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Activity size={15} color="var(--color-accent)" /> Express API (`/api/v1/health`)
                </span>
                <Badge tone="positive">Connected</Badge>
              </div>
              <div className={styles.statusRow}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Database size={15} color="var(--color-text-secondary)" /> MongoDB Persistence
                </span>
                <Badge tone={health?.database.connected ? 'positive' : 'highlight'}>
                  {health?.database.connected ? 'Connected' : 'Not Connected'}
                </Badge>
              </div>
              <div className={styles.statusRow}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Cpu size={15} color="var(--color-text-secondary)" /> Python FastAPI Analytics
                </span>
                <Badge tone={overview?.availability.analyticsService === 'ONLINE' ? 'positive' : 'highlight'}>
                  {overview?.availability.analyticsService ?? 'UNKNOWN'}
                </Badge>
              </div>
              <div className={styles.statusRow}>
                <span>GMP Compliance Gate</span>
                <Badge tone={health?.gmpModuleEnabled ? 'highlight' : 'neutral'}>
                  {health?.gmpModuleEnabled ? 'Enabled' : 'Restricted (Off)'}
                </Badge>
              </div>
            </div>
          )}
        </Card>

        <Card>
          <SectionHeader
            title="Architecture Milestones"
            subtitle="Clean separation ready for Stage 2 business modules."
          />
          <div className={styles.roadmapList}>
            <div className={styles.roadmapItem}>
              <span>Stage 1 — Brand, Design System, Shell &amp; Contracts</span>
              <Badge tone="positive">Active</Badge>
            </div>
            <div className={styles.roadmapItem}>
              <span>Stage 2 — Exchange &amp; Filing Data Integration Layer</span>
              <Badge tone="neutral">Next</Badge>
            </div>
            <div className={styles.roadmapItem}>
              <span>Stage 3 — Subscription Analytics &amp; Comparison Engine</span>
              <Badge tone="neutral">Planned</Badge>
            </div>
            <div className={styles.roadmapItem}>
              <span>Stage 4 — AI Research Synthesis &amp; Capacitor Android</span>
              <Badge tone="neutral">Planned</Badge>
            </div>
          </div>
        </Card>
      </div>

      <EmptyState
        title="No IPO records loaded in Stage 1"
        description="By design, Stage 1 does not fabricate live IPO listings, subscription figures, or GMP quotes. Verified data providers and MongoDB ingestion land in Stage 2."
      />
    </motion.div>
  );
}
