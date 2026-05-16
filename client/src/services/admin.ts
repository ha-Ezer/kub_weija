import { apiJson } from '../lib/api';

export type AdminUserRow = {
  id: string;
  email: string;
  fullName?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  isVerified: boolean;
  isSuperAdmin: boolean;
  createdAt: string;
  memberships?: Array<{
    role: string;
    organization: { id: string; name: string };
  }>;
};

export type AdminUsersResponse = {
  users: AdminUserRow[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

export async function fetchAdminUsers(params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<AdminUsersResponse> {
  const q = new URLSearchParams();
  if (params?.page != null) q.set('page', String(params.page));
  if (params?.limit != null) q.set('limit', String(params.limit));
  if (params?.search?.trim()) q.set('search', params.search.trim());
  const qs = q.toString();
  return apiJson<AdminUsersResponse>(qs ? `/users?${qs}` : '/users');
}

export async function fetchJobQueues(): Promise<string[]> {
  return apiJson<string[]>('/admin/jobs/queues');
}

export async function fetchQueueStats(queue: string): Promise<unknown> {
  return apiJson<unknown>(`/admin/jobs/stats/${encodeURIComponent(queue)}`);
}

export async function runScheduledJobNow(type: string): Promise<unknown> {
  return apiJson<unknown>(`/admin/jobs/run/${encodeURIComponent(type)}`, { method: 'POST' });
}

export type SystemHealthSnapshot = {
  database: 'ok' | 'error';
  redisQueues: Record<string, 'ok' | 'error'>;
  uptimeSeconds: number;
  nodeEnv: string;
  timeUtc: string;
};

export async function fetchSystemHealth(): Promise<SystemHealthSnapshot> {
  return apiJson<SystemHealthSnapshot>('/admin/health');
}

export type FeatureFlagRow = {
  id: string;
  key: string;
  enabled: boolean;
  description: string | null;
  updatedAt: string;
  updatedById: string | null;
};

export async function fetchFeatureFlags(): Promise<FeatureFlagRow[]> {
  return apiJson<FeatureFlagRow[]>('/admin/feature-flags');
}

export async function patchFeatureFlag(key: string, enabled: boolean): Promise<FeatureFlagRow> {
  return apiJson<FeatureFlagRow>(`/admin/feature-flags/${encodeURIComponent(key)}`, {
    method: 'PATCH',
    body: JSON.stringify({ enabled }),
  });
}

export type TokenAnalyticsSummary = {
  generatedAt: string;
  purchases: {
    totalRows: number;
    completed: number;
    pending: number;
    failed: number;
    refunded: number;
    completedLast30Days: number;
  };
  revenueByCurrency: Array<{
    currency: string;
    completedTotal: string;
    purchaseCount: number;
    last30Days: { currency: string; completedTotal: string; purchaseCount: number };
  }>;
  tokensDelivered: { allTime: number; last30Days: number };
  unlocks: {
    allTime: number;
    last30Days: number;
    tokensSpentAllTime: number;
    tokensSpentLast30Days: number;
  };
  topPacks: Array<{
    packId: string;
    packName: string;
    currency: string;
    purchaseCount: number;
    revenueTotal: string;
  }>;
  dailySeriesLast14Days: Array<{ date: string; purchases: number; revenueGhs: number; unlocks: number }>;
};

export async function fetchTokenAnalyticsSummary(): Promise<TokenAnalyticsSummary> {
  return apiJson<TokenAnalyticsSummary>('/admin/token-analytics');
}
