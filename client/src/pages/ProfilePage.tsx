import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError } from '../lib/api';
import { formatDisplayDate } from '../lib/format';
import { updateProfile } from '../services/users';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Field } from '../components/ui/Field';
import { PhoneField, isValidPhoneNumber } from '../components/ui/PhoneField';

export function ProfilePage() {
  const toast = useToast();
  const { user, refreshUser } = useAuth();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName?.trim() ?? '');
    setPhone(user.phone?.trim() ?? '');
    setAvatarUrl(user.avatarUrl?.trim() ?? '');
  }, [user]);

  if (!user) {
    return null;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (phone.trim() && !isValidPhoneNumber(phone)) {
      toast.push('Enter a valid phone number with country code, or clear the field', 'error');
      return;
    }

    setBusy(true);
    try {
      await updateProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
        avatarUrl: avatarUrl.trim(),
      });
      await refreshUser();
      toast.push('Profile saved', 'success');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Save failed';
      toast.push(msg, 'error');
    } finally {
      setBusy(false);
    }
  }

  const impersonating = Boolean(user.impersonation);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Profile</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Update how you appear across the app. Your email is tied to sign-in and invitations.
        </p>
      </div>

      {impersonating ? (
        <Card className="border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
          You are viewing as another user. Changes here apply to <span className="font-medium">{user.email}</span>
          &apos;s account, not your platform admin account.
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-slate-800/80 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Account</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
              <dt className="text-slate-500">Email</dt>
              <dd className="font-medium text-slate-100">{user.email}</dd>
            </div>
            <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
              <dt className="text-slate-500">Verification</dt>
              <dd>
                {user.isVerified ? (
                  <span className="inline-flex rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-200 ring-1 ring-emerald-500/25">
                    Verified
                  </span>
                ) : (
                  <span className="inline-flex rounded-full bg-slate-600/40 px-2 py-0.5 text-xs font-medium text-slate-200 ring-1 ring-slate-500/30">
                    Not verified
                  </span>
                )}
              </dd>
            </div>
            {user.createdAt ? (
              <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                <dt className="text-slate-500">Member since</dt>
                <dd className="text-slate-200">{formatDisplayDate(user.createdAt)}</dd>
              </div>
            ) : null}
          </dl>
        </Card>

        <Card className="border-slate-800/80 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Organizations</h2>
          {user.memberships && user.memberships.length > 0 ? (
            <ul className="mt-4 space-y-2 text-sm">
              {user.memberships.map((m) => (
                <li
                  key={m.organization.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/40 px-3 py-2"
                >
                  <span className="font-medium text-slate-100">{m.organization.name}</span>
                  <span className="text-xs uppercase tracking-wide text-slate-500">{m.role.replace(/_/g, ' ')}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-slate-500">No organization memberships on this account.</p>
          )}
        </Card>
      </div>

      <Card className="border-slate-800/80 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Public details</h2>
        <p className="mt-1 text-xs text-slate-500">
          Clear a field and save to remove it. Avatar must be a public HTTPS image URL (upload UI can be added later).
        </p>
        <form className="mt-6 space-y-4" onSubmit={(e) => void onSubmit(e)}>
          <Field label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" />
          <PhoneField label="Phone" value={phone} onChange={setPhone} disabled={busy} />
          <Field
            label="Avatar URL"
            type="url"
            inputMode="url"
            placeholder="https://…"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            autoComplete="off"
          />
          <div className="flex flex-wrap gap-2 pt-2">
            <Button variant="primary" type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
