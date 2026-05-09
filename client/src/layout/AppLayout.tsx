import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { User, Settings } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';
import { getMainNav, resolveAppRole } from '../lib/nav';

const linkCls = (active: boolean) =>
  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
    active
      ? 'bg-gradient-to-r from-cyan-500/15 to-indigo-500/10 text-white ring-1 ring-cyan-500/25'
      : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
  }`;

export function AppLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const role = resolveAppRole(user);
  const mainNav = getMainNav(role);

  return (
    <div className="flex min-h-dvh">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-800/80 bg-slate-950/95 p-4 md:flex">
        <div className="mb-6 px-2">
          <NavLink to="/dashboard" className="block">
            <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-400/90">Tenancy 360</div>
            <div className="mt-1 text-lg font-bold tracking-tight text-white">Operations</div>
          </NavLink>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">Property, rooms, and tenancy workflows</p>
        </div>

        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
          {mainNav.map((item) => {
            const Icon = item.icon;
            const active = item.end
              ? location.pathname === item.to
              : location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);

            return (
              <NavLink key={item.to} to={item.to} end={item.end} className={() => linkCls(active)}>
                <Icon className="h-4 w-4 shrink-0 opacity-90" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="mt-auto space-y-1 border-t border-slate-800 pt-3">
          <NavLink to="/profile" className={({ isActive }) => linkCls(isActive)}>
            <User className="h-4 w-4 shrink-0 opacity-90" />
            Profile
          </NavLink>
          <NavLink to="/settings" className={({ isActive }) => linkCls(isActive)}>
            <Settings className="h-4 w-4 shrink-0 opacity-90" />
            Settings
          </NavLink>
        </div>

        <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/80 p-3">
          <div className="truncate text-xs font-medium text-slate-300">{user?.email}</div>
          <div className="mt-0.5 text-[10px] uppercase tracking-wider text-slate-500">
            {user?.isSuperAdmin ? 'Super admin' : user?.memberships?.[0]?.role?.replace(/_/g, ' ') ?? 'Member'}
          </div>
          <Button variant="ghost" className="mt-3 w-full justify-start px-2 py-2 text-xs" onClick={logout}>
            Sign out
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-slate-800/80 bg-slate-950/80 px-4 py-3 backdrop-blur-md md:px-8">
          <div className="min-w-0 md:hidden">
            <NavLink to="/dashboard" className="text-[10px] font-semibold uppercase tracking-widest text-cyan-400/90">
              Tenancy 360
            </NavLink>
          </div>
          <div className="hidden min-w-0 md:block" />
          <div className="flex items-center gap-3">
            <span className="hidden max-w-[14rem] truncate text-xs text-slate-500 sm:inline">{user?.email}</span>
            <Button variant="secondary" className="py-2 text-xs md:hidden" onClick={logout}>
              Out
            </Button>
          </div>
        </header>
        <main className="flex-1 px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
