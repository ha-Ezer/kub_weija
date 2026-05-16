import { apiJson } from '../lib/api';

export type ContactInfo = {
  id: string;
  name: string;
  phone: string | null;
  email: string;
};

export type UnlockDetails = {
  unlock: {
    id: string;
    unlockedAt: string;
    expiresAt: string;
    tokensSpent: number;
  };
  contactInfo: ContactInfo;
  exactAddress: string | null;
  coordinates: { lat: number; lng: number } | null;
  protectedImages: string[];
  protectedDescription: string | null;
};

export type UnlockSummary = {
  id: string;
  roomId: string;
  unlockedAt: string;
  expiresAt: string;
  tokensSpent: number;
  room: {
    id: string;
    roomNumber: string;
    category: string;
    monthlyRent: string;
    currency: string;
    propertyName: string;
    district: string | null;
    city: string | null;
  };
};

export type UnlockCheckResult = {
  unlocked: boolean;
  expiresAt?: string;
  expired?: boolean;
};

export async function unlockContact(roomId: string): Promise<UnlockDetails> {
  return apiJson<UnlockDetails>('/unlocks', {
    method: 'POST',
    body: JSON.stringify({ roomId }),
  });
}

export async function getMyUnlocks(): Promise<UnlockSummary[]> {
  return apiJson<UnlockSummary[]>('/unlocks');
}

export async function checkUnlock(roomId: string): Promise<UnlockCheckResult> {
  return apiJson<UnlockCheckResult>(`/unlocks/check/${encodeURIComponent(roomId)}`);
}

export async function getUnlockDetails(roomId: string): Promise<UnlockDetails> {
  return apiJson<UnlockDetails>(`/unlocks/details/${encodeURIComponent(roomId)}`);
}
