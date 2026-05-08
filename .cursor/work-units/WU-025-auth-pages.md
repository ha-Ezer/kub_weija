# WU-025: Auth Pages - Login/Register

## Objective
Implement the authentication UI pages using the existing Figma export components and connecting to the backend API.

## Prerequisites
- WU-024 completed (Frontend setup)
- WU-004 completed (Auth module backend)

## Context
The Figma export includes login-page.tsx which we'll enhance with:
- Form validation
- API integration
- Error handling
- Google OAuth button
- Registration flow

---

## Step-by-Step Instructions

### Step 1: Update login page

Update file: `frontend/src/pages/login-page.tsx`

```tsx
import { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../stores/auth.store';
import { api } from '../lib/api';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../components/ui/card';
import { Alert, AlertDescription } from '../components/ui/alert';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login } = useAuthStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const redirectTo = searchParams.get('redirect') || '/dashboard';
  const inviteToken = searchParams.get('invite');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const response = await api.post('/auth/login', { email, password });
      login(response.data.user, response.data.accessToken, response.data.refreshToken);

      // If there's an invite token, accept it after login
      if (inviteToken) {
        try {
          await api.post(`/invites/token/${inviteToken}/accept`);
        } catch (inviteError) {
          console.error('Failed to accept invite:', inviteError);
        }
      }

      navigate(redirectTo);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Invalid email or password');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = () => {
    const redirectUri = encodeURIComponent(
      `${window.location.origin}/auth/callback?redirect=${redirectTo}${inviteToken ? `&invite=${inviteToken}` : ''}`,
    );
    window.location.href = `${import.meta.env.VITE_API_URL}/auth/google?redirect_uri=${redirectUri}`;
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <div className="flex justify-center mb-4">
            <span className="text-2xl font-bold text-blue-600">Tenancy 360</span>
          </div>
          <CardTitle className="text-2xl text-center">Welcome back</CardTitle>
          <CardDescription className="text-center">
            Enter your credentials to access your account
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {inviteToken && (
              <Alert>
                <AlertDescription>
                  Log in to accept your invitation
                </AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isLoading}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link
                  to="/forgot-password"
                  className="text-sm text-blue-600 hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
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
              {isLoading ? 'Signing in...' : 'Sign in'}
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
              Continue with Google
            </Button>
          </CardContent>
        </form>

        <CardFooter className="flex justify-center">
          <p className="text-sm text-gray-600">
            Don't have an account?{' '}
            <Link
              to={`/register${inviteToken ? `?invite=${inviteToken}` : ''}`}
              className="text-blue-600 hover:underline font-medium"
            >
              Sign up
            </Link>
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
```

### Step 2: Create register page

Create file: `frontend/src/pages/register-page.tsx`

