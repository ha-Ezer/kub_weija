# WU-027: Properties & Rooms UI

## Objective
Implement properties listing and room management UI with CRUD operations.

## Prerequisites
- WU-026 completed (Dashboard)

## Context
Properties and rooms are the core data entities. The UI should support:
- List/grid view of properties
- Property detail with rooms table
- Room status visualization
- CRUD modals

---

## Step-by-Step Instructions

### Step 1: Create properties page

Create file: `frontend/src/pages/properties-page.tsx`

```tsx
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { PropertyCard } from '../components/property-card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Plus, Search, LayoutGrid, List } from 'lucide-react';
import { CreatePropertyModal } from '../components/modals/create-property-modal';

export function PropertiesPage() {
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['properties', { search }],
    queryFn: async () => {
      const { data } = await api.get('/properties', { params: { search } });
      return data;
    },
  });

  const properties = data?.properties || [];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Properties</h1>
          <p className="text-gray-500">Manage your properties and buildings</p>
        </div>
        <Button onClick={() => setIsCreateOpen(true)}>
          <Plus className="w-4 h-4 mr-2" />
          Add Property
        </Button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            placeholder="Search properties..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>

        <div className="flex items-center gap-1 border rounded-lg p-1">
          <button
            onClick={() => setView('grid')}
            className={`p-2 rounded ${view === 'grid' ? 'bg-gray-100' : ''}`}
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            onClick={() => setView('list')}
            className={`p-2 rounded ${view === 'list' ? 'bg-gray-100' : ''}`}
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Properties Grid/List */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-48 bg-gray-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : properties.length > 0 ? (
        <div
          className={
            view === 'grid'
              ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'
              : 'space-y-4'
          }
        >
          {properties.map((property: any) => (
            <PropertyCard key={property.id} property={property} variant={view} />
          ))}
        </div>
      ) : (
        <div className="text-center py-12">
          <p className="text-gray-500 mb-4">No properties found</p>
          <Button onClick={() => setIsCreateOpen(true)}>
            Add your first property
          </Button>
        </div>
      )}

      {/* Pagination */}
      {data?.pagination && data.pagination.totalPages > 1 && (
        <div className="flex justify-center gap-2">
          {/* Pagination controls */}
        </div>
      )}

      <CreatePropertyModal
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSuccess={() => {
          setIsCreateOpen(false);
          queryClient.invalidateQueries({ queryKey: ['properties'] });
        }}
      />
    </div>
  );
}
```

### Step 2: Create property detail page

Create file: `frontend/src/pages/property-detail-page.tsx`

