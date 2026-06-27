import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Building2, ClipboardList, DoorOpen, Ticket, TrendingUp, Wallet, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { fetchOrganizations } from '../services/organizations';
import { fetchProperties } from '../services/properties';
import { fetchAgentDashboard } from '../services/agent';
import { fetchMyTenancies } from '../services/tenancies';
import { fetchMyTickets, fetchOpenTicketsCountForOrganization } from '../services/tickets';
import type { OrganizationSummary, PropertySummary } from '../types';
import { resolveAppRole } from '../lib/nav';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/ui/Card';
import { StatCard } from '../components/StatCard';
import { PropertyCard } from '../components/PropertyCard';
import { formatDisplayDate, formatGhc } from '../lib/format';
import { Button } from '../components/ui/Button';
import { Select } from '../components/ui/Select';
import { CreateOrganizationModal } from '../components/CreateOrganizationModal';
import { OwnerOnboardingWizard } from '../components/OwnerOnboardingWizard';
import { pickDefaultOrganizationId } from '../lib/organizationSelection';
import { updatePreferences } from '../services/preferences';

function AgentDashboardHome() {
  const toast = useToast();
  const { data, isLoading, error } = useQuery({
    queryKey: ['agent-dashboard'],
    queryFn: fetchAgentDashboard,
  });

  useEffect(() => {
    if (error) toast.push(error instanceof Error ? error.message : 'Could not load agent dashboard', 'error');
  }, [error, toast]);

  if (isLoading) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading your agent workspace…</div>;
  }

  if (!data) {
    return (
      <Card className="border-slate-800/80 p-6 text-sm text-slate-400">
        Agent metrics are unavailable. Ensure your account has the real estate agent role in an organization.
      </Card>
    );
  }

  const { stats, recentActivity } = data;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Agent dashboard</h1>
        <p className="mt-1 text-sm text-slate-400">Bidding activity and commission snapshot.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Pending bids" value={stats.pendingBids} icon={<Ticket className="h-5 w-5" />} tone="amber" />
        <StatCard title="Total deals" value={stats.totalDeals} icon={<TrendingUp className="h-5 w-5" />} tone="emerald" />
        <StatCard
          title="Deals this month"
          value={stats.dealsThisMonth}
          icon={<Building2 className="h-5 w-5" />}
          tone="cyan"
        />
        <StatCard
          title="Commission (month)"
          value={`₵ ${formatGhc(stats.commissionThisMonth)}`}
          icon={<TrendingUp className="h-5 w-5" />}
          tone="violet"
        />
      </div>

      <div>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-semibold text-white">Recent activity</h2>
          <Link
            to="/bids"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-600/80 bg-slate-900/60 px-4 py-2.5 text-xs text-slate-100 transition hover:bg-slate-800/80"
          >
            View all bids
          </Link>
        </div>
        <Card className="border-slate-800/80 p-0">
          {recentActivity.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No bid updates yet.</div>
          ) : (
            <ul className="divide-y divide-slate-800/80">
              {recentActivity.map((row) => (
                <li key={row.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-100">
                      {row.property} · Room {row.room}
                    </p>
                    <p className="text-xs text-slate-500">
                      ₵ {formatGhc(row.rent)} · {row.status.replace(/_/g, ' ')}
                    </p>
                  </div>
                  <p className="text-xs text-slate-500">{formatDisplayDate(row.updatedAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function TenantDashboardHome() {
  const toast = useToast();
  const { data, isLoading, error } = useQuery({
    queryKey: ['my-tenancies'],
    queryFn: fetchMyTenancies,
  });

  const active = useMemo(() => data?.find((t) => t.status === 'ACTIVE'), [data]);

  const { data: myTickets, isLoading: ticketsLoading } = useQuery({
    queryKey: ['tickets-my'],
    queryFn: fetchMyTickets,
    enabled: Boolean(active),
  });

  useEffect(() => {
    if (error) toast.push(error instanceof Error ? error.message : 'Could not load tenancies', 'error');
  }, [error, toast]);

  const openIssues = useMemo(
    () => (myTickets ?? []).filter((row) => row.status !== 'DONE'),
    [myTickets],
  );
  const payments = active?.payments ?? [];
  const lastPayment = payments[0];

  if (isLoading) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading your tenancy…</div>;
  }

  if (!active) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">My dashboard</h1>
        <Card className="border-slate-800/80 p-8 text-center text-sm text-slate-400">
          No active tenancy on file. If you were invited as a tenant, accept your invite and complete onboarding.
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">My dashboard</h1>
        <p className="mt-1 text-sm text-slate-400">Your current lease at a glance.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Days remaining"
          value={active.daysRemaining ?? '—'}
          icon={<DoorOpen className="h-5 w-5" />}
          tone="cyan"
        />
        <StatCard
          title="Monthly rent"
          value={`₵ ${formatGhc(active.monthlyRent)}`}
          icon={<TrendingUp className="h-5 w-5" />}
          tone="emerald"
        />
        <StatCard
          title="Balance"
          value={`₵ ${formatGhc(active.balance ?? 0)}`}
          icon={<Ticket className="h-5 w-5" />}
          tone="amber"
        />
        <StatCard title="Lease end" value={formatDisplayDate(active.endDate)} icon={<Building2 className="h-5 w-5" />} tone="violet" />
      </div>

      <Card className="border-slate-800/80 p-6">
        <h2 className="text-sm font-semibold text-white">Current tenancy</h2>
        <p className="mt-2 text-lg font-medium text-slate-100">{active.room?.property?.name ?? 'Property'}</p>
        <p className="text-sm text-slate-400">Room {active.room?.roomNumber ?? '—'}</p>
        <p className="mt-4 text-xs text-slate-500">
          {formatDisplayDate(active.startDate)} → {formatDisplayDate(active.endDate)}
        </p>

        <div className="mt-6 grid gap-5 border-t border-slate-800/80 pt-6 sm:grid-cols-2">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <ClipboardList className="h-3.5 w-3.5 text-cyan-500/80" aria-hidden />
              Maintenance
            </div>
            {ticketsLoading ? (
              <p className="text-sm text-slate-500">Loading issues…</p>
            ) : openIssues.length === 0 ? (
              <p className="text-sm text-slate-400">No open maintenance issues.</p>
            ) : (
              <ul className="space-y-1.5 text-sm text-slate-300">
                {openIssues.slice(0, 3).map((row) => (
                  <li key={row.id} className="truncate" title={row.title}>
                    <span className="text-slate-500">{row.status.replace(/_/g, ' ')}</span>
                    <span className="mx-1.5 text-slate-600">·</span>
                    {row.title}
                  </li>
                ))}
              </ul>
            )}
            <Link
              to="/tickets"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-cyan-400 hover:text-cyan-300"
            >
              {openIssues.length > 0 ? `View all issues (${openIssues.length} open)` : 'Report or view issues'}
            </Link>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <Wallet className="h-3.5 w-3.5 text-emerald-500/80" aria-hidden />
              Payments
            </div>
            {lastPayment ? (
              <p className="text-sm text-slate-300">
                Last recorded{' '}
                <span className="text-slate-400">{formatDisplayDate(lastPayment.recordedAt)}</span>
                <span className="mx-1.5 text-slate-600">·</span>
                <span className="font-mono text-slate-200">₵ {formatGhc(Number(lastPayment.amount))}</span>
                {lastPayment.reference ? (
                  <span className="mt-1 block truncate text-xs text-slate-500" title={lastPayment.reference}>
                    Ref: {lastPayment.reference}
                  </span>
                ) : null}
              </p>
            ) : (
              <p className="text-sm text-slate-400">
                No itemized receipts yet. The balance above reflects what your property team has recorded for this lease.
              </p>
            )}
            <Link
              to="/my-tenancy"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-cyan-400 hover:text-cyan-300"
            >
              Lease, receipts & documents
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const role = resolveAppRole(user);
  const [ownerDashboardKey, setOwnerDashboardKey] = useState(0);

  let body: ReactNode;
  if (role === 'REAL_ESTATE_AGENT') {
    body = <AgentDashboardHome />;
  } else if (role === 'TENANT') {
    body = <TenantDashboardHome />;
  } else if (role === 'SUPER_ADMIN' && !user?.impersonation) {
    body = (
      <div className="space-y-4">
        <div className="rounded-xl border border-violet-500/35 bg-violet-500/10 px-4 py-3 text-sm text-violet-100">
          <span className="font-medium text-white">Platform super admin</span>
          <span className="text-violet-200/90">
            {' '}
            — operational tools below mirror owners/managers; platform tools include{' '}
            <span className="font-medium text-white">All users</span>,{' '}
            <span className="font-medium text-white">System health</span>,{' '}
            <span className="font-medium text-white">Feature flags</span>, and{' '}
            <span className="font-medium text-white">Job queues</span> in the sidebar.
          </span>
        </div>
        <OwnerManagerDashboard key={ownerDashboardKey} />
      </div>
    );
  } else {
    body = <OwnerManagerDashboard key={ownerDashboardKey} />;
  }

  return (
    <>
      {body}
      <OwnerOnboardingWizard onFinished={() => setOwnerDashboardKey((k) => k + 1)} />
    </>
  );
}

function OwnerManagerDashboard() {
  const toast = useToast();
  const { user, refreshUser } = useAuth();
  const [createOrgOpen, setCreateOrgOpen] = useState(false);
  const [orgs, setOrgs] = useState<OrganizationSummary[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [properties, setProperties] = useState<PropertySummary[]>([]);
  const [loading, setLoading] = useState(true);

  const loadOrgs = useCallback(async () => {
    try {
      const list = await fetchOrganizations();
      setOrgs(list);
      setSelectedOrgId((prev) =>
        pickDefaultOrganizationId(list, user?.preferences?.primaryOrganizationId, prev),
      );
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Failed to load organizations', 'error');
    }
  }, [toast, user?.preferences?.primaryOrganizationId]);

  const loadProperties = useCallback(async () => {
    if (!selectedOrgId) {
      setProperties([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const list = await fetchProperties({ organizationId: selectedOrgId, limit: 100 });
      setProperties(list);
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Failed to load properties', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast, selectedOrgId]);

  useEffect(() => {
    void loadOrgs();
  }, [loadOrgs]);

  useEffect(() => {
    void loadProperties();
  }, [loadProperties]);

  const totals = useMemo(() => {
    let rooms = 0;
    for (const p of properties) rooms += p._count?.rooms ?? 0;
    return {
      propertyCount: properties.length,
      roomCount: rooms,
    };
  }, [properties]);

  const selectedOrg = useMemo(
    () => orgs.find((o) => o.id === selectedOrgId) ?? null,
    [orgs, selectedOrgId],
  );

  const orgSelectOptions = useMemo(() => orgs.map((o) => ({ value: o.id, label: o.name })), [orgs]);

  const { data: openTicketCount, isPending: openTicketsLoading } = useQuery({
    queryKey: ['dashboard-open-tickets', selectedOrgId],
    queryFn: () => fetchOpenTicketsCountForOrganization(selectedOrgId),
    enabled: Boolean(selectedOrgId),
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Dashboard</h1>
          <p className="mt-1 max-w-xl text-sm text-slate-400">
            Snapshot for the selected organization: property footprint, open maintenance issues, and team size.
          </p>
        </div>
        <div className="flex min-w-[12rem] flex-col gap-1">
          <span id="dashboard-org-label" className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Organization
          </span>
          <Select
            aria-labelledby="dashboard-org-label"
            value={selectedOrgId}
            onChange={(id) => {
              setSelectedOrgId(id);
              void updatePreferences({ primaryOrganizationId: id }).then(() => refreshUser());
            }}
            options={orgSelectOptions}
            emptyLabel="No organizations"
            placeholder="Select organization"
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Properties"
          value={loading ? '—' : totals.propertyCount}
          icon={<Building2 className="h-5 w-5" />}
          tone="cyan"
        />
        <StatCard
          title="Total rooms"
          value={loading ? '—' : totals.roomCount}
          icon={<DoorOpen className="h-5 w-5" />}
          tone="emerald"
        />
        <StatCard
          title="Open issues"
          value={
            !selectedOrgId || openTicketsLoading ? '—' : openTicketCount ?? 0
          }
          icon={<Ticket className="h-5 w-5" />}
          tone="amber"
        />
        <StatCard
          title="Team members"
          value={selectedOrg ? selectedOrg.memberCount : '—'}
          icon={<Users className="h-5 w-5" />}
          tone="violet"
        />
      </div>

      <div>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-semibold text-white">Your buildings</h2>
          <Link
            to="/properties"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-600/80 bg-slate-900/60 px-4 py-2.5 text-xs text-slate-100 transition hover:bg-slate-800/80"
          >
            View all
          </Link>
        </div>

        {orgs.length === 0 ? (
          <Card className="border-slate-800/80 p-6 text-sm text-slate-400">
            <p className="text-slate-300">You are not in any organization yet.</p>
            <p className="mt-2">
              <span className="text-slate-500">Listing properties on Kivah? </span>
              Create an organization to become the property owner, then add properties and rooms. If someone invited
              you, accept their email invite instead.
            </p>
            <Button variant="primary" className="mt-4" type="button" onClick={() => setCreateOrgOpen(true)}>
              Create organization
            </Button>
          </Card>
        ) : loading ? (
          <div className="py-16 text-center text-sm text-slate-500">Loading…</div>
        ) : properties.length === 0 ? (
          <Card className="border-slate-800/80 p-8 text-center text-sm text-slate-400">
            No buildings in this organization yet.{' '}
            <Link to="/properties" className="text-cyan-400 hover:text-cyan-300">
              Add one
            </Link>
            .
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {properties.slice(0, 6).map((p) => (
              <PropertyCard key={p.id} property={p} />
            ))}
          </div>
        )}
      </div>

      <CreateOrganizationModal
        open={createOrgOpen}
        onClose={() => setCreateOrgOpen(false)}
        onCreated={() => {
          void loadOrgs();
          void refreshUser();
        }}
      />
    </div>
  );
}
