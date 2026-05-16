import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { fetchOrganizations } from '../services/organizations';
import { fetchProperties } from '../services/properties';
import { fetchMyTenancies } from '../services/tenancies';
import {
  fetchTicketsGrouped,
  fetchMyTickets,
  patchTicketStatus,
  KANBAN_COLUMNS,
  type TicketKanbanRow,
  type TicketStatus,
} from '../services/tickets';
import { resolveAppRole } from '../lib/nav';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { TicketDetailModal } from '../components/TicketDetailModal';
import { CreateTicketModal } from '../components/CreateTicketModal';
import { formatDisplayDate } from '../lib/format';
import { connectIssuesSocket } from '../lib/issueSocket';
import type { OrganizationSummary, PropertySummary } from '../types';

function priorityClass(p: string) {
  if (p === 'URGENT') return 'text-rose-300 bg-rose-500/15 ring-rose-500/25';
  if (p === 'HIGH') return 'text-amber-200 bg-amber-500/15 ring-amber-500/25';
  if (p === 'MEDIUM') return 'text-slate-200 bg-slate-500/15 ring-slate-500/25';
  return 'text-slate-400 bg-slate-800/40 ring-slate-600/25';
}

function KanbanCard({
  ticket,
  canMove,
  onStatusChange,
  busy,
  onOpen,
}: {
  ticket: TicketKanbanRow;
  canMove: boolean;
  onStatusChange: (id: string, status: TicketStatus) => void;
  busy: boolean;
  onOpen: (id: string) => void;
}) {
  const tenant = ticket.tenancy?.tenant?.fullName;
  const suppressClickAfterDrag = useRef(false);
  const clearSuppressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const armSuppressClickAfterDrag = useCallback(() => {
    suppressClickAfterDrag.current = true;
    if (clearSuppressTimer.current) clearTimeout(clearSuppressTimer.current);
    clearSuppressTimer.current = setTimeout(() => {
      suppressClickAfterDrag.current = false;
      clearSuppressTimer.current = null;
    }, 150);
  }, []);

  useEffect(
    () => () => {
      if (clearSuppressTimer.current) clearTimeout(clearSuppressTimer.current);
    },
    [],
  );

  return (
    <div
      draggable={canMove}
      onDragStart={(e) => {
        if (!canMove) return;
        e.dataTransfer.setData('application/x-ticket-id', ticket.id);
        e.dataTransfer.setData('application/x-from-status', ticket.status);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onDragEnd={() => {
        if (!canMove) return;
        armSuppressClickAfterDrag();
      }}
      role="button"
      tabIndex={0}
      title={canMove ? 'Click to open · drag to another column' : 'Click to open'}
      className={`min-w-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/50 ${
        canMove ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
      }`}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('select')) return;
        if (suppressClickAfterDrag.current) {
          suppressClickAfterDrag.current = false;
          if (clearSuppressTimer.current) {
            clearTimeout(clearSuppressTimer.current);
            clearSuppressTimer.current = null;
          }
          return;
        }
        onOpen(ticket.id);
      }}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).closest('select')) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(ticket.id);
        }
      }}
    >
      <Card className="border-slate-800/90 p-3 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium leading-snug text-white">{ticket.title}</p>
          <span
            className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ring-1 ${priorityClass(ticket.priority)}`}
          >
            {ticket.priority}
          </span>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          Room {ticket.room.roomNumber}
          {tenant ? ` · ${tenant}` : ''}
        </p>
        <p className="mt-1 text-[10px] text-slate-600">{formatDisplayDate(ticket.createdAt)}</p>
        {ticket._count.comments > 0 ? (
          <p className="mt-1 text-[10px] text-cyan-500/80">{ticket._count.comments} comment(s)</p>
        ) : null}
        {canMove ? (
          <select
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200 outline-none ring-cyan-500/20 focus:ring-2"
            value={ticket.status}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            onChange={(e) => onStatusChange(ticket.id, e.target.value as TicketStatus)}
            disabled={busy}
          >
            {KANBAN_COLUMNS.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        ) : null}
      </Card>
    </div>
  );
}

function TenantTicketsView({ onOpenTicket }: { onOpenTicket: (id: string) => void }) {
  const [createOpen, setCreateOpen] = useState(false);

  const { data: tenancies } = useQuery({
    queryKey: ['tenancies-my'],
    queryFn: fetchMyTenancies,
  });

  const tenantRoomOptions = useMemo(() => {
    if (!tenancies) return [];
    return tenancies
      .filter((t) => String(t.status).toUpperCase() === 'ACTIVE' && t.room?.id)
      .map((t) => ({
        id: t.room!.id,
        label: `${t.room!.property?.name ?? 'Property'} · Room ${t.room!.roomNumber}`,
      }));
  }, [tenancies]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['tickets-my'],
    queryFn: fetchMyTickets,
  });

  return (
    <>
      <div className="flex justify-end">
        <Button variant="secondary" type="button" className="text-sm" onClick={() => setCreateOpen(true)}>
          Report maintenance
        </Button>
      </div>

      {isLoading ? (
        <div className="py-16 text-center text-sm text-slate-500">Loading your issues…</div>
      ) : error ? (
        <Card className="border-red-900/40 bg-red-950/20 p-6 text-sm text-red-200">
          {error instanceof Error ? error.message : 'Could not load issues'}
        </Card>
      ) : !data?.length ? (
        <Card className="border-slate-800/80 p-8 text-center text-sm text-slate-400">
          You have no maintenance requests yet.
        </Card>
      ) : (
        <ul className="space-y-3">
          {data.map((t) => (
            <li key={t.id}>
              <div
                role="button"
                tabIndex={0}
                className="cursor-pointer rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/50"
                onClick={() => onOpenTicket(t.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenTicket(t.id);
                  }
                }}
              >
                <Card className="border-slate-800/80 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-white">{t.title}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {t.room.property.name} · Room {t.room.roomNumber}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-600">Opened {formatDisplayDate(t.createdAt)}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-300 ring-1 ring-slate-600/40">
                        {t.status.replace(/_/g, ' ')}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ring-1 ${priorityClass(t.priority)}`}
                      >
                        {t.priority}
                      </span>
                    </div>
                  </div>
                  {t._count.comments > 0 ? (
                    <p className="mt-3 text-xs text-slate-500">{t._count.comments} comment(s) — click to open</p>
                  ) : (
                    <p className="mt-3 text-xs text-slate-600">Click for details</p>
                  )}
                </Card>
              </div>
            </li>
          ))}
        </ul>
      )}

      <CreateTicketModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        propertyId={null}
        roomOptions={tenantRoomOptions}
      />
    </>
  );
}

