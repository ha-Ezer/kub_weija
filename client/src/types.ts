export type UserPreferences = {
  intent?: 'seeker' | 'owner';
  /** Dashboard / owner flows default to this organization when the user belongs to it. */
  primaryOrganizationId?: string;
  onboarding?: {
    seekerWelcomeSeen?: boolean;
    ownerWizardCompleted?: boolean;
    ownerWizardStep?: number;
  };
};

export type User = {
  id: string;
  email: string;
  fullName?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  isVerified?: boolean;
  isSuperAdmin: boolean;
  /** Session owner is a super admin (platform nav + impersonation), even while acting as another user. */
  canManagePlatform?: boolean;
  /** Present when the signed-in session can use password auth (Google-only accounts are false). */
  hasPassword?: boolean;
  /** Present when a super admin is viewing the app as another account. */
  impersonation?: { sessionOwnerId: string; sessionOwnerEmail: string } | null;
  createdAt?: string;
  preferences?: UserPreferences | null;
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
  district?: string | null;
  city?: string | null;
  country?: string | null;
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
  district?: string | null;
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
  /** Marketplace / listing fields (from API when present). */
  category?: string;
  toilets?: number;
  sizeSqm?: number | null;
  isFurnished?: boolean;
  attributes?: Record<string, unknown>;
  publicImages?: string[];
  protectedImages?: string[];
  publicDescription?: string | null;
  protectedDescription?: string | null;
  exactAddress?: string | null;
  listingContactId?: string | null;
  readyToRent?: boolean;
  listedForRent?: boolean;
  securityDeposit?: number | null;
  availableFrom?: string | null;
  /** When set, public listing rent uses this ISO currency instead of the organization default. */
  rentCurrency?: string;
  /** Active tenancy id when occupied; used for lease documents API. */
  currentTenancyId?: string | null;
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
