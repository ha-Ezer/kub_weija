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

export const KANBAN_COLUMNS: { key: TicketStatus; label: string }[] = [
  { key: 'NEW', label: 'New' },
  { key: 'IN_PROGRESS', label: 'In progress' },
  { key: 'BLOCKED', label: 'Blocked' },
  { key: 'IN_REVIEW', label: 'In review' },
  { key: 'DONE', label: 'Done' },
];

export type TicketComment = {
  id: string;
  ticketId: string;
  body: string;
  createdAt: string;
  attachments: string[];
  author: { id: string; fullName: string | null; avatarUrl: string | null };
};

export type TicketDetail = {
  id: string;
  title: string;
  description: string | null;
  status: TicketStatus;
  priority: TicketPriority;
  roomId: string;
  createdAt: string;
  attachments: string[];
  room: {
    id: string;
    roomNumber: string;
    propertyId: string;
    property: { id: string; name: string; organizationId: string };
  };
  tenancy: { id: string; tenant: { id: string; fullName: string | null; email: string } } | null;
  createdBy: { id: string; fullName: string | null; email: string };
  comments: TicketComment[];
};

export async function fetchTicket(ticketId: string): Promise<TicketDetail> {
  return apiJson<TicketDetail>(`/tickets/${ticketId}`);
}

export async function postTicketComment(ticketId: string, body: string): Promise<TicketComment> {
  return apiJson<TicketComment>(`/tickets/${ticketId}/comments`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
}

export async function deleteTicketComment(ticketId: string, commentId: string): Promise<void> {
  await apiJson(`/tickets/${ticketId}/comments/${commentId}`, { method: 'DELETE' });
}

export async function updateTicket(
  ticketId: string,
  patch: { title?: string; description?: string }
): Promise<void> {
  await apiJson(`/tickets/${ticketId}`, {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}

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

type TicketsListResponse = {
  tickets: unknown[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

/** Count non-DONE tickets in rooms under the organization (caller must have access). */
export async function fetchOpenTicketsCountForOrganization(organizationId: string): Promise<number> {
  const q = new URLSearchParams({
    organizationId,
    excludeDone: '1',
    limit: '1',
    page: '1',
  });
  const res = await apiJson<TicketsListResponse>(`/tickets?${q.toString()}`);
  return res.pagination.total;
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

export async function createTicket(body: {
  roomId: string;
  title: string;
  description?: string;
  priority?: TicketPriority;
  attachments?: string[];
}): Promise<{ id: string }> {
  const created = await apiJson<{ id: string }>('/tickets', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return created;
}
