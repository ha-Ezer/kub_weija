import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  Building2,
  DoorOpen,
  Users,
  Ticket,
  Megaphone,
  Search,
  TrendingUp,
  ScrollText,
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
  if (user.isSuperAdmin) return 'PROPERTY_OWNER';
  return user.memberships?.[0]?.role ?? 'TENANT';
}

export function canCreateProperty(role: string): boolean {
  return role === 'PROPERTY_OWNER';
}

/** Primary sidebar destinations (profile/settings stay in the user footer). */
export function getMainNav(role: string): NavItem[] {
  const audit: NavItem = { to: '/audit', label: 'Audit log', icon: ScrollText, end: true };
  const dashboard: NavItem = { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true };

  switch (role) {
    case 'PROPERTY_OWNER':
      return [
        dashboard,
        { to: '/properties', label: 'Properties', icon: Building2 },
        { to: '/rooms', label: 'Room ledger', icon: DoorOpen },
        { to: '/tenants', label: 'Tenants', icon: Users },
        { to: '/tickets', label: 'Tickets', icon: Ticket },
        { to: '/vacancies', label: 'Vacancies', icon: Megaphone },
        audit,
      ];
    case 'PROPERTY_MANAGER':
      return [
        dashboard,
        { to: '/properties', label: 'Properties', icon: Building2 },
        { to: '/rooms', label: 'Room ledger', icon: DoorOpen },
        { to: '/tenants', label: 'Tenants', icon: Users },
        { to: '/tickets', label: 'Tickets', icon: Ticket },
        { to: '/vacancies', label: 'Vacancies', icon: Megaphone },
        audit,
      ];
    case 'REAL_ESTATE_AGENT':
      return [
        dashboard,
        { to: '/vacancies', label: 'Browse vacancies', icon: Search },
        { to: '/bids', label: 'My bids', icon: TrendingUp },
      ];
    case 'TENANT':
    default:
      return [
        dashboard,
        { to: '/my-tenancy', label: 'My tenancy', icon: DoorOpen },
        { to: '/tickets', label: 'Tickets', icon: Ticket },
      ];
  }
}
