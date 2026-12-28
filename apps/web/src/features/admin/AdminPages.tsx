import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ROUTE_PATHS } from '@ipovista/config';
import {
  approveDataReview,
  archiveAdminIpo,
  createAdminIpo,
  getAdminAuditLogs,
  getAdminIntegrations,
  getAdminIpos,
  getAdminJobs,
  getAdminOverview,
  getAdminUsers,
  getDataReviews,
  getSystemHealth,
  publishAdminIpo,
  reactivateAdminUser,
  rejectDataReview,
  suspendAdminUser,
} from '../../services/adminService';
import { Badge, Button, Card, DataTable, EmptyState, ErrorState, Input, PageHeader, Select, Skeleton, StatDisplay } from '../../components/ui';

export function AdminOverviewPage() {
  const query = useQuery({ queryKey: ['admin-overview'], queryFn: getAdminOverview });
  if (query.isError) return <ErrorState message={(query.error as Error).message} onRetry={() => void query.refetch()} />;
  if (query.isLoading || !query.data) return <Skeleton height={240} />;
  const m = query.data.data;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHeader title="Operations Overview" description="Live platform metrics and service health." />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 12 }}>
        <Card compact><StatDisplay label="Managed IPOs" value={m.ipoOperations.managedTotal} meta={`${m.ipoOperations.published} published • ${m.ipoOperations.drafts} draft`} /></Card>
        <Card compact><StatDisplay label="Pending Data Reviews" value={m.dataOperations.pendingDataReviews} meta={`${m.dataOperations.approvedReviews} approved`} /></Card>
        <Card compact><StatDisplay label="Providers Configured" value={`${m.dataOperations.configuredProviders}/${m.dataOperations.totalProviders}`} /></Card>
        <Card compact><StatDisplay label="Users" value={m.userOperations.registeredUsers} meta={`${m.userOperations.suspendedUsers} suspended`} /></Card>
        <Card compact><StatDisplay label="Python Analytics" value={m.infrastructure.analyticsServiceStatus} tone={m.infrastructure.analyticsServiceStatus === 'ONLINE' ? 'positive' : 'negative'} /></Card>
        <Card compact><StatDisplay label="Audit Events" value={m.infrastructure.auditEventCount} meta="Immutable log" /></Card>
      </div>
    </div>
  );
}