```tsx
import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { RoomTable } from '../components/room-table';
import { StatCard } from '../components/stat-card';
import { Button } from '../components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import {
  Building2,
  DoorOpen,
  Users,
  TrendingUp,
  Plus,
  Settings,
  ArrowLeft,
} from 'lucide-react';
import { CreateRoomModal } from '../components/modals/create-room-modal';

export function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [isCreateRoomOpen, setIsCreateRoomOpen] = useState(false);

  const { data: property, isLoading } = useQuery({
    queryKey: ['property', id],
    queryFn: async () => {
      const { data } = await api.get(`/properties/${id}`);
      return data;
    },
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-64 bg-gray-200 rounded" />
          <div className="h-4 w-32 bg-gray-200 rounded" />
          <div className="grid grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 bg-gray-200 rounded" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!property) {
    return (
      <div className="p-6 text-center">
        <p className="text-gray-500">Property not found</p>
        <Link to="/properties" className="text-blue-600 hover:underline">
          Back to properties
        </Link>
      </div>
    );
  }

  const stats = property.stats || {};

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <Link
            to="/properties"
            className="text-sm text-gray-500 hover:text-gray-700 flex items-center gap-1 mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to properties
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">{property.name}</h1>
          <p className="text-gray-500">
            {property.address}, {property.city}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm">
            <Settings className="w-4 h-4 mr-2" />
            Settings
          </Button>
          <Button size="sm" onClick={() => setIsCreateRoomOpen(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Add Room
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard
          title="Total Rooms"
          value={stats.totalRooms || 0}
          icon={<DoorOpen className="w-5 h-5" />}
          color="blue"
        />
        <StatCard
          title="Occupied"
          value={stats.occupiedRooms || 0}
          icon={<Users className="w-5 h-5" />}
          color="green"
        />
        <StatCard
          title="Vacant"
          value={stats.vacantRooms || 0}
          icon={<DoorOpen className="w-5 h-5" />}
          color="yellow"
        />
        <StatCard
          title="Occupancy Rate"
          value={`${stats.occupancyRate || 0}%`}
          icon={<TrendingUp className="w-5 h-5" />}
          color="purple"
        />
      </div>

      {/* Tabs */}
      <Tabs defaultValue="rooms">
        <TabsList>
          <TabsTrigger value="rooms">Rooms</TabsTrigger>
          <TabsTrigger value="tenants">Tenants</TabsTrigger>
          <TabsTrigger value="tickets">Tickets</TabsTrigger>
          <TabsTrigger value="managers">Managers</TabsTrigger>
        </TabsList>

        <TabsContent value="rooms" className="mt-4">
          <RoomTable
            rooms={property.rooms || []}
            propertyId={property.id}
            currency={property.organization?.currency || 'GHS'}
          />
        </TabsContent>

        <TabsContent value="tenants" className="mt-4">
          <div className="bg-white rounded-lg border p-4">
            <p className="text-gray-500 text-center py-8">
              Tenant list coming soon
            </p>
          </div>
        </TabsContent>

        <TabsContent value="tickets" className="mt-4">
          <div className="bg-white rounded-lg border p-4">
            <p className="text-gray-500 text-center py-8">
              Tickets list coming soon
            </p>
          </div>
        </TabsContent>

        <TabsContent value="managers" className="mt-4">
          <div className="bg-white rounded-lg border p-4">
            <p className="text-gray-500 text-center py-8">
              Managers list coming soon
            </p>
          </div>
        </TabsContent>
      </Tabs>

      <CreateRoomModal
        open={isCreateRoomOpen}
        onClose={() => setIsCreateRoomOpen(false)}
        propertyId={property.id}
        onSuccess={() => {
          setIsCreateRoomOpen(false);
          queryClient.invalidateQueries({ queryKey: ['property', id] });
        }}
      />
    </div>
  );
}
```

### Step 3: Update room table component

Update file: `frontend/src/components/room-table.tsx`

```tsx
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { MoreHorizontal, Eye, Edit, Trash } from 'lucide-react';

interface Room {
  id: string;
  roomNumber: string;
  bedrooms: number;
  monthlyRent: number;
  currentTenancy?: {
    tenant?: { fullName: string };
    endDate: string;
    totalDue: number;
    totalPaid: number;
  };
  tenancyStatus: string;
  statusColor: string;
  daysRemaining: number | null;
  balance: number;
}

interface RoomTableProps {
  rooms: Room[];
  propertyId: string;
  currency: string;
}

export function RoomTable({ rooms, propertyId, currency }: RoomTableProps) {
  const getStatusBadge = (status: string, color: string) => {
    const variants: Record<string, string> = {
      '#4CAF50': 'bg-green-100 text-green-700',
      '#FFC107': 'bg-yellow-100 text-yellow-700',
      '#FF9800': 'bg-orange-100 text-orange-700',
      '#F44336': 'bg-red-100 text-red-700',
      '#808080': 'bg-gray-100 text-gray-700',
    };

    return (
      <Badge className={variants[color] || variants['#808080']}>
        {status}
      </Badge>
    );
  };

  if (rooms.length === 0) {
    return (
      <div className="bg-white rounded-lg border p-8 text-center">
        <p className="text-gray-500">No rooms in this property yet.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg border overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Room</TableHead>
            <TableHead>Tenant</TableHead>
            <TableHead>End Date</TableHead>
            <TableHead>Days</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Rent</TableHead>
            <TableHead className="text-right">Balance</TableHead>
            <TableHead className="w-10"></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rooms.map((room) => (
            <TableRow key={room.id}>
              <TableCell className="font-medium">{room.roomNumber}</TableCell>
              <TableCell>
                {room.currentTenancy?.tenant?.fullName || (
                  <span className="text-gray-400">Vacant</span>
                )}
              </TableCell>
              <TableCell>
                {room.currentTenancy?.endDate
                  ? new Date(room.currentTenancy.endDate).toLocaleDateString()
                  : '-'}
              </TableCell>
              <TableCell>
                {room.daysRemaining !== null ? room.daysRemaining : '-'}
              </TableCell>
              <TableCell>
                {getStatusBadge(room.tenancyStatus, room.statusColor)}
              </TableCell>
              <TableCell className="text-right">
                {currency} {room.monthlyRent.toLocaleString()}
              </TableCell>
              <TableCell className="text-right">
                <span className={room.balance > 0 ? 'text-red-600' : 'text-green-600'}>
                  {currency} {room.balance.toLocaleString()}
                </span>
              </TableCell>
              <TableCell>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm">
                      <MoreHorizontal className="w-4 h-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link to={`/rooms/${room.id}`}>
                        <Eye className="w-4 h-4 mr-2" />
                        View Details
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem>
                      <Edit className="w-4 h-4 mr-2" />
                      Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem className="text-red-600">
                      <Trash className="w-4 h-4 mr-2" />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
```

