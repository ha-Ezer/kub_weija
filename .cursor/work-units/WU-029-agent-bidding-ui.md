# WU-029: Agent Vacant Rooms & Bidding UI

## Objective
Implement the agent dashboard UI for browsing vacancies and submitting bids.

## Prerequisites
- WU-028 completed (Tickets Kanban)

## Context
Agents need:
- Public vacancy browser
- Vacancy detail view
- Bid submission form
- My bids management
- Commission tracking

---

## Step-by-Step Instructions

### Step 1: Create agent dashboard

Update file: `frontend/src/pages/agent-dashboard.tsx`

```tsx
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { StatCard } from '../components/stat-card';
import { VacancyCard } from '../components/vacancy-card';
import { TrendingUp, Clock, CheckCircle, DollarSign } from 'lucide-react';
import { Link } from 'react-router-dom';

export function AgentDashboard() {
  const { data: dashboard } = useQuery({
    queryKey: ['agent-dashboard'],
    queryFn: async () => {
      const { data } = await api.get('/agent/dashboard');
      return data;
    },
  });

  const { data: featuredVacancies } = useQuery({
    queryKey: ['featured-vacancies'],
    queryFn: async () => {
      const { data } = await api.get('/public/vacancies/featured', {
        params: { limit: 4 },
      });
      return data;
    },
  });

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Agent Dashboard</h1>
        <p className="text-gray-500">Track your bids and commissions</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard
          title="Pending Bids"
          value={dashboard?.stats?.pendingBids || 0}
          icon={<Clock className="w-5 h-5" />}
          color="blue"
        />
        <StatCard
          title="Total Deals"
          value={dashboard?.stats?.totalDeals || 0}
          icon={<CheckCircle className="w-5 h-5" />}
          color="green"
        />
        <StatCard
          title="This Month"
          value={`GHS ${(dashboard?.stats?.commissionThisMonth || 0).toLocaleString()}`}
          icon={<DollarSign className="w-5 h-5" />}
          color="purple"
        />
        <StatCard
          title="Growth"
          value={`${dashboard?.stats?.commissionGrowth || 0}%`}
          icon={<TrendingUp className="w-5 h-5" />}
          color={dashboard?.stats?.commissionGrowth >= 0 ? 'green' : 'red'}
        />
      </div>

      {/* Recent Activity */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Recent Activity</h2>
          <Link to="/bids" className="text-blue-600 text-sm hover:underline">
            View all bids
          </Link>
        </div>

        <div className="bg-white rounded-lg border divide-y">
          {dashboard?.recentActivity?.length > 0 ? (
            dashboard.recentActivity.map((item: any) => (
              <div
                key={item.id}
                className="flex items-center justify-between p-4"
              >
                <div>
                  <p className="font-medium text-gray-900">
                    {item.room} - {item.property}
                  </p>
                  <p className="text-sm text-gray-500">{item.city}</p>
                </div>
                <div className="text-right">
                  <p className="font-medium">GHS {item.rent.toLocaleString()}</p>
                  <span
                    className={`text-xs px-2 py-1 rounded-full ${
                      item.status === 'ACCEPTED'
                        ? 'bg-green-100 text-green-700'
                        : item.status === 'REJECTED'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-yellow-100 text-yellow-700'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              </div>
            ))
          ) : (
            <div className="p-8 text-center text-gray-500">
              No recent activity. Start bidding on vacancies!
            </div>
          )}
        </div>
      </div>

      {/* Featured Vacancies */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Featured Vacancies</h2>
          <Link to="/vacancies" className="text-blue-600 text-sm hover:underline">
            Browse all
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {featuredVacancies?.map((vacancy: any) => (
            <VacancyCard key={vacancy.id} vacancy={vacancy} />
          ))}

          {(!featuredVacancies || featuredVacancies.length === 0) && (
            <div className="col-span-full text-center py-8 text-gray-500">
              No vacancies available at the moment.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
```

### Step 2: Create vacancies browser page

Create file: `frontend/src/pages/vacancies-page.tsx`

```tsx
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/auth.store';
import { VacancyCard } from '../components/vacancy-card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { Search, SlidersHorizontal } from 'lucide-react';

export function VacanciesPage() {
  const { user } = useAuthStore();
  const role = user?.memberships?.[0]?.role;
  const isAgent = role === 'REAL_ESTATE_AGENT';

  const [filters, setFilters] = useState({
    city: '',
    minRent: '',
    maxRent: '',
    bedrooms: '',
    sortBy: 'newest',
    page: 1,
  });

  const [showFilters, setShowFilters] = useState(false);

  const { data: cities } = useQuery({
    queryKey: ['available-cities'],
    queryFn: async () => {
      const { data } = await api.get('/public/cities');
      return data;
    },
  });

  const { data, isLoading } = useQuery({
    queryKey: ['vacancies', filters],
    queryFn: async () => {
      const params: any = { ...filters };
      Object.keys(params).forEach(
        (key) => params[key] === '' && delete params[key],
      );

      const endpoint = isAgent ? '/public/vacancies' : '/vacancies/manage';
      const { data } = await api.get(endpoint, {
        params: isAgent ? params : { organizationId: user?.memberships?.[0]?.organizationId },
      });
      return data;
    },
  });

  const vacancies = data?.vacancies || [];
  const pagination = data?.pagination;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {isAgent ? 'Browse Vacancies' : 'Manage Vacancies'}
          </h1>
          <p className="text-gray-500">
            {isAgent
              ? 'Find available rooms and submit bids'
              : 'Manage your advertised vacancies'}
          </p>
        </div>
      </div>

      {/* Filters */}
      {isAgent && (
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input placeholder="Search vacancies..." className="pl-10" />
            </div>

            <Button
              variant="outline"
              onClick={() => setShowFilters(!showFilters)}
            >
              <SlidersHorizontal className="w-4 h-4 mr-2" />
              Filters
            </Button>
          </div>

          {showFilters && (
            <div className="bg-white rounded-lg border p-4 grid grid-cols-2 md:grid-cols-5 gap-4">
              <div>
                <label className="text-sm font-medium">City</label>
                <Select
                  value={filters.city}
                  onValueChange={(v) => setFilters({ ...filters, city: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All cities" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All cities</SelectItem>
                    {cities?.map((city: string) => (
                      <SelectItem key={city} value={city}>
                        {city}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-sm font-medium">Min Rent</label>
                <Input
                  type="number"
                  placeholder="Min"
                  value={filters.minRent}
                  onChange={(e) =>
                    setFilters({ ...filters, minRent: e.target.value })
                  }
                />
              </div>

              <div>
                <label className="text-sm font-medium">Max Rent</label>
                <Input
                  type="number"
                  placeholder="Max"
                  value={filters.maxRent}
                  onChange={(e) =>
                    setFilters({ ...filters, maxRent: e.target.value })
                  }
                />
              </div>

              <div>
                <label className="text-sm font-medium">Bedrooms</label>
                <Select
                  value={filters.bedrooms}
                  onValueChange={(v) => setFilters({ ...filters, bedrooms: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Any" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Any</SelectItem>
                    <SelectItem value="1">1+</SelectItem>
                    <SelectItem value="2">2+</SelectItem>
                    <SelectItem value="3">3+</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-sm font-medium">Sort By</label>
                <Select
                  value={filters.sortBy}
                  onValueChange={(v) => setFilters({ ...filters, sortBy: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="newest">Newest</SelectItem>
                    <SelectItem value="rent_asc">Price: Low to High</SelectItem>
                    <SelectItem value="rent_desc">Price: High to Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Vacancies Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-64 bg-gray-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : vacancies.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {vacancies.map((vacancy: any) => (
            <VacancyCard key={vacancy.id} vacancy={vacancy} isAgent={isAgent} />
          ))}
        </div>
      ) : (
        <div className="text-center py-12">
          <p className="text-gray-500 mb-4">No vacancies found</p>
        </div>
      )}

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex justify-center gap-2">
          <Button
            variant="outline"
            disabled={filters.page <= 1}
            onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
          >
            Previous
          </Button>
          <span className="flex items-center px-4">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <Button
            variant="outline"
            disabled={filters.page >= pagination.totalPages}
            onClick={() => setFilters({ ...filters, page: filters.page + 1 })}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
```

### Step 3: Create vacancy card component

Create file: `frontend/src/components/vacancy-card.tsx`

```tsx
import { Link } from 'react-router-dom';
import { Badge } from './ui/badge';
import { Bed, Bath, Maximize, MapPin } from 'lucide-react';

interface VacancyCardProps {
  vacancy: {
    id: string;
    askingRent: number;
    agentCommission: number;
    isCommissionPercentage: boolean;
    room: {
      id: string;
      roomNumber: string;
      bedrooms: number;
      bathrooms?: number;
      sizeSqm?: number;
      images: string[];
      property: {
        name: string;
        city: string;
      };
    };
  };
  isAgent?: boolean;
}

export function VacancyCard({ vacancy, isAgent = true }: VacancyCardProps) {
  const commission = vacancy.isCommissionPercentage
    ? `${vacancy.agentCommission}%`
    : `GHS ${vacancy.agentCommission}`;

  return (
    <Link
      to={isAgent ? `/vacancies/${vacancy.id}` : `/vacancies/manage/${vacancy.id}`}
      className="block bg-white rounded-lg border overflow-hidden hover:shadow-md transition-shadow"
    >
      {/* Image */}
      <div className="aspect-video bg-gray-100 relative">
        {vacancy.room.images?.[0] ? (
          <img
            src={vacancy.room.images[0]}
            alt={vacancy.room.property.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-400">
            No image
          </div>
        )}

        {isAgent && (
          <Badge className="absolute top-2 right-2 bg-green-500">
            {commission} commission
          </Badge>
        )}
      </div>

      {/* Content */}
      <div className="p-4">
        <div className="flex items-start justify-between mb-2">
          <div>
            <h3 className="font-semibold text-gray-900">
              {vacancy.room.property.name}
            </h3>
            <p className="text-sm text-gray-500 flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              {vacancy.room.property.city}
            </p>
          </div>
          <p className="font-bold text-blue-600">
            GHS {vacancy.askingRent.toLocaleString()}
            <span className="text-xs text-gray-400 font-normal">/mo</span>
          </p>
        </div>

        {/* Features */}
        <div className="flex items-center gap-4 text-sm text-gray-600">
          <span className="flex items-center gap-1">
            <Bed className="w-4 h-4" />
            {vacancy.room.bedrooms} bed
          </span>
          {vacancy.room.bathrooms && (
            <span className="flex items-center gap-1">
              <Bath className="w-4 h-4" />
              {vacancy.room.bathrooms} bath
            </span>
          )}
          {vacancy.room.sizeSqm && (
            <span className="flex items-center gap-1">
              <Maximize className="w-4 h-4" />
              {vacancy.room.sizeSqm} sqm
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
```

### Step 4: Create bid submission modal

Create file: `frontend/src/components/modals/submit-bid-modal.tsx`

```tsx
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { Alert, AlertDescription } from '../ui/alert';

interface SubmitBidModalProps {
  open: boolean;
  onClose: () => void;
  vacancy: {
    id: string;
    askingRent: number;
    agentCommission: number;
    isCommissionPercentage: boolean;
    room: { roomNumber: string; property: { name: string } };
  };
}

export function SubmitBidModal({ open, onClose, vacancy }: SubmitBidModalProps) {
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState({
    proposedRent: vacancy.askingRent,
    proposedMoveIn: '',
    proposedDeposit: 0,
    proposedLeaseTerm: 12,
    tenantDescription: '',
    notes: '',
  });
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: (data: any) =>
      api.post('/bids', { ...data, vacancyAdId: vacancy.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agent-dashboard'] });
      onClose();
    },
    onError: (err: any) => {
      setError(err.response?.data?.message || 'Failed to submit bid');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    mutation.mutate(formData);
  };

  const commission = vacancy.isCommissionPercentage
    ? (formData.proposedRent * vacancy.agentCommission) / 100
    : vacancy.agentCommission;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Submit Bid</DialogTitle>
        </DialogHeader>

        <div className="mb-4 p-3 bg-gray-50 rounded-lg">
          <p className="font-medium">{vacancy.room.property.name}</p>
          <p className="text-sm text-gray-500">Room {vacancy.room.roomNumber}</p>
          <p className="text-sm text-gray-500">
            Asking: GHS {vacancy.askingRent.toLocaleString()}/month
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="proposedRent">Proposed Rent (GHS)</Label>
              <Input
                id="proposedRent"
                type="number"
                value={formData.proposedRent}
                onChange={(e) =>
                  setFormData({ ...formData, proposedRent: Number(e.target.value) })
                }
                required
              />
            </div>
            <div>
              <Label htmlFor="proposedMoveIn">Proposed Move-in</Label>
              <Input
                id="proposedMoveIn"
                type="date"
                value={formData.proposedMoveIn}
                onChange={(e) =>
                  setFormData({ ...formData, proposedMoveIn: e.target.value })
                }
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="proposedDeposit">Deposit (GHS)</Label>
              <Input
                id="proposedDeposit"
                type="number"
                value={formData.proposedDeposit}
                onChange={(e) =>
                  setFormData({ ...formData, proposedDeposit: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <Label htmlFor="proposedLeaseTerm">Lease Term (months)</Label>
              <Input
                id="proposedLeaseTerm"
                type="number"
                value={formData.proposedLeaseTerm}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    proposedLeaseTerm: Number(e.target.value),
                  })
                }
              />
            </div>
          </div>

          <div>
            <Label htmlFor="tenantDescription">About the Tenant</Label>
            <Textarea
              id="tenantDescription"
              value={formData.tenantDescription}
              onChange={(e) =>
                setFormData({ ...formData, tenantDescription: e.target.value })
              }
              placeholder="Brief description of the prospective tenant..."
              rows={3}
            />
          </div>

          <div>
            <Label htmlFor="notes">Additional Notes</Label>
            <Textarea
              id="notes"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Any other information..."
              rows={2}
            />
          </div>

          <div className="p-3 bg-green-50 rounded-lg">
            <p className="text-sm text-green-700">
              Your potential commission: <strong>GHS {commission.toLocaleString()}</strong>
              {vacancy.isCommissionPercentage && ` (${vacancy.agentCommission}%)`}
            </p>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Submitting...' : 'Submit Bid'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
```

---

## Acceptance Criteria

- [ ] Agent dashboard shows stats
- [ ] Vacancies browsable with filters
- [ ] Vacancy cards show key info
- [ ] Bid submission works
- [ ] Commission calculated correctly

---

## Next Work Unit

Proceed to **WU-030: Final Integration & Testing**
