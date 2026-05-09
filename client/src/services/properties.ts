import { apiJson } from '../lib/api';
import type { PropertySummary } from '../types';

type PropertiesRes = {
  properties: PropertySummary[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

export async function fetchProperties(organizationId: string): Promise<PropertySummary[]> {
  const q = new URLSearchParams({
    organizationId,
    limit: '100',
    page: '1',
  });
  const res = await apiJson<PropertiesRes>(`/properties?${q.toString()}`);
  return res.properties;
}
