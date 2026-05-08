# WU-024: Frontend Setup - Copy Figma Export

## Objective
Set up the frontend folder by copying and adapting the Figma Make export to work with the new Tenancy 360 backend.

## Prerequisites
- WU-001 through WU-010 completed (backend foundation)
- Figma export available at `/Users/pilgrim_13_1/Downloads/Untitled (2) 2`

## Context
The Figma export contains:
- React + Vite + TypeScript setup
- shadcn/ui components
- Tailwind CSS configuration
- Demo pages (login, dashboard, properties, tickets, agent)

We need to:
1. Copy to `frontend/` folder
2. Update branding to "Tenancy 360"
3. Connect to the real backend API
4. Set up proper auth state management

---

## Step-by-Step Instructions

### Step 1: Copy Figma export to frontend folder

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija

# Copy the Figma export
cp -r "/Users/pilgrim_13_1/Downloads/Untitled (2) 2" ./frontend

# Verify copy
ls frontend/
```

### Step 2: Install dependencies

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/frontend
npm install
```

### Step 3: Add required dependencies

```bash
npm install @tanstack/react-query zustand axios react-router-dom
npm install --save-dev @types/react-router-dom
```

### Step 4: Create API client

Create file: `frontend/src/lib/api.ts`

```typescript
import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor - add auth token
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor - handle token refresh
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    // If 401 and we haven't retried yet
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      const refreshToken = localStorage.getItem('refreshToken');
      if (refreshToken) {
        try {
          const response = await axios.post(`${API_BASE_URL}/auth/refresh`, {
            refreshToken,
          });

          const { accessToken, refreshToken: newRefreshToken } = response.data;
          localStorage.setItem('accessToken', accessToken);
          localStorage.setItem('refreshToken', newRefreshToken);

          originalRequest.headers.Authorization = `Bearer ${accessToken}`;
          return api(originalRequest);
        } catch (refreshError) {
          // Refresh failed - clear tokens and redirect to login
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
          window.location.href = '/login';
          return Promise.reject(refreshError);
        }
      }
    }

    return Promise.reject(error);
  }
);

export default api;
```

### Step 5: Create auth store with Zustand

Create file: `frontend/src/stores/auth.store.ts`

```typescript
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import api from '../lib/api';

interface User {
  id: string;
  email: string;
  fullName: string | null;
  isVerified: boolean;
  isSuperAdmin: boolean;
  memberships?: Array<{
    role: string;
    organization: {
      id: string;
      name: string;
      slug: string;
      currency: string;
    };
  }>;
}

interface AuthState {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  currentOrganizationId: string | null;
  
  // Actions
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName?: string) => Promise<void>;
  logout: () => Promise<void>;
  fetchMe: () => Promise<void>;
  setCurrentOrganization: (orgId: string) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      isLoading: true,
      isAuthenticated: false,
      currentOrganizationId: null,

      login: async (email: string, password: string) => {
        const response = await api.post('/auth/login', { email, password });
        const { user, accessToken, refreshToken } = response.data;

        localStorage.setItem('accessToken', accessToken);
        localStorage.setItem('refreshToken', refreshToken);

        set({
          user,
          isAuthenticated: true,
          currentOrganizationId: user.memberships?.[0]?.organization?.id || null,
        });
      },

      register: async (email: string, password: string, fullName?: string) => {
        const response = await api.post('/auth/register', { email, password, fullName });
        const { user, accessToken, refreshToken } = response.data;

        localStorage.setItem('accessToken', accessToken);
        localStorage.setItem('refreshToken', refreshToken);

        set({
          user,
          isAuthenticated: true,
          currentOrganizationId: null,
        });
      },

      logout: async () => {
        const refreshToken = localStorage.getItem('refreshToken');
        if (refreshToken) {
          try {
            await api.post('/auth/logout', { refreshToken });
          } catch (e) {
            // Ignore logout errors
          }
        }

        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');

        set({
          user: null,
          isAuthenticated: false,
          currentOrganizationId: null,
        });
      },

      fetchMe: async () => {
        set({ isLoading: true });
        try {
          const response = await api.get('/auth/me');
          const user = response.data;

          set({
            user,
            isAuthenticated: true,
            isLoading: false,
            currentOrganizationId:
              get().currentOrganizationId || user.memberships?.[0]?.organization?.id || null,
          });
        } catch (error) {
          set({
            user: null,
            isAuthenticated: false,
            isLoading: false,
          });
        }
      },

      setCurrentOrganization: (orgId: string) => {
        set({ currentOrganizationId: orgId });
      },
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({
        currentOrganizationId: state.currentOrganizationId,
      }),
    }
  )
);
```