### Step 4: Create property modal

Create file: `frontend/src/components/modals/create-property-modal.tsx`

```tsx
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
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

interface CreatePropertyModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function CreatePropertyModal({
  open,
  onClose,
  onSuccess,
}: CreatePropertyModalProps) {
  const [formData, setFormData] = useState({
    name: '',
    address: '',
    city: '',
    description: '',
  });

  const mutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      // Get first organization ID (simplified)
      const orgsResponse = await api.get('/organizations/my');
      const orgId = orgsResponse.data[0]?.id;

      if (!orgId) throw new Error('No organization found');

      return api.post('/properties', { ...data, organizationId: orgId });
    },
    onSuccess: () => {
      setFormData({ name: '', address: '', city: '', description: '' });
      onSuccess();
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate(formData);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add New Property</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="name">Property Name</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="e.g., Sunset Apartments"
              required
            />
          </div>

          <div>
            <Label htmlFor="address">Address</Label>
            <Input
              id="address"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              placeholder="123 Main Street"
            />
          </div>

          <div>
            <Label htmlFor="city">City</Label>
            <Input
              id="city"
              value={formData.city}
              onChange={(e) => setFormData({ ...formData, city: e.target.value })}
              placeholder="Accra"
            />
          </div>

          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Brief description of the property..."
              rows={3}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Creating...' : 'Create Property'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
```

### Step 5: Create room modal

Create file: `frontend/src/components/modals/create-room-modal.tsx`

```tsx
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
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

interface CreateRoomModalProps {
  open: boolean;
  onClose: () => void;
  propertyId: string;
  onSuccess: () => void;
}

export function CreateRoomModal({
  open,
  onClose,
  propertyId,
  onSuccess,
}: CreateRoomModalProps) {
  const [formData, setFormData] = useState({
    roomNumber: '',
    floor: '',
    bedrooms: 1,
    bathrooms: 1,
    monthlyRent: 0,
  });

  const mutation = useMutation({
    mutationFn: (data: typeof formData) =>
      api.post('/rooms', { ...data, propertyId }),
    onSuccess: () => {
      setFormData({
        roomNumber: '',
        floor: '',
        bedrooms: 1,
        bathrooms: 1,
        monthlyRent: 0,
      });
      onSuccess();
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate(formData);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add New Room</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="roomNumber">Room Number</Label>
              <Input
                id="roomNumber"
                value={formData.roomNumber}
                onChange={(e) =>
                  setFormData({ ...formData, roomNumber: e.target.value })
                }
                placeholder="A101"
                required
              />
            </div>
            <div>
              <Label htmlFor="floor">Floor</Label>
              <Input
                id="floor"
                value={formData.floor}
                onChange={(e) => setFormData({ ...formData, floor: e.target.value })}
                placeholder="1"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="bedrooms">Bedrooms</Label>
              <Input
                id="bedrooms"
                type="number"
                min={0}
                value={formData.bedrooms}
                onChange={(e) =>
                  setFormData({ ...formData, bedrooms: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <Label htmlFor="bathrooms">Bathrooms</Label>
              <Input
                id="bathrooms"
                type="number"
                min={0}
                value={formData.bathrooms}
                onChange={(e) =>
                  setFormData({ ...formData, bathrooms: Number(e.target.value) })
                }
              />
            </div>
          </div>

          <div>
            <Label htmlFor="monthlyRent">Monthly Rent (GHS)</Label>
            <Input
              id="monthlyRent"
              type="number"
              min={0}
              value={formData.monthlyRent}
              onChange={(e) =>
                setFormData({ ...formData, monthlyRent: Number(e.target.value) })
              }
              required
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Creating...' : 'Create Room'}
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

- [ ] Properties list with search
- [ ] Grid/list view toggle
- [ ] Property detail with stats
- [ ] Room table with status colors
- [ ] Create property modal works
- [ ] Create room modal works

---

## Next Work Unit

Proceed to **WU-028: Tickets Kanban Board**
