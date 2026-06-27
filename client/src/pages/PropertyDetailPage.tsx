import { useParams, Link } from 'react-router-dom';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Settings, Plus, DoorOpen, Users, Ticket, UserCog, Copy } from 'lucide-react';
import { fetchProperty, fetchPropertyManagers } from '../services/properties';
import type { PropertyDetail } from '../types';
import type { PropertyManagerRow } from '../services/properties';
import { fetchRooms } from '../services/rooms';
import type { Room } from '../types';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { StatCard } from '../components/StatCard';
import { formatDisplayDate, formatGhc } from '../lib/format';
import { RoomFormModal } from '../components/RoomFormModal';
import { CreateTicketModal } from '../components/CreateTicketModal';
import { InviteTenantModal } from '../components/InviteTenantModal';
import { fetchTenanciesList, type TenancyListRow } from '../services/tenancies';
import { fetchOrganizations } from '../services/organizations';

type Tab = 'rooms' | 'tenants' | 'tickets' | 'managers';

function statusPill(status: string): string {
  const s = status.toLowerCase();
  if (s === 'vacant') return 'bg-slate-600/40 text-slate-200 ring-slate-500/30';
  if (s === 'safe') return 'bg-emerald-500/15 text-emerald-200 ring-emerald-500/25';
  if (s === 'attention') return 'bg-amber-500/15 text-amber-200 ring-amber-500/25';
  if (s === 'warning') return 'bg-orange-500/15 text-orange-200 ring-orange-500/25';
  if (s === 'critical') return 'bg-rose-500/15 text-rose-200 ring-rose-500/25';
  return 'bg-slate-600/40 text-slate-300 ring-slate-500/25';
}

function tenancyStatusBadge(status: string, label?: string) {
  const s = status.toUpperCase();
  const show = label ?? status;
  if (s === 'ACTIVE') return { text: show, cls: 'bg-emerald-500/15 text-emerald-200 ring-emerald-500/25' };
  if (s === 'TERMINATED') return { text: show, cls: 'bg-slate-600/40 text-slate-200 ring-slate-500/30' };
  return { text: show, cls: 'bg-slate-600/40 text-slate-300 ring-slate-500/25' };
}

