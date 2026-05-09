import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';

const linkCls = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
    isActive
      ? 'bg-gradient-to-r from-cyan-500/15 to-indigo-500/10 text-white ring-1 ring-cyan-500/25'
      : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
  }`;

export function AppLayout() {
  const { user, logout } = useAuth();

  return (
    <div className="flex min-h-dvh">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-800/80 bg-slate-950/95 p-4 md:flex">
        <div className="mb-8 px-2">
          <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-400/90">Tenancy 360</div>
          <div className="mt-1 text-lg font-bold tracking-tight text-white">Operations</div>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">Tenancy ledger &amp; audit trail</p>
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          <NavLink to="/" end className={linkCls}>
            <span className="text-base opacity-80">◇</span> Tenancies
          </NavLink>
          <NavLink to="/audit" className={linkCls}>
            <span className="text-base opacity-80">◎</span> Audit log
          </NavLink>
        </nav>

        <div className="mt-auto rounded-xl border border-slate-800 bg-slate-900/80 p-3">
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
            <div className="text-[10px] font-semibold uppercase tracking-widest text-cyan-400/90">Tenancy 360</div>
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