```tsx
import { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../stores/auth.store';
import { api } from '../lib/api';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../components/ui/card';
import { Alert, AlertDescription } from '../components/ui/alert';

export function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login } = useAuthStore();

  const [formData, setFormData] = useState({
    email: '',
    password: '',
    confirmPassword: '',
    fullName: '',
    phone: '',
  });
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const inviteToken = searchParams.get('invite');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    setIsLoading(true);

    try {
      let response;

      if (inviteToken) {
        // Register with invite
        response = await api.post(`/auth/register/invite/${inviteToken}`, {
          email: formData.email,
          password: formData.password,
          fullName: formData.fullName,
          phone: formData.phone,
        });
      } else {
        // Regular registration
        response = await api.post('/auth/register', {
          email: formData.email,
          password: formData.password,
          fullName: formData.fullName,
          phone: formData.phone,
        });
      }

      login(response.data.user, response.data.accessToken, response.data.refreshToken);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <div className="flex justify-center mb-4">
            <span className="text-2xl font-bold text-blue-600">Tenancy 360</span>
          </div>
          <CardTitle className="text-2xl text-center">Create an account</CardTitle>
          <CardDescription className="text-center">
            {inviteToken
              ? 'Complete your registration to accept the invitation'
              : 'Enter your details to get started'}
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <Label htmlFor="fullName">Full Name</Label>
              <Input
                id="fullName"
                name="fullName"
                type="text"
                placeholder="John Doe"
                value={formData.fullName}
                onChange={handleChange}
                required
                disabled={isLoading}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="name@example.com"
                value={formData.email}
                onChange={handleChange}
                required
                disabled={isLoading}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Phone (optional)</Label>
              <Input
                id="phone"
                name="phone"
                type="tel"
                placeholder="+233 XX XXX XXXX"
                value={formData.phone}
                onChange={handleChange}
                disabled={isLoading}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                placeholder="••••••••"
                value={formData.password}
                onChange={handleChange}
                required
                disabled={isLoading}
              />
              <p className="text-xs text-gray-500">Must be at least 8 characters</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm Password</Label>
              <Input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                placeholder="••••••••"
                value={formData.confirmPassword}
                onChange={handleChange}
                required
                disabled={isLoading}
              />
            </div>

            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? 'Creating account...' : 'Create account'}
            </Button>
          </CardContent>
        </form>

        <CardFooter className="flex justify-center">
          <p className="text-sm text-gray-600">
            Already have an account?{' '}
            <Link
              to={`/login${inviteToken ? `?invite=${inviteToken}` : ''}`}
              className="text-blue-600 hover:underline font-medium"
            >
              Sign in
            </Link>
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
```

### Step 3: Create auth callback page

Create file: `frontend/src/pages/auth-callback.tsx`

```tsx
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../stores/auth.store';
import { api } from '../lib/api';

export function AuthCallback() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login } = useAuthStore();
  const [error, setError] = useState('');

  useEffect(() => {
    const handleCallback = async () => {
      const token = searchParams.get('token');
      const refreshToken = searchParams.get('refresh');
      const errorParam = searchParams.get('error');
      const redirect = searchParams.get('redirect') || '/dashboard';
      const inviteToken = searchParams.get('invite');

      if (errorParam) {
        setError(errorParam);
        return;
      }

      if (token && refreshToken) {
        try {
          // Get user info
          const response = await api.get('/auth/me', {
            headers: { Authorization: `Bearer ${token}` },
          });

          login(response.data, token, refreshToken);

          // Accept invite if present
          if (inviteToken) {
            try {
              await api.post(`/invites/token/${inviteToken}/accept`, {}, {
                headers: { Authorization: `Bearer ${token}` },
              });
            } catch (inviteError) {
              console.error('Failed to accept invite:', inviteError);
            }
          }

          navigate(redirect);
        } catch (err) {
          setError('Authentication failed');
        }
      } else {
        setError('Invalid authentication response');
      }
    };

    handleCallback();
  }, [searchParams, login, navigate]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-red-600 mb-2">
            Authentication Failed
          </h2>
          <p className="text-gray-600 mb-4">{error}</p>
          <a href="/login" className="text-blue-600 hover:underline">
            Return to login
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4" />
        <p className="text-gray-600">Completing authentication...</p>
      </div>
    </div>
  );
}
```

### Step 4: Create invite acceptance page

Create file: `frontend/src/pages/invite-page.tsx`

