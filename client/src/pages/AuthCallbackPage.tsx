import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { acceptInviteToken } from '../services/invites';
import { safeRedirect } from '../lib/navigation';
import { AppPageBackdrop } from '../components/AppPageBackdrop';

/** Survives React StrictMode remount so we still have tokens after stripping the query string. */
let oauthParamsCache: { access: string; refresh: string } | null = null;

let oauthExchange: Promise<void> | null = null;

/** While true, skip the `if (user)` early redirect so invite handling can finish after OAuth. */
let oauthPostLoginBusy = false;

export function AuthCallbackPage() {
  const { completeOAuth, user, ready } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (user) {
      if (!oauthPostLoginBusy) {
        nav('/dashboard', { replace: true });
      }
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
      oauthPostLoginBusy = true;
      oauthExchange = completeOAuth(access, refresh)
        .then(async () => {
          oauthParamsCache = null;
          const pendingInvite = sessionStorage.getItem('oauth_invite_token');
          sessionStorage.removeItem('oauth_invite_token');
          const rawRedirect = sessionStorage.getItem('oauth_post_login_redirect');
          sessionStorage.removeItem('oauth_post_login_redirect');
          if (pendingInvite) {
            try {
              await acceptInviteToken(pendingInvite);
              toast.push('Invitation accepted', 'success');
            } catch (err) {
              toast.push(err instanceof Error ? err.message : 'Could not accept invitation', 'error');
            }
          } else {
            toast.push('Signed in', 'success');
          }
          nav(safeRedirect(rawRedirect), { replace: true });
        })
        .catch(() => {
          setFailed(true);
        })
        .finally(() => {
          oauthExchange = null;
          oauthPostLoginBusy = false;
        });
    }
  }, [ready, user, completeOAuth, nav, toast]);

  if (failed) return <Navigate to="/login" replace />;

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-slate-950 text-sm text-slate-500">
      <AppPageBackdrop variant="subtle" radialPreset="app" />
      <span className="relative z-10">Completing sign-in…</span>
    </div>
  );
}
