import { apiJson } from '../lib/api';
import type { PropertyDetail, PropertySummary } from '../types';

type PropertiesRes = {
  properties: PropertySummary[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

export async function fetchProperties(params: {
  organizationId?: string;
  search?: string;
  limit?: number;
}): Promise<PropertySummary[]> {
  const q = new URLSearchParams({
    limit: String(params.limit ?? 100),
    page: '1',
  });
  if (params.organizationId) q.set('organizationId', params.organizationId);
  if (params.search?.trim()) q.set('search', params.search.trim());
  const res = await apiJson<PropertiesRes>(`/properties?${q.toString()}`);
  return res.properties;
}

export async function fetchProperty(id: string): Promise<PropertyDetail> {
  return apiJson<PropertyDetail>(`/properties/${id}`);
}

export async function createProperty(body: {
  organizationId: string;
  name: string;
  address?: string;
  district?: string;
  city?: string;
  country?: string;
  description?: string;
}): Promise<PropertySummary> {
  return apiJson<PropertySummary>('/properties', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function updateProperty(
  id: string,
  body: {
    name?: string;
    address?: string;
    district?: string;
    city?: string;
    country?: string;
    description?: string;
  },
): Promise<PropertyDetail> {
  return apiJson<PropertyDetail>(`/properties/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export type PropertyManagerRow = {
  id: string;
  userId: string;
  user?: { id: string; email: string; fullName?: string | null };
};

export async function fetchPropertyManagers(propertyId: string): Promise<PropertyManagerRow[]> {
  return apiJson<PropertyManagerRow[]>(`/properties/${propertyId}/managers`);
}

export type ListingContactCandidate = {
  id: string;
  email: string;
  fullName: string | null;
  role: string;
};

export async function fetchPropertyListingContacts(propertyId: string): Promise<ListingContactCandidate[]> {
  return apiJson<ListingContactCandidate[]>(`/properties/${propertyId}/listing-contacts`);
}
