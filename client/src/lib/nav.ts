import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  Building2,
  DoorOpen,
  Users,
  Ticket,
  TrendingUp,
  ScrollText,
  UserCog,
  Activity,
  HeartPulse,
  Flag,
  BarChart3,
  Newspaper,
  SquarePen,
  UserPlus,
  LayoutGrid,
  Coins,
  KeyRound,
  CalendarClock,
} from 'lucide-react';
import type { User as AuthUser } from '../types';

export type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Match path exactly only */
  end?: boolean;
};

export function resolveAppRole(user: AuthUser | null): string {
  if (!user) return 'TENANT';
  if (user.isSuperAdmin) return 'SUPER_ADMIN';
  return user.memberships?.[0]?.role ?? 'TENANT';
}

/** Human-readable role for UI (sidebar uses `uppercase` so this becomes e.g. TENANT). */
export function formatRoleLabel(role: string): string {
  const map: Record<string, string> = {
    SUPER_ADMIN: 'Super admin',
    PROPERTY_OWNER: 'Property owner',
    PROPERTY_MANAGER: 'Property manager',
    TENANT: 'Tenant',
    REAL_ESTATE_AGENT: 'Real estate agent',
  };
  if (map[role]) return map[role];
  return role.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function canCreateProperty(role: string): boolean {
  return role === 'PROPERTY_OWNER' || role === 'SUPER_ADMIN';
}

function platformNav(): NavItem[] {
  return [
    { to: '/admin/users', label: 'All users', icon: UserCog, end: true },
    { to: '/admin/health', label: 'System health', icon: HeartPulse, end: true },
    { to: '/admin/feature-flags', label: 'Feature flags', icon: Flag, end: true },
    { to: '/admin/token-analytics', label: 'Token analytics', icon: BarChart3, end: true },
    { to: '/admin/jobs', label: 'Job queues', icon: Activity, end: true },
  ];
}

/** Primary sidebar destinations (profile/settings stay in the user footer). */
export function getMainNav(role: string, canManagePlatform = false): NavItem[] {
  const audit: NavItem = { to: '/audit', label: 'Audit log', icon: ScrollText, end: true };
  const dashboard: NavItem = { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true };
  const plat = canManagePlatform ? platformNav() : [];

  const bulletinsInbox: NavItem = { to: '/announcements', label: 'Bulletins', icon: Newspaper, end: true };
  const bulletinsPost: NavItem = { to: '/announcements/manage', label: 'Post bulletin', icon: SquarePen, end: true };
  const team: NavItem = { to: '/team', label: 'Team', icon: UserPlus, end: true };

  const tokensNav: NavItem = { to: '/tokens', label: 'Tokens', icon: Coins, end: true };
  const myUnlocksNav: NavItem = { to: '/my-unlocks', label: 'My unlocks', icon: KeyRound, end: true };
  const viewingsNav: NavItem = { to: '/viewings', label: 'Viewings', icon: CalendarClock, end: true };

  const ownerOps: NavItem[] = [
    { to: '/properties', label: 'Buildings', icon: Building2 },
    { to: '/rooms', label: 'Room ledger', icon: DoorOpen },
    { to: '/tenants', label: 'Tenants', icon: Users },
    ...(role === 'PROPERTY_OWNER' || role === 'SUPER_ADMIN' ? [team] : []),
    { to: '/tickets', label: 'Issues', icon: Ticket },
    { to: '/', label: 'Listings', icon: LayoutGrid, end: true },
    tokensNav,
    myUnlocksNav,
    viewingsNav,
    bulletinsInbox,
    bulletinsPost,
    audit,
  ];

  switch (role) {
    case 'SUPER_ADMIN':
    case 'PROPERTY_OWNER':
    case 'PROPERTY_MANAGER':
      return [dashboard, ...plat, ...ownerOps];
    case 'REAL_ESTATE_AGENT':
      return [
        dashboard,
        ...plat,
        { to: '/', label: 'Room listings', icon: LayoutGrid, end: true },
        tokensNav,
        myUnlocksNav,
        viewingsNav,
        { to: '/bids', label: 'My bids', icon: TrendingUp },
      ];
    case 'TENANT':
    default:
      return [
        dashboard,
        ...plat,
        { to: '/', label: 'Find housing', icon: LayoutGrid, end: true },
        tokensNav,
        myUnlocksNav,
        viewingsNav,
        { to: '/my-tenancy', label: 'My tenancy', icon: DoorOpen },
        bulletinsInbox,
        { to: '/tickets', label: 'Issues', icon: Ticket },
      ];
  }
}
