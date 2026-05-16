import { apiJson } from '../lib/api';

export type InviteTenantPayload = {
  email: string;
  roomId: string;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  deposit?: number;
  totalDue?: number;
  notes?: string;
  fullName?: string;
  phone?: string;
  documents?: Array<{ title: string; fileUrl: string; fileType: string }>;
};

/** Response from POST /invites/tenant (subset used by the UI). */
export type TenantInviteCreated = {
  id: string;
  token: string;
  email: string;
  expiresAt: string;
  organization: { name: string };
  property: { name: string };
  room: { roomNumber: string };
};

export type InvitePreview = {
  id: string;
  email: string;
  role: string;
  organization: { id: string; name: string };
  property?: { id: string; name: string } | null;
  room?: { id: string; roomNumber: string } | null;
  inviter: { fullName: string | null };
  expiresAt: string;
  /** From tenant room invite payload when the inviter supplied them. */
  prefillFullName?: string | null;
  prefillPhone?: string | null;
};

export async function fetchInviteByToken(token: string): Promise<InvitePreview> {
  return apiJson<InvitePreview>(`/invites/token/${encodeURIComponent(token)}`);
}

export async function acceptInviteToken(token: string): Promise<unknown> {
  return apiJson(`/invites/token/${encodeURIComponent(token)}/accept`, {
    method: 'POST',
  });
}

export async function inviteTenant(body: InviteTenantPayload): Promise<TenantInviteCreated> {
  return apiJson<TenantInviteCreated>('/invites/tenant', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export type OrgInviteRow = {
  id: string;
  /** Secret accept token; present on list responses for org staff to share the invite link. */
  token: string;
  email: string;
  role: string;
  status: string;
  expiresAt: string;
  createdAt: string;
  property?: { name: string } | null;
  room?: { roomNumber: string } | null;
  inviter: { fullName: string | null; email: string };
};

export async function fetchOrgInvites(organizationId: string): Promise<OrgInviteRow[]> {
  return apiJson<OrgInviteRow[]>(`/invites/organization/${encodeURIComponent(organizationId)}`);
}

export async function createOrgInvite(body: {
  email: string;
  role: string;
  organizationId: string;
  propertyId?: string;
  roomId?: string;
}): Promise<{ id: string; token: string; email: string; expiresAt: string }> {
  return apiJson('/invites', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function revokeOrgInvite(id: string): Promise<{ message: string }> {
  return apiJson(`/invites/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
