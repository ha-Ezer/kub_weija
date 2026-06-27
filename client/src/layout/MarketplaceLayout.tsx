import { Link, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { OperationalShell } from './OperationalShell';
import { AppPageBackdrop } from '../components/AppPageBackdrop';
import { MARKETPLACE_HOME } from '../lib/marketplaceRoutes';

/**
 * Public marketplace shell: listings at `/` (detail at `/listing/:roomId`). Signed-in users use OperationalShell.
 */
export function MarketplaceLayout() {
  const { user, ready } = useAuth();

  if (!ready) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-slate-950 text-sm text-slate-500">
        <AppPageBackdrop variant="subtle" radialPreset="app" />
        <span className="relative z-10">Loading…</span>
      </div>
    );
  }

  if (user) {
    return (
      <OperationalShell>
        <Outlet />
      </OperationalShell>
    );
  }

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-slate-950 antialiased text-slate-100">
      <AppPageBackdrop variant="subtle" radialPreset="app" />
      <header className="relative z-10 flex shrink-0 items-center justify-between gap-4 border-b border-slate-800/80 bg-slate-950/90 px-4 py-3 backdrop-blur-sm md:px-8">
        <Link to={MARKETPLACE_HOME} className="text-[10px] font-semibold uppercase tracking-widest text-cyan-400/90">
          Kivah
        </Link>
        <div className="flex items-center gap-4 text-xs">
          <Link to={MARKETPLACE_HOME} className="text-slate-400 hover:text-white">
            All listings
          </Link>
          <Link to="/login" className="text-slate-400 hover:text-white">
            Sign in
          </Link>
          <Link
            to="/register"
            className="rounded-lg border border-slate-600/80 px-3 py-1.5 text-slate-200 hover:bg-slate-800/80"
          >
            Register
          </Link>
        </div>
      </header>
      <main className="relative z-10 min-h-0 flex-1 px-4 py-6 md:px-8 md:py-8">
        <Outlet />
      </main>
    </div>
  );
}
