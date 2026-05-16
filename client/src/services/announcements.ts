import { apiJson } from '../lib/api';

export type AnnouncementDetail = {
  id: string;
  organizationId: string;
  senderId: string;
  subject: string;
  body: string;
  sentAt: string;
  publishAt: string;
  expiresAt: string | null;
  attachments: string[];
  isPublished: boolean;
  targetRoles: string[];
  sender: { id: string; fullName: string | null; avatarUrl: string | null };
  organization: { name: string };
  properties: Array<{ property: { name: string } }>;
  isRead?: boolean;
};

export async function fetchAnnouncement(id: string): Promise<AnnouncementDetail> {
  return apiJson<AnnouncementDetail>(`/announcements/${id}`);
}

export type AnnouncementInboxRow = {
  id: string;
  subject: string;
  body: string;
  publishAt: string;
  expiresAt: string | null;
  isPublished: boolean;
  sender: { fullName: string | null };
  properties: Array<{ property: { name: string } }>;
  isRead?: boolean;
};

export async function fetchAnnouncementsInbox(): Promise<AnnouncementInboxRow[]> {
  return apiJson<AnnouncementInboxRow[]>('/announcements');
}

export type AnnouncementManageRow = {
  id: string;
  subject: string;
  body: string;
  isPublished: boolean;
  publishAt: string;
  expiresAt: string | null;
  targetRoles: string[];
  sender: { fullName: string | null };
  properties: Array<{ property: { name: string } }>;
  _count?: { reads: number };
};

export async function fetchAnnouncementsManage(organizationId: string): Promise<AnnouncementManageRow[]> {
  return apiJson<AnnouncementManageRow[]>(
    `/announcements/manage?organizationId=${encodeURIComponent(organizationId)}`,
  );
}

export type CreateAnnouncementPayload = {
  title: string;
  content: string;
  audience: 'ORGANIZATION' | 'PROPERTY';
  organizationId: string;
  propertyId?: string;
  publishAt?: string;
  expiresAt?: string;
  attachments?: string[];
  targetRoles?: string[];
};

export async function createAnnouncement(payload: CreateAnnouncementPayload): Promise<{ id: string }> {
  return apiJson<{ id: string }>('/announcements', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteAnnouncement(id: string): Promise<{ message: string }> {
  return apiJson<{ message: string }>(`/announcements/${id}`, { method: 'DELETE' });
}