export function AdminIposPage() {
  const qc = useQueryClient();
  const [slug, setSlug] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [category, setCategory] = useState<'MAINBOARD' | 'SME'>('MAINBOARD');
  const [msg, setMsg] = useState<string | null>(null);

  const query = useQuery({ queryKey: ['admin-ipos'], queryFn: getAdminIpos });
  const createMut = useMutation({
    mutationFn: () => createAdminIpo({ slug: slug.trim(), companyName: companyName.trim(), category, exchange: 'NSE_BSE' }),
    onSuccess: () => {
      setSlug('');
      setCompanyName('');
      setMsg('Draft IPO created and audit-logged.');
      void qc.invalidateQueries({ queryKey: ['admin-ipos'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
    },
    onError: (e) => setMsg((e as Error).message),
  });
  const pubMut = useMutation({
    mutationFn: publishAdminIpo,
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['admin-ipos'] }); void qc.invalidateQueries({ queryKey: ['admin-overview'] }); },
  });
  const archMut = useMutation({
    mutationFn: archiveAdminIpo,
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['admin-ipos'] }); void qc.invalidateQueries({ queryKey: ['admin-overview'] }); },
  });

  const onSubmit = (e: FormEvent) => { e.preventDefault(); createMut.mutate(); };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHeader title="IPO Operations" description="Create, publish, and archive IPO listings." />
      <Card compact>
        <form onSubmit={onSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, alignItems: 'end' }}>
          <Input label="Slug (lowercase-hyphens)" value={slug} onChange={(e) => setSlug(e.target.value)} required placeholder="example-tech-ipo" />
          <Input label="Company Name" value={companyName} onChange={(e) => setCompanyName(e.target.value)} required />
          <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value as 'MAINBOARD' | 'SME')} options={[{ value: 'MAINBOARD', label: 'Mainboard' }, { value: 'SME', label: 'SME' }]} />
          <Button type="submit" variant="primary" loading={createMut.isPending}>
            {createMut.isPending ? 'Creating…' : 'Create Draft'}
          </Button>
        </form>
        {msg && <p style={{ marginTop: 8, fontSize: 12, color: 'var(--color-text-secondary)' }}>{msg}</p>}
      </Card>
      <Card compact>
        <DataTable
          rows={query.data?.data ?? []}
          getRowKey={(r) => r.id}
          emptyMessage="No managed IPO records yet. Create a draft above."
          columns={[
            { key: 'name', header: 'Company', render: (r) => <strong>{r.companyName}</strong> },
            { key: 'cat', header: 'Category', render: (r) => r.category },
            { key: 'state', header: 'State', render: (r) => <Badge tone={r.workflowState === 'PUBLISHED' ? 'positive' : 'highlight'}>{r.workflowState}</Badge> },
            { key: 'ver', header: 'Ver', render: (r) => `v${r.version}` },
            {
              key: 'actions',
              header: 'Actions',
              align: 'right',
              render: (r) => (
                <div style={{ display: 'inline-flex', gap: 6 }}>
                  {r.workflowState !== 'PUBLISHED' && r.workflowState !== 'ARCHIVED' && (
                    <Button
                      size="sm"
                      variant="primary"
                      loading={pubMut.isPending && pubMut.variables === r.id}
                      onClick={() => pubMut.mutate(r.id)}
                    >
                      Publish
                    </Button>
                  )}
                  {r.workflowState !== 'ARCHIVED' && (
                    <Button
                      size="sm"
                      variant="danger"
                      loading={archMut.isPending && archMut.variables === r.id}
                      onClick={() => archMut.mutate(r.id)}
                    >
                      Archive
                    </Button>
                  )}
                </div>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}

export function AdminDataQualityPage() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['admin-reviews'], queryFn: getDataReviews });
  const appMut = useMutation({
    mutationFn: (id: string) => approveDataReview(id, 'Approved via verification queue.'),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['admin-reviews'] }); void qc.invalidateQueries({ queryKey: ['admin-overview'] }); },
  });
  const rejMut = useMutation({
    mutationFn: (id: string) => rejectDataReview(id, 'Rejected via verification queue.'),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['admin-reviews'] }); void qc.invalidateQueries({ queryKey: ['admin-overview'] }); },
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHeader title="Data Verification Centre" description="Review and approve pending financial disclosures." />
      <Card compact>
        <DataTable
          rows={query.data?.data ?? []}
          getRowKey={(r) => r.id}
          emptyMessage="Verification queue is empty."
          columns={[
            { key: 'res', header: 'Resource', render: (r) => `${r.resourceId} (${r.fieldName})` },
            { key: 'prop', header: 'Proposed', render: (r) => <strong>{r.proposedValue}</strong> },
            { key: 'src', header: 'Source', render: (r) => r.sourceName },
            { key: 'status', header: 'Status', render: (r) => <Badge tone={r.status === 'APPROVED' ? 'positive' : r.status === 'REJECTED' ? 'negative' : 'highlight'}>{r.status}</Badge> },
            {
              key: 'act',
              header: 'Decision',
              align: 'right',
              render: (r) =>
                r.status === 'PENDING' ? (
                  <div style={{ display: 'inline-flex', gap: 6 }}>
                    <Button
                      size="sm"
                      variant="primary"
                      loading={appMut.isPending && appMut.variables === r.id}
                      onClick={() => appMut.mutate(r.id)}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      loading={rejMut.isPending && rejMut.variables === r.id}
                      onClick={() => rejMut.mutate(r.id)}
                    >
                      Reject
                    </Button>
                  </div>
                ) : (
                  <span style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>By {r.reviewedBy}</span>
                ),
            },
          ]}
        />
      </Card>
    </div>
  );
}

export function AdminIntegrationsPage() {
  const query = useQuery({ queryKey: ['admin-integrations'], queryFn: getAdminIntegrations });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHeader title="Data Sources & Integrations" description="Connected provider health and configuration status." />
      <Card compact>
        <DataTable
          rows={query.data?.data ?? []}
          getRowKey={(r) => r.id}
          columns={[
            { key: 'name', header: 'Integration', render: (r) => <strong>{r.name}</strong> },
            { key: 'cat', header: 'Category', render: (r) => r.category },
            { key: 'cfg', header: 'Configured', render: (r) => (r.configured ? 'Yes' : 'No') },
            { key: 'health', header: 'Health', render: (r) => <Badge tone={r.healthStatus === 'ONLINE' ? 'positive' : r.healthStatus === 'OFFLINE' ? 'negative' : 'highlight'}>{r.healthStatus}</Badge> },
            { key: 'note', header: 'Notes', render: (r) => <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{r.note}</span> },
          ]}
        />
      </Card>
    </div>
  );
}

