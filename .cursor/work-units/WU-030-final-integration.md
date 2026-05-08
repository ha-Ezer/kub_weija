# WU-030: Final Integration & Testing

## Objective
Complete the integration between frontend and backend, add final polish, and ensure all features work together.

## Prerequisites
- All previous work units completed (WU-001 through WU-029)

## Context
This final work unit brings everything together:
- Ensure all API endpoints connect properly
- Add loading states and error handling
- Test user flows end-to-end
- Add any missing pieces
- Document deployment steps

---

## Step-by-Step Instructions

### Step 1: Update frontend API client error handling

Update file: `frontend/src/lib/api.ts`

```typescript
import axios, { AxiosError } from 'axios';
import { useAuthStore } from '../stores/auth.store';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
  timeout: 30000,
});

// Request interceptor
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Response interceptor with token refresh
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as any;

    // Handle 401 errors
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      const refreshToken = localStorage.getItem('refreshToken');

      if (refreshToken) {
        try {
          const { data } = await axios.post(
            `${api.defaults.baseURL}/auth/refresh`,
            { refreshToken },
          );

          localStorage.setItem('accessToken', data.accessToken);
          localStorage.setItem('refreshToken', data.refreshToken);

          originalRequest.headers.Authorization = `Bearer ${data.accessToken}`;
          return api(originalRequest);
        } catch (refreshError) {
          // Refresh failed, logout user
          useAuthStore.getState().logout();
          window.location.href = '/login';
        }
      } else {
        useAuthStore.getState().logout();
        window.location.href = '/login';
      }
    }

    return Promise.reject(error);
  },
);

export { api };
```

### Step 2: Create global error boundary

Create file: `frontend/src/components/error-boundary.tsx`

```tsx
import { Component, ErrorInfo, ReactNode } from 'react';
import { Button } from './ui/button';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
          <div className="max-w-md text-center">
            <h1 className="text-2xl font-bold text-gray-900 mb-2">
              Something went wrong
            </h1>
            <p className="text-gray-500 mb-4">
              We're sorry, but something unexpected happened.
            </p>
            <Button onClick={() => window.location.reload()}>
              Refresh Page
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
```

### Step 3: Create notification bell component

Create file: `frontend/src/components/notification-bell.tsx`

```tsx
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Bell } from 'lucide-react';
import { Button } from './ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from './ui/popover';

export function NotificationBell() {
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);

  const { data: count } = useQuery({
    queryKey: ['notifications-count'],
    queryFn: async () => {
      const { data } = await api.get('/notifications/count');
      return data.count;
    },
    refetchInterval: 30000, // Poll every 30 seconds
  });

  const { data: notifications } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const { data } = await api.get('/notifications', {
        params: { unreadOnly: 'true' },
      });
      return data;
    },
    enabled: isOpen,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => api.post(`/notifications/${id}/read`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-count'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => api.post('/notifications/read-all'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-count'] });
    },
  });

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="w-5 h-5" />
          {count > 0 && (
            <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-xs rounded-full flex items-center justify-center">
              {count > 9 ? '9+' : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-80 p-0" align="end">
        <div className="p-3 border-b flex items-center justify-between">
          <h4 className="font-semibold">Notifications</h4>
          {count > 0 && (
            <button
              onClick={() => markAllReadMutation.mutate()}
              className="text-xs text-blue-600 hover:underline"
            >
              Mark all read
            </button>
          )}
        </div>

        <div className="max-h-80 overflow-y-auto">
          {notifications?.length > 0 ? (
            notifications.map((notification: any) => (
              <div
                key={notification.id}
                className="p-3 border-b hover:bg-gray-50 cursor-pointer"
                onClick={() => {
                  markReadMutation.mutate(notification.id);
                  if (notification.linkUrl) {
                    window.location.href = notification.linkUrl;
                  }
                }}
              >
                <p className="font-medium text-sm">{notification.title}</p>
                <p className="text-xs text-gray-500">{notification.message}</p>
                <p className="text-xs text-gray-400 mt-1">
                  {new Date(notification.createdAt).toLocaleString()}
                </p>
              </div>
            ))
          ) : (
            <div className="p-6 text-center text-gray-500 text-sm">
              No new notifications
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
```

### Step 4: Create deployment scripts

Create file: `backend/Dockerfile`

```dockerfile
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma/

RUN npm ci --only=production

COPY . .

RUN npm run build
RUN npx prisma generate

EXPOSE 3000

CMD ["npm", "run", "start:prod"]
```

Create file: `frontend/Dockerfile`

```dockerfile
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM nginx:alpine

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
```

Create file: `frontend/nginx.conf`

