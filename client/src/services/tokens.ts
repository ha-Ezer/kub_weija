import { apiJson } from '../lib/api';

export type TokenPack = {
  id: string;
  name: string;
  tokenCount: number;
  priceAmount: string;
  priceCurrency: string;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
};

export type TokenBalance = {
  balance: number;
  totalPurchased: number;
  totalSpent: number;
};

export type TokenPurchase = {
  id: string;
  tokenCount: number;
  amountPaid: string;
  currency: string;
  status: string;
  completedAt: string | null;
  createdAt: string;
  pack: TokenPack;
};

export type PurchaseResult = {
  purchase: TokenPurchase;
  newBalance: number;
};

export async function getTokenPacks(): Promise<TokenPack[]> {
  return apiJson<TokenPack[]>('/tokens/packs');
}

export async function getTokenBalance(): Promise<TokenBalance> {
  return apiJson<TokenBalance>('/tokens/balance');
}

export async function purchaseTokens(packId: string, paymentReference?: string): Promise<PurchaseResult> {
  return apiJson<PurchaseResult>('/tokens/purchase', {
    method: 'POST',
    body: JSON.stringify({ packId, ...(paymentReference ? { paymentReference } : {}) }),
  });
}

export async function getPurchaseHistory(): Promise<TokenPurchase[]> {
  return apiJson<TokenPurchase[]>('/tokens/purchases');
}
