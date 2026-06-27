import { apiJson } from '../lib/api';

import type { RentCurrencyCode } from '../lib/currencies';

export type PropertyCategory =
  | 'APARTMENT'
  | 'HOUSE'
  | 'STUDIO'
  | 'OFFICE'
  | 'SHOP'
  | 'EVENT_CENTER'
  | 'WAREHOUSE'
  | 'HOSTEL'
  | 'LAND'
  | 'SHORT_STAY';

export type PublicListing = {
  id: string;
  roomNumber: string;
  category: PropertyCategory;
  floor: string | null;
  bedrooms: number;
  bathrooms: number;
  toilets: number;
  sizeSqm: number | null;
  isFurnished: boolean;
  monthlyRent: string;
  /** Resolved listing currency (room override or organization default). */
  currency: RentCurrencyCode;
  organizationCurrency?: RentCurrencyCode;
  rentCurrencyOverride?: RentCurrencyCode | null;
  securityDeposit: string | null;
  availableFrom: string | null;
  attributes: Record<string, unknown>;
  images: string[];
  description: string | null;
  listedAt: string;
  listingExpiresAt: string | null;
  property: {
    id: string;
    name: string;
    district: string | null;
    city: string | null;
    country: string;
  };
};

export type UnlockDetails = {
  expiresAt: string;
  contactInfo: {
    name: string;
    phone: string | null;
    email: string;
  } | null;
  exactAddress: string | null;
  coordinates: { lat: number; lng: number } | null;
  protectedImages: string[];
  protectedDescription: string | null;
};

export type ListingWithUnlock = PublicListing & {
  unlocked: boolean;
  unlockDetails: UnlockDetails | null;
};

export type ListingsResponse = {
  listings: PublicListing[];
  total: number;
  page: number;
  limit: number;
  pages: number;
};

export type ListingFilters = {
  category?: PropertyCategory;
  district?: string;
  city?: string;
  minPrice?: number;
  maxPrice?: number;
  rentCurrency?: RentCurrencyCode;
  bedrooms?: number;
  bathrooms?: number;
  furnished?: boolean;
  internetReady?: boolean;
  parking?: boolean;
  security?: boolean;
  backupPower?: boolean;
  airConditioning?: boolean;
  petAllowed?: boolean;
  selfContained?: boolean;
  ensuite?: boolean;
  prepaidMeter?: boolean;
  reliableWater?: boolean;
  tiledFloor?: boolean;
  fittedKitchen?: boolean;
  wardrobe?: boolean;
  balcony?: boolean;
  listingSubtype?: string;
  listingCondition?: string;
  page?: number;
  limit?: number;
  sortBy?: 'newest' | 'price_asc' | 'price_desc';
};

export async function searchListings(filters: ListingFilters = {}): Promise<ListingsResponse> {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.append(key, String(value));
    }
  });
  const q = params.toString();
  return apiJson<ListingsResponse>(`/public/listings${q ? `?${q}` : ''}`);
}

export async function getPublicListing(roomId: string): Promise<PublicListing> {
  return apiJson<PublicListing>(`/public/listings/${encodeURIComponent(roomId)}`);
}

export async function getListingWithUnlock(roomId: string): Promise<ListingWithUnlock> {
  return apiJson<ListingWithUnlock>(`/public/listings/${encodeURIComponent(roomId)}/full`);
}
