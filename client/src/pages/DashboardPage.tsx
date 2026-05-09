import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, DoorOpen, TrendingUp, Ticket } from 'lucide-react';
import { fetchOrganizations } from '../services/organizations';
import { fetchProperties } from '../services/properties';
import type { OrganizationSummary, PropertySummary } from '../types';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/ui/Card';
import { StatCard } from '../components/StatCard';
import { PropertyCard } from '../components/PropertyCard';

export function DashboardPage() {
  const toast = useToast();
  const [orgs, setOrgs] = useState<OrganizationSummary[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [properties, setProperties] = useState<PropertySummary[]>([]);
  const [loading, setLoading] = useState(true);

  const loadOrgs = useCallback(async () => {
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

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Dashboard</h1>
          <p className="mt-1 max-w-xl text-sm text-slate-400">
            Overview of properties and rooms. Open tickets and vacancies ship in later work units.
          </p>
        </div>
        <label className="flex min-w-[12rem] flex-col gap-1 text-xs font-medium uppercase tracking-wide text-slate-500">
          Organization
          <select
            value={selectedOrgId}
            onChange={(e) => setSelectedOrgId(e.target.value)}
            className="rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm font-normal text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
          >
            {orgs.length === 0 ? <option value="">No organizations</option> : null}
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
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
          title="Open tickets"
          value="—"
          icon={<Ticket className="h-5 w-5" />}
          tone="amber"
        />
        <StatCard
          title="Collection"
          value={<span className="text-lg text-slate-400">Tickets API next</span>}
          icon={<TrendingUp className="h-5 w-5" />}
          tone="violet"
        />
      </div>

      <div>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-semibold text-white">Your properties</h2>
          <Link
            to="/properties"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-600/80 bg-slate-900/60 px-4 py-2.5 text-xs text-slate-100 transition hover:bg-slate-800/80"
          >
            View all
          </Link>
        </div>

        {orgs.length === 0 ? (
          <Card className="border-slate-800/80 p-6 text-sm text-slate-400">
            No organization membership yet. Ask an admin to invite you, or use a seeded demo account.
          </Card>
        ) : loading ? (
          <div className="py-16 text-center text-sm text-slate-500">Loading…</div>
        ) : properties.length === 0 ? (
          <Card className="border-slate-800/80 p-8 text-center text-sm text-slate-400">
            No properties in this organization.{' '}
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
    </div>
  );
}
