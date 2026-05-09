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

/** Current user profile (Nest returns the user object directly). */
export async function fetchMe(): Promise<User> {
  return apiJson<User>('/auth/me');
}
