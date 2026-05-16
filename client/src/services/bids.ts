import { apiJson } from '../lib/api';

export type BidRow = {
  id: string;
  status: string;
  proposedRent: string | number;
  proposedMoveIn: string;
  createdAt: string;
  vacancyAd?: {
    id: string;
    askingRent: string | number;
    status: string;
    room: {
      id: string;
      roomNumber: string;
      property: { name: string; city?: string | null };
    };
  };
};

export type MyBidsResponse = {
  bids: BidRow[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

export async function fetchMyBids(page = 1): Promise<MyBidsResponse> {
  return apiJson<MyBidsResponse>(`/bids/my?page=${page}&limit=50`);
}

export async function createBid(body: {
  vacancyAdId: string;
  proposedRent: number;
  proposedMoveIn: string;
  proposedDeposit?: number;
  proposedLeaseTerm?: number;
  tenantDescription?: string;
  notes?: string;
}): Promise<BidRow> {
  return apiJson<BidRow>('/bids', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}
