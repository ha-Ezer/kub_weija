import { apiJson } from '../lib/api';

export type AppNotification = {
  id: string;
  userId: string;
  type: string;
  channel: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  readAt: string | null;
  sentAt: string | null;
  createdAt: string;
};

export async function fetchUnreadNotificationCount(type?: string): Promise<number> {
  const q = type ? `?type=${encodeURIComponent(type)}` : '';
  const res = await apiJson<{ count: number }>(`/notifications/count${q}`);
  return res.count;
}

export async function fetchNotifications(unreadOnly = false): Promise<AppNotification[]> {
  const q = unreadOnly ? '?unreadOnly=1' : '';
  return apiJson<AppNotification[]>(`/notifications${q}`);
}

export async function markNotificationRead(id: string): Promise<AppNotification> {
  return apiJson<AppNotification>(`/notifications/${id}/read`, { method: 'POST' });
}

export async function markAllNotificationsRead(): Promise<{ message: string }> {
  return apiJson<{ message: string }>('/notifications/read-all', { method: 'POST' });
}

export async function clearAllNotifications(): Promise<{ deleted: number }> {
  return apiJson<{ deleted: number }>('/notifications', { method: 'DELETE' });
}
