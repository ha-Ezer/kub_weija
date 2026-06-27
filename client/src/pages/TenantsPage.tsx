import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { OrganizationSummary, PropertySummary } from '../types';
import { fetchOrganizations } from '../services/organizations';
import { fetchProperties } from '../services/properties';
import { fetchTenanciesList, type TenancyListRow } from '../services/tenancies';
import { formatDisplayDate, formatGhc } from '../lib/format';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { InviteTenantModal } from '../components/InviteTenantModal';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { verifyUser } from '../services/users';

function statusBadge(status: string, label?: string) {
  const s = status.toUpperCase();
  const show = label ?? status;
  if (s === 'ACTIVE') return { text: show, cls: 'bg-emerald-500/15 text-emerald-200 ring-emerald-500/25' };
  if (s === 'TERMINATED') return { text: show, cls: 'bg-slate-600/40 text-slate-200 ring-slate-500/30' };
  return { text: show, cls: 'bg-slate-600/40 text-slate-300 ring-slate-500/25' };
}

export function TenantsPage() {
  const toast = useToast();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const orgFromUrl = searchParams.get('org');
  const propertyFromUrl = searchParams.get('property');
  const platformScope = Boolean(user?.canManagePlatform ?? user?.isSuperAdmin);
  const [orgs, setOrgs] = useState<OrganizationSummary[]>([]);
  const [properties, setProperties] = useState<PropertySummary[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
  const [rows, setRows] = useState<TenancyListRow[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [verifyingTenantId, setVerifyingTenantId] = useState<string | null>(null);

  const loadMeta = useCallback(async () => {
    try {
      const list = await fetchOrganizations();
      setOrgs(list);
      setSelectedOrgId((prev) => {
        if (prev && list.some((o) => o.id === prev)) return prev;
        return list[0]?.id ?? '';
      });
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Failed to load organizations', 'error');
    }
  }, [toast]);

  const loadProperties = useCallback(
    async (organizationId: string) => {
      if (!organizationId) {
        setProperties([]);
        setSelectedPropertyId('');
        return;
      }
      try {
        const list = await fetchProperties({ organizationId });
        setProperties(list);
        setSelectedPropertyId((prev) => {
          if (prev && list.some((p) => p.id === prev)) return prev;
          return list[0]?.id ?? '';
        });
      } catch (e) {
        toast.push(e instanceof Error ? e.message : 'Failed to load properties', 'error');
      }
    },
    [toast],
  );

  const loadTenancies = useCallback(async () => {
    if (!selectedPropertyId) {
      setRows([]);
      return;
    }
    setListLoading(true);
    try {
      const res = await fetchTenanciesList(selectedPropertyId, { limit: 100 });
      setRows(res.tenancies);
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Failed to load tenancies', 'error');
      setRows([]);
    } finally {
      setListLoading(false);
    }
  }, [toast, selectedPropertyId]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    if (!orgs.length || !orgFromUrl) return;
    if (orgs.some((o) => o.id === orgFromUrl)) {
      setSelectedOrgId(orgFromUrl);
    }
  }, [orgs, orgFromUrl]);

  useEffect(() => {
    void loadProperties(selectedOrgId);
  }, [loadProperties, selectedOrgId]);

  useEffect(() => {
    if (!properties.length || !propertyFromUrl) return;
    if (properties.some((p) => p.id === propertyFromUrl)) {
      setSelectedPropertyId(propertyFromUrl);
    }
  }, [properties, propertyFromUrl]);

  useEffect(() => {
    void loadTenancies();
  }, [loadTenancies]);

  const ledgerHref = useMemo(() => {
    if (!selectedOrgId || !selectedPropertyId) return '/rooms';
    return `/rooms?org=${encodeURIComponent(selectedOrgId)}&property=${encodeURIComponent(selectedPropertyId)}`;
  }, [selectedOrgId, selectedPropertyId]);

  const selectedOrgRole = useMemo(
    () => orgs.find((o) => o.id === selectedOrgId)?.role ?? '',
    [orgs, selectedOrgId],
  );

  const canInviteTenant =
    platformScope ||
    selectedOrgRole === 'PROPERTY_OWNER' ||
    selectedOrgRole === 'PROPERTY_MANAGER';

  const onVerifyTenant = useCallback(
    async (tenantUserId: string) => {
      setVerifyingTenantId(tenantUserId);
      try {
        await verifyUser(tenantUserId);
        toast.push('Tenant account marked verified', 'success');
        await loadTenancies();
      } catch (e) {
        toast.push(e instanceof Error ? e.message : 'Could not verify account', 'error');
      } finally {
        setVerifyingTenantId(null);
      }
    },
    [loadTenancies, toast],
  );

  useEffect(() => {
    setInviteOpen(false);
  }, [selectedOrgId, selectedPropertyId]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Tenants & leases</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Active and past leases for a property. Open the room ledger to record payments, upload documents, or renew and
          end leases.
        </p>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-xs font-medium uppercase tracking-wide text-slate-500">
          Organization
          <select
            value={selectedOrgId}
            onChange={(e) => setSelectedOrgId(e.target.value)}
            className="rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm font-normal text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
          >
            {orgs.length === 0 ? (
              <option value="">{platformScope ? 'No organizations in system' : 'No organizations'}</option>
            ) : null}
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-xs font-medium uppercase tracking-wide text-slate-500">
          Property
          <select
            value={selectedPropertyId}
            onChange={(e) => setSelectedPropertyId(e.target.value)}
            disabled={!selectedOrgId || properties.length === 0}
            className="rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm font-normal text-slate-100 outline-none ring-cyan-500/30 focus:ring-2 disabled:opacity-50"
          >
            {!selectedOrgId || properties.length === 0 ? <option value="">Select organization first</option> : null}
            {properties.map((p: PropertySummary) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-end gap-2 pb-0.5">
          <Link to={ledgerHref}>
            <Button variant="secondary" type="button" className="whitespace-nowrap" disabled={!selectedPropertyId}>
              Room ledger
            </Button>
          </Link>
          <Button
            variant="secondary"
            type="button"
            className="whitespace-nowrap"
            disabled={!selectedPropertyId || !canInviteTenant}
            onClick={() => setInviteOpen(true)}
          >
            Invite tenant
          </Button>
        </div>
      </div>

      {orgs.length === 0 ? (
        <Card>
          <p className="text-sm text-slate-400">
            {platformScope
              ? 'There are no organizations in the database yet, or you may need to refresh after seeding.'
              : 'You are not a member of any organization yet.'}
          </p>
        </Card>
      ) : null}

      {!selectedPropertyId ? (
        <Card>
          <p className="text-sm text-slate-400">Choose a property to see leases.</p>
        </Card>
      ) : listLoading ? (
        <div className="py-16 text-center text-sm text-slate-500">Loading leases…</div>
      ) : rows.length === 0 ? (
        <Card>
          <p className="text-sm text-slate-400">No tenancy rows for this property yet.</p>
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="theme-scrollbar-x overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-950/90 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Room</th>
                  <th className="px-4 py-3">Tenant</th>
                  <th className="px-4 py-3">Start</th>
                  <th className="px-4 py-3">End</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3 text-right">Account</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {rows.map((t) => {
                  const b = t.balance ?? Number(t.totalDue) - Number(t.totalPaid);
                  const st = statusBadge(t.status, t.statusLabel);
                  const name = t.tenant?.fullName?.trim() || t.tenant?.email || '—';
                  return (
                    <tr key={t.id} className="bg-slate-950/20">
                      <td className="px-4 py-3 font-medium text-white">{t.room?.roomNumber ?? '—'}</td>
                      <td className="px-4 py-3 text-slate-300">{name}</td>
                      <td className="px-4 py-3 text-slate-400">{formatDisplayDate(t.startDate)}</td>
                      <td className="px-4 py-3 text-slate-400">{formatDisplayDate(t.endDate)}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${st.cls}`}>
                          {st.text}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-200">{formatGhc(b)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:justify-end sm:gap-2">
                          {t.tenant?.isVerified ? (
                            <span className="text-xs font-medium text-emerald-400/90">Verified</span>
                          ) : (
                            <span className="text-xs text-slate-500">Unverified</span>
                          )}
                          {canInviteTenant && t.tenantId && !t.tenant?.isVerified ? (
                            <Button
                              variant="secondary"
                              type="button"
                              className="text-[10px]"
                              disabled={verifyingTenantId === t.tenantId}
                              onClick={() => void onVerifyTenant(t.tenantId)}
                            >
                              {verifyingTenantId === t.tenantId ? '…' : 'Verify'}
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <InviteTenantModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        propertyId={selectedPropertyId}
        onInvited={() => void loadTenancies()}
      />
    </div>
  );
}
