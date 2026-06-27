import { useMemo, type ReactNode } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { User, Settings, Coins } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { NotificationBell } from '../components/NotificationBell';
import { fetchUnreadNotificationCount } from '../services/notifications';
import { getMainNav, resolveAppRole, formatRoleLabel } from '../lib/nav';
import { AppPageBackdrop } from '../components/AppPageBackdrop';

const linkCls = (active: boolean) =>
  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
    active
      ? 'bg-gradient-to-r from-cyan-500/15 to-indigo-500/10 text-white ring-1 ring-cyan-500/25'
      : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
  }`;

type Props = { children: ReactNode };

/** Shared chrome (sidebar + header) for signed-in operational pages. */
export function OperationalShell({ children }: Props) {
  const { user, logout, stopImpersonation, tokenBalance } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const role = resolveAppRole(user);
  const cmp = Boolean(user?.canManagePlatform ?? user?.isSuperAdmin);
  const mainNav = getMainNav(role, cmp);
  const showTicketsNav = useMemo(() => mainNav.some((i) => i.to === '/tickets'), [mainNav]);

  const { data: ticketUnreadCount = 0 } = useQuery({
    queryKey: ['notifications-count', 'TICKET_UPDATE'],
    queryFn: () => fetchUnreadNotificationCount('TICKET_UPDATE'),
    refetchInterval: 45_000,
    enabled: Boolean(user) && showTicketsNav,
  });

  async function onExitImpersonation() {
    try {
      await stopImpersonation();
      toast.push('Returned to your admin session', 'success');
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Could not exit impersonation', 'error');
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-slate-950 text-slate-100">
      <AppPageBackdrop variant="subtle" radialPreset="app" />
      {user?.impersonation ? (
        <div className="relative z-20 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 border-b border-amber-500/40 bg-amber-950/50 px-4 py-2.5 text-center text-xs text-amber-100">
          <span>
            Impersonating <span className="font-semibold text-white">{user.email}</span>
            <span className="text-amber-200/80"> — signed in as {user.impersonation.sessionOwnerEmail}</span>
          </span>
          <Button variant="secondary" type="button" className="py-1.5 text-[11px]" onClick={() => void onExitImpersonation()}>
            Exit impersonation
          </Button>
        </div>
      ) : null}
      <div className="relative z-10 flex min-h-0 flex-1">
        <aside className="relative z-10 hidden min-h-0 w-64 shrink-0 flex-col overflow-hidden border-r border-slate-800/80 bg-slate-950/95 p-4 backdrop-blur-sm md:flex">
          <div className="mb-6 shrink-0 px-2">
            <NavLink to="/dashboard" className="block">
              <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-400/90">Kivah</div>
              <div className="mt-1 text-lg font-bold tracking-tight text-white">Operations</div>
            </NavLink>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">Property, rooms, and tenancy workflows</p>
          </div>

          <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain">
            {mainNav.map((item) => {
              const Icon = item.icon;
              const active = item.end
                ? location.pathname === item.to
                : location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);

              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={() => `${linkCls(active)} w-full`}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0 opacity-90" />
                    {item.label}
                  </span>
                  {item.to === '/tickets' && ticketUnreadCount > 0 ? (
                    <span
                      className="relative flex h-2.5 w-2.5 shrink-0"
                      aria-label={`${ticketUnreadCount} unread issue notification${ticketUnreadCount === 1 ? '' : 's'}`}
                    >
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400/45" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-400 ring-1 ring-cyan-500/50" />
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </nav>

          <div className="shrink-0 space-y-1 border-t border-slate-800 pt-3">
            <NavLink to="/profile" className={({ isActive }) => linkCls(isActive)}>
              <User className="h-4 w-4 shrink-0 opacity-90" />
              Profile
            </NavLink>
            <NavLink to="/settings" className={({ isActive }) => linkCls(isActive)}>
              <Settings className="h-4 w-4 shrink-0 opacity-90" />
              Settings
            </NavLink>
          </div>

          <div className="mt-3 shrink-0 rounded-xl border border-slate-800 bg-slate-900/80 p-3">
            <div className="truncate text-xs font-medium text-slate-300">{user?.email}</div>
            <div className="mt-0.5 text-[10px] uppercase tracking-wider text-slate-500">
              {user ? formatRoleLabel(resolveAppRole(user)) : ''}
            </div>
            <Button variant="ghost" className="mt-3 w-full justify-start px-2 py-2 text-xs" onClick={logout}>
              Sign out
            </Button>
          </div>
        </aside>

        <div className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <header className="relative z-30 flex shrink-0 items-center justify-between gap-4 border-b border-slate-800/80 bg-slate-950/80 px-4 py-3 backdrop-blur-md md:px-8">
            <div className="min-w-0 md:hidden">
              <NavLink to="/dashboard" className="text-[10px] font-semibold uppercase tracking-widest text-cyan-400/90">
                Kivah
              </NavLink>
            </div>
            <div className="hidden min-w-0 md:block" />
            <div className="flex items-center gap-3">
              <Link
                to="/tokens"
                className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/50 px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/35 hover:text-white"
                title="Token wallet"
              >
                <Coins className="h-4 w-4 shrink-0 text-yellow-500" />
                <span className="tabular-nums text-slate-100">{tokenBalance ?? '—'}</span>
              </Link>
              <NotificationBell />
              <span className="hidden max-w-[14rem] truncate text-xs text-slate-500 sm:inline">{user?.email}</span>
              <Button variant="secondary" className="py-2 text-xs md:hidden" onClick={logout}>
                Out
              </Button>
            </div>
          </header>
          <main className="relative z-0 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-6 md:px-8 md:py-8">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
