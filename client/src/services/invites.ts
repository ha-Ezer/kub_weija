import { apiJson } from '../lib/api';

export type InvitePreview = {
  id: string;
  email: string;
  role: string;
  organization: { id: string; name: string };
  property?: { id: string; name: string } | null;
  room?: { id: string; roomNumber: string } | null;
  inviter: { fullName: string | null };
  expiresAt: string;
};

export async function fetchInviteByToken(token: string): Promise<InvitePreview> {
  return apiJson<InvitePreview>(`/invites/token/${encodeURIComponent(token)}`);
}

export async function acceptInviteToken(token: string): Promise<unknown> {
  return apiJson(`/invites/token/${encodeURIComponent(token)}/accept`, {
    method: 'POST',
  });
}
