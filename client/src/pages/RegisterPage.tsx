import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { MARKETPLACE_HOME } from '../lib/marketplaceRoutes';
import { safeRedirect } from '../lib/navigation';
import { ApiError } from '../lib/api';
import { fetchInviteByToken } from '../services/invites';
import { Button } from '../components/ui/Button';
import { Field } from '../components/ui/Field';
import { PhoneField, isValidPhoneNumber } from '../components/ui/PhoneField';
import { Card } from '../components/ui/Card';
import { AppPageBackdrop } from '../components/AppPageBackdrop';

export function RegisterPage() {
  const { register, registerFromInvite, user, ready } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite');
  const redirectTo = safeRedirect(searchParams.get('redirect'));

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [intent, setIntent] = useState<'seeker' | 'owner' | null>(null);
  const [busy, setBusy] = useState(false);
  const [inviteLoading, setInviteLoading] = useState(Boolean(inviteToken));
  const [inviteError, setInviteError] = useState('');

  useEffect(() => {
    if (!inviteToken) {
      setInviteLoading(false);
      setInviteError('');
      return;
    }
    let cancelled = false;
    void (async () => {
      setInviteLoading(true);
      setInviteError('');
      try {
        const data = await fetchInviteByToken(inviteToken);
        if (cancelled) return;
        setEmail(data.email);
        setFullName(data.prefillFullName?.trim() ?? '');
        setPhone(data.prefillPhone?.trim() ?? '');
      } catch (e) {
        if (!cancelled) {
          setInviteError(e instanceof ApiError ? e.message : 'Invalid or expired invitation');
        }
      } finally {
        if (!cancelled) setInviteLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [inviteToken]);

  if (ready && user) return <Navigate to={redirectTo} replace />;

  const inviteMode = Boolean(inviteToken);
  const formReady = !inviteMode || (!inviteLoading && !inviteError);
  const canSubmitInvite =
    fullName.trim().length > 0 &&
    email.trim().length > 0 &&
    phone.trim().length > 0 &&
    isValidPhoneNumber(phone) &&
    password.length >= 8 &&
    password === confirm;

  const canSubmitOpen =
    intent !== null &&
    email.trim().length > 0 &&
    password.length >= 8 &&
    password === confirm;

  function startGoogleRegister() {
    if (inviteToken) {
      sessionStorage.setItem('oauth_invite_token', inviteToken);
      sessionStorage.removeItem('oauth_register_intent');
    } else {
      if (!intent) {
        toast.push('Choose how you will use Kivah first (Seeker or Property owner).', 'error');
        return;
      }
      sessionStorage.removeItem('oauth_invite_token');
      sessionStorage.setItem('oauth_register_intent', intent);
    }
    sessionStorage.setItem('oauth_post_login_redirect', redirectTo);
    window.location.href = '/api/auth/google';
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      toast.push('Passwords do not match', 'error');
      return;
    }
    if (inviteMode) {
      if (!fullName.trim() || !email.trim() || !phone.trim()) {
        toast.push('Name, email, and phone are required', 'error');
        return;
      }
      if (!isValidPhoneNumber(phone)) {
        toast.push('Enter a valid phone number with country code', 'error');
        return;
      }
      if (password.length < 8) {
        toast.push('Password must be at least 8 characters', 'error');
        return;
      }
    }
    setBusy(true);
    try {
      if (inviteToken) {
        await registerFromInvite(inviteToken, email.trim(), password, fullName.trim(), phone.trim());
        toast.push('Welcome aboard', 'success');
        nav(redirectTo, { replace: true });
      } else {
        if (!intent) {
          toast.push('Choose how you will use Kivah first (Seeker or Property owner).', 'error');
          return;
        }
        await register(email.trim(), password, fullName.trim() || undefined, intent);
        toast.push('Welcome aboard', 'success');
        if (intent === 'owner') {
          nav('/dashboard?onboarding=owner', { replace: true });
        } else {
          nav('/?welcome=1', { replace: true });
        }
      }
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Registration failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-slate-950 px-4 py-12">
      <AppPageBackdrop variant="subtle" radialPreset="register" />

      <div className="relative z-10 w-full max-w-md">
        <div className="mb-8 text-center">
          <Link
            to={MARKETPLACE_HOME}
            className="inline-block text-xs font-bold uppercase tracking-[0.35em] text-indigo-300/90 transition hover:text-indigo-200 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            Kivah
          </Link>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Create account</h1>
          <p className="mt-2 text-sm text-slate-500">
            {inviteToken
              ? 'Review your details (from the invitation where provided), then choose a password to finish registration.'
              : 'First choose how you will use Kivah, then sign up with Google or with email.'}
          </p>
        </div>

        <Card className="border-slate-800/90 p-6 shadow-2xl shadow-black/40">
          {inviteMode && inviteLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading invitation…</p>
          ) : inviteMode && inviteError ? (
            <div className="space-y-4 py-2">
              <p className="text-sm text-rose-300">{inviteError}</p>
              <Button variant="secondary" className="w-full" type="button" onClick={() => nav('/login', { replace: true })}>
                Go to sign in
              </Button>
            </div>
          ) : (
            <>
              {!inviteMode ? (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                      Step 1 — How will you use Kivah? <span className="text-rose-300/90">(required)</span>
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setIntent('seeker')}
                        className={`rounded-lg border p-3 text-left text-sm transition ${
                          intent === 'seeker'
                            ? 'border-cyan-500/80 bg-cyan-500/10 text-white ring-1 ring-cyan-500/30'
                            : 'border-slate-700 text-slate-400 hover:border-slate-600'
                        }`}
                      >
                        <span className="block font-medium text-slate-100">Seeker</span>
                        <span className="mt-1 block text-xs text-slate-500">
                          Find a place — browse, unlock contacts, request viewings
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIntent('owner')}
                        className={`rounded-lg border p-3 text-left text-sm transition ${
                          intent === 'owner'
                            ? 'border-indigo-500/80 bg-indigo-500/10 text-white ring-1 ring-indigo-500/30'
                            : 'border-slate-700 text-slate-400 hover:border-slate-600'
                        }`}
                      >
                        <span className="block font-medium text-slate-100">Property owner</span>
                        <span className="mt-1 block text-xs text-slate-500">
                          List rentals — organization, properties, and rooms
                        </span>
                      </button>
                    </div>
                    {intent === null ? (
                      <p className="text-xs text-slate-500">Select an option above to continue with Google or email.</p>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div className="mb-4 space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Sign up with Google</p>
                  <Button
                    variant="secondary"
                    type="button"
                    className="w-full py-3 text-base"
                    disabled={busy}
                    onClick={() => startGoogleRegister()}
                  >
                    Continue with Google
                  </Button>
                  <div className="relative my-4">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t border-slate-800" />
                    </div>
                    <div className="relative flex justify-center text-[10px] uppercase tracking-wider text-slate-500">
                      <span className="bg-slate-900 px-2">Or use email</span>
                    </div>
                  </div>
                </div>
              )}

              {!inviteMode && intent === null ? null : (
                <>
                  {!inviteMode ? (
                    <div className="space-y-4">
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                        Step 2 — Sign up with Google or email
                      </p>
                      <Button
                        variant="secondary"
                        type="button"
                        className="w-full py-3 text-base"
                        disabled={busy}
                        onClick={() => startGoogleRegister()}
                      >
                        Continue with Google
                      </Button>
                      <p className="text-center text-xs text-slate-500">
                        Uses your Google account email. You can add phone and other details in Profile later.
                      </p>

                      <div className="relative my-4">
                        <div className="absolute inset-0 flex items-center">
                          <span className="w-full border-t border-slate-800" />
                        </div>
                        <div className="relative flex justify-center text-[10px] uppercase tracking-wider text-slate-500">
                          <span className="bg-slate-900 px-2">Or use email and password</span>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  <form className="space-y-4" onSubmit={(e) => void onSubmit(e)}>
                <Field
                  label="Name"
                  autoComplete="name"
                  required={inviteMode}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={!formReady}
                />
                <Field
                  label="Email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  readOnly={inviteMode}
                  className={inviteMode ? 'cursor-not-allowed opacity-90' : ''}
                  disabled={!formReady}
                />
                {inviteMode ? (
                  <p className="text-xs text-slate-500">Email is fixed to the address on your invitation.</p>
                ) : null}
                <PhoneField
                  label="Phone"
                  required={inviteMode}
                  value={phone}
                  onChange={setPhone}
                  disabled={!formReady}
                />
                <Field
                  label="Password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={!formReady}
                />
                <Field
                  label="Confirm password"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  disabled={!formReady}
                />
                <Button
                  variant="primary"
                  type="submit"
                  className="mt-2 w-full py-3 text-base"
                  disabled={
                    busy ||
                    !formReady ||
                    (inviteMode ? !canSubmitInvite : !canSubmitOpen)
                  }
                >
                  {busy ? 'Creating…' : 'Create account with email'}
                </Button>
              </form>
                </>
              )}

              {!inviteLoading && !inviteError ? (
                <p className="mt-6 text-center text-sm text-slate-500">
                  Already have access?{' '}
                  <Link
                    to={(() => {
                      const qs = new URLSearchParams();
                      if (inviteToken) qs.set('invite', inviteToken);
                      const r = searchParams.get('redirect');
                      if (r) qs.set('redirect', r);
                      const s = qs.toString();
                      return s ? `/login?${s}` : '/login';
                    })()}
                    className="font-medium text-cyan-400 hover:text-cyan-300"
                  >
                    Sign in
                  </Link>
                </p>
              ) : null}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
