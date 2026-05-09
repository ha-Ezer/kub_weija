import { apiJson } from '../lib/api';
import type { OrganizationSummary } from '../types';

export async function fetchOrganizations(): Promise<OrganizationSummary[]> {
  return apiJson<OrganizationSummary[]>('/organizations');
}
