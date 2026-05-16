import { apiJson } from '../lib/api';

export type ViewingStatus = 'PENDING' | 'CONFIRMED' | 'DECLINED' | 'COMPLETED' | 'CANCELLED';

export type ViewingRequest = {
  id: string;
  unlockId: string;
  seekerId: string;
  roomId: string;
  contactUserId: string;
  proposedDate: string;
  message: string | null;
  status: ViewingStatus;
  responseMessage: string | null;
  counterDate: string | null;
  respondedAt: string | null;
  createdAt: string;
  updatedAt: string;
  room: {
    id: string;
    roomNumber: string;
    category: string;
    monthlyRent: string;
    property: {
      id: string;
      name: string;
      district: string | null;
      city: string | null;
    };
  };
  seeker?: {
    id: string;
    fullName: string | null;
    email: string;
    phone: string | null;
  };
  contactUser?: {
    id: string;
    fullName: string | null;
    email: string;
    phone: string | null;
  };
};

export type CreateViewingParams = {
  roomId: string;
  proposedDate: string;
  message?: string;
};

export type RespondViewingParams = {
  status: 'CONFIRMED' | 'DECLINED';
  responseMessage?: string;
  counterDate?: string;
};

export async function createViewingRequest(params: CreateViewingParams): Promise<ViewingRequest> {
  return apiJson<ViewingRequest>('/viewings', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function getMyViewings(): Promise<ViewingRequest[]> {
  return apiJson<ViewingRequest[]>('/viewings/mine');
}

export async function getReceivedViewings(): Promise<ViewingRequest[]> {
  return apiJson<ViewingRequest[]>('/viewings/received');
}

export async function respondToViewing(
  viewingId: string,
  params: RespondViewingParams,
): Promise<ViewingRequest> {
  return apiJson<ViewingRequest>(`/viewings/${encodeURIComponent(viewingId)}/respond`, {
    method: 'PATCH',
    body: JSON.stringify(params),
  });
}

export async function cancelViewing(viewingId: string): Promise<ViewingRequest> {
  return apiJson<ViewingRequest>(`/viewings/${encodeURIComponent(viewingId)}/cancel`, {
    method: 'PATCH',
  });
}

export async function completeViewing(viewingId: string): Promise<ViewingRequest> {
  return apiJson<ViewingRequest>(`/viewings/${encodeURIComponent(viewingId)}/complete`, {
    method: 'PATCH',
  });
}
