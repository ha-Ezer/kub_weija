export type User = {
  id: string;
  email: string;
  fullName?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  isVerified?: boolean;
  isSuperAdmin: boolean;
  createdAt?: string;
  memberships?: Array<{
    role: string;
    organization: { id: string; name: string; slug: string; currency: string };
  }>;
};

export type OrganizationSummary = {
  id: string;
  name: string;
  slug: string;
  currency: string;
  timezone?: string | null;
  role: string;
  propertyCount: number;
  memberCount: number;
};

export type PropertySummary = {
  id: string;
  organizationId: string;
  name: string;
  address?: string | null;
  city?: string | null;
  _count?: { rooms: number };
};

export type PropertyStats = {
  totalRooms: number;
  occupiedRooms: number;
  vacantRooms: number;
  occupancyRate: number;
  totalDue: number;
  totalPaid: number;
  totalBalance: number;
};

export type PropertyDetail = {
  id: string;
  organizationId: string;
  name: string;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  description?: string | null;
  organization?: { id: string; name: string; currency: string };
  stats: PropertyStats;
  _count?: { rooms: number };
};

export type Room = {
  id: string;
  propertyId: string;
  room_no: string;
  tenant_name: string | null;
  start_date: string | null;
  end_date: string | null;
  total_due: string | number | null;
  total_paid: string | number | null;
  rent_balance: string | number | null;
  tel_number: string | null;
  ecg_meter_no: string | null;
  email: string | null;
  link_to_tenant_info: string | null;
  notes: string | null;
  status: string;
  daysRemaining: number | null;
  _color: string;
  monthlyRent?: number;
  floor?: string | null;
  bedrooms?: number;
  bathrooms?: number;
};

export type RoomStats = {
  totalRooms: number;
  safe: number;
  attention: number;
  warning: number;
  critical: number;
  totalDue: string;
  totalPaid: string;
  totalBalance: string;
};

export type AuditLog = {
  id: string;
  room_id: string | null;
  room_no: string | null;
  action_type: string;
  user_email: string;
  created_at: string;
  previous_state: Record<string, unknown> | null;
  new_state: Record<string, unknown> | null;
};

export type StatFilter = 'all' | 'safe' | 'attention' | 'warning' | 'critical' | 'balance';
