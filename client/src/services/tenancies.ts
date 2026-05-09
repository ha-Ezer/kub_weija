import { apiJson } from '../lib/api';

/** Shape from Nest enrichTenancy — keep loose for dashboard. */
export type MyTenancyRow = {
  id: string;
  status: string;
  startDate: string;
  endDate: string;
  monthlyRent: string | number;
  balance?: number;
  daysRemaining?: number | null;
  room?: {
    id: string;
    roomNumber: string;
    propertyId?: string;
    property?: { name: string };
  };
};

export async function fetchMyTenancies(): Promise<MyTenancyRow[]> {
  return apiJson<MyTenancyRow[]>('/tenancies/my');
}
