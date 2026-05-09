import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/** Survives React StrictMode remount so we still have tokens after stripping the query string. */
let oauthParamsCache: { access: string; refresh: string } | null = null;

let oauthExchange: Promise<void> | null = null;

export function AuthCallbackPage() {
  const { completeOAuth, user, ready } = useAuth();
  const nav = useNavigate();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (user) {
      nav('/dashboard', { replace: true });
      return;
    }

    const search = new URLSearchParams(window.location.search);
    const fromUrlAccess = search.get('accessToken');
    const fromUrlRefresh = search.get('refreshToken');
    if (fromUrlAccess && fromUrlRefresh) {
      oauthParamsCache = { access: fromUrlAccess, refresh: fromUrlRefresh };
      window.history.replaceState({}, '', '/auth/callback');
    }

    const access = oauthParamsCache?.access;
    const refresh = oauthParamsCache?.refresh;
    if (!access || !refresh) {
      setFailed(true);
      return;
    }

    if (!oauthExchange) {
      oauthExchange = completeOAuth(access, refresh)
        .then(() => {
          oauthParamsCache = null;
        })
        .finally(() => {
          oauthExchange = null;
        });
    }

    void oauthExchange.then(() => nav('/dashboard', { replace: true })).catch(() => setFailed(true));
  }, [ready, user, completeOAuth, nav]);

  if (failed) return <Navigate to="/login" replace />;

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-950 text-sm text-slate-500">
      Completing sign-in…
    </div>
  );
}
