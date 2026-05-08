# WU-026: Dashboard & Navigation

## Objective
Implement the dashboard layout and role-based navigation using existing Figma export components.

## Prerequisites
- WU-025 completed (Auth pages)

## Context
The dashboard varies by role:
- Owner: Full property management
- Manager: Assigned properties only
- Tenant: Their tenancy view
- Agent: Vacancy browsing and bidding

---

## Step-by-Step Instructions

### Step 1: Create dashboard layout

Create file: `frontend/src/layouts/dashboard-layout.tsx`

```tsx
import { Routes, Route } from 'react-router-dom';
import { Sidebar } from '../components/sidebar';
import { useAuthStore } from '../stores/auth.store';

// Import page components
import { OwnerDashboard } from '../pages/owner-dashboard';
import { ManagerDashboard } from '../pages/manager-dashboard';
import { TenantDashboard } from '../pages/tenant-dashboard';
import { AgentDashboard } from '../pages/agent-dashboard';
import { PropertiesPage } from '../pages/properties-page';
import { PropertyDetailPage } from '../pages/property-detail-page';
import { RoomsPage } from '../pages/rooms-page';
import { TicketsPage } from '../pages/tickets-page';
import { TicketDetailPage } from '../pages/ticket-detail-page';
import { TenantsPage } from '../pages/tenants-page';
import { VacanciesPage } from '../pages/vacancies-page';
import { SettingsPage } from '../pages/settings-page';
import { ProfilePage } from '../pages/profile-page';

export function DashboardLayout() {
  const { user } = useAuthStore();

  // Get user's primary role (first membership)
  const role = user?.memberships?.[0]?.role || 'TENANT';

  // Select dashboard based on role
  const getDashboardComponent = () => {
    switch (role) {
      case 'PROPERTY_OWNER':
        return <OwnerDashboard />;
      case 'PROPERTY_MANAGER':
        return <ManagerDashboard />;
      case 'REAL_ESTATE_AGENT':
        return <AgentDashboard />;
      case 'TENANT':
      default:
        return <TenantDashboard />;
    }
  };

  return (
    <div className="flex h-screen bg-gray-100">
      <Sidebar role={role} />

      <main className="flex-1 overflow-auto">
        <Routes>
          <Route path="/dashboard" element={getDashboardComponent()} />

          {/* Owner/Manager routes */}
          {(role === 'PROPERTY_OWNER' || role === 'PROPERTY_MANAGER') && (
            <>
              <Route path="/properties" element={<PropertiesPage />} />
              <Route path="/properties/:id" element={<PropertyDetailPage />} />
              <Route path="/rooms" element={<RoomsPage />} />
              <Route path="/tickets" element={<TicketsPage />} />
              <Route path="/tickets/:id" element={<TicketDetailPage />} />
              <Route path="/tenants" element={<TenantsPage />} />
            </>
          )}

          {/* Owner only routes */}
          {role === 'PROPERTY_OWNER' && (
            <Route path="/vacancies" element={<VacanciesPage />} />
          )}

          {/* Agent routes */}
          {role === 'REAL_ESTATE_AGENT' && (
            <>
              <Route path="/vacancies" element={<VacanciesPage />} />
            </>
          )}

          {/* Common routes */}
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/profile" element={<ProfilePage />} />

          {/* Fallback */}
          <Route path="*" element={getDashboardComponent()} />
        </Routes>
      </main>
    </div>
  );
}
```

### Step 2: Update sidebar with role-based navigation

Update file: `frontend/src/components/sidebar.tsx`

