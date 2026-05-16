import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { fetchAdminUsers, type AdminUserRow } from '../services/admin';
import { verifyUser } from '../services/users';
import { formatDisplayDate } from '../lib/format';

export function AdminUsersPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const { user, startImpersonation } = useAuth();
  const canImpersonate = Boolean(user?.canManagePlatform ?? user?.isSuperAdmin) && !user?.impersonation;
  const canVerifyUsers = Boolean(user?.canManagePlatform ?? user?.isSuperAdmin);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<AdminUserRow[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(search.trim()), 350);
    return () => window.clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debounced]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminUsers({ page, limit: 25, search: debounced || undefined });
      setRows(res.users);
      setTotalPages(Math.max(1, res.pagination.totalPages));
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Failed to load users', 'error');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [toast, page, debounced]);

  useEffect(() => {
    void load();
  }, [load]);

  const onImpersonate = useCallback(
    async (row: AdminUserRow) => {
      if (!window.confirm(`View the app as ${row.email}? You can return from the banner.`)) return;
      try {
        await startImpersonation(row.id);
        toast.push(`Now signed in as ${row.email}`, 'success');
        navigate('/dashboard');
      } catch (e) {
        toast.push(e instanceof Error ? e.message : 'Impersonation failed', 'error');
      }
    },
    [navigate, startImpersonation, toast],
  );

  const onVerifyUser = useCallback(
    async (row: AdminUserRow) => {
      setVerifyingId(row.id);
      try {
        await verifyUser(row.id);
        toast.push('User marked verified', 'success');
        await load();
      } catch (e) {
        toast.push(e instanceof Error ? e.message : 'Verify failed', 'error');
      } finally {
        setVerifyingId(null);
      }
    },
    [load, toast],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">All users</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Platform-wide directory (super admin only). Impersonation issues new tokens scoped to the target user;
          exit from the amber banner. Use admin APIs for role changes beyond listing.
        </p>
      </div>

      <Card>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-xs font-medium uppercase tracking-wide text-slate-500">
            Search
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Email or name…"
              className="rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
            />
          </label>
          <div className="flex gap-2">
            <Button variant="secondary" type="button" className="text-xs" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Prev
            </Button>
            <Button
              variant="secondary"
              type="button"
              className="text-xs"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-slate-500">No users match.</p>
        ) : (
          <div className="overflow-x-auto theme-scrollbar-x">
            <table className="min-w-full text-left text-sm">
              <thead className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="pb-2 pr-4">Email</th>
                  <th className="pb-2 pr-4">Name</th>
                  <th className="pb-2 pr-4">Orgs</th>
                  <th className="pb-2 pr-4">Flags</th>
                  <th className="pb-2 pr-4">Joined</th>
                  <th className="pb-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {rows.map((u) => (
                  <tr key={u.id} className="text-slate-200">
                    <td className="py-2 pr-4 font-mono text-xs text-cyan-200/90">{u.email}</td>
                    <td className="py-2 pr-4">{u.fullName?.trim() || '—'}</td>
                    <td className="py-2 pr-4 text-xs text-slate-400">
                      {u.memberships?.length
                        ? u.memberships.map((m) => `${m.organization.name} (${m.role})`).join(' · ')
                        : '—'}
                    </td>
                    <td className="py-2 pr-4 text-xs">
                      {u.isSuperAdmin ? (
                        <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-violet-200">Super admin</span>
                      ) : null}{' '}
                      {u.isVerified ? (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-200">Verified</span>
                      ) : (
                        <span className="rounded bg-slate-700 px-1.5 py-0.5 text-slate-400">Unverified</span>
                      )}
                    </td>
                    <td className="py-2 pr-4 text-xs text-slate-500">{formatDisplayDate(u.createdAt)}</td>
                    <td className="py-2 text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                        {canVerifyUsers && !u.isVerified ? (
                          <Button
                            variant="secondary"
                            type="button"
                            className="text-[10px]"
                            disabled={verifyingId === u.id}
                            onClick={() => void onVerifyUser(u)}
                          >
                            {verifyingId === u.id ? '…' : 'Verify'}
                          </Button>
                        ) : null}
                        {canImpersonate && !u.isSuperAdmin && u.id !== user?.id ? (
                          <Button
                            variant="secondary"
                            type="button"
                            className="text-[10px]"
                            onClick={() => void onImpersonate(u)}
                          >
                            View as
                          </Button>
                        ) : null}
                        {!canVerifyUsers && !(canImpersonate && !u.isSuperAdmin && u.id !== user?.id) ? (
                          <span className="text-xs text-slate-600">—</span>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
