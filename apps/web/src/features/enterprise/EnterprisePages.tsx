import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ApiSuccessResponse,
  IngestionPipelineStageStatus,
  ModelRegistryEntry,
  Organization,
  PromptRegistryEntry,
  ResearchWorkspace,
} from '@ipovista/shared-types';
import { API_CONFIG, ApiClientError } from '../../lib/apiClient';
import { getAdminAuthHeaders } from '../../services/adminService';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton } from '../../components/ui';

async function entFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_CONFIG.baseUrl}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw new ApiClientError(
      response.status,
      payload?.error?.code ?? 'REQUEST_ERROR',
      payload?.error?.message ?? `Request failed with HTTP ${response.status}`
    );
  }
  return payload as T;
}

export function EnterpriseWorkspacesPage() {
  const qc = useQueryClient();
  const [orgName, setOrgName] = useState('');
  const [wsName, setWsName] = useState('');
  const [keyLabel, setKeyLabel] = useState('');
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);

  const orgsQ = useQuery({
    queryKey: ['ent-orgs'],
    queryFn: () => entFetch<ApiSuccessResponse<Organization[]>>('/enterprise/organizations'),
  });
  const wsQ = useQuery({
    queryKey: ['ent-workspaces'],
    queryFn: () => entFetch<ApiSuccessResponse<ResearchWorkspace[]>>('/enterprise/workspaces'),
  });

  const orgs = orgsQ.data?.data ?? [];
  const workspaces = wsQ.data?.data ?? [];
  const activeOrgId = orgs[0]?.id ?? '';

  const createOrgMut = useMutation({
    mutationFn: () =>
      entFetch<ApiSuccessResponse<Organization>>('/enterprise/organizations', {
        method: 'POST',
        body: JSON.stringify({ name: orgName.trim() }),
      }),
    onSuccess: () => {
      setOrgName('');
      void qc.invalidateQueries({ queryKey: ['ent-orgs'] });
    },
  });

  const createWsMut = useMutation({
    mutationFn: () =>
      entFetch<ApiSuccessResponse<ResearchWorkspace>>('/enterprise/workspaces', {
        method: 'POST',
        body: JSON.stringify({ organizationId: activeOrgId, name: wsName.trim(), retentionDays: 365 }),
      }),
    onSuccess: () => {
      setWsName('');
      void qc.invalidateQueries({ queryKey: ['ent-workspaces'] });
    },
  });

  const createKeyMut = useMutation({
    mutationFn: () =>
      entFetch<ApiSuccessResponse<{ key: { keyPrefix: string }; secretOnce: string }>>('/enterprise/api-keys', {
        method: 'POST',
        body: JSON.stringify({
          organizationId: activeOrgId,
          label: keyLabel.trim(),
          scopes: ['ipo:read', 'research:read'],
          monthlyQuota: 10000,
        }),
      }),
    onSuccess: (res) => {
      setKeyLabel('');
      setRevealedSecret(res.data.secretOnce);
    },
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <SeoHead
        title="Enterprise Research Workspaces"
        description="Organization-isolated IPO research workspaces and scoped API key management."
        canonicalPath="/enterprise/workspaces"
        noindex
      />
      <PageHeader
        title="Enterprise Research Workspaces"
        description="Strict organization-level isolation, workspace roles, and SHA-256 hashed external API keys."
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 12 }}>
        <Card compact>
          <h3 style={{ margin: '0 0 8px', fontSize: 14 }}>1. Create Organization</h3>
          <div style={{ display: 'flex', gap: 8 }}>
            <input value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Organization name" style={{ flex: 1, padding: 7, borderRadius: 6, border: '1px solid var(--color-border)' }} />
            <Button size="sm" variant="primary" disabled={orgName.trim().length < 2} loading={createOrgMut.isPending} onClick={() => createOrgMut.mutate()}>Create</Button>
          </div>
          {orgs.length > 0 && (
            <div style={{ marginTop: 8, fontSize: 12, color: 'var(--color-text-secondary)' }}>
              Active: <strong>{orgs[0].name}</strong> ({orgs[0].planTier})
            </div>
          )}
        </Card>

        <Card compact>
          <h3 style={{ margin: '0 0 8px', fontSize: 14 }}>2. Create Workspace</h3>
          <div style={{ display: 'flex', gap: 8 }}>
            <input value={wsName} onChange={(e) => setWsName(e.target.value)} placeholder="Workspace name" style={{ flex: 1, padding: 7, borderRadius: 6, border: '1px solid var(--color-border)' }} />
            <Button size="sm" variant="primary" disabled={!activeOrgId || wsName.trim().length < 2} loading={createWsMut.isPending} onClick={() => createWsMut.mutate()}>Create</Button>
          </div>
        </Card>

        <Card compact>
          <h3 style={{ margin: '0 0 8px', fontSize: 14 }}>3. Issue Scoped API Key</h3>
          <div style={{ display: 'flex', gap: 8 }}>
            <input value={keyLabel} onChange={(e) => setKeyLabel(e.target.value)} placeholder="Key label" style={{ flex: 1, padding: 7, borderRadius: 6, border: '1px solid var(--color-border)' }} />
            <Button size="sm" variant="secondary" disabled={!activeOrgId || keyLabel.trim().length < 2} loading={createKeyMut.isPending} onClick={() => createKeyMut.mutate()}>Generate</Button>
          </div>
          {revealedSecret && (
            <div style={{ marginTop: 8, fontSize: 11, background: 'var(--color-bg)', padding: 8, borderRadius: 6, border: '1px solid var(--color-border)', wordBreak: 'break-all' }}>
              <strong>Shown once:</strong> <code>{revealedSecret}</code>
            </div>
          )}
        </Card>
      </div>

      {workspaces.length === 0 ? (
        <EmptyState title="No workspaces yet" description="Create an organization and workspace above to collaborate with strict isolation." />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 10 }}>
          {workspaces.map((ws) => (
            <Card key={ws.id} compact>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong>{ws.name}</strong>
                <Badge tone="neutral">{ws.members.length} member(s)</Badge>
              </div>
              <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 4 }}>
                Org: {ws.organizationId} · Retention: {ws.retentionDays}d
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function EnterpriseAdminPage() {
  const query = useQuery({
    queryKey: ['ent-admin-overview'],
    queryFn: () =>
      entFetch<
        ApiSuccessResponse<{
          organizationsCount: number;
          workspacesCount: number;
          apiKeysCount: number;
          activeApiKeysCount: number;
          models: ModelRegistryEntry[];
          prompts: PromptRegistryEntry[];
          ingestionPipeline: IngestionPipelineStageStatus[];
        }>
      >('/enterprise/admin/overview', { headers: getAdminAuthHeaders() }),
  });

  if (query.isLoading) return <Skeleton height={220} />;
  const ov = query.data?.data;
  if (!ov) return <EmptyState title="Enterprise admin unavailable" description="Platform-level system.read permission is required." />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <SeoHead title="Enterprise Admin Control Centre" description="Platform-level enterprise observability and registries." canonicalPath="/enterprise/admin" noindex />
      <PageHeader title="Enterprise Admin Control Centre" description="Platform-only view — org admins never receive platform-wide privileges automatically." />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
        <Card compact><div style={{ fontSize: 12 }}>Organizations</div><div style={{ fontSize: 22, fontWeight: 700 }}>{ov.organizationsCount}</div></Card>
        <Card compact><div style={{ fontSize: 12 }}>Workspaces</div><div style={{ fontSize: 22, fontWeight: 700 }}>{ov.workspacesCount}</div></Card>
        <Card compact><div style={{ fontSize: 12 }}>Active API Keys</div><div style={{ fontSize: 22, fontWeight: 700 }}>{ov.activeApiKeysCount} / {ov.apiKeysCount}</div></Card>
      </div>

      <Card compact>
        <h3 style={{ margin: '0 0 8px', fontSize: 14 }}>Ingestion Pipeline Status</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
          {ov.ingestionPipeline.map((st) => (
            <div key={st.category} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', borderTop: '1px solid var(--color-border)', paddingTop: 6 }}>
              <div><strong>{st.category}</strong> ({st.layer}) — <span style={{ color: 'var(--color-text-secondary)' }}>{st.note}</span></div>
              <Badge tone={st.status === 'READY' ? 'positive' : 'neutral'}>{st.status}</Badge>
            </div>
          ))}
        </div>
      </Card>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 10 }}>
        <Card compact>
          <h3 style={{ margin: '0 0 8px', fontSize: 14 }}>AI Model Registry</h3>
          {ov.models.map((m) => (
            <div key={m.id} style={{ borderTop: '1px solid var(--color-border)', paddingTop: 6, marginTop: 6, fontSize: 12 }}>
              <strong>{m.provider}</strong> ({m.modelName}) · <Badge tone="neutral">{m.status}</Badge>
              <div style={{ color: 'var(--color-text-secondary)' }}>{m.evaluationNote}</div>
            </div>
          ))}
        </Card>
        <Card compact>
          <h3 style={{ margin: '0 0 8px', fontSize: 14 }}>Prompt Registry</h3>
          {ov.prompts.map((p) => (
            <div key={p.id} style={{ borderTop: '1px solid var(--color-border)', paddingTop: 6, marginTop: 6, fontSize: 12 }}>
              <strong>{p.name}</strong> v{p.version}
              <div style={{ color: 'var(--color-text-secondary)' }}>{p.purpose}</div>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}
