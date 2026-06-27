import { apiJson } from '../lib/api';
import type { User } from '../types';

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
  expiresIn?: string;
};

export type LoginResponse = AuthTokens & { user: User };

export async function login(email: string, password: string): Promise<LoginResponse> {
  return apiJson<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function register(
  email: string,
  password: string,
  fullName?: string,
  intent?: 'seeker' | 'owner'
): Promise<LoginResponse> {
  const body: Record<string, string> = { email, password };
  if (fullName?.trim()) body.fullName = fullName.trim();
  if (intent) body.intent = intent;
  return apiJson<LoginResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function registerWithInvite(
  inviteToken: string,
  body: { email: string; password: string; fullName?: string; phone?: string }
): Promise<LoginResponse> {
  return apiJson<LoginResponse>(`/auth/register/invite/${encodeURIComponent(inviteToken)}`, {
    method: 'POST',
    body: JSON.stringify({
      email: body.email,
      password: body.password,
      ...(body.fullName?.trim() ? { fullName: body.fullName.trim() } : {}),
      ...(body.phone?.trim() ? { phone: body.phone.trim() } : {}),
    }),
  });
}

/** Current user profile (Nest returns the user object directly). */
export async function fetchMe(): Promise<User> {
  return apiJson<User>('/auth/me');
}

export async function startImpersonation(targetUserId: string, refreshToken: string): Promise<LoginResponse> {
  return apiJson<LoginResponse>(`/auth/impersonate/${encodeURIComponent(targetUserId)}`, {
    method: 'POST',
    body: JSON.stringify({ refreshToken }),
  });
}

export async function stopImpersonation(refreshToken: string): Promise<LoginResponse> {
  return apiJson<LoginResponse>('/auth/impersonate/stop', {
    method: 'POST',
    body: JSON.stringify({ refreshToken }),
  });
}

export async function changePassword(body: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ message: string }> {
  return apiJson<{ message: string }>('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function logoutAllSessions(): Promise<{ message: string }> {
  return apiJson<{ message: string }>('/auth/logout-all', { method: 'POST' });
}
