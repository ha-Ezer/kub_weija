import { apiJson } from '../lib/api';

export type TicketStatus = 'NEW' | 'IN_PROGRESS' | 'BLOCKED' | 'IN_REVIEW' | 'DONE';

export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type TicketKanbanRow = {
  id: string;
  title: string;
  description: string | null;
  status: TicketStatus;
  priority: TicketPriority;
  roomId: string;
  createdAt: string;
  room: { roomNumber: string };
  createdBy: { id: string; fullName: string | null };
  tenancy: { tenant: { fullName: string | null } | null } | null;
  _count: { comments: number };
};

export type GroupedTickets = Record<TicketStatus, TicketKanbanRow[]>;

export async function fetchTicketsGrouped(propertyId: string): Promise<GroupedTickets> {
  return apiJson<GroupedTickets>(`/tickets/grouped?propertyId=${encodeURIComponent(propertyId)}`);
}

export async function patchTicketStatus(ticketId: string, status: TicketStatus): Promise<void> {
  await apiJson(`/tickets/${ticketId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export type MyTicketRow = {
  id: string;
  title: string;
  status: TicketStatus;
  priority: TicketPriority;
  createdAt: string;
  room: { roomNumber: string; property: { name: string } };
  _count: { comments: number };
};

export async function fetchMyTickets(): Promise<MyTicketRow[]> {
  return apiJson<MyTicketRow[]>('/tickets/my');
}
