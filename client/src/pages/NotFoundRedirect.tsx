import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AppPageBackdrop } from '../components/AppPageBackdrop';
import { MARKETPLACE_HOME } from '../lib/marketplaceRoutes';

export function NotFoundRedirect() {
  const { user, ready } = useAuth();
  if (!ready) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-slate-950 text-sm text-slate-500">
        <AppPageBackdrop variant="subtle" radialPreset="app" />
        <span className="relative z-10">Loading…</span>
      </div>
    );
  }
  if (user) return <Navigate to="/dashboard" replace />;
  return <Navigate to={MARKETPLACE_HOME} replace />;
}
