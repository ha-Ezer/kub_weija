import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { MARKETPLACE_HOME } from '../lib/marketplaceRoutes';
import { acceptInviteToken, fetchInviteByToken, type InvitePreview } from '../services/invites';
import { ApiError } from '../lib/api';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { AppPageBackdrop } from '../components/AppPageBackdrop';

export function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const { user, ready, refreshUser } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('Missing invitation link.');
      setLoading(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const data = await fetchInviteByToken(token);
        if (!cancelled) setInvite(data);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof ApiError ? e.message : 'Invalid or expired invitation');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function onAccept() {
    if (!token || !invite) return;
    setAccepting(true);
    try {
      await acceptInviteToken(token);
      await refreshUser();
      toast.push('Invitation accepted', 'success');
      nav('/dashboard', { replace: true });
    } catch (e) {
      toast.push(e instanceof ApiError ? e.message : 'Could not accept invitation', 'error');
    } finally {
      setAccepting(false);
    }
  }

  if (loading) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-slate-950 text-sm text-slate-500">
        <AppPageBackdrop variant="subtle" radialPreset="app" />
        <span className="relative z-10">Loading invitation…</span>
      </div>
    );
  }

  if (error || !invite) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-slate-950 px-4">
        <AppPageBackdrop variant="subtle" radialPreset="app" />
        <Card className="relative z-10 w-full max-w-md border-slate-800/80 p-6">
          <h1 className="text-lg font-semibold text-white">Invitation unavailable</h1>
          <p className="mt-2 text-sm text-slate-400">{error || 'This link is not valid.'}</p>
          <Button variant="secondary" className="mt-6 w-full" onClick={() => nav('/login')}>
            Go to sign in
          </Button>
        </Card>
      </div>
    );
  }

  const emailMatch =
    user && invite.email.toLowerCase() === user.email?.toLowerCase();

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-slate-950 px-4 py-12">
      <AppPageBackdrop variant="subtle" radialPreset="app" />
      <Card className="relative z-10 w-full max-w-lg border-slate-800/80 p-6">
        <Link
          to={MARKETPLACE_HOME}
          className="inline-block text-xs font-bold uppercase tracking-[0.35em] text-cyan-400/90 transition hover:text-cyan-300 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/40"
        >
          Kivah
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-white">You&apos;re invited</h1>
        <p className="mt-2 text-sm text-slate-400">
          <span className="font-medium text-slate-200">{invite.inviter.fullName ?? 'Someone'}</span> invited{' '}
          <span className="text-slate-200">{invite.email}</span> to <span className="text-slate-200">{invite.organization.name}</span>.
        </p>

        <dl className="mt-6 space-y-2 rounded-xl border border-slate-800/80 bg-slate-900/40 p-4 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Role</dt>
            <dd className="text-right font-medium text-slate-200">{invite.role.replace(/_/g, ' ')}</dd>
          </div>
          {invite.property ? (
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Property</dt>
              <dd className="text-right text-slate-200">{invite.property.name}</dd>
            </div>
          ) : null}
          {invite.room ? (
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Room</dt>
              <dd className="text-right text-slate-200">{invite.room.roomNumber}</dd>
            </div>
          ) : null}
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Expires</dt>
            <dd className="text-right text-slate-200">{new Date(invite.expiresAt).toLocaleString()}</dd>
          </div>
        </dl>

        {!ready ? (
          <p className="mt-6 text-sm text-slate-500">Checking session…</p>
        ) : user && emailMatch ? (
          <Button variant="primary" className="mt-6 w-full py-3" disabled={accepting} onClick={() => void onAccept()}>
            {accepting ? 'Accepting…' : 'Accept invitation'}
          </Button>
        ) : user && !emailMatch ? (
          <div className="mt-6 space-y-3 text-sm text-slate-400">
            <p>
              Signed in as <span className="text-slate-200">{user.email}</span>, but this invite is for{' '}
              <span className="text-slate-200">{invite.email}</span>.
            </p>
            <Button variant="secondary" className="w-full" onClick={() => nav(`/login?invite=${encodeURIComponent(token!)}`)}>
              Sign in with the invited email
            </Button>
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            <Button variant="primary" className="w-full py-3" onClick={() => nav(`/register?invite=${encodeURIComponent(token!)}`)}>
              Create account to accept
            </Button>
            <p className="text-center text-sm text-slate-500">
              Already have an account?{' '}
              <Link
                to={`/login?invite=${encodeURIComponent(token!)}`}
                className="font-medium text-cyan-400 hover:text-cyan-300"
              >
                Sign in
              </Link>
            </p>
          </div>
        )}
      </Card>
    </div>
  );
}