function ManagerKanban({ onOpenTicket }: { onOpenTicket: (id: string) => void }) {
  const [searchParams] = useSearchParams();
  const queryPropertyId = searchParams.get('property');
  const toast = useToast();
  const qc = useQueryClient();

  const [orgs, setOrgs] = useState<OrganizationSummary[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
  const [movingId, setMovingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TicketStatus | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    const clear = () => setDragOverCol(null);
    window.addEventListener('dragend', clear);
    return () => window.removeEventListener('dragend', clear);
  }, []);

  const loadOrgs = useCallback(async () => {
    const list = await fetchOrganizations();
    setOrgs(list);
    setSelectedOrgId((prev) => {
      if (prev && list.some((o) => o.id === prev)) return prev;
      return list[0]?.id ?? '';
    });
  }, []);

  useEffect(() => {
    void loadOrgs().catch((e) => toast.push(e instanceof Error ? e.message : 'Failed to load organizations', 'error'));
  }, [loadOrgs, toast]);

  const { data: properties = [], isLoading: propsLoading } = useQuery({
    queryKey: ['properties', selectedOrgId],
    queryFn: () => fetchProperties({ organizationId: selectedOrgId, limit: 200 }),
    enabled: Boolean(selectedOrgId),
  });

  useEffect(() => {
    if (!queryPropertyId || !properties.length) return;
    const match = properties.some((p) => p.id === queryPropertyId);
    if (match) setSelectedPropertyId(queryPropertyId);
  }, [queryPropertyId, properties]);

  useEffect(() => {
    if (!selectedOrgId) {
      setSelectedPropertyId('');
      return;
    }
    if (queryPropertyId && properties.some((p) => p.id === queryPropertyId)) return;
    setSelectedPropertyId((prev) => {
      if (prev && properties.some((p) => p.id === prev)) return prev;
      return properties[0]?.id ?? '';
    });
  }, [selectedOrgId, properties, queryPropertyId]);

  const { data: grouped, isLoading: boardLoading, error: boardError } = useQuery({
    queryKey: ['tickets-grouped', selectedPropertyId],
    queryFn: () => fetchTicketsGrouped(selectedPropertyId),
    enabled: Boolean(selectedPropertyId),
  });

  useEffect(() => {
    if (!selectedPropertyId) return;
    const socket = connectIssuesSocket();
    if (!socket) return;

    const join = () => {
      socket.emit('joinPropertyTickets', { propertyId: selectedPropertyId });
    };

    socket.on('connect', join);
    socket.on('ticketBoard:changed', (payload: { propertyId?: string }) => {
      if (payload?.propertyId !== selectedPropertyId) return;
      void qc.invalidateQueries({ queryKey: ['tickets-grouped', selectedPropertyId] });
      void qc.invalidateQueries({ queryKey: ['ticket'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-open-tickets'] });
    });

    if (socket.connected) join();

    return () => {
      socket.emit('leavePropertyTickets', { propertyId: selectedPropertyId });
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [selectedPropertyId, qc]);

  const totalOpen = useMemo(() => {
    if (!grouped) return 0;
    return KANBAN_COLUMNS.reduce((acc, c) => acc + (grouped[c.key]?.length ?? 0), 0);
  }, [grouped]);

  async function onStatusChange(id: string, status: TicketStatus) {
    if (!selectedPropertyId) return;
    setMovingId(id);
    try {
      await patchTicketStatus(id, status);
      await qc.invalidateQueries({ queryKey: ['tickets-grouped', selectedPropertyId] });
      await qc.invalidateQueries({ queryKey: ['ticket', id] });
      void qc.invalidateQueries({ queryKey: ['dashboard-open-tickets'] });
      toast.push('Status updated', 'success');
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Update failed', 'error');
    } finally {
      setMovingId(null);
    }
  }

  return (
    <>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-xs font-medium uppercase tracking-wide text-slate-500">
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
        <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-xs font-medium uppercase tracking-wide text-slate-500">
          Property
          <select
            value={selectedPropertyId}
            onChange={(e) => setSelectedPropertyId(e.target.value)}
            disabled={!selectedOrgId || propsLoading}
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
        <div className="flex items-end pb-0.5">
          <Button
            variant="primary"
            type="button"
            className="whitespace-nowrap"
            disabled={!selectedPropertyId}
            onClick={() => setCreateOpen(true)}
          >
            New issue
          </Button>
        </div>
      </div>

      {!selectedPropertyId ? (
        <Card className="border-slate-800/80 p-8 text-center text-sm text-slate-400">Choose a property to load the board.</Card>
      ) : boardLoading ? (
        <div className="py-16 text-center text-sm text-slate-500">Loading board…</div>
      ) : boardError ? (
        <Card className="border-red-900/40 bg-red-950/20 p-6 text-sm text-red-200">
          {boardError instanceof Error ? boardError.message : 'Could not load board'}
        </Card>
      ) : (
        <>
          <p className="text-xs text-slate-500">
            {totalOpen} issue{totalOpen === 1 ? '' : 's'} · Drag the grip on a card into another column, use the status
            menu, or open a card for details and comments.
          </p>
          <div className="theme-scrollbar-x flex gap-4 overflow-x-auto pb-2 pt-1">
            {KANBAN_COLUMNS.map((col) => (
              <div key={col.key} className="w-72 shrink-0">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <span>{col.label}</span>
                  <span className="rounded-md bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-400">
                    {grouped?.[col.key]?.length ?? 0}
                  </span>
                </div>
                <div
                  className={`flex min-h-[12rem] flex-col gap-2 rounded-xl border bg-slate-950/40 p-2 transition ${
                    dragOverCol === col.key
                      ? 'border-cyan-500/50 ring-2 ring-cyan-500/30'
                      : 'border-slate-800/60'
                  }`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    setDragOverCol(col.key);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverCol(null);
                    const id = e.dataTransfer.getData('application/x-ticket-id');
                    const from = e.dataTransfer.getData('application/x-from-status') as TicketStatus;
                    if (!id || from === col.key) return;
                    void onStatusChange(id, col.key);
                  }}
                >
                  {(grouped?.[col.key] ?? []).map((ticket) => (
                    <KanbanCard
                      key={ticket.id}
                      ticket={ticket}
                      canMove
                      onStatusChange={onStatusChange}
                      busy={movingId === ticket.id}
                      onOpen={onOpenTicket}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <CreateTicketModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        propertyId={selectedPropertyId || null}
      />
    </>
  );
}

export function TicketsPage() {
  const { user } = useAuth();
  const role = resolveAppRole(user);
  const isTenant = role === 'TENANT';
  const [detailId, setDetailId] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const ticketFromUrl = searchParams.get('ticket');

  useEffect(() => {
    if (ticketFromUrl) setDetailId(ticketFromUrl);
  }, [ticketFromUrl]);

  const closeTicketDetail = useCallback(() => {
    setDetailId(null);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('ticket');
        next.delete('property');
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Issues</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          {isTenant
            ? 'Maintenance requests for rooms you lease — open an issue to follow the thread.'
            : 'Kanban by property — open a card for the full thread and comments.'}
        </p>
      </div>

      {isTenant ? <TenantTicketsView onOpenTicket={setDetailId} /> : <ManagerKanban onOpenTicket={setDetailId} />}

      <TicketDetailModal ticketId={detailId} onClose={closeTicketDetail} />
    </div>
  );
}