```tsx
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuthStore } from '../stores/auth.store';
import { api } from '../lib/api';
import { Button } from '../components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/ui/card';

interface InviteDetails {
  email: string;
  role: string;
  organization: { name: string };
  property?: { name: string };
  room?: { roomNumber: string };
  inviter: { fullName: string };
  expiresAt: string;
}

export function InvitePage() {
  const navigate = useNavigate();
  const { token } = useParams<{ token: string }>();
  const { isAuthenticated, user } = useAuthStore();

  const [invite, setInvite] = useState<InviteDetails | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchInvite = async () => {
      try {
        const response = await api.get(`/invites/token/${token}`);
        setInvite(response.data);
      } catch (err: any) {
        setError(err.response?.data?.message || 'Invalid or expired invitation');
      } finally {
        setIsLoading(false);
      }
    };

    fetchInvite();
  }, [token]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-red-600">Invalid Invitation</CardTitle>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => navigate('/login')} className="w-full">
              Go to Login
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const handleAction = () => {
    if (isAuthenticated) {
      // If logged in with matching email, accept directly
      if (user?.email.toLowerCase() === invite?.email.toLowerCase()) {
        acceptInvite();
      } else {
        // Different user logged in
        navigate(`/login?invite=${token}`);
      }
    } else {
      // Not logged in, go to register/login
      navigate(`/register?invite=${token}`);
    }
  };

  const acceptInvite = async () => {
    try {
      await api.post(`/invites/token/${token}/accept`);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to accept invitation');
    }
  };

  const roleDisplayName = invite?.role.replace('_', ' ').toLowerCase();

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <span className="text-2xl font-bold text-blue-600">Tenancy 360</span>
          </div>
          <CardTitle>You're Invited!</CardTitle>
          <CardDescription>
            {invite?.inviter.fullName} has invited you to join
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="bg-gray-50 rounded-lg p-4 space-y-2">
            <p>
              <span className="font-medium">Organization:</span>{' '}
              {invite?.organization.name}
            </p>
            <p>
              <span className="font-medium">Role:</span>{' '}
              <span className="capitalize">{roleDisplayName}</span>
            </p>
            {invite?.property && (
              <p>
                <span className="font-medium">Property:</span>{' '}
                {invite.property.name}
              </p>
            )}
            {invite?.room && (
              <p>
                <span className="font-medium">Room:</span>{' '}
                {invite.room.roomNumber}
              </p>
            )}
          </div>

          <p className="text-sm text-gray-500 text-center">
            Invitation for: {invite?.email}
          </p>

          <Button onClick={handleAction} className="w-full">
            {isAuthenticated
              ? user?.email.toLowerCase() === invite?.email.toLowerCase()
                ? 'Accept Invitation'
                : 'Switch Account & Accept'
              : 'Create Account to Accept'}
          </Button>

          {!isAuthenticated && (
            <p className="text-sm text-center text-gray-600">
              Already have an account?{' '}
              <a
                href={`/login?invite=${token}`}
                className="text-blue-600 hover:underline"
              >
                Sign in
              </a>
            </p>
          )}

          <p className="text-xs text-center text-gray-400">
            Expires {new Date(invite?.expiresAt || '').toLocaleDateString()}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
```

### Step 5: Update App.tsx routing

Update `frontend/src/App.tsx` to include new routes:

```tsx
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './stores/auth.store';
import { LoginPage } from './pages/login-page';
import { RegisterPage } from './pages/register-page';
import { AuthCallback } from './pages/auth-callback';
import { InvitePage } from './pages/invite-page';
import { DashboardLayout } from './layouts/dashboard-layout';
// ... other imports

function App() {
  const { isAuthenticated, isLoading } = useAuthStore();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <Routes>
      {/* Public routes */}
      <Route path="/login" element={!isAuthenticated ? <LoginPage /> : <Navigate to="/dashboard" />} />
      <Route path="/register" element={!isAuthenticated ? <RegisterPage /> : <Navigate to="/dashboard" />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/invite/:token" element={<InvitePage />} />

      {/* Protected routes */}
      <Route
        path="/*"
        element={isAuthenticated ? <DashboardLayout /> : <Navigate to="/login" />}
      />
    </Routes>
  );
}

export default App;
```

---

## Acceptance Criteria

- [ ] Login form validates and submits
- [ ] Registration form validates and submits
- [ ] Google OAuth redirects correctly
- [ ] Invite pages show invitation details
- [ ] Error messages display properly
- [ ] Loading states work correctly

---

## Next Work Unit

Proceed to **WU-026: Dashboard & Navigation**