```tsx
import { Link, useLocation } from 'react-router-dom';
import { useAuthStore } from '../stores/auth.store';
import {
  Home,
  Building2,
  DoorOpen,
  Users,
  Ticket,
  LogOut,
  Settings,
  User,
  Megaphone,
  TrendingUp,
  Search,
} from 'lucide-react';
import { cn } from '../lib/utils';

interface SidebarProps {
  role: string;
}

export function Sidebar({ role }: SidebarProps) {
  const location = useLocation();
  const { user, logout } = useAuthStore();

  const getNavItems = () => {
    const baseItems = [
      { name: 'Dashboard', href: '/dashboard', icon: Home },
    ];

    switch (role) {
      case 'PROPERTY_OWNER':
        return [
          ...baseItems,
          { name: 'Properties', href: '/properties', icon: Building2 },
          { name: 'Rooms', href: '/rooms', icon: DoorOpen },
          { name: 'Tenants', href: '/tenants', icon: Users },
          { name: 'Tickets', href: '/tickets', icon: Ticket },
          { name: 'Vacancies', href: '/vacancies', icon: Megaphone },
        ];

      case 'PROPERTY_MANAGER':
        return [
          ...baseItems,
          { name: 'Properties', href: '/properties', icon: Building2 },
          { name: 'Rooms', href: '/rooms', icon: DoorOpen },
          { name: 'Tenants', href: '/tenants', icon: Users },
          { name: 'Tickets', href: '/tickets', icon: Ticket },
        ];

      case 'REAL_ESTATE_AGENT':
        return [
          ...baseItems,
          { name: 'Browse Vacancies', href: '/vacancies', icon: Search },
          { name: 'My Bids', href: '/bids', icon: TrendingUp },
        ];

      case 'TENANT':
      default:
        return [
          ...baseItems,
          { name: 'My Tenancy', href: '/tenancy', icon: DoorOpen },
          { name: 'Tickets', href: '/tickets', icon: Ticket },
        ];
    }
  };

  const navItems = getNavItems();

  const handleLogout = () => {
    logout();
    window.location.href = '/login';
  };

  return (
    <aside className="w-64 bg-white border-r border-gray-200 flex flex-col">
      {/* Logo */}
      <div className="p-4 border-b">
        <Link to="/dashboard" className="flex items-center gap-2">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
            <Building2 className="w-5 h-5 text-white" />
          </div>
          <span className="text-xl font-bold text-gray-900">Tenancy 360</span>
        </Link>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.href ||
            location.pathname.startsWith(item.href + '/');

          return (
            <Link
              key={item.name}
              to={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                isActive
                  ? 'bg-blue-50 text-blue-600'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900',
              )}
            >
              <Icon className="w-5 h-5" />
              {item.name}
            </Link>
          );
        })}
      </nav>

      {/* User section */}
      <div className="p-4 border-t">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center">
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.fullName}
                className="w-full h-full rounded-full object-cover"
              />
            ) : (
              <User className="w-5 h-5 text-gray-500" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">
              {user?.fullName || 'User'}
            </p>
            <p className="text-xs text-gray-500 truncate">{user?.email}</p>
          </div>
        </div>

        <div className="space-y-1">
          <Link
            to="/profile"
            className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-50"
          >
            <User className="w-4 h-4" />
            Profile
          </Link>
          <Link
            to="/settings"
            className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-50"
          >
            <Settings className="w-4 h-4" />
            Settings
          </Link>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </div>
    </aside>
  );
}
```

### Step 3: Create owner dashboard

Update file: `frontend/src/pages/owner-dashboard.tsx`

```tsx
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { StatCard } from '../components/stat-card';
import { PropertyCard } from '../components/property-card';
import { Building2, Users, DoorOpen, AlertCircle, TrendingUp } from 'lucide-react';

export function OwnerDashboard() {
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: async () => {
      // Aggregate stats from properties
      const { data } = await api.get('/properties');
      const properties = data.properties || [];

      let totalRooms = 0;
      let occupiedRooms = 0;
      let totalDue = 0;
      let totalPaid = 0;

      for (const prop of properties) {
        totalRooms += prop._count?.rooms || 0;
        // Would need more detailed stats endpoint
      }

      return {
        totalProperties: properties.length,
        totalRooms,
        occupiedRooms,
        totalDue,
        totalPaid,
      };
    },
  });

  const { data: propertiesData } = useQuery({
    queryKey: ['properties', { limit: 4 }],
    queryFn: async () => {
      const { data } = await api.get('/properties', { params: { limit: 4 } });
      return data;
    },
  });

  const { data: ticketsData } = useQuery({
    queryKey: ['tickets', { status: 'NEW', limit: 5 }],
    queryFn: async () => {
      const { data } = await api.get('/tickets', {
        params: { status: 'NEW', limit: 5 },
      });
      return data;
    },
  });

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500">Welcome back! Here's your property overview.</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Properties"
          value={stats?.totalProperties || 0}
          icon={<Building2 className="w-5 h-5" />}
          color="blue"
        />
        <StatCard
          title="Total Rooms"
          value={stats?.totalRooms || 0}
          icon={<DoorOpen className="w-5 h-5" />}
          color="green"
        />
        <StatCard
          title="Open Tickets"
          value={ticketsData?.pagination?.total || 0}
          icon={<AlertCircle className="w-5 h-5" />}
          color="yellow"
        />
        <StatCard
          title="Collection Rate"
          value={stats?.totalDue > 0
            ? `${Math.round((stats.totalPaid / stats.totalDue) * 100)}%`
            : '0%'}
          icon={<TrendingUp className="w-5 h-5" />}
          color="purple"
        />
      </div>

      {/* Recent Properties */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Your Properties</h2>
          <a href="/properties" className="text-blue-600 text-sm hover:underline">
            View all
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {propertiesData?.properties?.map((property: any) => (
            <PropertyCard key={property.id} property={property} />
          ))}

          {(!propertiesData?.properties || propertiesData.properties.length === 0) && (
            <div className="col-span-full text-center py-8 text-gray-500">
              No properties yet.{' '}
              <a href="/properties" className="text-blue-600 hover:underline">
                Add your first property
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Recent Tickets */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">New Tickets</h2>
          <a href="/tickets" className="text-blue-600 text-sm hover:underline">
            View all
          </a>
        </div>

        <div className="bg-white rounded-lg border">
          {ticketsData?.tickets?.length > 0 ? (
            <div className="divide-y">
              {ticketsData.tickets.map((ticket: any) => (
                <a
                  key={ticket.id}
                  href={`/tickets/${ticket.id}`}
                  className="flex items-center justify-between p-4 hover:bg-gray-50"
                >
                  <div>
                    <p className="font-medium text-gray-900">{ticket.title}</p>
                    <p className="text-sm text-gray-500">
                      {ticket.room?.roomNumber} • {ticket.room?.property?.name}
                    </p>
                  </div>
                  <span className="text-xs px-2 py-1 rounded-full bg-yellow-100 text-yellow-700">
                    {ticket.priority}
                  </span>
                </a>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center text-gray-500">No new tickets</div>
          )}
        </div>
      </div>
    </div>
  );
}
```

