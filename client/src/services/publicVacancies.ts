import { apiJson } from '../lib/api';

export type PublicVacancyListItem = {
  id: string;
  askingRent: string | number;
  agentCommission: string | number;
  isCommissionPercentage: boolean;
  description?: string | null;
  allowBidding: boolean;
  advertisedUntil?: string | null;
  room: {
    id: string;
    roomNumber: string;
    bedrooms: number;
    bathrooms: number;
    property: {
      id: string;
      name: string;
      city?: string | null;
      address?: string | null;
    };
  };
};

export type PublicVacancySearchResponse = {
  vacancies: PublicVacancyListItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  filters?: { cities: string[] };
};

export async function searchPublicVacancies(params: {
  city?: string;
  page?: number;
  limit?: number;
}): Promise<PublicVacancySearchResponse> {
  const sp = new URLSearchParams();
  if (params.city) sp.set('city', params.city);
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  const q = sp.toString();
  return apiJson<PublicVacancySearchResponse>(`/public/vacancies${q ? `?${q}` : ''}`);
}

export type PublicVacancyDetail = {
  id: string;
  askingRent: string | number;
  agentCommission: string | number;
  isCommissionPercentage: boolean;
  description?: string | null;
  requirements: string[];
  allowBidding: boolean;
  advertisedUntil?: string | null;
  commissionDisplay?: string;
  bidCount?: number;
  room: {
    id: string;
    roomNumber: string;
    floor?: string | null;
    bedrooms: number;
    bathrooms: number;
    sizeSqm?: number | null;
    isFurnished: boolean;
    monthlyRent: string | number;
    amenities: string[];
    images: string[];
    description?: string | null;
    property: {
      id: string;
      name: string;
      city?: string | null;
      country?: string;
      address?: string | null;
      latitude?: number | null;
      longitude?: number | null;
    };
  };
};

export async function getPublicVacancy(id: string): Promise<PublicVacancyDetail> {
  return apiJson<PublicVacancyDetail>(`/public/vacancies/${id}`);
}
