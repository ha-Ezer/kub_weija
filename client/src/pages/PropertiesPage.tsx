import { useCallback, useEffect, useMemo, useState } from 'react';
import { LayoutGrid, List, Plus, Search } from 'lucide-react';
import { fetchOrganizations } from '../services/organizations';
import { fetchProperties } from '../services/properties';
import type { OrganizationSummary, PropertySummary } from '../types';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Select } from '../components/ui/Select';
import { PropertyCard } from '../components/PropertyCard';
import { CreatePropertyModal } from '../components/CreatePropertyModal';
import { useAuth } from '../context/AuthContext';
import { canCreateProperty, resolveAppRole } from '../lib/nav';

export function PropertiesPage() {
  const toast = useToast();
  const { user } = useAuth();
  const role = resolveAppRole(user);
  const showCreate = canCreateProperty(role);

  const [orgs, setOrgs] = useState<OrganizationSummary[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [properties, setProperties] = useState<PropertySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(t);
  }, [search]);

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
      const list = await fetchProperties({
        organizationId: selectedOrgId,
        search: debouncedSearch,
        limit: 100,
      });
      setProperties(list);
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Failed to load properties', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast, selectedOrgId, debouncedSearch]);

  useEffect(() => {
    void loadOrgs();
  }, [loadOrgs]);

  useEffect(() => {
    void loadProperties();
  }, [loadProperties]);

  const empty = useMemo(() => !loading && properties.length === 0, [loading, properties.length]);

  const orgSelectOptions = useMemo(() => orgs.map((o) => ({ value: o.id, label: o.name })), [orgs]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Buildings</h1>
          <p className="mt-1 max-w-xl text-sm text-slate-400">
            In Kivah, a <span className="text-slate-300">property</span> is one building or site your organization
            operates (with its own address). <span className="text-slate-300">Rooms</span> are the rentable units inside
            it—open a row to manage rooms, managers, and listings for that place.
          </p>
        </div>
        {showCreate ? (
          <Button variant="primary" className="gap-2" onClick={() => setCreateOpen(true)} disabled={!selectedOrgId}>
            <Plus className="h-4 w-4" />
            Add building
          </Button>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="flex min-w-[12rem] flex-1 flex-col gap-1">
          <span id="properties-org-label" className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Organization
          </span>
          <Select
            aria-labelledby="properties-org-label"
            value={selectedOrgId}
            onChange={setSelectedOrgId}
            options={orgSelectOptions}
            emptyLabel="No organizations"
            placeholder="Select organization"
          />
        </div>
        <div className="relative flex-1 lg:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, address, city…"
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 py-2.5 pl-10 pr-4 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
          />
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/50 p-1">
          <button
            type="button"
            onClick={() => setView('grid')}
            className={`rounded-lg p-2 ${view === 'grid' ? 'bg-slate-800 text-white' : 'text-slate-500 hover:text-slate-300'}`}
            aria-label="Grid view"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setView('list')}
            className={`rounded-lg p-2 ${view === 'list' ? 'bg-slate-800 text-white' : 'text-slate-500 hover:text-slate-300'}`}
            aria-label="List view"
          >
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>

      {orgs.length === 0 ? (
        <Card className="border-slate-800/80 p-6 text-sm text-slate-400">No organizations available.</Card>
      ) : loading ? (
        <div className="py-20 text-center text-sm text-slate-500">Loading…</div>
      ) : empty ? (
        <Card className="border-dashed border-slate-700 py-16 text-center">
          <p className="text-slate-400">
            {debouncedSearch.trim() ? 'No buildings match this search.' : 'No buildings for this organization yet.'}
          </p>
          {showCreate ? (
            <Button variant="primary" className="mt-4" onClick={() => setCreateOpen(true)} disabled={!selectedOrgId}>
              Add your first building
            </Button>
          ) : null}
        </Card>
      ) : view === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {properties.map((p) => (
            <PropertyCard key={p.id} property={p} variant="grid" />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {properties.map((p) => (
            <PropertyCard key={p.id} property={p} variant="list" />
          ))}
        </div>
      )}

      <CreatePropertyModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        organizationId={selectedOrgId || null}
        onCreated={() => void loadProperties()}
      />
    </div>
  );
}
