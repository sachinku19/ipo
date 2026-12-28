import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type {
  BillingCycle,
  PlanTier,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
} from '@ipovista/shared-types';
import { ROUTE_PATHS } from '@ipovista/config';
import {
  adminAssignUserPlan,
  adminUpdateTicket,
  cancelSubscription,
  createTicket,
  fetchAdminBillingOverview,
  fetchAdminSupportTickets,
  fetchMyTickets,
  fetchPlans,
  fetchReferralSummary,
  fetchSubscription,
  fetchUsage,
  startCheckout,
} from '../../services/businessService';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton } from '../../components/ui';

export function PricingPage() {
  const [cycle, setCycle] = useState<BillingCycle>('MONTHLY');
  const [checkoutMsg, setCheckoutMsg] = useState<string | null>(null);
  const query = useQuery({ queryKey: ['plans'], queryFn: fetchPlans });
  const plans = query.data?.data ?? [];

  const handleSelect = async (tier: 'PRO' | 'PREMIUM') => {
    setCheckoutMsg(null);
    try {
      await startCheckout(tier, cycle);
    } catch (err) {
      setCheckoutMsg(err instanceof Error ? err.message : 'Checkout unavailable in this environment.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', maxWidth: 1080, margin: '0 auto' }}>
      <SeoHead
        title="Pricing & Plans"
        description="Transparent freemium research tiers for IPOVISTA. Essential safety, source provenance, and methodology disclosures always remain free."
        canonicalPath="/pricing"
      />
      <PageHeader
        title="Simple, Transparent Research Plans"
        description="Essential disclosures, source provenance, and safety notices are always free. Final paid pricing is configurable draft."
        actions={
          <div style={{ display: 'flex', gap: 6 }}>
            <Button size="sm" variant={cycle === 'MONTHLY' ? 'primary' : 'secondary'} onClick={() => setCycle('MONTHLY')}>Monthly</Button>
            <Button size="sm" variant={cycle === 'ANNUAL' ? 'primary' : 'secondary'} onClick={() => setCycle('ANNUAL')}>Annual</Button>
          </div>
        }
      />

      {checkoutMsg && (
        <Card compact variant="subtle">
          <strong style={{ fontSize: 13 }}>Checkout Status:</strong>{' '}
          <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>{checkoutMsg}</span>
        </Card>
      )}

      {query.isLoading ? (
        <Skeleton height={220} />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 14 }}>
          {plans.map((plan) => {
            const price = cycle === 'MONTHLY' ? plan.monthlyPriceInr : plan.annualPriceInr;
            return (
              <Card key={plan.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <Badge tone={plan.tier === 'PRO' ? 'accent' : plan.tier === 'PREMIUM' ? 'highlight' : 'neutral'}>
                    {plan.tier}
                  </Badge>
                  {plan.pricingStatus === 'CONFIGURABLE_DRAFT' && (
                    <span style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>Draft price</span>
                  )}
                </div>
                <h2 style={{ margin: '0 0 4px', fontSize: 18 }}>{plan.name}</h2>
                <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--color-text-secondary)' }}>{plan.tagline}</p>
                <div style={{ fontSize: 28, fontWeight: 700, fontVariantNumeric: 'tabular-nums', marginBottom: 12 }}>
                  {price === 0 ? '₹0' : `₹${price}`}
                  <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--color-text-secondary)' }}>
                    /{cycle === 'MONTHLY' ? 'mo' : 'yr'}
                  </span>
                </div>
                <ul style={{ margin: '0 0 14px', paddingLeft: 18, fontSize: 13, lineHeight: 1.65 }}>
                  {plan.highlights.map((h) => <li key={h}>{h}</li>)}
                </ul>
                {plan.tier === 'FREE' ? (
                  <Link to={ROUTE_PATHS.ipoExplorer}><Button variant="secondary" style={{ width: '100%' }}>Explore Free</Button></Link>
                ) : (
                  <Button variant="primary" style={{ width: '100%' }} onClick={() => void handleSelect(plan.tier as 'PRO' | 'PREMIUM')}>
                    Configure {plan.name}
                  </Button>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Card compact variant="subtle">
        <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-secondary)', lineHeight: 1.55 }}>
          <strong>Important:</strong> No paid tier guarantees investment returns or provides personalized SEBI investment advice.
          Pricing shown for PRO/PREMIUM is an illustrative draft configuration pending customer research, tax, and legal review.
        </p>
      </Card>
    </div>
  );
}

export function BillingAccountPage() {
  const qc = useQueryClient();
  const subQuery = useQuery({ queryKey: ['billing-sub'], queryFn: fetchSubscription });
  const usageQuery = useQuery({ queryKey: ['billing-usage'], queryFn: fetchUsage });
  const refQuery = useQuery({ queryKey: ['referral-summary'], queryFn: fetchReferralSummary });
  const cancelMut = useMutation({
    mutationFn: cancelSubscription,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['billing-sub'] }),
  });

  const sub = subQuery.data?.data;
  const usage = usageQuery.data?.data;
  const ref = refQuery.data?.data;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <SeoHead title="Subscription & Billing" description="Manage your IPOVISTA subscription, usage limits, and referral code." canonicalPath="/account/billing" noindex />
      <PageHeader title="Subscription & Billing" description="Manage your plan tier, AI usage limits, and referral attribution." />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 12 }}>
        <Card compact>
          <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Current Plan</div>
          <div style={{ fontSize: 22, fontWeight: 700, margin: '4px 0' }}>{sub?.tier ?? '—'}</div>
          <Badge tone={sub?.status === 'ACTIVE' ? 'positive' : 'neutral'}>{sub?.status ?? 'LOADING'}</Badge>
          <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
            <Link to={ROUTE_PATHS.pricing}><Button size="sm" variant="primary">View Plans</Button></Link>
            {sub && sub.tier !== 'FREE' && sub.status === 'ACTIVE' && (
              <Button size="sm" variant="ghost" loading={cancelMut.isPending} onClick={() => cancelMut.mutate()}>Cancel</Button>
            )}
          </div>
        </Card>

        <Card compact>
          <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>AI Usage &amp; Quotas</div>
          <div style={{ fontSize: 13, marginTop: 6, lineHeight: 1.8 }}>
            Daily AI: <strong>{usage ? `${usage.dailyAiUsed} / ${usage.dailyAiLimit}` : '—'}</strong><br />
            Monthly AI: <strong>{usage ? `${usage.monthlyAiUsed} / ${usage.monthlyAiLimit}` : '—'}</strong><br />
            Monthly Reports: <strong>{usage ? `${usage.reportsThisMonth} / ${usage.reportsLimit}` : '—'}</strong>
          </div>
          <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', marginTop: 6 }}>{usage?.costNote}</div>
        </Card>

        <Card compact>
          <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Referral Attribution</div>
          <div style={{ fontSize: 18, fontWeight: 700, fontFamily: 'monospace', margin: '4px 0' }}>
            {ref?.referralCode ?? '—'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
            Attributed signups: <strong>{ref?.signupsAttributed ?? 0}</strong>
          </div>
          <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', marginTop: 6 }}>{ref?.rewardPolicy}</div>
        </Card>
      </div>
    </div>
  );
}