export function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const { user } = useAuth();
  const platformScope = Boolean(user?.canManagePlatform ?? user?.isSuperAdmin);
  const [property, setProperty] = useState<PropertyDetail | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [managers, setManagers] = useState<PropertyManagerRow[]>([]);
  const [tab, setTab] = useState<Tab>('rooms');
  const [loading, setLoading] = useState(true);
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [editRoom, setEditRoom] = useState<Room | null>(null);
  const [duplicateSource, setDuplicateSource] = useState<Room | null>(null);
  const [ticketModalOpen, setTicketModalOpen] = useState(false);
  const [tenancyRows, setTenancyRows] = useState<TenancyListRow[]>([]);
  const [tenanciesLoading, setTenanciesLoading] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [orgRole, setOrgRole] = useState('');

  const openAddRoom = () => {
    setEditRoom(null);
    setDuplicateSource(null);
    setRoomModalOpen(true);
  };

  const openEditRoom = (r: Room) => {
    setEditRoom(r);
    setDuplicateSource(null);
    setRoomModalOpen(true);
  };

  const openDuplicateRoom = (r: Room) => {
    setEditRoom(null);
    setDuplicateSource(r);
    setRoomModalOpen(true);
  };

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [p, rRaw, mgrs] = await Promise.all([
        fetchProperty(id),
        fetchRooms(id),
        fetchPropertyManagers(id).catch(() => [] as PropertyManagerRow[]),
      ]);
      setProperty(p);
      setRooms(rRaw);
      setManagers(mgrs);
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Failed to load property', 'error');
      setProperty(null);
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadTenancies = useCallback(async () => {
    if (!property?.id) return;
    setTenanciesLoading(true);
    try {
      const res = await fetchTenanciesList(property.id, { limit: 100 });
      setTenancyRows(res.tenancies);
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Failed to load leases', 'error');
      setTenancyRows([]);
    } finally {
      setTenanciesLoading(false);
    }
  }, [property?.id, toast]);

  useEffect(() => {
    if (!property?.organizationId) return;
    void fetchOrganizations()
      .then((orgs) => {
        setOrgRole(orgs.find((o) => o.id === property.organizationId)?.role ?? '');
      })
      .catch(() => setOrgRole(''));
  }, [property?.organizationId]);

  useEffect(() => {
    if (tab === 'tenants' && property?.id) void loadTenancies();
  }, [tab, property?.id, loadTenancies]);

  const canInviteTenant =
    platformScope || orgRole === 'PROPERTY_OWNER' || orgRole === 'PROPERTY_MANAGER';

  const scopedLinks = useMemo(() => {
    if (!property) return { tenants: '/tenants', ledger: '/rooms' };
    const org = property.organizationId;
    const q = `org=${encodeURIComponent(org)}&property=${encodeURIComponent(property.id)}`;
    return { tenants: `/tenants?${q}`, ledger: `/rooms?${q}` };
  }, [property]);

  if (loading) {
    return <div className="py-24 text-center text-sm text-slate-500">Loading property…</div>;
  }

  if (!property) {
    return (
      <Card className="border-slate-800/80 p-8 text-center text-slate-400">
        Property not found.{' '}
        <Link to="/properties" className="text-cyan-400 hover:text-cyan-300">
          Back to list
        </Link>
      </Card>
    );
  }

  const stats = property.stats;
  const currency = property.organization?.currency ?? 'GHS';

  const tabs: { id: Tab; label: string }[] = [
    { id: 'rooms', label: 'Rooms' },
    { id: 'tenants', label: 'Tenants' },
    { id: 'tickets', label: 'Issues' },
    { id: 'managers', label: 'Managers' },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            to="/properties"
            className="mb-2 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Buildings
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">{property.name}</h1>
          <p className="mt-1 text-sm text-slate-400">
            {[property.address, property.district, property.city].filter(Boolean).join(', ') || '—'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" className="gap-2" type="button" disabled title="Property settings — coming soon">
            <Settings className="h-4 w-4" />
            Settings
          </Button>
          <Button variant="secondary" className="gap-2" type="button" onClick={() => setTicketModalOpen(true)}>
            <Ticket className="h-4 w-4" />
            New ticket
          </Button>
          <Button
            variant="primary"
            className="gap-2"
            type="button"
            onClick={openAddRoom}
          >
            <Plus className="h-4 w-4" />
            Add room
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total rooms" value={stats.totalRooms} icon={<DoorOpen className="h-5 w-5" />} tone="cyan" />
        <StatCard title="Occupied" value={stats.occupiedRooms} icon={<Users className="h-5 w-5" />} tone="emerald" />
        <StatCard title="Vacant" value={stats.vacantRooms} icon={<DoorOpen className="h-5 w-5" />} tone="amber" />
        <StatCard
          title="Occupancy"
          value={`${stats.occupancyRate}%`}
          icon={<Users className="h-5 w-5" />}
          tone="violet"
        />
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-800/80 pb-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
              tab === t.id
                ? 'bg-cyan-500/15 text-cyan-200 ring-1 ring-cyan-500/25'
                : 'text-slate-500 hover:bg-slate-800/60 hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'rooms' ? (
        rooms.length === 0 ? (
          <Card className="border-slate-800/80 p-8 text-center text-sm text-slate-500">No rooms yet.</Card>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-800/80">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-950/90 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Room</th>
                  <th className="px-4 py-3">Tenant</th>
                  <th className="px-4 py-3">Ends</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Rent/mo</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3 text-right"> </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {rooms.map((r) => (
                  <tr
                    key={r.id}
                    className="cursor-pointer bg-slate-950/20 hover:bg-slate-800/40"
                    onClick={() => openEditRoom(r)}
                  >
                    <td className="px-4 py-3 font-medium text-white">{r.room_no}</td>
                    <td className="px-4 py-3 text-slate-300">{r.tenant_name || '—'}</td>
                    <td className="px-4 py-3 text-slate-400">{formatDisplayDate(r.end_date)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${statusPill(r.status)}`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-200">
                      {currency} {formatGhc(r.monthlyRent ?? 0)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-200">{formatGhc(r.rent_balance)}</td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="ghost"
                        className="gap-1 py-1.5 text-xs"
                        title="Duplicate room"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDuplicateRoom(r);
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Duplicate
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {tab === 'tenants' ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-400">
              Leases for this building. Record payments and manage documents in the{' '}
              <Link to={scopedLinks.ledger} className="font-medium text-cyan-400 hover:text-cyan-300">
                room ledger
              </Link>
              .
            </p>
            <div className="flex flex-wrap gap-2">
              <Link to={scopedLinks.tenants}>
                <Button variant="ghost" type="button" className="text-xs">
                  Full tenant directory
                </Button>
              </Link>
              <Link to={scopedLinks.ledger}>
                <Button variant="secondary" type="button" className="text-xs">
                  Room ledger
                </Button>
              </Link>
              <Button
                variant="primary"
                type="button"
                className="text-xs"
                disabled={!canInviteTenant}
                onClick={() => setInviteOpen(true)}
              >
                Invite tenant
              </Button>
            </div>
          </div>

          {tenanciesLoading ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading leases…</div>
          ) : tenancyRows.length === 0 ? (
            <Card className="border-slate-800/80 p-8 text-center text-sm text-slate-400">
              <p>No leases for this building yet.</p>
              {canInviteTenant ? (
                <Button variant="primary" className="mt-4" type="button" onClick={() => setInviteOpen(true)}>
                  Invite first tenant
                </Button>
              ) : null}
            </Card>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800/80">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-950/90 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Room</th>
                    <th className="px-4 py-3">Tenant</th>
                    <th className="px-4 py-3">Start</th>
                    <th className="px-4 py-3">End</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Balance</th>
                    <th className="px-4 py-3 text-right"> </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {tenancyRows.map((t) => {
                    const b = t.balance ?? Number(t.totalDue) - Number(t.totalPaid);
                    const st = tenancyStatusBadge(t.status, t.statusLabel);
                    const name = t.tenant?.fullName?.trim() || t.tenant?.email || '—';
                    const roomId = t.room?.id;
                    const ledgerRowHref = roomId
                      ? `${scopedLinks.ledger}&room=${encodeURIComponent(roomId)}`
                      : scopedLinks.ledger;
                    return (
                      <tr key={t.id} className="bg-slate-950/20 hover:bg-slate-800/40">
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
                          <Link to={ledgerRowHref}>
                            <Button variant="ghost" type="button" className="py-1.5 text-xs">
                              Open in ledger
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {tab === 'tickets' ? (
        <Card className="flex flex-col items-center gap-3 border-slate-800/80 p-8 text-center text-sm text-slate-400">
          <Ticket className="h-8 w-8 text-slate-600" />
          <p>
            Open the property-scoped{' '}
            <Link to={`/tickets?property=${property.id}`} className="font-medium text-cyan-400 hover:text-cyan-300">
              maintenance board
            </Link>{' '}
            to move issues across columns.
          </p>
        </Card>
      ) : null}

      {tab === 'managers' ? (
        managers.length === 0 ? (
          <Card className="border-slate-800/80 p-8 text-center text-sm text-slate-500">No assigned property managers.</Card>
        ) : (
          <ul className="divide-y divide-slate-800/80 rounded-xl border border-slate-800/80 bg-slate-950/30">
            {managers.map((m) => (
              <li key={m.id} className="flex items-center justify-between px-4 py-3 text-sm">
                <div>
                  <div className="font-medium text-white">{m.user?.fullName || m.user?.email || m.userId}</div>
                  <div className="text-xs text-slate-500">{m.user?.email}</div>
                </div>
                <UserCog className="h-4 w-4 text-slate-600" />
              </li>
            ))}
          </ul>
        )
      ) : null}

      <p className="text-xs text-slate-600">
        Tip: bulk actions and exports live on the{' '}
        <Link to="/rooms" className="text-cyan-500/80 hover:text-cyan-400">
          Room ledger
        </Link>{' '}
        page.
      </p>

      <RoomFormModal
        open={roomModalOpen}
        propertyId={property.id}
        organizationCurrency={currency}
        initial={editRoom}
        duplicateSource={duplicateSource}
        existingRoomNumbers={rooms.map((r) => r.room_no)}
        onClose={() => {
          setRoomModalOpen(false);
          setEditRoom(null);
          setDuplicateSource(null);
        }}
        onSaved={() => {
          toast.push('Saved', 'success');
          void load();
        }}
      />

      <CreateTicketModal
        open={ticketModalOpen}
        onClose={() => setTicketModalOpen(false)}
        propertyId={property.id}
        onCreated={() => void load()}
      />

      <InviteTenantModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        propertyId={property.id}
        onInvited={() => {
          void loadTenancies();
          void load();
        }}
      />
    </div>
  );
}
