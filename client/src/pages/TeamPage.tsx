import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createOrgInvite, fetchOrgInvites, revokeOrgInvite, type OrgInviteRow } from '../services/invites';
import { fetchOrganizations } from '../services/organizations';
import { fetchProperties } from '../services/properties';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { resolveAppRole } from '../lib/nav';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Field } from '../components/ui/Field';
import { formatDisplayDate } from '../lib/format';

function inviteLink(token: string) {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/invite/${token}`;
}

export function TeamPage() {
  const toast = useToast();
  const { user } = useAuth();
  const qc = useQueryClient();
  const role = resolveAppRole(user);
  const canInvite = role === 'PROPERTY_OWNER' || role === 'SUPER_ADMIN';

  const [orgs, setOrgs] = useState<{ id: string; name: string }[]>([]);
  const [orgId, setOrgId] = useState('');
  const [email, setEmail] = useState('');
  const [propertyId, setPropertyId] = useState('');
  const [busy, setBusy] = useState(false);

  const loadOrgs = useCallback(async () => {
    const list = await fetchOrganizations();
    setOrgs(list.map((o) => ({ id: o.id, name: o.name })));
    setOrgId((prev) => {
      if (prev && list.some((o) => o.id === prev)) return prev;
      return list[0]?.id ?? '';
    });
  }, []);

  useEffect(() => {
    void loadOrgs().catch((e) => toast.push(e instanceof Error ? e.message : 'Failed to load orgs', 'error'));
  }, [loadOrgs, toast]);

  useEffect(() => {
    document.title = 'Team · Kivah';
  }, []);

  const { data: properties = [] } = useQuery({
    queryKey: ['properties', orgId],
    queryFn: () => fetchProperties({ organizationId: orgId, limit: 200 }),
    enabled: Boolean(orgId),
  });

  const { data: invites = [], isLoading } = useQuery({
    queryKey: ['org-invites', orgId],
    queryFn: () => fetchOrgInvites(orgId),
    enabled: Boolean(orgId),
  });

  const managerInvites = useMemo(
    () => invites.filter((i) => i.role === 'PROPERTY_MANAGER'),
    [invites],
  );

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canInvite) return;
    const em = email.trim().toLowerCase();
    if (!em || !orgId || !propertyId) {
      toast.push('Email and property are required', 'error');
      return;
    }
    setBusy(true);
    try {
      const created = await createOrgInvite({
        email: em,
        role: 'PROPERTY_MANAGER',
        organizationId: orgId,
        propertyId,
      });
      toast.push('Invitation created', 'success');
      setEmail('');
      void qc.invalidateQueries({ queryKey: ['org-invites', orgId] });
      try {
        await navigator.clipboard.writeText(inviteLink(created.token));
        toast.push('Invite link copied to clipboard', 'success');
      } catch {
        /* ignore */
      }
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Invite failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function onRevoke(row: OrgInviteRow) {
    if (!canInvite) return;
    if (!window.confirm(`Revoke invite for ${row.email}?`)) return;
    try {
      await revokeOrgInvite(row.id);
      toast.push('Invite revoked', 'success');
      void qc.invalidateQueries({ queryKey: ['org-invites', orgId] });
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Revoke failed', 'error');
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Team</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Property owners can invite property managers by email. The invitee accepts the link, creates or signs in to an
          account, and is linked to the property you choose.
        </p>
      </div>

      {canInvite ? (
        <Card className="border-slate-800/80 p-6">
          <h2 className="text-sm font-semibold text-white">Invite a property manager</h2>
          <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={(e) => void onSubmit(e)}>
            <label className="sm:col-span-2 flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-slate-500">
              Organization
              <select
                value={orgId}
                onChange={(e) => {
                  setOrgId(e.target.value);
                  setPropertyId('');
                }}
                className="rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
              >
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
            <Field label="Email" id="pm-email">
              <input
                id="pm-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
                placeholder="manager@example.com"
              />
            </Field>
            <label className="flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-slate-500">
              Property
              <select
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className="rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
              >
                <option value="">Select property…</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="sm:col-span-2">
              <Button variant="primary" type="submit" disabled={busy || !orgId}>
                {busy ? 'Sending…' : 'Create invite'}
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        <Card className="border-slate-800/80 p-6 text-sm text-slate-400">
          Only property owners can create manager invitations. You can still review pending invites below.
        </Card>
      )}

      <div>
        <h2 className="text-sm font-semibold text-white">Property manager invitations</h2>
        <p className="mt-1 text-xs text-slate-500">Pick an organization to list invites.</p>
        <div className="mt-3 max-w-xs">
          <select
            value={orgId}
            onChange={(e) => setOrgId(e.target.value)}
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
          >
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </div>

        {isLoading ? (
          <p className="mt-4 text-sm text-slate-500">Loading…</p>
        ) : (
          <Card className="mt-4 overflow-hidden border-slate-800/80 p-0">
            <div className="divide-y divide-slate-800/80">
              {                managerInvites.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">No manager invitations yet.</div>
              ) : (
                managerInvites.map((row) => (
                  <div
                    key={row.id}
                    className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-white">{row.email}</p>
                      <p className="text-xs text-slate-500">
                        {row.status} · expires {formatDisplayDate(row.expiresAt)}
                        {row.property?.name ? ` · ${row.property.name}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-600">Invited by {row.inviter.fullName ?? row.inviter.email}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        type="button"
                        className="py-2 text-xs"
                        disabled={row.status !== 'pending'}
                        onClick={() => {
                          void navigator.clipboard.writeText(inviteLink(row.token)).then(
                            () => toast.push('Invite link copied', 'success'),
                            () => toast.push('Could not copy', 'error'),
                          );
                        }}
                      >
                        Copy link
                      </Button>
                      {canInvite && row.status === 'pending' ? (
                        <Button variant="danger" type="button" className="py-2 text-xs" onClick={() => void onRevoke(row)}>
                          Revoke
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
