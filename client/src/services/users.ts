import { apiJson } from '../lib/api';

export type ProfileUpdateResponse = {
  id: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  avatarUrl: string | null;
  isVerified: boolean;
};

export type UpdateProfileInput = {
  fullName?: string;
  phone?: string;
  avatarUrl?: string;
};

export async function updateProfile(body: UpdateProfileInput): Promise<ProfileUpdateResponse> {
  return apiJson<ProfileUpdateResponse>('/users/profile', {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export async function verifyUser(userId: string): Promise<{ id: string; email: string; isVerified: boolean }> {
  return apiJson<{ id: string; email: string; isVerified: boolean }>(`/users/${userId}/verify`, {
    method: 'PUT',
  });
}
