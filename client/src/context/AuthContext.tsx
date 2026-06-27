import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  fetchMe,
  login as apiLogin,
  register as apiRegister,
  registerWithInvite as apiRegisterWithInvite,
  startImpersonation as apiStartImpersonation,
  stopImpersonation as apiStopImpersonation,
} from '../services/auth';
import { getTokenBalance } from '../services/tokens';
import { ApiError } from '../lib/api';
import { clearSession, getStoredUserJson, getToken, getRefreshToken, setAccessTokens, setSession } from '../lib/session';
import type { User } from '../types';

type AuthCtx = {
  user: User | null;
  ready: boolean;
  /** Token wallet balance for marketplace; null when not loaded or signed out */
  tokenBalance: number | null;
  refreshTokenBalance: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName?: string, intent?: 'seeker' | 'owner') => Promise<void>;
  registerFromInvite: (
    inviteToken: string,
    email: string,
    password: string,
    fullName?: string,
    phone?: string
  ) => Promise<void>;
  completeOAuth: (accessToken: string, refreshToken: string) => Promise<User>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  startImpersonation: (targetUserId: string) => Promise<void>;
  stopImpersonation: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const nav = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [tokenBalance, setTokenBalance] = useState<number | null>(null);

  const refreshTokenBalance = useCallback(async () => {
    const t = getToken();
    if (!t) {
      setTokenBalance(null);
      return;
    }
    try {
      const b = await getTokenBalance();
      setTokenBalance(b.balance);
    } catch {
      setTokenBalance(null);
    }
  }, []);

  const logout = useCallback(() => {
    flushSync(() => {
      nav('/', { replace: true });
    });
    clearSession();
    setUser(null);
    setTokenBalance(null);
  }, [nav]);

  const refreshUser = useCallback(async () => {
    const t = getToken();
    if (!t) {
      setUser(null);
      setTokenBalance(null);
      return;
    }
    const data = await fetchMe();
    setUser(data);
    const refresh = getRefreshToken();
    setSession(t, refresh, JSON.stringify(data));
    await refreshTokenBalance();
  }, [refreshTokenBalance]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const t = getToken();
      const raw = getStoredUserJson();
      if (!t || !raw) {
        if (!cancelled) {
          setUser(null);
          setTokenBalance(null);
          setReady(true);
        }
        return;
      }
      try {
        await refreshUser();
      } catch (e) {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
          logout();
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [logout, refreshUser]);

  const doLogin = useCallback(async (email: string, password: string) => {
    const res = await apiLogin(email, password);
    setSession(res.accessToken, res.refreshToken, JSON.stringify(res.user));
    setUser(res.user);
    await refreshTokenBalance();
  }, [refreshTokenBalance]);

  const doRegister = useCallback(async (email: string, password: string, fullName?: string, intent?: 'seeker' | 'owner') => {
    const res = await apiRegister(email, password, fullName, intent);
    setSession(res.accessToken, res.refreshToken, JSON.stringify(res.user));
    setUser(res.user);
    await refreshTokenBalance();
  }, [refreshTokenBalance]);

  const doRegisterFromInvite = useCallback(
    async (inviteToken: string, email: string, password: string, fullName?: string, phone?: string) => {
      const res = await apiRegisterWithInvite(inviteToken, { email, password, fullName, phone });
      setSession(res.accessToken, res.refreshToken, JSON.stringify(res.user));
      setUser(res.user);
      await refreshTokenBalance();
    },
    [refreshTokenBalance]
  );

  const completeOAuth = useCallback(async (accessToken: string, refreshToken: string): Promise<User> => {
    setAccessTokens(accessToken, refreshToken);
    const me = await fetchMe();
    setSession(accessToken, refreshToken, JSON.stringify(me));
    setUser(me);
    await refreshTokenBalance();
    return me;
  }, [refreshTokenBalance]);

  const doStartImpersonation = useCallback(async (targetUserId: string) => {
    const refresh = getRefreshToken();
    if (!refresh) throw new Error('Missing refresh token — sign in again');
    const res = await apiStartImpersonation(targetUserId, refresh);
    setSession(res.accessToken, res.refreshToken, JSON.stringify(res.user));
    setUser(res.user);
    await refreshTokenBalance();
  }, [refreshTokenBalance]);

  const doStopImpersonation = useCallback(async () => {
    const refresh = getRefreshToken();
    if (!refresh) throw new Error('Missing refresh token — sign in again');
    const res = await apiStopImpersonation(refresh);
    setSession(res.accessToken, res.refreshToken, JSON.stringify(res.user));
    setUser(res.user);
    await refreshTokenBalance();
  }, [refreshTokenBalance]);

  const value = useMemo(
    () => ({
      user,
      ready,
      tokenBalance,
      refreshTokenBalance,
      login: doLogin,
      register: doRegister,
      registerFromInvite: doRegisterFromInvite,
      completeOAuth,
      logout,
      refreshUser,
      startImpersonation: doStartImpersonation,
      stopImpersonation: doStopImpersonation,
    }),
    [
      user,
      ready,
      tokenBalance,
      refreshTokenBalance,
      doLogin,
      doRegister,
      doRegisterFromInvite,
      completeOAuth,
      logout,
      refreshUser,
      doStartImpersonation,
      doStopImpersonation,
    ]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}