### Step 6: Create React Query provider

Create file: `frontend/src/lib/query.ts`

```typescript
import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
```

### Step 7: Update main.tsx

Update `frontend/src/main.tsx`:

```typescript
import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import { queryClient } from './lib/query';
import App from './app/App';
import './styles/index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);
```

### Step 8: Update App.tsx with real routing

Update `frontend/src/app/App.tsx`:

```typescript
import React, { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from '../stores/auth.store';
import { Sidebar, UserRole } from './components/layout/sidebar';
import { LoginPage } from './pages/login-page';
import { RegisterPage } from './pages/register-page';
import { OwnerDashboard } from './pages/owner-dashboard';
import { PropertiesPage } from './pages/properties-page';
import { TicketsPage } from './pages/tickets-page';
import { AgentDashboard } from './pages/agent-dashboard';
import { AuthCallback } from './pages/auth-callback';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, fetchMe } = useAuthStore();

  useEffect(() => {
    const accessToken = localStorage.getItem('accessToken');
    if (accessToken && !isAuthenticated) {
      fetchMe();
    }
  }, []);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function AppLayout() {
  const { user } = useAuthStore();

  // Determine role from user's first membership
  const role: UserRole =
    user?.isSuperAdmin
      ? 'super_admin'
      : (user?.memberships?.[0]?.role?.toLowerCase() as UserRole) || 'property_owner';

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar role={role} userName={user?.fullName || user?.email || 'User'} />
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<OwnerDashboard />} />
        <Route path="/properties" element={<PropertiesPage />} />
        <Route path="/tickets" element={<TicketsPage />} />
        <Route path="/vacant-rooms" element={<AgentDashboard />} />
        <Route path="/my-bids" element={<AgentDashboard />} />
        <Route path="/announcements" element={<OwnerDashboard />} />
        <Route path="/users" element={<OwnerDashboard />} />
        <Route path="/bids" element={<OwnerDashboard />} />
        <Route path="/subscriptions" element={<OwnerDashboard />} />
        <Route path="/my-tenancy" element={<OwnerDashboard />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </div>
  );
}

export default function App() {
  const { isAuthenticated, isLoading, fetchMe } = useAuthStore();

  useEffect(() => {
    const accessToken = localStorage.getItem('accessToken');
    if (accessToken) {
      fetchMe();
    } else {
      useAuthStore.setState({ isLoading: false });
    }
  }, []);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}
```

### Step 9: Update login page to use real auth

Update `frontend/src/app/pages/login-page.tsx`:

```typescript
import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Building2 } from 'lucide-react';
import { useAuthStore } from '../../stores/auth.store';

export function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = () => {
    window.location.href = `${import.meta.env.VITE_API_URL || 'http://localhost:3000/api'}/auth/google`;
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-600">
            <Building2 className="h-6 w-6 text-white" />
          </div>
          <div>
            <CardTitle className="text-2xl">Welcome to Tenancy 360</CardTitle>
            <CardDescription>
              Sign in to manage your properties and tenancies
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-md bg-red-50 p-3 text-sm text-red-600">
                {error}
              </div>
            )}
            <div className="space-y-2">
              <label htmlFor="email" className="text-sm font-medium text-gray-700">
                Email
              </label>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isLoading}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="password" className="text-sm font-medium text-gray-700">
                Password
              </label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={isLoading}
              />
            </div>
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? 'Signing in...' : 'Sign In'}
            </Button>
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-2 text-gray-500">Or continue with</span>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={handleGoogleLogin}
              disabled={isLoading}
            >
              <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  fill="#4285F4"
                />
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                />
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  fill="#EA4335"
                />
              </svg>
              Sign in with Google
            </Button>
          </form>
          <div className="mt-6 text-center text-sm text-gray-600">
            Don't have an account?{' '}
            <Link to="/register" className="font-medium text-blue-600 hover:text-blue-500">
              Sign up
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
```

### Step 10: Create register page

Create file: `frontend/src/app/pages/register-page.tsx`:

