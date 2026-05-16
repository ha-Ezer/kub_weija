import { apiJson } from '../lib/api';
import type { Room, RoomStats } from '../types';

type RoomsRes = {
  rooms: Record<string, unknown>[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

type NestTenancy = {
  id?: string;
  tenant?: { fullName?: string | null; phone?: string | null; email?: string | null };
  startDate?: string | Date;
  endDate?: string | Date;
  totalDue?: unknown;
  totalPaid?: unknown;
  telNumber?: string | null;
  tenantEmail?: string | null;
};

function isoDate(v: string | Date | null | undefined): string | null {
  if (v == null) return null;
  const s = typeof v === 'string' ? v : v.toISOString();
  return s.split('T')[0] ?? null;
}

export function mapNestRoom(raw: Record<string, unknown>): Room {
  const currentTenancy = raw.currentTenancy as NestTenancy | null | undefined;
  const tenancyStatus = String(raw.tenancyStatus ?? 'Vacant');
  const status = tenancyStatus.toLowerCase();

  return {
    id: String(raw.id),
    propertyId: String(raw.propertyId ?? ''),
    room_no: String(raw.roomNumber ?? ''),
    tenant_name: currentTenancy?.tenant?.fullName ?? null,
    start_date: isoDate(currentTenancy?.startDate),
    end_date: isoDate(currentTenancy?.endDate),
    total_due: currentTenancy?.totalDue != null ? Number(currentTenancy.totalDue) : null,
    total_paid: currentTenancy?.totalPaid != null ? Number(currentTenancy.totalPaid) : null,
    rent_balance: raw.balance != null ? Number(raw.balance) : 0,
    tel_number: currentTenancy?.telNumber || currentTenancy?.tenant?.phone || null,
    ecg_meter_no: null,
    email: currentTenancy?.tenantEmail || currentTenancy?.tenant?.email || null,
    link_to_tenant_info: null,
    notes: raw.description != null ? String(raw.description) : null,
    status,
    daysRemaining: raw.daysRemaining != null ? Number(raw.daysRemaining) : null,
    _color: String(raw.statusColor ?? '#808080'),
    monthlyRent: raw.monthlyRent != null ? Number(raw.monthlyRent) : undefined,
    floor: raw.floor != null ? String(raw.floor) : null,
    bedrooms: raw.bedrooms != null ? Number(raw.bedrooms) : undefined,
    bathrooms: raw.bathrooms != null ? Number(raw.bathrooms) : undefined,
    currentTenancyId: currentTenancy?.id != null ? String(currentTenancy.id) : null,
    category: raw.category != null ? String(raw.category) : undefined,
    toilets: raw.toilets != null ? Number(raw.toilets) : undefined,
    sizeSqm: raw.sizeSqm != null ? Number(raw.sizeSqm) : undefined,
    isFurnished: raw.isFurnished === true,
    attributes:
      raw.attributes && typeof raw.attributes === 'object' && !Array.isArray(raw.attributes)
        ? (raw.attributes as Record<string, unknown>)
        : undefined,
    publicImages: Array.isArray(raw.publicImages) ? (raw.publicImages as string[]) : undefined,
    protectedImages: Array.isArray(raw.protectedImages) ? (raw.protectedImages as string[]) : undefined,
    publicDescription: raw.publicDescription != null ? String(raw.publicDescription) : undefined,
    protectedDescription: raw.protectedDescription != null ? String(raw.protectedDescription) : undefined,
    exactAddress: raw.exactAddress != null ? String(raw.exactAddress) : undefined,
    listingContactId: raw.listingContactId != null ? String(raw.listingContactId) : undefined,
    readyToRent: raw.readyToRent === true,
    listedForRent: raw.listedForRent === true,
    securityDeposit: raw.securityDeposit != null ? Number(raw.securityDeposit) : undefined,
    availableFrom:
      raw.availableFrom != null ? String(raw.availableFrom).split('T')[0] ?? undefined : undefined,
    rentCurrency: raw.rentCurrency != null ? String(raw.rentCurrency) : undefined,
  };
}

export function computeRoomStats(rooms: Room[]): RoomStats {
  let safe = 0;
  let attention = 0;
  let warning = 0;
  let critical = 0;
  let totalDue = 0;
  let totalPaid = 0;
  let totalBalance = 0;

  for (const r of rooms) {
    const s = r.status.toLowerCase();
    if (s === 'safe') safe += 1;
    else if (s === 'attention') attention += 1;
    else if (s === 'warning') warning += 1;
    else if (s === 'critical') critical += 1;
    totalDue += Number(r.total_due ?? 0);
    totalPaid += Number(r.total_paid ?? 0);
    totalBalance += Number(r.rent_balance ?? 0);
  }

  return {
    totalRooms: rooms.length,
    safe,
    attention,
    warning,
    critical,
    totalDue: String(totalDue),
    totalPaid: String(totalPaid),
    totalBalance: String(totalBalance),
  };
}

export type CreateRoomInput = {
  propertyId: string;
  roomNumber: string;
  monthlyRent: number;
  floor?: string;
  bedrooms?: number;
  bathrooms?: number;
  toilets?: number;
  sizeSqm?: number;
  isFurnished?: boolean;
  description?: string;
  category?: string;
  attributes?: Record<string, unknown>;
  publicImages?: string[];
  protectedImages?: string[];
  publicDescription?: string;
  protectedDescription?: string;
  exactAddress?: string;
  listingContactId?: string;
  readyToRent?: boolean;
  listedForRent?: boolean;
  securityDeposit?: number;
  availableFrom?: string;
  /** ISO currency for this listing when different from the organization default. */
  rentCurrency?: string;
};

export type UpdateRoomInput = {
  roomNumber?: string;
  monthlyRent?: number;
  floor?: string;
  bedrooms?: number;
  bathrooms?: number;
  toilets?: number;
  sizeSqm?: number;
  isFurnished?: boolean;
  description?: string;
  category?: string;
  attributes?: Record<string, unknown>;
  publicImages?: string[];
  protectedImages?: string[];
  publicDescription?: string;
  protectedDescription?: string;
  exactAddress?: string;
  listingContactId?: string | null;
  readyToRent?: boolean;
  listedForRent?: boolean;
  securityDeposit?: number;
  availableFrom?: string | null;
  rentCurrency?: string | null;
};

export async function fetchRooms(propertyId: string, search?: string): Promise<Room[]> {
  const q = new URLSearchParams({ propertyId, limit: '500', page: '1' });
  if (search?.trim()) q.set('search', search.trim());
  const r = await apiJson<RoomsRes>(`/rooms?${q.toString()}`);
  return r.rooms.map((row) => mapNestRoom(row));
}

export async function createRoom(body: CreateRoomInput): Promise<Room> {
  const raw = await apiJson<Record<string, unknown>>('/rooms', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return mapNestRoom(raw);
}

export async function updateRoom(id: string, body: UpdateRoomInput): Promise<Room> {
  const raw = await apiJson<Record<string, unknown>>(`/rooms/${id}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
  return mapNestRoom(raw);
}

export async function deleteRoom(id: string): Promise<void> {
  await apiJson<{ message?: string }>(`/rooms/${id}`, { method: 'DELETE' });
}
