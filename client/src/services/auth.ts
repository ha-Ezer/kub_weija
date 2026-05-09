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
  fullName?: string
): Promise<LoginResponse> {
  return apiJson<LoginResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, ...(fullName?.trim() ? { fullName: fullName.trim() } : {}) }),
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