```typescript
import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Building2 } from 'lucide-react';
import { useAuthStore } from '../../stores/auth.store';

export function RegisterPage() {
  const navigate = useNavigate();
  const { register } = useAuthStore();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    setIsLoading(true);

    try {
      await register(email, password, fullName || undefined);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Registration failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-600">
            <Building2 className="h-6 w-6 text-white" />
          </div>
          <div>
            <CardTitle className="text-2xl">Create Account</CardTitle>
            <CardDescription>
              Get started with Tenancy 360
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-md bg-red-50 p-3 text-sm text-red-600">
                {error}
              </div>
            )}
            <div className="space-y-2">
              <label htmlFor="fullName" className="text-sm font-medium text-gray-700">
                Full Name
              </label>
              <Input
                id="fullName"
                type="text"
                placeholder="John Doe"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                disabled={isLoading}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="email" className="text-sm font-medium text-gray-700">
                Email
              </label>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isLoading}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="password" className="text-sm font-medium text-gray-700">
                Password
              </label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={isLoading}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="confirmPassword" className="text-sm font-medium text-gray-700">
                Confirm Password
              </label>
              <Input
                id="confirmPassword"
                type="password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                disabled={isLoading}
              />
            </div>
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? 'Creating account...' : 'Create Account'}
            </Button>
          </form>
          <div className="mt-6 text-center text-sm text-gray-600">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-blue-600 hover:text-blue-500">
              Sign in
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
```

### Step 11: Create auth callback page (for Google OAuth)

Create file: `frontend/src/app/pages/auth-callback.tsx`:

```typescript
import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../stores/auth.store';

export function AuthCallback() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { fetchMe } = useAuthStore();

  useEffect(() => {
    const accessToken = searchParams.get('accessToken');
    const refreshToken = searchParams.get('refreshToken');

    if (accessToken && refreshToken) {
      localStorage.setItem('accessToken', accessToken);
      localStorage.setItem('refreshToken', refreshToken);
      fetchMe().then(() => {
        navigate('/dashboard');
      });
    } else {
      navigate('/login');
    }
  }, [searchParams, navigate, fetchMe]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <div className="text-gray-500">Completing sign in...</div>
    </div>
  );
}
```

### Step 12: Create environment file

Create file: `frontend/.env.local`:

```env
VITE_API_URL=http://localhost:3000/api
```

### Step 13: Update sidebar branding (if not already done)

The sidebar should already say "Tenancy 360" from earlier work, but verify `frontend/src/app/components/layout/sidebar.tsx` has:

```typescript
<span className="ml-2 text-xl font-bold text-gray-900">Tenancy 360</span>
```

### Step 14: Test the frontend

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/frontend
npm run dev
```

Open http://localhost:5173 and:
1. Try logging in with demo credentials (owner@demo.com / owner123456)
2. Verify dashboard loads after login
3. Verify logout works

---

## Files Created/Modified

| Path | Purpose |
|------|---------|
| `frontend/` | Entire frontend folder (copied from Figma export) |
| `frontend/src/lib/api.ts` | Axios API client with interceptors |
| `frontend/src/lib/query.ts` | React Query client |
| `frontend/src/stores/auth.store.ts` | Zustand auth state |
| `frontend/src/main.tsx` | Updated with providers |
| `frontend/src/app/App.tsx` | Real routing with auth |
| `frontend/src/app/pages/login-page.tsx` | Real login |
| `frontend/src/app/pages/register-page.tsx` | Registration page |
| `frontend/src/app/pages/auth-callback.tsx` | OAuth callback handler |
| `frontend/.env.local` | Environment variables |

---

## Acceptance Criteria

- [ ] Frontend starts with `npm run dev`
- [ ] Login page connects to real backend
- [ ] Login with demo credentials works
- [ ] Google OAuth button redirects correctly
- [ ] Dashboard loads after successful login
- [ ] Logout clears tokens and redirects to login
- [ ] Token refresh works (access token expires, refresh succeeds)
- [ ] Protected routes redirect to login when unauthenticated

---

## Common Pitfalls

1. **CORS errors** - Ensure backend CORS_ORIGIN matches frontend URL
2. **API URL mismatch** - Check VITE_API_URL in .env.local
3. **Missing dependencies** - Run npm install for new packages
4. **React Router version** - Use react-router-dom v6 patterns
5. **Token storage** - Tokens stored in localStorage (consider httpOnly cookies for production)

---

## Next Work Unit

After completing this unit, proceed to **WU-025: Auth Pages - Login/Register**