export function AdminUsersPage() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['admin-users'], queryFn: getAdminUsers });
  const susp = useMutation({
    mutationFn: (id: string) => suspendAdminUser(id, 'Administrative review'),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-users'] }),
  });
  const react = useMutation({
    mutationFn: (id: string) => reactivateAdminUser(id, 'Review completed'),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHeader title="User Management" description="Manage registered accounts and access status." />
      <Card compact>
        <DataTable
          rows={query.data?.data ?? []}
          getRowKey={(r) => r.id}
          columns={[
            { key: 'name', header: 'Name', render: (r) => <strong>{r.name}</strong> },
            { key: 'email', header: 'Email', render: (r) => r.email },
            { key: 'role', header: 'Role', render: (r) => <Badge>{r.role}</Badge> },
            { key: 'status', header: 'Status', render: (r) => <Badge tone={r.status === 'ACTIVE' ? 'positive' : 'negative'}>{r.status}</Badge> },
            {
              key: 'act',
              header: 'Action',
              align: 'right',
              render: (r) =>
                r.status === 'ACTIVE' ? (
                  <Button
                    size="sm"
                    variant="danger"
                    loading={susp.isPending && susp.variables === r.id}
                    onClick={() => susp.mutate(r.id)}
                  >
                    Suspend
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="primary"
                    loading={react.isPending && react.variables === r.id}
                    onClick={() => react.mutate(r.id)}
                  >
                    Reactivate
                  </Button>
                ),
            },
          ]}
        />
      </Card>
    </div>
  );
}

export function AdminJobsPage() {
  const query = useQuery({ queryKey: ['admin-jobs'], queryFn: getAdminJobs });
  const rows = query.data?.data ?? [];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHeader title="Background Jobs" description="Recent ingestion and sync tasks." />
      {rows.length === 0 ? (
        <EmptyState title="No background jobs queued" description="PDF ingestion and provider sync jobs appear here when triggered." />
      ) : (
        <Card compact><DataTable rows={rows} getRowKey={(r) => r.id} columns={[{ key: 'id', header: 'Job ID', render: (r) => r.id }, { key: 'status', header: 'Status', render: (r) => r.status }]} /></Card>
      )}
    </div>
  );
}

export function AdminAuditLogsPage() {
  const query = useQuery({ queryKey: ['admin-audit'], queryFn: getAdminAuditLogs });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHeader title="Audit Logs" description="Chronological record of administrative changes." />
      <Card compact>
        <DataTable
          rows={query.data?.data ?? []}
          getRowKey={(r) => r.id}
          emptyMessage="No administrative actions recorded yet."
          columns={[
            { key: 'time', header: 'Time', render: (r) => new Date(r.timestamp).toLocaleString() },
            { key: 'actor', header: 'Actor', render: (r) => `${r.actorId} (${r.actorRole})` },
            { key: 'action', header: 'Action', render: (r) => <Badge tone="accent">{r.action}</Badge> },
            { key: 'res', header: 'Resource', render: (r) => `${r.resourceType}:${r.resourceId}` },
          ]}
        />
      </Card>
    </div>
  );
}

export function AdminSystemHealthPage() {
  const query = useQuery({ queryKey: ['admin-health'], queryFn: getSystemHealth });
  if (query.isLoading || !query.data) return <Skeleton height={180} />;
  const h = query.data.data;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHeader title="System Health" description="Real runtime telemetry from Node Express and upstream probes." breadcrumb={[{ label: 'Admin', to: ROUTE_PATHS.admin }, { label: 'System Health' }]} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        <Card compact><StatDisplay label="API Status" value={h.api} tone="positive" /></Card>
        <Card compact><StatDisplay label="Node Version" value={h.nodeVersion} /></Card>
        <Card compact><StatDisplay label="Uptime" value={`${h.uptimeSeconds}s`} /></Card>
        <Card compact><StatDisplay label="Memory (RSS)" value={`${h.memoryMb} MB`} /></Card>
      </div>
    </div>
  );
}
