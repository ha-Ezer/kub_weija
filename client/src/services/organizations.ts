import { apiJson } from '../lib/api';
import type { OrganizationSummary } from '../types';

/** Shown when the auto-derived slug from the organization name is already taken. */
export const ORGANIZATION_NAME_SLUG_CONFLICT_MESSAGE =
  'An organization already exists with a name like this one. Try adding a location in parentheses (e.g. "Acme Ltd (Osu)") to make it unique.';

export async function fetchOrganizations(): Promise<OrganizationSummary[]> {
  return apiJson<OrganizationSummary[]>('/organizations');
}

export async function checkOrganizationSlugTaken(slug: string): Promise<boolean> {
  const qs = new URLSearchParams({ slug });
  const res = await apiJson<{ taken: boolean }>(`/organizations/check-slug?${qs.toString()}`);
  return Boolean(res.taken);
}

export type CreateOrganizationPayload = {
  name: string;
  slug: string;
  currency?: string;
  timezone?: string;
  logoUrl?: string;
};

export async function createOrganization(payload: CreateOrganizationPayload): Promise<unknown> {
  return apiJson<unknown>('/organizations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
