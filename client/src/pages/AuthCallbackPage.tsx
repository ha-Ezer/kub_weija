import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { acceptInviteToken } from '../services/invites';
import { safeRedirect } from '../lib/navigation';
import { AppPageBackdrop } from '../components/AppPageBackdrop';
import { fetchMe } from '../services/auth';
import { updatePreferences } from '../services/preferences';
import { getToken, getRefreshToken, setSession } from '../lib/session';

/** Survives React StrictMode remount so we still have tokens after stripping the query string. */
let oauthParamsCache: { access: string; refresh: string } | null = null;

let oauthExchange: Promise<unknown> | null = null;

/** While true, skip the `if (user)` early redirect so invite handling can finish after OAuth. */
let oauthPostLoginBusy = false;

export function AuthCallbackPage() {
  const { completeOAuth, user, ready, refreshUser } = useAuth();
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
        .then(async (me) => {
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

          let meForNav = me;
          const regIntent = sessionStorage.getItem('oauth_register_intent');
          sessionStorage.removeItem('oauth_register_intent');
          if (!pendingInvite && (regIntent === 'owner' || regIntent === 'seeker')) {
            try {
              await updatePreferences({ intent: regIntent });
              meForNav = await fetchMe();
              const t = getToken();
              const r = getRefreshToken();
              if (t) setSession(t, r, JSON.stringify(meForNav));
              await refreshUser();
            } catch {
              /* keep meForNav as me */
            }
          }

          let target = safeRedirect(rawRedirect);
          if (!pendingInvite) {
            const prefs = meForNav.preferences ?? {};
            const intent = prefs.intent;
            const hasMemberships = (meForNav.memberships?.length ?? 0) > 0;
            const isDefaultDash = !rawRedirect || rawRedirect === '/dashboard';
            if (isDefaultDash) {
              if (intent === 'owner' && !prefs.onboarding?.ownerWizardCompleted) {
                target = '/dashboard?onboarding=owner';
              } else if (
                (intent === 'seeker' || (intent === undefined && !hasMemberships)) &&
                !prefs.onboarding?.seekerWelcomeSeen
              ) {
                target = '/?welcome=1';
              }
            }
          }
          nav(target, { replace: true });
        })
        .catch(() => {
          setFailed(true);
        })
        .finally(() => {
          oauthExchange = null;
          oauthPostLoginBusy = false;
        });
    }
  }, [ready, user, completeOAuth, refreshUser, nav, toast]);

  if (failed) return <Navigate to="/login" replace />;

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-slate-950 text-sm text-slate-500">
      <AppPageBackdrop variant="subtle" radialPreset="app" />
      <span className="relative z-10">Completing sign-in…</span>
    </div>
  );
}
