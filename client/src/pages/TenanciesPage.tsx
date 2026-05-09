import { useCallback, useEffect, useMemo, useState } from 'react';
import type { OrganizationSummary, PropertySummary, Room, RoomStats, StatFilter } from '../types';
import { computeRoomStats, deleteRoom, fetchRooms } from '../services/rooms';
import { fetchOrganizations } from '../services/organizations';
import { fetchProperties } from '../services/properties';
import { downloadWithAuth } from '../lib/api';
import { formatDisplayDate, formatGhc, sortRoomsByNumber } from '../lib/format';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { RoomFormModal } from '../components/RoomFormModal';
import { Modal } from '../components/ui/Modal';

function statusTone(status: string): string {
  const s = status.toLowerCase();
  if (s === 'vacant') return 'bg-slate-600/40 text-slate-300 ring-slate-500/25';
  if (s === 'safe') return 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/25';
  if (s === 'attention') return 'bg-amber-500/15 text-amber-200 ring-amber-500/25';
  if (s === 'warning') return 'bg-orange-500/15 text-orange-200 ring-orange-500/25';
  if (s === 'critical') return 'bg-rose-500/15 text-rose-200 ring-rose-500/25';
  return 'bg-slate-600/40 text-slate-300 ring-slate-500/25';
}

