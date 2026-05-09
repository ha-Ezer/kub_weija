import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Field } from '../components/ui/Field';
import { Card } from '../components/ui/Card';

export function RegisterPage() {
  const { register, user, ready } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  if (ready && user) return <Navigate to="/dashboard" replace />;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      toast.push('Passwords do not match', 'error');
      return;
    }
    setBusy(true);
    try {
      await register(email, password, fullName.trim() || undefined);
      toast.push('Welcome aboard', 'success');
      nav('/dashboard', { replace: true });
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Registration failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-12">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_bottom,_var(--tw-gradient-stops))] from-indigo-900/35 via-slate-950 to-slate-950" />

      <div className="relative z-10 w-full max-w-md">
        <div className="mb-8 text-center">
          <p className="text-[10px] font-bold uppercase tracking-[0.35em] text-indigo-300/90">Tenancy 360</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Create account</h1>
          <p className="mt-2 text-sm text-slate-500">Requires an allow-listed email when enabled on the server</p>
        </div>

        <Card className="border-slate-800/90 p-6 shadow-2xl shadow-black/40">
          <form className="space-y-4" onSubmit={(e) => void onSubmit(e)}>
            <Field label="Full name (optional)" autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Field
              label="Password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Field
              label="Confirm password"
              type="password"
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            <Button variant="primary" type="submit" className="mt-2 w-full py-3 text-base" disabled={busy}>
              {busy ? 'Creating…' : 'Register'}
            </Button>
          </form>
          <p className="mt-6 text-center text-sm text-slate-500">
            Already have access?{' '}
            <Link to="/login" className="font-medium text-cyan-400 hover:text-cyan-300">
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
