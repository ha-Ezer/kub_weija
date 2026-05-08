# WU-028: Tickets Kanban Board

## Objective
Implement the Kanban-style ticket board from the Figma export with drag-and-drop functionality.

## Prerequisites
- WU-027 completed (Properties & Rooms UI)

## Context
The ticket board shows tickets grouped by status columns:
- New
- In Progress
- Blocked
- In Review
- Done

Tickets can be dragged between columns to update status.

---

## Step-by-Step Instructions

### Step 1: Install drag-and-drop library

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/frontend
npm install @hello-pangea/dnd
```

### Step 2: Create tickets page with Kanban board

Update file: `frontend/src/pages/tickets-page.tsx`

```tsx
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { api } from '../lib/api';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import { Plus, Search, Filter, LayoutGrid, List } from 'lucide-react';
import { CreateTicketModal } from '../components/modals/create-ticket-modal';
import { TicketCard } from '../components/ticket-card';

const COLUMNS = [
  { id: 'NEW', title: 'New', color: 'bg-gray-100' },
  { id: 'IN_PROGRESS', title: 'In Progress', color: 'bg-blue-100' },
  { id: 'BLOCKED', title: 'Blocked', color: 'bg-red-100' },
  { id: 'IN_REVIEW', title: 'In Review', color: 'bg-yellow-100' },
  { id: 'DONE', title: 'Done', color: 'bg-green-100' },
];