export function TenanciesPage() {
  const toast = useToast();
  const [orgs, setOrgs] = useState<OrganizationSummary[]>([]);
  const [properties, setProperties] = useState<PropertySummary[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('');

  const [stats, setStats] = useState<RoomStats | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [metaLoading, setMetaLoading] = useState(true);
  const [filter, setFilter] = useState<StatFilter>('all');
  const [q, setQ] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editRoom, setEditRoom] = useState<Room | null>(null);
  const [detail, setDetail] = useState<Room | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Room | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadMeta = useCallback(async () => {
    setMetaLoading(true);
    try {
      const list = await fetchOrganizations();
      setOrgs(list);
      setSelectedOrgId((prev) => {
        if (prev && list.some((o) => o.id === prev)) return prev;
        return list[0]?.id ?? '';
      });
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Failed to load organizations', 'error');
    } finally {
      setMetaLoading(false);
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
    [toast]
  );

  const loadRooms = useCallback(async () => {
    if (!selectedPropertyId) {
      setRooms([]);
      setStats(computeRoomStats([]));
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const r = await fetchRooms(selectedPropertyId);
      const sorted = sortRoomsByNumber(r);
      setRooms(sorted);
      setStats(computeRoomStats(sorted));
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Failed to load rooms', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast, selectedPropertyId]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    void loadProperties(selectedOrgId);
  }, [loadProperties, selectedOrgId]);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  const filtered = useMemo(() => {
    let list = rooms;
    const qq = q.trim().toLowerCase();
    if (qq) {
      list = list.filter(
        (r) =>
          (r.room_no || '').toLowerCase().includes(qq) || (r.tenant_name || '').toLowerCase().includes(qq)
      );
    }
    if (filter === 'all') return list;
    if (filter === 'balance') return list.filter((r) => parseFloat(String(r.rent_balance ?? 0)) > 0);
    return list.filter((r) => r.status.toLowerCase() === filter);
  }, [rooms, q, filter]);

  const kpi = (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {(
        [
          ['all', 'All rooms', stats?.totalRooms ?? '—', 'from-slate-500/20 to-slate-600/10'],
          ['safe', 'Safe', stats?.safe ?? '—', 'from-emerald-500/25 to-emerald-600/10'],
          ['attention', 'Attention', stats?.attention ?? '—', 'from-amber-500/25 to-amber-600/10'],
          ['warning', 'Warning', stats?.warning ?? '—', 'from-orange-500/25 to-orange-600/10'],
          ['critical', 'Critical', stats?.critical ?? '—', 'from-rose-500/25 to-rose-600/10'],
          ['balance', 'Balance due', stats ? formatGhc(stats.totalBalance) : '—', 'from-cyan-500/20 to-indigo-500/15'],
        ] as const
      ).map(([key, label, val, grad]) => (
        <button
          key={key}
          type="button"
          onClick={() => setFilter(key)}
          className={`rounded-2xl border p-4 text-left transition ring-1 ring-transparent ${
            filter === key
              ? 'border-cyan-500/50 bg-gradient-to-br ' + grad + ' ring-cyan-400/30'
              : 'border-slate-800/80 bg-slate-900/50 hover:border-slate-700'
          }`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-white">{val}</div>
        </button>
      ))}
    </div>
  );

  const selectors = (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
      <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-xs font-medium uppercase tracking-wide text-slate-500">
        Organization
        <select
          value={selectedOrgId}
          onChange={(e) => {
            setSelectedOrgId(e.target.value);
            setSelectedPropertyId('');
          }}
          disabled={metaLoading || orgs.length === 0}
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
      <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-xs font-medium uppercase tracking-wide text-slate-500">
        Property
        <select
          value={selectedPropertyId}
          onChange={(e) => setSelectedPropertyId(e.target.value)}
          disabled={!selectedOrgId || properties.length === 0}
          className="rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm font-normal text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
        >
          {properties.length === 0 ? <option value="">No properties</option> : null}
          {properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Rooms &amp; tenancies</h1>
          <p className="mt-1 max-w-xl text-sm text-slate-400">
            Pick an organization and property, then manage rooms. Balances and lease urgency reflect active tenancies from
            the API.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={!selectedPropertyId}
            onClick={async () => {
              try {
                await downloadWithAuth(
                  `/rooms/export?propertyId=${encodeURIComponent(selectedPropertyId)}`,
                  'rooms_export.csv'
                );
                toast.push('CSV downloaded', 'success');
              } catch (e) {
                toast.push(e instanceof Error ? e.message : 'Export failed', 'error');
              }
            }}
          >
            Export CSV
          </Button>
          <Button
            variant="primary"
            disabled={!selectedPropertyId}
            onClick={() => {
              setEditRoom(null);
              setFormOpen(true);
            }}
          >
            + Add room
          </Button>
        </div>
      </div>

      {selectors}

      {orgs.length === 0 && !metaLoading ? (
        <Card>
          <p className="text-sm text-slate-400">
            You are not a member of any organization yet. Create one via the API or ask an administrator to invite you.
          </p>
        </Card>
      ) : null}

      {selectedOrgId && properties.length === 0 && !metaLoading ? (
        <Card>
          <p className="text-sm text-slate-400">No properties in this organization. Add a property from the API to continue.</p>
        </Card>
      ) : null}

      {kpi}

      <Card>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search room or tenant…"
            className="w-full max-w-md rounded-xl border border-slate-700/80 bg-slate-950/80 px-4 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2 sm:w-72"
          />
          <div className="text-xs text-slate-500">
            Showing <span className="font-mono text-slate-300">{filtered.length}</span> of{' '}
            <span className="font-mono text-slate-300">{rooms.length}</span>
          </div>
        </div>

        {!selectedPropertyId ? (
          <div className="py-16 text-center text-sm text-slate-500">Select a property to load rooms.</div>
        ) : loading ? (
          <div className="py-20 text-center text-sm text-slate-500">Loading…</div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700 py-16 text-center">
            <p className="text-slate-400">No rows match this view.</p>
            <Button
              variant="primary"
              className="mt-4"
              disabled={!selectedPropertyId}
              onClick={() => {
                setEditRoom(null);
                setFormOpen(true);
              }}
            >
              Add your first room
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-800/80">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-950/90 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Room</th>
                  <th className="px-4 py-3">Tenant</th>
                  <th className="px-4 py-3">Ends</th>
                  <th className="px-4 py-3">Days</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3 text-right"> </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filtered.map((r) => (
                  <tr
                    key={r.id}
                    className="cursor-pointer bg-slate-950/20 hover:bg-slate-800/40"
                    onClick={() => setDetail(r)}
                  >
                    <td className="px-4 py-3 font-medium text-white">{r.room_no}</td>
                    <td className="px-4 py-3 text-slate-300">{r.tenant_name || '—'}</td>
                    <td className="px-4 py-3 text-slate-400">{formatDisplayDate(r.end_date)}</td>
                    <td className="px-4 py-3 font-mono text-slate-400">{r.daysRemaining ?? '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${statusTone(r.status)}`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-200">{formatGhc(r.rent_balance)}</td>
                    <td className="px-4 py-3 text-slate-400">{r.tel_number || '—'}</td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="danger"
                        className="py-1.5 text-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(r);
                        }}
                      >
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <RoomFormModal
        open={formOpen}
        propertyId={selectedPropertyId || null}
        initial={editRoom}
        onClose={() => {
          setFormOpen(false);
          setEditRoom(null);
        }}
        onSaved={() => {
          toast.push('Saved', 'success');
          void loadRooms();
        }}
      />

      <Modal
        open={!!detail}
        title="Room detail"
        onClose={() => setDetail(null)}
        wide
        footer={
          <>
            <Button variant="ghost" onClick={() => setDetail(null)}>
              Close
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                if (!detail) return;
                setEditRoom(detail);
                setFormOpen(true);
                setDetail(null);
              }}
            >
              Edit
            </Button>
          </>
        }
      >
        {detail ? (
          <dl className="grid gap-3 sm:grid-cols-2">
            {[
              ['Room', detail.room_no],
              ['Tenant', detail.tenant_name || '—'],
              ['Start', formatDisplayDate(detail.start_date)],
              ['End', formatDisplayDate(detail.end_date)],
              ['Days left', detail.daysRemaining ?? '—'],
              ['Status', detail.status],
              ['Monthly rent', formatGhc(detail.monthlyRent ?? 0)],
              ['Due', formatGhc(detail.total_due)],
              ['Paid', formatGhc(detail.total_paid)],
              ['Balance', formatGhc(detail.rent_balance)],
              ['Phone', detail.tel_number || '—'],
              ['Email', detail.email || '—'],
            ].map(([k, v]) => (
              <div key={String(k)} className="rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2">
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{k}</dt>
                <dd className="mt-1 break-all text-sm text-slate-200">{v}</dd>
              </div>
            ))}
            <div className="sm:col-span-2 rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Description</dt>
              <dd className="mt-1 whitespace-pre-wrap text-sm text-slate-300">{detail.notes || '—'}</dd>
            </div>
          </dl>
        ) : null}
      </Modal>

      <Modal
        open={!!deleteTarget}
        title="Delete room?"
        onClose={() => !deleting && setDeleteTarget(null)}
        footer={
          <>
            <Button variant="ghost" disabled={deleting} onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={deleting}
              onClick={async () => {
                if (!deleteTarget) return;
                setDeleting(true);
                try {
                  await deleteRoom(deleteTarget.id);
                  toast.push('Deleted', 'success');
                  setDeleteTarget(null);
                  void loadRooms();
                } catch (e) {
                  toast.push(e instanceof Error ? e.message : 'Delete failed', 'error');
                } finally {
                  setDeleting(false);
                }
              }}
            >
              {deleting ? 'Deleting…' : 'Delete'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-400">
          Remove room <span className="font-semibold text-white">{deleteTarget?.room_no}</span> from this property. Active
          tenancies block deletion on the server.
        </p>
      </Modal>
    </div>
  );
}
