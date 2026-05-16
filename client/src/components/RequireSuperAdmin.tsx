import { type ReactElement } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function RequireSuperAdmin({ children }: { children: ReactElement }) {
  const { user, ready } = useAuth();
  if (!ready) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-500">Loading…</div>
    );
  }
  if (!user?.canManagePlatform && !user?.isSuperAdmin) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}