export function TicketsPage() {
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'kanban' | 'list'>('kanban');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('');

  const queryClient = useQueryClient();

  const { data: groupedTickets, isLoading } = useQuery({
    queryKey: ['tickets-grouped', selectedPropertyId],
    queryFn: async () => {
      if (!selectedPropertyId) {
        // Get first property if none selected
        const propsResponse = await api.get('/properties', { params: { limit: 1 } });
        const firstProp = propsResponse.data.properties?.[0];
        if (firstProp) {
          setSelectedPropertyId(firstProp.id);
          const { data } = await api.get('/tickets/grouped', {
            params: { propertyId: firstProp.id },
          });
          return data;
        }
        return { NEW: [], IN_PROGRESS: [], BLOCKED: [], IN_REVIEW: [], DONE: [] };
      }
      const { data } = await api.get('/tickets/grouped', {
        params: { propertyId: selectedPropertyId },
      });
      return data;
    },
  });

  const { data: properties } = useQuery({
    queryKey: ['properties-simple'],
    queryFn: async () => {
      const { data } = await api.get('/properties');
      return data.properties || [];
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ ticketId, status }: { ticketId: string; status: string }) =>
      api.patch(`/tickets/${ticketId}/status`, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tickets-grouped'] });
    },
  });

  const handleDragEnd = (result: DropResult) => {
    const { destination, source, draggableId } = result;

    if (!destination) return;
    if (
      destination.droppableId === source.droppableId &&
      destination.index === source.index
    ) {
      return;
    }

    // Update status
    updateStatusMutation.mutate({
      ticketId: draggableId,
      status: destination.droppableId,
    });
  };

  if (view === 'list') {
    return (
      <div className="p-6 space-y-6">
        <TicketListView
          tickets={Object.values(groupedTickets || {}).flat()}
          onViewChange={() => setView('kanban')}
        />
      </div>
    );
  }

  return (
    <div className="p-6 h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Tickets</h1>
          <p className="text-gray-500">Manage maintenance requests</p>
        </div>
        <Button onClick={() => setIsCreateOpen(true)}>
          <Plus className="w-4 h-4 mr-2" />
          New Ticket
        </Button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-4 mb-6">
        <select
          value={selectedPropertyId}
          onChange={(e) => setSelectedPropertyId(e.target.value)}
          className="border rounded-lg px-3 py-2 text-sm"
        >
          <option value="">Select Property</option>
          {properties?.map((prop: any) => (
            <option key={prop.id} value={prop.id}>
              {prop.name}
            </option>
          ))}
        </select>

        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            placeholder="Search tickets..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>

        <div className="flex items-center gap-1 border rounded-lg p-1">
          <button
            onClick={() => setView('kanban')}
            className={`p-2 rounded ${view === 'kanban' ? 'bg-gray-100' : ''}`}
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

      {/* Kanban Board */}
      {isLoading ? (
        <div className="flex gap-4 overflow-x-auto flex-1">
          {COLUMNS.map((col) => (
            <div key={col.id} className="w-72 flex-shrink-0 bg-gray-100 rounded-lg p-4">
              <div className="h-6 w-24 bg-gray-200 rounded animate-pulse mb-4" />
              <div className="space-y-3">
                {[1, 2].map((i) => (
                  <div key={i} className="h-24 bg-white rounded animate-pulse" />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <DragDropContext onDragEnd={handleDragEnd}>
          <div className="flex gap-4 overflow-x-auto flex-1 pb-4">
            {COLUMNS.map((column) => (
              <div
                key={column.id}
                className={`w-72 flex-shrink-0 ${column.color} rounded-lg p-4`}
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-gray-700">{column.title}</h3>
                  <Badge variant="secondary">
                    {groupedTickets?.[column.id]?.length || 0}
                  </Badge>
                </div>

                <Droppable droppableId={column.id}>
                  {(provided, snapshot) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                      className={`space-y-3 min-h-[200px] ${
                        snapshot.isDraggingOver ? 'bg-gray-200/50 rounded-lg' : ''
                      }`}
                    >
                      {groupedTickets?.[column.id]?.map(
                        (ticket: any, index: number) => (
                          <Draggable
                            key={ticket.id}
                            draggableId={ticket.id}
                            index={index}
                          >
                            {(provided, snapshot) => (
                              <div
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                {...provided.dragHandleProps}
                              >
                                <TicketCard
                                  ticket={ticket}
                                  isDragging={snapshot.isDragging}
                                />
                              </div>
                            )}
                          </Draggable>
                        ),
                      )}
                      {provided.placeholder}
                    </div>
                  )}
                </Droppable>
              </div>
            ))}
          </div>
        </DragDropContext>
      )}

      <CreateTicketModal
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSuccess={() => {
          setIsCreateOpen(false);
          queryClient.invalidateQueries({ queryKey: ['tickets-grouped'] });
        }}
      />
    </div>
  );
}

function TicketListView({
  tickets,
  onViewChange,
}: {
  tickets: any[];
  onViewChange: () => void;
}) {
  return (
    <div className="bg-white rounded-lg border">
      <div className="p-4 border-b flex justify-between items-center">
        <h2 className="font-semibold">All Tickets</h2>
        <Button variant="outline" size="sm" onClick={onViewChange}>
          <LayoutGrid className="w-4 h-4 mr-2" />
          Kanban View
        </Button>
      </div>
      <div className="divide-y">
        {tickets.map((ticket) => (
          <a
            key={ticket.id}
            href={`/tickets/${ticket.id}`}
            className="flex items-center justify-between p-4 hover:bg-gray-50"
          >
            <div>
              <p className="font-medium">{ticket.title}</p>
              <p className="text-sm text-gray-500">
                {ticket.room?.roomNumber} • {ticket.room?.property?.name}
              </p>
            </div>
            <div className="flex items-center gap-4">
              <Badge>{ticket.priority}</Badge>
              <Badge variant="outline">{ticket.status.replace('_', ' ')}</Badge>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
```

### Step 3: Create ticket card component

Create file: `frontend/src/components/ticket-card.tsx`

```tsx
import { Link } from 'react-router-dom';
import { Badge } from './ui/badge';
import { MessageSquare, AlertTriangle, Clock } from 'lucide-react';

interface TicketCardProps {
  ticket: {
    id: string;
    title: string;
    priority: string;
    createdAt: string;
    room?: { roomNumber: string };
    createdBy?: { fullName: string };
    _count?: { comments: number };
  };
  isDragging?: boolean;
}

export function TicketCard({ ticket, isDragging }: TicketCardProps) {
  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'URGENT':
        return 'bg-red-100 text-red-700';
      case 'HIGH':
        return 'bg-orange-100 text-orange-700';
      case 'MEDIUM':
        return 'bg-yellow-100 text-yellow-700';
      case 'LOW':
        return 'bg-gray-100 text-gray-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <Link
      to={`/tickets/${ticket.id}`}
      className={`block bg-white rounded-lg border p-3 shadow-sm hover:shadow-md transition-shadow ${
        isDragging ? 'shadow-lg rotate-2' : ''
      }`}
    >
      <div className="flex items-start justify-between mb-2">
        <p className="font-medium text-gray-900 text-sm line-clamp-2">
          {ticket.title}
        </p>
        {ticket.priority === 'URGENT' && (
          <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0 ml-2" />
        )}
      </div>

      <p className="text-xs text-gray-500 mb-3">
        {ticket.room?.roomNumber || 'No room'}
      </p>

      <div className="flex items-center justify-between">
        <Badge className={`text-xs ${getPriorityColor(ticket.priority)}`}>
          {ticket.priority}
        </Badge>

        <div className="flex items-center gap-3 text-xs text-gray-400">
          {ticket._count?.comments > 0 && (
            <span className="flex items-center gap-1">
              <MessageSquare className="w-3 h-3" />
              {ticket._count.comments}
            </span>
          )}
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {new Date(ticket.createdAt).toLocaleDateString()}
          </span>
        </div>
      </div>
    </Link>
  );
}
```

### Step 4: Create ticket modal

Create file: `frontend/src/components/modals/create-ticket-modal.tsx`

```tsx
import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select';

interface CreateTicketModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  defaultRoomId?: string;
}

export function CreateTicketModal({
  open,
  onClose,
  onSuccess,
  defaultRoomId,
}: CreateTicketModalProps) {
  const [formData, setFormData] = useState({
    roomId: defaultRoomId || '',
    title: '',
    description: '',
    priority: 'MEDIUM',
  });

  const { data: rooms } = useQuery({
    queryKey: ['rooms-simple'],
    queryFn: async () => {
      const { data } = await api.get('/rooms', { params: { limit: 100 } });
      return data.rooms || [];
    },
    enabled: open,
  });

  const mutation = useMutation({
    mutationFn: (data: typeof formData) => api.post('/tickets', data),
    onSuccess: () => {
      setFormData({
        roomId: defaultRoomId || '',
        title: '',
        description: '',
        priority: 'MEDIUM',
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
          <DialogTitle>Create New Ticket</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="roomId">Room</Label>
            <Select
              value={formData.roomId}
              onValueChange={(value) => setFormData({ ...formData, roomId: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select room" />
              </SelectTrigger>
              <SelectContent>
                {rooms?.map((room: any) => (
                  <SelectItem key={room.id} value={room.id}>
                    {room.roomNumber} - {room.property?.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="title">Title</Label>
            <Input
              id="title"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="Brief description of the issue"
              required
            />
          </div>

          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) =>
                setFormData({ ...formData, description: e.target.value })
              }
              placeholder="Detailed description of the issue..."
              rows={4}
            />
          </div>

          <div>
            <Label htmlFor="priority">Priority</Label>
            <Select
              value={formData.priority}
              onValueChange={(value) =>
                setFormData({ ...formData, priority: value })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="LOW">Low</SelectItem>
                <SelectItem value="MEDIUM">Medium</SelectItem>
                <SelectItem value="HIGH">High</SelectItem>
                <SelectItem value="URGENT">Urgent</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Creating...' : 'Create Ticket'}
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

- [ ] Kanban columns display correctly
- [ ] Drag and drop updates ticket status
- [ ] Status update persists to API
- [ ] List view toggle works
- [ ] Create ticket modal works
- [ ] Priority colors display correctly

---

## Next Work Unit

Proceed to **WU-029: Agent Vacant Rooms & Bidding UI**
