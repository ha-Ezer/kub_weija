import { apiJson } from '../lib/api';
import type { AuditLog } from '../types';

type AuditRes = {
  success: boolean;
  logs: AuditLog[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

export async function fetchAuditLogs(params: {
  page: number;
  limit: number;
  action_type?: string;
}): Promise<AuditRes> {
  const q = new URLSearchParams({
    page: String(params.page),
    limit: String(params.limit),
  });
  if (params.action_type) q.set('action_type', params.action_type);
  return apiJson<AuditRes>(`/audit?${q.toString()}`);
}