export function SupportPage() {
  const qc = useQueryClient();
  const [category, setCategory] = useState<SupportTicketCategory>('IPO_DATA_ACCURACY');
  const [priority, setPriority] = useState<SupportTicketPriority>('NORMAL');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const ticketsQuery = useQuery({ queryKey: ['my-support-tickets'], queryFn: fetchMyTickets });
  const createMut = useMutation({
    mutationFn: () => createTicket({ category, priority, subject: subject.trim(), description: description.trim() }),
    onSuccess: () => {
      setSubject(''); setDescription(''); setErr(null);
      void qc.invalidateQueries({ queryKey: ['my-support-tickets'] });
    },
    onError: (e: Error) => setErr(e.message),
  });

  const tickets = ticketsQuery.data?.data ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <SeoHead title="Customer Support & Tickets" description="Submit and track IPOVISTA account, billing, or IPO data accuracy support tickets." canonicalPath="/support" noindex />
      <PageHeader title="Support & Tickets" description="Never share PAN, OTP, UPI PIN, or passwords in support tickets." />

      <Card compact>
        <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>Open a Support Ticket</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
          <select value={category} onChange={(e) => setCategory(e.target.value as SupportTicketCategory)} style={{ padding: 8, borderRadius: 6, border: '1px solid var(--color-border)' }}>
            <option value="IPO_DATA_ACCURACY">IPO Data Accuracy</option>
            <option value="GMP_SOURCE_ISSUE">GMP Source Issue</option>
            <option value="AI_RESEARCH">AI Research</option>
            <option value="ACCOUNT">Account</option>
            <option value="SUBSCRIPTION">Subscription</option>
            <option value="PAYMENTS">Payments</option>
            <option value="TECHNICAL_ISSUE">Technical Issue</option>
            <option value="GENERAL_FEEDBACK">General Feedback</option>
          </select>
          <select value={priority} onChange={(e) => setPriority(e.target.value as SupportTicketPriority)} style={{ padding: 8, borderRadius: 6, border: '1px solid var(--color-border)' }}>
            <option value="LOW">Low Priority</option>
            <option value="NORMAL">Normal Priority</option>
            <option value="HIGH">High Priority</option>
          </select>
        </div>
        <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" style={{ marginTop: 10, width: '100%', padding: 8, borderRadius: 6, border: '1px solid var(--color-border)' }} />
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Describe your issue or correction..." style={{ marginTop: 10, width: '100%', padding: 8, borderRadius: 6, border: '1px solid var(--color-border)' }} />
        {err && <div style={{ color: 'var(--color-negative)', fontSize: 12, marginTop: 6 }}>{err}</div>}
        <div style={{ marginTop: 10 }}>
          <Button size="sm" variant="primary" loading={createMut.isPending} onClick={() => createMut.mutate()}>
            {createMut.isPending ? 'Submitting…' : 'Submit Ticket'}
          </Button>
        </div>
      </Card>

      {tickets.length === 0 ? (
        <EmptyState title="No support tickets yet" description="Your submitted tickets and responses will appear here." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {tickets.map((t) => (
            <Card key={t.id} compact>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong>{t.subject}</strong>
                <Badge tone={t.status === 'RESOLVED' ? 'positive' : 'neutral'}>{t.status}</Badge>
              </div>
              <p style={{ margin: '4px 0', fontSize: 13 }}>{t.description}</p>
              <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>{t.id} · {t.category} · {t.priority}</div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function LegalDocPage({
  title,
  path,
  summary,
  points,
}: {
  title: string;
  path: string;
  summary: string;
  points: string[];
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', maxWidth: 880, margin: '0 auto' }}>
      <SeoHead title={title} description={summary} canonicalPath={path} />
      <PageHeader title={title} description={summary} actions={<Badge tone="highlight">Pending Legal Review</Badge>} />
      <Card>
        <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.8, fontSize: 14 }}>
          {points.map((p) => <li key={p}>{p}</li>)}
        </ul>
        <p style={{ marginTop: 16, fontSize: 12, color: 'var(--color-text-secondary)' }}>
          Notice: This operational disclosure is a draft prepared for engineering readiness and requires formal sign-off by qualified Indian legal counsel before public launch.
        </p>
      </Card>
    </div>
  );
}

export function AdminBillingPage() {
  const qc = useQueryClient();
  const [userId, setUserId] = useState('local-dev-user');
  const [tier, setTier] = useState<PlanTier>('PRO');
  const query = useQuery({ queryKey: ['admin-billing'], queryFn: fetchAdminBillingOverview });
  const mut = useMutation({
    mutationFn: () => adminAssignUserPlan(userId.trim(), tier, 'Manual admin assignment'),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-billing'] }),
  });

  const ov = query.data?.data;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader title="Billing & Entitlements Operations" description="Manage plan assignments, webhook logs, and AI usage tracking." />
      {ov && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
          <Card compact><div style={{ fontSize: 12 }}>Gateway Configured</div><div style={{ fontSize: 18, fontWeight: 700 }}>{ov.gatewayConfigured ? 'Yes' : 'No (Disabled)'}</div></Card>
          <Card compact><div style={{ fontSize: 12 }}>Subscriptions Tracked</div><div style={{ fontSize: 18, fontWeight: 700 }}>{ov.subscriptions.length}</div></Card>
          <Card compact><div style={{ fontSize: 12 }}>Webhook Events</div><div style={{ fontSize: 18, fontWeight: 700 }}>{ov.webhookEvents.length}</div></Card>
          <Card compact><div style={{ fontSize: 12 }}>Usage Records</div><div style={{ fontSize: 18, fontWeight: 700 }}>{ov.usageRecordsCount}</div></Card>
        </div>
      )}
      <Card compact>
        <h3 style={{ margin: '0 0 8px', fontSize: 14 }}>Assign Subscription Tier (Audited)</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="userId" style={{ padding: 7, borderRadius: 6, border: '1px solid var(--color-border)' }} />
          <select value={tier} onChange={(e) => setTier(e.target.value as PlanTier)} style={{ padding: 7, borderRadius: 6, border: '1px solid var(--color-border)' }}>
            <option value="FREE">FREE</option>
            <option value="PRO">PRO</option>
            <option value="PREMIUM">PREMIUM</option>
          </select>
          <Button size="sm" variant="primary" loading={mut.isPending} onClick={() => mut.mutate()}>Assign Plan</Button>
        </div>
      </Card>
    </div>
  );
}

export function AdminSupportPage() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['admin-support'], queryFn: fetchAdminSupportTickets });
  const mut = useMutation({
    mutationFn: (vars: { id: string; status: SupportTicketStatus }) => adminUpdateTicket(vars.id, vars.status),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-support'] }),
  });
  const tickets = query.data?.data ?? [];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader title="Customer Support Queue" description="Triage user tickets and IPO data accuracy reports." />
      {tickets.length === 0 ? (
        <EmptyState title="No support tickets" description="Tickets submitted at /support appear here." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {tickets.map((t) => (
            <Card key={t.id} compact>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <strong>{t.subject}</strong>
                  <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{t.userId} · {t.category} · {t.priority}</div>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <Badge tone={t.status === 'RESOLVED' ? 'positive' : 'neutral'}>{t.status}</Badge>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={mut.isPending && mut.variables?.id === t.id && mut.variables?.status === 'IN_PROGRESS'}
                    onClick={() => mut.mutate({ id: t.id, status: 'IN_PROGRESS' })}
                  >
                    In Progress
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    loading={mut.isPending && mut.variables?.id === t.id && mut.variables?.status === 'RESOLVED'}
                    onClick={() => mut.mutate({ id: t.id, status: 'RESOLVED' })}
                  >
                    Resolve
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