### Step 4: Create tenant dashboard

Create file: `frontend/src/pages/tenant-dashboard.tsx`

```tsx
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { StatCard } from '../components/stat-card';
import { Calendar, CreditCard, Ticket, Clock } from 'lucide-react';

export function TenantDashboard() {
  const { data: tenancies } = useQuery({
    queryKey: ['my-tenancies'],
    queryFn: async () => {
      const { data } = await api.get('/tenancies/my');
      return data;
    },
  });

  const { data: tickets } = useQuery({
    queryKey: ['my-tickets'],
    queryFn: async () => {
      const { data } = await api.get('/tickets/my');
      return data;
    },
  });

  const activeTenancy = tenancies?.find((t: any) => t.status === 'ACTIVE');

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">My Dashboard</h1>
        <p className="text-gray-500">Welcome to your tenant portal</p>
      </div>

      {activeTenancy ? (
        <>
          {/* Tenancy Info */}
          <div className="bg-white rounded-lg border p-6">
            <h2 className="text-lg font-semibold mb-4">Current Tenancy</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <p className="text-sm text-gray-500">Property</p>
                <p className="font-medium">{activeTenancy.room?.property?.name}</p>
                <p className="text-sm text-gray-600">
                  Room {activeTenancy.room?.roomNumber}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Lease Period</p>
                <p className="font-medium">
                  {new Date(activeTenancy.startDate).toLocaleDateString()} -{' '}
                  {new Date(activeTenancy.endDate).toLocaleDateString()}
                </p>
              </div>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <StatCard
              title="Days Remaining"
              value={activeTenancy.daysRemaining || 0}
              icon={<Clock className="w-5 h-5" />}
              color={activeTenancy.daysRemaining > 30 ? 'green' : 'yellow'}
            />
            <StatCard
              title="Monthly Rent"
              value={`GHS ${activeTenancy.monthlyRent}`}
              icon={<CreditCard className="w-5 h-5" />}
              color="blue"
            />
            <StatCard
              title="Balance Due"
              value={`GHS ${activeTenancy.balance || 0}`}
              icon={<CreditCard className="w-5 h-5" />}
              color={activeTenancy.balance > 0 ? 'red' : 'green'}
            />
            <StatCard
              title="Open Tickets"
              value={tickets?.filter((t: any) => t.status !== 'DONE').length || 0}
              icon={<Ticket className="w-5 h-5" />}
              color="purple"
            />
          </div>

          {/* Recent Tickets */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">My Tickets</h2>
              <a href="/tickets" className="text-blue-600 text-sm hover:underline">
                View all
              </a>
            </div>

            <div className="bg-white rounded-lg border divide-y">
              {tickets?.slice(0, 5).map((ticket: any) => (
                <a
                  key={ticket.id}
                  href={`/tickets/${ticket.id}`}
                  className="flex items-center justify-between p-4 hover:bg-gray-50"
                >
                  <div>
                    <p className="font-medium text-gray-900">{ticket.title}</p>
                    <p className="text-sm text-gray-500">
                      Created {new Date(ticket.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <span
                    className={`text-xs px-2 py-1 rounded-full ${
                      ticket.status === 'DONE'
                        ? 'bg-green-100 text-green-700'
                        : 'bg-yellow-100 text-yellow-700'
                    }`}
                  >
                    {ticket.status.replace('_', ' ')}
                  </span>
                </a>
              )) || (
                <div className="p-8 text-center text-gray-500">No tickets yet</div>
              )}
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white rounded-lg border p-8 text-center">
          <h2 className="text-lg font-semibold text-gray-900 mb-2">
            No Active Tenancy
          </h2>
          <p className="text-gray-500">
            You don't have an active tenancy. Contact your property manager if you
            believe this is an error.
          </p>
        </div>
      )}
    </div>
  );
}
```

### Step 5: Install icons dependency

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/frontend
npm install lucide-react
```

---

## Acceptance Criteria

- [ ] Dashboard shows correct role view
- [ ] Navigation matches user role
- [ ] Stats load from API
- [ ] Recent items display correctly
- [ ] Sidebar highlights active page

---

## Next Work Unit

Proceed to **WU-027: Properties & Rooms UI**
