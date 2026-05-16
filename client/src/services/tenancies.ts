import { apiJson } from '../lib/api';

export type TenancyDocumentRow = {
  id: string;
  tenancyId: string;
  title: string;
  fileUrl: string;
  fileType: string;
  uploadedByUserId?: string | null;
  createdAt: string;
};

export type TenancyPaymentRow = {
  id: string;
  tenancyId: string;
  amount: string | number;
  reference: string | null;
  notes: string | null;
  recordedAt: string;
  recordedById: string | null;
};

/** Enriched tenancy from `GET /tenancies/my` (tenant’s own leases). */
export type MyTenancyDetail = {
  id: string;
  tenantId: string;
  status: string;
  statusLabel: string;
  startDate: string;
  endDate: string;
  monthlyRent: string | number;
  totalDue: string | number;
  totalPaid: string | number;
  deposit?: string | number;
  balance: number;
  daysRemaining: number | null;
  notes?: string | null;
  tenant?: { id: string; fullName?: string | null; email?: string | null };
  room: {
    id: string;
    roomNumber: string;
    propertyId: string;
    property: {
      id: string;
      name: string;
      address?: string | null;
      organization?: { currency: string };
    };
  };
  documents: TenancyDocumentRow[];
  payments?: TenancyPaymentRow[];
};

export async function fetchMyTenancies(): Promise<MyTenancyDetail[]> {
  return apiJson<MyTenancyDetail[]>('/tenancies/my');
}

export async function fetchTenancy(tenancyId: string): Promise<MyTenancyDetail> {
  return apiJson<MyTenancyDetail>(`/tenancies/${tenancyId}`);
}

export async function addTenancyDocument(
  tenancyId: string,
  body: { title: string; fileUrl: string; fileType: string },
): Promise<TenancyDocumentRow> {
  return apiJson<TenancyDocumentRow>(`/tenancies/${tenancyId}/documents`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function removeTenancyDocument(tenancyId: string, documentId: string): Promise<{ message: string }> {
  return apiJson<{ message: string }>(`/tenancies/${tenancyId}/documents/${documentId}`, { method: 'DELETE' });
}

export type TenancyListRow = {
  id: string;
  tenantId: string;
  status: string;
  statusLabel?: string;
  startDate: string;
  endDate: string;
  monthlyRent: string | number;
  totalDue: string | number;
  totalPaid: string | number;
  balance?: number;
  room?: { id: string; roomNumber: string; propertyId?: string };
  tenant?: { id: string; fullName?: string | null; email?: string | null; phone?: string | null; isVerified?: boolean };
};

export type TenanciesListResponse = {
  tenancies: TenancyListRow[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

export async function fetchTenanciesList(
  propertyId: string,
  params?: { status?: string; page?: number; limit?: number },
): Promise<TenanciesListResponse> {
  const q = new URLSearchParams({ propertyId });
  if (params?.status) q.set('status', params.status);
  if (params?.page != null) q.set('page', String(params.page));
  if (params?.limit != null) q.set('limit', String(params.limit));
  return apiJson<TenanciesListResponse>(`/tenancies?${q.toString()}`);
}

export async function recordTenancyPayment(
  tenancyId: string,
  body: { amount: number; reference?: string; notes?: string },
): Promise<MyTenancyDetail> {
  return apiJson<MyTenancyDetail>(`/tenancies/${tenancyId}/payments`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function renewTenancy(
  tenancyId: string,
  body: { newEndDate: string; additionalDue: number },
): Promise<MyTenancyDetail> {
  return apiJson<MyTenancyDetail>(`/tenancies/${tenancyId}/renew`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function terminateTenancy(tenancyId: string): Promise<MyTenancyDetail> {
  return apiJson<MyTenancyDetail>(`/tenancies/${tenancyId}/terminate`, { method: 'POST' });
}