```nginx
server {
    listen 80;
    server_name localhost;
    root /usr/share/nginx/html;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api {
        proxy_pass http://backend:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Create file: `docker-compose.prod.yml`

```yaml
version: '3.8'

services:
  backend:
    build: ./backend
    environment:
      - DATABASE_URL=${DATABASE_URL}
      - JWT_SECRET=${JWT_SECRET}
      - JWT_REFRESH_SECRET=${JWT_REFRESH_SECRET}
      - REDIS_HOST=redis
      - REDIS_PORT=6379
      - RESEND_API_KEY=${RESEND_API_KEY}
      - R2_ENDPOINT=${R2_ENDPOINT}
      - R2_ACCESS_KEY_ID=${R2_ACCESS_KEY_ID}
      - R2_SECRET_ACCESS_KEY=${R2_SECRET_ACCESS_KEY}
      - R2_BUCKET=${R2_BUCKET}
      - R2_PUBLIC_URL=${R2_PUBLIC_URL}
    depends_on:
      - redis
    restart: unless-stopped

  frontend:
    build: ./frontend
    ports:
      - "80:80"
    depends_on:
      - backend
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    volumes:
      - redis-data:/data
    restart: unless-stopped

volumes:
  redis-data:
```

### Step 5: Create end-to-end test checklist

Create file: `E2E_TEST_CHECKLIST.md` in project root:

```markdown
# End-to-End Test Checklist

## Authentication
- [ ] Register new user
- [ ] Login with email/password
- [ ] Login with Google OAuth
- [ ] Logout
- [ ] Password change
- [ ] Token refresh works

## Property Owner Flow
- [ ] Create organization
- [ ] Create property
- [ ] Add rooms to property
- [ ] View property stats
- [ ] Export rooms CSV
- [ ] Invite property manager

## Property Manager Flow
- [ ] Accept manager invitation
- [ ] View assigned properties only
- [ ] Create/update rooms
- [ ] Cannot delete properties

## Tenancy Flow
- [ ] Invite tenant to room
- [ ] Tenant registers via invite
- [ ] Tenancy created correctly
- [ ] Record payment
- [ ] View balance
- [ ] Renew tenancy
- [ ] Terminate tenancy

## Tickets Flow
- [ ] Tenant creates ticket
- [ ] Manager views ticket
- [ ] Drag ticket between statuses
- [ ] Add comment
- [ ] Upload attachment
- [ ] Complete ticket

## Vacancies Flow (Agent)
- [ ] Agent registers/logs in
- [ ] Browse public vacancies
- [ ] Filter vacancies
- [ ] View vacancy detail
- [ ] Submit bid
- [ ] View my bids
- [ ] Owner accepts bid
- [ ] Commission calculated

## Notifications
- [ ] In-app notifications appear
- [ ] Email notifications sent
- [ ] Mark as read works
- [ ] Mark all read works

## Background Jobs
- [ ] Emails queued and sent
- [ ] Vacancy expiration works
- [ ] Tenancy reminders sent

## Data Migration
- [ ] Old users migrated
- [ ] Old rooms migrated
- [ ] Passwords preserved
- [ ] Can login with old credentials
```

### Step 6: Final integration verification

```bash
# 1. Start backend
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
npm run start:dev

# 2. In new terminal, start frontend
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/frontend
npm run dev

# 3. Open browser to http://localhost:5173

# 4. Test each user flow from checklist
```

---

## Deployment Steps

### Railway (Backend)
1. Connect repository to Railway
2. Set environment variables
3. Add PostgreSQL addon
4. Deploy

### Vercel (Frontend)
1. Connect repository to Vercel
2. Set `VITE_API_URL` to Railway backend URL
3. Deploy

### Post-Deployment
1. Run database migrations
2. Run data migration script
3. Verify all endpoints
4. Test email delivery
5. Monitor logs

---

## Acceptance Criteria

- [ ] All API endpoints respond correctly
- [ ] Frontend connects to backend
- [ ] Auth flow complete
- [ ] All CRUD operations work
- [ ] Notifications functional
- [ ] Background jobs run
- [ ] Dockerfiles build
- [ ] E2E tests pass

---

## Summary

Congratulations! You have completed the Tenancy 360 implementation. The system includes:

- **Backend**: NestJS with Prisma, PostgreSQL, Redis, BullMQ
- **Frontend**: React with Vite, TanStack Query, Zustand
- **Features**:
  - Multi-tenant organization management
  - Properties and rooms management
  - Tenancy lifecycle (invite → active → renewal/termination)
  - Maintenance tickets with Kanban workflow
  - Vacancy advertising and agent bidding
  - Email and in-app notifications
  - Comprehensive audit logging
  - Background job processing

The work units can be executed sequentially by an AI agent like Composer for a complete implementation.
