import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { acceptInviteToken } from '../services/invites';
import { safeRedirect } from '../lib/navigation';
import { Button } from '../components/ui/Button';
import { Field } from '../components/ui/Field';
import { Card } from '../components/ui/Card';

export function LoginPage() {
  const { login, user, ready } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const redirectTo = safeRedirect(searchParams.get('redirect'));
  const inviteToken = searchParams.get('invite');

  if (ready && user) return <Navigate to={redirectTo} replace />;

  function startGoogle() {
    if (inviteToken) {
      sessionStorage.setItem('oauth_invite_token', inviteToken);
    } else {
      sessionStorage.removeItem('oauth_invite_token');
    }
    sessionStorage.setItem('oauth_post_login_redirect', redirectTo);
    window.location.href = '/api/auth/google';
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await login(email, password);
      if (inviteToken) {
        try {
          await acceptInviteToken(inviteToken);
          toast.push('Invitation accepted', 'success');
        } catch (err) {
          toast.push(err instanceof Error ? err.message : 'Could not accept invitation', 'error');
        }
      } else {
        toast.push('Signed in', 'success');
      }
      nav(redirectTo, { replace: true });
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Login failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-12">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-cyan-900/30 via-slate-950 to-slate-950" />
      <div className="pointer-events-none absolute inset-0 bg-[url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%2740%27%20height=%2740%27%3E%3Cpath%20d=%27M0%2040h40L0%200%27%20fill=%27none%27%20stroke=%27%23fff%27%20stroke-opacity=%27.04%27%20stroke-width=%271%27/%3E%3C/svg%3E')] opacity-80" />

      <div className="relative z-10 w-full max-w-md">
        <div className="mb-8 text-center">
          <p className="text-[10px] font-bold uppercase tracking-[0.35em] text-cyan-400/90">Tenancy 360</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Sign in</h1>
          <p className="mt-2 text-sm text-slate-500">Tenancy operations console</p>
        </div>

        <Card className="border-slate-800/90 p-6 shadow-2xl shadow-black/40">
          {inviteToken ? (
            <p className="mb-4 rounded-lg border border-cyan-500/20 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-100/90">
              You have a pending invitation — sign in with the invited email to accept it automatically.
            </p>
          ) : null}
          <form className="space-y-4" onSubmit={(e) => void onSubmit(e)}>
            <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Field
              label="Password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button variant="primary" type="submit" className="mt-2 w-full py-3 text-base" disabled={busy}>
              {busy ? 'Signing in…' : 'Continue'}
            </Button>
          </form>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-slate-800" />
            </div>
            <div className="relative flex justify-center text-[10px] uppercase tracking-wider text-slate-500">
              <span className="bg-slate-950 px-2">Or</span>
            </div>
          </div>

          <Button variant="secondary" type="button" className="w-full py-3 text-base" disabled={busy} onClick={startGoogle}>
            Continue with Google
          </Button>

          <p className="mt-6 text-center text-sm text-slate-500">
            New here?{' '}
            <Link
              to={(() => {
                const qs = new URLSearchParams();
                if (inviteToken) qs.set('invite', inviteToken);
                const r = searchParams.get('redirect');
                if (r) qs.set('redirect', r);
                const s = qs.toString();
                return s ? `/register?${s}` : '/register';
              })()}
              className="font-medium text-cyan-400 hover:text-cyan-300"
            >
              Create an account
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
