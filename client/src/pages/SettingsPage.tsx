import { useState } from 'react';
import { Link } from 'react-router-dom';
import { User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError } from '../lib/api';
import { changePassword, logoutAllSessions } from '../services/auth';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Field } from '../components/ui/Field';

export function SettingsPage() {
  const toast = useToast();
  const { user, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);
  const [sessionsBusy, setSessionsBusy] = useState(false);

  if (!user) {
    return null;
  }

  const impersonating = Boolean(user.impersonation);

  async function onChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.push('New passwords do not match', 'error');
      return;
    }
    if (newPassword.length < 8) {
      toast.push('New password must be at least 8 characters', 'error');
      return;
    }
    setPwdBusy(true);
    try {
      await changePassword({ currentPassword, newPassword });
      toast.push('Password updated. Sign in again with your new password.', 'success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      logout();
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Could not update password';
      toast.push(msg, 'error');
    } finally {
      setPwdBusy(false);
    }
  }

  async function onLogoutAllDevices() {
    if (
      !window.confirm(
        impersonating
          ? 'This signs out your admin account from every device (including this impersonation session). Continue?'
          : 'Sign out from all devices? You will need to sign in again in this browser.',
      )
    ) {
      return;
    }
    setSessionsBusy(true);
    try {
      await logoutAllSessions();
      toast.push('Signed out from all devices', 'success');
      logout();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Request failed';
      toast.push(msg, 'error');
    } finally {
      setSessionsBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Settings</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Security and sessions. Name, phone, and avatar are under{' '}
          <Link to="/profile" className="text-cyan-400 hover:text-cyan-300">
            Profile
          </Link>
          .
        </p>
      </div>

      {impersonating ? (
        <Card className="border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
          You are viewing as <span className="font-medium text-white">{user.email}</span>. Password and “all devices”
          actions apply to <span className="font-medium text-white">{user.impersonation?.sessionOwnerEmail}</span> — use
          the banner to exit impersonation when you are done.
        </Card>
      ) : null}

      <Card className="border-slate-800/80 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Account</h2>
        <p className="mt-3 text-sm text-slate-400">
          Update how you appear to your team and tenants, and manage verification-related profile fields.
        </p>
        <Link
          to="/profile"
          className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-600/80 bg-slate-900/60 px-4 py-2.5 text-sm text-slate-100 transition hover:bg-slate-800/80"
        >
          <User className="h-4 w-4" />
          Open profile
        </Link>
      </Card>

      <Card className="border-slate-800/80 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Password</h2>
        {!user.hasPassword ? (
          <p className="mt-3 text-sm text-slate-400">
            This account uses Google sign-in. To change how you sign in, manage security in your Google account.
          </p>
        ) : impersonating ? (
          <p className="mt-3 text-sm text-slate-400">
            Exit impersonation from the banner to change the password for your admin session.
          </p>
        ) : (
          <form className="mt-4 max-w-md space-y-4" onSubmit={(e) => void onChangePassword(e)}>
            <Field
              label="Current password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <Field
              label="New password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Field
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <p className="text-xs text-slate-500">At least 8 characters. You will be signed out everywhere after a successful change.</p>
            <Button variant="primary" type="submit" disabled={pwdBusy || !currentPassword || !newPassword || !confirmPassword}>
              {pwdBusy ? 'Updating…' : 'Update password'}
            </Button>
          </form>
        )}
      </Card>

      <Card className="border-slate-800/80 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Sessions</h2>
        <p className="mt-3 text-sm text-slate-400">
          End every active session for your signed-in account. Use this if you lost a device or shared a computer.
        </p>
        <Button
          variant="secondary"
          type="button"
          className="mt-4"
          disabled={sessionsBusy}
          onClick={() => void onLogoutAllDevices()}
        >
          {sessionsBusy ? 'Signing out…' : 'Sign out from all devices'}
        </Button>
      </Card>
    </div>
  );
}
